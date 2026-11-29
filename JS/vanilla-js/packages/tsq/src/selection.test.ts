import { describe, expect, test } from "bun:test";

import { query } from "./query.ts";
import { Selection } from "./selection.ts";
import { setBody, useDom } from "./testing/dom.ts";

declare module "./selection.ts" {
  interface EventMap {
    "tsq-test:saved": CustomEvent<{ id: number }>;
    "tsq-test:ping": CustomEvent<undefined>;
  }
}

const LIST = `
  <ul id="list">
    <li class="task done"><input type="checkbox" checked /><span>one</span><button>x</button></li>
    <li class="task"><input type="checkbox" /><span>two</span><button>x</button></li>
    <li class="task"><input type="checkbox" /><span>three</span><button>x</button></li>
  </ul>
  <p id="note" hidden>note</p>
`;

describe("query", () => {
  useDom();

  test("selects every match in document order", () => {
    setBody(LIST);

    expect(query("li").length).toBe(3);
    expect(query("li span").map((span) => span.textContent)).toEqual([
      "one",
      "two",
      "three",
    ]);
  });

  test("gives an empty selection when nothing matches", () => {
    setBody(LIST);

    const missing = query("table");

    expect(missing.length).toBe(0);
    expect(missing.addClass("still-chainable").toArray()).toEqual([]);
  });

  test("searches inside a root when one is given", () => {
    setBody(
      `<section id="first"><b>in</b></section><section><b>out</b></section>`,
    );

    const first = query("#first").one();

    expect(query("b", first).text()).toBe("in");
  });

  test("checks matches against a kind", () => {
    setBody(LIST);

    expect(query("#list", HTMLUListElement).one().id).toBe("list");
    expect(() => query("#list", HTMLButtonElement)).toThrow(TypeError);
    expect(() => query("#list", HTMLButtonElement)).toThrow(
      'query("#list") matched a <ul>',
    );
  });

  test("checks a kind inside a root", () => {
    setBody(LIST);

    const list = query("#list").one();

    expect(query("button", HTMLButtonElement, list).length).toBe(3);
  });

  test("wraps an element, a list of elements, or nothing", () => {
    setBody(LIST);

    const note = document.getElementById("note");

    expect(query(note).length).toBe(1);
    expect(query(document.querySelectorAll("li")).length).toBe(3);
    expect(query(null).length).toBe(0);
    expect(query(undefined).length).toBe(0);
  });

  test("wraps a form as one element, even though forms are iterable", () => {
    setBody(`<form><input /><input /></form>`);

    expect(query(document.querySelector("form")).length).toBe(1);
  });
});

