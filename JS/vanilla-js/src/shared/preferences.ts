/** Every key the app keeps in localStorage. The inline script in index.html also reads "theme". */
export type Key = "theme" | "count" | "background" | "butterflyTweaks";

/** Small values remembered between visits. Never throws: remembering is optional. */
export class Preferences {
  readonly #storage: Storage | null;

  constructor() {
    this.#storage = Preferences.#openStorage();
  }

  read(key: Key): string | null {
    try {
      return this.#storage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }

  write(key: Key, value: string): void {
    try {
      this.#storage?.setItem(key, value);
    } catch {
      // The value is simply not remembered.
    }
  }

  /** Some private browsing modes throw on the mere mention of localStorage. */
  static #openStorage(): Storage | null {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  }
}
