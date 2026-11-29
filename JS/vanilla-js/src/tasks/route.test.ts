import { Database } from "bun:sqlite";
import { beforeEach, describe, expect, test } from "bun:test";

import {
  Title,
  PATH,
  type ApiError,
  type LiveState,
  type Task,
  type TaskList,
} from "./contract";
import { Api } from "./route";
import { Store } from "./store";

function jsonRequest(method: string, body: unknown): Request {
  return new Request(`http://localhost${PATH}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("tasks Api", () => {
  let store: Store;
  let api: Api;
  let broadcasts: LiveState[];

  beforeEach(() => {
    broadcasts = [];
    store = new Store(new Database(":memory:"));
    api = new Api(store, (state) => broadcasts.push(state));
  });

  describe("list", () => {
    test("returns every task", async () => {
      const first = store.create("first");
      const second = store.create("second");

      const response = api.list();
      const body = (await response.json()) as TaskList;

      expect(response.status).toBe(200);
      expect(body).toEqual({ tasks: [first, second] });
    });
  });

  describe("create", () => {
    test("stores the task, answers 201, and tells every tab", async () => {
      const response = await api.create(
        jsonRequest("POST", { title: "  ship it  " }),
      );
      const task = (await response.json()) as Task;

      expect(response.status).toBe(201);
      expect(task.title).toBe("ship it");
      expect(store.list()).toEqual([task]);
      expect(broadcasts).toEqual([{ tasks: [task], viewers: 0 }]);
    });

    test("rejects a blank title without storing or broadcasting", async () => {
      const response = await api.create(jsonRequest("POST", { title: "   " }));
      const body = (await response.json()) as ApiError;

      expect(response.status).toBe(400);
      expect(body.error.length).toBeGreaterThan(0);
      expect(store.list()).toEqual([]);
      expect(broadcasts).toEqual([]);
    });

    test("rejects a title that is too long", async () => {
      const response = await api.create(
        jsonRequest("POST", { title: "x".repeat(Title.MAXIMUM_LENGTH + 1) }),
      );

      expect(response.status).toBe(400);
    });

    test("rejects a body that is not JSON", async () => {
      const request = new Request(`http://localhost${PATH}`, {
        method: "POST",
        body: "not json",
      });

      expect((await api.create(request)).status).toBe(400);
    });

    test("rejects JSON that is not an object with a title", async () => {
      expect((await api.create(jsonRequest("POST", ["a title"]))).status).toBe(
        400,
      );
      expect(
        (await api.create(jsonRequest("POST", { name: "wrong key" }))).status,
      ).toBe(400);
      expect((await api.create(jsonRequest("POST", null))).status).toBe(400);
    });
  });

  describe("update", () => {
    test("marks a task completed and tells every tab", async () => {
      const created = store.create("finish me");

      const response = await api.update(
        jsonRequest("PATCH", { completed: true }),
        String(created.id),
      );
      const task = (await response.json()) as Task;

      expect(response.status).toBe(200);
      expect(task).toEqual({ ...created, completed: true });
      expect(broadcasts).toEqual([{ tasks: [task], viewers: 0 }]);
    });

    test("renames a task, trimming the new title", async () => {
      const created = store.create("old name");

      const response = await api.update(
        jsonRequest("PATCH", { title: " new name " }),
        String(created.id),
      );
      const task = (await response.json()) as Task;

      expect(task.title).toBe("new name");
    });

    test("answers 404 for a task that does not exist", async () => {
      const response = await api.update(
        jsonRequest("PATCH", { completed: true }),
        "99",
      );

      expect(response.status).toBe(404);
      expect(broadcasts).toEqual([]);
    });

    test("answers 404 for ids that are not positive integers", async () => {
      const created = store.create("untouched");

      for (const idText of ["abc", "-1", "0", "1.5", "1e3", " 1", ""]) {
        const response = await api.update(
          jsonRequest("PATCH", { completed: true }),
          idText,
        );

        expect(response.status).toBe(404);
      }

      expect(store.list()).toEqual([created]);
    });

    test("rejects a change with no recognised fields", async () => {
      const created = store.create("unchanged");

      const response = await api.update(
        jsonRequest("PATCH", {}),
        String(created.id),
      );

      expect(response.status).toBe(400);
      expect(broadcasts).toEqual([]);
    });

    test("rejects a completed flag that is not a boolean", async () => {
      const created = store.create("unchanged");

      const response = await api.update(
        jsonRequest("PATCH", { completed: "yes" }),
        String(created.id),
      );

      expect(response.status).toBe(400);
      expect(store.list()).toEqual([created]);
    });

    test("rejects a blank new title", async () => {
      const created = store.create("keeps its name");

      const response = await api.update(
        jsonRequest("PATCH", { title: "  " }),
        String(created.id),
      );

      expect(response.status).toBe(400);
      expect(store.list()).toEqual([created]);
    });
  });

  describe("remove", () => {
    test("deletes the task, answers 204, and tells every tab", () => {
      const created = store.create("delete me");

      const response = api.remove(String(created.id));

      expect(response.status).toBe(204);
      expect(store.list()).toEqual([]);
      expect(broadcasts).toEqual([{ tasks: [], viewers: 0 }]);
    });

    test("answers 404 the second time", () => {
      const created = store.create("delete me once");
      api.remove(String(created.id));
      broadcasts.length = 0;

      expect(api.remove(String(created.id)).status).toBe(404);
      expect(broadcasts).toEqual([]);
    });

    test("answers 404 for an id that is not a number", () => {
      expect(api.remove("nope").status).toBe(404);
    });
  });
});