describe("Selection", () => {
  useDom();

  test("drops duplicate elements", () => {
    setBody(LIST);

    const note = query("#note").one();

    expect(new Selection([note, note]).length).toBe(1);
  });

  test("is iterable", () => {
    setBody(LIST);

    const classes: string[] = [];
    for (const item of query("li")) classes.push(item.className);

    expect(classes).toEqual(["task done", "task", "task"]);
  });

  test("at supports negative indexes", () => {
    setBody(LIST);

    const spans = query("span");

    expect(spans.at(0)?.textContent).toBe("one");
    expect(spans.at(-1)?.textContent).toBe("three");
    expect(spans.at(9)).toBeUndefined();
  });

  test("one returns the only element and throws otherwise", () => {
    setBody(LIST);

    expect(query("#note").one().id).toBe("note");
    expect(() => query("li").one()).toThrow("holds 3");
    expect(() => query("table").one()).toThrow("holds 0");
  });

  test("first and last", () => {
    setBody(LIST);

    expect(query("span").first().text()).toBe("one");
    expect(query("span").last().text()).toBe("three");
    expect(query("table").first().length).toBe(0);
  });

  test("each passes the element and its index, and chains", () => {
    setBody(LIST);

    const seen: string[] = [];
    const items = query("li");

    expect(
      items.each((item, index) => seen.push(`${index}:${item.tagName}`)),
    ).toBe(items);
    expect(seen).toEqual(["0:LI", "1:LI", "2:LI"]);
  });

  test("as narrows when every element fits and throws when one does not", () => {
    setBody(LIST);

    expect(query(".task").as(HTMLLIElement).length).toBe(3);
    expect(() => query(".task").as(HTMLDivElement)).toThrow(
      "which is not a HTMLDivElement",
    );
  });

  test("filter by selector and by predicate", () => {
    setBody(LIST);

    expect(query("li").filter(".done").length).toBe(1);
    expect(query("li").filter((_item, index) => index > 0).length).toBe(2);
  });

  test("is reports whether any element matches", () => {
    setBody(LIST);

    expect(query("li").is(".done")).toBe(true);
    expect(query("li").is(".missing")).toBe(false);
  });

  test("find searches descendants of every element and can check a kind", () => {
    setBody(LIST);

    expect(query("li").find("button").length).toBe(3);
    expect(query("li").find("span", HTMLSpanElement).length).toBe(3);
    expect(() => query("li").find("span", HTMLButtonElement)).toThrow(
      'find("span") matched a <span>',
    );
  });

  test("closest, parent and children", () => {
    setBody(LIST);

    expect(query("span").closest("ul").length).toBe(1);
    expect(query("span").closest("table").length).toBe(0);
    expect(query("span").parent().length).toBe(3);
    expect(query("#list").children().length).toBe(3);
    expect(query("#list").children(".done").length).toBe(1);
  });

  test("text reads all elements and writes each one", () => {
    setBody(LIST);

    expect(query("span").text()).toBe("onetwothree");

    query("span").text(7);

    expect(query("span").map((span) => span.textContent)).toEqual([
      "7",
      "7",
      "7",
    ]);
  });

  test("text never parses markup", () => {
    setBody(`<p id="target"></p>`);

    query("#target").text("<img src=x onerror=alert(1)>");

    expect(query("#target img").length).toBe(0);
    expect(query("#target").text()).toBe("<img src=x onerror=alert(1)>");
  });

  test("attr reads the first element and writes all of them", () => {
    setBody(LIST);

    expect(query("#list").attribute("id")).toBe("list");
    expect(query("#list").attribute("missing")).toBeNull();
    expect(query("table").attribute("id")).toBeNull();

    query("li").attribute("data-index", 4).attribute("draggable", true);

    expect(query("li").map((item) => item.getAttribute("data-index"))).toEqual([
      "4",
      "4",
      "4",
    ]);
    expect(query("li").first().attribute("draggable")).toBe("");

    query("li").attribute("draggable", false).attribute("data-index", null);

    expect(query("li").first().one().hasAttribute("draggable")).toBe(false);
    expect(query("li").first().one().hasAttribute("data-index")).toBe(false);
  });

  test("prop reads the first element and writes all of them", () => {
    setBody(LIST);

    const boxes = query("input");

    expect(boxes.property("checked")).toBe(true);
    expect(query("table").property("id")).toBeUndefined();

    boxes.property("checked", false);

    expect(boxes.map((box) => box.checked)).toEqual([false, false, false]);
  });

  test("data reads and writes data attributes", () => {
    setBody(LIST);

    const items = query("li").data("state", "open");

    expect(items.data("state")).toBe("open");
    expect(items.at(2)?.getAttribute("data-state")).toBe("open");
    expect(items.data("missing")).toBeUndefined();
  });

  test("val reads and writes form values", () => {
    setBody(`<input id="name" value="Ada" /><textarea>notes</textarea>`);

    expect(query("input").value()).toBe("Ada");
    expect(
      query("input, textarea")
        .value("changed")
        .map((control) => control.value),
    ).toEqual(["changed", "changed"]);
    expect(query("table input").value()).toBeUndefined();
  });

  test("addClass, removeClass, toggleClass and hasClass", () => {
    setBody(LIST);

    const items = query("li").addClass("a", "b").removeClass("task");

    expect(items.map((item) => item.className)).toEqual([
      "done a b",
      "a b",
      "a b",
    ]);
    expect(items.hasClass("done")).toBe(true);
    expect(items.hasClass("task")).toBe(false);

    items.toggleClass("done");
    expect(items.map((item) => item.classList.contains("done"))).toEqual([
      false,
      true,
      true,
    ]);

    items.toggleClass("done", false);
    expect(items.hasClass("done")).toBe(false);
  });

  test("css sets inline styles and custom properties", () => {
    setBody(LIST);

    const items = query("li").css("color", "red").css("--gap", "4px");

    expect(items.at(1)?.style.color).toBe("red");
    expect(items.at(1)?.style.getPropertyValue("--gap")).toBe("4px");
    expect(items.css("color")).toBe("red");
    expect(query("table").as(HTMLElement).css("color")).toBeUndefined();
  });

  test("show, hide and toggle use the hidden attribute", () => {
    setBody(LIST);

    const note = query("#note", HTMLElement);

    expect(note.show().one().hidden).toBe(false);
    expect(note.hide().one().hidden).toBe(true);
    expect(note.toggle().one().hidden).toBe(false);
    expect(note.toggle().one().hidden).toBe(true);
    expect(note.toggle(true).one().hidden).toBe(false);
    expect(note.toggle(false).one().hidden).toBe(true);
  });

  test("focus moves focus to the first element", () => {
    setBody(LIST);

    query("button").focus();

    expect(document.activeElement).toBe(query("button").at(0) ?? null);
  });

  test("append inserts strings as text", () => {
    setBody(`<p id="target">start</p>`);

    query("#target").append(" <b>not bold</b>");

    expect(query("#target b").length).toBe(0);
    expect(query("#target").text()).toBe("start <b>not bold</b>");
  });

  test("append moves a node into one target and clones it for the others", () => {
    setBody(`<div class="box"></div><div class="box"></div>`);

    const badge = document.createElement("em");
    badge.textContent = "new";

    query(".box").append(badge);

    expect(query(".box em").length).toBe(2);
    expect(query(".box").last().find("em").one()).toBe(badge);
  });

  test("append accepts another selection, and prepend puts content first", () => {
    setBody(
      `<ul id="target"><li>b</li></ul><ul id="source"><li>c</li><li>d</li></ul>`,
    );

    query("#target").append(query("#source li")).prepend("a");

    expect(query("#target").text()).toBe("abcd");
    expect(query("#source li").length).toBe(0);
  });

  test("empty and remove", () => {
    setBody(LIST);

    const items = query("li");

    expect(query("#list").empty().children().length).toBe(0);
    expect(items.remove().length).toBe(3);
    expect(query("#note").remove().one().isConnected).toBe(false);
  });

  test("on listens on every element and passes the element", () => {
    setBody(LIST);

    const clicked: (string | null)[] = [];

    query("button").on("click", (_event, button) =>
      clicked.push(button.previousElementSibling?.textContent ?? null),
    );
    query("button").each((button) => button.click());

    expect(clicked).toEqual(["one", "two", "three"]);
  });

  test("on honours listener options", () => {
    setBody(LIST);

    let onceCount = 0;
    let abortableCount = 0;
    const controller = new AbortController();
    const button = query("button").first();

    button.on("click", () => (onceCount += 1), { once: true });
    button.on("click", () => (abortableCount += 1), {
      signal: controller.signal,
    });

    button.one().click();
    button.one().click();
    controller.abort();
    button.one().click();

    expect(onceCount).toBe(1);
    expect(abortableCount).toBe(2);
  });

  test("delegated on reports the matching descendant, including ones added later", () => {
    setBody(LIST);

    const texts: string[] = [];

    query("#list").on("click", "li", (_event, item) =>
      texts.push(item.querySelector("span")?.textContent ?? ""),
    );

    const added = document.createElement("li");
    added.innerHTML = "<span>four</span><button>x</button>";
    query("#list").append(added);

    query("#list button").at(1)?.click();
    added.querySelector("button")?.click();

    expect(texts).toEqual(["two", "four"]);
  });

  test("delegated on ignores the element itself and anything outside it", () => {
    setBody(
      `<div id="outer" class="hit"><div id="inner" class="hit"><i id="leaf">leaf</i></div></div>`,
    );

    const matched: string[] = [];

    query("#inner").on("click", ".hit", (_event, element) =>
      matched.push(element.id),
    );
    query("#leaf", HTMLElement).one().click();

    expect(matched).toEqual([]);
  });

  test("trigger dispatches a declared custom event with its detail, and it bubbles", () => {
    setBody(LIST);

    const received: number[] = [];

    query("#list").on("tsq-test:saved", (event) =>
      received.push(event.detail.id),
    );
    query("li").first().trigger("tsq-test:saved", { id: 42 });

    expect(received).toEqual([42]);
  });

  test("trigger dispatches an event you built", () => {
    setBody(LIST);

    let clicks = 0;

    query("#list").on("click", () => (clicks += 1));
    query("#list").trigger(new MouseEvent("click"));

    expect(clicks).toBe(1);
  });
});
