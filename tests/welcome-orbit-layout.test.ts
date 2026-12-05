import test from "node:test";
import assert from "node:assert/strict";
import { welcomeOrbitLayout } from "../src/renderer/welcomeOrbitLayout";

test("Welcome constellation: drawn 1:1 on large windows, never enlarged", () => {
  assert.deepEqual(welcomeOrbitLayout(1440, 860), { scale: 1, detail: 1 });
  assert.deepEqual(welcomeOrbitLayout(2560, 1400), { scale: 1, detail: 1 });
});

test("Welcome constellation scales by the shorter side, so it never flattens", () => {
  // A wide but short window scales by its height.
  assert.equal(welcomeOrbitLayout(2000, 700).scale, 0.921);
  assert.equal(welcomeOrbitLayout(1180, 900).scale, 0.819);
});

test("Welcome constellation moves without steps while the window is resized", () => {
  let previous = welcomeOrbitLayout(900, 860);
  for (let width = 901; width <= 1600; width++) {
    const next = welcomeOrbitLayout(width, 860);
    assert.ok(
      Math.abs(next.scale - previous.scale) <= 0.002,
      `scale jumps at ${width}px`,
    );
    assert.ok(
      Math.abs(next.detail - previous.detail) <= 0.06,
      `tiles pop at ${width}px`,
    );
    previous = next;
  }
});

test("Welcome tiles and chips are gone before they would reach the card", () => {
  // The innermost chip edge is ~405px from the center at 1:1 and the card's
  // half width ~308px: at scale 0.77 they would touch.
  assert.equal(welcomeOrbitLayout(1100, 860).detail, 0);
  assert.equal(welcomeOrbitLayout(1600, 580).detail, 0);
  assert.equal(welcomeOrbitLayout(1160, 860).detail, 1);
});
