import { generateSW } from "workbox-build";
import fs from "node:fs";
const { warnings } = await generateSW({
  globDirectory: ".next/static",
  manifestTransforms: [
    async (entries) => ({
      manifest: entries.map((entry) => ({
        ...entry,
        url: entry.url.replaceAll("[", "%5B").replaceAll("]", "%5D"),
      })),
      warnings: [],
    }),
  ],
  globPatterns: ["**/*.{js,css,woff2}"],
  modifyURLPrefix: { "": "/_next/static/" },
  additionalManifestEntries: [
    "/app",
    "/",
    "/manifest.json",
    ...fs
      .readdirSync("public")
      .filter((x) => /^(ort-|model-worker|icon-)/.test(x))
      .map((x) => "/" + x),
  ].map((url) => ({
    url,
    revision: fs.readFileSync(".next/BUILD_ID", "utf8"),
  })),
  maximumFileSizeToCacheInBytes: 30000000,
  swDest: "public/sw.js",
  navigateFallback: "/app",
  navigateFallbackAllowlist: [/^\/app(?:\/|$)/],
  clientsClaim: true,
  cleanupOutdatedCaches: true,
});
console.log(warnings);

const sw = fs.readFileSync("public/sw.js", "utf8");
if (
  !sw.includes("%5B%5B...path%5D%5D/") ||
  sw.includes("[[...path]]/") ||
  warnings.length
)
  throw Error("Check application precache paths and sizes");
