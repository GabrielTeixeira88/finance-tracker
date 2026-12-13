import { describe, expect, it } from 'vitest';
import { chartShape } from './chart-shape.ts';

describe('chartShape', () => {
  it('puts the lowest amount at the bottom of the band and the highest at its top', () => {
    const shape = chartShape([100n, 300n, 200n]);

    expect(shape.line).toBe('M0,70 L500,10 L1000,40');
    expect(shape.area).toBe('M0,70 L500,10 L1000,40 L1000,100 L0,100 Z');
    expect(shape.positions).toEqual([
      { x: 0, y: 0.7 },
      { x: 0.5, y: 0.1 },
      { x: 1, y: 0.4 },
    ]);
  });

  it('keeps amounts beyond what a number holds exactly in the right order', () => {
    // 2^60 micro-units and one more: as numbers they would be equal.
    const big = 1_152_921_504_606_846_976n;
    const shape = chartShape([big, big + 1n]);

    expect(shape.positions.map((position) => position.y)).toEqual([0.7, 0.1]);
  });

  it('draws equal amounts as a flat line, and a single one across the width', () => {
    expect(chartShape([5n, 5n]).line).toBe('M0,40 L1000,40');
    expect(chartShape([5n]).line).toBe('M0,40 L1000,40');
    expect(chartShape([5n]).positions).toEqual([{ x: 0.5, y: 0.4 }]);
    expect(chartShape([]).line).toBe('');
  });
});
