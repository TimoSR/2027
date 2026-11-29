import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { afterAll, beforeAll, beforeEach } from "bun:test";

/**
 * Gives the tests in the calling file a browser-like `document`, emptied before each test.
 * The globals are removed again afterwards so they cannot leak into server-side test files.
 */
export function useDom(): void {
  beforeAll(() => {
    GlobalRegistrator.register();
  });

  beforeEach(() => {
    document.body.replaceChildren();
  });

  afterAll(async () => {
    await GlobalRegistrator.unregister();
  });
}

/** Replaces the page body with the given markup. */
export function setBody(markup: string): void {
  document.body.innerHTML = markup;
}
