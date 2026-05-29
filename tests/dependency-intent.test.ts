import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("dependency intent", () => {
  const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  const intent = readFileSync("docs/maintenance/dependency-intent.md", "utf8");
  const maintenanceIndex = readFileSync("docs/maintenance/README.md", "utf8");

  it("documents intentional dependencies that are not directly imported", () => {
    assert.match(packageJson.devDependencies?.["chartjs-plugin-annotation"] ?? "", /^\^3\.1\.0/);
    assert.match(intent, /\| `chartjs-plugin-annotation` \| devDependency \|/);
    assert.match(intent, /not directly imported by current runtime source/);
    assert.match(intent, /Direct runtime import previously pushed `main\.js` over the bundle gate/);
    assert.match(intent, /Keep as intentional dev dependency/);
  });

  it("keeps runtime and tooling dependency decisions explicit", () => {
    assert.match(packageJson.dependencies?.["chart.js"] ?? "", /^\^4\./);
    assert.match(intent, /\| `chart\.js` \| dependency \|/);
    assert.match(intent, /\| `playwright-core` \| devDependency \|/);
    assert.match(intent, /A dependency that is neither imported nor listed here should be treated as removal candidate/);
    assert.match(maintenanceIndex, /\[依赖意图\]\(\.\/dependency-intent\.md\)/);
  });
});
