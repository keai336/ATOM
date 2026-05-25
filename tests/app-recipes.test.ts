import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { appRecipeFromAction, appRecipes, findAppRecipe } from "../src/apps/app-recipes";
import type { AppActionTemplate } from "../src/apps/app-actions";
import { createDefaultAppPackageRegistry } from "../src/apps/app-registry";
import { createDefaultApplicationContractRegistry } from "../src/contracts/application-contracts";
import { createDefaultAtomRegistry, createDefaultObjectRegistry } from "../src/parser/registries";

describe("app recipes", () => {
  it("adapts app-owned actions without replacing their render behavior", () => {
    const registry = createActionRegistry();
    const action = registry.findAction("wallet.bill");
    assert.ok(action);
    const recipe = findAppRecipe(registry.actions(), "wallet.bill");
    assert.ok(recipe);
    assert.equal(recipe.kind, "fact");
    assert.equal(recipe.target, "editor");
    assert.equal(recipe.action, action);
    assert.equal(
      recipe.action.render({ date: "2026-05-25", description: "coffee", amount: -20, wallet: "cash" }, { currentDate: "2026-05-25" }),
      action.render({ date: "2026-05-25", description: "coffee", amount: -20, wallet: "cash" }, { currentDate: "2026-05-25" })
    );
  });

  it("separates creation, fact insertion, and view insertion surfaces", () => {
    const actions = createActionRegistry().actions();
    const createIds = appRecipes(actions, { kind: "create", target: "new-note" }).map((recipe) => recipe.actionId);
    const factIds = appRecipes(actions, { kind: "fact", target: "editor" }).map((recipe) => recipe.actionId);
    const viewIds = appRecipes(actions, { kind: "view", target: "editor" }).map((recipe) => recipe.actionId);
    assert.ok(createIds.includes("wallet.create"));
    assert.ok(factIds.includes("wallet.bill"));
    assert.ok(viewIds.includes("finance.view"));
    assert.ok(!createIds.includes("wallet.bill"));
    assert.ok(!factIds.includes("wallet.create"));
  });

  it("does not publish developer-only actions as user recipes", () => {
    const developerAction: AppActionTemplate = {
      id: "developer.raw",
      appId: "developer",
      category: "developer",
      mode: "developer",
      label: "Raw",
      description: "Raw template",
      fields: [],
      render: () => ""
    };
    assert.equal(appRecipeFromAction(developerAction), null);
  });
});

function createActionRegistry() {
  return createDefaultAppPackageRegistry({
    atomTypes: createDefaultAtomRegistry().list(),
    objectTypes: createDefaultObjectRegistry().list(),
    contracts: createDefaultApplicationContractRegistry().list()
  });
}
