import type { Kind } from "./selector.ts";

/** Maps each `data-reference` name to the DOM class its element must be. */
export type ReferenceSchema = Record<string, Kind<Element>>;

/** The object `references` returns: one correctly typed element per name in the schema. */
export type References<Schema extends ReferenceSchema> = {
  readonly [Name in keyof Schema]: InstanceType<Schema[Name]>;
};

function isIterable(
  value: ParentNode | Iterable<ParentNode>,
): value is Iterable<ParentNode> {
  return !(value instanceof Node) && Symbol.iterator in value;
}

/** Every element carrying `data-reference` in the given roots, the roots themselves included. */
function collect(roots: Iterable<ParentNode>): Map<string, Element[]> {
  const byName = new Map<string, Element[]>();

  function add(element: Element): void {
    const name = element.getAttribute("data-reference") ?? "";
    const sameName = byName.get(name);

    if (sameName === undefined) {
      byName.set(name, [element]);
    } else {
      sameName.push(element);
    }
  }

  for (const root of roots) {
    // A scope element's own name belongs to the scope outside it, not to its contents.
    const ownsItsName = root instanceof Element && root.hasAttribute("data-reference") && !root.hasAttribute("data-scope");

    if (ownsItsName) add(root);

    for (const element of root.querySelectorAll("[data-reference]")) {
      // Anything inside a nested data-scope belongs to that scope, not to this one.
      const scope = element.parentElement?.closest("[data-scope]") ?? null;
      const isInNestedScope = scope !== null && scope !== root && root.contains(scope);

      if (!isInNestedScope) add(element);
    }
  }

  return byName;
}

/**
 * Looks up the elements a piece of markup marks with `data-reference`, and returns them as one typed
 * object. Declare each name once, with the class you expect:
 *
 * ```ts
 * const view = references(card, { amount: HTMLOutputElement, addButton: HTMLButtonElement });
 * view.addButton.disabled = true;     // HTMLButtonElement; a misspelt name does not compile
 * ```
 *
 * The markup and the schema are checked against each other, in both directions, when this runs.
 * It throws if a name is missing, appears twice, is the wrong kind of element, or is in the
 * markup but not in the schema. Only the given roots are searched, so two copies of the same
 * markup on one page do not collide the way ids would.
 *
 * An element with `data-scope` starts a scope of its own: names inside it are left for a
 * separate `references` call on that element. The element's own `data-reference`, if it has one, belongs to
 * the scope outside it.
 */
export function references<Schema extends ReferenceSchema>(
  roots: ParentNode | Iterable<ParentNode>,
  schema: Schema,
): References<Schema> {
  const byName = collect(isIterable(roots) ? roots : [roots]);
  const found: Record<string, Element> = {};

  for (const [name, kind] of Object.entries(schema)) {
    const matches = byName.get(name) ?? [];
    const [element] = matches;

    if (element === undefined) {
      throw new Error(`No element has data-reference="${name}"`);
    }

    if (matches.length > 1) {
      throw new Error(
        `${matches.length} elements have data-reference="${name}", expected one`,
      );
    }

    // Read the tag first: once the check below fails, TypeScript no longer knows what `element` is.
    const tag = element.tagName.toLowerCase();

    if (!(element instanceof kind)) {
      throw new TypeError(
        `data-reference="${name}" is a <${tag}>, which is not a ${kind.name}`,
      );
    }

    found[name] = element;
    byName.delete(name);
  }

  for (const name of byName.keys()) {
    throw new Error(
      `The markup has data-reference="${name}", which the schema does not declare`,
    );
  }

  return found as References<Schema>;
}
