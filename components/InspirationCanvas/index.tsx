import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { Mono } from "../text";
import {
  getItemIndex,
  getNearestCell,
  getStride,
  getTile,
  getVisibleRange,
} from "./grid";
import type { Point, Range, Size } from "./grid";

export type InspirationItem = {
  href: string;
  id: number;
  image: string;
  title: string;
};

const LARGE_CELL = 340;
const SMALL_CELL = 220;
/** Used for the server render, before the real viewport is known. */
const INITIAL_VIEWPORT = { height: 900, width: 1440 };

/** Movement in pixels before a press counts as a drag rather than a click. */
const DRAG_THRESHOLD = 5;
/** How far, in pixels, the view leans towards a mouse at the very edge. */
const LEAN_DISTANCE = 24;
/** Time constants in seconds: higher is floatier. */
const GLIDE_FRICTION = 0.4;
const LEAN_EASING = 0.2;
const TRAVEL_EASING = 0.12;
const ARROW_KEY_STEP = 160;
const WHEEL_LINE_HEIGHT = 16;
/** Size in pixels of the scrollable area on touch devices: ~2000 tiles each way. */
const SCROLL_EXTENT = 1_000_000;
/** Native scrolling can outrun rendering, so touch devices get a wider margin. */
const SCROLL_MARGIN = 2;

const ARROW_KEYS: Record<string, Point> = {
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
};

type Drag = {
  isMoving: boolean;
  pointerId: number;
  time: number;
} & Point;

export default function InspirationCanvas({
  items,
}: {
  items: InspirationItem[];
}) {
  const count = items.length;
  const stride = useMemo(() => getStride(count), [count]);
  const [focusedCell, setFocusedCell] = useState<null | string>(null);
  const [hasExplored, setHasExplored] = useState(false);
  const { canvasRef, cellSize, planeRef, range, travelTo } = usePan(() =>
    setHasExplored(true),
  );

  const focusItem = (index: number) => {
    travelTo((center) => {
      const cell = getNearestCell(index, center, cellSize, count, stride);
      const { size, x, y } = getTile(cell, cellSize);
      setFocusedCell(`${cell.column}:${cell.row}`);
      return { x: x + size / 2, y: y + size / 2 };
    });
  };

  const tiles = [];
  for (let r = 0; r < range.rows; r++) {
    for (let c = 0; c < range.columns; c++) {
      const cell = { column: range.firstColumn + c, row: range.firstRow + r };
      const key = `${cell.column}:${cell.row}`;
      tiles.push(
        <Tile
          isFocused={key === focusedCell}
          item={items[getItemIndex(cell, count, stride)]}
          key={key}
          {...getTile(cell, cellSize)}
        />,
      );
    }
  }

  return (
    <div className="inspiration-canvas">
      {/* The canvas repeats forever, so keyboards and screen readers get this
          finite list instead. Focusing a link brings its tile into view. */}
      <ul aria-label="Inspiration" className="sr-only">
        {items.map((item, index) => (
          <li key={item.id}>
            <a
              href={item.href}
              onBlur={() => setFocusedCell(null)}
              onFocus={() => focusItem(index)}
              rel="noopener"
              target="_blank"
            >
              {item.title}
            </a>
          </li>
        ))}
      </ul>
      <div
        aria-hidden
        className="group/canvas absolute inset-0 overflow-hidden select-none touch-none cursor-grab active:cursor-grabbing"
        data-still=""
        ref={canvasRef}
      >
        <div
          className="inspiration-plane absolute left-1/2 top-1/2 will-change-transform"
          ref={planeRef}
        >
          {tiles}
        </div>
      </div>
      <div
        aria-hidden
        className={`fixed bottom-6 inset-x-0 flex justify-center pointer-events-none transition-opacity duration-700 ${
          hasExplored ? "opacity-0" : ""
        }`}
      >
        <div className="bg-bark rounded-full px-4 py-2">
          <Mono.Default color="light">Drag to explore</Mono.Default>
        </div>
      </div>
    </div>
  );
}

