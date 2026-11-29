// Type-level selector parsing: works out which element class a CSS selector can match.
// Nothing here exists at runtime.

type Whitespace = " " | "\n" | "\t";

type Trim<Text extends string> = Text extends `${Whitespace}${infer Rest}`
  ? Trim<Rest>
  : Text extends `${infer Rest}${Whitespace}`
    ? Trim<Rest>
    : Text;

/** Drops `[attribute]` tests, whose values may contain any character. */
type StripAttributes<Text extends string> =
  Text extends `${infer Before}[${string}]${infer After}`
    ? StripAttributes<`${Before}${After}`>
    : Text;

type AfterLast<
  Text extends string,
  Separator extends string,
> = Text extends `${string}${Separator}${infer Rest}`
  ? AfterLast<Rest, Separator>
  : Text;

type Before<
  Text extends string,
  Separator extends string,
> = Text extends `${infer Head}${Separator}${string}` ? Head : Text;

/** `"ul > li.done"` becomes `"li.done"`: only the last compound decides what is matched. */
type LastCompound<Text extends string> = AfterLast<
  AfterLast<AfterLast<AfterLast<Text, " ">, ">">, "+">,
  "~"
>;

/** `"li.done"` becomes `"li"`; `".done"` becomes `""`. */
type TagOf<Compound extends string> = Before<
  Before<Before<Compound, ".">, "#">,
  ":"
>;

type ElementForTag<Tag extends string> = Tag extends keyof HTMLElementTagNameMap
  ? HTMLElementTagNameMap[Tag]
  : Tag extends keyof SVGElementTagNameMap
    ? SVGElementTagNameMap[Tag]
    : Element;

type ElementOfSingle<Selector extends string> = ElementForTag<
  TagOf<LastCompound<Trim<Selector>>>
>;

type ElementOfList<Selector extends string> =
  Selector extends `${infer First},${infer Rest}`
    ? ElementOfSingle<First> | ElementOfList<Rest>
    : ElementOfSingle<Selector>;

/**
 * The element type a selector matches, read from its tag name.
 *
 * - `"button.primary"` gives `HTMLButtonElement`
 * - `"form input, form select"` gives `HTMLInputElement | HTMLSelectElement`
 * - `".card"` and `"#save"` name no tag, so they give `Element`
 *
 * Selectors with functional pseudo-classes such as `:is(...)` are not parsed and give `Element`.
 */
export type ElementOf<Selector extends string> = string extends Selector
  ? Element
  : Selector extends `${string}(${string}`
    ? Element
    : ElementOfList<StripAttributes<Selector>>;

/** A DOM class such as `HTMLButtonElement`, used to check and narrow elements at runtime. */
export type Kind<ElementType extends Element> = new () => ElementType;
