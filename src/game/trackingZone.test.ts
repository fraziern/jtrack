import { describe, expect, it } from 'vitest';
import {
  defaultZoneMargins,
  detectionsInZone,
  inZone,
  parseZoneParam,
  trackingZone,
} from './trackingZone';

const box = { x1: 100, y1: 200, x2: 300, y2: 300 }; // 200 × 100

describe('tracking zone', () => {
  it('grows the box by margins in its own width and height', () => {
    expect(trackingZone(box, { side: 0.5, top: 0.75, bottom: 1.5 })).toEqual({
      x1: 0,
      x2: 400,
      y1: 125,
      y2: 450,
    });
  });

  it('includes its edges and excludes what is beyond them', () => {
    expect(inZone(box, 100, 200)).toBe(true);
    expect(inZone(box, 300, 300)).toBe(true);
    expect(inZone(box, 99, 250)).toBe(false);
    expect(inZone(box, 200, 301)).toBe(false);
  });

  it('keeps detections by their box center, and everything without a zone', () => {
    const inside = { box: { x1: 80, y1: 240, x2: 130, y2: 260 } }; // center x 105
    const outside = { box: { x1: 60, y1: 240, x2: 110, y2: 260 } }; // center x 85
    expect(detectionsInZone(box, [inside, outside])).toEqual([inside]);
    expect(detectionsInZone(null, [inside, outside])).toEqual([inside, outside]);
  });

  it('reads the dev parameter', () => {
    expect(parseZoneParam(null)).toEqual(defaultZoneMargins);
    expect(parseZoneParam('off')).toBeNull();
    expect(parseZoneParam('{"side":0.2,"top":-1,"bottom":"x"}')).toEqual({
      ...defaultZoneMargins,
      side: 0.2,
    });
    expect(parseZoneParam('nonsense')).toEqual(defaultZoneMargins);
    expect(parseZoneParam('null')).toEqual(defaultZoneMargins);
  });
});
