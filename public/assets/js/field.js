// The field of "You and the airline": as many aircraft as the sentence says, in rows along the curve.

/**
 * The largest aircraft with which exactly so many fit. The pilot's own one has free space around it.
 * Pure maths in design pixels, without the page.
 * @param number how many aircraft, with the pilot's own one
 * @param top    (x) => the upper edge of the field
 * @param bottom its lower edge
 * @param zoom   how much larger everything is than on a phone
 * @returns null if they don't fit, or { others: [[x, y]], own: [x, y], scale, ownScale }
 */
export function arrangeField(number, { width, top, bottom, zoom }) {
  for (let size = 62 * zoom; size > 6; size -= 0.25) {
    const line = size * 1.02;
    const first = (x) => top(x) + 0.95 * size;
    let most = 0;
    while (most < 40 && first(20 * zoom) + most * line + 0.45 * size <= bottom) most++;
    // A few aircraft look best in one row.
    for (let used = 1; used <= (number < 8 ? Math.min(1, most) : most); used++) {
      // Most sizes are far too large. This saves old phones a lot of work.
      if (used * Math.ceil(width / size) < number - 1) continue;
      const own = [0.64 * width, first(0.64 * width) + ((used - 1) / 2) * line];
      const rows = [];
      for (let row = 0; row < used; row++) {
        const places = [];
        for (let x = 0.93 * size + (row % 2 ? 0.45 * size : 0); x <= width - 0.75 * size; x += size) {
          const y = first(x) + row * line;
          if (Math.hypot(x - own[0], y - own[1]) > 1.2 * size) places.push([x, y]);
        }
        rows.push(places);
      }
      const tooMany = rows.flat().length - (number - 1);
      const last = rows.at(-1);
      if (tooMany < 0 || (tooMany >= last.length && used > 1)) continue;
      // The last row loses some on both sides, so that it stays in the middle.
      for (let i = 0; i < tooMany; i++) i % 2 ? last.shift() : last.pop();
      const free = bottom - (first(20 * zoom) + (used - 1) * line + 0.45 * size);
      const down = Math.min(free / 2, 40 * zoom);
      const lower = ([x, y]) => [x, y + down];
      return { others: rows.flat().map(lower), own: lower(own), scale: size * 0.0237, ownScale: size * 0.0237 * 1.77 };
    }
  }
  return null;
}
