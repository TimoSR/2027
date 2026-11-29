import { Motion } from "../shared/motion";
import { CellGrid, type Palette } from "./grid";
import { Koi } from "./koi";
import type { Scene } from "./scene";

/** Koi made of grid cells, swimming slowly over a faint grid. */
export class KoiPond implements Scene {
  /** The side of one grid cell, in pixels. */
  static readonly #CELL_SIZE = 9;

  static readonly #FEWEST_KOI = 6;
  static readonly #MOST_KOI = 14;

  /** One koi for roughly this many square pixels of window. */
  static readonly #AREA_PER_KOI = 130_000;

  /** The longest step one frame may simulate, so koi do not leap after the tab was in the background. */
  static readonly #LONGEST_STEP_SECONDS = 0.05;

  readonly #canvas: HTMLCanvasElement;
  readonly #context: CanvasRenderingContext2D;
  readonly #koi: Koi[] = [];

  /** Aborted by `stop`, which removes every listener added with it. */
  readonly #listeners = new AbortController();
  readonly #themeObserver: MutationObserver;

  #grid: CellGrid;
  #palette: Palette;
  #width = 0;
  #height = 0;
  #lastFrameAt: number | null = null;
  #frameRequest: number | null = null;

  constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext("2d");
    if (context === null) throw new Error("This browser cannot draw on a canvas");

    this.#canvas = canvas;
    this.#context = context;
    this.#canvas.style.setProperty("--cell-size", `${KoiPond.#CELL_SIZE}px`);
    this.#grid = this.#fitToWindow();
    this.#palette = this.#readPalette();

    for (let index = 0; index < this.#koiCount(); index += 1) {
      this.#koi.push(new Koi(this.#width, this.#height));
    }

    window.addEventListener(
      "resize",
      () => {
        this.#grid = this.#fitToWindow();
        this.#paint();
      },
      { signal: this.#listeners.signal },
    );

    // The koi take their colours from the stylesheet, which changes with the theme.
    this.#themeObserver = new MutationObserver(() => {
      this.#palette = this.#readPalette();
      this.#paint();
    });
    this.#themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    if (Motion.isReduced) {
      // People who asked for less motion get the koi, but still.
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

  /** Sizes the canvas to the window, sharp on high-density screens, and returns a grid to match. */
  #fitToWindow(): CellGrid {
    const density = window.devicePixelRatio || 1;

    this.#width = window.innerWidth;
    this.#height = window.innerHeight;

    this.#canvas.width = Math.round(this.#width * density);
    this.#canvas.height = Math.round(this.#height * density);
    this.#context.setTransform(density, 0, 0, density, 0, 0);

    return new CellGrid(this.#width, this.#height, KoiPond.#CELL_SIZE);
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

  /** Bigger windows get more koi, within limits, so the water never looks empty or crowded. */
  #koiCount(): number {
    const count = Math.round((this.#width * this.#height) / KoiPond.#AREA_PER_KOI);

    return Math.min(KoiPond.#MOST_KOI, Math.max(KoiPond.#FEWEST_KOI, count));
  }

  #paint(): void {
    this.#grid.clear();

    for (const koi of this.#koi) {
      koi.paint(this.#grid);
    }

    this.#context.clearRect(0, 0, this.#width, this.#height);
    this.#grid.draw(this.#context, this.#palette);
  }

  #animate(timestamp: number): void {
    const elapsedSeconds = this.#lastFrameAt === null ? 0 : (timestamp - this.#lastFrameAt) / 1000;
    const seconds = Math.min(KoiPond.#LONGEST_STEP_SECONDS, elapsedSeconds);

    this.#lastFrameAt = timestamp;

    for (const koi of this.#koi) {
      koi.swim(seconds, this.#width, this.#height);
    }

    this.#paint();

    this.#frameRequest = requestAnimationFrame((nextTimestamp) => this.#animate(nextTimestamp));
  }
}
