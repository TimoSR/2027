import { Motion } from "../shared/motion";
import type { Scene } from "./scene";

/**
 * An ASCII-art deep-sea scene: drifting plankton, a few dim jellyfish far away, and one large
 * jellyfish modelled in three dimensions. Everything is drawn as monospace characters on a
 * fixed character grid. Nothing is drawn as a shape or a gradient.
 *
 * Each frame the layers write characters into typed-array buffers, one entry per grid cell,
 * and the buffers are then drawn to the canvas in a single pass.
 */
export class DeepSea implements Scene {
  // Palette -----------------------------------------------------------------------------------

  static readonly #BACKGROUND_COLOUR = "#05060d";

  /** Every colour the scene uses. Cells store an index into this list. */
  static readonly #PALETTE: readonly string[] = [
    "#3a4a6b", // 0: plankton, darkest slate blue
    "#556a94", // 1: plankton, middle slate blue
    "#6f86b8", // 2: plankton, lightest slate blue
    "#8a2f3c", // 3: distant jellyfish, dark red
    "#75639a", // 4: distant jellyfish, dusty purple
    "#2f8a90", // 5: distant jellyfish, teal
    "#1f4fd8", // 6: bell, shaded cobalt
    "#3d7bff", // 7: bell, lit cobalt
    "#eaf1ff", // 8: bell, pale petal stripes
    "#ffffff", // 9: bell rim, and the specks of the intro
    "#8f86d9", // 10: oral arms, lavender
    "#cfe0ff", // 11: trailing tentacles, pale blue-white
  ];

  static readonly #PLANKTON_PAINTS = 3;
  static readonly #FIRST_DISTANT_PAINT = 3;
  static readonly #DISTANT_PAINTS = 3;
  static readonly #BELL_SHADED_PAINT = 6;
  static readonly #BELL_LIT_PAINT = 7;
  static readonly #STRIPE_PAINT = 8;
  static readonly #WHITE_PAINT = 9;
  static readonly #ARM_PAINT = 10;
  static readonly #TENTACLE_PAINT = 11;

  /** The colour of the soft glow behind the brightest characters. */
  static readonly #GLOW_COLOUR = "#3d7bff";

  // Characters --------------------------------------------------------------------------------

  /** Characters from dark to bright. A surface is shaded by choosing one of these. */
  static readonly #GLYPH_RAMP = " .:;!il1[]{}<>+=tjrcvxzuneoa08&#%$BQ@";

  static readonly #PLANKTON_GLYPHS = "+*·";

  /** A distant jellyfish: three rows of dome, then four rows of tentacles drawn by code. */
  static readonly #DISTANT_DOME: readonly string[] = [" .-~~-. ", "/      \\", "'~-..-~'"];
  static readonly #DISTANT_TENTACLE_ROWS = 4;
  static readonly #DISTANT_STRAND_COLUMNS: readonly number[] = [1, 3, 4, 6];

  // Grid and timing ---------------------------------------------------------------------------

  /** The size of one character cell, in pixels, when the window is `#REFERENCE_WIDTH` wide. */
  static readonly #CELL_WIDTH = 7;
  static readonly #CELL_HEIGHT = 13;
  static readonly #REFERENCE_WIDTH = 1080;

  static readonly #FRAMES_PER_SECOND = 30;

  /** The longest step one frame may simulate, so nothing leaps after the tab was hidden. */
  static readonly #LONGEST_STEP_SECONDS = 0.1;

  // The large jellyfish -----------------------------------------------------------------------

  static readonly #PULSE_PERIOD_SECONDS = 2;
  static readonly #SPIN_RADIANS_PER_SECOND = 0.3;

  /** How much of the window's width the bell spans. */
  static readonly #BELL_WIDTH_SHARE = 0.45;

  /** How far the rim squeezes in, and how much taller the dome stretches, at the peak of a pulse. */
  static readonly #SQUEEZE = 0.24;
  static readonly #STRETCH = 0.14;

  /** How far the camera looks down on the bell, in radians. */
  static readonly #TILT = 0.3;

  static readonly #STRIPE_COUNT = 8;
  static readonly #STRIPE_WIDTH = 0.32;
  static readonly #SCALLOP_COUNT = 16;
  static readonly #SCALLOP_DEPTH = 0.05;

  /** How finely the bell's surface is sampled, from crown to rim and around its axis. */
  static readonly #POSITION_STEPS = 56;
  static readonly #ANGLE_STEPS = 220;

  /** The part of the bell, from this position to the rim, that is drawn as a white outline. */
  static readonly #RIM_STARTS_AT = 0.98;

  // Counts ------------------------------------------------------------------------------------

  static readonly #SPECK_COUNT = 120;
  static readonly #DISTANT_COUNT = 6;
  static readonly #ARM_COUNT = 4;
  static readonly #TENTACLE_COUNT = 12;

  /** The white specks that swirl together to form the bell during the intro. */
  static readonly #CLOUD_COUNT = 260;

  // Intro, in seconds since the scene started --------------------------------------------------

  static readonly #FORMING_STARTS_AT = 0.5;
  static readonly #FORMING_ENDS_AT = 2;
  static readonly #ARMS_START_AT = 3;
  static readonly #TENTACLES_START_AT = 3.5;

  /** The moment shown as a single still frame to people who asked for less motion. */
  static readonly #FINISHED_AT = 8.4;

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
  #cellWidth: number = DeepSea.#CELL_WIDTH;
  #cellHeight: number = DeepSea.#CELL_HEIGHT;
  #columns = 1;
  #rows = 1;

  // One entry per grid cell: the character, its colour, how solid it is, how near it is to the
  // viewer (nearer characters replace farther ones), and whether it glows.
  #glyphs = new Uint16Array(1);
  #paints = new Uint8Array(1);
  #opacities = new Float32Array(1);
  #depths = new Float32Array(1);
  #glows = new Uint8Array(1);

  // Plankton. Positions are in cells.
  readonly #speckColumns = new Float32Array(DeepSea.#SPECK_COUNT);
  readonly #speckRows = new Float32Array(DeepSea.#SPECK_COUNT);
  readonly #speckRhythms = new Float32Array(DeepSea.#SPECK_COUNT);
  readonly #speckSpeeds = new Float32Array(DeepSea.#SPECK_COUNT);
  readonly #speckFlareStarts = new Float32Array(DeepSea.#SPECK_COUNT);

  // Distant jellyfish. Positions are in cells.
  readonly #distantColumns = new Float32Array(DeepSea.#DISTANT_COUNT);
  readonly #distantRows = new Float32Array(DeepSea.#DISTANT_COUNT);
  readonly #distantRhythms = new Float32Array(DeepSea.#DISTANT_COUNT);
  readonly #distantOpacities = new Float32Array(DeepSea.#DISTANT_COUNT);

  // The intro's cloud of specks. Each one has a place on the bell it will settle into, and a
  // starting distance and direction away from that place.
  readonly #cloudPositions = new Float32Array(DeepSea.#CLOUD_COUNT);
  readonly #cloudAngles = new Float32Array(DeepSea.#CLOUD_COUNT);
  readonly #cloudDistances = new Float32Array(DeepSea.#CLOUD_COUNT);
  readonly #cloudDirections = new Float32Array(DeepSea.#CLOUD_COUNT);

  // The large jellyfish, in pixels.
  #bellRadius = 0;
  #bellHeight = 0;
  #heroHorizontal = 0;
  #heroRimVertical = 0;

  // Where the last projected point landed. Fields rather than a returned object, so projecting
  // thousands of points a frame creates no garbage.
  #projectedHorizontal = 0;
  #projectedVertical = 0;
  #projectedDepth = 0;

  constructor(canvas: HTMLCanvasElement) {
    const context: CanvasRenderingContext2D | null = canvas.getContext("2d");
    if (context === null) throw new Error("This browser cannot draw on a canvas");

    this.#canvas = canvas;
    this.#context = context;

    this.#fitToWindow();
    this.#scatterPlankton();
    this.#scatterDistantJellyfish();
    this.#scatterCloud();

    window.addEventListener("resize", () => this.#handleResize(), { signal: this.#listeners.signal });

    if (Motion.isReduced) {
      this.#sceneTime = DeepSea.#FINISHED_AT;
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

  /** Sizes the canvas and the character grid to the window, sharp on high-density screens. */
  #fitToWindow(): void {
    const density: number = window.devicePixelRatio || 1;

    this.#width = window.innerWidth;
    this.#height = window.innerHeight;

    this.#canvas.width = Math.round(this.#width * density);
    this.#canvas.height = Math.round(this.#height * density);
    this.#context.setTransform(density, 0, 0, density, 0, 0);

    // Cells grow with the window, within limits, so the scene keeps a similar character count.
    const scale: number = Math.min(1.7, Math.max(0.85, this.#width / DeepSea.#REFERENCE_WIDTH));

    this.#cellWidth = DeepSea.#CELL_WIDTH * scale;
    this.#cellHeight = DeepSea.#CELL_HEIGHT * scale;
    this.#columns = Math.max(1, Math.ceil(this.#width / this.#cellWidth));
    this.#rows = Math.max(1, Math.ceil(this.#height / this.#cellHeight));

    const cellCount: number = this.#columns * this.#rows;

    this.#glyphs = new Uint16Array(cellCount);
    this.#paints = new Uint8Array(cellCount);
    this.#opacities = new Float32Array(cellCount);
    this.#depths = new Float32Array(cellCount);
    this.#glows = new Uint8Array(cellCount);

    this.#bellRadius = Math.min((this.#width * DeepSea.#BELL_WIDTH_SHARE) / 2, this.#height * 0.3);
    this.#bellHeight = this.#bellRadius * 0.78;
    this.#heroHorizontal = this.#width / 2;
    this.#heroRimVertical = this.#height * 0.12 + this.#bellHeight;
  }

  #handleResize(): void {
    this.#fitToWindow();
    this.#scatterPlankton();
    this.#scatterDistantJellyfish();

    if (Motion.isReduced) this.#render(0);
  }

  #scatterPlankton(): void {
    for (let index = 0; index < DeepSea.#SPECK_COUNT; index += 1) {
      this.#speckColumns[index] = DeepSea.#between(0, this.#columns);
      this.#speckRows[index] = DeepSea.#between(0, this.#rows);
      this.#speckRhythms[index] = DeepSea.#between(0, Math.PI * 2);
      this.#speckSpeeds[index] = DeepSea.#between(0.15, 0.55);
      this.#speckFlareStarts[index] = -10;
    }
  }

  #scatterDistantJellyfish(): void {
    for (let index = 0; index < DeepSea.#DISTANT_COUNT; index += 1) {
      this.#distantColumns[index] = DeepSea.#between(2, this.#columns - 10);
      this.#distantRows[index] = DeepSea.#between(0, this.#rows);
      this.#distantRhythms[index] = DeepSea.#between(0, Math.PI * 2);
      this.#distantOpacities[index] = DeepSea.#between(0.3, 0.45);
    }
  }

  #scatterCloud(): void {
    for (let index = 0; index < DeepSea.#CLOUD_COUNT; index += 1) {
      this.#cloudPositions[index] = Math.sqrt(Math.random());
      this.#cloudAngles[index] = DeepSea.#between(0, Math.PI * 2);
      this.#cloudDistances[index] = DeepSea.#between(0.35, 1.15);
      this.#cloudDirections[index] = DeepSea.#between(0, Math.PI * 2);
    }
  }

  // The frame loop ----------------------------------------------------------------------------

  /** Runs on every animation frame, but only draws thirty times a second. */
  #tick(timestamp: number): void {
    const elapsedSeconds: number = this.#lastTimestamp === null ? 0 : (timestamp - this.#lastTimestamp) / 1000;

    this.#lastTimestamp = timestamp;

    // Browsers stop animation frames in a hidden tab, so the scene pauses by itself. Capping
    // the step means it carries on from where it was, instead of jumping ahead.
    this.#pendingSeconds += Math.min(DeepSea.#LONGEST_STEP_SECONDS, elapsedSeconds);

    const frameSeconds: number = 1 / DeepSea.#FRAMES_PER_SECOND;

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
    this.#drawPlankton(seconds);
    this.#drawDistantJellyfish(seconds);
    this.#drawHero();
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

  /** Draws the buffers to the canvas: every character once, then the glowing ones again, blurred. */
  #flush(): void {
    const context: CanvasRenderingContext2D = this.#context;
    const cellCount: number = this.#columns * this.#rows;

    context.globalAlpha = 1;
    context.fillStyle = DeepSea.#BACKGROUND_COLOUR;
    context.fillRect(0, 0, this.#width, this.#height);

    context.font = `${Math.round(this.#cellHeight * 0.95)}px ui-monospace, "SF Mono", Menlo, Consolas, monospace`;
    context.textBaseline = "top";

    for (let index = 0; index < cellCount; index += 1) {
      const glyph: number = this.#glyphs[index] ?? 0;
      if (glyph === 0) continue;

      const column: number = index % this.#columns;
      const row: number = (index - column) / this.#columns;

      context.globalAlpha = this.#opacities[index] ?? 1;
      context.fillStyle = DeepSea.#PALETTE[this.#paints[index] ?? 0] ?? "#ffffff";
      context.fillText(String.fromCharCode(glyph), column * this.#cellWidth, row * this.#cellHeight);
    }

    // The soft glow: the brightest characters once more, with a blurred shadow in the bell's blue.
    context.shadowColor = DeepSea.#GLOW_COLOUR;
    context.shadowBlur = this.#cellHeight * 0.7;
    context.globalAlpha = 0.55;

    for (let index = 0; index < cellCount; index += 1) {
      if ((this.#glows[index] ?? 0) === 0) continue;

      const column: number = index % this.#columns;
      const row: number = (index - column) / this.#columns;

      context.fillStyle = DeepSea.#PALETTE[this.#paints[index] ?? 0] ?? "#ffffff";
      context.fillText(String.fromCharCode(this.#glyphs[index] ?? 0), column * this.#cellWidth, row * this.#cellHeight);
    }

    context.shadowBlur = 0;
    context.globalAlpha = 1;
  }

  // Layer 1: plankton -------------------------------------------------------------------------

  #drawPlankton(seconds: number): void {
    const time: number = this.#sceneTime;
    const depth = -3000;

    for (let index = 0; index < DeepSea.#SPECK_COUNT; index += 1) {
      const rhythm: number = this.#speckRhythms[index] ?? 0;
      let row: number = (this.#speckRows[index] ?? 0) - (this.#speckSpeeds[index] ?? 0) * seconds;

      // A speck that drifts off the top comes back in at the bottom.
      if (row < -1) row = this.#rows + 1;
      this.#speckRows[index] = row;

      // About once every two minutes, per speck, it flares into a starburst.
      if (Math.random() < seconds / 120) this.#speckFlareStarts[index] = time;

      const column: number = Math.round((this.#speckColumns[index] ?? 0) + Math.sin(time * 0.4 + rhythm) * 0.7);
      const twinkle: number = 0.2 + 0.35 * (0.5 + 0.5 * Math.sin(time * 1.3 + rhythm * 3));
      const paint: number = index % DeepSea.#PLANKTON_PAINTS;
      const glyph: number = DeepSea.#PLANKTON_GLYPHS.charCodeAt(index % DeepSea.#PLANKTON_GLYPHS.length);

      this.#put(column, Math.round(row), glyph, paint, twinkle, depth, false);

      const flareAge: number = time - (this.#speckFlareStarts[index] ?? -10);
      if (flareAge >= 0 && flareAge < 0.5) this.#drawStarburst(column, Math.round(row), 1 - flareAge / 0.5, depth + 1);
    }
  }

  /** Eight rays around a speck: up, down, left, right and the four diagonals. */
  #drawStarburst(column: number, row: number, strength: number, depth: number): void {
    const paint: number = DeepSea.#PLANKTON_PAINTS - 1;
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

  // Layer 2: distant jellyfish ----------------------------------------------------------------

  #drawDistantJellyfish(seconds: number): void {
    const time: number = this.#sceneTime;
    const domeRows: number = DeepSea.#DISTANT_DOME.length;
    const totalRows: number = domeRows + DeepSea.#DISTANT_TENTACLE_ROWS;

    for (let index = 0; index < DeepSea.#DISTANT_COUNT; index += 1) {
      const rhythm: number = this.#distantRhythms[index] ?? 0;
      let top: number = (this.#distantRows[index] ?? 0) - 0.35 * seconds;

      // One that drifts off the top comes back in at the bottom.
      if (top < -totalRows) top = this.#rows + 1;
      this.#distantRows[index] = top;

      const left: number = Math.round((this.#distantColumns[index] ?? 0) + Math.sin(time * 0.25 + rhythm) * 1.5);
      const bobbingTop: number = Math.round(top + Math.sin(time * 0.9 + rhythm) * 0.8);
      const paint: number = DeepSea.#FIRST_DISTANT_PAINT + (index % DeepSea.#DISTANT_PAINTS);
      const opacity: number = this.#distantOpacities[index] ?? 0.35;

      this.#drawDistantDome(left, bobbingTop, paint, opacity);
      this.#drawDistantTentacles(left, bobbingTop + domeRows, paint, opacity, Math.floor(time * 1.5 + rhythm));
    }
  }

  #drawDistantDome(left: number, top: number, paint: number, opacity: number): void {
    const space: number = " ".charCodeAt(0);

    for (let row = 0; row < DeepSea.#DISTANT_DOME.length; row += 1) {
      const line: string = DeepSea.#DISTANT_DOME[row] ?? "";

      for (let column = 0; column < line.length; column += 1) {
        const glyph: number = line.charCodeAt(column);

        if (glyph !== space) this.#put(left + column, top + row, glyph, paint, opacity, -2000, false);
      }
    }
  }

  /** Four strands of brackets that swap direction on every row, and shift as `sway` counts up. */
  #drawDistantTentacles(left: number, top: number, paint: number, opacity: number, sway: number): void {
    const opening: number = "(".charCodeAt(0);
    const closing: number = ")".charCodeAt(0);

    for (let row = 0; row < DeepSea.#DISTANT_TENTACLE_ROWS; row += 1) {
      for (let strand = 0; strand < DeepSea.#DISTANT_STRAND_COLUMNS.length; strand += 1) {
        const column: number = DeepSea.#DISTANT_STRAND_COLUMNS[strand] ?? 0;
        const glyph: number = (row + strand + sway) % 2 === 0 ? closing : opening;

        this.#put(left + column, top + row, glyph, paint, opacity * (1 - row * 0.15), -2000, false);
      }
    }
  }

  // Layer 3: the large jellyfish ---------------------------------------------------------------

  #drawHero(): void {
    const time: number = this.#sceneTime;
    const formingSpan: number = DeepSea.#FORMING_ENDS_AT - DeepSea.#FORMING_STARTS_AT;
    const formation: number = DeepSea.#clamp((time - DeepSea.#FORMING_STARTS_AT) / formingSpan);

    // The bell holds still until it has formed, then starts its two-second beat.
    const pulseTime: number = Math.max(0, time - DeepSea.#FORMING_ENDS_AT);
    const spin: number = time * DeepSea.#SPIN_RADIANS_PER_SECOND;

    this.#drawBell(formation, pulseTime, spin);
    this.#drawCloud(formation, spin);

    if (time > DeepSea.#ARMS_START_AT) this.#drawArms(pulseTime, spin);
    if (time > DeepSea.#TENTACLES_START_AT) this.#drawTentacles(pulseTime, spin);
  }

  /**
   * How hard the bell is squeezing at a position from crown (0) to rim (1). The squeeze starts
   * at the crown and travels to the rim, which is what pushes a real jellyfish along.
   */
  #contractionAt(position: number, pulseTime: number): number {
    if (pulseTime <= 0) return 0;

    const wave: number = Math.sin((pulseTime / DeepSea.#PULSE_PERIOD_SECONDS - position * 0.3) * Math.PI * 2);

    return wave > 0 ? wave * wave : 0;
  }

  /** The bell's radius at a position from crown (0) to rim (1), in pixels. */
  #bellRadiusAt(position: number, pulseTime: number): number {
    const dome: number = Math.pow(Math.sin((position * Math.PI) / 2), 0.85);
    const tuck: number = position > 0.9 ? 1 - (position - 0.9) * 0.5 : 1;
    const squeeze: number = 1 - DeepSea.#SQUEEZE * this.#contractionAt(position, pulseTime) * position;

    return this.#bellRadius * dome * tuck * squeeze;
  }

  /** How far above the rim the bell's surface is at a position from crown (0) to rim (1), in pixels. */
  #bellHeightAt(position: number, pulseTime: number): number {
    const stretch: number = 1 + DeepSea.#STRETCH * this.#contractionAt(0, pulseTime);
    const dome: number = Math.cos((position * Math.PI) / 2) * stretch;
    const lip: number = position > 0.9 ? (position - 0.9) * 0.6 : 0;

    return this.#bellHeight * (dome - lip);
  }

  /**
   * Turns a point given by its distance from the jellyfish's axis, its height above the rim and
   * its angle around the axis into a place on screen, seen from slightly above. The result is
   * left in the `#projected…` fields.
   */
  #project(radial: number, height: number, angle: number): void {
    const sideways: number = radial * Math.cos(angle);
    const towardViewer: number = radial * Math.sin(angle);
    const bob: number = Math.sin(this.#sceneTime * 0.6) * this.#cellHeight * 0.8;

    this.#projectedHorizontal = this.#heroHorizontal + sideways;
    this.#projectedVertical =
      this.#heroRimVertical + bob - height * Math.cos(DeepSea.#TILT) + towardViewer * Math.sin(DeepSea.#TILT);
    this.#projectedDepth = towardViewer * Math.cos(DeepSea.#TILT) + height * Math.sin(DeepSea.#TILT);
  }

  /** The character for a piece of rim, chosen by which way that part of the rim runs on screen. */
  #rimGlyph(viewAngle: number, angleStep: number): number {
    const side: number = Math.cos(viewAngle);

    if (Math.abs(side) > 0.94) return "|".charCodeAt(0);
    if (side > 0.55) return "/".charCodeAt(0);
    if (side < -0.55) return "\\".charCodeAt(0);

    return angleStep % 2 === 0 ? "_".charCodeAt(0) : "-".charCodeAt(0);
  }

  /** Samples the bell's surface from crown to rim and all the way round, shading each sample. */
  #drawBell(formation: number, pulseTime: number, spin: number): void {
    // During the intro the blue fills in from the crown outwards.
    const revealed: number = DeepSea.#clamp((formation - 0.25) / 0.75);
    const brightestGlyph: number = DeepSea.#GLYPH_RAMP.length - 1;
    const stepSize: number = 1 / DeepSea.#POSITION_STEPS;

    for (let positionStep = 1; positionStep <= DeepSea.#POSITION_STEPS; positionStep += 1) {
      const position: number = positionStep * stepSize;
      if (position > revealed) break;

      const radial: number = this.#bellRadiusAt(position, pulseTime);
      const height: number = this.#bellHeightAt(position, pulseTime);

      // The direction the surface faces here, from how the outline runs between two samples.
      const runOutward: number = radial - this.#bellRadiusAt(position - stepSize, pulseTime);
      const runUpward: number = height - this.#bellHeightAt(position - stepSize, pulseTime);
      const runLength: number = Math.hypot(runOutward, runUpward) || 1;
      const facingOutward: number = -runUpward / runLength;
      const facingUpward: number = runOutward / runLength;

      const isRim: boolean = position > DeepSea.#RIM_STARTS_AT;
      const scallopStrength: number = Math.pow(position, 8) * DeepSea.#SCALLOP_DEPTH;

      for (let angleStep = 0; angleStep < DeepSea.#ANGLE_STEPS; angleStep += 1) {
        // The angle on the jellyfish itself, which the stripes are fixed to, and the angle on
        // screen once the slow spin is added. That difference is what sweeps the stripes sideways.
        const materialAngle: number = (angleStep / DeepSea.#ANGLE_STEPS) * Math.PI * 2;
        const viewAngle: number = materialAngle + spin;
        const towardViewer: number = Math.sin(viewAngle);

        // The far side is hidden behind the near side, so skip most of it.
        if (towardViewer < -0.2) continue;

        const scallop: number = 1 + scallopStrength * Math.cos(DeepSea.#SCALLOP_COUNT * materialAngle);

        this.#project(radial * scallop, height, viewAngle);

        // Lit from the upper left, in front.
        const light: number =
          facingOutward * Math.cos(viewAngle) * -0.45 + facingUpward * 0.65 + facingOutward * towardViewer * 0.61;
        const brightness: number = 0.24 + 0.76 * Math.max(0, light);

        const column: number = Math.floor(this.#projectedHorizontal / this.#cellWidth);
        const row: number = Math.floor(this.#projectedVertical / this.#cellHeight);

        if (isRim) {
          this.#put(column, row, this.#rimGlyph(viewAngle, angleStep), DeepSea.#WHITE_PAINT, 1, this.#projectedDepth + 1, true);
          continue;
        }

        const isStripe: boolean =
          position > 0.06 && Math.abs(Math.sin((DeepSea.#STRIPE_COUNT / 2) * materialAngle)) < DeepSea.#STRIPE_WIDTH;
        const rampIndex: number = Math.max(1, Math.min(brightestGlyph, Math.round(brightness * brightestGlyph)));
        const glyph: number = DeepSea.#GLYPH_RAMP.charCodeAt(rampIndex);

        let paint: number = brightness > 0.55 ? DeepSea.#BELL_LIT_PAINT : DeepSea.#BELL_SHADED_PAINT;
        if (isStripe) paint = DeepSea.#STRIPE_PAINT;

        this.#put(column, row, glyph, paint, 1, this.#projectedDepth, brightness > 0.62);
      }
    }
  }

  /** The intro: loose white specks that spiral in and settle where the bell's surface will be. */
  #drawCloud(formation: number, spin: number): void {
    if (formation >= 1) return;

    const time: number = this.#sceneTime;

    for (let index = 0; index < DeepSea.#CLOUD_COUNT; index += 1) {
      const position: number = this.#cloudPositions[index] ?? 0;

      // A speck near the crown settles first, just as the blue reaches it.
      const settlesAt: number = 0.25 + 0.75 * position;
      if (formation >= settlesAt) continue;

      this.#project(this.#bellRadiusAt(position, 0), this.#bellHeightAt(position, 0), (this.#cloudAngles[index] ?? 0) + spin);

      const progress: number = formation / settlesAt;
      const eased: number = progress * progress * (3 - 2 * progress);
      const distance: number = (this.#cloudDistances[index] ?? 0) * this.#bellRadius * (1 - eased);
      const direction: number = (this.#cloudDirections[index] ?? 0) + eased * 5 + time * 0.3;

      const column: number = Math.floor((this.#projectedHorizontal + Math.cos(direction) * distance) / this.#cellWidth);
      const row: number = Math.floor((this.#projectedVertical + Math.sin(direction) * distance * 0.6) / this.#cellHeight);
      const glyph: number = DeepSea.#PLANKTON_GLYPHS.charCodeAt(index % DeepSea.#PLANKTON_GLYPHS.length);

      this.#put(column, row, glyph, DeepSea.#WHITE_PAINT, 0.45 + 0.45 * eased, 10_000, false);
    }
  }

  /** Four frilly arms under the bell that twist as they hang, and bow outward in the middle. */
  #drawArms(pulseTime: number, spin: number): void {
    const time: number = this.#sceneTime;
    const steps = 44;
    const length: number = this.#bellHeight * 1.25;
    const unfurled: number = DeepSea.#clamp((time - DeepSea.#ARMS_START_AT) / 1.2);
    const rimDrop: number = this.#bellHeightAt(1, pulseTime);

    for (let arm = 0; arm < DeepSea.#ARM_COUNT; arm += 1) {
      const baseAngle: number = (arm / DeepSea.#ARM_COUNT) * Math.PI * 2 + spin;

      for (let step = 0; step <= steps; step += 1) {
        const share: number = (step / steps) * unfurled;
        const angle: number = baseAngle + share * 2.6 + Math.sin(time * 0.8 + arm) * 0.35;
        const bow: number = this.#bellRadius * (0.07 + 0.2 * Math.sin(share * Math.PI));
        const height: number = rimDrop - share * length;

        // Three strands side by side, wavering, make the frill.
        for (let strand = -1; strand <= 1; strand += 1) {
          const frill: number = this.#bellRadius * 0.035 * (0.6 + 0.4 * Math.sin(share * 18 - time * 2.2 + arm));

          this.#project(bow + strand * frill, height, angle);

          const ripple: number = 0.5 + 0.5 * Math.sin(share * 20 + strand * 1.7 + time * 1.5);
          const glyph: number = DeepSea.#GLYPH_RAMP.charCodeAt(14 + Math.floor(ripple * 18));
          const column: number = Math.floor(this.#projectedHorizontal / this.#cellWidth);
          const row: number = Math.floor(this.#projectedVertical / this.#cellHeight);

          this.#put(column, row, glyph, DeepSea.#ARM_PAINT, 0.9, this.#projectedDepth, false);
        }
      }
    }
  }

  /** Thin tentacles from the rim. Each part follows the rim's movement a little later than the part above. */
  #drawTentacles(pulseTime: number, spin: number): void {
    const time: number = this.#sceneTime;
    const steps = 38;
    const length: number = this.#bellHeight * 2.3;
    const vertical: number = "|".charCodeAt(0);
    const rising: number = "/".charCodeAt(0);
    const falling: number = "\\".charCodeAt(0);

    for (let tentacle = 0; tentacle < DeepSea.#TENTACLE_COUNT; tentacle += 1) {
      // They drop one by one.
      const dropped: number = DeepSea.#clamp((time - DeepSea.#TENTACLES_START_AT - tentacle * 0.1) / 0.6);
      if (dropped === 0) continue;

      const angle: number = (tentacle / DeepSea.#TENTACLE_COUNT) * Math.PI * 2 + spin;
      let previousColumn: number | null = null;

      for (let step = 1; step <= steps; step += 1) {
        const share: number = (step / steps) * dropped;
        const delayedPulse: number = pulseTime - share * 0.9;
        const sway: number = Math.sin(share * 5 - time * 1.4 + tentacle * 1.3) * this.#bellRadius * 0.05 * share;
        const radial: number = this.#bellRadiusAt(1, delayedPulse) * 0.9 * (1 - share * 0.25) + sway;
        const height: number = this.#bellHeightAt(1, delayedPulse) - share * length;

        this.#project(radial, height, angle);

        const column: number = Math.floor(this.#projectedHorizontal / this.#cellWidth);
        const row: number = Math.floor(this.#projectedVertical / this.#cellHeight);

        // The character leans the way the tentacle runs between this point and the one above.
        let glyph: number = vertical;
        if (previousColumn !== null && column > previousColumn) glyph = falling;
        if (previousColumn !== null && column < previousColumn) glyph = rising;

        this.#put(column, row, glyph, DeepSea.#TENTACLE_PAINT, 0.85 * (1 - share * 0.6), this.#projectedDepth - 1, false);

        previousColumn = column;
      }
    }
  }
}
