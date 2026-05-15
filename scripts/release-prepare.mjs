import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cleanEnv = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !key.startsWith("npm_") && key !== "INIT_CWD")
);

if (process.platform === "win32") {
  execFileSync("C:\\WINDOWS\\System32\\WindowsPowerShell\\v1.0\\powershell.exe", [
    "-NoProfile",
    "-Command",
    "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; npm.cmd run build"
  ], {
    cwd: root,
    stdio: "inherit",
    env: cleanEnv
  });
} else {
  execFileSync("npm", ["run", "build"], {
    cwd: root,
    stdio: "inherit",
    env: cleanEnv
  });
}

await import("./prepare-release.mjs");
