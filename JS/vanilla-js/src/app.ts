// Browser entry point. Each module imports its own stylesheet; base.css holds what they share.
import "./shared/base.css";

import * as aquarium from "./aquarium";
import * as charts from "./charts";
import * as counter from "./counter";
import * as motion from "./motion";
import type { Module } from "./shared/module";
import * as status from "./status";
import * as tasks from "./tasks";
import * as theme from "./theme";

/** Starts every module, then reveals the page once they all have something to show. */
class Page {
  /** How long the page stays hidden waiting for first data before it is shown anyway. */
  static readonly #REVEAL_TIMEOUT_MILLISECONDS = 400;

  /**
   * index.html keeps the page hidden until this resolves, so it appears once, complete,
   * instead of popping in card by card and value by value.
   */
  async start(): Promise<void> {
    const firstRenders = Promise.all([
      this.#startModule("aquarium", () => new aquarium.Background()),
      this.#startModule("theme", () => new theme.Toggle()),
      this.#startModule("counter", () => new counter.Card()),
      this.#startModule("status", () => new status.Card()),
      this.#startModule("tasks", () => new tasks.Card()),
      this.#startModule("motion", () => new motion.Card()),
      this.#startModule("charts", () => new charts.Card()),
    ]);
    const timeout = new Promise((resolve) => setTimeout(resolve, Page.#REVEAL_TIMEOUT_MILLISECONDS));

    await Promise.race([firstRenders, timeout]);

    delete document.documentElement.dataset.loading;
  }

  /** A module that fails is reported and skipped, so the rest of the page still works. */
  async #startModule(name: string, create: () => Module): Promise<void> {
    try {
      await create().ready;
    } catch (error) {
      console.error(`The "${name}" module failed to start:`, error);
    }
  }
}

await new Page().start();
