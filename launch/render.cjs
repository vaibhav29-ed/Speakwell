const fs = require("fs"),
  { spawn } = require("child_process");
(async () => {
  const js = await require("./bundle.cjs")("import './preview.tsx'");
  const b = await require("playwright").chromium.launch({
    executablePath:
      process.env.LOCALAPPDATA +
      "/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-win64/chrome-headless-shell.exe",
    args: ["--disable-frame-rate-limit", "--disable-gpu-vsync"],
  });
  try {
    const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
    p.on("pageerror", (e) => console.error(e.message));
    await p.route("**/*", (r) =>
      r.request().isNavigationRequest()
        ? r.fulfill({
            contentType: "text/html",
            body: '<!doctype html><body style="margin:0"></body>',
          })
        : r.fulfill({
            path:
              "public/" + new URL(r.request().url()).pathname.split("/").pop(),
          }),
    );
    await p.goto("http://localhost/");
    await p.addScriptTag({ content: js });
    await p.waitForFunction(() => window.player, null, { timeout: 4000 });
    await p.waitForTimeout(400);
    const [a, z] = process.argv.slice(2).map(Number),
      render = z > a;
    const proc =
      render &&
      spawn(
        "node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe",
        [
          "-loglevel",
          "error",
          "-y",
          "-f",
          "image2pipe",
          "-framerate",
          "60",
          "-vcodec",
          "mjpeg",
          "-i",
          "-",
          "-threads",
          "3",
          "-pix_fmt",
          "yuv420p",
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-crf",
          "15",
          a + ".mp4",
        ],
        { stdio: ["pipe", "inherit", "inherit"] },
      );
    const c = await p.context().newCDPSession(p);
    for (let i = a; i < (z || a + 1); i++) {
      await p.evaluate(async (i) => {
        window.player.seekTo(i);
        await new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(r)),
        );
        await Promise.all([...document.images].map((x) => x.decode()));
        await document.fonts.ready;
      }, i);
      if (!render)
        console.log(
          await p.evaluate(() =>
            [...document.images].map((x) => [
              x.src,
              x.naturalWidth,
              x.getBoundingClientRect(),
            ]),
          ),
        );
      const buf = Buffer.from(
        (
          await c.send("Page.captureScreenshot", {
            format: "jpeg",
            quality: 96,
            optimizeForSpeed: true,
          })
        ).data,
        "base64",
      );
      if (render) {
        if (!proc.stdin.write(buf))
          await require("events").once(proc.stdin, "drain");
        if (i % 100 === 0) console.log(i);
      } else fs.writeFileSync("test.jpg", buf);
    }
    if (render) proc.stdin.end();
  } finally {
    await b.close();
  }
})();
