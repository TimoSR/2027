import "./styles.css";

import template from "./template.html" with { type: "text" };

import { animate, spring, stagger, type EasingParam } from "animejs";
import { query, references, type References } from "tsq";

import type { Module } from "../shared/module";
import { Motion } from "../shared/motion";
import { Template } from "../shared/template";

interface Easing {
  name: string;
  ease: EasingParam;
}

const PARTS = {
  rippleButton: HTMLButtonElement,
  dotGrid: HTMLDivElement,
  raceButton: HTMLButtonElement,
  tracks: HTMLUListElement,
};

/** The anime.js examples: a staggered ripple across a grid, and an easing comparison. */
export class Card implements Module {
  static readonly #DOT_COLUMNS = 13;
  static readonly #DOT_ROWS = 5;
  static readonly #CENTER_DOT = Math.floor((Card.#DOT_COLUMNS * Card.#DOT_ROWS) / 2);

  static readonly #EASINGS: readonly Easing[] = [
    { name: "linear", ease: "linear" },
    { name: "inOutCubic", ease: "inOutCubic" },
    { name: "outBounce", ease: "outBounce" },
    // Damped so it overshoots each end by about half a dot: enough to read as a spring, not a miss.
    { name: "spring", ease: spring({ stiffness: 120, damping: 16 }) },
  ];

  readonly ready: Promise<void> = Promise.resolve();
  readonly #view: References<typeof PARTS>;
  readonly #dots: HTMLSpanElement[];

  /** The moving dots of the easing comparison, in the same order as the easings. */
  readonly #runners: HTMLSpanElement[];
  #isAtEnd = false;

  constructor() {
    this.#view = references(new Template(template).mountAt("motion"), PARTS);
    this.#dots = this.#createDots();
    this.#runners = this.#createTracks();

    query(this.#view.dotGrid).on("pointerdown", "span", (_event, dot) => this.#ripple(Number(dot.dataset.index)));
    query(this.#view.rippleButton).on("click", () => this.#ripple(Card.#CENTER_DOT));
    query(this.#view.raceButton).on("click", () => this.#race());

    this.#ripple(Card.#CENTER_DOT);
  }

  #createDots(): HTMLSpanElement[] {
    const dots: HTMLSpanElement[] = [];

    for (let index = 0; index < Card.#DOT_COLUMNS * Card.#DOT_ROWS; index += 1) {
      const dot = document.createElement("span");

      dot.className = "dot";
      dot.dataset.index = String(index);
      dots.push(dot);
    }

    // The stylesheet lays the grid out from this, so the grid and the stagger always agree.
    this.#view.dotGrid.style.setProperty("--dot-columns", String(Card.#DOT_COLUMNS));
    this.#view.dotGrid.append(...dots);

    return dots;
  }

  /** Builds one labelled track per easing, and returns the dots that move along them. */
  #createTracks(): HTMLSpanElement[] {
    const runners: HTMLSpanElement[] = [];

    for (const easing of Card.#EASINGS) {
      const row = document.createElement("li");
      const name = document.createElement("span");
      const track = document.createElement("div");
      const runner = document.createElement("span");

      row.className = "track-row";
      name.className = "track-name";
      track.className = "track";
      runner.className = "runner";
      name.textContent = easing.name;

      track.append(runner);
      row.append(name, track);
      this.#view.tracks.append(row);
      runners.push(runner);
    }

    return runners;
  }

  /** Stagger: every dot plays the same animation, delayed by its distance from the origin dot. */
  #ripple(originIndex: number): void {
    animate(this.#dots, {
      scale: [
        { to: 2.4, duration: Motion.duration(160), ease: "outQuad" },
        { to: 1, duration: Motion.duration(520), ease: "inOutQuad" },
      ],
      opacity: [
        { to: 0.45, duration: Motion.duration(160) },
        { to: 1, duration: Motion.duration(520) },
      ],
      delay: stagger(Motion.duration(45), {
        grid: [Card.#DOT_COLUMNS, Card.#DOT_ROWS],
        from: originIndex,
      }),
    });
  }

  /** Easing: the same move, to the far end of the track and back, under four different curves. */
  #race(): void {
    this.#isAtEnd = !this.#isAtEnd;
    this.#view.raceButton.textContent = this.#isAtEnd ? "Back" : "Play";

    for (const [index, runner] of this.#runners.entries()) {
      const track = runner.parentElement;
      const easing = Card.#EASINGS[index];
      if (track === null || easing === undefined) continue;

      animate(runner, {
        x: this.#isAtEnd ? track.clientWidth - runner.offsetWidth : 0,
        duration: Motion.duration(1100),
        ease: easing.ease,
      });
    }
  }
}