/** Memoised so that panning only renders the tiles that just came into range. */
const Tile = memo(function Tile({
  isFocused,
  item,
  size,
  x,
  y,
}: {
  isFocused: boolean;
  item: InspirationItem;
  size: number;
  x: number;
  y: number;
}) {
  return (
    <a
      className={`absolute block rounded ${
        isFocused ? "outline outline-4 outline-offset-4 outline-bark" : ""
      }`}
      draggable={false}
      href={item.href}
      rel="noopener"
      style={{ height: size, left: x, top: y, width: size }}
      tabIndex={-1}
      target="_blank"
    >
      {/* Only scales while the canvas is still, not as tiles pass the cursor */}
      <Image
        alt=""
        className="w-full h-full object-contain bg-softBark rounded transition-transform duration-300 ease-in-out [@media(hover:hover)]:group-data-[still]/canvas:hover:scale-[1.03]"
        draggable={false}
        height={440}
        loading="eager"
        src={item.image}
        width={440}
      />
    </a>
  );
});

/**
 * Pans a plane inside a canvas by dragging, scrolling or arrow keys. The view
 * also leans slightly towards the mouse to give a sense of movement. The position lives outside React state, so React
 * only renders when a different set of cells comes into view.
 *
 * Touch devices use the browser's own scrolling instead, starting in the middle
 * of a huge area. It runs off the main thread, so it stays smooth while tiles
 * render, and it has the momentum people expect from their phone.
 */
