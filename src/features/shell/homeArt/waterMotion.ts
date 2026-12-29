// Source-space water field, not a row-wide transform. The perspective phase
// stretches the ripples toward the viewer. Crossing wave trains give each
// side of the canal its own slowly changing reflection.
export function waterOffsetAt(y: number, seconds: number, x = 470): { x: number; y: number } {
  const distance = Math.max(0, Math.min(620, y - 760));
  const depth = distance / 620;
  const strength = 2.8 + 24 * Math.pow(depth, 0.8);
  const perspective = 17 * Math.log1p(distance / 175);
  const phase = perspective + (x - 470) * 0.009
    + 0.42 * Math.sin(x * 0.008 + seconds * 0.5) - seconds * 2.65;
  const cross = perspective * 0.62 - (x - 470) * 0.013 + seconds * 1.48 + 1.3;
  return {
    x: strength * (0.67 * Math.sin(phase) + 0.27 * Math.sin(cross)
      + 0.06 * Math.sin(perspective * 1.63 + x * 0.017 - seconds * 3.2)),
    // Shared vertical sample keeps adjoining horizontal tiles seamless.
    y: (0.65 + 4.7 * depth) * Math.sin(perspective * 0.84 - seconds * 1.94 + 0.7),
  };
}
