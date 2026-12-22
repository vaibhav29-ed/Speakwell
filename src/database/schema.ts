import { z } from "zod";
const id = z.uuid(),
  time = z.number().nonnegative(),
  str = z.string(),
  list = z.array(str),
  base = { id, createdAt: time, updatedAt: time };
export const kinds = [
  "To-do",
  "Idea",
  "Decision",
  "Question",
  "Highlight",
] as const;
const memo = z.object({
  ...base,
  title: str,
  originalTranscript: str,
  transcript: str,
  summary: str,
  projectId: id.nullable(),
  source: str,
  mood: str,
  duration: time,
  topics: list,
  tags: list,
  processingStatus: str,
});
const item = z.object({
  ...base,
  memoId: id,
  type: z.enum(kinds),
  content: str,
  completed: z.boolean(),
  dueDate: z.union([z.literal(""), z.iso.date()]),
  sourceStart: time,
  sourceEnd: time,
  sourceText: str,
  manual: z.boolean(),
  hidden: z.boolean(),
  completedAt: time.optional(),
});
const project = z.object({
  ...base,
  name: str,
  description: str,
  keywords: list,
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
});
const settings = z.object({
  id,
  theme: z.enum(["light", "dark", "system"]),
  language: str,
  transcriptionMode: z.enum(["local", "live", "manual"]),
  webgpu: z.boolean().optional(),
  modelPreference: z.enum(["tiny", "base", "small"]),
  privacyPreferences: z.boolean(),
  noise: z.boolean(),
  retentionDays: z
    .union([z.literal(0), z.literal(30), z.literal(90)])
    .optional(),
});
const audio = z.object({
  id,
  memoId: id,
  duration: time,
  size: time,
  mimeType: z.string().regex(/^audio\/[\w.+-]+(?:;[^\r\n]*)?$/i),
  createdAt: time,
  data: z.base64(),
});
export const backup = z.object({
  version: z.union([z.literal(1), z.literal(2)]),
  memos: memo.array(),
  projects: project.array(),
  items: item.array(),
  settings: settings.array().max(1),
  audio: audio.array().optional(),
});
export type Memo = z.infer<typeof memo>;
export type Project = z.infer<typeof project>;
export type Item = z.infer<typeof item>;
export type Settings = z.infer<typeof settings>;
export type RecordingData = Omit<z.infer<typeof audio>, "data"> & {
  audioBlob: Blob;
};
