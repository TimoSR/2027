/** Respects the visitor's "reduce motion" setting. */
export class Motion {
  static readonly #reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  /** Whether the visitor asked for less motion. Decorative animation should not run at all. */
  static get isReduced(): boolean {
    return Motion.#reducedMotionQuery.matches;
  }

  /** The duration to give an animation: `milliseconds`, or zero for people who asked for less motion. */
  static duration(milliseconds: number): number {
    return Motion.#reducedMotionQuery.matches ? 0 : milliseconds;
  }
}
