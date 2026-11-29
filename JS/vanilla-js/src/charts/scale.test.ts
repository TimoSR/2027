import { describe, expect, test } from "bun:test";

import { Path, SampleData, Summary, Transition, ValueAxis, type Datum } from "./scale";

/** A repeatable stand-in for Math.random that walks through the given numbers. */
function sequence(values: number[]): () => number {
  let index = 0;

  return () => {
    const value = values[index % values.length] ?? 0;
    index += 1;

    return value;
  };
}

function dataWithValues(values: number[]): Datum[] {
  return values.map((value, index) => ({ label: `item ${index}`, value }));
}

describe("ValueAxis.ticksFor", () => {
  test("uses steps of 1, 2 or 5 times a power of ten", () => {
    expect(ValueAxis.ticksFor(87)).toEqual([0, 50, 100]);
    expect(ValueAxis.ticksFor(40)).toEqual([0, 10, 20, 30, 40]);
    expect(ValueAxis.ticksFor(160)).toEqual([0, 50, 100, 150, 200]);
    expect(ValueAxis.ticksFor(7)).toEqual([0, 2, 4, 6, 8]);
  });

  test("always starts at zero and reaches the maximum", () => {
    for (const highest of [1, 3, 9, 12, 55, 99, 100, 101, 999, 12_345]) {
      const ticks = ValueAxis.ticksFor(highest);

      expect(ticks[0]).toBe(0);
      expect(ticks.at(-1)).toBeGreaterThanOrEqual(highest);
    }
  });

  test("does not overshoot by more than one step", () => {
    for (const highest of [1, 3, 9, 12, 55, 99, 100, 101, 999]) {
      const ticks = ValueAxis.ticksFor(highest);
      const step = (ticks[1] ?? 0) - (ticks[0] ?? 0);

      expect((ticks.at(-1) ?? 0) - highest).toBeLessThan(step);
    }
  });

  test("handles fractions without floating-point noise", () => {
    expect(ValueAxis.ticksFor(0.3)).toEqual([0, 0.1, 0.2, 0.3]);
  });

  test("falls back to a unit axis when there is nothing to show", () => {
    expect(ValueAxis.ticksFor(0)).toEqual([0, 1]);
    expect(ValueAxis.ticksFor(-5)).toEqual([0, 1]);
    expect(ValueAxis.ticksFor(Number.NaN)).toEqual([0, 1]);
    expect(ValueAxis.ticksFor(Number.POSITIVE_INFINITY)).toEqual([0, 1]);
  });
});

describe("ValueAxis", () => {
  const range = { top: 20, bottom: 220 };

  test("takes its ticks from the highest value in the data", () => {
    expect(new ValueAxis(dataWithValues([3, 87, 40]), range).ticks).toEqual([0, 50, 100]);
  });

  test("puts zero on the bottom of the range and the last tick at the top", () => {
    const valueAxis = new ValueAxis(dataWithValues([87]), range);

    expect(valueAxis.positionOf(0)).toBe(220);
    expect(valueAxis.positionOf(100)).toBe(20);
    expect(valueAxis.positionOf(50)).toBe(120);
  });

  test("still works with no data", () => {
    const valueAxis = new ValueAxis([], range);

    expect(valueAxis.ticks).toEqual([0, 1]);
    expect(valueAxis.positionOf(0)).toBe(220);
  });
});

describe("Summary.total", () => {
  test("adds the values up, and is zero for no data", () => {
    expect(Summary.total(dataWithValues([3, 87, 40]))).toBe(130);
    expect(Summary.total([])).toBe(0);
  });
});

describe("Transition.between", () => {
  test("returns the start, the end, and the values in between", () => {
    expect(Transition.between([0, 10], [10, 30], 0)).toEqual([0, 10]);
    expect(Transition.between([0, 10], [10, 30], 0.5)).toEqual([5, 20]);
    expect(Transition.between([0, 10], [10, 30], 1)).toEqual([10, 30]);
  });

  test("never leaves the span between the start and the end", () => {
    for (const progress of [0, 0.1, 0.37, 0.5, 0.82, 1]) {
      const [value] = Transition.between([22], [174], progress);

      expect(value).toBeGreaterThanOrEqual(22);
      expect(value).toBeLessThanOrEqual(174);
    }
  });

  test("treats a missing start value as already at its target", () => {
    expect(Transition.between([0], [10, 30], 0.5)).toEqual([5, 30]);
  });
});

describe("Path", () => {
  const points = [
    { horizontal: 0, vertical: 10 },
    { horizontal: 5, vertical: 2.5 },
    { horizontal: 10, vertical: 8 },
  ];

  test("line draws straight segments through the points", () => {
    expect(Path.line(points)).toBe("M0.00 10.00L5.00 2.50L10.00 8.00");
    expect(Path.line([])).toBe("");
  });

  test("area closes the shape down to the baseline", () => {
    expect(Path.area(points, 20)).toBe("M0.00 10.00L5.00 2.50L10.00 8.00L10.00 20L0.00 20Z");
    expect(Path.area([], 20)).toBe("");
  });
});

describe("SampleData", () => {
  test("weekdays: seven whole numbers, lower at the weekend", () => {
    const data = SampleData.weekdays(sequence([0.5]));

    expect(data.map((datum) => datum.label)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
    expect(data.map((datum) => datum.value)).toEqual([78, 78, 78, 78, 78, 48, 48]);
  });

  test("months: twelve whole numbers that stay inside the chart's range", () => {
    for (const random of [sequence([0]), sequence([0.999]), sequence([0.1, 0.9, 0.4])]) {
      const data = SampleData.months(random);

      expect(data.length).toBe(12);

      for (const datum of data) {
        expect(Number.isInteger(datum.value)).toBe(true);
        expect(datum.value).toBeGreaterThanOrEqual(12);
        expect(datum.value).toBeLessThanOrEqual(160);
      }
    }
  });
});
