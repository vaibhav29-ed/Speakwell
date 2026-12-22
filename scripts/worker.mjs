import { build } from "esbuild";
import fs from "node:fs";
fs.mkdirSync("public", { recursive: true });
await build({
  stdin: {
    contents: fs.readFileSync("src/workers/model.js", "utf8"),
    sourcefile: "model.js",
  },
  plugins: [
    {
      name: "local-worker-inputs",
      setup(builder) {
        const inputs = new Map([
          [
            "@huggingface/transformers",
            "node_modules/@huggingface/transformers/dist/transformers.min.js",
          ],
          ["../engines/pcm", "src/engines/pcm.ts"],
          ["../engines/quality", "src/engines/quality.ts"],
        ]);
        builder.onResolve({ filter: /.*/ }, ({ path }) =>
          inputs.has(path)
            ? { path: inputs.get(path), namespace: "worker" }
            : undefined,
        );
        builder.onLoad({ filter: /.*/, namespace: "worker" }, ({ path }) => ({
          contents: fs.readFileSync(path, "utf8"),
          loader: path.endsWith(".ts") ? "ts" : "js",
        }));
      },
    },
  ],
  bundle: true,
  platform: "browser",
  format: "esm",
  outfile: "public/model-worker.js",
  minify: true,
});
for (const file of fs.readdirSync("node_modules/onnxruntime-web/dist"))
  if (/simd-threaded.*\.(wasm|mjs)$/.test(file))
    fs.copyFileSync(
      "node_modules/onnxruntime-web/dist/" + file,
      "public/" + file,
    );
import sharp from "sharp";
for (const n of [192, 512])
  await sharp("public/mark.svg")
    .resize(n)
    .png()
    .toFile("public/icon-" + n + ".png");
