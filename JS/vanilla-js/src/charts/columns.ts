import { animate } from "animejs";
import { query } from "tsq";

import { Motion } from "../shared/motion";
import { Frame } from "./frame";
import { Summary, ValueAxis, type Datum } from "./scale";

/** A column chart whose columns grow and shrink, one after another, when the data changes. */
export class Columns {
  static readonly #MAXIMUM_COLUMN_WIDTH = 24;
  static readonly #CORNER_RADIUS = 4;
  static readonly #CLIP_ID = "chart-columns-clip";
  static readonly #COLUMN_DELAY_MILLISECONDS = 45;

  readonly #frame: Frame;
  readonly #columns: SVGRectElement[] = [];
  #data: readonly Datum[] = [];

  /** The vertical position of the top of each column, in the same order as the data. */
  #tops: number[] = [];

  constructor(figure: Element) {
    this.#frame = new Frame(figure);
    this.#clipAtBaseline();

    const marks = query(this.#frame.marks);

    marks.on("pointerover", "g", (_event, band) => this.#activate(band));
    marks.on("focusin", "g", (_event, band) => this.#activate(band));
    marks.on("pointerleave", () => this.#deactivate());
    marks.on("focusout", () => this.#deactivate());
  }

  /** Draws the data. The first call builds the columns; later calls animate to the new values. */
  show(data: readonly Datum[]): void {
    const plot = Frame.PLOT;
    const valueAxis = new ValueAxis(data, plot);

    if (this.#columns.length !== data.length) this.#build(data);

    this.#data = data;
    this.#tops = data.map((datum) => valueAxis.positionOf(datum.value));

    this.#frame.drawValueAxis(valueAxis);
    this.#frame.fillTable("Day", "Visits", data);
    this.#frame.showHeadline(Summary.total(data));

    // Each column gets the same animation, started a little later than the one before it.
    for (const [index, column] of this.#columns.entries()) {
      const datum = data[index];
      const top = this.#tops[index] ?? plot.bottom;

      if (datum !== undefined) column.parentElement?.setAttribute("aria-label", `${datum.label}: ${datum.value}`);

      animate(column, {
        y: top,
        height: plot.bottom - top + Columns.#CORNER_RADIUS,
        duration: Motion.duration(700),
        delay: Motion.duration(index * Columns.#COLUMN_DELAY_MILLISECONDS),
        ease: "outExpo",
      });
    }
  }

  /**
   * Columns are drawn slightly past the baseline and clipped there, which keeps the bottom
   * corners square while the top corners stay rounded.
   */
  #clipAtBaseline(): void {
    const plot = Frame.PLOT;
    const clip = Frame.createElement("clipPath", { id: Columns.#CLIP_ID });

    clip.append(
      Frame.createElement("rect", { x: plot.left, y: 0, width: plot.right - plot.left, height: plot.bottom }),
    );

    this.#frame.svg.prepend(clip);
    this.#frame.marks.setAttribute("clip-path", `url(#${Columns.#CLIP_ID})`);
  }

  #build(data: readonly Datum[]): void {
    const plot = Frame.PLOT;
    const bandWidth = (plot.right - plot.left) / data.length;
    const columnWidth = Math.min(Columns.#MAXIMUM_COLUMN_WIDTH, bandWidth - 2);

    this.#frame.marks.replaceChildren();
    this.#frame.clearCategoryLabels();
    this.#columns.length = 0;

    for (const [index, datum] of data.entries()) {
      const bandLeft = plot.left + index * bandWidth;
      const center = bandLeft + bandWidth / 2;

      // The whole band is the hover and focus target, not just the painted column.
      const band = Frame.createElement("g", { class: "chart-band", tabindex: 0, role: "img", "data-index": index });
      const hitArea = Frame.createElement("rect", {
        class: "chart-hit",
        x: bandLeft,
        y: plot.top,
        width: bandWidth,
        height: plot.bottom - plot.top,
      });
      const column = Frame.createElement("rect", {
        class: "chart-column",
        x: center - columnWidth / 2,
        y: plot.bottom,
        width: columnWidth,
        height: Columns.#CORNER_RADIUS,
        rx: Columns.#CORNER_RADIUS,
      });

      band.append(hitArea, column);
      this.#frame.marks.append(band);
      this.#columns.push(column);

      this.#frame.addCategoryLabel(center, datum.label);
    }
  }

  #activate(band: SVGGElement): void {
    const index = Number(band.dataset.index);
    const datum = this.#data[index];
    const column = this.#columns[index];
    const top = this.#tops[index];

    if (datum === undefined || column === undefined || top === undefined) return;

    this.#deactivate();
    band.classList.add("is-active");

    const center = Number(column.getAttribute("x")) + Number(column.getAttribute("width")) / 2;

    this.#frame.showTooltip(center, top, datum);
  }

  #deactivate(): void {
    query(this.#frame.marks).find(".is-active").removeClass("is-active");
    this.#frame.hideTooltip();
  }
}
