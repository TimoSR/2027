import "./styles.css";

import template from "./template.html" with { type: "text" };

import { query, references, type References } from "tsq";

import type { Module } from "../shared/module";
import { Template } from "../shared/template";
import {
  Endpoint,
  LIVE_PATH,
  PATH,
  Title,
  type LiveState,
  type NewTask,
  type Task,
  type TaskChanges,
  type TaskList,
} from "./contract";

type Filter = "all" | "active" | "done";
type ConnectionState = "loading" | "online" | "offline";
type Method = "GET" | "POST" | "PATCH" | "DELETE";

const PARTS = {
  pill: HTMLSpanElement,
  filters: HTMLDivElement,
  form: HTMLFormElement,
  input: HTMLInputElement,
  error: HTMLParagraphElement,
  list: HTMLUListElement,
  empty: HTMLParagraphElement,
  progress: HTMLProgressElement,
  count: HTMLSpanElement,
  viewers: HTMLSpanElement,
  rowTemplate: HTMLTemplateElement,
};

/** The parts of one list row, as marked with data-reference inside the row template. */
const ROW_PARTS = {
  row: HTMLLIElement,
  toggle: HTMLInputElement,
  title: HTMLSpanElement,
  deleteButton: HTMLButtonElement,
};

type Row = References<typeof ROW_PARTS>;

/** The shared task list: a REST API for changes, a WebSocket for everyone else's. */
export class Card implements Module {
  static readonly #FIRST_RECONNECT_MILLISECONDS = 1000;
  static readonly #MAXIMUM_RECONNECT_MILLISECONDS = 10_000;

  /** Resolves once the list and the live connection have settled. */
  readonly ready: Promise<void>;
  readonly #view: References<typeof PARTS>;

  /** One row per task, kept between renders so focus and scroll position survive live updates. */
  readonly #rows = new Map<number, Row>();

  /** Settles when the first socket has either delivered the list or failed to connect. */
  readonly #firstSocketOutcome = Promise.withResolvers<void>();

  #tasks: Task[] = [];
  #filter: Filter = "all";
  #viewers: number | null = null;
  #reconnectDelayMilliseconds = Card.#FIRST_RECONNECT_MILLISECONDS;

  constructor() {
    this.#view = references(new Template(template).mountAt("tasks"), PARTS);
    this.#view.input.maxLength = Title.MAXIMUM_LENGTH;

    query(this.#view.form).on("submit", (event) => this.#submit(event));

    // One delegated listener each for the whole list, instead of two per row.
    query(this.#view.list).on("change", "input", (_event, toggle) => this.#toggle(toggle));
    query(this.#view.list).on("click", "button", (_event, deleteButton) => this.#delete(deleteButton));
    query(this.#view.filters).on("click", "button", (_event, filterButton) => this.#chooseFilter(filterButton));

    this.#render();
    this.#connect();

    this.ready = Promise.all([this.#reload(), this.#firstSocketOutcome.promise]).then(() => undefined);
  }

  static #isFilter(value: string | undefined): value is Filter {
    return value === "all" || value === "active" || value === "done";
  }

  static #liveUrl(): string {
    const scheme = location.protocol === "https:" ? "wss:" : "ws:";

    return `${scheme}//${location.host}${LIVE_PATH}`;
  }

  /** Calls the tasks API. Rejects with the server's own error message when the call fails. */
  static async #send(method: Method, path: string, body?: NewTask | TaskChanges): Promise<unknown> {
    const requestOptions: RequestInit = { method };

    if (body !== undefined) {
      requestOptions.headers = { "Content-Type": "application/json" };
      requestOptions.body = JSON.stringify(body);
    }

    const response = await fetch(path, requestOptions);
    if (response.status === 204) return null;

    const payload: unknown = await response.json().catch(() => null);

    if (!response.ok) {
      const hasMessage =
        typeof payload === "object" &&
        payload !== null &&
        "error" in payload &&
        typeof payload.error === "string";

      throw new Error(hasMessage ? (payload.error as string) : `The server answered ${response.status}.`);
    }

    return payload;
  }

  /** The id of the task whose row contains the given element. */
  static #taskIdOf(target: Element): number | null {
    const id = Number(query(target).closest("li").data("id"));

    return Number.isSafeInteger(id) ? id : null;
  }

  // Rendering ---------------------------------------------------------------------------------

  #createRow(task: Task): Row {
    const row = references(this.#view.rowTemplate.content.cloneNode(true) as DocumentFragment, ROW_PARTS);

    row.row.dataset.id = String(task.id);

    return row;
  }

  #fillRow(row: Row, task: Task): void {
    row.row.classList.toggle("is-done", task.completed);
    row.toggle.checked = task.completed;
    row.deleteButton.setAttribute("aria-label", `Delete “${task.title}”`);

    // textContent, never innerHTML: titles come from other people's tabs.
    if (row.title.textContent !== task.title) row.title.textContent = task.title;
  }

  #isShown(task: Task): boolean {
    if (this.#filter === "active") return !task.completed;
    if (this.#filter === "done") return task.completed;
    return true;
  }

  #render(): void {
    const view = this.#view;
    const shownIds = new Set<number>();
    let doneCount = 0;
    let position = 0;

    for (const task of this.#tasks) {
      if (task.completed) doneCount += 1;
      if (!this.#isShown(task)) continue;

      let row = this.#rows.get(task.id);

      if (row === undefined) {
        row = this.#createRow(task);
        this.#rows.set(task.id, row);
      }

      this.#fillRow(row, task);

      // Only move a row that is out of place; re-inserting one in place would drop keyboard focus.
      const rowAtPosition = view.list.children[position] ?? null;
      if (rowAtPosition !== row.row) view.list.insertBefore(row.row, rowAtPosition);

      shownIds.add(task.id);
      position += 1;
    }

    for (const [id, row] of this.#rows) {
      if (shownIds.has(id)) continue;

      row.row.remove();
      this.#rows.delete(id);
    }

    const total = this.#tasks.length;

    view.empty.hidden = shownIds.size > 0;
    view.empty.textContent = total === 0 ? "No tasks yet. Add the first one above." : "No tasks match this filter.";
    view.progress.hidden = total === 0;
    view.progress.max = Math.max(1, total);
    view.progress.value = doneCount;
    view.count.textContent = total === 0 ? "" : `${doneCount} of ${total} done`;
    view.viewers.textContent = this.#describeViewers();
  }

  #describeViewers(): string {
    if (this.#viewers === null) return "";

    return this.#viewers === 1 ? "1 tab connected" : `${this.#viewers} tabs connected`;
  }

  #showError(message: string | null): void {
    this.#view.error.hidden = message === null;
    this.#view.error.textContent = message ?? "";
  }

  #setConnectionState(state: ConnectionState, label: string): void {
    const pill = this.#view.pill;

    // The pill is a live region, so only touch the text when it really changes.
    pill.dataset.state = state;
    if (pill.textContent !== label) pill.textContent = label;
  }

