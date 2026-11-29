/** What every page module offers the page: a way to know when it has something to show. */
export interface Module {
  /** Resolves once the module's first render is complete, including any data it has to fetch. */
  readonly ready: Promise<void>;
}
