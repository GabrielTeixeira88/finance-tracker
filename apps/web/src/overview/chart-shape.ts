/** The drawing box: x from 0 to `CHART_WIDTH`, y from 0 at the top to `CHART_HEIGHT`. */
export const CHART_WIDTH = 1000;
export const CHART_HEIGHT = 100;

/** The line stays in this band, so the area under it always shows. */
const TOP = 10;
const BAND = 60;

/** How finely heights are placed: a millionth of the band. */
const STEPS = 1_000_000n;

export interface ChartShape {
  /** The line through every point, as an SVG path. */
  line: string;
  /** The same line closed down to the bottom, for the shaded area. */
  area: string;
  /** Each point's position as fractions of the box, from 0 to 1, for hover marks. */
  positions: { x: number; y: number }[];
}

/**
 * Places exact amounts in micro-units on a chart. The highest becomes the top of the band and
 * the lowest its bottom; only those ratios, which have no unit, become `number`s, so amounts
 * themselves never do. Equal amounts make a flat line in the middle of the band. A single
 * amount is drawn across the whole width.
 */
export function chartShape(values: readonly bigint[]): ChartShape {
  if (values.length === 0) return { line: '', area: '', positions: [] };
  // Math.min and Math.max take numbers, not bigints.
  let low = values[0] ?? 0n;
  let high = low;
  for (const value of values) {
    if (value < low) low = value;
    if (value > high) high = value;
  }
  const span = high - low;

  const ratios = values.map((value) =>
    span === 0n ? 0.5 : Number(((value - low) * STEPS) / span) / Number(STEPS),
  );
  const ys = ratios.map((ratio) => TOP + (1 - ratio) * BAND);
  const xs =
    values.length === 1
      ? [0, CHART_WIDTH]
      : values.map((_, index) => (index / (values.length - 1)) * CHART_WIDTH);
  const coordinates = values.length === 1 ? [ys[0] ?? 0, ys[0] ?? 0] : ys;

  const round = (value: number) => Math.round(value * 100) / 100;
  const line = coordinates
    .map((y, index) => `${index === 0 ? 'M' : 'L'}${round(xs[index] ?? 0)},${round(y)}`)
    .join(' ');
  const area = `${line} L${CHART_WIDTH},${CHART_HEIGHT} L0,${CHART_HEIGHT} Z`;
  const positions = ys.map((y, index) => ({
    x: values.length === 1 ? 0.5 : index / (values.length - 1),
    y: y / CHART_HEIGHT,
  }));
  return { line, area, positions };
}
