import "./styles.css";

import template from "./template.html" with { type: "text" };

import { query, references, type References } from "tsq";

import type { Module } from "../shared/module";
import { Template } from "../shared/template";
import { PATH, type ServerStatus } from "./contract";

type ConnectionState = "loading" | "online" | "offline";

const PARTS = {
  pill: HTMLSpanElement,
  refreshButton: HTMLButtonElement,
  runtime: HTMLElement,
  platform: HTMLElement,
  uptime: HTMLElement,
  memory: HTMLElement,
  requests: HTMLElement,
  latency: HTMLElement,
  updated: HTMLParagraphElement,
};

/** The server status card. It refreshes itself while the tab is visible. */
export class Card implements Module {
  static readonly #REFRESH_MILLISECONDS = 5000;
  static readonly #TIMEOUT_MILLISECONDS = 4000;

  /** Resolves once the first status has been shown, or has failed. */
  readonly ready: Promise<void>;
  readonly #view: References<typeof PARTS>;
  #isLoading = false;
  #serverStartedAtMilliseconds: number | null = null;

  constructor() {
    this.#view = references(new Template(template).mountAt("status"), PARTS);

    query(this.#view.refreshButton).on("click", () => void this.#load());

    setInterval(() => this.#renderUptime(), 1000);

    setInterval(() => {
      if (!document.hidden) void this.#load();
    }, Card.#REFRESH_MILLISECONDS);

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) void this.#load();
    });

    this.ready = this.#load();
  }

  static #formatUptime(totalSeconds: number): string {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`;
    if (minutes > 0) return `${minutes}m ${seconds}s`;
    return `${seconds}s`;
  }

  static async #fetchStatus(): Promise<ServerStatus> {
    const response = await fetch(PATH, {
      cache: "no-store",
      signal: AbortSignal.timeout(Card.#TIMEOUT_MILLISECONDS),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    // The endpoint lives in ./route.ts and returns this same type.
    return (await response.json()) as ServerStatus;
  }

  #setConnectionState(state: ConnectionState, label: string): void {
    const pill = this.#view.pill;

    // The pill is a live region, so only touch the text when it really changes.
    pill.dataset.state = state;
    if (pill.textContent !== label) pill.textContent = label;
  }

  /** The uptime ticks every second from the server's start time, without asking the server again. */
  #renderUptime(): void {
    if (this.#serverStartedAtMilliseconds === null) return;

    const uptimeSeconds = Math.max(0, Math.floor((Date.now() - this.#serverStartedAtMilliseconds) / 1000));

    this.#view.uptime.textContent = Card.#formatUptime(uptimeSeconds);
  }

  #show(status: ServerStatus, latencyMilliseconds: number): void {
    const view = this.#view;
    const refreshSeconds = Card.#REFRESH_MILLISECONDS / 1000;
    const updatedAt = new Date(status.timestamp).toLocaleTimeString();

    this.#serverStartedAtMilliseconds = Date.now() - status.uptimeSeconds * 1000;

    view.runtime.textContent = status.runtime;
    view.platform.textContent = status.platform;
    view.memory.textContent = `${(status.memoryBytes / 1024 / 1024).toFixed(1)} MB`;
    view.requests.textContent = status.statusRequestCount.toLocaleString();
    view.latency.textContent = latencyMilliseconds < 1 ? "<1 ms" : `${Math.round(latencyMilliseconds)} ms`;
    view.updated.textContent = `Updated ${updatedAt} · refreshes every ${refreshSeconds} seconds.`;

    this.#renderUptime();
    this.#setConnectionState("online", "Online");
  }

  #showUnreachable(): void {
    // Stop the uptime clock and blank the latency: neither is true while the server is unreachable.
    this.#serverStartedAtMilliseconds = null;
    this.#view.latency.textContent = "—";
    this.#view.updated.textContent = "Can't reach the server. Retrying automatically.";

    this.#setConnectionState("offline", "Offline");
  }

  async #load(): Promise<void> {
    if (this.#isLoading) return;

    this.#isLoading = true;

    try {
      const requestStartedAt = performance.now();
      const status = await Card.#fetchStatus();

      this.#show(status, performance.now() - requestStartedAt);
    } catch (error) {
      this.#showUnreachable();
      console.error("Failed to fetch status:", error);
    } finally {
      this.#isLoading = false;
    }
  }
}
