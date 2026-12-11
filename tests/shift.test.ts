import test from "node:test";
import assert from "node:assert/strict";
import { dailyCase, earnedDaily, rounds } from "../src/game/shift.ts";
import { createState } from "../src/game/simulation.ts";

test("daily rotation covers the six cases and excludes practice", () => {
  assert.equal(new Set(Array.from({length: 6}, (_, i) => dailyCase(i))).size, 6);
  assert.equal(rounds.includes("lab"), false);
  assert.equal(dailyCase(6), dailyCase(0));
});

test("daily award requires success, standard, matching day and grade", () => {
  const run = createState(dailyCase(0), true, 1, "attending");
  assert.equal(earnedDaily(run, 0), false);
  run.status = "success";
  assert.equal(earnedDaily(run, 0), true);
  assert.equal(earnedDaily(run, 1), false);
  assert.equal(earnedDaily({...run, difficulty: "resident"}, 0), false);
  assert.equal(earnedDaily({...run, injury: 1}, 0), false);
});
