import type { HTMLBundle } from "bun";

/** The `data-mount` placeholders in index.html, one per module. */
export type MountPoint = "aquarium" | "theme" | "counter" | "status" | "tasks" | "motion" | "charts";

/**
 * The markup of one module, from its template.html.
 *
 * Templates are imported `with { type: "text" }`, which makes them plain strings at runtime.
 * TypeScript cannot see that attribute, so it types every .html import as Bun's server-side
 * `HTMLBundle`. The constructor's check is what actually narrows it, and it catches a
 * forgotten attribute.
 */
export class Template {
  readonly #markup: string;

  constructor(markup: string | HTMLBundle) {
    if (typeof markup !== "string") {
      throw new Error('Import template.html with { type: "text" } so it arrives as a string');
    }

    this.#markup = markup;
  }

  /** Swaps a placeholder in index.html for this markup, and returns the top-level elements it inserted. */
  mountAt(mountPoint: MountPoint): Element[] {
    const placeholder = document.querySelector(`[data-mount="${mountPoint}"]`);

    if (placeholder === null) {
      throw new Error(`index.html has no data-mount="${mountPoint}" placeholder`);
    }

    const holder = document.createElement("template");
    holder.innerHTML = this.#markup;

    const inserted = [...holder.content.children];
    placeholder.replaceWith(holder.content);

    return inserted;
  }
}
