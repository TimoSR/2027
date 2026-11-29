import type { CellGrid, Paint, Point } from "./grid";

type Side = "left" | "right" | "both";

/** A coloured marking somewhere along the body. Positions run from 0 at the nose to 1 at the tail. */
interface Patch {
  start: number;
  end: number;
  side: Side;
  paint: Paint;
}

/**
 * One koi, seen from above. It is a chain of points: the head swims forward with a slight
 * side-to-side sway, and each point behind follows the one in front, which bends the body
 * into the wave a real fish makes.
 */
export class Koi {
  /** The points along the spine, nose to tail. */
  static readonly #SPINE_POINTS = 16;

  /** Extra stamps drawn between neighbouring spine points, so thin parts have no gaps. */
  static readonly #STAMPS_PER_SEGMENT = 3;

  /** Sizes at scale 1, in pixels. */
  static readonly #POINT_SPACING = 8;
  static readonly #BODY_HALF_WIDTH = 16;

  /** Speeds in pixels per second, at scale 1. */
  static readonly #SLOWEST_SPEED = 22;
  static readonly #FASTEST_SPEED = 54;

  /** Where the side fins sit along the body, and where the tail fin starts. */
  static readonly #SIDE_FINS = { start: 0.2, end: 0.34 };
  static readonly #TAIL_STARTS_AT = 0.84;

  readonly #scale = Koi.#between(0.75, 1.35);
  readonly #speed = Koi.#between(Koi.#SLOWEST_SPEED, Koi.#FASTEST_SPEED);

  /** Each koi sways and wanders out of step with the others. */
  readonly #rhythmOffset = Koi.#between(0, Math.PI * 2);
  readonly #swayRate = Koi.#between(2.2, 3.4);

  readonly #basePaint: Paint;
  readonly #patches: readonly Patch[];
  readonly #spine: Point[] = [];
  #heading = Koi.#between(0, Math.PI * 2);
  #age = 0;

  constructor(width: number, height: number) {
    const head = { horizontal: Koi.#between(0, width), vertical: Koi.#between(0, height) };
    const spacing = Koi.#POINT_SPACING * this.#scale;

    // Start stretched out straight behind the head.
    for (let index = 0; index < Koi.#SPINE_POINTS; index += 1) {
      this.#spine.push({
        horizontal: head.horizontal - Math.cos(this.#heading) * spacing * index,
        vertical: head.vertical - Math.sin(this.#heading) * spacing * index,
      });
    }

    const isGolden = Math.random() < 0.2;

    this.#basePaint = isGolden ? "gold" : "white";
    this.#patches = isGolden ? [] : Koi.#createPatches();
  }

  /** Moves the koi on by `seconds`, inside water of the given size. */
  swim(seconds: number, width: number, height: number): void {
    const head = this.#spine[0];
    if (head === undefined) return;

    this.#age += seconds;

    // A slow drift in heading makes the path curve; a faster sway makes the body ripple.
    this.#heading += Math.sin(this.#age * 0.35 + this.#rhythmOffset) * 0.4 * seconds;

    const direction = this.#heading + Math.sin(this.#age * this.#swayRate + this.#rhythmOffset) * 0.34;
    const distance = this.#speed * this.#scale * seconds;

    head.horizontal += Math.cos(direction) * distance;
    head.vertical += Math.sin(direction) * distance;

    this.#wrapAround(width, height);
    this.#pullBodyAlong();
  }

  /** Stamps the koi onto the grid: fins first, then the body over them, then the eyes. */
  paint(grid: CellGrid): void {
    const lastIndex = Koi.#SPINE_POINTS - 1;

    for (let index = 0; index < lastIndex; index += 1) {
      const front = this.#spine[index];
      const back = this.#spine[index + 1];
      if (front === undefined || back === undefined) continue;

      const across = Koi.#across(front, back);

      for (let step = 0; step < Koi.#STAMPS_PER_SEGMENT; step += 1) {
        const share = step / Koi.#STAMPS_PER_SEGMENT;
        const position = (index + share) / lastIndex;
        const center = {
          horizontal: front.horizontal + (back.horizontal - front.horizontal) * share,
          vertical: front.vertical + (back.vertical - front.vertical) * share,
        };

        this.#paintFins(grid, center, across, position);

        if (position <= 0.92) {
          const radius = Koi.#bodyWidthAt(position) * Koi.#BODY_HALF_WIDTH * this.#scale;

          grid.stamp(center, radius, across, this.#paintAt(position, "left"), this.#paintAt(position, "right"), 1);
        }
      }
    }

    this.#paintEyes(grid);
  }

  /**
   * Stamps a faint copy of the body, moved down and to the right, so the koi looks as if it
   * swims above the bottom of the pond. Call it before `paint`, which then covers the overlap.
   */
  paintShadow(grid: CellGrid, offset: number): void {
    const lastIndex = Koi.#SPINE_POINTS - 1;

    for (let index = 0; index < lastIndex; index += 1) {
      const front = this.#spine[index];
      const back = this.#spine[index + 1];
      if (front === undefined || back === undefined) continue;

      const radius = Koi.#bodyWidthAt(index / lastIndex) * Koi.#BODY_HALF_WIDTH * this.#scale;
      const center = { horizontal: front.horizontal + offset, vertical: front.vertical + offset };

      grid.stamp(center, radius, Koi.#across(front, back), "shadow", "shadow", 0.3);
    }
  }

  /** Between two and four markings in orange or red, on one side of the back or right across it. */
  static #createPatches(): Patch[] {
    const sides: readonly Side[] = ["left", "right", "both", "both"];
    const patches: Patch[] = [];
    const count = 2 + Math.floor(Math.random() * 3);

    for (let index = 0; index < count; index += 1) {
      const start = Koi.#between(0, 0.75);

      patches.push({
        start,
        end: start + Koi.#between(0.1, 0.28),
        side: sides[Math.floor(Math.random() * sides.length)] ?? "both",
        paint: Math.random() < 0.3 ? "red" : "orange",
      });
    }

    return patches;
  }

  /** How wide the body is at a position, as a share of its widest: rounded head, long taper. */
  static #bodyWidthAt(position: number): number {
    if (position < 0.12) return 0.6 + (position / 0.12) * 0.4;
    if (position < 0.4) return 1;

    return Math.max(0.16, 1 - ((position - 0.4) / 0.5) * 0.84);
  }

  /** The direction pointing across the body, at right angles to the line from `back` to `front`. */
  static #across(front: Point, back: Point): Point {
    const length = Math.hypot(front.horizontal - back.horizontal, front.vertical - back.vertical) || 1;

    return {
      horizontal: -(front.vertical - back.vertical) / length,
      vertical: (front.horizontal - back.horizontal) / length,
    };
  }

