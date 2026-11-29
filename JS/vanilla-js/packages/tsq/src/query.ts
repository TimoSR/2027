import { Selection, assertKind } from "./selection.ts";
import type { ElementOf, Kind } from "./selector.ts";

/**
 * Selects elements, or wraps ones you already have.
 *
 * ```ts
 * query("button.primary")              // Selection<HTMLButtonElement>, read from the selector
 * query("#save", HTMLButtonElement)    // checked at runtime: throws if #save is not a button
 * query(".row", list)                  // search inside `list` instead of the whole document
 * query(event.target)                  // wrap an element, a list of elements, or null
 * ```
 *
 * A selector that matches nothing gives an empty selection, as in jQuery. Call `.one()` when
 * the element must exist.
 */
export function query<Selector extends string>(
  selector: Selector,
  root?: ParentNode,
): Selection<ElementOf<Selector>>;
export function query<ElementType extends Element>(
  selector: string,
  kind: Kind<ElementType>,
  root?: ParentNode,
): Selection<ElementType>;
export function query<ElementType extends Element>(
  elements: ElementType | Iterable<ElementType> | null | undefined,
): Selection<ElementType>;
export function query(
  target: string | Element | Iterable<Element> | null | undefined,
  second?: ParentNode | Kind<Element>,
  third?: ParentNode,
): Selection {
  if (target === null || target === undefined) return new Selection();
  if (target instanceof Element) return new Selection([target]);
  if (typeof target !== "string") return new Selection(target);

  const kind = typeof second === "function" ? second : undefined;
  const root = (typeof second === "function" ? third : second) ?? document;
  const found = root.querySelectorAll(target);

  if (kind !== undefined) assertKind(found, kind, `query("${target}")`);

  return new Selection(found);
}
