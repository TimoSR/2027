import { describe, expect, test } from "bun:test";

import { CellGrid, type Cell } from "./grid";

const STRAIGHT_ACROSS = { horizontal: 1, vertical: 0 };

/** The filled cells as "column,row" strings, which are easy to compare. */
function positions(cells: Cell[]): string[] {
  return cells.map((cell) => `${cell.column},${cell.row}`);
}

describe("CellGrid", () => {
  test("has enough cells to cover the whole area", () => {
    const grid = new CellGrid(95, 41, 10);

    expect(grid.columns).toBe(10);
    expect(grid.rows).toBe(5);
    expect(grid.filledCells()).toEqual([]);
  });

  test("stamp fills the cells whose centres are inside the circle", () => {
    const grid = new CellGrid(100, 100, 10);

    grid.stamp({ horizontal: 50, vertical: 50 }, 8, STRAIGHT_ACROSS, "white", "white", 1);

    expect(positions(grid.filledCells())).toEqual(["4,4", "5,4", "4,5", "5,5"]);
  });

  test("stamp paints each side of the dividing direction differently", () => {
    const grid = new CellGrid(100, 100, 10);

    grid.stamp({ horizontal: 50, vertical: 50 }, 8, STRAIGHT_ACROSS, "orange", "white", 1);

    const paints = grid.filledCells().map((cell) => `${cell.column}:${cell.paint}`);

    expect(paints).toEqual(["4:orange", "5:white", "4:orange", "5:white"]);
  });

  test("cells near the edge of a stamp are fainter than cells near its centre", () => {
    const grid = new CellGrid(200, 200, 10);

    grid.stamp({ horizontal: 105, vertical: 105 }, 32, STRAIGHT_ACROSS, "white", "white", 1);

    const cells = grid.filledCells();
    const centre = cells.find((cell) => cell.column === 10 && cell.row === 10);
    const rim = cells.find((cell) => cell.column === 13 && cell.row === 10);

    expect(centre?.opacity).toBe(1);
    expect(rim?.opacity).toBe(0.5);
  });

  test("a more solid stamp covers a fainter one, but not the other way round", () => {
    const grid = new CellGrid(100, 100, 10);
    const center = { horizontal: 55, vertical: 55 };

    grid.stamp(center, 4, STRAIGHT_ACROSS, "fin", "fin", 0.45);
    grid.stamp(center, 4, STRAIGHT_ACROSS, "white", "white", 1);
    grid.stamp(center, 4, STRAIGHT_ACROSS, "fin", "fin", 0.45);

    expect(grid.filledCells()).toEqual([{ column: 5, row: 5, paint: "white", opacity: 1 }]);
  });

  test("mark paints one cell over whatever is there", () => {
    const grid = new CellGrid(100, 100, 10);
    const center = { horizontal: 55, vertical: 55 };

    grid.stamp(center, 4, STRAIGHT_ACROSS, "white", "white", 1);
    grid.mark(center, "eye");

    expect(grid.filledCells()).toEqual([{ column: 5, row: 5, paint: "eye", opacity: 1 }]);
  });

  test("dot paints one cell, but never over a more solid one", () => {
    const grid = new CellGrid(100, 100, 10);
    const center = { horizontal: 55, vertical: 55 };

    grid.dot(center, "water", 0.3);
    expect(grid.filledCells()).toEqual([{ column: 5, row: 5, paint: "water", opacity: expect.closeTo(0.3) }]);

    grid.stamp(center, 4, STRAIGHT_ACROSS, "white", "white", 1);
    grid.dot(center, "water", 0.3);
    grid.dot({ horizontal: -5, vertical: 5 }, "water", 0.3);

    expect(grid.filledCells()).toEqual([{ column: 5, row: 5, paint: "white", opacity: 1 }]);
  });

  test("ring paints a closed loop of cells around an empty middle", () => {
    const grid = new CellGrid(200, 200, 10);

    grid.ring({ horizontal: 105, vertical: 105 }, 40, "water", 0.5);

    const filled = positions(grid.filledCells());

    expect(filled).toContain("14,10");
    expect(filled).toContain("6,10");
    expect(filled).toContain("10,14");
    expect(filled).toContain("10,6");
    expect(filled).not.toContain("10,10");
    expect(filled.length).toBeGreaterThan(16);
  });

  test("shapes that hang over the edge are clipped, and marks outside are ignored", () => {
    const grid = new CellGrid(30, 30, 10);

    grid.stamp({ horizontal: -2, vertical: 15 }, 12, STRAIGHT_ACROSS, "gold", "gold", 1);
    grid.stamp({ horizontal: 500, vertical: 500 }, 12, STRAIGHT_ACROSS, "gold", "gold", 1);
    grid.mark({ horizontal: -5, vertical: 5 }, "eye");
    grid.mark({ horizontal: 5, vertical: 31 }, "eye");

    expect(positions(grid.filledCells())).toEqual(["0,1"]);
  });

  test("clear empties the grid", () => {
    const grid = new CellGrid(100, 100, 10);

    grid.stamp({ horizontal: 50, vertical: 50 }, 20, STRAIGHT_ACROSS, "white", "white", 1);
    grid.clear();

    expect(grid.filledCells()).toEqual([]);
  });
});
