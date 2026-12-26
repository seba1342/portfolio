import assert from "node:assert/strict";
import test from "node:test";
import {
  getEdgeDrift,
  getItemIndex,
  getNearestCell,
  getStride,
  getTile,
  getVisibleRange,
} from "./grid";

const CELL_SIZE = 300;

test("keeps copies of the same item well apart", () => {
  for (const count of [20, 57, 100]) {
    const stride = getStride(count);
    const origin = getItemIndex({ column: 0, row: 0 }, count, stride);
    let closest = Infinity;
    for (let row = -count; row <= count; row++) {
      for (let column = -count; column <= count; column++) {
        if (row === 0 && column === 0) continue;
        if (getItemIndex({ column, row }, count, stride) === origin)
          closest = Math.min(closest, Math.hypot(column, row));
      }
    }
    assert.ok(closest >= 0.8 * Math.sqrt(count), `${count}: ${closest}`);
  }
});

test("always maps to a valid item, even for tiny channels", () => {
  for (const count of [1, 2, 3, 7]) {
    const stride = getStride(count);
    for (let row = -9; row <= 9; row++) {
      for (let column = -9; column <= 9; column++) {
        const index = getItemIndex({ column, row }, count, stride);
        assert.ok(Number.isInteger(index) && index >= 0 && index < count);
      }
    }
  }
});

test("covers the whole viewport wherever the canvas is panned", () => {
  const viewport = { height: 900, width: 1440 };
  for (const center of [
    { x: 0, y: 0 },
    { x: -98765, y: 43210 },
    { x: 149.5, y: -150.5 },
  ]) {
    const range = getVisibleRange(center, viewport, CELL_SIZE);
    const isIncluded = (column: number, row: number) =>
      column >= range.firstColumn &&
      column < range.firstColumn + range.columns &&
      row >= range.firstRow &&
      row < range.firstRow + range.rows;

    const middleColumn = Math.round(center.x / CELL_SIZE);
    const middleRow = Math.round(center.y / CELL_SIZE);
    for (let row = middleRow - 6; row <= middleRow + 6; row++) {
      for (let column = middleColumn - 6; column <= middleColumn + 6; column++) {
        const { size, x, y } = getTile({ column, row }, CELL_SIZE);
        const isVisible =
          x < center.x + viewport.width / 2 &&
          x + size > center.x - viewport.width / 2 &&
          y < center.y + viewport.height / 2 &&
          y + size > center.y - viewport.height / 2;
        if (isVisible) assert.ok(isIncluded(column, row), `${column}:${row}`);
      }
    }
  }
});

test("tiles never overlap their neighbours", () => {
  for (let row = -10; row <= 10; row++) {
    for (let column = -10; column <= 10; column++) {
      const tile = getTile({ column, row }, CELL_SIZE);
      const right = getTile({ column: column + 1, row }, CELL_SIZE);
      const below = getTile({ column, row: row + 1 }, CELL_SIZE);
      assert.ok(tile.x + tile.size <= right.x);
      assert.ok(tile.y + tile.size <= below.y);
    }
  }
});

test("finds a nearby cell for every item", () => {
  const count = 57;
  const stride = getStride(count);
  const center = { x: 12345, y: -6789 };
  for (let index = 0; index < count; index++) {
    const cell = getNearestCell(index, center, CELL_SIZE, count, stride);
    assert.equal(getItemIndex(cell, count, stride), index);
    const { x, y } = getTile(cell, CELL_SIZE);
    assert.ok(Math.hypot(x - center.x, y - center.y) < CELL_SIZE * 8);
  }
});

test("only drifts when the mouse leaves the middle", () => {
  assert.equal(Math.abs(getEdgeDrift(500, 1000)), 0);
  assert.equal(Math.abs(getEdgeDrift(400, 1000)), 0);
  assert.equal(getEdgeDrift(0, 1000), -1);
  assert.equal(getEdgeDrift(1000, 1000), 1);
  assert.ok(getEdgeDrift(900, 1000) > 0 && getEdgeDrift(900, 1000) < 1);
  assert.ok(getEdgeDrift(800, 1000) < getEdgeDrift(900, 1000));
});
