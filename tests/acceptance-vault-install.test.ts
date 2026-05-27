import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

describe("acceptance vault install audit", () => {
  const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as {
    scripts?: Record<string, string>;
    version: string;
  };
  const script = readFileSync("scripts/audit-acceptance-vault-install.mjs", "utf8");

  it("exposes a strict acceptance install command", () => {
    assert.equal(packageJson.scripts?.["audit:acceptance-install"], "node scripts/audit-acceptance-vault-install.mjs --strict");
    assert.match(script, /Plugin Acceptance Vault Install Report/);
    assert.match(script, /no-extra-install-files/);
    assert.match(script, /main-hash-match/);
  });

  it("installs a package zip into a vault plugin directory and validates it", () => {
    const dir = mkdtempSync(join(tmpdir(), "atom-acceptance-install-test-"));
    const packageDir = join(dir, "package");
    const vaultDir = join(dir, "AcceptanceVault");
    const reportsDir = join(dir, "reports");
    mkdirSync(join(packageDir, "apps", "events"), { recursive: true });
    mkdirSync(join(vaultDir, ".obsidian", "plugins", "atom"), { recursive: true });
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

    const jsonPath = join(reportsDir, "acceptance-install.json");
    const mdPath = join(reportsDir, "acceptance-install.md");
    execFileSync(process.execPath, [
      "scripts/audit-acceptance-vault-install.mjs",
      "--zip",
      zipPath,
      "--expected-version",
      packageJson.version,
      "--vault",
      vaultDir,
      "--json",
      jsonPath,
      "--md",
      mdPath,
      "--strict"
    ], { cwd: process.cwd(), stdio: "pipe" });

    const report = JSON.parse(readFileSync(jsonPath, "utf8")) as {
      summary: { failed: number };
      checks: Array<{ id: string; status: string }>;
    };
    assert.equal(report.summary.failed, 0);
    assert.equal(report.checks.find((check) => check.id === "version-match")?.status, "pass");
    assert.equal(report.checks.find((check) => check.id === "main-hash-match")?.status, "pass");
    assert.equal(report.checks.find((check) => check.id === "no-extra-install-files")?.status, "pass");
    assert.match(readFileSync(mdPath, "utf8"), /Plugin Acceptance Vault Install Report/);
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
