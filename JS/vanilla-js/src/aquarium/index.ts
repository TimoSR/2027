import "./styles.css";

import template from "./template.html" with { type: "text" };

import { query, references, type References } from "tsq";

import type { Module } from "../shared/module";
import { Preferences } from "../shared/preferences";
import { Template } from "../shared/template";
import { AsciiKoi } from "./ascii-koi";
import { ButterflyMeadow } from "./butterfly-meadow";
import { ButterflyStream } from "./butterfly-stream";
import { DeepSea } from "./deep-sea";
import { JellyfishStream } from "./jellyfish-stream";
import { KoiPond } from "./pond";
import { KoiPondTwo } from "./pond-two";
import type { Scene } from "./scene";

/** The backgrounds on offer. "none" leaves the page plain. */
type Style = "koi" | "koi-two" | "ascii-koi" | "deep-sea" | "jellyfish-stream" | "butterfly-meadow" | "butterfly-stream" | "none";

/** One entry in the picker: its name, and how to start it on a canvas. */
interface Choice {
  style: Style;
  label: string;
  start: ((canvas: HTMLCanvasElement) => Scene) | null;
}

const PARTS = {
  layer: HTMLDivElement,
  picker: HTMLDivElement,
  menu: HTMLUListElement,
  pickerButton: HTMLButtonElement,
  current: HTMLElement,
};

/** The animated background behind the page, and the corner menu that switches between styles. */
export class Background implements Module {
  static readonly #DEFAULT_STYLE: Style = "koi";

  /** To add a background, write a class that implements `Scene` and add a line here. */
  static readonly #CHOICES: readonly Choice[] = [
    { style: "koi", label: "Koi pond", start: (canvas) => new KoiPond(canvas) },
    { style: "koi-two", label: "Koi pond 2", start: (canvas) => new KoiPondTwo(canvas) },
    { style: "ascii-koi", label: "Koi pond, ASCII", start: (canvas) => new AsciiKoi(canvas) },
    { style: "deep-sea", label: "Deep sea", start: (canvas) => new DeepSea(canvas) },
    { style: "jellyfish-stream", label: "Jellyfish stream", start: (canvas) => new JellyfishStream(canvas) },
    { style: "butterfly-meadow", label: "Butterfly meadow", start: (canvas) => new ButterflyMeadow(canvas) },
    { style: "butterfly-stream", label: "Butterfly stream", start: (canvas) => new ButterflyStream(canvas) },
    { style: "none", label: "None", start: null },
  ];

  readonly ready: Promise<void> = Promise.resolve();
  readonly #view: References<typeof PARTS>;
  readonly #preferences = new Preferences();
  #scene: Scene | null = null;
  #isOpen = false;

  constructor() {
    this.#view = references(new Template(template).mountAt("aquarium"), PARTS);
    this.#buildMenu();

    query(this.#view.pickerButton).on("click", () => this.#setOpen(!this.#isOpen));
    query(this.#view.menu).on("click", "button", (_event, option) => this.#choose(option));
    query(this.#view.picker).on("keydown", (event) => this.#handleKey(event));

    // A press anywhere outside the picker closes the menu.
    document.addEventListener("pointerdown", (event) => {
      const isInside = event.target instanceof Node && this.#view.picker.contains(event.target);

      if (!isInside) this.#setOpen(false);
    });

    this.#show(this.#rememberedStyle());
  }

  static #isStyle(value: string | null): value is Style {
    for (const choice of Background.#CHOICES) {
      if (choice.style === value) return true;
    }

    return false;
  }

  #rememberedStyle(): Style {
    const remembered = this.#preferences.read("background");

    return Background.#isStyle(remembered) ? remembered : Background.#DEFAULT_STYLE;
  }

  #buildMenu(): void {
    for (const choice of Background.#CHOICES) {
      const item = document.createElement("li");
      const option = document.createElement("button");

      item.setAttribute("role", "none");
      option.type = "button";
      option.className = "background-option";
      option.dataset.style = choice.style;
      option.setAttribute("role", "menuitemradio");
      option.textContent = choice.label;

      item.append(option);
      this.#view.menu.append(item);
    }
  }

  /** Stops the running scene and starts the chosen one on a fresh canvas. */
  #show(style: Style): void {
    const choice = Background.#CHOICES.find((candidate) => candidate.style === style);
    if (choice === undefined) return;

    this.#scene?.stop();
    this.#scene = null;
    this.#view.layer.replaceChildren();

    if (choice.start !== null) {
      // A new canvas each time: a canvas keeps its drawing state, and one scene's settings
      // should never leak into the next.
      const canvas = document.createElement("canvas");

      canvas.className = `aquarium aquarium-${style}`;
      this.#view.layer.append(canvas);
      this.#scene = choice.start(canvas);
    }

    // The stylesheet uses this to adjust the page to the background behind it.
    document.documentElement.dataset.background = style;
    this.#view.current.textContent = choice.label;

    query(this.#view.menu)
      .find("button")
      .each((option) => option.setAttribute("aria-checked", String(option.dataset.style === style)));
  }

  #choose(option: HTMLButtonElement): void {
    const style = option.dataset.style ?? null;
    if (!Background.#isStyle(style)) return;

    this.#show(style);
    this.#preferences.write("background", style);
    this.#setOpen(false);
    this.#view.pickerButton.focus();
  }

  #setOpen(isOpen: boolean): void {
    this.#isOpen = isOpen;
    this.#view.menu.hidden = !isOpen;
    this.#view.pickerButton.setAttribute("aria-expanded", String(isOpen));

    // Opening moves focus to the background in use, so the arrow keys start from there.
    if (isOpen) query(this.#view.menu).find('button[aria-checked="true"]').focus();
  }

  /** Escape closes the menu; the up and down arrows move between its options. */
  #handleKey(event: KeyboardEvent): void {
    if (!this.#isOpen) return;

    if (event.key === "Escape") {
      this.#setOpen(false);
      this.#view.pickerButton.focus();
      return;
    }

    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (step === 0) return;

    event.preventDefault();

    const options = query(this.#view.menu).find("button").toArray();
    const focused = options.findIndex((option) => option === document.activeElement);
    const next = (focused + step + options.length) % options.length;

    options[next]?.focus();
  }
}
