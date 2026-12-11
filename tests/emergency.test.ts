import test from "node:test";
import assert from "node:assert/strict";
import { advance, cancelHold, duration, finished, newRound, press, release, wave } from "../src/game/emergency.ts";

function spawn() {
  const s = newRound();
  advance(s, 0.01, () => 0);
  return s;
}

test("a timed seal restores stability and awards combo points", () => {
  const s = spawn();
  s.stability = 60;
  press(s, s.sites[0].id);
  advance(s, 0.75);
  release(s);
  assert.equal(s.score, 150);
  assert.equal(s.sites.length, 0);
  assert.ok(s.stability > 60);
  advance(s, 0.5);
  press(s, s.sites[0].id);
  advance(s, 0.55);
  release(s);
  assert.equal(s.score, 350);
  assert.equal(s.peak, 2);
});

test("early release and overheating cost stability, cancellation does not", () => {
  const s = spawn();
  const id = s.sites[0].id;
  press(s, id);
  cancelHold(s);
  assert.equal(s.stability, 100);
  press(s, id);
  release(s);
  assert.equal(s.stability, 93);
  press(s, id);
  advance(s, 1.15);
  assert.equal(s.held, null);
  assert.ok(s.stability < 86);
  assert.equal(s.sites.length, 1);
});

test("suction clears a pool, then a separate seal is required", () => {
  const s = spawn();
  s.sites[0].tool = "suction";
  const id = s.sites[0].id;
  press(s, id);
  assert.equal(s.held, null);
  s.tool = "suction";
  press(s, id);
  advance(s, 0.65);
  assert.equal(s.sites[0].tool, "seal");
  assert.equal(s.saves, 0);
  assert.equal(s.held, null);
  s.tool = "seal";
  press(s, id);
  advance(s, 0.75);
  release(s);
  assert.equal(s.saves, 1);
});

test("untreated sites end a round and input cannot change the outcome", () => {
  const s = spawn();
  for (let i = 0; i < 300; i++) advance(s, 0.1);
  assert.equal(s.stability, 0);
  assert.ok(s.time < duration);
  const result = structuredClone(s);
  press(s, s.sites[0].id);
  advance(s, 1);
  release(s);
  assert.deepEqual(s, result);
});

test("all three waves are survivable with timed holds", () => {
  const s = spawn();
  for (let i = 0; i < 1000 && !finished(s); i++) {
    const target = s.sites[0];
    if (!target) { advance(s, 0.1); continue; }
    s.tool = target.tool;
    press(s, target.id);
    advance(s, 0.75);
    release(s);
  }
  assert.equal(s.time, duration);
  assert.equal(wave(s), 3);
  assert.ok(s.stability > 0);
  assert.ok(s.saves > 25);
});
