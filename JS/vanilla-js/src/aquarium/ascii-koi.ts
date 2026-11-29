import { Motion } from "../shared/motion";
import type { Scene } from "./scene";

/**
 * A koi pond in ASCII art, seen from above: drifting specks, ripples spreading on the surface,
 * a few dim koi deep down, and several large koi near the surface whose rounded bodies are
 * shaded by choosing characters from a dark-to-bright ramp.
 *
 * It is drawn the same way as the deep-sea scene. Each frame the layers write characters into
 * typed-array buffers, one entry per grid cell, and the buffers are drawn to the canvas in one pass.
 */
export class AsciiKoi implements Scene {
  // Palette -----------------------------------------------------------------------------------

  static readonly #BACKGROUND_COLOUR = "#04090c";

  /** Every colour the scene uses. Cells store an index into this list. */
  static readonly #PALETTE: readonly string[] = [
    "#27424d", // 0: specks and ripples, darkest
    "#3d6370", // 1: specks and ripples, middle
    "#6f9aa6", // 2: specks and ripples, lightest
    "#aab6c8", // 3: white scales in shade
    "#ffffff", // 4: white scales in light
    "#c9501c", // 5: orange scales in shade
    "#ff8b3d", // 6: orange scales in light
    "#a8321a", // 7: red scales in shade
    "#ef5a2e", // 8: red scales in light
    "#b9861a", // 9: gold scales in shade
    "#ffcf4a", // 10: gold scales in light
    "#cfe3ea", // 11: fins
    "#05090c", // 12: eyes
    "#2f5661", // 13: the dim koi deep down
  ];

  static readonly #WATER_PAINTS = 3;

  /** A colour family is two neighbouring paints, shade then light, starting here. */
  static readonly #FIRST_SCALE_PAINT = 3;
  static readonly #WHITE_FAMILY = 0;
  static readonly #ORANGE_FAMILY = 1;
  static readonly #RED_FAMILY = 2;
  static readonly #GOLD_FAMILY = 3;

  static readonly #FIN_PAINT = 11;
  static readonly #EYE_PAINT = 12;
  static readonly #DEEP_PAINT = 13;

  // Characters --------------------------------------------------------------------------------

  /** Characters from dark to bright. A surface is shaded by choosing one of these. */
  static readonly #GLYPH_RAMP = " .:;!il1[]{}<>+=tjrcvxzuneoa08&#%$BQ@";

  static readonly #SPECK_GLYPHS = "·.+*";

  // Grid and timing ---------------------------------------------------------------------------

  /** The size of one character cell, in pixels, when the window is `#REFERENCE_WIDTH` wide. */
  static readonly #CELL_WIDTH = 7;
  static readonly #CELL_HEIGHT = 13;
  static readonly #REFERENCE_WIDTH = 1080;

  static readonly #FRAMES_PER_SECOND = 30;

  /** The longest step one frame may simulate, so nothing leaps after the tab was hidden. */
  static readonly #LONGEST_STEP_SECONDS = 0.1;

  // The koi -----------------------------------------------------------------------------------

  /** The dim koi deep down come first in every list, then the large ones near the surface. */
  static readonly #DEEP_KOI = 4;
  static readonly #SURFACE_KOI = 7;
  static readonly #KOI_COUNT = AsciiKoi.#DEEP_KOI + AsciiKoi.#SURFACE_KOI;

  /** The points along each spine, nose to tail. */
  static readonly #SPINE_POINTS = 18;

  /** A surface koi's length as a share of the window's width, and its limits in pixels. */
  static readonly #LENGTH_SHARE = 0.14;
  static readonly #SHORTEST_LENGTH = 160;
  static readonly #LONGEST_LENGTH = 270;

  /** How much smaller the koi deep down are drawn. */
  static readonly #DEEP_SCALE = 0.6;

  /** Half the body's greatest width, as a share of its length. */
  static readonly #HALF_WIDTH_SHARE = 0.115;

  /** Speeds in pixels per second. */
  static readonly #SLOWEST_SPEED = 34;
  static readonly #FASTEST_SPEED = 60;

  static readonly #MOST_PATCHES = 4;

  /** Where the light comes from: the upper left, and above the water. */
  static readonly #LIGHT_HORIZONTAL = -0.45;
  static readonly #LIGHT_VERTICAL = -0.5;
  static readonly #LIGHT_FROM_ABOVE = 0.74;

  // Counts ------------------------------------------------------------------------------------

  static readonly #SPECK_COUNT = 110;
  static readonly #RIPPLE_COUNT = 3;

  /** How long a ripple takes to spread and fade, in seconds, and how wide it gets, in rows. */
  static readonly #RIPPLE_SECONDS = 2.6;
  static readonly #RIPPLE_REACH = 9;

  // State -------------------------------------------------------------------------------------

  readonly #canvas: HTMLCanvasElement;
  readonly #context: CanvasRenderingContext2D;

  /** Aborted by `stop`, which removes every listener added with it. */
  readonly #listeners = new AbortController();

  #frameRequest: number | null = null;
  #lastTimestamp: number | null = null;

  /** Seconds of animation shown so far. It only advances while frames are being drawn. */
  #sceneTime = 0;

  /** Seconds of animation not yet drawn, so the scene can hold to thirty frames a second. */
  #pendingSeconds = 0;

  #width = 0;
  #height = 0;
  #cellWidth: number = AsciiKoi.#CELL_WIDTH;
  #cellHeight: number = AsciiKoi.#CELL_HEIGHT;
  #columns = 1;
  #rows = 1;

  // One entry per grid cell: the character, its colour, how solid it is, how near it is to the
  // viewer (nearer characters replace farther ones), and whether it glows.
  #glyphs = new Uint16Array(1);
  #paints = new Uint8Array(1);
  #opacities = new Float32Array(1);
  #depths = new Float32Array(1);
  #glows = new Uint8Array(1);

  // Specks in the water. Positions are in cells.
  readonly #speckColumns = new Float32Array(AsciiKoi.#SPECK_COUNT);
  readonly #speckRows = new Float32Array(AsciiKoi.#SPECK_COUNT);
  readonly #speckRhythms = new Float32Array(AsciiKoi.#SPECK_COUNT);
  readonly #speckSpeeds = new Float32Array(AsciiKoi.#SPECK_COUNT);

  // Ripples. Positions are in cells; a start time in the future means the ripple is waiting.
  readonly #rippleColumns = new Float32Array(AsciiKoi.#RIPPLE_COUNT);
  readonly #rippleRows = new Float32Array(AsciiKoi.#RIPPLE_COUNT);
  readonly #rippleStarts = new Float32Array(AsciiKoi.#RIPPLE_COUNT);

  // The koi. Spines hold `#SPINE_POINTS` positions per koi, in pixels, nose first.
  readonly #spineHorizontals = new Float32Array(AsciiKoi.#KOI_COUNT * AsciiKoi.#SPINE_POINTS);
  readonly #spineVerticals = new Float32Array(AsciiKoi.#KOI_COUNT * AsciiKoi.#SPINE_POINTS);
  readonly #headings = new Float32Array(AsciiKoi.#KOI_COUNT);
  readonly #speeds = new Float32Array(AsciiKoi.#KOI_COUNT);
  readonly #lengths = new Float32Array(AsciiKoi.#KOI_COUNT);
  readonly #rhythms = new Float32Array(AsciiKoi.#KOI_COUNT);
  readonly #swayRates = new Float32Array(AsciiKoi.#KOI_COUNT);

  // Each koi's markings: a base colour family, and up to `#MOST_PATCHES` patches along the body.
  // A patch side of -1 is the left of the back, 1 the right, and 0 right across it.
  readonly #baseFamilies = new Uint8Array(AsciiKoi.#KOI_COUNT);
  readonly #patchCounts = new Uint8Array(AsciiKoi.#KOI_COUNT);
  readonly #patchStarts = new Float32Array(AsciiKoi.#KOI_COUNT * AsciiKoi.#MOST_PATCHES);
  readonly #patchEnds = new Float32Array(AsciiKoi.#KOI_COUNT * AsciiKoi.#MOST_PATCHES);
  readonly #patchSides = new Int8Array(AsciiKoi.#KOI_COUNT * AsciiKoi.#MOST_PATCHES);
  readonly #patchFamilies = new Uint8Array(AsciiKoi.#KOI_COUNT * AsciiKoi.#MOST_PATCHES);

  constructor(canvas: HTMLCanvasElement) {
    const context: CanvasRenderingContext2D | null = canvas.getContext("2d");
    if (context === null) throw new Error("This browser cannot draw on a canvas");

    this.#canvas = canvas;
    this.#context = context;

    this.#fitToWindow();
    this.#scatterSpecks();
    this.#scheduleRipples();

    for (let koi = 0; koi < AsciiKoi.#KOI_COUNT; koi += 1) {
      this.#createKoi(koi);
    }

    window.addEventListener("resize", () => this.#handleResize(), { signal: this.#listeners.signal });

    if (Motion.isReduced) {
      this.#render(0);
    } else {
      this.#frameRequest = requestAnimationFrame((timestamp: number) => this.#tick(timestamp));
    }
  }

  stop(): void {
    this.#listeners.abort();

    if (this.#frameRequest !== null) cancelAnimationFrame(this.#frameRequest);
    this.#frameRequest = null;
  }

  // Set-up ------------------------------------------------------------------------------------

  static #between(lowest: number, highest: number): number {
    return lowest + Math.random() * (highest - lowest);
  }

  /** How wide the body is at a position from nose (0) to tail (1), as a share of its widest. */
  static #bodyWidthAt(position: number): number {
    if (position < 0.12) return 0.55 + (position / 0.12) * 0.45;
    if (position < 0.4) return 1;

    return Math.max(0.14, 1 - ((position - 0.4) / 0.55) * 0.86);
  }

  /** The character that best matches a stroke running in the given direction on screen. */
  static #strokeGlyph(horizontal: number, vertical: number): number {
    let angle: number = Math.atan2(vertical, horizontal);
    if (angle < 0) angle += Math.PI;

    if (angle < Math.PI / 8 || angle >= (Math.PI * 7) / 8) return "-".charCodeAt(0);
    if (angle < (Math.PI * 3) / 8) return "\\".charCodeAt(0);
    if (angle < (Math.PI * 5) / 8) return "|".charCodeAt(0);

    return "/".charCodeAt(0);
  }

  /** Sizes the canvas and the character grid to the window, sharp on high-density screens. */
  #fitToWindow(): void {
    const density: number = window.devicePixelRatio || 1;

    this.#width = window.innerWidth;
    this.#height = window.innerHeight;

    this.#canvas.width = Math.round(this.#width * density);
    this.#canvas.height = Math.round(this.#height * density);
    this.#context.setTransform(density, 0, 0, density, 0, 0);

    // Cells grow with the window, within limits, so the scene keeps a similar character count.
    const scale: number = Math.min(1.7, Math.max(0.85, this.#width / AsciiKoi.#REFERENCE_WIDTH));

    this.#cellWidth = AsciiKoi.#CELL_WIDTH * scale;
    this.#cellHeight = AsciiKoi.#CELL_HEIGHT * scale;
    this.#columns = Math.max(1, Math.ceil(this.#width / this.#cellWidth));
    this.#rows = Math.max(1, Math.ceil(this.#height / this.#cellHeight));

    const cellCount: number = this.#columns * this.#rows;

    this.#glyphs = new Uint16Array(cellCount);
    this.#paints = new Uint8Array(cellCount);
    this.#opacities = new Float32Array(cellCount);
    this.#depths = new Float32Array(cellCount);
    this.#glows = new Uint8Array(cellCount);
  }

  #handleResize(): void {
    this.#fitToWindow();
    this.#scatterSpecks();

    if (Motion.isReduced) this.#render(0);
  }

  #scatterSpecks(): void {
    for (let index = 0; index < AsciiKoi.#SPECK_COUNT; index += 1) {
      this.#speckColumns[index] = AsciiKoi.#between(0, this.#columns);
      this.#speckRows[index] = AsciiKoi.#between(0, this.#rows);
      this.#speckRhythms[index] = AsciiKoi.#between(0, Math.PI * 2);
      this.#speckSpeeds[index] = AsciiKoi.#between(0.2, 0.7);
    }
  }

  #scheduleRipples(): void {
    for (let index = 0; index < AsciiKoi.#RIPPLE_COUNT; index += 1) {
      this.#rippleStarts[index] = AsciiKoi.#between(0.5, 6);
    }
  }

  /** Gives one koi its size, speed, markings and a starting place somewhere in the window. */
  #createKoi(koi: number): void {
    const isDeep: boolean = koi < AsciiKoi.#DEEP_KOI;
    const fullLength: number = Math.min(
      AsciiKoi.#LONGEST_LENGTH,
      Math.max(AsciiKoi.#SHORTEST_LENGTH, this.#width * AsciiKoi.#LENGTH_SHARE),
    );
    const length: number = fullLength * AsciiKoi.#between(0.8, 1.12) * (isDeep ? AsciiKoi.#DEEP_SCALE : 1);

    this.#lengths[koi] = length;
    this.#speeds[koi] = AsciiKoi.#between(AsciiKoi.#SLOWEST_SPEED, AsciiKoi.#FASTEST_SPEED) * (isDeep ? 0.6 : 1);
    this.#rhythms[koi] = AsciiKoi.#between(0, Math.PI * 2);
    this.#swayRates[koi] = AsciiKoi.#between(1.9, 2.8);

    this.#createMarkings(koi);

    const headHorizontal: number = AsciiKoi.#between(0, this.#width);
    const headVertical: number = AsciiKoi.#between(0, this.#height);
    const heading: number = AsciiKoi.#between(0, Math.PI * 2);

    this.#headings[koi] = heading;

    // Stretched out straight behind the head.
    const spacing: number = length / (AsciiKoi.#SPINE_POINTS - 1);

    for (let point = 0; point < AsciiKoi.#SPINE_POINTS; point += 1) {
      const index: number = koi * AsciiKoi.#SPINE_POINTS + point;

      this.#spineHorizontals[index] = headHorizontal - Math.cos(heading) * spacing * point;
      this.#spineVerticals[index] = headVertical - Math.sin(heading) * spacing * point;
    }
  }

  /** One koi in five is solid gold. The rest are white with orange and red patches. */
  #createMarkings(koi: number): void {
    const isGolden: boolean = Math.random() < 0.2;

    this.#baseFamilies[koi] = isGolden ? AsciiKoi.#GOLD_FAMILY : AsciiKoi.#WHITE_FAMILY;
    this.#patchCounts[koi] = isGolden ? 0 : 2 + Math.floor(Math.random() * (AsciiKoi.#MOST_PATCHES - 1));

    for (let patch = 0; patch < AsciiKoi.#MOST_PATCHES; patch += 1) {
      const index: number = koi * AsciiKoi.#MOST_PATCHES + patch;
      const start: number = AsciiKoi.#between(0, 0.72);

      this.#patchStarts[index] = start;
      this.#patchEnds[index] = start + AsciiKoi.#between(0.12, 0.3);
      this.#patchSides[index] = Math.floor(Math.random() * 4) - 1 > 1 ? 0 : Math.floor(Math.random() * 3) - 1;
      this.#patchFamilies[index] = Math.random() < 0.3 ? AsciiKoi.#RED_FAMILY : AsciiKoi.#ORANGE_FAMILY;
    }
  }

  // The frame loop ----------------------------------------------------------------------------

  /** Runs on every animation frame, but only draws thirty times a second. */
  #tick(timestamp: number): void {
    const elapsedSeconds: number = this.#lastTimestamp === null ? 0 : (timestamp - this.#lastTimestamp) / 1000;

    this.#lastTimestamp = timestamp;

    // Browsers stop animation frames in a hidden tab, so the scene pauses by itself. Capping
    // the step means it carries on from where it was, instead of jumping ahead.
    this.#pendingSeconds += Math.min(AsciiKoi.#LONGEST_STEP_SECONDS, elapsedSeconds);

    const frameSeconds: number = 1 / AsciiKoi.#FRAMES_PER_SECOND;

    if (this.#pendingSeconds >= frameSeconds) {
      this.#sceneTime += this.#pendingSeconds;
      this.#render(this.#pendingSeconds);
      this.#pendingSeconds = 0;
    }

    this.#frameRequest = requestAnimationFrame((nextTimestamp: number) => this.#tick(nextTimestamp));
  }

  /** Draws one frame. `seconds` is how much time has passed since the previous one. */
  #render(seconds: number): void {
    this.#clearBuffers();
    this.#drawSpecks(seconds);
    this.#drawRipples();

    for (let koi = 0; koi < AsciiKoi.#KOI_COUNT; koi += 1) {
      this.#swim(koi, seconds);
      this.#drawKoi(koi);
    }

    this.#flush();
  }

  #clearBuffers(): void {
    this.#glyphs.fill(0);
    this.#depths.fill(-Infinity);
    this.#glows.fill(0);
  }

  /** Writes one character into a cell, unless something nearer the viewer is already there. */
  #put(column: number, row: number, glyph: number, paint: number, opacity: number, depth: number, glows: boolean): void {
    if (column < 0 || column >= this.#columns || row < 0 || row >= this.#rows) return;

    const index: number = row * this.#columns + column;

    if (depth < (this.#depths[index] ?? -Infinity)) return;

    this.#glyphs[index] = glyph;
    this.#paints[index] = paint;
    this.#opacities[index] = opacity;
    this.#depths[index] = depth;
    this.#glows[index] = glows ? 1 : 0;
  }

  /** Writes a character at a place given in pixels. */
  #putAt(horizontal: number, vertical: number, glyph: number, paint: number, opacity: number, depth: number, glows: boolean): void {
    const column: number = Math.floor(horizontal / this.#cellWidth);
    const row: number = Math.floor(vertical / this.#cellHeight);

    this.#put(column, row, glyph, paint, opacity, depth, glows);
  }

  /** Draws the buffers to the canvas: every character once, then the glowing ones again, blurred. */
  #flush(): void {
    const context: CanvasRenderingContext2D = this.#context;
    const cellCount: number = this.#columns * this.#rows;

    context.globalAlpha = 1;
    context.fillStyle = AsciiKoi.#BACKGROUND_COLOUR;
    context.fillRect(0, 0, this.#width, this.#height);

    context.font = `${Math.round(this.#cellHeight * 0.95)}px ui-monospace, "SF Mono", Menlo, Consolas, monospace`;
    context.textBaseline = "top";

    for (let index = 0; index < cellCount; index += 1) {
      const glyph: number = this.#glyphs[index] ?? 0;
      if (glyph === 0) continue;

      const column: number = index % this.#columns;
      const row: number = (index - column) / this.#columns;

      context.globalAlpha = this.#opacities[index] ?? 1;
      context.fillStyle = AsciiKoi.#PALETTE[this.#paints[index] ?? 0] ?? "#ffffff";
      context.fillText(String.fromCharCode(glyph), column * this.#cellWidth, row * this.#cellHeight);
    }

    // The soft glow: the brightest characters once more, each with a blurred shadow in its own colour.
    context.shadowBlur = this.#cellHeight * 0.7;
    context.globalAlpha = 0.5;

    for (let index = 0; index < cellCount; index += 1) {
      if ((this.#glows[index] ?? 0) === 0) continue;

      const column: number = index % this.#columns;
      const row: number = (index - column) / this.#columns;
      const colour: string = AsciiKoi.#PALETTE[this.#paints[index] ?? 0] ?? "#ffffff";

      context.shadowColor = colour;
      context.fillStyle = colour;
      context.fillText(String.fromCharCode(this.#glyphs[index] ?? 0), column * this.#cellWidth, row * this.#cellHeight);
    }

    context.shadowBlur = 0;
    context.globalAlpha = 1;
  }

  // Layer 1: the water ------------------------------------------------------------------------

  /** Specks that drift slowly sideways and twinkle. */
  #drawSpecks(seconds: number): void {
    const time: number = this.#sceneTime;

    for (let index = 0; index < AsciiKoi.#SPECK_COUNT; index += 1) {
      const rhythm: number = this.#speckRhythms[index] ?? 0;
      let column: number = (this.#speckColumns[index] ?? 0) + (this.#speckSpeeds[index] ?? 0) * seconds;

      // A speck that drifts off the right comes back in on the left.
      if (column > this.#columns + 1) column = -1;
      this.#speckColumns[index] = column;

      const row: number = Math.round((this.#speckRows[index] ?? 0) + Math.sin(time * 0.35 + rhythm) * 0.6);
      const twinkle: number = 0.2 + 0.35 * (0.5 + 0.5 * Math.sin(time * 1.2 + rhythm * 3));
      const glyph: number = AsciiKoi.#SPECK_GLYPHS.charCodeAt(index % AsciiKoi.#SPECK_GLYPHS.length);

      this.#put(Math.round(column), row, glyph, index % AsciiKoi.#WATER_PAINTS, twinkle, -5000, false);
    }
  }

  /** Rings that spread out and fade, as if something had touched the surface. */
  #drawRipples(): void {
    const time: number = this.#sceneTime;

    for (let index = 0; index < AsciiKoi.#RIPPLE_COUNT; index += 1) {
      const age: number = time - (this.#rippleStarts[index] ?? 0);

      if (age < 0) continue;

      if (age > AsciiKoi.#RIPPLE_SECONDS) {
        // This one has faded. Start the next somewhere else, a little later.
        this.#rippleColumns[index] = AsciiKoi.#between(0, this.#columns);
        this.#rippleRows[index] = AsciiKoi.#between(0, this.#rows);
        this.#rippleStarts[index] = time + AsciiKoi.#between(1, 5);
        continue;
      }

      this.#drawRing(index, age / AsciiKoi.#RIPPLE_SECONDS);
    }
  }

  #drawRing(ripple: number, progress: number): void {
    const steps = 56;
    const reach: number = progress * AsciiKoi.#RIPPLE_REACH;

    // Cells are taller than they are wide, so the ring is stretched sideways to look round.
    const stretch: number = this.#cellHeight / this.#cellWidth;

    for (let step = 0; step < steps; step += 1) {
      const angle: number = (step / steps) * Math.PI * 2;
      const column: number = Math.round((this.#rippleColumns[ripple] ?? 0) + Math.cos(angle) * reach * stretch);
      const row: number = Math.round((this.#rippleRows[ripple] ?? 0) + Math.sin(angle) * reach);

      // The stroke runs around the ring, at right angles to the direction from its centre.
      const glyph: number = AsciiKoi.#strokeGlyph(-Math.sin(angle), Math.cos(angle));

      this.#put(column, row, glyph, AsciiKoi.#WATER_PAINTS - 1, (1 - progress) * 0.55, -4000, false);
    }
  }

  // Layers 2 and 3: the koi -------------------------------------------------------------------

  /**
   * Moves one koi on. The head swims forward with a slight side-to-side sway, and each point
   * behind is pulled along at a fixed distance, which bends the body into a swimming wave.
   */
  #swim(koi: number, seconds: number): void {
    if (seconds === 0) return;

    const first: number = koi * AsciiKoi.#SPINE_POINTS;
    const time: number = this.#sceneTime;
    const rhythm: number = this.#rhythms[koi] ?? 0;
    const length: number = this.#lengths[koi] ?? 0;

    // A slow drift in heading makes the path curve; a faster sway makes the body ripple.
    const heading: number = (this.#headings[koi] ?? 0) + Math.sin(time * 0.3 + rhythm) * 0.35 * seconds;
    const direction: number = heading + Math.sin(time * (this.#swayRates[koi] ?? 2) + rhythm) * 0.3;
    const distance: number = (this.#speeds[koi] ?? 0) * seconds;

    this.#headings[koi] = heading;
    this.#spineHorizontals[first] = (this.#spineHorizontals[first] ?? 0) + Math.cos(direction) * distance;
    this.#spineVerticals[first] = (this.#spineVerticals[first] ?? 0) + Math.sin(direction) * distance;

    this.#wrapAround(koi, length);
    this.#pullBodyAlong(koi, length / (AsciiKoi.#SPINE_POINTS - 1));
  }

  /** A koi that has swum fully off one edge comes back in from the opposite one. */
  #wrapAround(koi: number, margin: number): void {
    const first: number = koi * AsciiKoi.#SPINE_POINTS;
    const headHorizontal: number = this.#spineHorizontals[first] ?? 0;
    const headVertical: number = this.#spineVerticals[first] ?? 0;
    let shiftHorizontal = 0;
    let shiftVertical = 0;

    if (headHorizontal < -margin) shiftHorizontal = this.#width + margin * 2;
    if (headHorizontal > this.#width + margin) shiftHorizontal = -(this.#width + margin * 2);
    if (headVertical < -margin) shiftVertical = this.#height + margin * 2;
    if (headVertical > this.#height + margin) shiftVertical = -(this.#height + margin * 2);

    if (shiftHorizontal === 0 && shiftVertical === 0) return;

    // Move the whole body together, so it does not stretch across the water.
    for (let point = 0; point < AsciiKoi.#SPINE_POINTS; point += 1) {
      this.#spineHorizontals[first + point] = (this.#spineHorizontals[first + point] ?? 0) + shiftHorizontal;
      this.#spineVerticals[first + point] = (this.#spineVerticals[first + point] ?? 0) + shiftVertical;
    }
  }

  #pullBodyAlong(koi: number, spacing: number): void {
    const first: number = koi * AsciiKoi.#SPINE_POINTS;

    for (let point = 1; point < AsciiKoi.#SPINE_POINTS; point += 1) {
      const frontHorizontal: number = this.#spineHorizontals[first + point - 1] ?? 0;
      const frontVertical: number = this.#spineVerticals[first + point - 1] ?? 0;
      const gapHorizontal: number = (this.#spineHorizontals[first + point] ?? 0) - frontHorizontal;
      const gapVertical: number = (this.#spineVerticals[first + point] ?? 0) - frontVertical;
      const gap: number = Math.hypot(gapHorizontal, gapVertical) || 1;

      this.#spineHorizontals[first + point] = frontHorizontal + (gapHorizontal / gap) * spacing;
      this.#spineVerticals[first + point] = frontVertical + (gapVertical / gap) * spacing;
    }
  }

  /** The colour family of the scales at a place on the back: a patch if one covers it, else the base. */
  #familyAt(koi: number, position: number, lateral: number): number {
    const count: number = this.#patchCounts[koi] ?? 0;

    for (let patch = 0; patch < count; patch += 1) {
      const index: number = koi * AsciiKoi.#MOST_PATCHES + patch;
      const side: number = this.#patchSides[index] ?? 0;

      // The edge wavers across the back, so a patch looks painted on and not ruled.
      const wavering: number = position + Math.sin(lateral * 3 + index) * 0.025;
      const isAlongside: boolean = wavering >= (this.#patchStarts[index] ?? 0) && wavering <= (this.#patchEnds[index] ?? 0);
      const isOnSide: boolean = side === 0 || (side < 0 ? lateral < 0.15 : lateral > -0.15);

      if (isAlongside && isOnSide) return this.#patchFamilies[index] ?? AsciiKoi.#ORANGE_FAMILY;
    }

    return this.#baseFamilies[koi] ?? AsciiKoi.#WHITE_FAMILY;
  }

  #drawKoi(koi: number): void {
    const isDeep: boolean = koi < AsciiKoi.#DEEP_KOI;

    // Each koi gets its own band of depth, so one fish is always wholly above or below another.
    const depth: number = isDeep ? -3000 + koi * 10 : koi * 10;

    this.#drawBody(koi, depth, isDeep);
    this.#drawTail(koi, depth - 1, isDeep);

    if (!isDeep) {
      this.#drawSideFins(koi, depth - 1);
      this.#drawEyes(koi, depth + 5);
    }
  }

  /**
   * The body is treated as a rounded tube. At each place along the spine it is sampled from one
   * side to the other; the middle of the back is highest and faces the light most directly.
   */
  #drawBody(koi: number, depth: number, isDeep: boolean): void {
    const first: number = koi * AsciiKoi.#SPINE_POINTS;
    const lastPoint: number = AsciiKoi.#SPINE_POINTS - 1;
    const length: number = this.#lengths[koi] ?? 0;
    const halfWidth: number = length * AsciiKoi.#HALF_WIDTH_SHARE;
    const brightestGlyph: number = AsciiKoi.#GLYPH_RAMP.length - 1;

    // Enough samples that no cell between them is missed.
    const stepsAlong: number = Math.max(1, Math.ceil(length / lastPoint / (this.#cellWidth * 0.6)));
    const stepsAcross: number = Math.max(2, Math.ceil(halfWidth / (this.#cellWidth * 0.45)));

    for (let point = 0; point < lastPoint; point += 1) {
      const frontHorizontal: number = this.#spineHorizontals[first + point] ?? 0;
      const frontVertical: number = this.#spineVerticals[first + point] ?? 0;
      const backHorizontal: number = this.#spineHorizontals[first + point + 1] ?? 0;
      const backVertical: number = this.#spineVerticals[first + point + 1] ?? 0;
      const segmentLength: number = Math.hypot(frontHorizontal - backHorizontal, frontVertical - backVertical) || 1;

      // The direction across the body, at right angles to the spine.
      const acrossHorizontal: number = -(frontVertical - backVertical) / segmentLength;
      const acrossVertical: number = (frontHorizontal - backHorizontal) / segmentLength;
      const sideLight: number = acrossHorizontal * AsciiKoi.#LIGHT_HORIZONTAL + acrossVertical * AsciiKoi.#LIGHT_VERTICAL;

      for (let along = 0; along < stepsAlong; along += 1) {
        const share: number = along / stepsAlong;
        const position: number = (point + share) / lastPoint;
        if (position > 0.93) break;

        const centerHorizontal: number = frontHorizontal + (backHorizontal - frontHorizontal) * share;
        const centerVertical: number = frontVertical + (backVertical - frontVertical) * share;
        const width: number = AsciiKoi.#bodyWidthAt(position) * halfWidth;

        for (let across = -stepsAcross; across <= stepsAcross; across += 1) {
          const lateral: number = across / stepsAcross;
          const rise: number = Math.sqrt(1 - lateral * lateral);
          const light: number = lateral * sideLight + rise * AsciiKoi.#LIGHT_FROM_ABOVE;
          const brightness: number = 0.22 + 0.78 * Math.max(0, light);
          const rampIndex: number = Math.max(1, Math.min(brightestGlyph, Math.round(brightness * brightestGlyph)));
          const horizontal: number = centerHorizontal + acrossHorizontal * lateral * width;
          const vertical: number = centerVertical + acrossVertical * lateral * width;

          if (isDeep) {
            // Far below the surface: one dim colour, the darker half of the ramp, no glow.
            const glyph: number = AsciiKoi.#GLYPH_RAMP.charCodeAt(Math.max(1, Math.round(rampIndex * 0.45)));

            this.#putAt(horizontal, vertical, glyph, AsciiKoi.#DEEP_PAINT, 0.4, depth + rise, false);
            continue;
          }

          const family: number = this.#familyAt(koi, position, lateral);
          const paint: number = AsciiKoi.#FIRST_SCALE_PAINT + family * 2 + (brightness > 0.56 ? 1 : 0);

          this.#putAt(horizontal, vertical, AsciiKoi.#GLYPH_RAMP.charCodeAt(rampIndex), paint, 1, depth + rise, brightness > 0.7);
        }
      }
    }
  }

  /** A fan of strokes behind the last spine point, swinging with the end of the body. */
  #drawTail(koi: number, depth: number, isDeep: boolean): void {
    const first: number = koi * AsciiKoi.#SPINE_POINTS;
    const last: number = first + AsciiKoi.#SPINE_POINTS - 1;
    const tipHorizontal: number = this.#spineHorizontals[last - 1] ?? 0;
    const tipVertical: number = this.#spineVerticals[last - 1] ?? 0;
    const backward: number = Math.atan2(
      (this.#spineVerticals[last] ?? 0) - (this.#spineVerticals[last - 2] ?? 0),
      (this.#spineHorizontals[last] ?? 0) - (this.#spineHorizontals[last - 2] ?? 0),
    );

    const reach: number = (this.#lengths[koi] ?? 0) * 0.2;
    const rays = 9;
    const paint: number = isDeep ? AsciiKoi.#DEEP_PAINT : AsciiKoi.#FIN_PAINT;

    for (let ray = 0; ray < rays; ray += 1) {
      const angle: number = backward + (ray / (rays - 1) - 0.5) * 1.35;

      // The outer rays are longer than the middle ones, which gives the tail its fork.
      const rayReach: number = reach * (0.7 + 0.3 * Math.abs(ray / (rays - 1) - 0.5) * 2);

      this.#drawRay(tipHorizontal, tipVertical, angle, rayReach, paint, isDeep ? 0.3 : 0.75, depth);
    }
  }

  /** Two fins a quarter of the way down the body, sweeping back and paddling gently. */
  #drawSideFins(koi: number, depth: number): void {
    const first: number = koi * AsciiKoi.#SPINE_POINTS;
    const point: number = Math.round((AsciiKoi.#SPINE_POINTS - 1) * 0.26);
    const horizontal: number = this.#spineHorizontals[first + point] ?? 0;
    const vertical: number = this.#spineVerticals[first + point] ?? 0;
    const forward: number = Math.atan2(
      (this.#spineVerticals[first + point - 1] ?? 0) - vertical,
      (this.#spineHorizontals[first + point - 1] ?? 0) - horizontal,
    );

    const length: number = this.#lengths[koi] ?? 0;
    const halfWidth: number = length * AsciiKoi.#HALF_WIDTH_SHARE;
    const paddle: number = Math.sin(this.#sceneTime * 2.2 + (this.#rhythms[koi] ?? 0)) * 0.22;
    const rays = 6;

    for (let side = -1; side <= 1; side += 2) {
      // Each fin starts at the edge of the body, on its own side.
      const edgeAngle: number = forward + (side * Math.PI) / 2;
      const rootHorizontal: number = horizontal + Math.cos(edgeAngle) * halfWidth * 0.85;
      const rootVertical: number = vertical + Math.sin(edgeAngle) * halfWidth * 0.85;

      for (let ray = 0; ray < rays; ray += 1) {
        // Fanned from straight out to swept well back.
        const sweep: number = 0.25 + (ray / (rays - 1)) * 0.95 + paddle;
        const angle: number = forward + side * (Math.PI / 2 + sweep);

        this.#drawRay(rootHorizontal, rootVertical, angle, length * 0.13, AsciiKoi.#FIN_PAINT, 0.6, depth);
      }
    }
  }

  /** One straight stroke of a fin, drawn in the character that leans the way it runs. */
  #drawRay(fromHorizontal: number, fromVertical: number, angle: number, reach: number, paint: number, opacity: number, depth: number): void {
    const directionHorizontal: number = Math.cos(angle);
    const directionVertical: number = Math.sin(angle);
    const glyph: number = AsciiKoi.#strokeGlyph(directionHorizontal, directionVertical);
    const steps: number = Math.max(2, Math.ceil(reach / (this.#cellWidth * 0.7)));

    for (let step = 1; step <= steps; step += 1) {
      const distance: number = (step / steps) * reach;

      // Fins thin out towards their edge.
      const fade: number = opacity * (1 - (step / steps) * 0.55);

      this.#putAt(fromHorizontal + directionHorizontal * distance, fromVertical + directionVertical * distance, glyph, paint, fade, depth, false);
    }
  }

  #drawEyes(koi: number, depth: number): void {
    const first: number = koi * AsciiKoi.#SPINE_POINTS;
    const headHorizontal: number = this.#spineHorizontals[first + 1] ?? 0;
    const headVertical: number = this.#spineVerticals[first + 1] ?? 0;
    const forward: number = Math.atan2(
      (this.#spineVerticals[first] ?? 0) - headVertical,
      (this.#spineHorizontals[first] ?? 0) - headHorizontal,
    );
    const offset: number = (this.#lengths[koi] ?? 0) * AsciiKoi.#HALF_WIDTH_SHARE * 0.62;
    const glyph: number = "@".charCodeAt(0);

    for (let side = -1; side <= 1; side += 2) {
      const angle: number = forward + (side * Math.PI) / 2;

      this.#putAt(headHorizontal + Math.cos(angle) * offset, headVertical + Math.sin(angle) * offset, glyph, AsciiKoi.#EYE_PAINT, 1, depth, false);
    }
  }
}
