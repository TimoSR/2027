/** The paints a cell can be filled with. The page's stylesheet decides the actual colours. */
export type Paint = "white" | "orange" | "red" | "gold" | "fin" | "eye" | "water" | "shadow";

export interface Point {
  horizontal: number;
  vertical: number;
}

/** The colour to use for each paint. */
export type Palette = Record<Paint, string>;

/** One filled cell: where it is, what it is painted with, and how solid it is. */
export interface Cell {
  column: number;
  row: number;
  paint: Paint;
  opacity: number;
}

/**
 * A grid of square cells that shapes are stamped onto, like a low-resolution screen.
 * Everything the aquarium draws goes through it, which is what gives the koi their blocky look.
 */
export class CellGrid {
  static readonly #PAINTS: readonly Paint[] = ["white", "orange", "red", "gold", "fin", "eye", "water", "shadow"];

  /** Cells this close to the edge of a stamp are drawn fainter, to soften the outline. */
  static readonly #EDGE_STARTS_AT = 0.72;
  static readonly #EDGE_OPACITY = 0.5;

  readonly #cellSize: number;
  readonly #columns: number;
  readonly #rows: number;

  /** How solid each cell is. Zero means empty. */
  readonly #opacities: Float32Array;

  /** Which paint each cell has, as an index into the list of paints. */
  readonly #paints: Uint8Array;

  constructor(width: number, height: number, cellSize: number) {
    this.#cellSize = cellSize;
    this.#columns = Math.max(1, Math.ceil(width / cellSize));
    this.#rows = Math.max(1, Math.ceil(height / cellSize));
    this.#opacities = new Float32Array(this.#columns * this.#rows);
    this.#paints = new Uint8Array(this.#columns * this.#rows);
  }

  get columns(): number {
    return this.#columns;
  }

  get rows(): number {
    return this.#rows;
  }

  clear(): void {
    this.#opacities.fill(0);
  }

  /**
   * Fills the cells whose centres lie inside a circle. `across` is a direction through the
   * circle's centre: cells on one side of it get `leftPaint`, cells on the other `rightPaint`.
   * A cell that is already more solid than this stamp is left alone, so bodies cover fins.
   */
  stamp(center: Point, radius: number, across: Point, leftPaint: Paint, rightPaint: Paint, opacity: number): void {
    const firstColumn = Math.max(0, Math.floor((center.horizontal - radius) / this.#cellSize));
    const lastColumn = Math.min(this.#columns - 1, Math.floor((center.horizontal + radius) / this.#cellSize));
    const firstRow = Math.max(0, Math.floor((center.vertical - radius) / this.#cellSize));
    const lastRow = Math.min(this.#rows - 1, Math.floor((center.vertical + radius) / this.#cellSize));

    for (let row = firstRow; row <= lastRow; row += 1) {
      for (let column = firstColumn; column <= lastColumn; column += 1) {
        const offsetHorizontal = (column + 0.5) * this.#cellSize - center.horizontal;
        const offsetVertical = (row + 0.5) * this.#cellSize - center.vertical;
        const distance = Math.hypot(offsetHorizontal, offsetVertical);

        if (distance > radius) continue;

        const isEdge = distance / radius > CellGrid.#EDGE_STARTS_AT;
        const cellOpacity = isEdge ? opacity * CellGrid.#EDGE_OPACITY : opacity;
        const index = row * this.#columns + column;

        if (cellOpacity <= (this.#opacities[index] ?? 0)) continue;

        const side = offsetHorizontal * across.horizontal + offsetVertical * across.vertical;

        this.#opacities[index] = cellOpacity;
        this.#paints[index] = CellGrid.#PAINTS.indexOf(side < 0 ? leftPaint : rightPaint);
      }
    }
  }

  /** Paints the single cell under a point, unless that cell is already more solid. Used for specks. */
  dot(point: Point, paint: Paint, opacity: number): void {
    const column = Math.floor(point.horizontal / this.#cellSize);
    const row = Math.floor(point.vertical / this.#cellSize);

    if (column < 0 || column >= this.#columns || row < 0 || row >= this.#rows) return;

    const index = row * this.#columns + column;

    if (opacity <= (this.#opacities[index] ?? 0)) return;

    this.#opacities[index] = opacity;
    this.#paints[index] = CellGrid.#PAINTS.indexOf(paint);
  }

  /** Paints the cells along a circle, one cell thick. Used for ripples. */
  ring(center: Point, radius: number, paint: Paint, opacity: number): void {
    // Enough steps that neighbouring samples are never more than half a cell apart.
    const steps = Math.max(8, Math.ceil((radius * Math.PI * 2) / (this.#cellSize * 0.5)));

    for (let step = 0; step < steps; step += 1) {
      const angle = (step / steps) * Math.PI * 2;

      this.dot(
        { horizontal: center.horizontal + Math.cos(angle) * radius, vertical: center.vertical + Math.sin(angle) * radius },
        paint,
        opacity,
      );
    }
  }

  /** Paints the single cell under a point, over whatever is there. Used for eyes. */
  mark(point: Point, paint: Paint): void {
    const column = Math.floor(point.horizontal / this.#cellSize);
    const row = Math.floor(point.vertical / this.#cellSize);

    if (column < 0 || column >= this.#columns || row < 0 || row >= this.#rows) return;

    const index = row * this.#columns + column;

    this.#opacities[index] = 1;
    this.#paints[index] = CellGrid.#PAINTS.indexOf(paint);
  }

  /** Every filled cell, row by row. */
  filledCells(): Cell[] {
    const cells: Cell[] = [];

    for (const [index, opacity] of this.#opacities.entries()) {
      const paint = CellGrid.#PAINTS[this.#paints[index] ?? 0];

      if (opacity === 0 || paint === undefined) continue;

      cells.push({ column: index % this.#columns, row: Math.floor(index / this.#columns), paint, opacity });
    }

    return cells;
  }

  /** Draws the filled cells as squares, each inset by a pixel so the grid shows between them. */
  draw(context: CanvasRenderingContext2D, palette: Palette): void {
    const inset = 1;
    const side = this.#cellSize - inset;

    for (const cell of this.filledCells()) {
      context.globalAlpha = cell.opacity;
      context.fillStyle = palette[cell.paint];
      context.fillRect(cell.column * this.#cellSize + inset, cell.row * this.#cellSize + inset, side, side);
    }

    context.globalAlpha = 1;
  }
}
