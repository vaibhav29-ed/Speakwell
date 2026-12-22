import { useEffect, useState, useMemo } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { searchIndex } from "@/engines/search";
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
import { day, digest } from "@/engines/rules";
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
    [q, type] = useState(""),
    [limit, more] = useState(40),
    [query, search] = useState("");
  useEffect(() => {
    const t = setTimeout(() => search(q.trim()), 220);
    return () => clearTimeout(t);
  }, [q]);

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
    const list = pool
      .filter((m) => !date || date === day(m.createdAt))
      .map((m) => ({
        ...m,
        fields:
          page === "search"
            ? [
                m.title,
                m.transcript,
                ...m.tags,
                ...m.topics,
                name(m.projectId),
                ...items(m.id).map((i) => i.content),
              ]
            : [],
      }));
    const index = page === "search" ? searchIndex(list) : null;
    const activity = new Map<string, boolean>();
    if (page === "calendar")
      for (const m of pool) {
        const k = day(m.createdAt);
        activity.set(k, !!m.duration || !!activity.get(k));
      }
    return { ...data, source, items, name, list, index, activity };
  }, [data, project, date, page]);
  if (!prepared)
    return (
      <div className="skeleton" role="status" aria-label="Loading memos" />
    );
  const { ms, all, projects, source, items, name, list, index, activity } =
    prepared;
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
  if (page === "projects" && !id) return <Projects projects={projects} />;
  if (page === "digest") {
    const start = startOfWeek(month, { weekStartsOn: 1 }),
      week = ms.filter(
        (m) => m.createdAt >= +start && m.createdAt < +addWeeks(start, 1),
      ),
      d = digest(week, all);
    return (
      <>
        <h1>Weekly digest</h1>
        <div className="row">
          <button onClick={() => move(addWeeks(month, -1))}>← Previous</button>
          Week of {day(start)}
          <button onClick={() => move(addWeeks(month, 1))}>Next →</button>
        </div>
        {!week.length && <p>No memos captured this week.</p>}
        <section>
          <h2>
            {d.total} memos · {clock(d.seconds)} recorded
          </h2>
          <p>
            {d.tasks} tasks from these memos · {d.done} completed ({d.rate}%) ·{" "}
            {d.pending} pending
          </p>
          <p>
            {d.ideas} ideas · {d.decisions} decisions
          </p>
          <p>
            Top projects ·{" "}
            {d.projects.map(([k, n]) => name(k) + " (" + n + ")").join(", ") ||
              "None"}
          </p>
          <p>
            Topics ·{" "}
            {d.topics.map(([k, n]) => k + " (" + n + ")").join(", ") || "None"}
          </p>
        </section>
        {Array.from({ length: 7 }, (_, i) => {
          const date = addDays(start, i),
            daily = week.filter((m) => day(m.createdAt) === day(date));
          return (
            <div className="row entry" key={i}>
              {format(date, "EEE d")}{" "}
              <progress value={daily.length} max={week.length || 1} />{" "}
              {daily.length} memos ·{" "}
              {clock(daily.reduce((a, m) => a + m.duration, 0))}
            </div>
          );
        })}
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
        {[false, true].map((done) => (
          <section key={String(done)}>
            <h2>{done ? "Completed" : "Pending"}</h2>
            {!tasks.some((i) => i.completed === done) && <p>No tasks here.</p>}
            {tasks
              .filter((i) => i.completed === done)
              .map((i) => (
                <Entry key={i.id} i={i} m={source.get(i.memoId)} />
              ))}
          </section>
        ))}
      </>
    );
  }
  const results =
    query && index
      ? index.search(query)
      : list
          .slice(0, page ? undefined : 3)
          .map((item) => ({ item, matches: undefined }));
  return (
    <>
      {page ? (
        <>
          <h1>
            {page === "projects"
              ? name(id)
              : page[0].toUpperCase() + page.slice(1)}
          </h1>
          {page === "search" && (
            <input
              aria-label="Search your notebook"
              placeholder="Search your notebook"
              value={q}
              onChange={(e) => type(e.target.value)}
            />
          )}
          {page === "projects" ? (
            <>
              <p>{projects.find((p) => p.id === id)?.description}</p>
              <button onClick={() => go("projects")}>← All projects</button>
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
                  aria-pressed={day(d) === date}
                  style={{ gridColumnStart: i ? undefined : d.getDay() + 1 }}
                  className={
                    day(d) === date ? "primary" : isToday(d) ? "selected" : ""
                  }
                  onClick={() => select(day(d))}
                >
                  {i + 1}
                  {a === undefined ? "" : a ? " ♪" : " •"}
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
            {query
              ? "No matches. Try a shorter phrase or clear the filters."
              : ms.length
                ? "No matching memos."
                : "Your first memo will appear here."}
          </p>
        </section>
      )}
      {results.slice(0, limit).map(({ item: m, matches }, idx) => {
        const a = items(m.id),
          match = matches?.[0],
          v = match?.value || "",
          range = match?.indices[0];
        return (
          <div key={m.id}>
            {page === "timeline" &&
              (!idx ||
                day(results[idx - 1].item.createdAt) !== day(m.createdAt)) && (
                <h2>
                  {isToday(m.createdAt)
                    ? "Today"
                    : isYesterday(m.createdAt)
                      ? "Yesterday"
                      : day(m.createdAt)}
                </h2>
              )}
            <div className="entry">
              <small>
                {format(m.createdAt, "MMM d, yyyy · HH:mm")} {clock(m.duration)}{" "}
                {name(m.projectId)} {m.mood} · {a.length} items
              </small>
              <h3>
                <button onClick={() => go("memos/" + m.id)}>{m.title}</button>
              </h3>
              <p>
                {range ? (
                  <>
                    {v.slice(Math.max(0, range[0] - 40), range[0])}
                    <mark>{v.slice(range[0], range[1] + 1)}</mark>
                    {v.slice(range[1] + 1, range[1] + 81)}
                  </>
                ) : (
                  m.transcript.slice(0, 135)
                )}
              </p>
              <button onClick={() => go("memos/" + m.id)}>Edit</button>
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
