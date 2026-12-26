/**
 * Pure maths for the infinite inspiration canvas.
 *
 * The canvas is an endless grid of square cells. Every cell maps to an item via
 * `column + row * stride (mod count)`, so there are never any holes and, with a
 * good stride, copies of the same item sit as far apart as possible.
 *
 * "World" coordinates are pixels, with cell 0:0 centred on the origin.
 */

export type Cell = { column: number; row: number };
export type Point = { x: number; y: number };
export type Range = {
  columns: number;
  firstColumn: number;
  firstRow: number;
  rows: number;
};
export type Size = { height: number; width: number };

function mod(value: number, divisor: number) {
  return ((value % divisor) + divisor) % divisor;
}

/** The value equal to `value (mod divisor)` that is closest to `target`. */
function nearestCongruent(value: number, divisor: number, target: number) {
  return value + Math.round((target - value) / divisor) * divisor;
}

/** Picks the stride that keeps repeats of the same item furthest apart. */
export function getStride(count: number) {
  const maxRows = Math.ceil(Math.sqrt(2 * count));
  let best = 0;
  let bestDistance = 0;

  for (let stride = 0; stride < count; stride++) {
    let distance = count;
    for (let row = 1; row <= maxRows; row++) {
      const column = nearestCongruent(-row * stride, count, 0);
      distance = Math.min(distance, Math.hypot(column, row));
    }
    if (distance > bestDistance) {
      best = stride;
      bestDistance = distance;
    }
  }

  return best;
}

export function getItemIndex(
  { column, row }: Cell,
  count: number,
  stride: number,
) {
  return mod(column + row * stride, count);
}

/** Every other column is pushed down half a cell. */
function getStagger(column: number) {
  return mod(column, 2) / 2;
}

/** Stable pseudo-random number between 0 and 1 for a cell. */
function random({ column, row }: Cell, seed: number) {
  let hash =
    Math.imul(column, 374761393) ^
    Math.imul(row, 668265263) ^
    Math.imul(seed, 1274126177);
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

/** Where a cell's tile sits, with a varied size and position inside the cell. */
export function getTile(cell: Cell, cellSize: number) {
  const size = Math.round(cellSize * (0.65 + 0.27 * random(cell, 1)));
  const slack = cellSize - size;
  return {
    size,
    x: Math.round((cell.column - 0.5) * cellSize + slack * random(cell, 2)),
    y: Math.round(
      (cell.row - 0.5 + getStagger(cell.column)) * cellSize +
        slack * random(cell, 3),
    ),
  };
}

/** Cells needed to cover a viewport centred on `center`, plus a margin. */
export function getVisibleRange(
  center: Point,
  viewport: Size,
  cellSize: number,
): Range {
  const toCell = (value: number) => Math.floor(value / cellSize + 0.5);
  const firstColumn = toCell(center.x - viewport.width / 2) - 1;
  const firstRow = toCell(center.y - viewport.height / 2) - 1;

  return {
    columns: toCell(center.x + viewport.width / 2) + 1 - firstColumn + 1,
    firstColumn,
    firstRow,
    rows: toCell(center.y + viewport.height / 2) + 1 - firstRow + 1,
  };
}

/** The cell showing item `index` that is closest to `center`. */
export function getNearestCell(
  index: number,
  center: Point,
  cellSize: number,
  count: number,
  stride: number,
): Cell {
  const reach = Math.ceil(Math.sqrt(2 * count));
  const centerColumn = center.x / cellSize;
  const centerRow = Math.round(center.y / cellSize);
  let nearest: Cell = { column: 0, row: 0 };
  let nearestDistance = Infinity;

  for (let row = centerRow - reach; row <= centerRow + reach; row++) {
    const column = nearestCongruent(index - row * stride, count, centerColumn);
    const distance = Math.hypot(
      column - centerColumn,
      row + getStagger(column) - center.y / cellSize,
    );
    if (distance < nearestDistance) {
      nearest = { column, row };
      nearestDistance = distance;
    }
  }

  return nearest;
}

/**
 * How fast to drift along one axis, from -1 to 1, for a mouse at `position`.
 * Zero in the middle half of the canvas, easing up towards the edges.
 */
export function getEdgeDrift(position: number, length: number) {
  const offset = (position / length) * 2 - 1;
  const strength = Math.min(1, Math.max(0, (Math.abs(offset) - 0.5) / 0.5));
  return Math.sign(offset) * strength * strength;
}