  // The local copy of the list ------------------------------------------------------------------

  #upsert(task: Task): void {
    for (const [index, existing] of this.#tasks.entries()) {
      if (existing.id === task.id) {
        this.#tasks[index] = task;
        return;
      }
    }

    this.#tasks.push(task);
  }

  #forget(id: number): void {
    const remaining: Task[] = [];

    for (const task of this.#tasks) {
      if (task.id !== id) remaining.push(task);
    }

    this.#tasks = remaining;
  }

  // Talking to the server -----------------------------------------------------------------------

  /** Fetches the list over REST. Used on startup and to recover after a failed change. */
  async #reload(): Promise<void> {
    try {
      const payload = (await Card.#send("GET", PATH)) as TaskList;

      this.#tasks = payload.tasks;
      this.#render();
    } catch (error) {
      console.error("Failed to load tasks:", error);
    }
  }

  /** Runs one change. If it fails, shows why and falls back to whatever the server really has. */
  async #attempt(change: () => Promise<void>): Promise<void> {
    try {
      await change();
      this.#showError(null);
    } catch (error) {
      this.#showError(error instanceof Error ? error.message : "Something went wrong.");
      await this.#reload();
    }

    this.#render();
  }

  #connect(): void {
    const socket = new WebSocket(Card.#liveUrl());

    socket.addEventListener("open", () => {
      this.#reconnectDelayMilliseconds = Card.#FIRST_RECONNECT_MILLISECONDS;
      this.#setConnectionState("online", "Live");
    });

    socket.addEventListener("message", (event) => {
      if (typeof event.data !== "string") return;

      const state = JSON.parse(event.data) as LiveState;

      this.#tasks = state.tasks;
      this.#viewers = state.viewers;
      this.#render();
      this.#firstSocketOutcome.resolve();
    });

    socket.addEventListener("close", () => {
      this.#viewers = null;
      this.#setConnectionState("offline", "Reconnecting…");
      this.#render();
      this.#firstSocketOutcome.resolve();

      setTimeout(() => this.#connect(), this.#reconnectDelayMilliseconds);

      this.#reconnectDelayMilliseconds = Math.min(
        this.#reconnectDelayMilliseconds * 2,
        Card.#MAXIMUM_RECONNECT_MILLISECONDS,
      );
    });
  }

  // What the visitor does -----------------------------------------------------------------------

  #submit(event: SubmitEvent): void {
    event.preventDefault();

    const input = this.#view.input;
    const result = Title.parse(input.value);

    if (!result.ok) {
      this.#showError(result.error);
      input.focus();
      return;
    }

    input.value = "";

    void this.#attempt(async () => {
      this.#upsert((await Card.#send("POST", PATH, { title: result.title })) as Task);
    });
  }

  #toggle(toggle: HTMLInputElement): void {
    const id = Card.#taskIdOf(toggle);
    if (id === null) return;

    const completed = toggle.checked;

    void this.#attempt(async () => {
      this.#upsert((await Card.#send("PATCH", Endpoint.forTask(id), { completed })) as Task);
    });
  }

  #delete(deleteButton: HTMLButtonElement): void {
    const id = Card.#taskIdOf(deleteButton);
    if (id === null) return;

    void this.#attempt(async () => {
      await Card.#send("DELETE", Endpoint.forTask(id));
      this.#forget(id);
    });
  }

  #chooseFilter(filterButton: HTMLButtonElement): void {
    const chosen = filterButton.dataset.filter;
    if (!Card.#isFilter(chosen)) return;

    this.#filter = chosen;

    query(this.#view.filters)
      .find("button")
      .each((button) => button.setAttribute("aria-pressed", String(button.dataset.filter === chosen)));

    this.#render();
  }
}