  static #between(lowest: number, highest: number): number {
    return lowest + Math.random() * (highest - lowest);
  }

  #paintAt(position: number, side: "left" | "right"): Paint {
    for (const patch of this.#patches) {
      const isInside = position >= patch.start && position <= patch.end;

      if (isInside && (patch.side === "both" || patch.side === side)) return patch.paint;
    }

    return this.#basePaint;
  }

  /** Fins are wider than the body and half see-through, so the body stamped later covers their middle. */
  #paintFins(grid: CellGrid, center: Point, across: Point, position: number): void {
    const halfWidth = Koi.#BODY_HALF_WIDTH * this.#scale;
    const isAtSideFins = position >= Koi.#SIDE_FINS.start && position <= Koi.#SIDE_FINS.end;

    if (isAtSideFins) {
      grid.stamp(center, halfWidth * 1.6, across, "fin", "fin", 0.45);
    }

    if (position >= Koi.#TAIL_STARTS_AT) {
      const spread = (position - Koi.#TAIL_STARTS_AT) / (1 - Koi.#TAIL_STARTS_AT);

      grid.stamp(center, halfWidth * (0.3 + spread * 0.65), across, "fin", "fin", 0.5);
    }
  }

  #paintEyes(grid: CellGrid): void {
    const head = this.#spine[0];
    const neck = this.#spine[1];
    if (head === undefined || neck === undefined) return;

    const across = Koi.#across(head, neck);
    const offset = Koi.#BODY_HALF_WIDTH * this.#scale * 0.55;

    for (const side of [-1, 1]) {
      grid.mark(
        {
          horizontal: neck.horizontal + across.horizontal * offset * side,
          vertical: neck.vertical + across.vertical * offset * side,
        },
        "eye",
      );
    }
  }

  /** A koi that has swum fully off one edge comes back in from the opposite one. */
  #wrapAround(width: number, height: number): void {
    const head = this.#spine[0];
    if (head === undefined) return;

    const margin = Koi.#POINT_SPACING * this.#scale * Koi.#SPINE_POINTS;
    let shiftHorizontal = 0;
    let shiftVertical = 0;

    if (head.horizontal < -margin) shiftHorizontal = width + margin * 2;
    if (head.horizontal > width + margin) shiftHorizontal = -(width + margin * 2);
    if (head.vertical < -margin) shiftVertical = height + margin * 2;
    if (head.vertical > height + margin) shiftVertical = -(height + margin * 2);

    if (shiftHorizontal === 0 && shiftVertical === 0) return;

    // Move the whole body together, so it does not stretch across the water.
    for (const point of this.#spine) {
      point.horizontal += shiftHorizontal;
      point.vertical += shiftVertical;
    }
  }

  /** Each point is pulled to a fixed distance behind the one in front of it. */
  #pullBodyAlong(): void {
    const spacing = Koi.#POINT_SPACING * this.#scale;

    for (let index = 1; index < this.#spine.length; index += 1) {
      const front = this.#spine[index - 1];
      const point = this.#spine[index];
      if (front === undefined || point === undefined) continue;

      const gapHorizontal = point.horizontal - front.horizontal;
      const gapVertical = point.vertical - front.vertical;
      const gap = Math.hypot(gapHorizontal, gapVertical) || 1;

      point.horizontal = front.horizontal + (gapHorizontal / gap) * spacing;
      point.vertical = front.vertical + (gapVertical / gap) * spacing;
    }
  }
}
