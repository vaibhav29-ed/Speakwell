import Fuse from "fuse.js";
export function searchIndex<T extends { fields: string[] }>(list: T[]) {
  return new Fuse(list, {
    keys: ["fields"],
    includeMatches: true,
    ignoreLocation: true,
    threshold: 0.34,
  });
}
