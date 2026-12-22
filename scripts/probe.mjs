// Run after npm run build. Only public model files are requested remotely.
import { chromium } from "playwright";
import fs from "node:fs";
import pathLib from "node:path";
const runs = Number(process.env.SPEAKWELL_RUNS || 3);
if (!Number.isInteger(runs) || runs < 1 || runs > 50)
  throw Error("Set SPEAKWELL_RUNS between 1 and 50");
const weights = process.env.SPEAKWELL_MODELS;

import ts from "typescript";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
  const page = await browser.newPage();
  await page.addInitScript(() => {
    window.process = { env: { NODE_ENV: "test" } };
  });
  page.on("console", async (msg) => {
    if (msg.type() === "debug")
      console.log(await Promise.all(msg.args().map((a) => a.jsonValue())));
  });
  await page.route("http://localhost/**", async (route) => {
    const file = new URL(route.request().url()).pathname.slice(1);
    if (!file)
      return route.fulfill({
        contentType: "text/html",
        body: "<title>Audio diagnostics</title>",
      });
    if (["decode", "quality"].includes(file))
      return route.fulfill({
        contentType: "text/javascript",
        body: ts.transpile(
          fs.readFileSync("src/engines/" + file + ".ts", "utf8"),
          { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
        ),
      });
    if (/^(model-worker\.js|ort-[\w.-]+)$/.test(file))
      return route.fulfill({ path: "public/" + file });
    return route.abort();
  });
  if (weights) {
    await page.route("https://huggingface.co/**", (route) => {
      const m = new URL(route.request().url()).pathname.match(
        /^\/onnx-community\/(whisper-(?:base|tiny|small))\/resolve\/main\/((?:onnx\/)?[a-zA-Z0-9_-]+\.(?:json|onnx))$/,
      );
      if (!m) return route.abort();
      const path = pathLib.join(weights, m[1], m[2]);
      return fs.existsSync(path)
        ? route.fulfill({
            path,
            headers: { "access-control-allow-origin": "*" },
          })
        : route.fulfill({
            status: 404,
            body: "Missing model asset",
            headers: { "access-control-allow-origin": "*" },
          });
    });
  }
  await page.goto("http://localhost/");
  if (weights && process.env.SPEAKWELL_MODEL) {
    const model = process.env.SPEAKWELL_MODEL;
    if (!["tiny", "base", "small"].includes(model))
      throw Error("Unknown model");
    // Large ONNX files exceed the browser debugging transport limit in a single response.
    for (const file of [
      "encoder_model_quantized.onnx",
      "decoder_model_merged_quantized.onnx",
      ...(process.env.SPEAKWELL_WASM_ONLY
        ? []
        : ["encoder_model.onnx", "decoder_model_merged_q4.onnx"]),
    ]) {
      const local = pathLib.join(weights, "whisper-" + model, "onnx", file);
      if (!fs.existsSync(local) || fs.statSync(local).size < 60000000) continue;
      const data = fs.readFileSync(local);
      await page.evaluate(() => {
        window.parts = [];
      });
      for (let start = 0; start < data.length; start += 2 ** 21)
        await page.evaluate(
          (b64) => window.parts.push(Uint8Array.fromBase64(b64)),
          data.subarray(start, start + 2 ** 21).toString("base64"),
        );
      await page.evaluate(
        async ({ file, model }) => {
          const cache = await caches.open("transformers-cache");
          await cache.put(
            "https://huggingface.co/onnx-community/whisper-" +
              model +
              "/resolve/main/onnx/" +
              file,
            new Response(new Blob(window.parts)),
          );
          delete window.parts;
        },
        { file, model },
      );
    }
  }
  const probe = await page.evaluate(async () => {
    const { decode } = await import("/decode");
    const signal = new AbortController().signal;
    function wav(hz) {
      const data = new ArrayBuffer(44 + 48000 * 4),
        v = new DataView(data);
      function tag(n, t) {
        for (let i = 0; i < t.length; i++) v.setUint8(n + i, t.charCodeAt(i));
      }
      tag(0, "RIFF");
      v.setUint32(4, data.byteLength - 8, true);
      tag(8, "WAVEfmt ");
      v.setUint32(16, 16, true);
      v.setUint16(20, 1, true);
      v.setUint16(22, 2, true);
      v.setUint32(24, 48000, true);
      v.setUint32(28, 192000, true);
      v.setUint16(32, 4, true);
      v.setUint16(34, 16, true);
      tag(36, "data");
      v.setUint32(40, 192000, true);
      for (let i = 0; i < 48000; i++)
        v.setInt16(
          44 + 4 * i,
          Math.sin((i * 2 * Math.PI * hz) / 48000) * 16384,
          true,
        );
      return new Blob([data], { type: "audio/wav" });
    }
    const pcm = await decode(wav(440), signal);
    window.samples = pcm;
    const rejected = [];
    for (const f of [wav(0), new Blob(["broken"]), new Blob([])])
      try {
        await decode(f, signal);
      } catch (e) {
        rejected.push(e.message);
      }
    return {
      length: pcm.length,
      peak: Math.max(...pcm),
      rejected,
      gpu: !!(await navigator.gpu?.requestAdapter()),
    };
  });
  console.log(probe);
  assert.equal(probe.length, 16000);
  assert.ok(Math.abs(probe.peak - 0.25) < 0.01);
  assert.equal(probe.rejected.length, 3);
  let failures = 0;
  for (const path of process.argv.slice(2).length
    ? process.argv.slice(2)
    : [null]) {
    const language = path?.split("=")[0] || "en";
    if (path)
      await page.evaluate(
        async (b64) => {
          const { decode } = await import("/decode");
          window.samples = await decode(
            new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))]),
            new AbortController().signal,
          );
        },
        fs.readFileSync(path.slice(language.length + 1)).toString("base64"),
      );
    const reference =
      path && fs.existsSync(path.slice(language.length + 1) + ".txt")
        ? fs.readFileSync(path.slice(language.length + 1) + ".txt", "utf8")
        : null;
    for (let run = 1; run <= runs; run++)
      for (const model of process.env.SPEAKWELL_MODEL
        ? [process.env.SPEAKWELL_MODEL]
        : ["tiny", "base"])
        for (const device of process.env.SPEAKWELL_WASM_ONLY
          ? ["wasm"]
          : ["webgpu", "wasm"]) {
          const result = await page.evaluate(
            async ({ device, language, model, reference, showText }) => {
              const { validateTranscript } = await import("/quality");
              return new Promise((resolve) => {
                const worker = new Worker("/model-worker.js", {
                    type: "module",
                  }),
                  job = crypto.randomUUID();
                let transcript = "",
                  stage = "boot",
                  wer = null;
                const start = performance.now();
                const timer = setTimeout(() => end("timeout"), 180000);
                function end(status) {
                  clearTimeout(timer);
                  worker.terminate();
                  resolve({
                    stage,
                    status,
                    ms: Math.round(performance.now() - start),
                    wer,
                    ...(showText ? { transcript } : {}),
                  });
                }
                worker.onerror = (e) => end(e.message || "worker error");
                worker.onmessage = ({ data }) => {
                  if (data.job !== job) return;
                  if (data.kind === "error") return end(data.detail);
                  if (data.kind === "final") {
                    try {
                      validateTranscript(
                        data.detail,
                        window.samples.length / 16000,
                        language,
                      );
                      if (reference) {
                        transcript = data.detail;
                        const words = (t) =>
                          t
                            .toLowerCase()
                            .normalize("NFKC")
                            .match(/[\p{L}\p{M}\p{N}]+/gu) || [];
                        const ref = words(reference),
                          out = words(data.detail);
                        let row = Array.from(
                          { length: out.length + 1 },
                          (_, i) => i,
                        );
                        for (const token of ref) {
                          let last = row[0]++;
                          for (let i = 1; i <= out.length; i++) {
                            const old = row[i];
                            row[i] = Math.min(
                              row[i] + 1,
                              row[i - 1] + 1,
                              last + Number(token !== out[i - 1]),
                            );
                            last = old;
                          }
                        }
                        wer = ref.length ? row[out.length] / ref.length : null;
                      }
                      end("validated");
                    } catch (e) {
                      end(e.message);
                    }
                    return;
                  }
                  stage = data.kind;
                };
                worker.postMessage({
                  device,
                  job,
                  model,
                  language,
                  pcm: window.samples.slice(),
                });
              });
            },
            {
              device,
              language,
              model,
              reference,
              showText: process.env.SPEAKWELL_SHOW_TEXT === "1",
            },
          );
          console.log({ run, device, language, model, ...result });
          if (result.status !== "validated") failures++;
        }
  }
  if (failures) process.exitCode = 1;
} finally {
  await browser.close();
}
