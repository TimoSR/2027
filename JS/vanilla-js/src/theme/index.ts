import "./styles.css";

import template from "./template.html" with { type: "text" };

import { query, references, type References } from "tsq";

import type { Module } from "../shared/module";
import { Preferences } from "../shared/preferences";
import { Template } from "../shared/template";

type Theme = "light" | "dark";

const PARTS = {
  toggleButton: HTMLButtonElement,
};

/** The light and dark theme switch. The initial theme is set by the inline script in index.html. */
export class Toggle implements Module {
  readonly ready: Promise<void> = Promise.resolve();
  readonly #root = document.documentElement;
  readonly #preferences = new Preferences();
  readonly #view: References<typeof PARTS>;

  constructor() {
    this.#view = references(new Template(template).mountAt("theme"), PARTS);
    this.#apply(this.#current());

    query(this.#view.toggleButton).on("click", () => this.#switch());

    // Follow the operating system until the visitor picks a theme themselves.
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (event) => {
      if (this.#preferences.read("theme") === null) {
        this.#apply(event.matches ? "dark" : "light");
      }
    });
  }

  #current(): Theme {
    return this.#root.dataset.theme === "dark" ? "dark" : "light";
  }

  #apply(theme: Theme): void {
    const otherTheme: Theme = theme === "dark" ? "light" : "dark";

    this.#root.dataset.theme = theme;
    // The visible text is the accessible name too, so voice control can target what is on screen.
    this.#view.toggleButton.textContent = otherTheme === "dark" ? "Dark mode" : "Light mode";
  }

  #switch(): void {
    const nextTheme: Theme = this.#current() === "dark" ? "light" : "dark";

    this.#apply(nextTheme);
    this.#preferences.write("theme", nextTheme);
  }
}
