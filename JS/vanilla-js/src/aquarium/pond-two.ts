import { Motion } from "../shared/motion";
import { CellGrid, type Palette, type Point } from "./grid";
import { Koi } from "./koi";
import type { Scene } from "./scene";

/** A fleck of something drifting in the water. */
interface Speck {
  position: Point;
  speed: number;
  rhythm: number;
}

/** A droplet landing on the surface: a brief splash, then rings spreading out and fading. */
interface Droplet {
  position: Point;
  landsAt: number;
}

/**
 * The koi pond again, with water in it. The koi are the same grid-cell fish as the original,
 * but they cast shadows on the bottom, specks drift past them, and droplets land on the
 * surface and send out rings.
 */
export class KoiPondTwo implements Scene {
  /** The side of one grid cell, in pixels. */
  static readonly #CELL_SIZE = 9;

  static readonly #FEWEST_KOI = 6;
  static readonly #MOST_KOI = 14;

  /** One koi for roughly this many square pixels of window. */
  static readonly #AREA_PER_KOI = 130_000;

  /** How far a koi's shadow falls from it, in pixels. */
  static readonly #SHADOW_OFFSET = 14;

  /** One speck for roughly this many square pixels of window. */
  static readonly #AREA_PER_SPECK = 9000;

  static readonly #DROPLET_COUNT = 4;

  /** How long a droplet's rings take to spread and fade, in seconds, and how far they reach, in pixels. */
  static readonly #RIPPLE_SECONDS = 2.8;
  static readonly #RIPPLE_REACH = 96;

  /** Each droplet sends out this many rings, one behind the other. */
  static readonly #RINGS_PER_DROPLET = 3;

  /** The longest step one frame may simulate, so nothing leaps after the tab was in the background. */
  static readonly #LONGEST_STEP_SECONDS = 0.05;

  readonly #canvas: HTMLCanvasElement;
  readonly #context: CanvasRenderingContext2D;
  readonly #koi: Koi[] = [];
  readonly #specks: Speck[] = [];
  readonly #droplets: Droplet[] = [];

  /** Aborted by `stop`, which removes every listener added with it. */
  readonly #listeners = new AbortController();
  readonly #themeObserver: MutationObserver;

  #grid: CellGrid;
  #palette: Palette;
  #width = 0;
  #height = 0;

  /** Seconds of animation shown so far. */
  #time = 0;
  #lastFrameAt: number | null = null;
  #frameRequest: number | null = null;

  constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext("2d");
    if (context === null) throw new Error("This browser cannot draw on a canvas");

    this.#canvas = canvas;
    this.#context = context;
    this.#canvas.style.setProperty("--cell-size", `${KoiPondTwo.#CELL_SIZE}px`);
    this.#grid = this.#fitToWindow();
    this.#palette = this.#readPalette();

    this.#fillPond();

