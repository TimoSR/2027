import { Motion } from "../shared/motion";
import { Preferences } from "../shared/preferences";
import type { Scene } from "./scene";

// Settings ------------------------------------------------------------------------------------

/** Every value the Tweaks panel can change. All are numbers; a toggle is 0 or 1. */
type SettingName =
  | "density"
  | "cornerToCorner"
  | "direction"
  | "speed"
  | "sway"
  | "spread"
  | "size"
  | "farthestDepth"
  | "farBias"
  | "holdCourse"
  | "separation"
  | "flutter"
  | "glide"
  | "flapRate"
  | "hueShift"
  | "shimmer"
  | "sparkle"
  | "distanceFade"
  | "trail"
  | "trailFade"
  | "grid"
  | "asciiDetail";

type Settings = Record<SettingName, number>;

type Section = "Movement" | "Flight" | "Look";

/** One row of the Tweaks panel. Adding a setting is one default below and one row in the table. */
interface Control {
  name: SettingName;
  label: string;
  section: Section;
  minimum: number;
  maximum: number;
  step: number;
  isToggle: boolean;
  tooltip: string;
}

const DEFAULTS: Settings = {
  density: 26,
  cornerToCorner: 1,
  direction: 35,
  speed: 1,
  sway: 0.6,
  spread: 0.8,
  size: 1,
  farthestDepth: 0.8,
  farBias: 0.5,
  holdCourse: 0.6,
  separation: 1,
  flutter: 0.7,
  glide: 0.3,
  flapRate: 7,
  hueShift: 0,
  shimmer: 0.4,
  sparkle: 0.4,
  distanceFade: 0.6,
  trail: 0.5,
  trailFade: 0.88,
  grid: 7,
  asciiDetail: 0.5,
};

const CONTROLS: readonly Control[] = [
  { name: "density", label: "Density", section: "Movement", minimum: 4, maximum: 80, step: 1, isToggle: false, tooltip: "How many butterflies are in the stream." },
  { name: "cornerToCorner", label: "Corner to corner", section: "Movement", minimum: 0, maximum: 1, step: 1, isToggle: true, tooltip: "Fly from the bottom-left corner to the top-right, whatever the window's shape." },
  { name: "direction", label: "Direction", section: "Movement", minimum: 0, maximum: 360, step: 1, isToggle: false, tooltip: "The heading in degrees when Corner to corner is off: 0 is right, 90 is up." },
  { name: "speed", label: "Speed", section: "Movement", minimum: 0.2, maximum: 3, step: 0.05, isToggle: false, tooltip: "How fast the whole stream travels." },
  { name: "sway", label: "Sway", section: "Movement", minimum: 0, maximum: 2, step: 0.05, isToggle: false, tooltip: "How far each butterfly drifts slowly from side to side." },
  { name: "spread", label: "Spread", section: "Movement", minimum: 0.1, maximum: 1, step: 0.01, isToggle: false, tooltip: "How wide the stream is: narrow ribbon or the whole screen." },
  { name: "size", label: "Size", section: "Movement", minimum: 0.4, maximum: 2, step: 0.05, isToggle: false, tooltip: "How large every butterfly is drawn." },
  { name: "farthestDepth", label: "Farthest depth", section: "Movement", minimum: 0, maximum: 1, step: 0.01, isToggle: false, tooltip: "How small, dim and slow the most distant butterflies get." },
  { name: "farBias", label: "Far bias", section: "Movement", minimum: 0, maximum: 1, step: 0.01, isToggle: false, tooltip: "How many of the butterflies are far away instead of close." },
  { name: "holdCourse", label: "Hold course", section: "Movement", minimum: 0, maximum: 1, step: 0.01, isToggle: false, tooltip: "How firmly each butterfly returns to its own line through the stream." },
  { name: "separation", label: "Separation", section: "Movement", minimum: 0, maximum: 3, step: 0.05, isToggle: false, tooltip: "How much room butterflies keep between each other." },
  { name: "flutter", label: "Flutter", section: "Flight", minimum: 0, maximum: 2, step: 0.05, isToggle: false, tooltip: "How jittery the flight is from moment to moment." },
  { name: "glide", label: "Glide", section: "Flight", minimum: 0, maximum: 1, step: 0.01, isToggle: false, tooltip: "How much of the time a butterfly coasts with its wings held open." },
  { name: "flapRate", label: "Flap rate", section: "Flight", minimum: 1, maximum: 14, step: 0.5, isToggle: false, tooltip: "Wingbeats per second." },
  { name: "hueShift", label: "Hue shift", section: "Look", minimum: 0, maximum: 360, step: 1, isToggle: false, tooltip: "Turns the colour of the whole swarm away from pink, in degrees." },
  { name: "shimmer", label: "Shimmer", section: "Look", minimum: 0, maximum: 1, step: 0.01, isToggle: false, tooltip: "How much the brightness of the wing cells flickers." },
  { name: "sparkle", label: "Sparkle", section: "Look", minimum: 0, maximum: 1, step: 0.01, isToggle: false, tooltip: "How often cells near the wingtips flash white." },
  { name: "distanceFade", label: "Distance fade", section: "Look", minimum: 0, maximum: 1, step: 0.01, isToggle: false, tooltip: "How much dimmer distant butterflies are than near ones." },
  { name: "trail", label: "Trail", section: "Look", minimum: 0, maximum: 1, step: 0.01, isToggle: false, tooltip: "How bright the trail left behind each butterfly starts out." },
  { name: "trailFade", label: "Trail fade", section: "Look", minimum: 0.5, maximum: 0.98, step: 0.01, isToggle: false, tooltip: "How long a trail lingers before it is gone." },
  { name: "grid", label: "Grid", section: "Look", minimum: 4, maximum: 14, step: 1, isToggle: false, tooltip: "The size of one cell of the grid, in pixels." },
  { name: "asciiDetail", label: "ASCII detail", section: "Look", minimum: 0, maximum: 1, step: 0.01, isToggle: false, tooltip: "How many of the bright cells carry a small character." },
];

