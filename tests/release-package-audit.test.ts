import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

describe("release package static audit", () => {
  const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as {
    scripts?: Record<string, string>;
    version: string;
  };
  const script = readFileSync("scripts/audit-release-package.mjs", "utf8");

  it("exposes a strict release package audit command", () => {
    assert.equal(packageJson.scripts?.["audit:release-package"], "node scripts/audit-release-package.mjs --strict");
    for (const id of [
      "required-files",
      "version-match",
      "main-bundle-version",
      "workspace-version-match",
      "changelog-entry",
      "no-dev-materials",
      "app-package-assets"
    ]) {
      assert.match(script, new RegExp(id));
    }
    assert.match(script, /plugin-release-package-/);
  });

  it("validates required release files, versions, and excluded dev materials", () => {
    const dir = mkdtempSync(join(tmpdir(), "atom-release-audit-"));
    const packageDir = join(dir, "package");
    const reportsDir = join(dir, "reports");
    mkdirSync(join(packageDir, "apps", "events"), { recursive: true });
    mkdirSync(reportsDir, { recursive: true });

    writeFileSync(join(packageDir, "manifest.json"), JSON.stringify({
      id: "atom",
      name: "atom",
      version: packageJson.version,
      minAppVersion: "1.8.0"
    }, null, 2), "utf8");
    writeFileSync(join(packageDir, "package.json"), JSON.stringify({
      name: "atom",
      version: packageJson.version
    }, null, 2), "utf8");
    writeFileSync(join(packageDir, "main.js"), `console.log('atom ${packageJson.version}');\n`, "utf8");
    writeFileSync(join(packageDir, "styles.css"), ".atom-fixture { display: block; }\n", "utf8");
    writeFileSync(join(packageDir, "apps", "events", "atom-app.json"), "{}\n", "utf8");

    const zipPath = join(dir, `atom-${packageJson.version}.zip`);
    createZip(packageDir, zipPath);

    const jsonPath = join(reportsDir, "release-package.json");
    const mdPath = join(reportsDir, "release-package.md");
    execFileSync(process.execPath, [
      "scripts/audit-release-package.mjs",
      "--zip",
      zipPath,
      "--expected-version",
      packageJson.version,
      "--json",
      jsonPath,
      "--md",
      mdPath,
      "--strict"
    ], { cwd: process.cwd(), stdio: "pipe" });

    const report = JSON.parse(readFileSync(jsonPath, "utf8")) as {
      summary: { failed: number };
      checks: Array<{ id: string; status: string; detail: string }>;
      files: string[];
    };
    assert.equal(report.summary.failed, 0);
    assert.equal(report.checks.find((check) => check.id === "version-match")?.status, "pass");
    assert.equal(report.checks.find((check) => check.id === "main-bundle-version")?.status, "pass");
    assert.equal(report.checks.find((check) => check.id === "workspace-version-match")?.status, "pass");
    assert.equal(report.checks.find((check) => check.id === "changelog-entry")?.status, "pass");
    assert.equal(report.checks.find((check) => check.id === "no-dev-materials")?.status, "pass");
    assert.ok(report.files.includes("apps/events/atom-app.json"));
    assert.match(readFileSync(mdPath, "utf8"), /Plugin Release Package Audit/);
  });
});

function createZip(sourceDir: string, destinationPath: string) {
  if (process.platform === "win32") {
    execFileSync("C:\\WINDOWS\\System32\\WindowsPowerShell\\v1.0\\powershell.exe", [
      "-NoProfile",
      "-Command",
      `[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; Compress-Archive -Path ${psQuote(`${sourceDir}\\*`)} -DestinationPath ${psQuote(destinationPath)} -Force`
    ], { stdio: "pipe" });
    return;
  }
  execFileSync("zip", ["-qr", destinationPath, "."], { cwd: sourceDir, stdio: "pipe" });
}

function psQuote(value: string) {
  return `'${value.replace(/'/g, "''")}'`;
}
