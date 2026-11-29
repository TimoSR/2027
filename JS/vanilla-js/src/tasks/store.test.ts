import { Database } from "bun:sqlite";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { Store } from "./store";

describe("Store", () => {
  let store: Store;

  beforeEach(() => {
    store = new Store(new Database(":memory:"));
  });

  test("starts empty", () => {
    expect(store.list()).toEqual([]);
  });

  test("creates a task that is not completed", () => {
    const task = store.create("write tests");

    expect(task.id).toBe(1);
    expect(task.title).toBe("write tests");
    expect(task.completed).toBe(false);
    expect(Number.isNaN(Date.parse(task.createdAt))).toBe(false);
  });

  test("lists tasks oldest first", () => {
    store.create("first");
    store.create("second");
    store.create("third");

    const titles: string[] = [];
    for (const task of store.list()) titles.push(task.title);

    expect(titles).toEqual(["first", "second", "third"]);
  });

  test("updates only the fields it is given", () => {
    const created = store.create("original");

    const completed = store.update(created.id, { completed: true });
    expect(completed).toEqual({ ...created, completed: true });

    const renamed = store.update(created.id, { title: "renamed" });
    expect(renamed).toEqual({ ...created, title: "renamed", completed: true });
  });

  test("can mark a completed task as not completed again", () => {
    const created = store.create("toggle me");
    store.update(created.id, { completed: true });

    expect(store.update(created.id, { completed: false })?.completed).toBe(
      false,
    );
  });

  test("returns null when updating a task that does not exist", () => {
    expect(store.update(99, { completed: true })).toBeNull();
  });

  test("removes a task and reports whether it existed", () => {
    const created = store.create("temporary");

    expect(store.remove(created.id)).toBe(true);
    expect(store.remove(created.id)).toBe(false);
    expect(store.list()).toEqual([]);
  });

  test("never reuses the id of a removed task", () => {
    const first = store.create("first");
    store.remove(first.id);

    expect(store.create("second").id).toBe(first.id + 1);
  });

  test("stores titles verbatim, including quotes and markup", () => {
    const title = `Robert'); DROP TABLE tasks;-- <script>alert("x")</script>`;
    const created = store.create(title);

    expect(store.list()).toEqual([created]);
    expect(created.title).toBe(title);
  });
});

describe("Store.open", () => {
  let folder: string;

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "tasks-store-"));
  });

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  test("creates missing folders and keeps tasks between opens", () => {
    const path = join(folder, "nested", "app.sqlite");

    const created = Store.open(path).create("persisted");

    expect(Store.open(path).list()).toEqual([created]);
  });
});
