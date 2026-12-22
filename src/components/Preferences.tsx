import { useState, useEffect } from "react";
import { update, toast, lock } from "./Notebook";
import { atomic, db } from "@/database/db";
import { exportData, restore } from "@/database/transfer";
import type { Settings } from "@/database/schema";
import { transcribe, failureMessage } from "@/engines/audio";
export default function Preferences({ s }: { s: Settings }) {
  const [space, set] = useState("Storage estimate unavailable"),
    [progress, show] = useState(""),
    [controller, start] = useState<AbortController>();
  useEffect(() => {
    navigator.storage?.estimate?.().then(({ usage, quota }) => {
      if (quota)
        set(
          Math.round((usage || 0) / 1e6) +
            " MB used of " +
            Math.round(quota / 1e6) +
            " MB",
        );
    });
  }, []);
  async function download(mode: string) {
    try {
      await exportData(mode);
      toast("Export prepared");
    } catch {
      toast("Export failed. Check available memory and try again.");
    }
  }
  async function load() {
    const c = new AbortController();
    start(c);
    lock(true);
    try {
      await transcribe("", null, s, show, c.signal);
      toast("Model loaded");
    } catch {
      toast("Model unavailable or cancelled");
    } finally {
      lock(false);
      show("");
    }
  }
  return (
    <>
      <h1>Settings</h1>
      <section>
        <h2>Appearance</h2>
        <button
          onClick={() =>
            update({ ...s, theme: s.theme === "dark" ? "light" : "dark" })
          }
        >
          Theme · {s.theme}
        </button>
      </section>
      <section>
        <h2>Recording & privacy</h2>
        <label>
          <input
            type="checkbox"
            checked={s.noise}
            onChange={() => update({ ...s, noise: !s.noise })}
          />{" "}
          Reduce microphone noise
        </label>
        <p>
          Live speech may send audio to your browser provider’s servers. Local
          Whisper downloads model files from Hugging Face and processes audio
          here.
        </p>
        <label>
          Transcription
          <select
            aria-label="Transcription"
            value={s.transcriptionMode}
            onChange={(e) => {
              const mode = e.target.value as Settings["transcriptionMode"];
              if (
                mode === "live" &&
                !confirm(
                  "Allow browser speech recognition? Audio may be sent to provider servers.",
                )
              )
                return;
              void update({
                ...s,
                transcriptionMode: mode,
                privacyPreferences: mode === "live",
              });
            }}
          >
            <option value="local">Local Whisper</option>
            <option value="manual">Audio only</option>
            <option value="live">Live speech</option>
          </select>
        </label>
        <label>
          Language
          <select
            value={s.language}
            onChange={(e) => update({ ...s, language: e.target.value })}
          >
            {[
              "en-US",
              "en-IN",
              "hi-IN",
              "fr-FR",
              "de-DE",
              "es-ES",
              "ja-JP",
              "pt-BR",
            ].map((l) => (
              <option key={l}>
                {l === "hi-IN" ? "Hindi / Hinglish (hi-IN)" : l}
              </option>
            ))}
          </select>
        </label>
        <label>
          Whisper model
          <select
            value={s.modelPreference}
            onChange={(e) =>
              update({
                ...s,
                modelPreference: e.target.value as Settings["modelPreference"],
              })
            }
          >
            <option>tiny</option>
            <option>base</option>
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={s.webgpu ?? false}
            onChange={(e) => update({ ...s, webgpu: e.target.checked })}
          />{" "}
          Try WebGPU (FP32, larger download) before local WASM (Q8)
        </label>
        <small>Download model prepares the offline WASM version.</small>
        {progress ? (
          <button onClick={() => controller?.abort()}>
            {progress} · Cancel
          </button>
        ) : (
          <button onClick={load}>Download model</button>
        )}
        <button
          onClick={async () => {
            if (confirm("Remove downloaded Whisper models?")) {
              if (!("caches" in window))
                return toast("Model cache unavailable in this browser.");
              await caches.delete("transformers-cache");
              toast("Model cache cleared");
            }
          }}
        >
          Remove models
        </button>
      </section>
      <section>
        <h2>Storage & backups</h2>
        <p>{space}</p>
        <p>
          Local data is unencrypted. Clearing browser data can permanently erase
          your notebook. Keep a full backup.
        </p>
        <button onClick={() => download("json")}>JSON without audio</button>
        <button onClick={() => download("full")}>Full backup</button>
        <button onClick={() => download("md")}>Markdown</button>
        <label>
          Import JSON
          <input
            type="file"
            accept=".json"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f)
                try {
                  if (await restore(f))
                    toast("Restored. Live speech requires fresh consent.");
                } catch {
                  toast(
                    "Invalid backup or insufficient space. No changes made.",
                  );
                }
            }}
          />
        </label>
        <button
          onClick={async () => {
            if (
              confirm(
                "Permanently delete all memos, recordings, projects and preferences?",
              )
            ) {
              await atomic(async () => {
                for (const t of db.tables) await t.clear();
              });
              toast("Notebook cleared");
            }
          }}
        >
          Delete all data
        </button>
      </section>
    </>
  );
}
