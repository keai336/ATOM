import esbuild from "esbuild";
import process from "node:process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import builtins from "builtin-modules";

const watch = process.argv.includes("--watch");
const root = path.dirname(fileURLToPath(import.meta.url));

const context = await esbuild.context({
  banner: {
    js: "/* atom Obsidian runtime */"
  },
  absWorkingDir: root,
  entryPoints: ["src/main.ts"],
  bundle: true,
  external: ["obsidian", "electron", "@codemirror/*", "chart.js", "chart.js/auto", ...builtins],
  format: "cjs",
  target: "es2022",
  logLevel: "info",
  minify: !watch,
  sourcemap: watch ? "inline" : false,
  treeShaking: true,
  outfile: "main.js"
});

if (watch) {
  await context.watch();
} else {
  await context.rebuild();
  await context.dispose();
}