/**
 * A stream of butterflies made of lit grid cells, flying across the page in one shared
 * direction, with a live Tweaks panel that exposes every setting as a slider.
 *
 * Each butterfly is modelled in three dimensions, four rounded wings hinged on a thin body,
 * and stamped onto a grid of square cells. Nothing is drawn but filled cells and, inside the
 * brightest ones, a single small character.
 */
export class ButterflyStream implements Scene {
  /** The most butterflies the Density slider allows. The state arrays are this long. */
  static readonly #MOST_BUTTERFLIES = 80;

  /** Characters from sparse to dense, for the brightest cells. */
  static readonly #GLYPH_RAMP = " .:;!/\\|%#@";

  /** The hue of the base colour, hot pink (#e8335a), in degrees. */
  static readonly #BASE_HUE = 347;

  /** How many shades of the hue are prepared, from darkest to brightest. */
  static readonly #SHADES = 24;

  /** Wing length in cells, for the nearest and the farthest butterfly, before Size is applied. */
  static readonly #NEAREST_WING_CELLS = 15;
  static readonly #FARTHEST_WING_CELLS = 3;

  /** How fast a near butterfly travels at Speed 1, in pixels per second. */
  static readonly #BASE_SPEED = 95;

  /** The longest step one frame may simulate, so nothing leaps after the tab was hidden. */
  static readonly #LONGEST_STEP_SECONDS = 0.05;

  /** Pressing this key shows or hides the Tweaks panel. */
  static readonly #PANEL_KEY = "t";

  readonly #canvas: HTMLCanvasElement;
  readonly #context: CanvasRenderingContext2D;
  readonly #preferences = new Preferences();
  readonly #settings: Settings = { ...DEFAULTS };

  /** Aborted by `stop`, which removes every listener added with it. */
  readonly #listeners = new AbortController();

  // The Tweaks panel, and the parts of each row that change when its value does.
  readonly #panel: HTMLElement = document.createElement("aside");
  readonly #inputs = new Map<SettingName, HTMLInputElement>();
  readonly #readouts = new Map<SettingName, HTMLElement>();

  #frameRequest: number | null = null;
  #lastTimestamp: number | null = null;
  #time = 0;

  #width = 0;
  #height = 0;
  #columns = 1;
  #rows = 1;

  // One entry per grid cell. `#lit` is how bright the butterfly drawn there is this frame,
  // `#trails` is the fading memory of earlier frames, `#sparkles` marks cells flashing white,
  // and `#loose` holds a character that has drifted off a wing into an empty cell.
  #lit = new Float32Array(1);
  #trails = new Float32Array(1);
  #sparkles = new Uint8Array(1);
  #loose = new Uint8Array(1);

  // Butterfly state. Positions are measured along and across the stream, in pixels, from the
  // middle of the window.
  readonly #alongs = new Float32Array(ButterflyStream.#MOST_BUTTERFLIES);
  readonly #acrosses = new Float32Array(ButterflyStream.#MOST_BUTTERFLIES);
  readonly #acrossSpeeds = new Float32Array(ButterflyStream.#MOST_BUTTERFLIES);

  /** The line through the stream each butterfly keeps returning to. */
  readonly #lanes = new Float32Array(ButterflyStream.#MOST_BUTTERFLIES);

  /** How far away each butterfly is, from 0 (nearest) to 1 (farthest). */
  readonly #distances = new Float32Array(ButterflyStream.#MOST_BUTTERFLIES);
  readonly #rhythms = new Float32Array(ButterflyStream.#MOST_BUTTERFLIES);

  /** The order to draw the butterflies in, farthest first. */
  readonly #drawOrder = new Uint8Array(ButterflyStream.#MOST_BUTTERFLIES);

