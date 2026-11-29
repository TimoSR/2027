import { describe, expect, test } from "bun:test";

import { Endpoint, Title } from "./contract";

describe("Title.parse", () => {
  test("trims surrounding whitespace", () => {
    expect(Title.parse("  buy milk \n")).toEqual({
      ok: true,
      title: "buy milk",
    });
  });

  test("rejects an empty or whitespace-only title", () => {
    expect(Title.parse("").ok).toBe(false);
    expect(Title.parse("   ").ok).toBe(false);
  });

  test("rejects values that are not strings", () => {
    expect(Title.parse(undefined).ok).toBe(false);
    expect(Title.parse(42).ok).toBe(false);
    expect(Title.parse({ title: "nested" }).ok).toBe(false);
  });

  test("accepts a title of exactly the maximum length", () => {
    const title = "x".repeat(Title.MAXIMUM_LENGTH);

    expect(Title.parse(title)).toEqual({ ok: true, title });
  });

  test("rejects a title one character over the maximum", () => {
    expect(Title.parse("x".repeat(Title.MAXIMUM_LENGTH + 1)).ok).toBe(false);
  });

  test("measures length after trimming", () => {
    const padded = ` ${"x".repeat(Title.MAXIMUM_LENGTH)} `;

    expect(Title.parse(padded).ok).toBe(true);
  });
});

describe("Endpoint.forTask", () => {
  test("builds the path for one task", () => {
    expect(Endpoint.forTask(7)).toBe("/api/tasks/7");
  });
});
