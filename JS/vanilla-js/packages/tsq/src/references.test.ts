import { describe, expect, expectTypeOf, test } from "bun:test";

import { parse, ready } from "./document.ts";
import { references } from "./references.ts";
import { setBody, useDom } from "./testing/dom.ts";

const CARD = `
  <article data-reference="card">
    <output data-reference="amount">0</output>
    <button data-reference="addButton" type="button">+</button>
  </article>
`;

// A function, because the DOM classes only exist once a test has started.
function cardSchema() {
  return {
    card: HTMLElement,
    amount: HTMLOutputElement,
    addButton: HTMLButtonElement,
  };
}

describe("references", () => {
  useDom();

  test("returns one typed element per name", () => {
    setBody(CARD);

    const view = references(document.body, cardSchema());

    expectTypeOf(view.amount).toEqualTypeOf<HTMLOutputElement>();
    expectTypeOf(view.addButton).toEqualTypeOf<HTMLButtonElement>();
    expect(view.amount.value).toBe("0");
    expect(view.addButton.type).toBe("button");
    expect(view.card.tagName).toBe("ARTICLE");
  });

  test("includes the root itself when it carries data-reference", () => {
    setBody(CARD);

    const card = document.querySelector("article");
    if (card === null) throw new Error("test markup has no article");

    expect(references(card, cardSchema()).card).toBe(card);
  });

  test("works on a fragment that is not in the document yet", () => {
    const view = references(parse(CARD), cardSchema());

    expect(view.addButton.isConnected).toBe(false);
  });

  test("accepts several roots", () => {
    setBody(
      `<header><h1 data-reference="title">Hi</h1></header><footer><small data-reference="note">Bye</small></footer>`,
    );

    const view = references(document.body.children, {
      title: HTMLHeadingElement,
      note: HTMLElement,
    });

    expect(view.title.textContent).toBe("Hi");
    expect(view.note.textContent).toBe("Bye");
  });

  test("only searches the given roots, so repeated markup does not collide", () => {
    setBody(`<section>${CARD}</section><section>${CARD}</section>`);

    const [first, second] = document.querySelectorAll("section");
    if (first === undefined || second === undefined)
      throw new Error("test markup has no sections");

    expect(references(first, cardSchema()).addButton).not.toBe(
      references(second, cardSchema()).addButton,
    );
  });

  test("throws when a name is missing from the markup", () => {
    setBody(
      `<article data-reference="card"><output data-reference="amount"></output></article>`,
    );

    expect(() => references(document.body, cardSchema())).toThrow(
      'No element has data-reference="addButton"',
    );
  });

  test("throws when a name appears twice", () => {
    setBody(`${CARD}<button data-reference="addButton"></button>`);

    expect(() => references(document.body, cardSchema())).toThrow(
      '2 elements have data-reference="addButton"',
    );
  });

  test("throws when an element is the wrong kind", () => {
    setBody(CARD.replace("<output", "<span").replace("</output>", "</span>"));

    expect(() => references(document.body, cardSchema())).toThrow(TypeError);
    expect(() => references(document.body, cardSchema())).toThrow(
      'data-reference="amount" is a <span>, which is not a HTMLOutputElement',
    );
  });

  test("throws when the markup has a name the schema does not declare", () => {
    setBody(`${CARD}<i data-reference="extra"></i>`);

    expect(() => references(document.body, cardSchema())).toThrow(
      'data-reference="extra", which the schema does not declare',
    );
  });

  test("leaves the contents of a nested data-scope to a separate call", () => {
    setBody(`
      <section>
        <h2 data-reference="title">Charts</h2>
        <figure data-reference="first" data-scope><svg data-reference="plot"></svg></figure>
        <figure data-reference="second" data-scope><svg data-reference="plot"></svg></figure>
      </section>
    `);

    const outer = references(document.body, { title: HTMLHeadingElement, first: HTMLElement, second: HTMLElement });
    const first = references(outer.first, { plot: SVGSVGElement });
    const second = references(outer.second, { plot: SVGSVGElement });

    expect(first.plot).not.toBe(second.plot);
    expect(first.plot.parentElement).toBe(outer.first);
  });

  test("a scope nested two levels down is still skipped by the outermost call", () => {
    setBody(`<div data-scope><p data-reference="outer"></p><div data-scope><p data-reference="inner"></p></div></div>`);

    expect(() => references(document.body, {})).not.toThrow();
  });

  test("does not look inside nested templates", () => {
    setBody(`${CARD}<template><li data-reference="row"></li></template>`);

    expect(() => references(document.body, cardSchema())).not.toThrow();
  });
});

describe("parse", () => {
  useDom();

  test("builds detached nodes from markup", () => {
    const fragment = parse(`<p>one</p><p>two</p>`);

    expect(fragment.children.length).toBe(2);
    expect(fragment.firstElementChild?.isConnected).toBe(false);
  });
});

describe("ready", () => {
  useDom();

  test("resolves once the document is parsed", async () => {
    await expect(ready()).resolves.toBeUndefined();
  });
});
