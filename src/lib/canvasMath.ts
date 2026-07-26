/**
 * Returns the dimensions of the largest axis-aligned rectangle that fits
 * entirely inside a rectangle of size (w × h) rotated by angleRad about its
 * center, with zero transparent/background gaps in the corners.
 *
 * This is the standard closed-form solution used by tools like Lightroom's
 * Straighten and OpenCV's rotatedRectWithMaxArea.
 */
export function rotatedRectWithMaxArea(
  w: number,
  h: number,
  angleRad: number,
): { width: number; height: number } {
  if (w <= 0 || h <= 0) return { width: 0, height: 0 };

  const widthIsLonger = w >= h;
  const [sideLong, sideShort] = widthIsLonger ? [w, h] : [h, w];

  const sinA = Math.abs(Math.sin(angleRad));
  const cosA = Math.abs(Math.cos(angleRad));

  // Half-constrained case: angle is close to 45° or the short side is the
  // binding constraint before we can apply the full formula.
  if (sideShort <= 2 * sinA * cosA * sideLong || Math.abs(sinA - cosA) < 1e-10) {
    const x = 0.5 * sideShort;
    return widthIsLonger
      ? { width: x / sinA, height: x / cosA }
      : { width: x / cosA, height: x / sinA };
  }

  const cos2A = cosA * cosA - sinA * sinA;
  return {
    width:  (w * cosA - h * sinA) / cos2A,
    height: (h * cosA - w * sinA) / cos2A,
  };
}
