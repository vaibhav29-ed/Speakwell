import { useState } from "react";
import { db } from "@/database/db";
import { deleteProject } from "@/database/save";
import { go, toast } from "./Notebook";
import type { Project } from "@/database/schema";
export default function Projects({ projects }: { projects: Project[] }) {
  const [editing, set] = useState<Project>(),
    [saving, busy] = useState(false);
  return (
    <>
      <h1>Projects</h1>
      <p>Group new memos by matching their words to project keywords.</p>
      <form
        key={editing?.id || "new"}
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget,
            f = new FormData(form),
            get = (k: string) => String(f.get(k) || "").trim();
          const name = get("name");
          if (
            !name ||
            projects.some(
              (p) =>
                p.name.toLowerCase() === name.toLowerCase() &&
                p.id !== editing?.id,
            )
          )
            return toast("Choose a unique project name.");
          busy(true);
          try {
            const values = {
              name,
              color: get("color"),
              description: get("description"),
              keywords: [
                ...new Set(
                  get("keywords")
                    .split(",")
                    .map((k) => k.trim().toLowerCase())
                    .filter(Boolean),
                ),
              ],
              updatedAt: Date.now(),
            };
            if (editing) {
              if (!(await db.projects.update(editing.id, values)))
                throw Error("Project removed");
            } else
              await db.projects.add({
                ...values,
                id: crypto.randomUUID(),
                createdAt: Date.now(),
              });
            set(undefined);
            form.reset();
            toast(editing ? "Project updated" : "Project created");
          } finally {
            busy(false);
          }
        }}
      >
        <label>
          Project name
          <input
            name="name"
            placeholder="Project name"
            required
            defaultValue={editing?.name}
          />
        </label>
        <label>
          Description
          <input
            name="description"
            placeholder="Description"
            defaultValue={editing?.description}
          />
        </label>
        <label>
          Keywords
          <input
            name="keywords"
            placeholder="Keywords, separated by commas"
            defaultValue={editing?.keywords.join(", ")}
          />
        </label>
        <div className="row">
          <input
            type="color"
            name="color"
            defaultValue={editing?.color || "#575960"}
            aria-label="Color"
          />
          <button className="primary" disabled={saving}>
            {editing ? "Save project" : "Create project"}
          </button>
          {editing && (
            <button type="button" onClick={() => set(undefined)}>
              Cancel
            </button>
          )}
        </div>
      </form>
      {projects.map((p) => (
        <section key={p.id} className="entry">
          <h3>
            <button onClick={() => go("projects/" + p.id)}>
              <span style={{ color: p.color }}>●</span>
              {p.name} ↗
            </button>
          </h3>
          <p>{p.description}</p>
          <small>{p.keywords.join(" · ")}</small>
          <div>
            <button
              onClick={() => {
                set(p);
                window.scrollTo(0, 0);
              }}
            >
              Edit project
            </button>
            <button
              onClick={async () => {
                if (
                  confirm(
                    "Delete " + p.name + "? Its memos will become unassigned.",
                  )
                ) {
                  await deleteProject(p.id);
                  if (editing?.id === p.id) set(undefined);
                  toast("Project deleted. Memos retained.");
                }
              }}
            >
              Delete project
            </button>
          </div>
        </section>
      ))}
    </>
  );
}
