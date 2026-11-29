import { animate } from "animejs";
import { references, type References } from "tsq";

import { Motion } from "../shared/motion";

import type { Datum, ValueAxis } from "./scale";

const PARTS = {
  svg: SVGSVGElement,
  grid: SVGGElement,
  marks: SVGGElement,
  axis: SVGGElement,
  headline: HTMLElement,
  tooltip: HTMLDivElement,
  tooltipValue: HTMLElement,
  tooltipLabel: HTMLSpanElement,
  table: HTMLTableElement,
};

/** What both charts share: the drawing area, the value axis, the tooltip and the data table. */
export class Frame {
  /** Size of every chart in SVG units. The SVG scales to its container. */
  static readonly WIDTH = 360;
  static readonly HEIGHT = 200;

  /** The plot area, inside the margins that hold the axis labels. */
  static readonly PLOT = { left: 34, right: Frame.WIDTH - 14, top: 22, bottom: Frame.HEIGHT - 26 };

  static readonly #SVG_NAMESPACE = "http://www.w3.org/2000/svg";

  readonly #parts: References<typeof PARTS>;

  /** The number the headline currently shows, so the next one can count on from it. */
  #headlineValue = 0;

  /** Finds the parts of one chart inside its `<figure data-scope>`. */
  constructor(figure: Element) {
    this.#parts = references(figure, PARTS);
  }

  /** The SVG element itself, for pointer and keyboard events. */
  get svg(): SVGSVGElement {
    return this.#parts.svg;
  }

  /** The group the chart draws its bars, lines and markers into. */
  get marks(): SVGGElement {
    return this.#parts.marks;
  }

  /** Creates an SVG element with the given attributes. */
  static createElement<Tag extends keyof SVGElementTagNameMap>(
    tag: Tag,
    attributes: Record<string, string | number> = {},
  ): SVGElementTagNameMap[Tag] {
    const element = document.createElementNS(Frame.#SVG_NAMESPACE, tag);

    for (const [name, value] of Object.entries(attributes)) {
      element.setAttribute(name, String(value));
    }

    return element;
  }

  /** Counts the headline number above the chart up or down to a new value. */
  showHeadline(value: number): void {
    const tween = { value: this.#headlineValue };

    this.#headlineValue = value;

    animate(tween, {
      value,
      duration: Motion.duration(700),
      ease: "outExpo",
      onUpdate: () => {
        this.#parts.headline.textContent = Math.round(tween.value).toLocaleString();
      },
    });

    // Set straight away as well, so the right number is there even if no animation frame runs.
    if (Motion.duration(700) === 0) this.#parts.headline.textContent = value.toLocaleString();
  }

  /** Redraws the horizontal gridlines and their value labels. */
  drawValueAxis(valueAxis: ValueAxis): void {
    this.#parts.grid.replaceChildren();

    for (const tick of valueAxis.ticks) {
      const tickPosition = valueAxis.positionOf(tick);

      const label = Frame.createElement("text", {
        class: "chart-tick",
        x: Frame.PLOT.left - 8,
        y: tickPosition + 3.5,
        "text-anchor": "end",
      });
      const gridline = Frame.createElement("line", {
        class: tick === 0 ? "chart-baseline" : "chart-gridline",
        x1: Frame.PLOT.left,
        x2: Frame.PLOT.right,
        y1: tickPosition,
        y2: tickPosition,
      });

      label.textContent = tick.toLocaleString();
      this.#parts.grid.append(gridline, label);
    }
  }

  clearCategoryLabels(): void {
    this.#parts.axis.replaceChildren();
  }

  /** Adds a category label under the plot, centred on `center`. */
  addCategoryLabel(center: number, text: string): void {
    const label = Frame.createElement("text", {
      class: "chart-tick",
      x: center,
      y: Frame.PLOT.bottom + 16,
      "text-anchor": "middle",
    });

    label.textContent = text;
    this.#parts.axis.append(label);
  }

  /** Shows the tooltip above a point given in SVG units. The value leads; the label follows. */
  showTooltip(horizontal: number, vertical: number, datum: Datum): void {
    this.#parts.tooltipValue.textContent = datum.value.toLocaleString();
    this.#parts.tooltipLabel.textContent = datum.label;

    this.#parts.tooltip.style.left = `${(horizontal / Frame.WIDTH) * 100}%`;
    this.#parts.tooltip.style.top = `${(vertical / Frame.HEIGHT) * 100}%`;
    this.#parts.tooltip.hidden = false;
  }

  hideTooltip(): void {
    this.#parts.tooltip.hidden = true;
  }

  /** Rewrites the table that gives the same numbers without needing to hover. */
  fillTable(categoryHeading: string, valueHeading: string, data: readonly Datum[]): void {
    const table = this.#parts.table;
    const head = table.createTHead();
    const body = table.tBodies[0] ?? table.createTBody();

    head.replaceChildren();
    body.replaceChildren();

    const headRow = head.insertRow();

    for (const heading of [categoryHeading, valueHeading]) {
      const cell = document.createElement("th");

      cell.scope = "col";
      cell.textContent = heading;
      headRow.append(cell);
    }

    for (const datum of data) {
      const row = body.insertRow();

      row.insertCell().textContent = datum.label;
      row.insertCell().textContent = datum.value.toLocaleString();
    }
  }
}
