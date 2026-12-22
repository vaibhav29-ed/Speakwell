const fs = require("fs"),
  path = require("path");
module.exports = async (contents) =>
  (
    await require("esbuild").build({
      stdin: { contents, loader: "tsx", resolveDir: process.cwd() },
      tsconfigRaw: {},
      jsx: "automatic",
      bundle: true,
      write: false,
      define: { "process.env.NODE_ENV": '"production"' },
      plugins: [
        {
          name: "local",
          setup(b) {
            b.onResolve({ filter: /.*/ }, (a) => ({
              path: require.resolve(
                a.path.startsWith("@/")
                  ? path.resolve("../src", a.path.slice(2))
                  : a.path.startsWith(".")
                    ? path.resolve(a.resolveDir, a.path)
                    : a.path,
                { paths: [a.resolveDir] },
              ),
            }));
            b.onLoad({ filter: /.*/ }, (a) => ({
              contents: fs.readFileSync(a.path, "utf8"),
              loader: a.path.endsWith(".tsx")
                ? "tsx"
                : a.path.endsWith(".ts")
                  ? "ts"
                  : a.path.endsWith(".json")
                    ? "json"
                    : "js",
              resolveDir: path.dirname(a.path),
            }));
          },
        },
      ],
    })
  ).outputFiles[0].text;
require.extensions[".tsx"] = require.extensions[".ts"] =
  require.extensions[".js"];
