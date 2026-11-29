import "./styles.css";

import template from "./template.html" with { type: "text" };

import { query, references, type References } from "tsq";

import type { Module } from "../shared/module";
import { Template } from "../shared/template";
import { Columns } from "./columns";
import { Line } from "./line";
import { SampleData } from "./scale";

const PARTS = {
  shuffleButton: HTMLButtonElement,
  columns: HTMLElement,
  line: HTMLElement,
};

/** The two example charts, and the button that gives them new sample data. */
export class Card implements Module {
  readonly ready: Promise<void> = Promise.resolve();
  readonly #view: References<typeof PARTS>;
  readonly #columns: Columns;
  readonly #line: Line;

  constructor() {
    this.#view = references(new Template(template).mountAt("charts"), PARTS);
    this.#columns = new Columns(this.#view.columns);
    this.#line = new Line(this.#view.line);

    query(this.#view.shuffleButton).on("click", () => this.#showSampleData());

    this.#showSampleData();
  }

  #showSampleData(): void {
    this.#columns.show(SampleData.weekdays());
    this.#line.show(SampleData.months());
  }
}
