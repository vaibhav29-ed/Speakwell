// Isolate the local ORT runtime and worker assets from Whisper weights.
import { chromium } from "playwright";
import assert from "node:assert/strict";
// Check the installed library's actual decoding processors, without any model downloads.
const { PreTrainedModel, Tensor } = await import("@huggingface/transformers");
const proto = PreTrainedModel.prototype;
for (const bad_words_ids of [null, [[7]]]) {
  const cfg = proto._prepare_generation_config.call(
    { config: {}, generation_config: { suppress_tokens: [7] } },
    null,
    { bad_words_ids },
  );
  const logits = new Tensor("float32", new Float32Array(12), [1, 12]);
  const processed = proto._get_logits_processor(cfg, 3)([[1n, 2n, 3n]], logits);
  assert.equal(processed.data[7], bad_words_ids ? -Infinity : 0);
  assert.equal(processed.data[8], 0);
}
console.log("Confirmed Transformers.js 3.8.1 suppression behavior");
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
  const page = await browser.newPage();
  await page.route("http://localhost/**", (route) => {
    const file = new URL(route.request().url()).pathname.slice(1);
    if (!file)
      return route.fulfill({
        body: "<title>ORT smoke</title>",
        contentType: "text/html",
      });
    if (file === "ort.webgpu.min.mjs")
      return route.fulfill({
        path: "node_modules/onnxruntime-web/dist/" + file,
        contentType: "text/javascript",
      });
    if (/^ort-wasm-simd-threaded(.jsep)?\.(wasm|mjs)$/.test(file))
      return route.fulfill({
        path: "public/" + file,
        contentType: file.endsWith("wasm")
          ? "application/wasm"
          : "text/javascript",
      });
    if (file === "test.js")
      return route.fulfill({
        contentType: "text/javascript",
        body: `
import * as ort from "/ort.webgpu.min.mjs"
ort.env.wasm.numThreads=1
ort.env.wasm.wasmPaths=location.origin+"/"
self.onmessage=async ({data})=>{
try{
const session=await ort.InferenceSession.create(data,{executionProviders:["wasm"]})
const result=await session.run({x:new ort.Tensor("float32",Float32Array.of(.125),[1])})
const value=result.y.data[0]
await session.release()
postMessage(value)
}catch(e){postMessage(String(e))}
}`,
      });
    return route.abort();
  });
  await page.goto("http://localhost/");
  // Encode a one-node ONNX Identity graph with one-element float input and output.
  const field = (tag, data) => [tag * 8 + 2, data.length, ...data];
  const info = (name) => [
    ...field(1, [name]),
    ...field(2, field(1, [8, 1, ...field(2, field(1, [8, 1]))])),
  ];
  const graph = [
    ...field(1, [
      ...field(1, [120]),
      ...field(2, [121]),
      ...field(4, Buffer.from("Identity")),
    ]),
    ...field(2, [103]),
    ...field(11, info(120)),
    ...field(12, info(121)),
  ];
  const bytes = [8, 8, ...field(7, graph), ...field(8, [16, 13])];
  for (let run = 1; run <= 3; run++) {
    const value = await page.evaluate(
      (data) =>
        new Promise((resolve, reject) => {
          const worker = new Worker("/test.js", { type: "module" });
          const timer = setTimeout(() => {
            worker.terminate();
            reject(Error("ORT initialization timed out"));
          }, 20000);
          worker.onmessage = (e) => {
            clearTimeout(timer);
            resolve(e.data);
            worker.terminate();
          };
          worker.onerror = (e) => {
            clearTimeout(timer);
            reject(Error(e.message));
            worker.terminate();
          };
          worker.postMessage(new Uint8Array(data));
        }),
      bytes,
    );
    assert.equal(value, 0.125);
    console.log("ORT WASM worker Identity passed", run);
  }
} finally {
  await browser.close();
}
