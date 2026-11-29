// These tests are about types. `bun test` runs them, but the real check is `bun run typecheck`:
// every `expectTypeOf` and `@ts-expect-error` line fails to compile if the types are wrong.
import { describe, expectTypeOf, test } from "bun:test";

import { query } from "./query.ts";
import type { Selection } from "./selection.ts";
import type { ElementOf } from "./selector.ts";

describe("ElementOf", () => {
  test("reads the element type from a tag name", () => {
    expectTypeOf<ElementOf<"button">>().toEqualTypeOf<HTMLButtonElement>();
    expectTypeOf<ElementOf<"input">>().toEqualTypeOf<HTMLInputElement>();
    expectTypeOf<ElementOf<"circle">>().toEqualTypeOf<SVGCircleElement>();
  });

  test("ignores classes, ids, pseudo-classes and attribute tests after the tag", () => {
    expectTypeOf<
      ElementOf<"button.primary">
    >().toEqualTypeOf<HTMLButtonElement>();
    expectTypeOf<ElementOf<"form#signup">>().toEqualTypeOf<HTMLFormElement>();
    expectTypeOf<ElementOf<"a:hover">>().toEqualTypeOf<HTMLAnchorElement>();
    expectTypeOf<
      ElementOf<'input[type="checkbox"]'>
    >().toEqualTypeOf<HTMLInputElement>();
    expectTypeOf<
      ElementOf<'a[title="x, y > z"]'>
    >().toEqualTypeOf<HTMLAnchorElement>();
  });

  test("uses the last compound of a complex selector", () => {
    expectTypeOf<ElementOf<"ul li">>().toEqualTypeOf<HTMLLIElement>();
    expectTypeOf<ElementOf<"ul > li.done">>().toEqualTypeOf<HTMLLIElement>();
    expectTypeOf<
      ElementOf<"label + input">
    >().toEqualTypeOf<HTMLInputElement>();
    expectTypeOf<ElementOf<"h2 ~ p">>().toEqualTypeOf<HTMLParagraphElement>();
    expectTypeOf<
      ElementOf<"  form   button  ">
    >().toEqualTypeOf<HTMLButtonElement>();
  });

  test("gives a union for a selector list", () => {
    expectTypeOf<ElementOf<"input, select">>().toEqualTypeOf<
      HTMLInputElement | HTMLSelectElement
    >();
    expectTypeOf<ElementOf<"form input,form textarea">>().toEqualTypeOf<
      HTMLInputElement | HTMLTextAreaElement
    >();
  });

  test("falls back to Element when the selector names no known tag", () => {
    expectTypeOf<ElementOf<".card">>().toEqualTypeOf<Element>();
    expectTypeOf<ElementOf<"#save">>().toEqualTypeOf<Element>();
    expectTypeOf<ElementOf<"*">>().toEqualTypeOf<Element>();
    expectTypeOf<ElementOf<"[data-reference]">>().toEqualTypeOf<Element>();
    expectTypeOf<ElementOf<"my-widget">>().toEqualTypeOf<Element>();
    expectTypeOf<ElementOf<"button, .card">>().toEqualTypeOf<
      HTMLButtonElement | Element
    >();
  });

  test("does not guess at functional pseudo-classes or non-literal strings", () => {
    expectTypeOf<ElementOf<"li:nth-child(2)">>().toEqualTypeOf<Element>();
    expectTypeOf<ElementOf<":is(button, a)">>().toEqualTypeOf<Element>();
    expectTypeOf<ElementOf<string>>().toEqualTypeOf<Element>();
  });
});

// Never called: these only need to compile. Calling them would need a document.
function typeChecks(): void {
  expectTypeOf(query("button.primary")).toEqualTypeOf<
    Selection<HTMLButtonElement>
  >();
  expectTypeOf(query(".card")).toEqualTypeOf<Selection<Element>>();
  expectTypeOf(query("#save", HTMLButtonElement)).toEqualTypeOf<
    Selection<HTMLButtonElement>
  >();
  expectTypeOf(query(".card").find("input")).toEqualTypeOf<
    Selection<HTMLInputElement>
  >();
  expectTypeOf(query("li").closest("ul")).toEqualTypeOf<
    Selection<HTMLUListElement>
  >();
  expectTypeOf(query(".card").as(HTMLDivElement)).toEqualTypeOf<
    Selection<HTMLDivElement>
  >();
  expectTypeOf(query("input").one()).toEqualTypeOf<HTMLInputElement>();
  expectTypeOf(query("input").at(0)).toEqualTypeOf<
    HTMLInputElement | undefined
  >();

  // Property names and values are checked against the element type.
  query("input").property("checked", true);
  expectTypeOf(query("input").property("checked")).toEqualTypeOf<
    boolean | undefined
  >();
  // @ts-expect-error `checked` is a boolean, not a string
  query("input").property("checked", "yes");
  // @ts-expect-error buttons have no `checked` property
  query("button").property("checked", true);

  // Event names and event types come from EventMap.
  query("button").on("click", (event, button) => {
    expectTypeOf(event).toEqualTypeOf<PointerEvent>();
    expectTypeOf(button).toEqualTypeOf<HTMLButtonElement>();
  });
  query("ul").on("change", "input", (event, input) => {
    expectTypeOf(event).toEqualTypeOf<Event>();
    expectTypeOf(input).toEqualTypeOf<HTMLInputElement>();
  });
  // @ts-expect-error `clik` is not an event
  query("button").on("clik", () => {});

  // Methods that need HTML elements refuse a selection that might hold anything.
  query("div").hide().css("color", "red").data("state", "open");
  query("input").value("text");
  // @ts-expect-error `.card` could be an SVG element, which has no `hidden`
  query(".card").hide();
  // @ts-expect-error a div has no value
  query("div").value();
  // @ts-expect-error `colour` is not a CSS property
  query("div").css("colour", "red");
  query("div").css("--gap", "4px");

  // Only declared custom events can be triggered by name.
  // @ts-expect-error `click` is a native event: build a MouseEvent instead
  query("button").trigger("click");
  query("button").trigger(new MouseEvent("click"));
}

void typeChecks;
