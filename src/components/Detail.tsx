import { MarkedEditor, type Selection } from "./MarkedEditor";
import { tracePeaks, decodeToPcm } from "@/engines/pcm";
import { tracePath } from "@/engines/trace-path";
import { useState, useEffect, useRef } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/database/db";
import { markSelection, remove, reanalyze, editMemo } from "@/database/save";
import {
  kinds,
  type Item,
  type Project,
  type Memo,
  type Settings,
} from "@/database/schema";
import { go, toast, lock } from "./Notebook";
import { transcribe, failureMessage } from "@/engines/audio";
import { markdown, formatMarkdown } from "@/database/transfer";
export function Entry({ i, m }: { i: Item; m?: Memo }) {
  const [editing, edit] = useState(false);
  const [next, setNext] = useState<boolean>();
  useEffect(() => {
    if (i.completed === next) setNext(undefined);
  }, [i.completed, next]);
  const patch = (v: Partial<Item>) =>
    db.extractedItems.update(i.id, {
      ...v,
      updatedAt: Date.now(),
      manual: true,
    });
  return (
    <div className={"entry task" + (i.completed ? " done" : "")}>
      <div className="row">
        {i.type === "To-do" && (
          <input
            aria-label={"Complete " + i.content}
            type="checkbox"
            checked={next ?? i.completed}
            disabled={next !== undefined}
            onChange={async (e) => {
              const completed = e.target.checked;
              setNext(completed);
              try {
                if (
                  !(await patch({
                    completed,
                    completedAt: completed ? Date.now() : 0,
                  }))
                )
                  throw Error("Missing item");
              } catch {
                setNext(undefined);
                toast("Task could not be updated. Check local storage.");
              }
            }}
          />
        )}
        {editing ? (
          <form
            className="inline"
            onSubmit={async (e) => {
              e.preventDefault();
              const content = String(
                new FormData(e.currentTarget).get("content"),
              ).trim();
              if (content) {
                await patch({ content });
                edit(false);
              }
            }}
          >
            <input
              name="content"
              aria-label="Item text"
              defaultValue={i.content}
              required
            />
            <button>Save</button>
            <button type="button" onClick={() => edit(false)}>
              Cancel
            </button>
          </form>
        ) : (
          <span className={i.completed ? "line-through" : ""}>{i.content}</span>
        )}
      </div>
      {m && (
        <button className="sourceLink" onClick={() => go("memos/" + m.id)}>
          {m.title} ↗
        </button>
      )}
      <details className="itemTools">
        <summary>
          {i.type}
          {i.type === "To-do" && i.dueDate ? " · " + i.dueDate : ""}
        </summary>
        <div className="row">
          <select
            aria-label="Category"
            value={i.type}
            onChange={(e) => patch({ type: e.target.value as Item["type"] })}
          >
            {kinds.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          {i.type === "To-do" && (
            <input
              type="date"
              aria-label="Due date"
              value={i.dueDate}
              onChange={(e) => patch({ dueDate: e.target.value })}
            />
          )}
          <button onClick={() => edit(true)}>Edit</button>
          <button
            onClick={() => confirm("Delete item?") && patch({ hidden: true })}
          >
            Delete
          </button>
        </div>
        <strong>Source</strong>
        {i.sourceText}
      </details>
    </div>
  );
}
export default function Detail({
  m,
  items,
  projects,
  prefs,
}: {
  m: Memo;
  items: Item[];
  projects: Project[];
  prefs: Settings;
}) {
  const r = useLiveQuery(
    () => db.recordings.where({ memoId: m.id }).first(),
    [m.id],
  );
  const [url, set] = useState(""),
    [progress, show] = useState(""),
    [controller, start] = useState<AbortController>();
  useEffect(() => {
    if (r) {
      const u = URL.createObjectURL(r.audioBlob);
      set(u);
      return () => URL.revokeObjectURL(u);
    }
  }, [r]);

  const [text, setText] = useState(m.transcript),
    [selection, select] = useState<Selection | null>(null),
    [active, focus] = useState<string | null>(null);
  const retrying = useRef(false);
  const [saved, status] = useState("Saved on this device"),
    pending = useRef(0);
  useEffect(() => {
    const guard = (e: BeforeUnloadEvent) => {
      if (pending.current) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, []);
  function values(form: HTMLFormElement) {
    const f = new FormData(form),
      get = (k: string) => String(f.get(k) ?? "");
    return {
      title: get("title").trim() || m.title,
      transcript: get("text"),
      tags: get("tags")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      mood: get("mood"),
      projectId: get("project") || null,
    };
  }
  async function persist(form: HTMLFormElement, run = false) {
    const patch = values(form);
    status("Saving…");
    pending.current++;
    try {
      if (run) {
        lock(true);
        await reanalyze(m.id, patch.transcript, false, undefined, patch);
      } else await editMemo(m.id, patch);
      if (pending.current === 1) status("Saved on this device");
      if (run) toast("Analysis updated");
    } catch {
      status("Unsaved changes");
      toast("Changes could not be saved. Check storage and project selection.");
    } finally {
      pending.current--;
      if (run) lock(false);
    }
  }
  async function retry() {
    if (
      retrying.current ||
      !r ||
      (m.transcript &&
        !confirm(
          "Replace editable transcript with local transcription and rerun analysis?",
        ))
    )
      return;
    retrying.current = true;
    const c = new AbortController();
    start(c);
    lock(true);
    try {
      const validated = await transcribe(
        m.id,
        r.audioBlob,
        prefs,
        show,
        c.signal,
      );
      if (validated) setText(validated);
      toast("Transcription saved");
    } catch (err) {
      toast(failureMessage(err));
    } finally {
      retrying.current = false;
      show("");
      lock(false);
    }
  }
  return (
    <>
      <button onClick={() => go("timeline")}>← Timeline</button>
      <h1>{m.title}</h1>
      <small>
        {new Date(m.createdAt).toLocaleString()} · Edited{" "}
        {new Date(m.updatedAt).toLocaleString()}
      </small>
      {r && url && (
        <section>
          {!progress &&
            ["failed", "cancelled"].includes(m.processingStatus) && (
              <p role="status">
                Transcription {m.processingStatus}. Original audio retained.
              </p>
            )}
          <PlaybackTrace blob={r.audioBlob} />
          <audio
            controls
            preload="metadata"
            src={url}
            onLoadedMetadata={(e) => {
              const a = e.currentTarget;
              if (a.duration === Infinity) {
                a.addEventListener(
                  "seeked",
                  () => {
                    a.currentTime = 0;
                  },
                  { once: true },
                );
                a.currentTime = 1e9;
              }
            }}
          />
          <a
            href={url}
            download={
              "Recording." + (r.mimeType.split("/")[1]?.split(";")[0] || "webm")
            }
          >
            Download audio
          </a>
          {progress ? (
            <button onClick={() => controller?.abort()}>
              {progress} · Cancel
            </button>
          ) : (
            <button onClick={retry}>
              {["failed", "cancelled"].includes(m.processingStatus)
                ? "Retry transcription"
                : "Transcribe locally"}
            </button>
          )}
          <button
            disabled={!!progress}
            onClick={() =>
              confirm("Delete original audio?") && db.recordings.delete(r.id)
            }
          >
            Delete audio
          </button>
        </section>
      )}
      <div className="memoSpread">
        <form
          key={m.originalTranscript.length}
          className="document"
          onChange={(e) => void persist(e.currentTarget)}
          onSubmit={(e) => {
            e.preventDefault();
            void persist(
              e.currentTarget,
              (e.nativeEvent as SubmitEvent).submitter?.id === "analyze",
            );
          }}
        >
          <fieldset disabled={!!progress}>
            <label>
              Title
              <input type="text" required name="title" defaultValue={m.title} />
            </label>
            <div>
              Transcript
              <MarkedEditor
                label="Transcript"
                value={text}
                onChange={(value) => {
                  setText(value);
                  select(null);
                }}
                onSelection={select}
                onActive={focus}
                activeId={active}
                marks={items
                  .filter(
                    (i) =>
                      i.sourceEnd > i.sourceStart &&
                      text.slice(i.sourceStart, i.sourceEnd) === i.sourceText,
                  )
                  .sort((a, b) => Number(b.manual) - Number(a.manual))
                  .map((i) => ({
                    id: i.id,
                    type: i.type,
                    start: i.sourceStart,
                    end: i.sourceEnd,
                  }))}
              />
              <div className="markTools row">
                {selection ? (
                  kinds.map((kind) => (
                    <button
                      type="button"
                      key={kind}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={async () => {
                        try {
                          await markSelection(
                            m.id,
                            text,
                            selection.start,
                            selection.end,
                            kind,
                          );
                          select(null);
                        } catch {
                          toast(
                            "Could not mark selection. Check that edits are saved.",
                          );
                        }
                      }}
                    >
                      <span className="mark" data-kind={kind}>
                        {kind}
                      </span>
                    </button>
                  ))
                ) : (
                  <small>Select text to mark a passage.</small>
                )}
              </div>
            </div>
            <div className="row">
              <label>
                Project
                <select name="project" defaultValue={m.projectId || ""}>
                  <option value="">Unassigned</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Tags
                <input name="tags" defaultValue={m.tags.join(", ")} />
              </label>
              <label>
                Mood
                <input name="mood" list="moods" defaultValue={m.mood} />
                <datalist id="moods">
                  {["Calm", "Excited", "Focused", "Worried", "Tired"].map(
                    (x) => (
                      <option key={x}>{x}</option>
                    ),
                  )}
                </datalist>
              </label>
            </div>
          </fieldset>
          <small role="status">{saved}</small>
          <button disabled={!!progress} className="primary">
            Save changes
          </button>
          <button disabled={!!progress} id="analyze">
            Save & analyze again
          </button>
        </form>
        <div className="marginNotes">
          <h2>Margin notes</h2>
          {!items.length && (
            <small>
              Mark a passage or analyze the transcript to add notes.
            </small>
          )}
          {items.map((i) => (
            <div
              key={i.id}
              data-active={active === i.id}
              onMouseEnter={() => focus(i.id)}
              onMouseLeave={() => focus(null)}
            >
              <Entry i={i} />
            </div>
          ))}
        </div>
      </div>
      <details>
        <summary>Original transcript</summary>
        <p>{m.originalTranscript || "No original transcript"}</p>
      </details>
      {m.summary && <h2>Summary</h2>}
      <p>{m.summary}</p>
      <small>{m.topics.join(" · ")}</small>
      <button
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(
              formatMarkdown([{ ...m, transcript: text }], items),
            );
            toast("Markdown copied");
          } catch {
            toast("Clipboard unavailable. Use Export Markdown.");
          }
        }}
      >
        Copy Markdown
      </button>
      <button onClick={() => markdown([m], items)}>Export Markdown</button>
      <button
        onClick={async () => {
          if (await remove(m.id)) go("timeline");
        }}
      >
        Delete memo
      </button>
    </>
  );
}

function PlaybackTrace({ blob }: { blob: Blob }) {
  const [path, setPath] = useState("");
  useEffect(() => {
    let live = true;
    decodeToPcm(blob)
      .then((pcm) => {
        if (live) setPath(tracePath(tracePeaks(pcm), 600, 60));
      })
      .catch(() => {
        if (live) setPath("");
      });
    return () => {
      live = false;
    };
  }, [blob]);
  return path ? (
    <svg
      className="playTrace"
      viewBox="0 0 600 60"
      aria-label="Recording waveform"
    >
      <path d={path} stroke="currentColor" strokeWidth="1.5" fill="none" />
    </svg>
  ) : null;
}
