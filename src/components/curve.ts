/**
 * Smooth SVG path through points without overshooting (monotone cubic, Fritsch–Carlson),
 * so a curve never dips below zero between two months of spending.
 */
export function monotonePath(pts: [number, number][]): string {
  const n = pts.length;
  const X = pts.map((p) => p[0]);
  const Y = pts.map((p) => p[1]);
  if (n === 0) return "";
  if (n === 1) return `M${X[0]},${Y[0]}`;
  const dx = X.slice(1).map((x, i) => x - X[i]!);
  const slope = dx.map((d, i) => (Y[i + 1]! - Y[i]!) / d);
  // Tangents: average of neighbouring slopes, flat at peaks and valleys.
  const t = X.map((_, i) => {
    if (i === 0) return slope[0]!;
    if (i === n - 1) return slope[n - 2]!;
    const a = slope[i - 1]!;
    const b = slope[i]!;
    return a * b <= 0 ? 0 : (a + b) / 2;
  });
  // Shrink tangents that would overshoot.
  slope.forEach((s, i) => {
    if (s === 0) {
      t[i] = t[i + 1] = 0;
      return;
    }
    const a = t[i]! / s;
    const b = t[i + 1]! / s;
    const h = a * a + b * b;
    if (h > 9) {
      const k = 3 / Math.sqrt(h);
      t[i] = k * a * s;
      t[i + 1] = k * b * s;
    }
  });
  let d = `M${X[0]},${Y[0]}`;
  dx.forEach((w, i) => {
    const c = w / 3;
    d += `C${X[i]! + c},${Y[i]! + t[i]! * c} ${X[i + 1]! - c},${Y[i + 1]! - t[i + 1]! * c} ${X[i + 1]},${Y[i + 1]}`;
  });
  return d;
}
