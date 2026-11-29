import type { Server } from "bun";

import index from "./index.html";
import { PATH as STATUS_PATH } from "./src/status/contract";
import * as statusRoute from "./src/status/route";
import type { LiveState } from "./src/tasks/contract";
import * as tasksRoute from "./src/tasks/route";
import * as tasksStore from "./src/tasks/store";

/** The web server: the page, the status API, and the tasks API with its live WebSocket. */
class Application {
  readonly #port: number = Number(process.env.PORT) || 3000;
  readonly #isDevelopment: boolean = process.env.NODE_ENV !== "production";
  readonly #databasePath: string = process.env.DATABASE_PATH ?? "data/app.sqlite";
  #server: Server<undefined> | null = null;

  start(): void {
    const statusApi = new statusRoute.Api();
    const tasksApi = new tasksRoute.Api(tasksStore.Store.open(this.#databasePath), (state) =>
      this.#publishTasks(state),
    );

    this.#server = Bun.serve({
      port: this.#port,
      development: this.#isDevelopment,
      routes: {
        "/": index,
        [STATUS_PATH]: statusApi.handle,
        ...tasksApi.routes,
      },
      websocket: tasksApi.websocket,
      fetch() {
        return new Response("Not Found", { status: 404 });
      },
    });

    console.log(`Server running at ${this.#server.url}`);
  }

  /** Pushes the task list to every tab with an open WebSocket. */
  #publishTasks(state: LiveState): void {
    this.#server?.publish(tasksRoute.TOPIC, JSON.stringify(state));
  }
}

new Application().start();
