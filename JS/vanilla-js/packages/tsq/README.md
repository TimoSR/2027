# tsq

A small, typed take on jQuery for modern browsers. It keeps the part of jQuery that is still
pleasant — select some elements, then chain calls on them — and uses TypeScript to know what
those elements are.

- ES modules only, no global `$`, no dependencies.
- Written for TypeScript 7 (the native `tsgo` compiler). The build is plain `tsc`.
- The compiled output runs in a browser as-is: no bundler needed.

## Selecting

```ts
import { query } from "tsq";

query("button.primary"); // Selection<HTMLButtonElement>, read from the selector
query("ul > li"); // Selection<HTMLLIElement>
query("input, select"); // Selection<HTMLInputElement | HTMLSelectElement>
query(".card"); // Selection<Element>: the selector names no tag
query(".card", HTMLDivElement); // Selection<HTMLDivElement>, checked at runtime
query(".row", list); // search inside `list`
query(event.target); // wrap an element, a list of elements, or null
```

The type comes from the tag name in the selector. When there is none, pass the class you expect
as the second argument: `query` then throws if a match is anything else, so the type is never a
guess.

Like jQuery, a selector that matches nothing gives an empty selection and calls on it do
nothing. When an element must exist, ask for it: `query("#save", HTMLButtonElement).one()`
throws unless there is exactly one.

## Chaining

```ts
query("li.task")
  .filter(".done")
  .addClass("faded")
  .attribute("aria-hidden", true)
  .find("input")
  .property("checked", true); // name and value are checked against HTMLInputElement
```

| Group     | Methods                                                                                   |
| --------- | ----------------------------------------------------------------------------------------- |
| Reading   | `length`, `at`, `one`, `first`, `last`, `each`, `map`, `toArray`, iteration with `for…of` |
| Traversal | `find`, `closest`, `parent`, `children`, `filter`, `is`, `as`                             |
| Content   | `text`, `attribute`, `property`, `data`, `value`                                                     |
| Style     | `addClass`, `removeClass`, `toggleClass`, `hasClass`, `css`, `show`, `hide`, `toggle`     |
| Tree      | `append`, `prepend`, `empty`, `remove`                                                    |
| Events    | `on`, `trigger`                                                                           |
| Other     | `focus`                                                                                   |

Some methods only make sense for some elements, and the compiler enforces it: `hide()` needs
HTML elements, `value()` needs form controls. `query(".card").hide()` does not compile, because
`.card` could be an SVG element; `query(".card", HTMLElement).hide()` does.

## Events

```ts
query("button").on("click", (event, button) => {
  // event: PointerEvent, button: HTMLButtonElement
});

// Delegated: one listener on the list, fired for matching descendants, including future ones.
query("#tasks").on("change", "input", (event, input) => {
  // input: HTMLInputElement
});

// There is no `off`. Pass a signal and abort it.
const controller = new AbortController();
query(window.document.body).on("keydown", onKey, { signal: controller.signal });
controller.abort();
```

Custom events are declared once, and are then typed everywhere:

```ts
declare module "tsq" {
  interface EventMap {
    "cart:add": CustomEvent<{ sku: string }>;
  }
}

query("#cart").on("cart:add", (event) => console.log(event.detail.sku));
query("#buy").trigger("cart:add", { sku: "A-1" });
```

## Typed references

For markup you own, `references` replaces a run of lookups with one declaration:

```html
<article>
  <output data-reference="amount">0</output>
  <button data-reference="addButton" type="button">+</button>
</article>
```

```ts
import { references } from "tsq";

const view = references(card, {
  amount: HTMLOutputElement,
  addButton: HTMLButtonElement,
});

view.addButton.disabled = true; // a real HTMLButtonElement
view.addButon; // does not compile
```

When it runs, `references` checks the markup and the schema against each other in both directions: it
throws if a name is missing, duplicated, the wrong kind of element, or present in the markup but
not declared. It only searches the roots you give it, so the same markup can appear twice on a
page.

To reuse the same names in repeated parts of one piece of markup, mark each part with
`data-scope`. An outer `references` call skips what is inside a scope, and you call `references` again on the
scope element itself:

```html
<figure data-reference="first" data-scope><svg data-reference="plot"></svg></figure>
<figure data-reference="second" data-scope><svg data-reference="plot"></svg></figure>
```

## Differences from jQuery

- **No HTML strings.** `append("<b>hi</b>")` inserts that text literally. Use `parse(markup)`
  for markup you trust.
- **No `html()`, `ajax`, or animation queue.** Use `fetch` and the Web Animations API.
- **No `off`.** Use an `AbortSignal`.
- **Visibility uses the `hidden` attribute**, not inline `display` styles.
- **`ready()` returns a promise**: `await ready()`.

## Development

Inside this workspace the package resolves straight to `src/index.ts`, so the app always runs the
current source and there is no build step to forget. `publishConfig` swaps in the compiled `dist/`
entry points when the package is published.

```sh
bun test packages/tsq     # unit tests, run against happy-dom
bun run typecheck         # also runs the type-level tests in selector.test.ts
bun run build:tsq         # emits dist/ as ES modules with .d.ts files
```
