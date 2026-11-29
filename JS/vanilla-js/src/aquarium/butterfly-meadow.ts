import { Motion } from "../shared/motion";
import type { Scene } from "./scene";

/**
 * An ASCII-art night meadow: pollen drifting on the wind, a few dim butterflies far off, and
 * a swarm of blue butterflies that flock together, each one modelled in three dimensions.
 * Everything is drawn as monospace characters on a fixed character grid. Nothing is drawn as
 * a shape or a gradient.
 *
 * Each frame the layers write characters into typed-array buffers, one entry per grid cell,
 * and the buffers are then drawn to the canvas in a single pass.
 */
export class ButterflyMeadow implements Scene {
  // Palette -----------------------------------------------------------------------------------

  static readonly #BACKGROUND_COLOUR = "#05060d";

  /** Every colour the scene uses. Cells store an index into this list. */
  static readonly #PALETTE: readonly string[] = [
    "#3a4a6b", // 0: pollen, darkest slate blue
    "#556a94", // 1: pollen, middle slate blue
    "#6f86b8", // 2: pollen, lightest slate blue
    "#8a2f3c", // 3: distant butterflies, dark red
    "#75639a", // 4: distant butterflies, dusty purple
    "#2f8a90", // 5: distant butterflies, teal
    "#1f4fd8", // 6: cobalt wings in shade
    "#3d7bff", // 7: cobalt wings in light
    "#6f66b8", // 8: lavender wings in shade
    "#a9a1ee", // 9: lavender wings in light
    "#9fb6e6", // 10: pale wings in shade
    "#e6efff", // 11: pale wings in light
    "#eaf1ff", // 12: wing veins
    "#ffffff", // 13: wing edges and margins, and the specks of the intro
    "#8f86d9", // 14: bodies and antennae
  ];

  static readonly #POLLEN_PAINTS = 3;
  static readonly #FIRST_DISTANT_PAINT = 3;
  static readonly #DISTANT_PAINTS = 3;

  /** A wing colour family is two neighbouring paints, shade then light, starting here. */
  static readonly #FIRST_WING_PAINT = 6;
  static readonly #COBALT_FAMILY = 0;

  static readonly #VEIN_PAINT = 12;
  static readonly #WHITE_PAINT = 13;
  static readonly #BODY_PAINT = 14;

  /** The colour of the soft glow behind the brightest characters. */
  static readonly #GLOW_COLOUR = "#3d7bff";

  // Characters --------------------------------------------------------------------------------

  /** Characters from dark to bright. A surface is shaded by choosing one of these. */
  static readonly #GLYPH_RAMP = " .:;!il1[]{}<>+=tjrcvxzuneoa08&#%$BQ@";

  static readonly #POLLEN_GLYPHS = "+*·";

  /** A distant butterfly's three flap frames: open, half open, closed. Each is two rows. */
  static readonly #DISTANT_FRAMES: readonly (readonly string[])[] = [
    ["\\-|-/", "/-|-\\"],
    [" >|< ", " >|< "],
    ["  |  ", "  |  "],
  ];

  // Grid and timing ---------------------------------------------------------------------------

  /** The size of one character cell, in pixels, when the window is `#REFERENCE_WIDTH` wide. */
  static readonly #CELL_WIDTH = 7;
  static readonly #CELL_HEIGHT = 13;
  static readonly #REFERENCE_WIDTH = 1080;

  static readonly #FRAMES_PER_SECOND = 30;

  /** The longest step one frame may simulate, so nothing leaps after the tab was hidden. */
  static readonly #LONGEST_STEP_SECONDS = 0.1;

  // Counts ------------------------------------------------------------------------------------

  static readonly #SPECK_COUNT = 120;
  static readonly #DISTANT_COUNT = 14;
  static readonly #SWARM_SIZE = 72;

  /** The white specks that swirl together to form the first butterfly during the intro. */
  static readonly #CLOUD_COUNT = 240;

  // The butterflies ---------------------------------------------------------------------------

  /** Wingbeats per second, slowest and fastest. */
  static readonly #SLOWEST_FLAP = 6;
  static readonly #FASTEST_FLAP = 9;

  /** How far behind the forewings the hindwings beat, in radians of the beat. */
  static readonly #HINDWING_LAG = 0.5;

  /** The length of one wing in character cells, for the farthest and the nearest butterfly. */
  static readonly #SMALLEST_WING_CELLS = 3;
  static readonly #LARGEST_WING_CELLS = 8;

  /** One butterfly in this many wears lavender or pale wings instead of cobalt. */
  static readonly #ACCENT_EVERY = 8;

  /** How much a raised wing appears to move up the screen, as seen from slightly in front. */
  static readonly #LIFT_ON_SCREEN = 0.4;

  // Flocking ----------------------------------------------------------------------------------

  /** How strongly each rule steers a butterfly. */
  static readonly #SEPARATION_WEIGHT = 520;
  static readonly #ALIGNMENT_WEIGHT = 1.4;
  static readonly #COHESION_WEIGHT = 0.3;
  static readonly #TARGET_WEIGHT = 0.3;

  /** Random jitter added every frame, so paths are fluttery and not smooth like birds'. */
  static readonly #FLUTTER = 340;

  /** How near another butterfly must be to count as a neighbour, or as too close, in pixels. */
  static readonly #NEIGHBOUR_DISTANCE = 170;
  static readonly #SEPARATION_DISTANCE = 84;

  /** Speeds in pixels per second, for the farthest and the nearest butterfly. */
  static readonly #SLOWEST_TOP_SPEED = 95;
  static readonly #FASTEST_TOP_SPEED = 190;

  /** How far from the pointer butterflies scatter, in character cells, and how hard. */
  static readonly #SCATTER_CELLS = 10;
  static readonly #SCATTER_FORCE = 1500;

  /** How far the swarm's target leans towards the pointer, from 0 (not at all) to 1 (onto it). */
  static readonly #POINTER_PULL = 0.3;

  // Intro, in seconds since the scene started --------------------------------------------------

  static readonly #FORMING_STARTS_AT = 0.5;
  static readonly #FORMING_ENDS_AT = 2;
  static readonly #BURST_STARTS_AT = 3;

  /** How long the wings take to come apart, from the tips inward. */
  static readonly #BURST_SECONDS = 1.3;

  /** The moment shown as a single still frame to people who asked for less motion. */
  static readonly #FINISHED_AT = 9;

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
  #cellWidth: number = ButterflyMeadow.#CELL_WIDTH;
  #cellHeight: number = ButterflyMeadow.#CELL_HEIGHT;
  #columns = 1;
  #rows = 1;

  // One entry per grid cell: the character, its colour, how solid it is, how near it is to the
  // viewer (nearer characters replace farther ones), and whether it glows.
  #glyphs = new Uint16Array(1);
  #paints = new Uint8Array(1);
  #opacities = new Float32Array(1);
  #depths = new Float32Array(1);
  #glows = new Uint8Array(1);

  // Pollen. Positions are in cells.
  readonly #speckColumns = new Float32Array(ButterflyMeadow.#SPECK_COUNT);
  readonly #speckRows = new Float32Array(ButterflyMeadow.#SPECK_COUNT);
  readonly #speckRhythms = new Float32Array(ButterflyMeadow.#SPECK_COUNT);
  readonly #speckSpeeds = new Float32Array(ButterflyMeadow.#SPECK_COUNT);
  readonly #speckFlareStarts = new Float32Array(ButterflyMeadow.#SPECK_COUNT);

  // Distant butterflies. Each loops lazily around a home position, given in cells.
  readonly #distantColumns = new Float32Array(ButterflyMeadow.#DISTANT_COUNT);
  readonly #distantRows = new Float32Array(ButterflyMeadow.#DISTANT_COUNT);
  readonly #distantRhythms = new Float32Array(ButterflyMeadow.#DISTANT_COUNT);
  readonly #distantOpacities = new Float32Array(ButterflyMeadow.#DISTANT_COUNT);

  // The swarm. Positions are in pixels and velocities in pixels per second.
  readonly #horizontals = new Float32Array(ButterflyMeadow.#SWARM_SIZE);
  readonly #verticals = new Float32Array(ButterflyMeadow.#SWARM_SIZE);
  readonly #velocityHorizontals = new Float32Array(ButterflyMeadow.#SWARM_SIZE);
  readonly #velocityVerticals = new Float32Array(ButterflyMeadow.#SWARM_SIZE);
  readonly #headings = new Float32Array(ButterflyMeadow.#SWARM_SIZE);
  readonly #banks = new Float32Array(ButterflyMeadow.#SWARM_SIZE);

  /** How near the viewer each butterfly is, from 0 (far, small, dim) to 1 (near, large, bright). */
  readonly #nearnesses = new Float32Array(ButterflyMeadow.#SWARM_SIZE);
  readonly #flapRates = new Float32Array(ButterflyMeadow.#SWARM_SIZE);
  readonly #rhythms = new Float32Array(ButterflyMeadow.#SWARM_SIZE);
  readonly #families = new Uint8Array(ButterflyMeadow.#SWARM_SIZE);

  /** When each butterfly peels away from the large one of the intro. Before that it is not shown. */
  readonly #releaseTimes = new Float32Array(ButterflyMeadow.#SWARM_SIZE);

  // The intro's cloud of specks. Each has a place on the large butterfly's wings it will settle
  // into (which wing, how far along the body, how far out), and a starting distance and direction.
  readonly #cloudSides = new Int8Array(ButterflyMeadow.#CLOUD_COUNT);
  readonly #cloudAlongs = new Float32Array(ButterflyMeadow.#CLOUD_COUNT);
  readonly #cloudOutwards = new Float32Array(ButterflyMeadow.#CLOUD_COUNT);
  readonly #cloudDistances = new Float32Array(ButterflyMeadow.#CLOUD_COUNT);
  readonly #cloudDirections = new Float32Array(ButterflyMeadow.#CLOUD_COUNT);

  // The pointer, in pixels, if it is over the page.
  #pointerHorizontal = 0;
  #pointerVertical = 0;
  #hasPointer = false;

  constructor(canvas: HTMLCanvasElement) {
    const context: CanvasRenderingContext2D | null = canvas.getContext("2d");
    if (context === null) throw new Error("This browser cannot draw on a canvas");

    this.#canvas = canvas;
    this.#context = context;

    this.#fitToWindow();
    this.#scatterPollen();
    this.#scatterDistantButterflies();
    this.#scatterCloud();
    this.#createSwarm();

    window.addEventListener("resize", () => this.#handleResize(), { signal: this.#listeners.signal });
    window.addEventListener("pointermove", (event: PointerEvent) => this.#trackPointer(event), { signal: this.#listeners.signal });
    document.documentElement.addEventListener("pointerleave", () => this.#forgetPointer(), { signal: this.#listeners.signal });

    if (Motion.isReduced) {
      this.#sceneTime = ButterflyMeadow.#FINISHED_AT;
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

  static #clamp(value: number): number {
    if (value < 0) return 0;
    if (value > 1) return 1;
    return value;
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
    const scale: number = Math.min(1.7, Math.max(0.85, this.#width / ButterflyMeadow.#REFERENCE_WIDTH));

    this.#cellWidth = ButterflyMeadow.#CELL_WIDTH * scale;
    this.#cellHeight = ButterflyMeadow.#CELL_HEIGHT * scale;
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
    this.#scatterPollen();
    this.#scatterDistantButterflies();

    if (Motion.isReduced) this.#render(0);
  }

  #trackPointer(event: PointerEvent): void {
    this.#pointerHorizontal = event.clientX;
    this.#pointerVertical = event.clientY;
    this.#hasPointer = true;
  }

  #forgetPointer(): void {
    this.#hasPointer = false;
  }

  /** The middle of the scene: where the first butterfly forms, slightly above the centre of the window. */
  #centerHorizontal(): number {
    return this.#width / 2;
  }

  #centerVertical(): number {
    return this.#height * 0.44;
  }

  /** The wing length of the large butterfly of the intro, in pixels. */
  #introWingLength(): number {
    return Math.min(this.#width * 0.17, this.#height * 0.3);
  }

  #scatterPollen(): void {
    for (let index = 0; index < ButterflyMeadow.#SPECK_COUNT; index += 1) {
      this.#speckColumns[index] = ButterflyMeadow.#between(0, this.#columns);
      this.#speckRows[index] = ButterflyMeadow.#between(0, this.#rows);
      this.#speckRhythms[index] = ButterflyMeadow.#between(0, Math.PI * 2);
      this.#speckSpeeds[index] = ButterflyMeadow.#between(0.3, 1.1);
      this.#speckFlareStarts[index] = -10;
    }
  }

  #scatterDistantButterflies(): void {
    for (let index = 0; index < ButterflyMeadow.#DISTANT_COUNT; index += 1) {
      this.#distantColumns[index] = ButterflyMeadow.#between(4, this.#columns - 8);
      this.#distantRows[index] = ButterflyMeadow.#between(2, this.#rows - 4);
      this.#distantRhythms[index] = ButterflyMeadow.#between(0, Math.PI * 2);
      this.#distantOpacities[index] = ButterflyMeadow.#between(0.3, 0.45);
    }
  }

  #scatterCloud(): void {
    for (let index = 0; index < ButterflyMeadow.#CLOUD_COUNT; index += 1) {
      this.#cloudSides[index] = Math.random() < 0.5 ? -1 : 1;
      this.#cloudAlongs[index] = ButterflyMeadow.#between(-0.55, 0.6);
      this.#cloudOutwards[index] = Math.sqrt(Math.random());
      this.#cloudDistances[index] = ButterflyMeadow.#between(0.5, 1.6);
      this.#cloudDirections[index] = ButterflyMeadow.#between(0, Math.PI * 2);
    }
  }

  /**
   * Gives every butterfly its size, colour and wingbeat, and a starting place on the wings of
   * the large butterfly of the intro. The ones nearest a wingtip are released first.
   */
  #createSwarm(): void {
    const wingLength: number = this.#introWingLength();

    for (let butterfly = 0; butterfly < ButterflyMeadow.#SWARM_SIZE; butterfly += 1) {
      const side: number = butterfly % 2 === 0 ? -1 : 1;
      const outward: number = Math.sqrt(Math.random());
      const along: number = ButterflyMeadow.#between(-0.5, 0.55);

      this.#horizontals[butterfly] = this.#centerHorizontal() + side * outward * wingLength;
      this.#verticals[butterfly] = this.#centerVertical() - along * wingLength;

      // It leaves heading away from the body, with some scatter.
      const direction: number = Math.atan2(-along, side * (0.3 + outward)) + ButterflyMeadow.#between(-0.5, 0.5);
      const speed: number = ButterflyMeadow.#between(120, 210);

      this.#velocityHorizontals[butterfly] = Math.cos(direction) * speed;
      this.#velocityVerticals[butterfly] = Math.sin(direction) * speed;
      this.#headings[butterfly] = direction;
      this.#banks[butterfly] = 0;

      // Squaring the random number makes small, distant butterflies more common than large, near ones.
      this.#nearnesses[butterfly] = Math.random() * Math.random();
      this.#flapRates[butterfly] = ButterflyMeadow.#between(ButterflyMeadow.#SLOWEST_FLAP, ButterflyMeadow.#FASTEST_FLAP);
      this.#rhythms[butterfly] = ButterflyMeadow.#between(0, Math.PI * 2);
      this.#families[butterfly] =
        butterfly % ButterflyMeadow.#ACCENT_EVERY === 0 ? 1 + ((butterfly / ButterflyMeadow.#ACCENT_EVERY) % 2) : ButterflyMeadow.#COBALT_FAMILY;
      this.#releaseTimes[butterfly] = ButterflyMeadow.#BURST_STARTS_AT + (1 - outward) * ButterflyMeadow.#BURST_SECONDS;

      if (Motion.isReduced) {
        // No intro: they are already out, in a loose group, for the one frame that is drawn.
        this.#releaseTimes[butterfly] = 0;
        this.#horizontals[butterfly] = this.#centerHorizontal() + ButterflyMeadow.#between(-0.32, 0.32) * this.#width;
        this.#verticals[butterfly] = this.#centerVertical() + ButterflyMeadow.#between(-0.3, 0.3) * this.#height;
      }
    }
  }

  // The frame loop ----------------------------------------------------------------------------

  /** Runs on every animation frame, but only draws thirty times a second. */
  #tick(timestamp: number): void {
    const elapsedSeconds: number = this.#lastTimestamp === null ? 0 : (timestamp - this.#lastTimestamp) / 1000;

    this.#lastTimestamp = timestamp;

    // Browsers stop animation frames in a hidden tab, so the scene pauses by itself. Capping
    // the step means it carries on from where it was, instead of jumping ahead.
    this.#pendingSeconds += Math.min(ButterflyMeadow.#LONGEST_STEP_SECONDS, elapsedSeconds);

    const frameSeconds: number = 1 / ButterflyMeadow.#FRAMES_PER_SECOND;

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
    this.#drawPollen(seconds);
    this.#drawDistantButterflies();
    this.#drawIntro();
    this.#flock(seconds);
    this.#drawSwarm();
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
    this.#put(Math.floor(horizontal / this.#cellWidth), Math.floor(vertical / this.#cellHeight), glyph, paint, opacity, depth, glows);
  }

  /** Draws the buffers to the canvas: every character once, then the glowing ones again, blurred. */
  #flush(): void {
    const context: CanvasRenderingContext2D = this.#context;
    const cellCount: number = this.#columns * this.#rows;

    context.globalAlpha = 1;
    context.fillStyle = ButterflyMeadow.#BACKGROUND_COLOUR;
    context.fillRect(0, 0, this.#width, this.#height);

    context.font = `${Math.round(this.#cellHeight * 0.95)}px ui-monospace, "SF Mono", Menlo, Consolas, monospace`;
    context.textBaseline = "top";

    for (let index = 0; index < cellCount; index += 1) {
      const glyph: number = this.#glyphs[index] ?? 0;
      if (glyph === 0) continue;

      const column: number = index % this.#columns;
      const row: number = (index - column) / this.#columns;

      context.globalAlpha = this.#opacities[index] ?? 1;
      context.fillStyle = ButterflyMeadow.#PALETTE[this.#paints[index] ?? 0] ?? "#ffffff";
      context.fillText(String.fromCharCode(glyph), column * this.#cellWidth, row * this.#cellHeight);
    }

    // The soft glow: the brightest characters once more, with a blurred shadow in the wings' blue.
    context.shadowColor = ButterflyMeadow.#GLOW_COLOUR;
    context.shadowBlur = this.#cellHeight * 0.7;

    for (let index = 0; index < cellCount; index += 1) {
      if ((this.#glows[index] ?? 0) === 0) continue;

      const column: number = index % this.#columns;
      const row: number = (index - column) / this.#columns;

      context.globalAlpha = (this.#opacities[index] ?? 1) * 0.5;
      context.fillStyle = ButterflyMeadow.#PALETTE[this.#paints[index] ?? 0] ?? "#ffffff";
      context.fillText(String.fromCharCode(this.#glyphs[index] ?? 0), column * this.#cellWidth, row * this.#cellHeight);
    }

    context.shadowBlur = 0;
    context.globalAlpha = 1;
  }

  // Layer 1: pollen ---------------------------------------------------------------------------

  /** Specks carried on one shared wind, whose direction changes gently over time. */
  #drawPollen(seconds: number): void {
    const time: number = this.#sceneTime;
    const wind: number = 0.4 + Math.sin(time * 0.07) * 1.2 + Math.sin(time * 0.023) * 0.6;
    const windRight: number = Math.cos(wind);
    const windDown: number = Math.sin(wind) * (this.#cellWidth / this.#cellHeight);
    const depth = -5000;

    for (let index = 0; index < ButterflyMeadow.#SPECK_COUNT; index += 1) {
      const rhythm: number = this.#speckRhythms[index] ?? 0;
      const speed: number = this.#speckSpeeds[index] ?? 0;
      let column: number = (this.#speckColumns[index] ?? 0) + windRight * speed * seconds;
      let row: number = (this.#speckRows[index] ?? 0) + windDown * speed * seconds;

      // A speck blown off one edge comes back in at the opposite one.
      if (column > this.#columns + 1) column = -1;
      if (column < -1) column = this.#columns + 1;
      if (row > this.#rows + 1) row = -1;
      if (row < -1) row = this.#rows + 1;

      this.#speckColumns[index] = column;
      this.#speckRows[index] = row;

      // About once every two minutes, per speck, it flares into a starburst.
      if (Math.random() < seconds / 120) this.#speckFlareStarts[index] = time;

      const twinkle: number = 0.2 + 0.35 * (0.5 + 0.5 * Math.sin(time * 1.3 + rhythm * 3));
      const glyph: number = ButterflyMeadow.#POLLEN_GLYPHS.charCodeAt(index % ButterflyMeadow.#POLLEN_GLYPHS.length);

      this.#put(Math.round(column), Math.round(row), glyph, index % ButterflyMeadow.#POLLEN_PAINTS, twinkle, depth, false);

      const flareAge: number = time - (this.#speckFlareStarts[index] ?? -10);
      if (flareAge >= 0 && flareAge < 0.5) this.#drawStarburst(Math.round(column), Math.round(row), 1 - flareAge / 0.5, depth + 1);
    }
  }

  /** Eight rays around a speck: up, down, left, right and the four diagonals. */
  #drawStarburst(column: number, row: number, strength: number, depth: number): void {
    const paint: number = ButterflyMeadow.#POLLEN_PAINTS - 1;
    const vertical: number = "|".charCodeAt(0);
    const level: number = "-".charCodeAt(0);
    const rising: number = "/".charCodeAt(0);
    const falling: number = "\\".charCodeAt(0);

    this.#put(column, row - 1, vertical, paint, strength, depth, false);
    this.#put(column, row + 1, vertical, paint, strength, depth, false);
    this.#put(column - 2, row, level, paint, strength, depth, false);
    this.#put(column - 1, row, level, paint, strength, depth, false);
    this.#put(column + 1, row, level, paint, strength, depth, false);
    this.#put(column + 2, row, level, paint, strength, depth, false);
    this.#put(column + 1, row - 1, rising, paint, strength * 0.8, depth, false);
    this.#put(column - 1, row + 1, rising, paint, strength * 0.8, depth, false);
    this.#put(column - 1, row - 1, falling, paint, strength * 0.8, depth, false);
    this.#put(column + 1, row + 1, falling, paint, strength * 0.8, depth, false);
  }

  // Layer 2: distant butterflies --------------------------------------------------------------

  /** Tiny outlines, each on its own lazy looping path, flapping through three frames. */
  #drawDistantButterflies(): void {
    const time: number = this.#sceneTime;
    const space: number = " ".charCodeAt(0);

    for (let index = 0; index < ButterflyMeadow.#DISTANT_COUNT; index += 1) {
      const rhythm: number = this.#distantRhythms[index] ?? 0;
      const pace: number = 0.12 + (index % 5) * 0.02;
      const left: number = Math.round((this.#distantColumns[index] ?? 0) + Math.cos(time * pace + rhythm) * 9);
      const top: number = Math.round(
        (this.#distantRows[index] ?? 0) + Math.sin(time * pace * 1.6 + rhythm) * 3 + Math.sin(time * 2.2 + rhythm) * 0.6,
      );

      // Each flaps at a slightly different rate.
      const frameIndex: number = Math.floor(time * (5 + (index % 4)) + rhythm) % ButterflyMeadow.#DISTANT_FRAMES.length;
      const frame: readonly string[] = ButterflyMeadow.#DISTANT_FRAMES[frameIndex] ?? [];
      const paint: number = ButterflyMeadow.#FIRST_DISTANT_PAINT + (index % ButterflyMeadow.#DISTANT_PAINTS);

      for (let row = 0; row < frame.length; row += 1) {
        const line: string = frame[row] ?? "";

        for (let column = 0; column < line.length; column += 1) {
          const glyph: number = line.charCodeAt(column);

          if (glyph !== space) this.#put(left + column, top + row, glyph, paint, this.#distantOpacities[index] ?? 0.35, -4000, false);
        }
      }
    }
  }

  // Layer 3: the butterflies ------------------------------------------------------------------

  /**
   * Draws one butterfly: a body, two antennae, and four wings hinged on the body.
   *
   * `flap` and `hindFlap` are how far the fore and hind wings are raised, in radians: zero is
   * flat, and a quarter turn is folded straight up. A raised wing looks shorter from above,
   * which is what makes the flapping visible. `bank` raises one side and lowers the other.
   * Only the part of each wing within `reach` of the body is drawn, from 0 (none) to 1 (all).
   */
  #drawButterfly(
    centerHorizontal: number,
    centerVertical: number,
    heading: number,
    wingLength: number,
    flap: number,
    hindFlap: number,
    bank: number,
    reach: number,
    family: number,
    opacity: number,
    depth: number,
    glows: boolean,
  ): void {
    const forwardHorizontal: number = Math.cos(heading);
    const forwardVertical: number = Math.sin(heading);

    this.#drawBody(centerHorizontal, centerVertical, forwardHorizontal, forwardVertical, wingLength, opacity, depth + 0.5);

    if (reach <= 0) return;

    for (let side = -1; side <= 1; side += 2) {
      // Forewing: a rounded lobe ahead of the middle of the body.
      this.#drawWing(centerHorizontal, centerVertical, forwardHorizontal, forwardVertical, wingLength, side, flap + side * bank, 0.26, 0.5, 0.36, 0.5, reach, family, opacity, depth, glows);

      // Hindwing: a smaller lobe behind it, drawn just beneath.
      this.#drawWing(centerHorizontal, centerVertical, forwardHorizontal, forwardVertical, wingLength, side, hindFlap + side * bank, -0.3, 0.42, 0.3, 0.42, reach, family, opacity, depth - 0.2, glows);
    }
  }

  /** A thin body along the direction of flight, with two short antennae at the head. */
  #drawBody(centerHorizontal: number, centerVertical: number, forwardHorizontal: number, forwardVertical: number, wingLength: number, opacity: number, depth: number): void {
    const glyph: number = ButterflyMeadow.#strokeGlyph(forwardHorizontal, forwardVertical);
    const steps: number = Math.max(2, Math.ceil((wingLength * 0.95) / (this.#cellWidth * 0.6)));

    for (let step = 0; step <= steps; step += 1) {
      const along: number = (-0.5 + (step / steps) * 0.95) * wingLength;

      this.#putAt(centerHorizontal + forwardHorizontal * along, centerVertical + forwardVertical * along, glyph, ButterflyMeadow.#BODY_PAINT, opacity, depth, false);
    }

    const headHorizontal: number = centerHorizontal + forwardHorizontal * wingLength * 0.45;
    const headVertical: number = centerVertical + forwardVertical * wingLength * 0.45;
    const heading: number = Math.atan2(forwardVertical, forwardHorizontal);
    const antennaLength: number = wingLength * 0.32;

    for (let side = -1; side <= 1; side += 2) {
      const angle: number = heading + side * 0.5;
      const glyph: number = side < 0 ? "'".charCodeAt(0) : "`".charCodeAt(0);

      for (let step = 1; step <= 2; step += 1) {
        const distance: number = (step / 2) * antennaLength;

        this.#putAt(headHorizontal + Math.cos(angle) * distance, headVertical + Math.sin(angle) * distance, glyph, ButterflyMeadow.#BODY_PAINT, opacity, depth, false);
      }
    }
  }

  /**
   * One wing, as a rounded lobe. It is sampled along the body and outward from it; each sample
   * becomes an edge stroke, a dot of the white margin, a pale vein, or a shaded scale.
   *
   * The lobe is an ellipse given by its centre (`lobeAlong`, `lobeOutward`) and its two radii,
   * all as shares of the wing length.
   */
  #drawWing(
    centerHorizontal: number,
    centerVertical: number,
    forwardHorizontal: number,
    forwardVertical: number,
    wingLength: number,
    side: number,
    raised: number,
    lobeAlong: number,
    lobeOutward: number,
    radiusAlong: number,
    radiusOutward: number,
    reach: number,
    family: number,
    opacity: number,
    depth: number,
    glows: boolean,
  ): void {
    // "Right" is across the body. A raised wing reaches less far across, and lifts up the screen.
    const rightHorizontal: number = -forwardVertical;
    const rightVertical: number = forwardHorizontal;
    const flatness: number = Math.cos(raised);
    const lift: number = Math.sin(raised) * ButterflyMeadow.#LIFT_ON_SCREEN;

    // A wing facing the viewer is bright; one turned edge-on is dark. The side nearer the
    // light, which comes from the upper left, is a little brighter still.
    const towardLight: number = -(rightHorizontal * -0.5 + rightVertical * -0.6) * side;
    const brightness: number = ButterflyMeadow.#clamp(0.3 + 0.62 * Math.abs(flatness) + 0.16 * Math.sin(raised) * towardLight);
    const brightestGlyph: number = ButterflyMeadow.#GLYPH_RAMP.length - 1;
    const rampGlyph: number = ButterflyMeadow.#GLYPH_RAMP.charCodeAt(Math.max(1, Math.round(brightness * brightestGlyph)));
    const scalePaint: number = ButterflyMeadow.#FIRST_WING_PAINT + family * 2 + (brightness > 0.6 ? 1 : 0);

    // Enough samples that no cell between them is missed.
    const stepsOutward: number = Math.max(3, Math.ceil(wingLength / (this.#cellWidth * 0.5)));
    const stepsAlong: number = Math.max(3, Math.ceil((wingLength * radiusAlong * 2) / (this.#cellWidth * 0.5)));

    for (let outwardStep = 1; outwardStep <= stepsOutward; outwardStep += 1) {
      const outward: number = outwardStep / stepsOutward;
      if (outward > reach) break;

      for (let alongStep = 0; alongStep <= stepsAlong; alongStep += 1) {
        const along: number = lobeAlong - radiusAlong + (alongStep / stepsAlong) * radiusAlong * 2;

        // How far this sample is from the lobe's centre: 0 in the middle, 1 on the edge.
        const offsetAlong: number = (along - lobeAlong) / radiusAlong;
        const offsetOutward: number = (outward - lobeOutward) / radiusOutward;
        const distance: number = offsetAlong * offsetAlong + offsetOutward * offsetOutward;

        if (distance > 1) continue;

        const across: number = outward * wingLength * flatness * side;
        const horizontal: number = centerHorizontal + forwardHorizontal * along * wingLength + rightHorizontal * across;
        const vertical: number = centerVertical + forwardVertical * along * wingLength + rightVertical * across - outward * wingLength * lift;
        const sampleDepth: number = depth + outward * Math.sin(raised) * 0.1;

        if (distance > 0.8) {
          // The edge: a stroke running the way the outline runs here.
          const edgeAlong: number = -offsetOutward / radiusOutward;
          const edgeOutward: number = offsetAlong / radiusAlong;
          const glyph: number = ButterflyMeadow.#strokeGlyph(
            forwardHorizontal * edgeAlong + rightHorizontal * edgeOutward * flatness * side,
            forwardVertical * edgeAlong + rightVertical * edgeOutward * flatness * side,
          );

          this.#putAt(horizontal, vertical, glyph, ButterflyMeadow.#WHITE_PAINT, opacity, sampleDepth, glows);
          continue;
        }

        if (distance > 0.56 && (alongStep + outwardStep) % 2 === 0) {
          // The white dotted margin, just inside the edge.
          this.#putAt(horizontal, vertical, ".".charCodeAt(0), ButterflyMeadow.#WHITE_PAINT, opacity, sampleDepth, false);
          continue;
        }

        // Veins fan out from where the wing joins the body.
        const fan: number = Math.atan2(outward, along - lobeAlong * 0.2);
        const isVein: boolean = Math.abs(Math.sin(fan * 6)) < 0.16;

        this.#putAt(horizontal, vertical, rampGlyph, isVein ? ButterflyMeadow.#VEIN_PAINT : scalePaint, opacity, sampleDepth, glows && brightness > 0.6);
      }
    }
  }

  // The intro ---------------------------------------------------------------------------------

  /** How far the large butterfly's wings are raised at a given moment of the intro. */
  #introFlap(time: number): number {
    const closed = 1.38;

    // Closed while it forms, then two slow beats, then a third as it comes apart.
    if (time < ButterflyMeadow.#FORMING_ENDS_AT) return closed;

    return closed * (0.5 + 0.5 * Math.cos((time - ButterflyMeadow.#FORMING_ENDS_AT) * Math.PI * 4));
  }

  /** The first five seconds: specks gather into one large butterfly, which opens and then comes apart. */
  #drawIntro(): void {
    const time: number = this.#sceneTime;
    const burstEndsAt: number = ButterflyMeadow.#BURST_STARTS_AT + ButterflyMeadow.#BURST_SECONDS;

    if (time >= burstEndsAt) return;

    const formingSpan: number = ButterflyMeadow.#FORMING_ENDS_AT - ButterflyMeadow.#FORMING_STARTS_AT;
    const formation: number = ButterflyMeadow.#clamp((time - ButterflyMeadow.#FORMING_STARTS_AT) / formingSpan);

    // While it forms, the blue fills in from the body outward. When it bursts, the wings come
    // apart from the tips inward, as the butterflies that were standing there fly off.
    const filled: number = ButterflyMeadow.#clamp((formation - 0.2) / 0.8);
    const remaining: number = 1 - ButterflyMeadow.#clamp((time - ButterflyMeadow.#BURST_STARTS_AT) / ButterflyMeadow.#BURST_SECONDS);
    const flap: number = this.#introFlap(time);

    // Heading straight up the screen.
    this.#drawButterfly(this.#centerHorizontal(), this.#centerVertical(), -Math.PI / 2, this.#introWingLength(), flap, flap, 0, Math.min(filled, remaining), ButterflyMeadow.#COBALT_FAMILY, 1, 2000, true);

    this.#drawCloud(formation, flap);
  }

  /** Loose white specks that spiral in and settle where the large butterfly's wings will be. */
  #drawCloud(formation: number, flap: number): void {
    if (formation >= 1) return;

    const time: number = this.#sceneTime;
    const wingLength: number = this.#introWingLength();
    const flatness: number = Math.cos(flap);
    const lift: number = Math.sin(flap) * ButterflyMeadow.#LIFT_ON_SCREEN;

    for (let index = 0; index < ButterflyMeadow.#CLOUD_COUNT; index += 1) {
      const outward: number = this.#cloudOutwards[index] ?? 0;

      // A speck near the body settles first, just as the blue reaches it.
      const settlesAt: number = 0.2 + 0.8 * outward;
      if (formation >= settlesAt) continue;

      // Where on the closed wings it is heading. The butterfly points up, so "along" is up the screen.
      const targetHorizontal: number = this.#centerHorizontal() + (this.#cloudSides[index] ?? 1) * outward * wingLength * flatness;
      const targetVertical: number = this.#centerVertical() - (this.#cloudAlongs[index] ?? 0) * wingLength - outward * wingLength * lift;

      const progress: number = formation / settlesAt;
      const eased: number = progress * progress * (3 - 2 * progress);
      const distance: number = (this.#cloudDistances[index] ?? 0) * wingLength * (1 - eased);
      const direction: number = (this.#cloudDirections[index] ?? 0) + eased * 5 + time * 0.3;
      const glyph: number = ButterflyMeadow.#POLLEN_GLYPHS.charCodeAt(index % ButterflyMeadow.#POLLEN_GLYPHS.length);

      this.#putAt(targetHorizontal + Math.cos(direction) * distance, targetVertical + Math.sin(direction) * distance * 0.7, glyph, ButterflyMeadow.#WHITE_PAINT, 0.45 + 0.45 * eased, 9000, false);
    }
  }

  // The swarm ---------------------------------------------------------------------------------

  /**
   * Moves every released butterfly by the rules of flocking: keep clear of close neighbours,
   * match their heading, stay with the group. On top of that comes a weak pull towards a point
   * that wanders in a figure of eight, a push away from the pointer, and random flutter.
   */
  #flock(seconds: number): void {
    if (seconds === 0) return;

    const time: number = this.#sceneTime;
    const neighbourDistanceSquared: number = ButterflyMeadow.#NEIGHBOUR_DISTANCE * ButterflyMeadow.#NEIGHBOUR_DISTANCE;
    const separationDistanceSquared: number = ButterflyMeadow.#SEPARATION_DISTANCE * ButterflyMeadow.#SEPARATION_DISTANCE;
    const scatterDistance: number = ButterflyMeadow.#SCATTER_CELLS * this.#cellWidth;

    // The point the swarm is drawn towards. It leans towards the pointer when there is one.
    let targetHorizontal: number = this.#centerHorizontal() + Math.sin(time * 0.23) * this.#width * 0.3;
    let targetVertical: number = this.#centerVertical() + Math.sin(time * 0.46) * this.#height * 0.22;

    if (this.#hasPointer) {
      targetHorizontal += (this.#pointerHorizontal - targetHorizontal) * ButterflyMeadow.#POINTER_PULL;
      targetVertical += (this.#pointerVertical - targetVertical) * ButterflyMeadow.#POINTER_PULL;
    }

    for (let butterfly = 0; butterfly < ButterflyMeadow.#SWARM_SIZE; butterfly += 1) {
      if (time < (this.#releaseTimes[butterfly] ?? 0)) continue;

      const horizontal: number = this.#horizontals[butterfly] ?? 0;
      const vertical: number = this.#verticals[butterfly] ?? 0;
      let velocityHorizontal: number = this.#velocityHorizontals[butterfly] ?? 0;
      let velocityVertical: number = this.#velocityVerticals[butterfly] ?? 0;

      let neighbours = 0;
      let sumHorizontal = 0;
      let sumVertical = 0;
      let sumVelocityHorizontal = 0;
      let sumVelocityVertical = 0;
      let awayHorizontal = 0;
      let awayVertical = 0;

      for (let other = 0; other < ButterflyMeadow.#SWARM_SIZE; other += 1) {
        if (other === butterfly || time < (this.#releaseTimes[other] ?? 0)) continue;

        const gapHorizontal: number = (this.#horizontals[other] ?? 0) - horizontal;
        const gapVertical: number = (this.#verticals[other] ?? 0) - vertical;
        const gapSquared: number = gapHorizontal * gapHorizontal + gapVertical * gapVertical;

        if (gapSquared > neighbourDistanceSquared) continue;

        neighbours += 1;
        sumHorizontal += this.#horizontals[other] ?? 0;
        sumVertical += this.#verticals[other] ?? 0;
        sumVelocityHorizontal += this.#velocityHorizontals[other] ?? 0;
        sumVelocityVertical += this.#velocityVerticals[other] ?? 0;

        if (gapSquared < separationDistanceSquared && gapSquared > 0) {
          const gap: number = Math.sqrt(gapSquared);

          awayHorizontal -= gapHorizontal / gap;
          awayVertical -= gapVertical / gap;
        }
      }

      let pushHorizontal: number = awayHorizontal * ButterflyMeadow.#SEPARATION_WEIGHT;
      let pushVertical: number = awayVertical * ButterflyMeadow.#SEPARATION_WEIGHT;

      if (neighbours > 0) {
        pushHorizontal += (sumVelocityHorizontal / neighbours - velocityHorizontal) * ButterflyMeadow.#ALIGNMENT_WEIGHT;
        pushVertical += (sumVelocityVertical / neighbours - velocityVertical) * ButterflyMeadow.#ALIGNMENT_WEIGHT;
        pushHorizontal += (sumHorizontal / neighbours - horizontal) * ButterflyMeadow.#COHESION_WEIGHT;
        pushVertical += (sumVertical / neighbours - vertical) * ButterflyMeadow.#COHESION_WEIGHT;
      }

      pushHorizontal += (targetHorizontal - horizontal) * ButterflyMeadow.#TARGET_WEIGHT;
      pushVertical += (targetVertical - vertical) * ButterflyMeadow.#TARGET_WEIGHT;

      pushHorizontal += ButterflyMeadow.#between(-1, 1) * ButterflyMeadow.#FLUTTER;
      pushVertical += ButterflyMeadow.#between(-1, 1) * ButterflyMeadow.#FLUTTER;

      if (this.#hasPointer) {
        const fromPointerHorizontal: number = horizontal - this.#pointerHorizontal;
        const fromPointerVertical: number = vertical - this.#pointerVertical;
        const fromPointer: number = Math.hypot(fromPointerHorizontal, fromPointerVertical) || 1;

        if (fromPointer < scatterDistance) {
          // The nearer the pointer, the harder the push away from it.
          const fright: number = (1 - fromPointer / scatterDistance) * ButterflyMeadow.#SCATTER_FORCE;

          pushHorizontal += (fromPointerHorizontal / fromPointer) * fright;
          pushVertical += (fromPointerVertical / fromPointer) * fright;
        }
      }

      velocityHorizontal += pushHorizontal * seconds;
      velocityVertical += pushVertical * seconds;

      // Nearer butterflies look faster. None may stall, and none may bolt.
      const nearness: number = this.#nearnesses[butterfly] ?? 0;
      const topSpeed: number =
        ButterflyMeadow.#SLOWEST_TOP_SPEED + nearness * (ButterflyMeadow.#FASTEST_TOP_SPEED - ButterflyMeadow.#SLOWEST_TOP_SPEED);
      const speed: number = Math.hypot(velocityHorizontal, velocityVertical) || 1;
      const limited: number = Math.min(topSpeed, Math.max(topSpeed * 0.45, speed));

      velocityHorizontal = (velocityHorizontal / speed) * limited;
      velocityVertical = (velocityVertical / speed) * limited;

      // It leans into its turns: the faster the heading changes, the steeper the bank.
      const heading: number = Math.atan2(velocityVertical, velocityHorizontal);
      let turned: number = heading - (this.#headings[butterfly] ?? heading);
      if (turned > Math.PI) turned -= Math.PI * 2;
      if (turned < -Math.PI) turned += Math.PI * 2;

      const bank: number = Math.max(-0.6, Math.min(0.6, (turned / seconds) * 0.12));

      this.#banks[butterfly] = (this.#banks[butterfly] ?? 0) * 0.8 + bank * 0.2;
      this.#headings[butterfly] = heading;
      this.#velocityHorizontals[butterfly] = velocityHorizontal;
      this.#velocityVerticals[butterfly] = velocityVertical;
      this.#horizontals[butterfly] = horizontal + velocityHorizontal * seconds;
      this.#verticals[butterfly] = vertical + velocityVertical * seconds;
    }
  }

  #drawSwarm(): void {
    const time: number = this.#sceneTime;
    const smallest: number = ButterflyMeadow.#SMALLEST_WING_CELLS * this.#cellWidth;
    const largest: number = ButterflyMeadow.#LARGEST_WING_CELLS * this.#cellWidth;

    for (let butterfly = 0; butterfly < ButterflyMeadow.#SWARM_SIZE; butterfly += 1) {
      if (time < (this.#releaseTimes[butterfly] ?? 0)) continue;

      const nearness: number = this.#nearnesses[butterfly] ?? 0;
      const beat: number = time * (this.#flapRates[butterfly] ?? 7) * Math.PI * 2 + (this.#rhythms[butterfly] ?? 0);

      // Wings swing from just below flat to nearly closed above the back.
      const flap: number = 0.55 + 0.75 * Math.sin(beat);
      const hindFlap: number = 0.55 + 0.75 * Math.sin(beat - ButterflyMeadow.#HINDWING_LAG);

      this.#drawButterfly(
        this.#horizontals[butterfly] ?? 0,
        this.#verticals[butterfly] ?? 0,
        this.#headings[butterfly] ?? 0,
        smallest + nearness * (largest - smallest),
        flap,
        hindFlap,
        this.#banks[butterfly] ?? 0,
        1,
        this.#families[butterfly] ?? 0,
        0.5 + 0.5 * nearness,
        nearness * 1000 + butterfly * 0.001,
        nearness > 0.5,
      );
    }
  }
}