function usePan(onExplore: () => void) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const planeRef = useRef<HTMLDivElement>(null);
  const travelToRef = useRef<(getTarget: (center: Point) => Point) => void>(
    () => {},
  );
  const onExploreRef = useRef(onExplore);
  const [cellSize, setCellSize] = useState(LARGE_CELL);
  const [range, setRange] = useState(() =>
    getVisibleRange({ x: 0, y: 0 }, INITIAL_VIEWPORT, LARGE_CELL),
  );

  useEffect(() => {
    onExploreRef.current = onExplore;
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const plane = planeRef.current;
    if (canvas == null || plane == null) return;

    if (window.matchMedia("(hover: none) and (pointer: coarse)").matches) {
      const scroller = createScroller(canvas, {
        onCellSize: setCellSize,
        onExplore: () => onExploreRef.current(),
        onRange: (next) =>
          setRange((previous) =>
            isSameRange(previous, next) ? previous : next,
          ),
      });
      travelToRef.current = scroller.travelTo;
      return scroller.destroy;
    }

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const center: Point = { x: 0, y: 0 };
    const velocity: Point = { x: 0, y: 0 };
    let bounds = canvas.getBoundingClientRect();
    let cell = LARGE_CELL;
    let drag: Drag | null = null;
    let frame = 0;
    let lastFrame = 0;
    // The lean is added on top of the center, so it never pans the canvas
    const lean: Point = { x: 0, y: 0 };
    const leanTarget: Point = { x: 0, y: 0 };
    let suppressClick = false;
    let target: Point | null = null;

    const render = () => {
      const view = { x: center.x + lean.x, y: center.y + lean.y };
      plane.style.transform = `translate3d(${-view.x}px, ${-view.y}px, 0)`;
      const next = getVisibleRange(view, bounds, cell);
      setRange((previous) => (isSameRange(previous, next) ? previous : next));
    };

    const tick = (now: number) => {
      // Cap the step so returning to a background tab does not cause a jump
      const seconds = Math.min((now - lastFrame) / 1000, 0.05);
      lastFrame = now;
      frame = 0;

      if (target != null) {
        const ease = 1 - Math.exp(-seconds / TRAVEL_EASING);
        center.x += (target.x - center.x) * ease;
        center.y += (target.y - center.y) * ease;
        if (Math.hypot(target.x - center.x, target.y - center.y) < 0.5) {
          center.x = target.x;
          center.y = target.y;
          target = null;
        }
      } else if (drag == null) {
        const friction = Math.exp(-seconds / GLIDE_FRICTION);
        velocity.x *= friction;
        velocity.y *= friction;
        center.x += velocity.x * seconds;
        center.y += velocity.y * seconds;
        if (Math.hypot(velocity.x, velocity.y) < 4) {
          velocity.x = 0;
          velocity.y = 0;
        }
      }

      const ease = 1 - Math.exp(-seconds / LEAN_EASING);
      lean.x += (leanTarget.x - lean.x) * ease;
      lean.y += (leanTarget.y - lean.y) * ease;
      const isLeaning =
        Math.hypot(leanTarget.x - lean.x, leanTarget.y - lean.y) > 0.05;

      render();
      const isGliding =
        target != null || (drag == null && (velocity.x !== 0 || velocity.y !== 0));
      canvas.toggleAttribute("data-still", !isGliding && !drag?.isMoving);
      if (isGliding || isLeaning) frame = requestAnimationFrame(tick);
    };

    const animate = () => {
      if (frame !== 0) return;
      lastFrame = performance.now();
      frame = requestAnimationFrame(tick);
    };

    const stop = () => {
      target = null;
      velocity.x = 0;
      velocity.y = 0;
    };

    const measure = () => {
      bounds = canvas.getBoundingClientRect();
      const nextCell = getCellSize(bounds.width);
      // Keep the same tiles in view when the cell size changes
      center.x *= nextCell / cell;
      center.y *= nextCell / cell;
      cell = nextCell;
      target = null;
      setCellSize(cell);
      render();
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (!event.isPrimary || event.button !== 0) return;
      suppressClick = false;
      stop();
      drag = {
        isMoving: false,
        pointerId: event.pointerId,
        time: event.timeStamp,
        x: event.clientX,
        y: event.clientY,
      };
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (drag == null) {
        if (event.pointerType !== "mouse" || reducedMotion.matches) return;
        const { height, left, top, width } = bounds;
        leanTarget.x =
          (((event.clientX - left) / width) * 2 - 1) * LEAN_DISTANCE;
        leanTarget.y =
          (((event.clientY - top) / height) * 2 - 1) * LEAN_DISTANCE;
        animate();
        return;
      }
      if (event.pointerId !== drag.pointerId) return;

      const deltaX = drag.x - event.clientX;
      const deltaY = drag.y - event.clientY;
      if (!drag.isMoving) {
        if (Math.hypot(deltaX, deltaY) < DRAG_THRESHOLD) return;
        drag.isMoving = true;
        suppressClick = true;
        canvas.setPointerCapture(event.pointerId);
        // Hold the lean still so the canvas follows the hand exactly
        leanTarget.x = lean.x;
        leanTarget.y = lean.y;
        onExploreRef.current();
      }

      const seconds = Math.max((event.timeStamp - drag.time) / 1000, 0.001);
      // Smooth the velocity so one jittery event does not fling the canvas
      const ease = 1 - Math.exp(-seconds / 0.04);
      velocity.x += (deltaX / seconds - velocity.x) * ease;
      velocity.y += (deltaY / seconds - velocity.y) * ease;
      center.x += deltaX;
      center.y += deltaY;
      drag.x = event.clientX;
      drag.y = event.clientY;
      drag.time = event.timeStamp;
      animate();
    };

    const handlePointerEnd = (event: PointerEvent) => {
      if (drag == null || event.pointerId !== drag.pointerId) return;
      const wasHeldStill = event.timeStamp - drag.time > 80;
      if (!drag.isMoving || wasHeldStill || reducedMotion.matches) stop();
      drag = null;
      animate();
    };

    const handlePointerLeave = () => {
      // A press that leaves before becoming a drag would otherwise get stuck
      if (drag != null && !drag.isMoving) drag = null;
    };

    const handleClick = (event: MouseEvent) => {
      if (!suppressClick) return;
      suppressClick = false;
      event.preventDefault();
      event.stopPropagation();
    };

    const handleWheel = (event: WheelEvent) => {
      // Leave pinch and ctrl + scroll to the browser's own zoom
      if (event.ctrlKey) return;
      event.preventDefault();
      const scale = event.deltaMode === 0 ? 1 : WHEEL_LINE_HEIGHT;
      stop();
      center.x += event.deltaX * scale;
      center.y += event.deltaY * scale;
      onExploreRef.current();
      animate();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      const direction = ARROW_KEYS[event.key];
      if (
        direction == null ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      )
        return;
      event.preventDefault();
      const from: Point = target ?? center;
      travelTo({
        x: from.x + direction.x * ARROW_KEY_STEP,
        y: from.y + direction.y * ARROW_KEY_STEP,
      });
      onExploreRef.current();
    };

    const travelTo = (next: Point) => {
      stop();
      if (reducedMotion.matches) {
        center.x = next.x;
        center.y = next.y;
        render();
        return;
      }
      target = next;
      animate();
    };

    travelToRef.current = (getTarget) => travelTo(getTarget(center));

    const resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(canvas);
    canvas.addEventListener("pointerdown", handlePointerDown);
    canvas.addEventListener("pointermove", handlePointerMove);
    canvas.addEventListener("pointerup", handlePointerEnd);
    canvas.addEventListener("pointercancel", handlePointerEnd);
    canvas.addEventListener("pointerleave", handlePointerLeave);
    canvas.addEventListener("click", handleClick, true);
    canvas.addEventListener("wheel", handleWheel, { passive: false });
    window.addEventListener("blur", handlePointerLeave);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      canvas.removeEventListener("pointerdown", handlePointerDown);
      canvas.removeEventListener("pointermove", handlePointerMove);
      canvas.removeEventListener("pointerup", handlePointerEnd);
      canvas.removeEventListener("pointercancel", handlePointerEnd);
      canvas.removeEventListener("pointerleave", handlePointerLeave);
      canvas.removeEventListener("click", handleClick, true);
      canvas.removeEventListener("wheel", handleWheel);
      window.removeEventListener("blur", handlePointerLeave);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const travelTo = useCallback(
    (getTarget: (center: Point) => Point) => travelToRef.current(getTarget),
    [],
  );

  return { canvasRef, cellSize, planeRef, range, travelTo };
}

/** Pans with native scrolling. Used on touch devices. */
function createScroller(
  canvas: HTMLElement,
  {
    onCellSize,
    onExplore,
    onRange,
  }: {
    onCellSize: (cellSize: number) => void;
    onExplore: () => void;
    onRange: (range: Range) => void;
  },
) {
  const center: Point = { x: 0, y: 0 };
  let cell = LARGE_CELL;
  let viewport: Size = { height: 0, width: 0 };

  const toScroll = ({ x, y }: Point) => ({
    left: SCROLL_EXTENT / 2 + x - viewport.width / 2,
    top: SCROLL_EXTENT / 2 + y - viewport.height / 2,
  });

  const measure = () => {
    const { clientHeight: height, clientWidth: width } = canvas;
    // Setting the position stops momentum, so only do it for a real resize
    if (height === viewport.height && width === viewport.width) return;
    viewport = { height, width };
    const nextCell = getCellSize(viewport.width);
    // Keep the same tiles in view when the cell size changes
    center.x *= nextCell / cell;
    center.y *= nextCell / cell;
    cell = nextCell;
    onCellSize(cell);
    canvas.scrollTo({ ...toScroll(center), behavior: "instant" });
    onRange(getVisibleRange(center, viewport, cell, SCROLL_MARGIN));
  };

  const handleScroll = () => {
    const origin = toScroll({ x: 0, y: 0 });
    const x = canvas.scrollLeft - origin.left;
    const y = canvas.scrollTop - origin.top;
    // Setting the position in `measure` also fires a scroll event
    if (Math.hypot(x - center.x, y - center.y) > 1) onExplore();
    center.x = x;
    center.y = y;
    onRange(getVisibleRange(center, viewport, cell, SCROLL_MARGIN));
  };

  canvas.style.setProperty("--scroll-extent", `${SCROLL_EXTENT}px`);
  canvas.toggleAttribute("data-scrolls", true);
  measure();
  const resizeObserver = new ResizeObserver(measure);
  resizeObserver.observe(canvas);
  canvas.addEventListener("scroll", handleScroll, { passive: true });

  return {
    destroy: () => {
      resizeObserver.disconnect();
      canvas.removeEventListener("scroll", handleScroll);
      canvas.removeAttribute("data-scrolls");
    },
    travelTo: (getTarget: (center: Point) => Point) =>
      canvas.scrollTo({
        ...toScroll(getTarget(center)),
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      }),
  };
}

function getCellSize(width: number) {
  return width < 768 ? SMALL_CELL : LARGE_CELL;
}

function isSameRange(a: Range, b: Range) {
  return (
    a.columns === b.columns &&
    a.firstColumn === b.firstColumn &&
    a.firstRow === b.firstRow &&
    a.rows === b.rows
  );
}
