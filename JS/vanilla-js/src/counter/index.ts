import "./styles.css";

import template from "./template.html" with { type: "text" };

import { query, references, type References } from "tsq";

import type { Module } from "../shared/module";
import { Motion } from "../shared/motion";
import { Preferences } from "../shared/preferences";
import { Template } from "../shared/template";

const PARTS = {
  controls: HTMLDivElement,
  output: HTMLOutputElement,
  incrementButton: HTMLButtonElement,
  decrementButton: HTMLButtonElement,
  resetButton: HTMLButtonElement,
};

/** The counter card: buttons, arrow keys, and a count that survives reloads. */
export class Card implements Module {
  static readonly #SHIFT_STEP = 10;

  /** The most characters the count can have and still fit at headline size. */
  static readonly #HEADLINE_LENGTH = 5;

  readonly ready: Promise<void> = Promise.resolve();
  readonly #preferences = new Preferences();
  readonly #view: References<typeof PARTS>;
  #count: number;

  constructor() {
    this.#view = references(new Template(template).mountAt("counter"), PARTS);
    this.#count = this.#readStoredCount();

    query(this.#view.incrementButton).on("click", (event) => this.#step(Card.#stepSize(event)));
    query(this.#view.decrementButton).on("click", (event) => this.#step(-Card.#stepSize(event)));
    query(this.#view.resetButton).on("click", () => this.#reset());
    query(this.#view.controls).on("keydown", (event) => this.#handleKey(event));

    this.#render();
  }

  /** One step normally, ten while Shift is held. */
  static #stepSize(event: MouseEvent | KeyboardEvent): number {
    return event.shiftKey ? Card.#SHIFT_STEP : 1;
  }

  #readStoredCount(): number {
    const storedCount = Number.parseInt(this.#preferences.read("count") ?? "", 10);

    return Number.isSafeInteger(storedCount) ? storedCount : 0;
  }

  #render(): void {
    const text = this.#count.toLocaleString();

    this.#view.output.textContent = text;
    this.#view.output.classList.toggle("is-long", text.length > Card.#HEADLINE_LENGTH);
    this.#view.resetButton.hidden = this.#count === 0;
  }

  #setCount(nextCount: number): void {
    if (!Number.isSafeInteger(nextCount) || nextCount === this.#count) return;

    this.#count = nextCount;
    this.#preferences.write("count", String(nextCount));
    this.#render();

    this.#view.output.animate([{ transform: "scale(1.18)" }, { transform: "scale(1)" }], {
      duration: Motion.duration(160),
      easing: "ease-out",
    });
  }

  #step(amount: number): void {
    this.#setCount(this.#count + amount);
  }

  #reset(): void {
    this.#setCount(0);
    this.#view.incrementButton.focus();
  }

  #handleKey(event: KeyboardEvent): void {
    if (event.key === "ArrowUp") {
      event.preventDefault();
      this.#step(Card.#stepSize(event));
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      this.#step(-Card.#stepSize(event));
    }
  }
}
