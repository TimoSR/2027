import type { ElementOf, Kind } from "./selector.ts";

/**
 * Event names and their event types. Add your own custom events by augmenting it:
 *
 * ```ts
 * declare module "tsq" {
 *   interface EventMap {
 *     "cart:add": CustomEvent<{ sku: string }>;
 *   }
 * }
 * ```
 */
export interface EventMap extends HTMLElementEventMap {}

/** Names in `EventMap` that are custom events, the only ones `trigger(name)` may create. */
export type CustomEventName = {
  [Type in keyof EventMap]: EventMap[Type] extends CustomEvent ? Type : never;
}[keyof EventMap];

// The brackets stop the conditional distributing, so it still yields a tuple when no custom events exist.
type DetailArguments<EventType> = [EventType] extends [
  CustomEvent<infer Detail>,
]
  ? [detail: Detail]
  : [];

/** Anything `append` and `prepend` accept. Strings are inserted as text, never parsed as HTML. */
export type Content = Node | string | Selection;

/** Camel-cased CSS properties, plus custom properties such as `--gap`. */
export type StyleName =
  | {
      [
        Name in keyof CSSStyleDeclaration
      ]: CSSStyleDeclaration[Name] extends string ? Name : never;
    }[keyof CSSStyleDeclaration & string]
  | `--${string}`;

// The overloads of `on` give listeners precise types. Its implementation accepts any of them
// (`never` parameters) and then calls them loosely, since the overloads already did the checking.
type AnyListener = (event: never, element: never) => void;
type LooseListener = (event: Event, element: Element) => void;

type Styled = HTMLElement | SVGElement;
type FormControl = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/**
 * The `this` type of a method that only works on some elements. When the selection holds
 * something else, the call fails to compile and the error shows this message.
 */
type Requires<ElementType, Needed, Self> = [ElementType] extends [Needed]
  ? Self
  : {
      error: "This method needs more specific elements. Pass a kind: query(selector, HTMLElement)";
    };

function describe(element: Element): string {
  return `<${element.tagName.toLowerCase()}>`;
}

/** Throws unless every element is an instance of `kind`. */
export function assertKind<ElementType extends Element>(
  elements: Iterable<Element>,
  kind: Kind<ElementType>,
  source: string,
): asserts elements is Iterable<ElementType> {
  for (const element of elements) {
    if (!(element instanceof kind)) {
      throw new TypeError(
        `${source} matched a ${describe(element)}, which is not a ${kind.name}`,
      );
    }
  }
}

/**
 * An ordered set of elements with chainable helpers, in the spirit of a jQuery object.
 *
 * Unlike jQuery it knows what it holds: `Selection<HTMLInputElement>` only offers what inputs
 * can do, and setters such as `property` check their values against that element type.
 */
export class Selection<
  ElementType extends Element = Element,
