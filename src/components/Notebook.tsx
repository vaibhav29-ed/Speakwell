"use client";
import { StarButton } from "@/components/star-button";
import { useState, useEffect, useRef } from "react";
import { create } from "zustand";

import {
  AudioLines,
  Mic,
  CalendarDays,
  CheckSquare,
  Folder,
  History,
  Settings2,
  ChartColumn,
  PanelLeft,
  Moon,
  Sun,
  Menu,
  X,
  HardDrive,
  WifiOff,
} from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/database/db";
import type { Settings } from "@/database/schema";
import Capture from "./Capture";
import Views from "./Views";
import Preferences from "./Preferences";
const links = [
  ["", "Capture", Mic],
  ["timeline", "Timeline", History],
  ["calendar", "Calendar", CalendarDays],
  ["todos", "To-dos", CheckSquare],
  ["projects", "Projects", Folder],
  ["digest", "Weekly digest", ChartColumn],
  ["settings", "Settings", Settings2],
] as const;
const ui = create(() => ({ path: "", notice: "", busy: false }));
export function go(path = "") {
  if (ui.getState().busy) return toast("Finish capture first");
  if (ui.getState().path === path) return;
  history.replaceState({ ...history.state, offset: scrollY }, "");
  history.pushState({ offset: 0 }, "", "/app" + (path ? "/" + path : ""));
  ui.setState({ path });
  scrollTo(0, 0);
}
let timer: ReturnType<typeof setTimeout>;
export function toast(notice: string) {
  ui.setState({ notice });
  clearTimeout(timer);
  timer = setTimeout(() => ui.setState({ notice: "" }), 5500);
}
export const lock = (busy: boolean) => ui.setState({ busy });
export function update(s: Settings) {
  return db.settings.put(s);
}
export default function Notebook() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const query = matchMedia("(prefers-color-scheme: dark)");
    const sync = () => setDark(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  const drawer = useRef<HTMLDialogElement>(null);
  const { path, notice, busy } = ui(),
    [closed, toggle] = useState(false),
    [offline, set] = useState(false);
  const prefs = useLiveQuery(
    async () =>
      (await db.settings.toCollection().first()) ??
      ({
        id: "9c984b10-85e7-4264-acc3-45274e054a92",
        theme: "light",
        language: "en-US",
        transcriptionMode: "local",
        modelPreference: "base",
        privacyPreferences: false,
        noise: true,
      } as Settings),
    [],
  );
  useEffect(() => {
    function sync(event?: Event) {
      if (event?.type === "popstate") {
        drawer.current?.close();
        const y = history.state?.offset || 0;
        requestAnimationFrame(() =>
          requestAnimationFrame(() => scrollTo(0, y)),
        );
      }
      set(!navigator.onLine);
      if (!ui.getState().busy) {
        const path = location.pathname.slice(5);
        const valid =
          /^(timeline|calendar|todos|digest|settings|projects(\/[^/]+)?|memos\/[^/]+)?$/.test(
            path,
          );
        if (!valid) history.replaceState(null, "", "/app");
        ui.setState({ path: valid ? path : "" });
      } else if (location.pathname.slice(5) !== ui.getState().path)
        history.pushState(null, "", "/app/" + ui.getState().path);
    }
    function error(e: PromiseRejectionEvent) {
      toast(
        "Operation failed. Check storage. " + String(e.reason).slice(0, 90),
      );
    }
    sync();
    const events = ["popstate", "online", "offline"];
    events.forEach((x) => addEventListener(x, sync));
    window.addEventListener("unhandledrejection", error);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator)
      navigator.serviceWorker
        .register("/sw.js", { updateViaCache: "none" })
        .then((r) => {
          if (!r) return;
          r.onupdatefound = () => {
            const w = r.installing;
            if (w)
              w.onstatechange = () => {
                if (
                  w.state === "installed" &&
                  navigator.serviceWorker.controller
                )
                  toast("Update ready. Close all tabs and reopen.");
              };
          };
        })
        .catch(() =>
          toast("Offline installation failed. Reconnect and reload."),
        );
    return () => {
      events.forEach((x) => removeEventListener(x, sync));
      window.removeEventListener("unhandledrejection", error);
    };
  }, []);
  useEffect(() => {
    function leave(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    if (busy) window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, [busy]);

  if (!prefs)
    return (
      <div className="skeleton" role="status" aria-label="Opening notebook" />
    );
  const theme =
    prefs.theme === "system" ? (dark ? "dark" : "light") : prefs.theme;
  const active = path.startsWith("memos/") ? "timeline" : path.split("/")[0];
  const brand = (
    <strong>
      <AudioLines />
      Speakwell
    </strong>
  );
  const buttons = links.map(([p, label, I]) => (
    <button
      key={p}
      aria-current={active === p ? "page" : undefined}
      aria-label={label}
      title={label}
      className={
        (active === p ? "selected " : "") +
        (p === "settings" ? "preferences" : "")
      }
      onClick={() => {
        drawer.current?.close();
        go(p);
      }}
    >
      <I />
      <span>{label}</span>
    </button>
  ));
  return (
    <div className={"shell " + theme + (closed ? " compact" : "")}>
      <aside aria-label="Notebook">
        {brand}
        {buttons}
      </aside>
      <dialog
        aria-label="Navigation"
        ref={drawer}
        onClick={(e) => {
          if (e.target === drawer.current) drawer.current.close();
        }}
      >
        <div className="drawer">
          <div className="row">
            {brand}
            <button
              aria-label="Close navigation"
              onClick={() => drawer.current?.close()}
            >
              <X />
            </button>
          </div>
          {buttons}
        </div>
      </dialog>
      <main>
        <header>
          <button
            className="desktop"
            aria-label="Toggle navigation"
            aria-expanded={!closed}
            onClick={() => toggle(!closed)}
          >
            <PanelLeft />
          </button>
          <button
            className="mobile"
            aria-label="Open navigation"
            onClick={() => drawer.current?.showModal()}
          >
            <Menu />
          </button>
          <div className="mobile">{brand}</div>
          <span className="desktop">
            {path.startsWith("memos/")
              ? "Timeline / Memo"
              : links.find(([p]) => p === active)?.[1]}
          </span>
          <span
            className="device"
            title={offline ? "Offline" : "Stored on this device"}
          >
            {offline ? <WifiOff /> : <HardDrive />}
            <span>{offline ? "Offline" : "On this device"}</span>
          </span>
          <StarButton />
          <button
            aria-label="Switch theme"
            onClick={() =>
              update({
                ...prefs,
                theme: theme === "dark" ? "light" : "dark",
              })
            }
          >
            {theme === "light" ? <Moon /> : <Sun />}
          </button>
        </header>
        <article key={path} data-page={active || "capture"}>
          {!path && <Capture prefs={prefs} />}
          {path === "settings" ? (
            <Preferences s={prefs} />
          ) : (
            <Views path={path} prefs={prefs} />
          )}
        </article>
      </main>
      {notice && (
        <div role="status" className="toast">
          {notice}
        </div>
      )}
    </div>
  );
}