    window.addEventListener(
      "resize",
      () => {
        this.#grid = this.#fitToWindow();
        this.#paint();
      },
      { signal: this.#listeners.signal },
    );

    // The pond takes its colours from the stylesheet, which changes with the theme.
    this.#themeObserver = new MutationObserver(() => {
      this.#palette = this.#readPalette();
      this.#paint();
    });
    this.#themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    if (Motion.isReduced) {
      // People who asked for less motion get the pond, but still. One droplet is shown mid-ripple.
      this.#time = KoiPondTwo.#RIPPLE_SECONDS * 0.5;
      this.#paint();
    } else {
      this.#frameRequest = requestAnimationFrame((timestamp) => this.#animate(timestamp));
    }
  }

  stop(): void {
    this.#listeners.abort();
    this.#themeObserver.disconnect();

    if (this.#frameRequest !== null) cancelAnimationFrame(this.#frameRequest);
    this.#frameRequest = null;
  }

  static #between(lowest: number, highest: number): number {
    return lowest + Math.random() * (highest - lowest);
  }

  /** Sizes the canvas to the window, sharp on high-density screens, and returns a grid to match. */
  #fitToWindow(): CellGrid {
    const density = window.devicePixelRatio || 1;

    this.#width = window.innerWidth;
    this.#height = window.innerHeight;

    this.#canvas.width = Math.round(this.#width * density);
    this.#canvas.height = Math.round(this.#height * density);
    this.#context.setTransform(density, 0, 0, density, 0, 0);

    return new CellGrid(this.#width, this.#height, KoiPondTwo.#CELL_SIZE);
  }

  #readPalette(): Palette {
    const styles = getComputedStyle(this.#canvas);

    return {
      white: styles.getPropertyValue("--koi-white"),
      orange: styles.getPropertyValue("--koi-orange"),
      red: styles.getPropertyValue("--koi-red"),
      gold: styles.getPropertyValue("--koi-gold"),
      fin: styles.getPropertyValue("--koi-fin"),
      eye: styles.getPropertyValue("--koi-eye"),
      water: styles.getPropertyValue("--koi-water"),
      shadow: styles.getPropertyValue("--koi-shadow"),
    };
  }

  #randomPoint(): Point {
    return { horizontal: KoiPondTwo.#between(0, this.#width), vertical: KoiPondTwo.#between(0, this.#height) };
  }

  /** Puts the koi, the specks and the first droplets in the water. */
  #fillPond(): void {
    const area = this.#width * this.#height;
    const koiCount = Math.min(KoiPondTwo.#MOST_KOI, Math.max(KoiPondTwo.#FEWEST_KOI, Math.round(area / KoiPondTwo.#AREA_PER_KOI)));
    const speckCount = Math.round(area / KoiPondTwo.#AREA_PER_SPECK);

    for (let index = 0; index < koiCount; index += 1) {
      this.#koi.push(new Koi(this.#width, this.#height));
    }

    for (let index = 0; index < speckCount; index += 1) {
      this.#specks.push({
        position: this.#randomPoint(),
        speed: KoiPondTwo.#between(4, 14),
        rhythm: KoiPondTwo.#between(0, Math.PI * 2),
      });
    }

    // The first lands straight away, and the rest follow at intervals.
    for (let index = 0; index < KoiPondTwo.#DROPLET_COUNT; index += 1) {
      this.#droplets.push({ position: this.#randomPoint(), landsAt: index * 1.3 });
    }
  }

  /** Specks drift slowly to the right, bob a little, and twinkle. */
  #paintSpecks(seconds: number): void {
    for (const speck of this.#specks) {
      speck.position.horizontal += speck.speed * seconds;

      // A speck that drifts off the right comes back in on the left.
      if (speck.position.horizontal > this.#width + KoiPondTwo.#CELL_SIZE) speck.position.horizontal = -KoiPondTwo.#CELL_SIZE;

      const bob = Math.sin(this.#time * 0.5 + speck.rhythm) * KoiPondTwo.#CELL_SIZE * 0.6;
      const twinkle = 0.1 + 0.22 * (0.5 + 0.5 * Math.sin(this.#time * 1.4 + speck.rhythm * 3));

      this.#grid.dot({ horizontal: speck.position.horizontal, vertical: speck.position.vertical + bob }, "water", twinkle);
    }
  }

  /** Each droplet shows a bright splash where it lands, then rings that widen and fade. */
  #paintDroplets(): void {
    for (const droplet of this.#droplets) {
      const age = this.#time - droplet.landsAt;

      if (age < 0) continue;

      if (age > KoiPondTwo.#RIPPLE_SECONDS) {
        // Its rings have faded. The next one lands somewhere else, a little later.
        droplet.position = this.#randomPoint();
        droplet.landsAt = this.#time + KoiPondTwo.#between(0.4, 3);
        continue;
      }

      const progress = age / KoiPondTwo.#RIPPLE_SECONDS;

      if (progress < 0.12) this.#grid.dot(droplet.position, "water", 0.9);

      for (let ring = 0; ring < KoiPondTwo.#RINGS_PER_DROPLET; ring += 1) {
        // Each ring starts a little after the one before, so they follow each other outward.
        const ringProgress = progress - ring * 0.16;
        if (ringProgress <= 0) continue;

        this.#grid.ring(droplet.position, ringProgress * KoiPondTwo.#RIPPLE_REACH, "water", (1 - progress) * 0.5);
      }
    }
  }

  /** Draws one frame. `seconds` is how much time has passed since the previous one. */
  #paint(seconds = 0): void {
    this.#grid.clear();

    // The koi go on last in the code but first in the eye: a more solid cell always wins, so
    // their bodies cover their own shadows, the specks and the rings.
    this.#paintSpecks(seconds);
    this.#paintDroplets();

    for (const koi of this.#koi) {
      koi.paintShadow(this.#grid, KoiPondTwo.#SHADOW_OFFSET);
    }

    for (const koi of this.#koi) {
      koi.paint(this.#grid);
    }

    this.#context.clearRect(0, 0, this.#width, this.#height);
    this.#grid.draw(this.#context, this.#palette);
  }

  #animate(timestamp: number): void {
    const elapsedSeconds = this.#lastFrameAt === null ? 0 : (timestamp - this.#lastFrameAt) / 1000;
    const seconds = Math.min(KoiPondTwo.#LONGEST_STEP_SECONDS, elapsedSeconds);

    this.#lastFrameAt = timestamp;
    this.#time += seconds;

    for (const koi of this.#koi) {
      koi.swim(seconds, this.#width, this.#height);
    }

    this.#paint(seconds);

    this.#frameRequest = requestAnimationFrame((nextTimestamp) => this.#animate(nextTimestamp));
  }
}