  /** The colours of the cells, darkest first, and of the lighter square inside bright ones. */
  readonly #shades: string[] = [];
  readonly #innerShades: string[] = [];
  #shadesHue = -1;

  // The direction of the stream ("forward") and the direction across it, as unit vectors, and
  // how far the window reaches from its middle in each of those directions.
  #forwardHorizontal = 1;
  #forwardVertical = 0;
  #reachAlong = 1;
  #reachAcross = 1;

  constructor(canvas: HTMLCanvasElement) {
    const context: CanvasRenderingContext2D | null = canvas.getContext("2d");
    if (context === null) throw new Error("This browser cannot draw on a canvas");

    this.#canvas = canvas;
    this.#context = context;

    this.#loadSettings();
    this.#fitToWindow();

    for (let butterfly = 0; butterfly < ButterflyStream.#MOST_BUTTERFLIES; butterfly += 1) {
      this.#spawn(butterfly, false);
    }

    this.#buildPanel();

    window.addEventListener("resize", () => this.#handleResize(), { signal: this.#listeners.signal });
    window.addEventListener("keydown", (event: KeyboardEvent) => this.#handleKey(event), { signal: this.#listeners.signal });

    if (Motion.isReduced) {
      this.#drawFrame(0);
    } else {
      this.#frameRequest = requestAnimationFrame((timestamp: number) => this.#tick(timestamp));
    }
  }

  stop(): void {
    this.#listeners.abort();
    this.#panel.remove();

    if (this.#frameRequest !== null) cancelAnimationFrame(this.#frameRequest);
    this.#frameRequest = null;
  }

  // Small helpers -----------------------------------------------------------------------------

  static #between(lowest: number, highest: number): number {
    return lowest + Math.random() * (highest - lowest);
  }

  /** A repeatable number from 0 to 1 for any whole number: the same input always gives the same output. */
  static #scramble(seed: number): number {
    let mixed: number = Math.imul(seed | 0, 374761393) + 668265263;

    mixed = Math.imul(mixed ^ (mixed >>> 13), 1274126177);

    return ((mixed ^ (mixed >>> 16)) >>> 0) / 4294967296;
  }

  // Settings ----------------------------------------------------------------------------------

  /** Reads saved settings, ignoring anything missing, mistyped or out of range. */
  #loadSettings(): void {
    let saved: unknown = null;

    try {
      saved = JSON.parse(this.#preferences.read("butterflyTweaks") ?? "null");
    } catch {
      saved = null;
    }

    if (typeof saved !== "object" || saved === null) return;

    for (let index = 0; index < CONTROLS.length; index += 1) {
      const control: Control | undefined = CONTROLS[index];
      if (control === undefined) continue;

      const value: unknown = (saved as Record<string, unknown>)[control.name];

      if (typeof value === "number" && value >= control.minimum && value <= control.maximum) {
        this.#settings[control.name] = value;
      }
    }
  }

  #saveSettings(): void {
    this.#preferences.write("butterflyTweaks", JSON.stringify(this.#settings));
  }

  /** Changes one setting, and does whatever else that setting needs to take effect at once. */
  #applySetting(name: SettingName, value: number): void {
    this.#settings[name] = value;
    this.#saveSettings();
    this.#showValue(name);

    // A new cell size means new buffers; a new course means new lanes to fly in.
    if (name === "grid") this.#fitToWindow();
    if (name === "cornerToCorner" || name === "direction" || name === "spread") this.#fitToWindow();

