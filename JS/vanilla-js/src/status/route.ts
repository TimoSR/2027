// Server side of the status module. Runs in Bun, never in the browser.
import type { ServerStatus } from "./contract";

/** Answers `GET /api/status` and counts how often it has been asked. */
export class Api {
  #requestCount = 0;

  /** An arrow function, so it can be handed to the route table without losing `this`. */
  readonly handle = (): Response => {
    this.#requestCount += 1;

    return Response.json(this.#read(), {
      headers: { "Cache-Control": "no-store" },
    });
  };

  #read(): ServerStatus {
    return {
      runtime: `Bun v${Bun.version}`,
      platform: `${process.platform} ${process.arch}`,
      uptimeSeconds: Math.floor(process.uptime()),
      memoryBytes: process.memoryUsage().rss,
      statusRequestCount: this.#requestCount,
      timestamp: new Date().toISOString(),
    };
  }
}
