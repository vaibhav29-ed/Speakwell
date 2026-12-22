import { useState, useMemo } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { buildDigest } from "@/engines/digest";
import { readView } from "@/database/read";
import Projects from "./Projects";
import { NotebookPen } from "lucide-react";
import {
  format,
  addMonths,
  addWeeks,
  startOfWeek,
  startOfMonth,
  getDaysInMonth,
  addDays,
  isToday,
  isYesterday,
} from "date-fns";

import { remove } from "@/database/save";
import type { Settings } from "@/database/schema";
import { day } from "@/engines/rules";
import { go } from "./Notebook";
import { clock } from "./Capture";
import Detail, { Entry } from "./Detail";
export default function Views({
  path,
  prefs,
}: {
  path: string;
  prefs: Settings;
}) {
  const [page, id] = path.split("/"),
    [project, filter] = useState(page === "projects" ? id : ""),
    [date, select] = useState(page === "calendar" ? day(new Date()) : ""),
    [month, move] = useState(new Date()),
    [status, setStatus] = useState("All"),
    [limit, more] = useState(40);
  const weekKey = page === "digest" ? +month : 0;
  const data = useLiveQuery(
    () => readView(page, id, weekKey),
    [page, id, weekKey],
  );
  const prepared = useMemo(() => {
    if (!data) return;
    const { ms, all, projects } = data;
    const byMemo = new Map<string, typeof all>(),
      names = new Map(projects.map((p) => [p.id, p.name]));
    for (const item of all) {
      const group = byMemo.get(item.memoId) ?? [];
      group.push(item);
      byMemo.set(item.memoId, group);
    }
    const name = (id: string | null) => names.get(id || "") || "",
      items = (id: string) => byMemo.get(id) ?? [];
    const pool = ms.filter((m) => !project || m.projectId === project);
    const source = new Map(pool.map((m) => [m.id, m]));
    const list = pool.filter((m) => !date || date === day(m.createdAt));
    const activity = new Map<string, boolean>();
    if (page === "calendar")
      for (const m of pool) {
        const k = day(m.createdAt);
        activity.set(k, !!m.duration || !!activity.get(k));
      }
    return { ...data, source, items, name, list, activity };
  }, [data, project, date, page]);
  if (!prepared)
    return (
      <div className="skeleton" role="status" aria-label="Loading memos" />
    );
  const { ms, all, projects, source, items, name, list, activity } = prepared;
  if (page === "projects" && id && !name(id))
    return (
      <button onClick={() => go("projects")}>
        Project unavailable · All projects
      </button>
    );
  if (page === "memos") {
    const m = ms.find((m) => m.id === id);
    return m ? (
      <Detail m={m} projects={projects} items={items(id)} prefs={prefs} />
    ) : (
      <p>Memo unavailable</p>
    );
  }
  if (page === "projects" && !id)
    return <Projects projects={projects} memos={ms} />;
  if (page === "digest") {
    const start = startOfWeek(month, { weekStartsOn: 1 }),
      d = buildDigest({ memos: ms, items: all, projects }, start),
      week = d.memos;
    return (
      <>
        <h1>Weekly digest</h1>
        <div className="row">
          <button onClick={() => move(addWeeks(month, -1))}>← Previous</button>
          {format(start, "MMM d")} – {format(addDays(start, 6), "MMM d, yyyy")}
          <button onClick={() => move(addWeeks(month, 1))}>Next →</button>
        </div>
        {!week.length && <p>No memos captured this week.</p>}
        <div className="weekSummary">
          <h2>
            {week.length} {week.length === 1 ? "memo" : "memos"} ·{" "}
            {clock(d.recorded)} recorded
          </h2>
          <p>
            {d.words} words · {d.pending.length} pending · {d.completed.length}{" "}
            completed this week
          </p>
        </div>
        <div className="weekPlot">
          {d.days.map(({ date, memos }) => (
            <div key={date}>
              <span>{memos.length}</span>
              <div
                data-empty={!memos.length}
                style={{
                  height:
                    4 +
                    (64 * memos.length) /
                      Math.max(1, ...d.days.map((x) => x.memos.length)),
                }}
              />
              <small>{format(date, "EEE d")}</small>
            </div>
          ))}
        </div>
        {[
          ["Pending", d.pending],
          ["Completed", d.completed],
          ["Ideas", d.ideas],
          ["Decisions", d.decisions],
          ["Open questions", d.questions],
        ].map(
          ([title, notes]) =>
            Array.isArray(notes) &&
            notes.length > 0 && (
              <section key={String(title)}>
                <h2>{String(title)}</h2>
                {notes.map((i) => (
                  <Entry key={i.id} i={i} m={source.get(i.memoId)} />
                ))}
              </section>
            ),
        )}
        {d.topics.length > 0 && (
          <section>
            <h2>Frequent topics</h2>
            {d.topics.map((t) => t.name + " (" + t.count + ")").join(", ")}
          </section>
        )}
        {d.projects.length > 0 && (
          <section>
            <h2>Active projects</h2>
            {d.projects.map(({ project, memos }) => (
              <button
                key={project.id}
                onClick={() => go("projects/" + project.id)}
              >
                {project.name} · {memos}
              </button>
            ))}
          </section>
        )}
        {week.length > 0 && (
          <section>
            <h2>Source memos</h2>
            {week.map((m) => (
              <div key={m.id}>
                <button onClick={() => go("memos/" + m.id)}>
                  {format(m.createdAt, "EEE d")} · {m.title}
                </button>
              </div>
            ))}
          </section>
        )}
      </>
    );
  }
  function changeMonth(delta: number) {
    const next = startOfMonth(addMonths(month, delta));
    move(next);
    select(day(next));
  }
  const filters = (
    <div className="row">
      <select
        aria-label="Filter project"
        value={project}
        onChange={(e) => filter(e.target.value)}
      >
        <option value="">All projects</option>
        {projects.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
      <label>
        {page === "todos" ? "Due" : "Captured"}
        <input
          type="date"
          value={date}
          onChange={(e) => {
            select(e.target.value);
            if (e.target.value) move(new Date(e.target.value + "T12:00"));
          }}
        />
      </label>
    </div>
  );
  if (page === "todos") {
    const tasks = all.filter(
      (i) =>
        i.type === "To-do" &&
        source.has(i.memoId) &&
        (!date || i.dueDate === date),
    );
    return (
      <>
        <h1>To-dos</h1>
        {filters}
        <div className="row">
          {["All", "Pending", "Completed"].map((x) => (
            <button
              key={x}
              aria-pressed={status === x}
              className={status === x ? "selected" : ""}
              onClick={() => setStatus(x)}
            >
              {x}
            </button>
          ))}
        </div>
        {[false, true]
          .filter(
            (done) =>
              status === "All" || status === (done ? "Completed" : "Pending"),
          )
          .map((done) => (
            <section key={String(done)}>
              <h2>{done ? "Completed" : "Pending"}</h2>
              {!tasks.some((i) => i.completed === done) && (
                <p>No tasks here.</p>
              )}
              {tasks
                .filter((i) => i.completed === done)
                .sort((a, b) =>
                  (a.dueDate || "z").localeCompare(b.dueDate || "z"),
                )
                .map((i, index, group) => (
                  <div key={i.id}>
                    {(!index || group[index - 1].dueDate !== i.dueDate) && (
                      <h3>
                        {i.dueDate
                          ? format(
                              new Date(i.dueDate + "T12:00"),
                              "EEE, MMM d, yyyy",
                            )
                          : "No due date"}
                      </h3>
                    )}
                    <Entry i={i} m={source.get(i.memoId)} />
                  </div>
                ))}
            </section>
          ))}
      </>
    );
  }
  const results = list.slice(0, page ? undefined : 3);
  return (
    <>
      {page ? (
        <>
          <h1>
            {page === "projects"
              ? name(id)
              : page[0].toUpperCase() + page.slice(1)}
          </h1>
          {page === "projects" ? (
            <>
              <p>{projects.find((p) => p.id === id)?.description}</p>
              <button onClick={() => go("projects")}>← All projects</button>
              <p>
                {list.length} {list.length === 1 ? "memo" : "memos"} ·{" "}
                {clock(list.reduce((n, m) => n + m.duration, 0))} recorded
              </p>
              {["To-do", "Idea", "Decision", "Question"].map((kind) => {
                const notes = all.filter((i) => i.type === kind);
                return notes.length ? (
                  <section key={kind}>
                    <h2>{kind}s</h2>
                    {notes.map((i) => (
                      <Entry key={i.id} i={i} m={source.get(i.memoId)} />
                    ))}
                  </section>
                ) : null;
              })}
              <h2>Memos</h2>
            </>
          ) : (
            filters
          )}
        </>
      ) : (
        <div className="recent">
          <h2>Recent memos</h2>
          <button onClick={() => go("timeline")}>View timeline →</button>
        </div>
      )}
      {page === "calendar" && (
        <section>
          <div className="row">
            <button onClick={() => changeMonth(-1)}>← Previous</button>
            {format(month, "MMMM yyyy")}
            <button onClick={() => changeMonth(1)}>Next →</button>
            <button
              onClick={() => {
                move(new Date());
                select(day(new Date()));
              }}
            >
              Today
            </button>
          </div>
          <div className="calendar">
            {"SMTWTFS".split("").map((x, i) => (
              <small key={i}>{x}</small>
            ))}
            {Array.from({ length: getDaysInMonth(month) }, (_, i) => {
              const d = addDays(startOfMonth(month), i),
                a = activity.get(day(d));
              return (
                <button
                  key={i}
                  aria-label={
                    format(d, "MMMM d, yyyy") +
                    (a === undefined ? "" : a ? ", audio" : ", memos")
                  }
                  aria-current={isToday(d) ? "date" : undefined}
                  aria-pressed={day(d) === date}
                  style={{ gridColumnStart: i ? undefined : d.getDay() + 1 }}
                  className={
                    day(d) === date ? "primary" : isToday(d) ? "selected" : ""
                  }
                  onClick={() => select(day(d))}
                >
                  {i + 1}
                  {a !== undefined && (
                    <span aria-hidden className="activityDot" />
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}
      {!results.length && (
        <section className="empty">
          <NotebookPen />
          <p>
            {page === "calendar" && date
              ? "No memos on this day."
              : page === "projects"
                ? "No memos in this project."
                : ms.length
                  ? "No matching memos."
                  : "Your first memo will appear here. Record, drop an audio file or paste text to begin."}
          </p>
        </section>
      )}
      {results.slice(0, limit).map((m, idx) => {
        const a = items(m.id);
        return (
          <div key={m.id} className="memoLine">
            {page === "timeline" &&
              (!idx ||
                day(results[idx - 1].createdAt) !== day(m.createdAt)) && (
                <h2 className="dateHeading">
                  {isToday(m.createdAt)
                    ? "Today"
                    : isYesterday(m.createdAt)
                      ? "Yesterday"
                      : day(m.createdAt)}
                </h2>
              )}
            <div className="entry">
              <small>
                {format(m.createdAt, "MMM d, yyyy · HH:mm")}{" "}
                {m.duration ? clock(m.duration) : m.source} {name(m.projectId)}{" "}
                {m.mood} · {a.length} {a.length === 1 ? "item" : "items"}{" "}
                {Array.from(new Set(a.map((i) => i.type))).join(" · ")}
              </small>
              <h3>
                <button onClick={() => go("memos/" + m.id)}>{m.title}</button>
              </h3>
              <p>{m.transcript.slice(0, 155)}</p>

              <button onClick={() => remove(m.id)}>Delete</button>
            </div>
          </div>
        );
      })}
      {results.length > limit && (
        <button onClick={() => more(limit + 40)}>Show more memos</button>
      )}
    </>
  );
}
