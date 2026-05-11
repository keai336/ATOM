import esbuild from "esbuild";
import process from "node:process";
import builtins from "builtin-modules";

const watch = process.argv.includes("--watch");

const context = await esbuild.context({
  banner: {
    js: "/* LifeOS IndexedDB Runtime */"
  },
  entryPoints: ["src/main.ts"],
  bundle: true,
  external: ["obsidian", "electron", "@codemirror/*", ...builtins],
  format: "cjs",
  target: "es2022",
  logLevel: "info",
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

