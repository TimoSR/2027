// Everything the browser and the server agree on for the tasks module. No runtime-specific code here.

/** `GET` lists tasks, `POST` creates one. */
export const PATH = "/api/tasks";

/** `PATCH` updates a task, `DELETE` removes it. */
export const ITEM_PATH = "/api/tasks/:id";

/** WebSocket endpoint that pushes a fresh `LiveState` whenever anything changes. */
export const LIVE_PATH = "/api/tasks/live";

export interface Task {
  id: number;
  title: string;
  completed: boolean;
  createdAt: string;
}

/** Body of `POST /api/tasks`. */
export interface NewTask {
  title: string;
}

/** Body of `PATCH /api/tasks/:id`. At least one field must be present. */
export interface TaskChanges {
  title?: string;
  completed?: boolean;
}

/** Body of `GET /api/tasks`. */
export interface TaskList {
  tasks: Task[];
}

/** Body of every non-2xx response. */
export interface ApiError {
  error: string;
}

/** Sent to every connected tab over the WebSocket: the whole list, plus how many tabs are watching. */
export interface LiveState {
  tasks: Task[];
  viewers: number;
}

export type TitleResult = { ok: true; title: string } | { ok: false; error: string };

/** Builds the paths of the tasks API. */
export class Endpoint {
  /** The path for one task: `PATCH` updates it, `DELETE` removes it. */
  static forTask(id: number): string {
    return `${PATH}/${id}`;
  }
}

/** The rules for a task's title. The browser uses them for instant feedback; the server has the final say. */
export class Title {
  static readonly MAXIMUM_LENGTH = 120;

  /** Validates and trims a title. */
  static parse(input: unknown): TitleResult {
    if (typeof input !== "string") {
      return { ok: false, error: "A task needs a title." };
    }

    const title = input.trim();

    if (title.length === 0) {
      return { ok: false, error: "A task needs a title." };
    }

    if (title.length > Title.MAXIMUM_LENGTH) {
      return { ok: false, error: `Keep the title under ${Title.MAXIMUM_LENGTH} characters.` };
    }

    return { ok: true, title };
  }
}