> implements Iterable<ElementType> {
  readonly #elements: readonly ElementType[];

  constructor(elements: Iterable<ElementType> = []) {
    this.#elements = [...new Set(elements)];
  }

  // Reading the selection ---------------------------------------------------------------------

  get length(): number {
    return this.#elements.length;
  }

  [Symbol.iterator](): Iterator<ElementType> {
    return this.#elements[Symbol.iterator]();
  }

  toArray(): ElementType[] {
    return [...this.#elements];
  }

  /** The element at `index`. Negative indexes count from the end. */
  at(index: number): ElementType | undefined {
    return this.#elements.at(index);
  }

  /** The single element in the selection. Throws if there are none, or more than one. */
  one(): ElementType {
    const [element] = this.#elements;

    if (element === undefined || this.#elements.length !== 1) {
      throw new Error(
        `Expected exactly one element, but the selection holds ${this.#elements.length}`,
      );
    }

    return element;
  }

  first(): Selection<ElementType> {
    return new Selection(this.#elements.slice(0, 1));
  }

  last(): Selection<ElementType> {
    return new Selection(this.#elements.slice(-1));
  }

  each(callback: (element: ElementType, index: number) => void): this {
    for (const [index, element] of this.#elements.entries()) {
      callback(element, index);
    }

    return this;
  }

  map<Result>(
    callback: (element: ElementType, index: number) => Result,
  ): Result[] {
    const results: Result[] = [];

    for (const [index, element] of this.#elements.entries()) {
      results.push(callback(element, index));
    }

    return results;
  }

  // Narrowing and traversal -------------------------------------------------------------------

  /** Checks at runtime that every element is a `kind`, and narrows the type to match. */
  as<Narrowed extends Element>(kind: Kind<Narrowed>): Selection<Narrowed> {
    assertKind(this.#elements, kind, "The selection");

    return new Selection<Narrowed>(this.#elements);
  }

  /** Keeps the elements that match a selector, or for which the predicate returns true. */
  filter(
    test: string | ((element: ElementType, index: number) => boolean),
  ): Selection<ElementType> {
    const kept: ElementType[] = [];

    for (const [index, element] of this.#elements.entries()) {
      const passes =
        typeof test === "string" ? element.matches(test) : test(element, index);
      if (passes) kept.push(element);
    }

    return new Selection(kept);
  }

  /** Whether any element matches the selector. */
  is(selector: string): boolean {
    for (const element of this.#elements) {
      if (element.matches(selector)) return true;
    }

    return false;
  }

  /** Descendants matching the selector. Pass a kind to check and narrow them at runtime. */
  find<Selector extends string>(
    selector: Selector,
  ): Selection<ElementOf<Selector>>;
  find<Narrowed extends Element>(
    selector: string,
    kind: Kind<Narrowed>,
  ): Selection<Narrowed>;
  find(selector: string, kind?: Kind<Element>): Selection {
    const found: Element[] = [];

    for (const element of this.#elements) {
      found.push(...element.querySelectorAll(selector));
    }

    if (kind !== undefined) assertKind(found, kind, `find("${selector}")`);

    return new Selection(found);
  }

  /** For each element, the nearest ancestor (or the element itself) matching the selector. */
  closest<Selector extends string>(
    selector: Selector,
  ): Selection<ElementOf<Selector>> {
    const found: Element[] = [];

    for (const element of this.#elements) {
      const ancestor = element.closest(selector);
      if (ancestor !== null) found.push(ancestor);
    }

    return new Selection(found) as Selection<ElementOf<Selector>>;
  }

  parent(): Selection<Element> {
    const parents: Element[] = [];

    for (const element of this.#elements) {
      if (element.parentElement !== null) parents.push(element.parentElement);
    }

    return new Selection(parents);
  }

  /** Direct children, optionally only those matching a selector. */
  children(selector?: string): Selection<Element> {
    const found: Element[] = [];

    for (const element of this.#elements) {
      for (const child of element.children) {
        if (selector === undefined || child.matches(selector))
          found.push(child);
      }
    }

    return new Selection(found);
  }

  // Content, attributes and properties --------------------------------------------------------

  /** With no argument, the combined text of every element. With one, sets the text of each. */
  text(): string;
  text(value: string | number): this;
  text(value?: string | number): string | this {
    if (value === undefined) {
      let combined = "";

      for (const element of this.#elements) {
        combined += element.textContent ?? "";
      }

      return combined;
    }

    for (const element of this.#elements) {
      element.textContent = String(value);
    }

    return this;
  }

  /**
   * Reads an attribute from the first element, or sets it on all of them.
   * `true` sets an empty attribute; `false` and `null` remove it.
   */
  attribute(name: string): string | null;
  attribute(name: string, value: string | number | boolean | null): this;
  attribute(
    name: string,
    ...values: [] | [value: string | number | boolean | null]
  ): string | null | this {
    if (values.length === 0) {
      return this.#elements[0]?.getAttribute(name) ?? null;
    }

    const [value] = values;

    for (const element of this.#elements) {
      if (value === null || value === false) {
        element.removeAttribute(name);
      } else {
        element.setAttribute(name, value === true ? "" : String(value));
      }
    }

    return this;
  }

  /**
   * Reads a DOM property from the first element, or sets it on all of them. Both the name and
   * the value are checked against the element type: `property("checked", "yes")` does not compile.
   */
  property<Key extends keyof ElementType>(key: Key): ElementType[Key] | undefined;
  property<Key extends keyof ElementType>(key: Key, value: ElementType[Key]): this;
  property<Key extends keyof ElementType>(
    key: Key,
    ...values: [] | [value: ElementType[Key]]
  ): ElementType[Key] | undefined | this {
    if (values.length === 0) {
      return this.#elements[0]?.[key];
    }

    for (const element of this.#elements) {
      element[key] = values[0];
    }

    return this;
  }

  /** Reads a `data-*` value from the first element, or sets it on all of them. */
  data(
    this: Requires<ElementType, Styled, this>,
    name: string,
  ): string | undefined;
  data(
    this: Requires<ElementType, Styled, this>,
    name: string,
    value: string,
  ): this;
  data(name: string, value?: string): string | undefined | this {
    const elements = this.#elements as readonly Element[] as readonly Styled[];

    if (value === undefined) {
      return elements[0]?.dataset[name];
    }

    for (const element of elements) {
      element.dataset[name] = value;
    }

    return this;
  }

  /** Reads the value of the first form control, or sets the value of all of them. */
  value(this: Requires<ElementType, FormControl, this>): string | undefined;
  value(this: Requires<ElementType, FormControl, this>, newValue: string): this;
  value(newValue?: string): string | undefined | this {
    const elements = this
      .#elements as readonly Element[] as readonly FormControl[];

    if (newValue === undefined) {
      return elements[0]?.value;
    }

    for (const element of elements) {
      element.value = newValue;
    }

    return this;
  }

  // Classes and styles ------------------------------------------------------------------------

  addClass(...names: string[]): this {
    for (const element of this.#elements) {
      element.classList.add(...names);
    }

    return this;
  }

  removeClass(...names: string[]): this {
    for (const element of this.#elements) {
      element.classList.remove(...names);
    }

    return this;
  }

  /** Flips a class, or forces it on (`true`) or off (`false`). */
  toggleClass(name: string, force?: boolean): this {
    for (const element of this.#elements) {
      element.classList.toggle(name, force);
    }

    return this;
  }

  /** Whether any element has the class. */
  hasClass(name: string): boolean {
    for (const element of this.#elements) {
      if (element.classList.contains(name)) return true;
    }

    return false;
  }

  /** Reads a computed style from the first element, or sets an inline style on all of them. */
  css(
    this: Requires<ElementType, Styled, this>,
    name: StyleName,
  ): string | undefined;
  css(
    this: Requires<ElementType, Styled, this>,
    name: StyleName,
    value: string,
  ): this;
  css(name: StyleName, value?: string): string | undefined | this {
    const elements = this.#elements as readonly Element[] as readonly Styled[];
    const isCustomProperty = name.startsWith("--");

    if (value === undefined) {
      const [element] = elements;
      if (element === undefined) return undefined;

      const computed = getComputedStyle(element);

      return isCustomProperty
        ? computed.getPropertyValue(name)
        : String(computed[name as keyof CSSStyleDeclaration]);
    }

    for (const element of elements) {
      if (isCustomProperty) {
        element.style.setProperty(name, value);
      } else {
        (element.style as unknown as Record<string, string>)[name] = value;
      }
    }

    return this;
  }

  /** Shows the elements by clearing the `hidden` attribute. */
  show(this: Requires<ElementType, HTMLElement, this>): this;
  show(): this {
    return this.#setHidden(false);
  }

  /** Hides the elements with the `hidden` attribute. */
  hide(this: Requires<ElementType, HTMLElement, this>): this;
  hide(): this {
    return this.#setHidden(true);
  }

  /** Flips visibility, or forces the elements shown (`true`) or hidden (`false`). */
  toggle(this: Requires<ElementType, HTMLElement, this>, shown?: boolean): this;
  toggle(shown?: boolean): this {
    for (const element of this
      .#elements as readonly Element[] as readonly HTMLElement[]) {
      element.hidden = shown === undefined ? !element.hidden : !shown;
    }

    return this;
  }

  /** Moves keyboard focus to the first element. */
  focus(this: Requires<ElementType, Styled, this>): this;
  focus(): this {
    const [element] = this.#elements as readonly Element[] as readonly Styled[];
    element?.focus();

    return this;
  }

  // Changing the tree -------------------------------------------------------------------------

  /** Adds content at the end of every element. Nodes are cloned for all but the last target. */
  append(...content: Content[]): this {
    return this.#insert(content, (target, nodes) => target.append(...nodes));
  }

  /** Adds content at the start of every element. Nodes are cloned for all but the last target. */
  prepend(...content: Content[]): this {
    return this.#insert(content, (target, nodes) => target.prepend(...nodes));
  }

  /** Removes every child of every element. */
  empty(): this {
    for (const element of this.#elements) {
      element.replaceChildren();
    }

    return this;
  }

  /** Takes the elements out of the document. The selection still holds them. */
  remove(): this {
    for (const element of this.#elements) {
      element.remove();
    }

    return this;
  }

  // Events ------------------------------------------------------------------------------------

  /**
   * Listens for an event on every element. With a selector as the second argument, listens for
   * events from matching descendants instead, including ones added later.
   *
   * To stop listening, pass `{ signal }` from an `AbortController`.
   */
  on<Type extends keyof EventMap>(
    type: Type,
    listener: (event: EventMap[Type], element: ElementType) => void,
    options?: AddEventListenerOptions,
  ): this;
  on<Type extends keyof EventMap, Selector extends string>(
    type: Type,
    selector: Selector,
    listener: (event: EventMap[Type], matched: ElementOf<Selector>) => void,
    options?: AddEventListenerOptions,
  ): this;
  on(
    type: string,
    second: string | AnyListener,
    third?: AnyListener | AddEventListenerOptions,
    fourth?: AddEventListenerOptions,
  ): this {
    for (const element of this.#elements) {
      if (typeof second !== "string") {
        const listener = second as LooseListener;

        element.addEventListener(
          type,
          (event) => listener(event, element),
          third as AddEventListenerOptions,
        );
        continue;
      }

      const listener = third as LooseListener;

      element.addEventListener(
        type,
        (event) => {
          if (!(event.target instanceof Element)) return;

          const matched = event.target.closest(second);
          const isDescendant =
            matched !== null &&
            matched !== element &&
            element.contains(matched);

          if (isDescendant) listener(event, matched);
        },
        fourth,
      );
    }

    return this;
  }

  /**
   * Dispatches an event on every element. Pass an `Event` you built, or the name of a custom
   * event from `EventMap` together with its detail. The event bubbles and can be cancelled.
   */
  trigger(event: Event): this;
  trigger<Type extends CustomEventName>(
    type: Type,
    ...detail: DetailArguments<EventMap[Type]>
  ): this;
  trigger(eventOrType: Event | string, ...details: unknown[]): this {
    for (const element of this.#elements) {
      const event =
        typeof eventOrType === "string"
          ? new CustomEvent(eventOrType, {
              bubbles: true,
              cancelable: true,
              detail: details[0],
            })
          : eventOrType;

      element.dispatchEvent(event);
    }

    return this;
  }

  // Internals ---------------------------------------------------------------------------------

  #setHidden(hidden: boolean): this {
    for (const element of this
      .#elements as readonly Element[] as readonly HTMLElement[]) {
      element.hidden = hidden;
    }

    return this;
  }

  #insert(
    content: Content[],
    place: (target: Element, nodes: (Node | string)[]) => void,
  ): this {
    const sources: (Node | string)[] = [];

    for (const item of content) {
      if (item instanceof Selection) {
        sources.push(...item);
      } else {
        sources.push(item);
      }
    }

    const lastIndex = this.#elements.length - 1;

    for (const [index, target] of this.#elements.entries()) {
      const nodes: (Node | string)[] = [];

      for (const source of sources) {
        const mustClone = typeof source !== "string" && index !== lastIndex;
        nodes.push(mustClone ? source.cloneNode(true) : source);
      }

      place(target, nodes);
    }

    return this;
  }
}