    if (Motion.isReduced) this.#drawFrame(0);
  }

  #resetSetting(name: SettingName): void {
    this.#applySetting(name, DEFAULTS[name]);
  }

  #resetAllSettings(): void {
    for (let index = 0; index < CONTROLS.length; index += 1) {
      const control: Control | undefined = CONTROLS[index];

      if (control !== undefined) this.#resetSetting(control.name);
    }
  }

  /** Copies the current settings to the clipboard as JSON. Fails quietly if the browser refuses. */
  #copySettings(): void {
    try {
      void navigator.clipboard.writeText(JSON.stringify(this.#settings, null, 2));
    } catch {
      // The clipboard is not available here.
    }
  }

  // The Tweaks panel --------------------------------------------------------------------------

  /** Builds the panel from the table of controls, one section heading and one row at a time. */
  #buildPanel(): void {
    this.#panel.className = "tweaks";
    this.#panel.setAttribute("aria-label", "Tweaks");

    const header: HTMLElement = document.createElement("header");
    const title: HTMLElement = document.createElement("strong");

    header.className = "tweaks-header";
    title.textContent = "Tweaks";
    header.append(
      title,
      this.#createButton("Copy", "Copy the current values as JSON", () => this.#copySettings()),
      this.#createButton("Reset", "Restore every default", () => this.#resetAllSettings()),
      this.#createButton("✕", `Close (press ${ButterflyStream.#PANEL_KEY.toUpperCase()} to reopen)`, () => this.#togglePanel()),
    );
    this.#panel.append(header);

    let section: Section | null = null;

    for (let index = 0; index < CONTROLS.length; index += 1) {
      const control: Control | undefined = CONTROLS[index];
      if (control === undefined) continue;

      if (control.section !== section) {
        const heading: HTMLElement = document.createElement("h4");

        section = control.section;
        heading.className = "tweaks-section";
        heading.textContent = section;
        this.#panel.append(heading);
      }

      this.#panel.append(this.#createRow(control));
      this.#showValue(control.name);
    }

    document.body.append(this.#panel);
  }

  #createButton(label: string, description: string, action: () => void): HTMLButtonElement {
    const button: HTMLButtonElement = document.createElement("button");

    button.type = "button";
    button.className = "tweaks-button";
    button.textContent = label;
    button.title = description;
    button.setAttribute("aria-label", description);
    button.addEventListener("click", action, { signal: this.#listeners.signal });

    return button;
  }

  /** One row: the label and the current value on a line, with the slider or switch underneath. */
  #createRow(control: Control): HTMLElement {
    const row: HTMLLabelElement = document.createElement("label");
    const label: HTMLElement = document.createElement("span");
    const readout: HTMLElement = document.createElement("output");
    const input: HTMLInputElement = document.createElement("input");

    row.className = control.isToggle ? "tweaks-row tweaks-toggle" : "tweaks-row";
    row.dataset.tooltip = control.tooltip;
    label.className = "tweaks-label";
    label.textContent = control.label;
    readout.className = "tweaks-value";

    if (control.isToggle) {
      input.type = "checkbox";
      input.addEventListener("change", () => this.#applySetting(control.name, input.checked ? 1 : 0), { signal: this.#listeners.signal });
    } else {
      input.type = "range";
      input.min = String(control.minimum);
      input.max = String(control.maximum);
      input.step = String(control.step);
      input.addEventListener("input", () => this.#applySetting(control.name, Number(input.value)), { signal: this.#listeners.signal });
    }

    // Double-clicking the label puts just this one setting back to its default.
    label.addEventListener(
      "dblclick",
      (event: MouseEvent) => {
        event.preventDefault();
        this.#resetSetting(control.name);
      },
      { signal: this.#listeners.signal },
    );

    row.append(label, readout, input);
    this.#inputs.set(control.name, input);
    this.#readouts.set(control.name, readout);

    return row;
  }

  /** Updates one row to show its setting's current value. */
  #showValue(name: SettingName): void {
    const input: HTMLInputElement | undefined = this.#inputs.get(name);
    const readout: HTMLElement | undefined = this.#readouts.get(name);
    const value: number = this.#settings[name];

    if (input === undefined || readout === undefined) return;

    if (input.type === "checkbox") {
      input.checked = value === 1;
      readout.textContent = value === 1 ? "on" : "off";
      return;
    }

    const minimum: number = Number(input.min);
    const maximum: number = Number(input.max);

    input.value = String(value);
    readout.textContent = Number.isInteger(value) ? String(value) : value.toFixed(2);

    // The stylesheet fills the track in blue up to this point.
    input.style.setProperty("--fill", `${((value - minimum) / (maximum - minimum)) * 100}%`);
  }

  #togglePanel(): void {
    this.#panel.hidden = !this.#panel.hidden;
  }

  #handleKey(event: KeyboardEvent): void {
    const isTyping: boolean = event.target instanceof HTMLInputElement && event.target.type === "text";

    if (isTyping || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key.toLowerCase() === ButterflyStream.#PANEL_KEY) this.#togglePanel();
  }

  // Set-up ------------------------------------------------------------------------------------

  /** Sizes the canvas and the cell buffers to the window, and works out the stream's course. */
  #fitToWindow(): void {
    const density: number = window.devicePixelRatio || 1;
    const cell: number = this.#settings.grid;

    this.#width = window.innerWidth;
    this.#height = window.innerHeight;

    this.#canvas.width = Math.round(this.#width * density);
    this.#canvas.height = Math.round(this.#height * density);
    this.#context.setTransform(density, 0, 0, density, 0, 0);
    this.#canvas.style.setProperty("--cell-size", `${cell}px`);

    this.#columns = Math.max(1, Math.ceil(this.#width / cell));
    this.#rows = Math.max(1, Math.ceil(this.#height / cell));

    const cellCount: number = this.#columns * this.#rows;

    this.#lit = new Float32Array(cellCount);
    this.#trails = new Float32Array(cellCount);
    this.#sparkles = new Uint8Array(cellCount);
    this.#loose = new Uint8Array(cellCount);

    this.#setCourse();
  }

  /** Works out which way the stream flows, and how far the window reaches along and across it. */
  #setCourse(): void {
    // Screen coordinates grow downwards, so flying "up" means a negative vertical direction.
    let horizontal: number = Math.cos((this.#settings.direction * Math.PI) / 180);
    let vertical: number = -Math.sin((this.#settings.direction * Math.PI) / 180);

    if (this.#settings.cornerToCorner === 1) {
      const diagonal: number = Math.hypot(this.#width, this.#height) || 1;

      horizontal = this.#width / diagonal;
      vertical = -this.#height / diagonal;
    }

    this.#forwardHorizontal = horizontal;
    this.#forwardVertical = vertical;

    // "Across" is forward turned a quarter turn: (-vertical, horizontal).
    this.#reachAlong = (Math.abs(this.#width * horizontal) + Math.abs(this.#height * vertical)) / 2;
    this.#reachAcross = (Math.abs(this.#width * vertical) + Math.abs(this.#height * horizontal)) / 2;
  }

  #handleResize(): void {
    this.#fitToWindow();

    if (Motion.isReduced) this.#drawFrame(0);
  }

  /** How far away a butterfly really counts as, once the Farthest depth setting is applied. */
  #depthOf(butterfly: number): number {
    return (this.#distances[butterfly] ?? 0) * this.#settings.farthestDepth;
  }

  /** The length of one of a butterfly's wings, in pixels. */
  #wingLengthOf(butterfly: number): number {
    const range: number = ButterflyStream.#NEAREST_WING_CELLS - ButterflyStream.#FARTHEST_WING_CELLS;
    const cells: number = ButterflyStream.#NEAREST_WING_CELLS - range * this.#depthOf(butterfly);

    return cells * this.#settings.size * this.#settings.grid;
  }

  /**
   * Gives a butterfly a new depth, rhythm and lane. With `atEntry` it starts just outside the
   * edge the stream enters by; without, anywhere along the stream, so the scene starts full.
   */
  #spawn(butterfly: number, atEntry: boolean): void {
    // A higher Far bias bends the random number towards 1, which means farther away.
    this.#distances[butterfly] = 1 - Math.pow(Math.random(), 1 + this.#settings.farBias * 3);
    this.#rhythms[butterfly] = ButterflyStream.#between(0, Math.PI * 2);
    this.#lanes[butterfly] = ButterflyStream.#between(-1, 1) * this.#reachAcross * this.#settings.spread;
    this.#acrosses[butterfly] = this.#lanes[butterfly] ?? 0;
    this.#acrossSpeeds[butterfly] = 0;

    const margin: number = this.#wingLengthOf(butterfly) * 1.5;

    this.#alongs[butterfly] = atEntry
      ? -this.#reachAlong - margin
      : ButterflyStream.#between(-this.#reachAlong - margin, this.#reachAlong + margin);
  }

  // The frame loop ----------------------------------------------------------------------------

  #tick(timestamp: number): void {
    const elapsedSeconds: number = this.#lastTimestamp === null ? 0 : (timestamp - this.#lastTimestamp) / 1000;

    // Browsers stop animation frames in a hidden tab, so the scene pauses by itself. Capping
    // the step means it carries on from where it was, instead of jumping ahead.
    const seconds: number = Math.min(ButterflyStream.#LONGEST_STEP_SECONDS, elapsedSeconds);

    this.#lastTimestamp = timestamp;
    this.#time += seconds;
    this.#drawFrame(seconds);

    this.#frameRequest = requestAnimationFrame((nextTimestamp: number) => this.#tick(nextTimestamp));
  }

  /** Moves the stream on by `seconds`, stamps every butterfly onto the cells, and paints them. */
  #drawFrame(seconds: number): void {
    const count: number = Math.round(this.#settings.density);

    this.#lit.fill(0);
    this.#sparkles.fill(0);
    this.#loose.fill(0);

    this.#fly(count, seconds);
    this.#keepApart(count, seconds);
    this.#sortFarthestFirst(count);

    for (let place = 0; place < count; place += 1) {
      this.#stamp(this.#drawOrder[place] ?? 0);
    }

    this.#fadeTrails(seconds);
    this.#paint();
  }

  // Motion ------------------------------------------------------------------------------------

  /** Whether a butterfly is coasting right now, wings held open, as set by the Glide slider. */
  #isGliding(butterfly: number): boolean {
    const rhythm: number = this.#rhythms[butterfly] ?? 0;
    const cycle: number = (this.#time / (2.4 + rhythm * 0.4) + rhythm) % 1;

    return cycle < this.#settings.glide;
  }

  /** Each butterfly travels along the stream, swaying and fluttering around its own lane. */
  #fly(count: number, seconds: number): void {
    if (seconds === 0) return;

    const settings: Settings = this.#settings;

    for (let butterfly = 0; butterfly < count; butterfly += 1) {
      const rhythm: number = this.#rhythms[butterfly] ?? 0;
      const across: number = this.#acrosses[butterfly] ?? 0;
      const coasting: number = this.#isGliding(butterfly) ? 0.85 : 1;

      // Far butterflies travel more slowly across the screen.
      const speed: number = ButterflyStream.#BASE_SPEED * settings.speed * (1 - 0.65 * this.#depthOf(butterfly)) * coasting;

      // Three pulls across the stream: back to its lane, a slow sway, and a quick random flutter.
      const pull: number =
        ((this.#lanes[butterfly] ?? 0) - across) * settings.holdCourse * 2 +
        Math.sin(this.#time * 0.6 + rhythm) * settings.sway * 70 +
        ButterflyStream.#between(-1, 1) * settings.flutter * 420;

      let acrossSpeed: number = (this.#acrossSpeeds[butterfly] ?? 0) + pull * seconds;
      acrossSpeed *= Math.max(0, 1 - 2.5 * seconds);

      this.#acrossSpeeds[butterfly] = acrossSpeed;
      this.#acrosses[butterfly] = across + acrossSpeed * seconds;
      this.#alongs[butterfly] = (this.#alongs[butterfly] ?? 0) + speed * seconds;

      // Past the far edge, it comes back in at the entry side as a new butterfly.
      if ((this.#alongs[butterfly] ?? 0) > this.#reachAlong + this.#wingLengthOf(butterfly) * 1.5) this.#spawn(butterfly, true);
    }
  }

  /** Butterflies that have come too close push each other apart, so they never stack. */
  #keepApart(count: number, seconds: number): void {
    if (seconds === 0 || this.#settings.separation === 0) return;

    for (let first = 0; first < count; first += 1) {
      for (let second = first + 1; second < count; second += 1) {
        const gapAlong: number = (this.#alongs[second] ?? 0) - (this.#alongs[first] ?? 0);
        const gapAcross: number = (this.#acrosses[second] ?? 0) - (this.#acrosses[first] ?? 0);
        const gap: number = Math.hypot(gapAlong, gapAcross) || 1;
        const room: number = (this.#wingLengthOf(first) + this.#wingLengthOf(second)) * 0.9 * this.#settings.separation;

        if (gap >= room) continue;

        const push: number = (room - gap) * 2 * seconds;

        this.#alongs[first] = (this.#alongs[first] ?? 0) - (gapAlong / gap) * push;
        this.#acrosses[first] = (this.#acrosses[first] ?? 0) - (gapAcross / gap) * push;
        this.#alongs[second] = (this.#alongs[second] ?? 0) + (gapAlong / gap) * push;
        this.#acrosses[second] = (this.#acrosses[second] ?? 0) + (gapAcross / gap) * push;
      }
    }
  }

  /** Orders the butterflies by distance, farthest first, so near ones are drawn over far ones. */
  #sortFarthestFirst(count: number): void {
    for (let place = 0; place < count; place += 1) {
      this.#drawOrder[place] = place;
    }

    // An insertion sort: quick for a short list that is already nearly in order.
    for (let place = 1; place < count; place += 1) {
      const butterfly: number = this.#drawOrder[place] ?? 0;
      let slot: number = place - 1;

      while (slot >= 0 && (this.#distances[this.#drawOrder[slot] ?? 0] ?? 0) < (this.#distances[butterfly] ?? 0)) {
        this.#drawOrder[slot + 1] = this.#drawOrder[slot] ?? 0;
        slot -= 1;
      }

      this.#drawOrder[slot + 1] = butterfly;
    }
  }

  // Stamping butterflies onto the cells -------------------------------------------------------

  /** Lights the cell under a point given in pixels. A nearer butterfly replaces a farther one. */
  #light(horizontal: number, vertical: number, brightness: number): number {
    const column: number = Math.floor(horizontal / this.#settings.grid);
    const row: number = Math.floor(vertical / this.#settings.grid);

    if (column < 0 || column >= this.#columns || row < 0 || row >= this.#rows) return -1;

    const index: number = row * this.#columns + column;

    this.#lit[index] = brightness;
    this.#sparkles[index] = 0;

    return index;
  }

  /** Stamps one butterfly: four wings, then the dark body over the middle of them. */
  #stamp(butterfly: number): void {
    const along: number = this.#alongs[butterfly] ?? 0;
    const across: number = this.#acrosses[butterfly] ?? 0;
    const wingLength: number = this.#wingLengthOf(butterfly);

    // From stream coordinates to the screen: the middle of the window, plus along, plus across.
    const centerHorizontal: number = this.#width / 2 + this.#forwardHorizontal * along - this.#forwardVertical * across;
    const centerVertical: number = this.#height / 2 + this.#forwardVertical * along + this.#forwardHorizontal * across;

    // It points the way it is actually moving: mostly with the stream, a little across it.
    const drift: number = Math.atan2(this.#acrossSpeeds[butterfly] ?? 0, ButterflyStream.#BASE_SPEED * this.#settings.speed);
    const heading: number = Math.atan2(this.#forwardVertical, this.#forwardHorizontal) + drift;
    const headingHorizontal: number = Math.cos(heading);
    const headingVertical: number = Math.sin(heading);

    // Wings swing from just below flat to folded nearly shut. While gliding they stay open.
    const beat: number = this.#time * this.#settings.flapRate * Math.PI * 2 + (this.#rhythms[butterfly] ?? 0);
    const raised: number = this.#isGliding(butterfly) ? 0.18 : 0.6 + 0.85 * Math.sin(beat);
    const hindRaised: number = this.#isGliding(butterfly) ? 0.18 : 0.6 + 0.85 * Math.sin(beat - 0.5);
    const fade: number = 1 - this.#settings.distanceFade * this.#depthOf(butterfly) * 0.85;

    for (let side = -1; side <= 1; side += 2) {
      this.#stampWing(butterfly, centerHorizontal, centerVertical, headingHorizontal, headingVertical, wingLength, side, hindRaised, -0.3, 0.42, 0.3, 0.42, fade);
      this.#stampWing(butterfly, centerHorizontal, centerVertical, headingHorizontal, headingVertical, wingLength, side, raised, 0.26, 0.5, 0.36, 0.5, fade);
    }

    // The body: a thin, dark line of cells down the middle.
    const steps: number = Math.max(2, Math.ceil(wingLength / (this.#settings.grid * 0.5)));

    for (let step = 0; step <= steps; step += 1) {
      const reach: number = (-0.5 + (step / steps) * 0.95) * wingLength;

      this.#light(centerHorizontal + headingHorizontal * reach, centerVertical + headingVertical * reach, 0.1 * fade);
    }
  }

  /**
   * One wing, as a rounded lobe: an ellipse given by its centre and radii, as shares of the
   * wing length. A raised wing reaches less far across the body, so as the wings beat the
   * outline goes from wide to a thin sliver and back.
   */
  #stampWing(
    butterfly: number,
    centerHorizontal: number,
    centerVertical: number,
    headingHorizontal: number,
    headingVertical: number,
    wingLength: number,
    side: number,
    raised: number,
    lobeAlong: number,
    lobeOutward: number,
    radiusAlong: number,
    radiusOutward: number,
    fade: number,
  ): void {
    const settings: Settings = this.#settings;
    const cell: number = settings.grid;
    const flatness: number = Math.cos(raised);
    const rightHorizontal: number = -headingVertical;
    const rightVertical: number = headingHorizontal;

    // Half a cell between samples, so no cell under the wing is missed.
    const stepsOutward: number = Math.max(2, Math.ceil(wingLength / (cell * 0.5)));
    const stepsAlong: number = Math.max(2, Math.ceil((wingLength * radiusAlong * 2) / (cell * 0.5)));
    const flashFrame: number = Math.floor(this.#time * 14);

    for (let outwardStep = 1; outwardStep <= stepsOutward; outwardStep += 1) {
      const outward: number = outwardStep / stepsOutward;

      for (let alongStep = 0; alongStep <= stepsAlong; alongStep += 1) {
        const along: number = lobeAlong - radiusAlong + (alongStep / stepsAlong) * radiusAlong * 2;
        const offsetAlong: number = (along - lobeAlong) / radiusAlong;
        const offsetOutward: number = (outward - lobeOutward) / radiusOutward;

        // 0 at the middle of the lobe, 1 on its edge.
        const distance: number = offsetAlong * offsetAlong + offsetOutward * offsetOutward;
        if (distance > 1) continue;

        const across: number = outward * wingLength * flatness * side;
        const horizontal: number = centerHorizontal + headingHorizontal * along * wingLength + rightHorizontal * across;
        const vertical: number = centerVertical + headingVertical * along * wingLength + rightVertical * across;

        // Lighter towards the middle of the wing, darker at its edge, and dimmer when turned edge-on.
        const index: number = this.#light(horizontal, vertical, 0);
        if (index < 0) continue;

        const flicker: number = 1 - settings.shimmer * 0.4 * (0.5 + 0.5 * Math.sin(this.#time * 5 + ButterflyStream.#scramble(index) * 6.283));
        const brightness: number = (1 - distance * 0.62) * (0.58 + 0.42 * Math.abs(flatness)) * fade * flicker;

        this.#lit[index] = Math.max(0.06, brightness);

        // A few cells near the wingtip flash white for a moment.
        const isNearTip: boolean = outward > 0.7 && distance > 0.35;

        if (isNearTip && ButterflyStream.#scramble(index * 31 + flashFrame + butterfly) < settings.sparkle * 0.07) {
          this.#sparkles[index] = 1;
        }

        // Now and then a character comes loose from the edge into the empty cell beyond it.
        if (distance > 0.86 && ButterflyStream.#scramble(index * 17 + Math.floor(this.#time * 6)) < 0.1 * settings.asciiDetail) {
          this.#loosen(horizontal + rightHorizontal * side * cell * 1.6, vertical + rightVertical * side * cell * 1.6, index);
        }
      }
    }
  }

  /** Leaves a stray character in the cell under a point, if that cell is empty. */
  #loosen(horizontal: number, vertical: number, seed: number): void {
    const column: number = Math.floor(horizontal / this.#settings.grid);
    const row: number = Math.floor(vertical / this.#settings.grid);

    if (column < 0 || column >= this.#columns || row < 0 || row >= this.#rows) return;

    const index: number = row * this.#columns + column;
    const glyphs: number = ButterflyStream.#GLYPH_RAMP.length - 1;

    if ((this.#lit[index] ?? 0) === 0) this.#loose[index] = 1 + Math.floor(ButterflyStream.#scramble(seed) * glyphs);
  }

  // Painting ----------------------------------------------------------------------------------

  /** Every trail cell dims a little, and each lit cell leaves its mark for the frames that follow. */
  #fadeTrails(seconds: number): void {
    // The Trail fade setting is per frame at sixty frames a second; this keeps it the same at any rate.
    const keep: number = Math.pow(this.#settings.trailFade, seconds * 60);
    const cellCount: number = this.#columns * this.#rows;

    for (let index = 0; index < cellCount; index += 1) {
      const faded: number = (this.#trails[index] ?? 0) * keep;
      const fresh: number = (this.#lit[index] ?? 0) * this.#settings.trail;

      this.#trails[index] = faded > fresh ? faded : fresh;
    }
  }

  /** Prepares the shades of the swarm's colour, from dim and greyish to bright and saturated. */
  #prepareShades(): void {
    const hue: number = (ButterflyStream.#BASE_HUE + this.#settings.hueShift) % 360;

    if (hue === this.#shadesHue) return;

    this.#shadesHue = hue;

    for (let shade = 0; shade < ButterflyStream.#SHADES; shade += 1) {
      const brightness: number = shade / (ButterflyStream.#SHADES - 1);

      this.#shades[shade] = `hsl(${hue} ${Math.round(26 + 68 * brightness)}% ${Math.round(9 + 49 * brightness)}%)`;
      this.#innerShades[shade] = `hsl(${hue} ${Math.round(40 + 55 * brightness)}% ${Math.round(22 + 46 * brightness)}%)`;
    }
  }

  /** Paints the cells: a square for each lit or trailing one, and a character in the brightest. */
  #paint(): void {
    const context: CanvasRenderingContext2D = this.#context;
    const cell: number = this.#settings.grid;
    const side: number = cell - 1;
    const inset: number = Math.max(1, Math.round(cell * 0.24));
    const cellCount: number = this.#columns * this.#rows;
    const lastShade: number = ButterflyStream.#SHADES - 1;
    const glyphs: number = ButterflyStream.#GLYPH_RAMP.length - 1;

    // Only cells brighter than this carry a character. More ASCII detail lowers the bar.
    const glyphFrom: number = 1 - this.#settings.asciiDetail * 0.62;

    this.#prepareShades();

    context.clearRect(0, 0, this.#width, this.#height);
    context.font = `${Math.max(5, Math.round(cell * 0.95))}px ui-monospace, "SF Mono", Menlo, Consolas, monospace`;
    context.textBaseline = "middle";
    context.textAlign = "center";

    for (let index = 0; index < cellCount; index += 1) {
      const lit: number = this.#lit[index] ?? 0;
      const trail: number = Math.min(0.42, this.#trails[index] ?? 0);
      const loose: number = this.#loose[index] ?? 0;
      const brightness: number = lit > trail ? lit : trail;

      if (brightness < 0.03 && loose === 0) continue;

      const column: number = index % this.#columns;
      const left: number = column * cell;
      const top: number = ((index - column) / this.#columns) * cell;

      if (brightness >= 0.03) {
        const shade: number = Math.min(lastShade, Math.round(brightness * lastShade));

        context.fillStyle = (this.#sparkles[index] ?? 0) === 1 ? "#fff6f8" : (this.#shades[shade] ?? "#000000");
        context.fillRect(left, top, side, side);

        // Bright cells get a lighter square inside, which makes them look lit from within.
        if (lit > 0.55 && (this.#sparkles[index] ?? 0) === 0) {
          context.fillStyle = this.#innerShades[shade] ?? "#000000";
          context.fillRect(left + inset, top + inset, side - inset * 2, side - inset * 2);
        }
      }

      if (lit > glyphFrom) {
        context.fillStyle = "rgb(250 246 248 / 0.9)";
        context.fillText(ButterflyStream.#GLYPH_RAMP.charAt(Math.max(1, Math.round(lit * glyphs))), left + side / 2, top + side / 2 + 0.5);
      } else if (loose > 0) {
        context.fillStyle = "rgb(250 246 248 / 0.4)";
        context.fillText(ButterflyStream.#GLYPH_RAMP.charAt(loose), left + side / 2, top + side / 2 + 0.5);
      }
    }
  }
}
