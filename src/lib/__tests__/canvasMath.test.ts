import { describe, it, expect } from "vitest";
import { rotatedRectWithMaxArea } from "../canvasMath";

describe("rotatedRectWithMaxArea", () => {
  it("returns source dimensions unchanged when angle is 0", () => {
    const result = rotatedRectWithMaxArea(1000, 800, 0);
    // sin(0)=0, cos(0)=1, cos2A=1 → formula gives (w*1-h*0)/1=w, (h*1-w*0)/1=h
    expect(result.width).toBeCloseTo(1000, 6);
    expect(result.height).toBeCloseTo(800, 6);
  });

  it("returns source dimensions unchanged for a square at angle 0", () => {
    const result = rotatedRectWithMaxArea(500, 500, 0);
    expect(result.width).toBeCloseTo(500, 6);
    expect(result.height).toBeCloseTo(500, 6);
  });

  it("returns zero for degenerate inputs", () => {
    expect(rotatedRectWithMaxArea(0, 500, 0.1)).toEqual({ width: 0, height: 0 });
    expect(rotatedRectWithMaxArea(500, 0, 0.1)).toEqual({ width: 0, height: 0 });
  });

  it("5° rotation: inscribed rect is smaller than source in both dimensions", () => {
    const rad = (5 * Math.PI) / 180;
    const { width, height } = rotatedRectWithMaxArea(1000, 800, rad);
    expect(width).toBeLessThan(1000);
    expect(height).toBeLessThan(800);
  });

  it("5° rotation on 1000×800: matches closed-form formula", () => {
    const rad = (5 * Math.PI) / 180;
    const sinA = Math.abs(Math.sin(rad));
    const cosA = Math.abs(Math.cos(rad));
    const cos2A = cosA * cosA - sinA * sinA;
    const expectedW = (1000 * cosA - 800 * sinA) / cos2A;
    const expectedH = (800 * cosA - 1000 * sinA) / cos2A;

    const { width, height } = rotatedRectWithMaxArea(1000, 800, rad);
    expect(width).toBeCloseTo(expectedW, 8);
    expect(height).toBeCloseTo(expectedH, 8);
  });

  it("45° rotation on 1000×800: hits half-constrained case, returns a square", () => {
    const rad = Math.PI / 4;
    const { width, height } = rotatedRectWithMaxArea(1000, 800, rad);
    // Half-constrained: x = 0.5 * sideShort = 400; result = 400 / sin(45°) × 400 / cos(45°)
    // Both = 400 / (√2/2) = 400 * √2 ≈ 565.685
    const expected = (0.5 * 800) / Math.sin(Math.PI / 4);
    expect(width).toBeCloseTo(expected, 6);
    expect(height).toBeCloseTo(expected, 6);
  });

  it("45° rotation on a square: inscribed square has side = original_side / √2", () => {
    const rad = Math.PI / 4;
    const { width, height } = rotatedRectWithMaxArea(500, 500, rad);
    const expected = 500 / Math.SQRT2;
    expect(width).toBeCloseTo(expected, 6);
    expect(height).toBeCloseTo(expected, 6);
  });

  it("small negative angle is symmetric with small positive angle", () => {
    const rad = (3 * Math.PI) / 180;
    const pos = rotatedRectWithMaxArea(800, 600, rad);
    const neg = rotatedRectWithMaxArea(800, 600, -rad);
    expect(pos.width).toBeCloseTo(neg.width, 8);
    expect(pos.height).toBeCloseTo(neg.height, 8);
  });

  it("swapped dimensions give swapped result", () => {
    const rad = (10 * Math.PI) / 180;
    const landscape = rotatedRectWithMaxArea(1000, 800, rad);
    const portrait  = rotatedRectWithMaxArea(800, 1000, rad);
    expect(landscape.width).toBeCloseTo(portrait.height, 6);
    expect(landscape.height).toBeCloseTo(portrait.width, 6);
  });
});
