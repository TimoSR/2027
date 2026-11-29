// Server side of the tasks module: the REST API and the live WebSocket. Runs in Bun, never in the browser.
import type { BunRequest, Server, ServerWebSocket, WebSocketHandler } from "bun";

import {
  ITEM_PATH,
  LIVE_PATH,
  PATH,
  Title,
  type ApiError,
  type LiveState,
  type TaskChanges,
  type TaskList,
} from "./contract";
import type { Store } from "./store";

/** The pub/sub topic every live tab subscribes to. */
export const TOPIC = "tasks";

/** Delivers a state to every subscribed tab. In production this is `server.publish`. */
export type Broadcast = (state: LiveState) => void;

type ChangesResult = { ok: true; changes: TaskChanges } | { ok: false; error: string };

export class Api {
  readonly #store: Store;
  readonly #broadcast: Broadcast;
  #viewers = 0;

  constructor(store: Store, broadcast: Broadcast) {
    this.#store = store;
    this.#broadcast = broadcast;
  }

  /** How many tabs currently hold a live connection. */
  get viewers(): number {
    return this.#viewers;
  }

  /** Route table entries to spread into `Bun.serve({ routes })`. */
  get routes() {
    return {
      [PATH]: {
        GET: () => this.list(),
        POST: (request: Request) => this.create(request),
      },
      [ITEM_PATH]: {
        PATCH: (request: BunRequest<typeof ITEM_PATH>) => this.update(request, request.params.id),
        DELETE: (request: BunRequest<typeof ITEM_PATH>) => this.remove(request.params.id),
      },
      [LIVE_PATH]: (request: Request, server: Server<undefined>) => this.upgrade(request, server),
    };
  }

  /** Handlers for `Bun.serve({ websocket })`. */
  get websocket(): WebSocketHandler<undefined> {
    return {
      open: (socket: ServerWebSocket<undefined>) => {
        socket.subscribe(TOPIC);
        this.#viewers += 1;
        this.#publish();
      },
      close: (socket: ServerWebSocket<undefined>) => {
        socket.unsubscribe(TOPIC);
        this.#viewers -= 1;
        this.#publish();
      },
      // Tabs only listen; changes arrive through the REST API.
      message: () => {},
    };
  }

  list(): Response {
    const body: TaskList = { tasks: this.#store.list() };

    return Response.json(body);
  }

  async create(request: Request): Promise<Response> {
    const body = await Api.#readJson(request);
    const result = Title.parse(Api.#isRecord(body) ? body.title : undefined);

    if (!result.ok) return Api.#fail(400, result.error);

    const task = this.#store.create(result.title);
    this.#publish();

    return Response.json(task, { status: 201 });
  }

  async update(request: Request, idText: string): Promise<Response> {
    const id = Api.#parseId(idText);
    if (id === null) return Api.#fail(404, "No such task.");

    const result = Api.#parseChanges(await Api.#readJson(request));
    if (!result.ok) return Api.#fail(400, result.error);

    const task = this.#store.update(id, result.changes);
    if (task === null) return Api.#fail(404, "No such task.");

    this.#publish();

    return Response.json(task);
  }

  remove(idText: string): Response {
    const id = Api.#parseId(idText);

    if (id === null || !this.#store.remove(id)) return Api.#fail(404, "No such task.");

    this.#publish();

    return new Response(null, { status: 204 });
  }

  /** Turns a request for the live endpoint into a WebSocket. Returns nothing once Bun has taken over. */
  upgrade(request: Request, server: Server<undefined>): Response | undefined {
    if (server.upgrade(request)) return undefined;

    return Api.#fail(426, "This endpoint only speaks WebSocket.");
  }

  #publish(): void {
    this.#broadcast({ tasks: this.#store.list(), viewers: this.#viewers });
  }

  static #fail(status: number, error: string): Response {
    const body: ApiError = { error };

    return Response.json(body, { status });
  }

  static async #readJson(request: Request): Promise<unknown> {
    try {
      return await request.json();
    } catch {
      return undefined;
    }
  }

  static #isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  /** Ids are positive integers. Anything else cannot name a task, so callers answer 404. */
  static #parseId(idText: string): number | null {
    if (!/^[1-9]\d*$/.test(idText)) return null;

    const id = Number(idText);

    return Number.isSafeInteger(id) ? id : null;
  }

  static #parseChanges(body: unknown): ChangesResult {
    if (!Api.#isRecord(body)) {
      return { ok: false, error: "Send a JSON object." };
    }

    const changes: TaskChanges = {};

    if (body.title !== undefined) {
      const result = Title.parse(body.title);
      if (!result.ok) return result;

      changes.title = result.title;
    }

    if (body.completed !== undefined) {
      if (typeof body.completed !== "boolean") {
        return { ok: false, error: "`completed` must be true or false." };
      }

      changes.completed = body.completed;
    }

    if (changes.title === undefined && changes.completed === undefined) {
      return { ok: false, error: "Send `title`, `completed`, or both." };
    }

    return { ok: true, changes };
  }
}
