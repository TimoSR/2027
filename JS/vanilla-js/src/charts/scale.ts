// Pure chart maths: no DOM, so it is easy to test.

export interface Datum {
  label: string;
  value: number;
}

export interface Point {
  horizontal: number;
  vertical: number;
}

/** The vertical extent a value axis is drawn across, in the chart's own units. */
export interface VerticalRange {
  top: number;
  bottom: number;
}

/** A value axis that starts at zero and ends on a round number at or above the highest value. */
export class ValueAxis {
  readonly #ticks: readonly number[];
  readonly #range: VerticalRange;

  constructor(data: readonly Datum[], range: VerticalRange) {
    this.#ticks = ValueAxis.ticksFor(ValueAxis.#highestValue(data));
    this.#range = range;
  }

  /** The round values to label, from zero upwards. */
  get ticks(): readonly number[] {
    return this.#ticks;
  }

  /** Where a value sits vertically: zero on the bottom of the range, the last tick at the top. */
  positionOf(value: number): number {
    const topValue = this.#ticks.at(-1) ?? 1;
    const height = this.#range.bottom - this.#range.top;

    return this.#range.bottom - (value / topValue) * height;
  }

  /**
   * Round axis values from zero up to at least `highestValue`, in steps of 1, 2 or 5 times a
   * power of ten: `ValueAxis.ticksFor(160)` gives `[0, 50, 100, 150, 200]`.
   */
  static ticksFor(highestValue: number, targetSteps = 4): number[] {
    if (!(highestValue > 0) || !Number.isFinite(highestValue)) return [0, 1];

    const roughStep = highestValue / targetSteps;
    const magnitude = 10 ** Math.floor(Math.log10(roughStep));
    const normalized = roughStep / magnitude;
    const factor = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
    const step = factor * magnitude;

    const ticks: number[] = [];

    for (let tick = 0; tick < highestValue; tick = ValueAxis.#tidy(tick + step)) {
      ticks.push(tick);
    }

    ticks.push(ValueAxis.#tidy(ticks.length * step));

    return ticks;
  }

  /** Removes floating-point noise such as 0.30000000000000004. */
  static #tidy(value: number): number {
    return Number(value.toFixed(10));
  }

  static #highestValue(data: readonly Datum[]): number {
    let highest = 0;

    for (const datum of data) {
      if (datum.value > highest) highest = datum.value;
    }

    return highest;
  }
}

/** Single numbers that sum a set of data up. */
export class Summary {
  static total(data: readonly Datum[]): number {
    let total = 0;

    for (const datum of data) {
      total += datum.value;
    }

    return total;
  }
}

/** Builds SVG path data from points. */
export class Path {
  /** A straight-segment line through the points. */
  static line(points: readonly Point[]): string {
    let path = "";

    for (const [index, point] of points.entries()) {
      path += `${index === 0 ? "M" : "L"}${point.horizontal.toFixed(2)} ${point.vertical.toFixed(2)}`;
    }

    return path;
  }

  /** The region between the line and a horizontal baseline. */
  static area(points: readonly Point[], baseline: number): string {
    const first = points[0];
    const last = points.at(-1);

    if (first === undefined || last === undefined) return "";

    return `${Path.line(points)}L${last.horizontal.toFixed(2)} ${baseline}L${first.horizontal.toFixed(2)} ${baseline}Z`;
  }
}

/** Moves a list of values smoothly towards another. */
export class Transition {
  /** The values part-way between two lists. `progress` runs from 0 to 1. */
  static between(from: readonly number[], to: readonly number[], progress: number): number[] {
    const values: number[] = [];

    for (const [index, target] of to.entries()) {
      const start = from[index] ?? target;
      values.push(start + (target - start) * progress);
    }

    return values;
  }
}

/** Made-up numbers for the example charts. `random` returns numbers in [0, 1), like `Math.random`. */
export class SampleData {
  static readonly #WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  static readonly #MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  /** Visits per weekday, lower at the weekend. */
  static weekdays(random: () => number = Math.random): Datum[] {
    const data: Datum[] = [];

    for (const [index, label] of SampleData.#WEEKDAYS.entries()) {
      const isWeekend = index >= 5;
      const base = isWeekend ? 25 : 55;

      data.push({ label, value: Math.round(base + random() * 45) });
    }

    return data;
  }

  /** Sign-ups per month: a random walk, so neighbouring months stay related. */
  static months(random: () => number = Math.random): Datum[] {
    const data: Datum[] = [];
    let value = 40 + random() * 40;

    for (const label of SampleData.#MONTHS) {
      value = Math.min(160, Math.max(12, value + (random() - 0.42) * 38));
      data.push({ label, value: Math.round(value) });
    }

    return data;
  }
}
