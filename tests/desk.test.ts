import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import brand from "../brand.json" with { type: "json" };
import { createMockAdapter, STORAGE_KEY } from "../examples/adapters/mock/store.ts";
import { project } from "../examples/adapters/mock/logic.ts";
import { createSeed } from "../examples/adapters/mock/seed.ts";

function memory(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? (map.get(key) as string) : null;
    },
    key(index: number) {
      return [...map.keys()][index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

test("approve updates the agent and undo puts the decision back", () => {
  let now = 1_000_000;
  const commits: string[] = [];
  const client = createMockAdapter({
    storage: memory(),
    now: () => now,
    undoMs: 15_000,
    onCommit: (event) => commits.push(event.type === "result" ? event.result.outcome : event.type),
  });
  client.approve("dec-linkedin");
  const during = client.getState().snapshot;
  assert.equal(during.decisions.some((item) => item.id === "dec-linkedin"), false);
  assert.equal(during.agents.find((item) => item.id === "linkedin")?.status, "done");
  assert.equal(commits.length, 0);
  client.undo();
  const after = client.getState().snapshot;
  assert.equal(after.decisions.some((item) => item.id === "dec-linkedin"), true);
  assert.equal(after.agents.find((item) => item.id === "linkedin")?.status, "needs_you");
  client.dispose();
});

test("the undo window commits once", () => {
  const commits: string[] = [];
  const client = createMockAdapter({
    storage: memory(),
    now: () => 5_000,
    onCommit: (event) => commits.push(event.type === "result" ? event.result.outcome : "instruction"),
  });
  client.reject("dec-email");
  assert.equal(client.getState().snapshot.agents.find((item) => item.id === "email")?.status, "working");
  client.commitNow();
  client.commitNow();
  assert.deepEqual(commits, ["rejected"]);
  client.dispose();
});

test("a second choice commits the first", () => {
  const commits: string[] = [];
  const client = createMockAdapter({
    storage: memory(),
    now: () => 5_000,
    onCommit: (event) => commits.push(event.type === "result" ? event.result.decisionId : "instruction"),
  });
  client.approve("dec-linkedin");
  client.approve("dec-email");
  assert.deepEqual(commits, ["dec-linkedin"]);
  client.dispose();
});

test("ask and instruct", () => {
  const client = createMockAdapter({ storage: memory(), now: () => 5_000 });
  client.ask("dec-website", "Make it shorter");
  const site = client.getState().snapshot.agents.find((item) => item.id === "website");
  assert.equal(site?.status, "working");
  assert.equal(site?.doing, "Make it shorter");
  client.instruct("calendar", "Try again in the morning");
  const calendar = client.getState().snapshot.agents.find((item) => item.id === "calendar");
  assert.equal(calendar?.doing, "Try again in the morning");
  client.dispose();
});

test("spanish projection and image path", () => {
  const snap = project(createSeed(), "es", Date.UTC(2026, 11, 14, 9, 0, 0), "/desk/");
  const linkedin = snap.decisions.find((item) => item.id === "dec-linkedin");
  assert.equal(linkedin?.yesLabel, "Sí, publicarla");
  assert.equal(linkedin?.preview.type, "image");
  if (linkedin?.preview.type === "image") {
    assert.equal(linkedin.preview.src, "/desk/samples/tuesday-note-es.svg");
  }
  assert.equal(snap.agents.length, 12);
});

test("choices survive a reload until the window ends", () => {
  const storage = memory();
  const first = createMockAdapter({ storage, now: () => 10_000, undoMs: 15_000 });
  first.edit("dec-website", "Tea is at 4.");
  first.dispose();
  const commits: string[] = [];
  const second = createMockAdapter({
    storage,
    now: () => 12_000,
    undoMs: 15_000,
    onCommit: () => commits.push("sent"),
  });
  assert.equal(second.getState().undo !== null, true);
  assert.equal(second.getState().snapshot.decisions.some((item) => item.id === "dec-website"), false);
  second.dispose();
  const third = createMockAdapter({
    storage,
    now: () => 40_000,
    onCommit: (event) => commits.push(event.type === "result" ? event.result.outcome : "instruction"),
  });
  assert.equal(third.getState().undo, null);
  assert.deepEqual(commits, ["edited"]);
  assert.equal(storage.getItem(STORAGE_KEY)?.includes("dec-website"), false);
  third.dispose();
});

test("package name matches brand.json", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { name: string };
  assert.equal(pkg.name, brand.packageName);
  assert.equal(brand.productName.length > 0, true);
  assert.equal(brand.tagline.length > 0, true);
});

test("example snapshot has the protocol fields", () => {
  const example = JSON.parse(readFileSync(new URL("../protocol/examples/snapshot.json", import.meta.url), "utf8")) as {
    agents: Array<{ status: string; doing: string; needs: string; finished: string }>;
    decisions: Array<{ happensIfYes: string }>;
    activity: unknown[];
  };
  assert.equal(example.agents[0]?.status, "needs_you");
  assert.equal(typeof example.agents[0]?.doing, "string");
  assert.equal(typeof example.agents[0]?.needs, "string");
  assert.equal(typeof example.agents[0]?.finished, "string");
  assert.equal(typeof example.decisions[0]?.happensIfYes, "string");
  assert.equal(example.activity.length > 0, true);
});
