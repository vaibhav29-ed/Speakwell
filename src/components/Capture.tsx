import { tracePath } from "@/engines/trace-path";
import { Language, Mode } from "./Preferences";
import { useState, useRef, useEffect } from "react";
import { Mic, Upload, PenLine } from "lucide-react";
import { go, toast, lock } from "./Notebook";
import { db } from "@/database/db";
import { capture, updateDuration } from "@/database/save";
import type { Settings } from "@/database/schema";
import { listen, transcribe, failureMessage } from "@/engines/audio";
export const clock = (seconds: number) =>
  [Math.floor(seconds / 60), Math.floor(seconds % 60)]
    .map((x) => String(x).padStart(2, "0"))
    .join(":");
export default function Capture({ prefs }: { prefs: Settings }) {
  const discarded = useRef(false),
    [drag, dragging] = useState(false);
  const [text, set] = useState(""),
    [writing, write] = useState(false),
    [status, show] = useState(""),
    [seconds, tick] = useState(0),
    [state, change] = useState(""),
    canvas = useRef<HTMLCanvasElement>(null),
    saving = useRef(false),
    session = useRef(false),
    request = useRef<AbortController | null>(null),
    rec = useRef<MediaRecorder | null>(null),
    stop = useRef(() => {}),
    cancel = useRef(new AbortController());
  useEffect(() => {
    let stale = false;
    db.drafts.get("capture").then((d) => {
      if (!stale && d?.text && !session.current) {
        set(d.text);
        write(true);
      }
    });
    return () => {
      stale = true;
      request.current?.abort();
      stop.current();
      cancel.current.abort();
    };
  }, []);
  async function save(raw: string, blob?: Blob, duration = 0, source = "Text") {
    if (saving.current) return;
    saving.current = true;
    lock(true);
    show("Saving…");
    try {
      const id = await capture(blob ? "" : raw, blob, duration, source);
      if (blob && source === "Upload" && prefs.transcriptionMode === "manual") {
        const url = URL.createObjectURL(blob);
        try {
          const a = new Audio();
          const seconds = await new Promise<number>((resolve) => {
            const t = setTimeout(() => resolve(0), 3500);
            a.onloadedmetadata = () => {
              clearTimeout(t);
              resolve(Number.isFinite(a.duration) ? a.duration : 0);
            };
            a.onerror = () => resolve(0);
            a.src = url;
          });
          if (seconds) await updateDuration(id, seconds);
          else toast("Audio saved. Duration unavailable for this format.");
        } finally {
          URL.revokeObjectURL(url);
        }
      }
      if (
        blob &&
        ((source === "Recording" && prefs.transcriptionMode === "live") ||
          prefs.transcriptionMode === "local" ||
          (source === "Upload" && prefs.transcriptionMode === "live"))
      ) {
        cancel.current = new AbortController();
        try {
          await transcribe(
            id,
            blob,
            prefs,
            show,
            cancel.current.signal,
            source === "Recording" && prefs.transcriptionMode === "live"
              ? raw
              : undefined,
          );
        } catch (error) {
          toast("Audio saved. " + failureMessage(error));
        }
      }
      lock(false);
      go("memos/" + id);
    } catch {
      toast("Could not save. Check available storage.");
      if (blob) {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "speakwell-audio";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      }
    } finally {
      saving.current = false;
      lock(false);
      show("");
    }
  }
  async function record() {
    if (session.current) return;
    if (
      !navigator.mediaDevices?.getUserMedia ||
      !window.MediaRecorder ||
      !window.AudioContext
    )
      return toast(
        "Recording requires a supported browser and HTTPS. You can still upload audio.",
      );
    discarded.current = false;
    session.current = true;
    const permission = new AbortController();
    request.current = permission;
    permission.signal.onabort = () => {
      session.current = false;
      lock(false);
      show("");
    };
    set("");
    tick(0);
    lock(true);
    show("Requesting microphone…");
    let stream: MediaStream | undefined,
      ctx: AudioContext | undefined,
      frame = 0;
    const chunks: Blob[] = [];
    let elapsed = 0,
      last = performance.now(),
      running = false,
      final = "",
      end = () => {};
    function release() {
      cancelAnimationFrame(frame);
      end();
      stream?.getTracks().forEach((t) => t.stop());
      void ctx?.close();
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { noiseSuppression: prefs.noise, echoCancellation: prefs.noise },
      });
      if (permission.signal.aborted) {
        release();
        return;
      }
      request.current = null;
      ctx = new AudioContext();
      const node = ctx.createAnalyser();
      ctx.createMediaStreamSource(stream).connect(node);
      const mimeType = [
        "audio/webm;codecs=opus",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ].find((t) => MediaRecorder.isTypeSupported(t));
      const r = new MediaRecorder(stream, {
        mimeType,
        audioBitsPerSecond: 64000,
      });
      rec.current = r;
      const samples = new Uint8Array(node.fftSize);
      const levels = Array(100).fill(0);
      let sampled = 0;
      const reduce = matchMedia("(prefers-reduced-motion: reduce)");
      function draw() {
        const now = performance.now();
        if (r.state === "recording") {
          tick(Math.floor((elapsed + (running ? now - last : 0)) / 1000));
          if (now - sampled >= (reduce.matches ? 250 : 50)) {
            sampled = now;
            node.getByteTimeDomainData(samples);
            let sum = 0;
            for (const v of samples) sum += ((v - 128) / 128) ** 2;
            levels.shift();
            levels.push(Math.min(1, Math.sqrt(sum / samples.length) * 7));
            const c = canvas.current?.getContext("2d");
            if (c) {
              c.clearRect(0, 0, 600, 100);
              c.strokeStyle = getComputedStyle(c.canvas).color;
              c.lineWidth = 2;
              c.stroke(new Path2D(tracePath(levels, 600, 96)));
            }
          }
        }
        frame = requestAnimationFrame(draw);
      }
      r.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      function account() {
        if (running) elapsed += performance.now() - last;
        running = false;
      }
      r.onstop = () => {
        account();
        rec.current = null;
        session.current = false;
        release();
        change("");
        if (discarded.current) {
          lock(false);
          show("");
          set("");
          return;
        }
        if (chunks.length)
          void save(
            final,
            new Blob(chunks, { type: chunks[0].type || r.mimeType }),
            elapsed / 1000,
            "Recording",
          );
        else {
          lock(false);
          show("");
          toast("No audio captured");
        }
      };
      stream.getAudioTracks()[0].onended = () => stop.current();
      r.onerror = () => toast("Recording interrupted. Saving available audio.");
      stop.current = () => {
        if (r.state !== "inactive") {
          account();
          r.stop();
          show("Saving…");
        }
      };
      const live = () => {
        if (prefs.transcriptionMode === "live" && prefs.privacyPreferences)
          end = listen(
            prefs.language,
            (s, done) => {
              if (done) final += s + " ";
              set(done ? final : final + s);
            },
            toast,
          );
      };
      r.onpause = () => {
        account();
        end();
      };
      r.onresume = () => {
        running = true;
        last = performance.now();
        live();
      };
      r.start(1000);
      live();
      running = true;
      last = performance.now();
      draw();
      change("recording");
      show("");
    } catch {
      release();
      if (permission.signal.aborted) return;
      session.current = false;
      request.current = null;
      lock(false);
      show("");
      toast(
        "Microphone unavailable. Check permissions, HTTPS and browser audio support.",
      );
    }
  }
  function upload(f?: File) {
    if (!f || saving.current || session.current || writing || status) return;
    if (
      !/^audio\/(wav|x-wav|mp3|mpeg|ogg|mp4|x-m4a|aac|webm|flac)$/i.test(
        f.type,
      ) ||
      !f.size ||
      f.size > 100e6
    )
      return toast("Choose a supported audio file up to 100 MB");
    void save("", f, 0, "Upload");
  }
  return (
    <>
      <div className="headline">
        <h1>Capture</h1>
        <span>
          {new Date().toLocaleDateString("en-US", {
            weekday: "long",
            month: "long",
            day: "numeric",
          })}
        </span>
      </div>
      <section
        onDragOver={(e) => {
          e.preventDefault();
          if (!writing && !status && !state) dragging(true);
        }}
        onDragLeave={() => dragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          dragging(false);
          upload(e.dataTransfer.files[0]);
        }}
        className={"capture " + state + (drag ? " dropping" : "")}
      >
        {status ? (
          <>
            <p role="status" className="working">
              {status}
            </p>
            {status.startsWith("Requesting") ? (
              <button onClick={() => request.current?.abort()}>Cancel</button>
            ) : (
              status !== "Saving…" && (
                <button onClick={() => cancel.current.abort()}>Cancel</button>
              )
            )}
          </>
        ) : state ? (
          <>
            <b>
              {state} · {clock(seconds)}
            </b>
            <canvas width="600" height="100" ref={canvas} />
            <p>{text}</p>
            <button
              onClick={() => {
                if (state === "paused") {
                  rec.current?.resume();
                  change("recording");
                } else {
                  rec.current?.pause();
                  change("paused");
                }
              }}
            >
              {state === "paused" ? "Resume" : "Pause"}
            </button>
            <button className="primary" onClick={() => stop.current()}>
              Stop & save
            </button>
            <button
              onClick={() => {
                if (confirm("Discard this recording?")) {
                  discarded.current = true;
                  stop.current();
                }
              }}
            >
              Discard
            </button>
          </>
        ) : writing ? (
          <>
            <textarea
              aria-label="Transcript"
              placeholder="Write or paste your thoughts…"
              value={text}
              onChange={(e) => {
                const text = e.target.value;
                set(text);
                void db.drafts
                  .put({ id: "capture", text })
                  .catch(() =>
                    toast("Draft could not be saved. Check storage."),
                  );
              }}
            />
            <button onClick={() => write(false)}>Back</button>
            <button
              disabled={!text.trim()}
              className="primary"
              onClick={() => save(text)}
            >
              Save memo
            </button>
          </>
        ) : (
          <>
            <div className="micLine">
              <Signal />
              <button
                className="primary record"
                aria-label="Start recording"
                onClick={record}
              >
                <Mic />
              </button>
              <Signal />
            </div>
            <button
              className="recordLabel"
              onClick={record}
              aria-label="Record voice memo"
            >
              Start recording
            </button>
            <div className="methods">
              <button
                onClick={() => document.getElementById("upload")?.click()}
              >
                <Upload />
                Upload audio
              </button>
              <input
                hidden
                id="upload"
                type="file"
                accept="audio/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  upload(f);
                }}
              />
              <button
                onClick={async () => {
                  set((await db.drafts.get("capture"))?.text || "");
                  write(true);
                }}
              >
                <PenLine />
                Write or paste
              </button>
            </div>
            <div className="row capturePrefs">
              <Mode s={prefs} />
              {prefs.transcriptionMode !== "manual" && <Language s={prefs} />}
            </div>
            <small className="mode">
              {drag
                ? "Drop audio here"
                : prefs.transcriptionMode === "live"
                  ? "Live speech may use provider servers. Uploads use local Whisper."
                  : prefs.transcriptionMode === "local"
                    ? "Local Whisper " +
                      prefs.modelPreference +
                      " · Model downloads on first use"
                    : "Audio only"}
            </small>
            {prefs.language.startsWith("hi") &&
              prefs.transcriptionMode === "local" &&
              prefs.modelPreference !== "small" && (
                <button onClick={() => go("settings")}>
                  Try Small for Hindi and Hinglish
                </button>
              )}
          </>
        )}
      </section>
    </>
  );
}

function Signal() {
  return (
    <div className="signal" aria-hidden>
      {Array.from({ length: 56 }, (_, i) => (
        <i
          key={i}
          style={{
            height:
              3 +
              Math.round(
                (i / 56) ** 0.76 *
                  (12 + Math.sin(i * 0.19) ** 4 * 56) *
                  (0.28 + 0.72 * Math.sin(i * 2.65) ** 2),
              ),
          }}
        />
      ))}
    </div>
  );
}
