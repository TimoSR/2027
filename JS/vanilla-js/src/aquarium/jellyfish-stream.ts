import { Motion } from "../shared/motion";
import type { Scene } from "./scene";

/**
 * A stream of ASCII jellyfish rising from the bottom of the page to the top, again and again.
 * Each one is the large jellyfish of the deep-sea scene: a bell modelled in three dimensions,
 * striped and rimmed, with frilly arms and trailing tentacles. They swim in bursts, squeezing
 * and surging, and their colour shifts steadily as they climb.
 *
 * It is drawn the same way as the other ASCII scenes. Each frame the layers write characters
 * into typed-array buffers, one entry per grid cell, and the buffers are drawn to the canvas
 * in one pass.
 */
export class JellyfishStream implements Scene {
  // Palette -----------------------------------------------------------------------------------

  static readonly #BACKGROUND_COLOUR = "#05060d";

  /** The colours that never change. Each jellyfish adds three of its own after these. */
  static readonly #FIXED_COLOURS: readonly string[] = [
    "#3a4a6b", // 0: plankton, darkest slate blue
    "#556a94", // 1: plankton, middle slate blue
    "#6f86b8", // 2: plankton, lightest slate blue
    "#eaf1ff", // 3: pale petal stripes
    "#ffffff", // 4: bell rims
    "#cfe0ff", // 5: tentacles
  ];

  static readonly #PLANKTON_PAINTS = 3;
  static readonly #STRIPE_PAINT = 3;
  static readonly #RIM_PAINT = 4;
  static readonly #TENTACLE_PAINT = 5;

  /** Each jellyfish has its own three paints: bell in shade, bell in light, and arms. */
  static readonly #PAINTS_PER_JELLYFISH = 3;

  /** The hue a jellyfish has at the bottom of the page, and how far it turns by the top, in degrees. */
  static readonly #STARTING_HUE = 222;
  static readonly #HUE_TRAVEL = 210;

  // Characters --------------------------------------------------------------------------------

  /** Characters from dark to bright. A surface is shaded by choosing one of these. */
  static readonly #GLYPH_RAMP = " .:;!il1[]{}<>+=tjrcvxzuneoa08&#%$BQ@";

  static readonly #PLANKTON_GLYPHS = "+*·";

  // Grid and timing ---------------------------------------------------------------------------

  /** The size of one character cell, in pixels, when the window is `#REFERENCE_WIDTH` wide. */
  static readonly #CELL_WIDTH = 7;
  static readonly #CELL_HEIGHT = 13;
  static readonly #REFERENCE_WIDTH = 1080;

  static readonly #FRAMES_PER_SECOND = 30;

  /** The longest step one frame may simulate, so nothing leaps after the tab was hidden. */
  static readonly #LONGEST_STEP_SECONDS = 0.1;

  // The jellyfish -----------------------------------------------------------------------------

  static readonly #JELLYFISH_COUNT = 6;
  static readonly #SPECK_COUNT = 120;

  /** Bell radii as shares of the window's width, with limits in pixels. */
  static readonly #SMALLEST_RADIUS_SHARE = 0.045;
  static readonly #LARGEST_RADIUS_SHARE = 0.105;
  static readonly #SMALLEST_RADIUS = 58;
  static readonly #LARGEST_RADIUS = 190;

  /** Rising speeds in pixels per second, for the smallest and the largest. */
  static readonly #SLOWEST_SPEED = 26;
  static readonly #FASTEST_SPEED = 58;

  static readonly #SPIN_RADIANS_PER_SECOND = 0.3;

  /** How far the rim squeezes in, and how much taller the dome stretches, at the peak of a pulse. */
  static readonly #SQUEEZE = 0.24;
  static readonly #STRETCH = 0.14;

  /** How far the camera looks down on each bell, in radians. */
  static readonly #TILT = 0.3;

  static readonly #STRIPE_COUNT = 8;
  static readonly #STRIPE_WIDTH = 0.32;
  static readonly #SCALLOP_COUNT = 16;
  static readonly #SCALLOP_DEPTH = 0.05;

  /** The part of the bell, from this position to the rim, that is drawn as a white outline. */
  static readonly #RIM_STARTS_AT = 0.97;

  static readonly #ARM_COUNT = 4;
  static readonly #TENTACLE_COUNT = 10;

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
  #cellWidth: number = JellyfishStream.#CELL_WIDTH;
  #cellHeight: number = JellyfishStream.#CELL_HEIGHT;
  #columns = 1;
  #rows = 1;

  // One entry per grid cell: the character, its colour, how solid it is, how near it is to the
  // viewer (nearer characters replace farther ones), and whether it glows.
  #glyphs = new Uint16Array(1);
  #paints = new Uint8Array(1);
  #opacities = new Float32Array(1);
  #depths = new Float32Array(1);
  #glows = new Uint8Array(1);

  /** The colour of every paint this frame: the fixed ones, then three per jellyfish. */
  readonly #palette: string[] = [...JellyfishStream.#FIXED_COLOURS];

  // Plankton. Positions are in cells.
  readonly #speckColumns = new Float32Array(JellyfishStream.#SPECK_COUNT);
  readonly #speckRows = new Float32Array(JellyfishStream.#SPECK_COUNT);
  readonly #speckRhythms = new Float32Array(JellyfishStream.#SPECK_COUNT);
  readonly #speckSpeeds = new Float32Array(JellyfishStream.#SPECK_COUNT);

  // The jellyfish. Positions are the middle of the bell's rim, in pixels.
  readonly #laneHorizontals = new Float32Array(JellyfishStream.#JELLYFISH_COUNT);
  readonly #rimVerticals = new Float32Array(JellyfishStream.#JELLYFISH_COUNT);
  readonly #radii = new Float32Array(JellyfishStream.#JELLYFISH_COUNT);
  readonly #pulsePeriods = new Float32Array(JellyfishStream.#JELLYFISH_COUNT);
  readonly #rhythms = new Float32Array(JellyfishStream.#JELLYFISH_COUNT);
  readonly #hueOffsets = new Float32Array(JellyfishStream.#JELLYFISH_COUNT);

  // The jellyfish being drawn right now. Fields rather than parameters, because every helper
  // below needs them and they are read thousands of times a frame.
  #currentHorizontal = 0;
  #currentRimVertical = 0;
  #currentRadius = 0;
  #currentHeight = 0;
  #currentPulseTime = 0;
  #currentPulsePeriod = 2;

  // Where the last projected point landed.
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

    for (let jellyfish = 0; jellyfish < JellyfishStream.#JELLYFISH_COUNT; jellyfish += 1) {
      this.#createJellyfish(jellyfish);

      // To begin with they are spread evenly round the whole loop, so the stream is already
      // flowing and stays evenly filled. Neighbouring lanes start about half a loop apart: the
      // even lanes take the first half of the places and the odd lanes the second half.
      const half: number = Math.ceil(JellyfishStream.#JELLYFISH_COUNT / 2);
      const turn: number = jellyfish % 2 === 0 ? jellyfish / 2 : half + (jellyfish - 1) / 2;

      this.#rimVerticals[jellyfish] = ((turn + 0.5) / JellyfishStream.#JELLYFISH_COUNT) * this.#loopLength() - this.#exitMargin();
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

  /** Sizes the canvas and the character grid to the window, sharp on high-density screens. */
  #fitToWindow(): void {
    const density: number = window.devicePixelRatio || 1;

    this.#width = window.innerWidth;
    this.#height = window.innerHeight;

    this.#canvas.width = Math.round(this.#width * density);
    this.#canvas.height = Math.round(this.#height * density);
    this.#context.setTransform(density, 0, 0, density, 0, 0);

    // Cells grow with the window, within limits, so the scene keeps a similar character count.
    const scale: number = Math.min(1.7, Math.max(0.85, this.#width / JellyfishStream.#REFERENCE_WIDTH));

    this.#cellWidth = JellyfishStream.#CELL_WIDTH * scale;
    this.#cellHeight = JellyfishStream.#CELL_HEIGHT * scale;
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
    this.#scatterPlankton();

    if (Motion.isReduced) this.#render(0);
  }

  #scatterPlankton(): void {
    for (let index = 0; index < JellyfishStream.#SPECK_COUNT; index += 1) {
      this.#speckColumns[index] = JellyfishStream.#between(0, this.#columns);
      this.#speckRows[index] = JellyfishStream.#between(0, this.#rows);
      this.#speckRhythms[index] = JellyfishStream.#between(0, Math.PI * 2);
      this.#speckSpeeds[index] = JellyfishStream.#between(0.15, 0.55);
    }
  }

  #smallestRadius(): number {
    const laneWidth: number = this.#width / JellyfishStream.#JELLYFISH_COUNT;
    const wanted: number = Math.max(JellyfishStream.#SMALLEST_RADIUS, this.#width * JellyfishStream.#SMALLEST_RADIUS_SHARE);

    return Math.min(wanted, laneWidth * 0.3);
  }

  /** The largest a bell may be. It is also kept narrow enough to fit inside one lane. */
  #largestRadius(): number {
    const laneWidth: number = this.#width / JellyfishStream.#JELLYFISH_COUNT;
    const wanted: number = Math.min(JellyfishStream.#LARGEST_RADIUS, this.#width * JellyfishStream.#LARGEST_RADIUS_SHARE);

    return Math.max(this.#smallestRadius() + 1, Math.min(wanted, laneWidth * 0.44));
  }

  /** How far above the window a rim must be before even the largest jellyfish's tentacles are out of sight. */
  #exitMargin(): number {
    return this.#largestRadius() * 2.6;
  }

  /** The distance every jellyfish travels in one loop: up the window, and round out of sight to the bottom again. */
  #loopLength(): number {
    return this.#height + this.#exitMargin() + this.#largestRadius() * 1.2;
  }

  /** Gives one jellyfish a new size, rhythm and colour, and starts it just below the window. */
  #createJellyfish(jellyfish: number): void {
    const radius: number = JellyfishStream.#between(this.#smallestRadius(), this.#largestRadius());

    this.#radii[jellyfish] = radius;

    // Each jellyfish keeps to a lane of its own, so no two ever climb on top of each other.
    const laneWidth: number = this.#width / JellyfishStream.#JELLYFISH_COUNT;

    this.#laneHorizontals[jellyfish] = (jellyfish + 0.5) * laneWidth + JellyfishStream.#between(-0.06, 0.06) * laneWidth;
    this.#rimVerticals[jellyfish] = this.#height + radius * 1.2;
    this.#pulsePeriods[jellyfish] = JellyfishStream.#between(1.8, 2.4);
    this.#rhythms[jellyfish] = JellyfishStream.#between(0, Math.PI * 2);
    this.#hueOffsets[jellyfish] = JellyfishStream.#between(-40, 40);
  }

  // The frame loop ----------------------------------------------------------------------------

  /** Runs on every animation frame, but only draws thirty times a second. */
  #tick(timestamp: number): void {
    const elapsedSeconds: number = this.#lastTimestamp === null ? 0 : (timestamp - this.#lastTimestamp) / 1000;

    this.#lastTimestamp = timestamp;

    // Browsers stop animation frames in a hidden tab, so the scene pauses by itself. Capping
    // the step means it carries on from where it was, instead of jumping ahead.
    this.#pendingSeconds += Math.min(JellyfishStream.#LONGEST_STEP_SECONDS, elapsedSeconds);

    const frameSeconds: number = 1 / JellyfishStream.#FRAMES_PER_SECOND;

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

    for (let jellyfish = 0; jellyfish < JellyfishStream.#JELLYFISH_COUNT; jellyfish += 1) {
      this.#rise(jellyfish, seconds);
      this.#drawJellyfish(jellyfish);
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

  /** Writes a character where the last projected point landed. */
  #putProjected(glyph: number, paint: number, opacity: number, depthOffset: number, glows: boolean): void {
    const column: number = Math.floor(this.#projectedHorizontal / this.#cellWidth);
    const row: number = Math.floor(this.#projectedVertical / this.#cellHeight);

    this.#put(column, row, glyph, paint, opacity, this.#projectedDepth + depthOffset, glows);
  }

  /** Draws the buffers to the canvas: every character once, then the glowing ones again, blurred. */
  #flush(): void {
    const context: CanvasRenderingContext2D = this.#context;
    const cellCount: number = this.#columns * this.#rows;

    context.globalAlpha = 1;
    context.fillStyle = JellyfishStream.#BACKGROUND_COLOUR;
    context.fillRect(0, 0, this.#width, this.#height);

    context.font = `${Math.round(this.#cellHeight * 0.95)}px ui-monospace, "SF Mono", Menlo, Consolas, monospace`;
    context.textBaseline = "top";

    for (let index = 0; index < cellCount; index += 1) {
      const glyph: number = this.#glyphs[index] ?? 0;
      if (glyph === 0) continue;

      const column: number = index % this.#columns;
      const row: number = (index - column) / this.#columns;

      context.globalAlpha = this.#opacities[index] ?? 1;
      context.fillStyle = this.#palette[this.#paints[index] ?? 0] ?? "#ffffff";
      context.fillText(String.fromCharCode(glyph), column * this.#cellWidth, row * this.#cellHeight);
    }

    // The soft glow: the brightest characters once more, each with a blurred shadow in its own colour.
    context.shadowBlur = this.#cellHeight * 0.7;

    for (let index = 0; index < cellCount; index += 1) {
      if ((this.#glows[index] ?? 0) === 0) continue;

      const column: number = index % this.#columns;
      const row: number = (index - column) / this.#columns;
      const colour: string = this.#palette[this.#paints[index] ?? 0] ?? "#ffffff";

      context.globalAlpha = (this.#opacities[index] ?? 1) * 0.55;
      context.shadowColor = colour;
      context.fillStyle = colour;
      context.fillText(String.fromCharCode(this.#glyphs[index] ?? 0), column * this.#cellWidth, row * this.#cellHeight);
    }

    context.shadowBlur = 0;
    context.globalAlpha = 1;
  }

    // Layer 1: plankton -------------------------------------------------------------------------

  /** Specks that drift slowly upward with a slight sideways wobble, and twinkle. */
  #drawPlankton(seconds: number): void {
    const time: number = this.#sceneTime;

    for (let index = 0; index < JellyfishStream.#SPECK_COUNT; index += 1) {
      const rhythm: number = this.#speckRhythms[index] ?? 0;
      let row: number = (this.#speckRows[index] ?? 0) - (this.#speckSpeeds[index] ?? 0) * seconds;

      // A speck that drifts off the top comes back in at the bottom.
      if (row < -1) row = this.#rows + 1;
      this.#speckRows[index] = row;

      const column: number = Math.round((this.#speckColumns[index] ?? 0) + Math.sin(time * 0.4 + rhythm) * 0.7);
      const twinkle: number = 0.2 + 0.35 * (0.5 + 0.5 * Math.sin(time * 1.3 + rhythm * 3));
      const glyph: number = JellyfishStream.#PLANKTON_GLYPHS.charCodeAt(index % JellyfishStream.#PLANKTON_GLYPHS.length);

      this.#put(column, Math.round(row), glyph, index % JellyfishStream.#PLANKTON_PAINTS, twinkle, -100_000, false);
    }
  }

    // Layer 2: the jellyfish --------------------------------------------------------------------

  /** How near the viewer a jellyfish is, from 0 for the smallest to 1 for the largest. */
  #nearnessOf(jellyfish: number): number {
    const smallest: number = this.#smallestRadius();
    const range: number = this.#largestRadius() - smallest || 1;
    const nearness: number = ((this.#radii[jellyfish] ?? smallest) - smallest) / range;

    return Math.min(1, Math.max(0, nearness));
  }

  /**
   * How hard a bell is squeezing at a position from crown (0) to rim (1). The squeeze starts
   * at the crown and travels to the rim, which is what pushes a real jellyfish along.
   */
  #contractionAt(position: number, pulseTime: number): number {
    const wave: number = Math.sin((pulseTime / this.#currentPulsePeriod - position * 0.3) * Math.PI * 2);

    return wave > 0 ? wave * wave : 0;
  }

  /** Moves one jellyfish up the page: a surge while its bell squeezes, a coast in between. */
  #rise(jellyfish: number, seconds: number): void {
    if (seconds === 0) return;

    // They all climb at the same average pace. If each kept its own, the fast ones would catch
    // the slow ones up and the even spacing would be lost within a minute.
    const cruise: number = (JellyfishStream.#SLOWEST_SPEED + JellyfishStream.#FASTEST_SPEED) / 2;

    this.#currentPulsePeriod = this.#pulsePeriods[jellyfish] ?? 2;

    const thrust: number = this.#contractionAt(0.5, this.#sceneTime + (this.#rhythms[jellyfish] ?? 0));
    const rimVertical: number = (this.#rimVerticals[jellyfish] ?? 0) - cruise * (0.45 + 1.15 * thrust) * seconds;

    this.#rimVerticals[jellyfish] = rimVertical;

    // Once it is clear of the top it starts again from the bottom, as a new jellyfish in the
    // same lane. It is moved down by exactly one loop, which keeps its place in the queue.
    if (rimVertical < -this.#exitMargin()) {
      this.#createJellyfish(jellyfish);
      this.#rimVerticals[jellyfish] = rimVertical + this.#loopLength();
    }
  }

  /** Sets the three colours of one jellyfish from how far up the page it has climbed. */
  #tint(jellyfish: number): number {
    const climbed: number = 1 - (this.#rimVerticals[jellyfish] ?? 0) / Math.max(1, this.#height);
    const hue: number =
      (JellyfishStream.#STARTING_HUE + (this.#hueOffsets[jellyfish] ?? 0) + climbed * JellyfishStream.#HUE_TRAVEL + 720) % 360;
    const firstPaint: number = JellyfishStream.#FIXED_COLOURS.length + jellyfish * JellyfishStream.#PAINTS_PER_JELLYFISH;

    this.#palette[firstPaint] = `hsl(${hue.toFixed(0)} 78% 46%)`;
    this.#palette[firstPaint + 1] = `hsl(${hue.toFixed(0)} 96% 63%)`;
    this.#palette[firstPaint + 2] = `hsl(${((hue + 40) % 360).toFixed(0)} 58% 70%)`;

    return firstPaint;
  }

  #drawJellyfish(jellyfish: number): void {
    const time: number = this.#sceneTime;
    const rhythm: number = this.#rhythms[jellyfish] ?? 0;
    const radius: number = this.#radii[jellyfish] ?? 0;
    const nearness: number = this.#nearnessOf(jellyfish);
    const firstPaint: number = this.#tint(jellyfish);

    this.#currentRadius = radius;
    this.#currentHeight = radius * 0.78;
    this.#currentPulsePeriod = this.#pulsePeriods[jellyfish] ?? 2;
    this.#currentPulseTime = time + rhythm;
    this.#currentRimVertical = this.#rimVerticals[jellyfish] ?? 0;

    // A gentle side-to-side drift as it climbs.
    this.#currentHorizontal = (this.#laneHorizontals[jellyfish] ?? 0) + Math.sin(time * 0.35 + rhythm) * radius * 0.12;

    // Each jellyfish gets its own band of depth, so a near one is always wholly over a far one.
    const depth: number = nearness * 50_000 + jellyfish * 1000;
    const opacity: number = 0.5 + 0.5 * nearness;
    const spin: number = time * JellyfishStream.#SPIN_RADIANS_PER_SECOND + rhythm;

    this.#drawBell(firstPaint, depth, opacity, spin);
    this.#drawArms(firstPaint + 2, depth, opacity, spin);
    this.#drawTentacles(depth, opacity, spin);
  }

  /** The current bell's radius at a position from crown (0) to rim (1), in pixels. */
  #bellRadiusAt(position: number, pulseTime: number): number {
    const dome: number = Math.pow(Math.sin((position * Math.PI) / 2), 0.85);
    const tuck: number = position > 0.9 ? 1 - (position - 0.9) * 0.5 : 1;
    const squeeze: number = 1 - JellyfishStream.#SQUEEZE * this.#contractionAt(position, pulseTime) * position;

    return this.#currentRadius * dome * tuck * squeeze;
  }

  /** How far above its rim the current bell's surface is at a position from crown (0) to rim (1). */
  #bellHeightAt(position: number, pulseTime: number): number {
    const stretch: number = 1 + JellyfishStream.#STRETCH * this.#contractionAt(0, pulseTime);
    const dome: number = Math.cos((position * Math.PI) / 2) * stretch;
    const lip: number = position > 0.9 ? (position - 0.9) * 0.6 : 0;

    return this.#currentHeight * (dome - lip);
  }

  /**
   * Turns a point on the current jellyfish, given by its distance from the axis, its height
   * above the rim and its angle around the axis, into a place on screen seen from slightly
   * above. The result is left in the `#projected…` fields.
   */
  #project(radial: number, height: number, angle: number): void {
    const sideways: number = radial * Math.cos(angle);
    const towardViewer: number = radial * Math.sin(angle);

    this.#projectedHorizontal = this.#currentHorizontal + sideways;
    this.#projectedVertical =
      this.#currentRimVertical - height * Math.cos(JellyfishStream.#TILT) + towardViewer * Math.sin(JellyfishStream.#TILT);
    this.#projectedDepth = towardViewer * Math.cos(JellyfishStream.#TILT) + height * Math.sin(JellyfishStream.#TILT);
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
  #drawBell(firstPaint: number, depth: number, opacity: number, spin: number): void {
    const pulseTime: number = this.#currentPulseTime;
    const brightestGlyph: number = JellyfishStream.#GLYPH_RAMP.length - 1;

    // Enough samples that no cell between them is missed, and no more: small bells need fewer.
    const positionSteps: number = Math.max(10, Math.ceil((this.#currentRadius + this.#currentHeight) / (this.#cellHeight * 0.42)));
    const angleSteps: number = Math.max(40, Math.ceil((this.#currentRadius * Math.PI * 2) / (this.#cellWidth * 0.5)));
    const stepSize: number = 1 / positionSteps;

    for (let positionStep = 1; positionStep <= positionSteps; positionStep += 1) {
      const position: number = positionStep * stepSize;
      const radial: number = this.#bellRadiusAt(position, pulseTime);
      const height: number = this.#bellHeightAt(position, pulseTime);

      // The direction the surface faces here, from how the outline runs between two samples.
      const runOutward: number = radial - this.#bellRadiusAt(position - stepSize, pulseTime);
      const runUpward: number = height - this.#bellHeightAt(position - stepSize, pulseTime);
      const runLength: number = Math.hypot(runOutward, runUpward) || 1;
      const facingOutward: number = -runUpward / runLength;
      const facingUpward: number = runOutward / runLength;

      const isRim: boolean = position > JellyfishStream.#RIM_STARTS_AT;
      const scallopStrength: number = Math.pow(position, 8) * JellyfishStream.#SCALLOP_DEPTH;

      for (let angleStep = 0; angleStep < angleSteps; angleStep += 1) {
        // The angle on the jellyfish itself, which the stripes are fixed to, and the angle on
        // screen once the slow spin is added. That difference is what sweeps the stripes sideways.
        const materialAngle: number = (angleStep / angleSteps) * Math.PI * 2;
        const viewAngle: number = materialAngle + spin;
        const towardViewer: number = Math.sin(viewAngle);

        // The far side is hidden behind the near side, so skip most of it.
        if (towardViewer < -0.2) continue;

        const scallop: number = 1 + scallopStrength * Math.cos(JellyfishStream.#SCALLOP_COUNT * materialAngle);

        this.#project(radial * scallop, height, viewAngle);

        if (isRim) {
          this.#putProjected(this.#rimGlyph(viewAngle, angleStep), JellyfishStream.#RIM_PAINT, opacity, depth + 1, true);
          continue;
        }

        // Lit from the upper left, in front.
        const light: number =
          facingOutward * Math.cos(viewAngle) * -0.45 + facingUpward * 0.65 + facingOutward * towardViewer * 0.61;
        const brightness: number = 0.24 + 0.76 * Math.max(0, light);
        const rampIndex: number = Math.max(1, Math.min(brightestGlyph, Math.round(brightness * brightestGlyph)));

        const isStripe: boolean =
          position > 0.06 &&
          Math.abs(Math.sin((JellyfishStream.#STRIPE_COUNT / 2) * materialAngle)) < JellyfishStream.#STRIPE_WIDTH;

        let paint: number = firstPaint + (brightness > 0.55 ? 1 : 0);
        if (isStripe) paint = JellyfishStream.#STRIPE_PAINT;

        this.#putProjected(JellyfishStream.#GLYPH_RAMP.charCodeAt(rampIndex), paint, opacity, depth, brightness > 0.62);
      }
    }
  }

  /** Four frilly arms under the bell that twist as they hang, and bow outward in the middle. */
  #drawArms(paint: number, depth: number, opacity: number, spin: number): void {
    const time: number = this.#sceneTime;
    const length: number = this.#currentHeight * 1.25;
    const steps: number = Math.max(8, Math.ceil(length / (this.#cellHeight * 0.45)));
    const rimDrop: number = this.#bellHeightAt(1, this.#currentPulseTime);

    for (let arm = 0; arm < JellyfishStream.#ARM_COUNT; arm += 1) {
      const baseAngle: number = (arm / JellyfishStream.#ARM_COUNT) * Math.PI * 2 + spin;

      for (let step = 0; step <= steps; step += 1) {
        const share: number = step / steps;
        const angle: number = baseAngle + share * 2.6 + Math.sin(time * 0.8 + arm) * 0.35;
        const bow: number = this.#currentRadius * (0.07 + 0.2 * Math.sin(share * Math.PI));
        const height: number = rimDrop - share * length;

        // Three strands side by side, wavering, make the frill.
        for (let strand = -1; strand <= 1; strand += 1) {
          const frill: number = this.#currentRadius * 0.035 * (0.6 + 0.4 * Math.sin(share * 18 - time * 2.2 + arm));
          const ripple: number = 0.5 + 0.5 * Math.sin(share * 20 + strand * 1.7 + time * 1.5);

          this.#project(bow + strand * frill, height, angle);
          this.#putProjected(JellyfishStream.#GLYPH_RAMP.charCodeAt(14 + Math.floor(ripple * 18)), paint, opacity * 0.9, depth, false);
        }
      }
    }
  }

  /** Thin tentacles from the rim. Each part follows the rim's movement a little later than the part above. */
  #drawTentacles(depth: number, opacity: number, spin: number): void {
    const time: number = this.#sceneTime;
    const length: number = this.#currentHeight * 2.3;
    const steps: number = Math.max(8, Math.ceil(length / (this.#cellHeight * 0.6)));
    const vertical: number = "|".charCodeAt(0);
    const rising: number = "/".charCodeAt(0);
    const falling: number = "\\".charCodeAt(0);

    for (let tentacle = 0; tentacle < JellyfishStream.#TENTACLE_COUNT; tentacle += 1) {
      const angle: number = (tentacle / JellyfishStream.#TENTACLE_COUNT) * Math.PI * 2 + spin;
      let previousColumn: number | null = null;

      for (let step = 1; step <= steps; step += 1) {
        const share: number = step / steps;
        const delayedPulse: number = this.#currentPulseTime - share * 0.9;
        const sway: number = Math.sin(share * 5 - time * 1.4 + tentacle * 1.3) * this.#currentRadius * 0.05 * share;
        const radial: number = this.#bellRadiusAt(1, delayedPulse) * 0.9 * (1 - share * 0.25) + sway;
        const height: number = this.#bellHeightAt(1, delayedPulse) - share * length;

        this.#project(radial, height, angle);

        const column: number = Math.floor(this.#projectedHorizontal / this.#cellWidth);

        // The character leans the way the tentacle runs between this point and the one above.
        let glyph: number = vertical;
        if (previousColumn !== null && column > previousColumn) glyph = falling;
        if (previousColumn !== null && column < previousColumn) glyph = rising;

        this.#putProjected(glyph, JellyfishStream.#TENTACLE_PAINT, opacity * 0.85 * (1 - share * 0.6), depth - 1, false);

        previousColumn = column;
      }
    }
  }
}
