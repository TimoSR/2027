// Server side of the tasks module: persistence in SQLite. Runs in Bun, never in the browser.
import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

import type { Task, TaskChanges } from "./contract";

interface Row {
  id: number;
  title: string;
  completed: number;
  created_at: string;
}

const COLUMNS = "id, title, completed, created_at";

export class Store {
  readonly #database: Database;

  /** Turns a database row into the task shape the API returns. */
  static #toTask(row: Row): Task {
    return {
      id: row.id,
      title: row.title,
      completed: row.completed === 1,
      createdAt: row.created_at,
    };
  }

  /** Wraps an already-open database. Tests pass an in-memory one. */
  constructor(database: Database) {
    this.#database = database;

    database.run(`
      CREATE TABLE IF NOT EXISTS tasks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        completed INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      )
    `);
  }

  /** Opens (or creates) the database file at `path`, creating its folder if needed. */
  static open(path: string): Store {
    mkdirSync(dirname(path), { recursive: true });

    const database = new Database(path, { create: true });
    database.run("PRAGMA journal_mode = WAL");

    return new Store(database);
  }

  /** All tasks, oldest first. */
  list(): Task[] {
    const rows = this.#database
      .query<Row, []>(`SELECT ${COLUMNS} FROM tasks ORDER BY id`)
      .all();
    const tasks: Task[] = [];

    for (const row of rows) {
      tasks.push(Store.#toTask(row));
    }

    return tasks;
  }

  create(title: string): Task {
    const row = this.#database
      .query<Row, [string, string]>(
        `INSERT INTO tasks (title, created_at) VALUES (?, ?) RETURNING ${COLUMNS}`,
      )
      .get(title, new Date().toISOString());

    if (row === null) {
      throw new Error("SQLite did not return the inserted task");
    }

    return Store.#toTask(row);
  }

  /** Applies the given fields and returns the updated task, or `null` if there is no such task. */
  update(id: number, changes: TaskChanges): Task | null {
    const completed =
      changes.completed === undefined ? null : changes.completed ? 1 : 0;

    const row = this.#database
      .query<Row, [string | null, number | null, number]>(
        `UPDATE tasks
            SET title = COALESCE(?, title), completed = COALESCE(?, completed)
          WHERE id = ?
          RETURNING ${COLUMNS}`,
      )
      .get(changes.title ?? null, completed, id);

    return row === null ? null : Store.#toTask(row);
  }

  /** Returns whether a task was actually removed. */
  remove(id: number): boolean {
    const row = this.#database
      .query<{ id: number }, [number]>(
        "DELETE FROM tasks WHERE id = ? RETURNING id",
      )
      .get(id);

    return row !== null;
  }
}
