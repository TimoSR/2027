import { animate, svg, type JSAnimation } from "animejs";
import { query } from "tsq";

import { Motion } from "../shared/motion";
import { Frame } from "./frame";
import { Path, Summary, Transition, ValueAxis, type Datum, type Point } from "./scale";

/** A line chart that draws itself in, then glides to new values when the data changes. */
export class Line {
  /** Room kept clear on the right for the end marker and its value. */
  static readonly #END_PADDING = 10;

  readonly #frame: Frame;
  readonly #area = Frame.createElement("path", { class: "chart-area" });
  readonly #line = Frame.createElement("path", { class: "chart-line" });
  readonly #endDot = Frame.createElement("circle", { class: "chart-dot", r: 5 });
  readonly #endLabel = Frame.createElement("text", { class: "chart-value", "text-anchor": "end" });
  readonly #focusDot = Frame.createElement("circle", { class: "chart-dot", r: 5 });
  readonly #crosshair = Frame.createElement("line", {
    class: "chart-crosshair",
    y1: Frame.PLOT.top,
    y2: Frame.PLOT.bottom,
  });

  #data: readonly Datum[] = [];
  /** The number shown beside the end of the line. */
  #endValue = 0;

  /** The running transition between two sets of data, so a new one can take over from it. */
  #transition: JSAnimation | null = null;
  #points: Point[] = [];
  #activeIndex: number | null = null;

  constructor(figure: Element) {
    this.#frame = new Frame(figure);
    this.#frame.marks.append(this.#area, this.#line, this.#crosshair, this.#endDot, this.#focusDot, this.#endLabel);
    this.#setActive(null);

    const plot = query(this.#frame.svg);

    plot.on("pointermove", (event) => this.#setActive(this.#nearestIndex(event.clientX)));
    plot.on("pointerleave", () => this.#setActive(null));
    plot.on("focus", () => this.#setActive(this.#data.length - 1));
    plot.on("blur", () => this.#setActive(null));
    plot.on("keydown", (event) => this.#handleKey(event));
  }

  /** Draws the data. The first call draws the line in; later calls animate to the new values. */
  show(data: readonly Datum[]): void {
    const isFirst = this.#data.length === 0;
    const valueAxis = new ValueAxis(data, Frame.PLOT);
    const nextHeights = data.map((datum) => valueAxis.positionOf(datum.value));
    const nextEndValue = data.at(-1)?.value ?? 0;

    // Where the line is right now, which may be part-way through an earlier transition.
    const previousHeights = this.#points.map((point) => point.vertical);
    const previousEndValue = this.#endValue;

    this.#transition?.pause();
    this.#data = data;
    this.#setActive(null);

    this.#frame.drawValueAxis(valueAxis);
    this.#frame.fillTable("Month", "Sign-ups", data);
    this.#frame.showHeadline(Summary.total(data));
    this.#frame.svg.setAttribute(
      "aria-label",
      `Sign-ups per month, ${data.length} months. Use the arrow keys to read values.`,
    );

    if (isFirst) {
      this.#drawCategoryLabels(data);
      this.#render(nextHeights, nextEndValue);
      this.#drawIn();
      return;
    }

    // The transition moves positions on screen, not data values. The axis has already changed
    // scale, so an old value drawn against the new scale could land far outside the plot; a
    // position between two points inside the plot is always inside it too.
    const tween = { progress: 0 };

    this.#transition = animate(tween, {
      progress: 1,
      duration: Motion.duration(800),
      ease: "inOutCubic",
      onUpdate: () => {
        const heights = Transition.between(previousHeights, nextHeights, tween.progress);
        const endValue = previousEndValue + (nextEndValue - previousEndValue) * tween.progress;

        this.#render(heights, endValue);
      },
    });
  }

  /** The line draws itself from left to right, and the area fades in underneath it. */
  #drawIn(): void {
    animate(svg.createDrawable(this.#line), {
      draw: ["0 0", "0 1"],
      duration: Motion.duration(1100),
      ease: "inOutQuad",
    });

    animate([this.#area, this.#endDot, this.#endLabel], {
      opacity: [0, 1],
      duration: Motion.duration(500),
      delay: Motion.duration(800),
    });
  }

  /** The horizontal distance between neighbouring points. */
  #spacing(pointCount: number): number {
    const plot = Frame.PLOT;

    return (plot.right - Line.#END_PADDING - plot.left) / Math.max(1, pointCount - 1);
  }

  /** Draws the line through the given vertical positions, and labels its end with `endValue`. */
  #render(heights: readonly number[], endValue: number): void {
    const plot = Frame.PLOT;
    const spacing = this.#spacing(heights.length);

    this.#endValue = endValue;
    this.#points = heights.map((vertical, index) => ({
      horizontal: plot.left + index * spacing,
      vertical,
    }));

    this.#line.setAttribute("d", Path.line(this.#points));
    this.#area.setAttribute("d", Path.area(this.#points, plot.bottom));

    const end = this.#points.at(-1);
    if (end === undefined) return;

    this.#endDot.setAttribute("cx", String(end.horizontal));
    this.#endDot.setAttribute("cy", String(end.vertical));
    this.#endLabel.setAttribute("x", String(end.horizontal + 4));
    this.#endLabel.setAttribute("y", String(Math.max(plot.top - 8, end.vertical - 11)));
    this.#endLabel.textContent = Math.round(endValue).toLocaleString();
  }

  #drawCategoryLabels(data: readonly Datum[]): void {
    const spacing = this.#spacing(data.length);

    this.#frame.clearCategoryLabels();

    // Every other month, so the labels never touch.
    for (const [index, datum] of data.entries()) {
      if (index % 2 === 0) this.#frame.addCategoryLabel(Frame.PLOT.left + index * spacing, datum.label);
    }
  }

  /** The data position closest to a horizontal pointer position, so nobody has to hit the line. */
  #nearestIndex(clientX: number): number | null {
    const bounds = this.#frame.svg.getBoundingClientRect();
    if (bounds.width === 0 || this.#points.length === 0) return null;

    const pointerPosition = ((clientX - bounds.left) / bounds.width) * Frame.WIDTH;
    let nearest = 0;

    for (const [index, point] of this.#points.entries()) {
      const best = this.#points[nearest];
      const isCloser =
        best !== undefined &&
        Math.abs(point.horizontal - pointerPosition) < Math.abs(best.horizontal - pointerPosition);

      if (isCloser) nearest = index;
    }

    return nearest;
  }

  /** Arrow keys walk the crosshair along the line, so the values are reachable without a mouse. */
  #handleKey(event: KeyboardEvent): void {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;

    event.preventDefault();

    const lastIndex = this.#data.length - 1;
    const current = this.#activeIndex ?? lastIndex;

    this.#setActive(Math.min(lastIndex, Math.max(0, current + step)));
  }

  /** Moves the crosshair, marker and tooltip to one data position, or hides them for `null`. */
  #setActive(index: number | null): void {
    const point = index === null ? undefined : this.#points[index];
    const datum = index === null ? undefined : this.#data[index];

    this.#activeIndex = point === undefined ? null : index;

    if (point === undefined || datum === undefined) {
      this.#crosshair.setAttribute("visibility", "hidden");
      this.#focusDot.setAttribute("visibility", "hidden");
      this.#frame.hideTooltip();
      return;
    }

    this.#crosshair.setAttribute("x1", String(point.horizontal));
    this.#crosshair.setAttribute("x2", String(point.horizontal));
    this.#crosshair.setAttribute("visibility", "visible");
    this.#focusDot.setAttribute("cx", String(point.horizontal));
    this.#focusDot.setAttribute("cy", String(point.vertical));
    this.#focusDot.setAttribute("visibility", "visible");

    this.#frame.showTooltip(point.horizontal, point.vertical, datum);
  }
}
