/**
 * Turns trusted markup into DOM nodes without attaching them to the page. Scripts in the markup
 * do not run. Never pass text that came from a user: use `Selection.text` or `append` for that.
 */
export function parse(markup: string): DocumentFragment {
  const template = document.createElement("template");
  template.innerHTML = markup;

  return template.content;
}

/** Resolves once the document has been parsed. Resolves immediately if that already happened. */
export function ready(): Promise<void> {
  if (document.readyState !== "loading") return Promise.resolve();

  return new Promise((resolve) => {
    document.addEventListener("DOMContentLoaded", () => resolve(), {
      once: true,
    });
  });
}
