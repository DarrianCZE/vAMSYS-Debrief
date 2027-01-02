// Design reference for "You and the airline" and for the line with a comparison on other slides.
// Here is everything that depends on how long the texts are. All sizes are in design pixels. The rules are in README.md.

const PLANE =
  'M0 -17 C2 -17 3 -13 3 -9 L3 -4 L17 5 L17 9 L3 5 L2.4 11 L7 15 L7 18 L0 16 L-7 18 L-7 15 L-2.4 11 L-3 5 L-17 9 L-17 5 L-3 -4 L-3 -9 C-3 -13 -2 -17 0 -17 Z';

// Two more colours for each background, calculated from the others. The app should have them in its palette.js.
const addColours = () => {
  const root = document.documentElement;
  const get = (name) =>
    getComputedStyle(root)
      .getPropertyValue('--' + name)
      .trim();
  for (const [tone, area, text, other] of [
    ['white', 'button', 'on-button', 'secondary'],
    ['primary', 'accent-primary', 'on-accent-primary', 'primary'],
    ['secondary', 'accent-secondary', 'on-accent-secondary', 'secondary'],
  ]) {
    // The aircraft of the others: the colour of the area, mixed with 35% of its text colour
    root.style.setProperty('--field-' + tone, mix(get(area), get(text), 0.35));
    // The pilot's own aircraft: the other colour of the VA where it can be seen, otherwise the text colour
    root.style.setProperty('--own-' + tone, contrast(get(other), get(area)) >= 3 ? get(other) : get(text));
  }
};

const layOut = () => {
  // Where an element is in its slide, in design pixels
  const at = (el, sl) => {
    const a = el.getBoundingClientRect(),
      b = sl.getBoundingClientRect(),
      z = b.width / sl.offsetWidth;
    return { l: (a.left - b.left) / z, t: (a.top - b.top) / z, r: (a.right - b.left) / z, b: (a.bottom - b.top) / z };
  };

  // The same for its letters only
  const text = (el, sl) => {
    const r = document.createRange();
    r.selectNodeContents(el);
    return at({ getBoundingClientRect: () => r.getBoundingClientRect() }, sl);
  };
  const bez = (a, b, c, d) => (t) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d;

  // The height of a curve at x
  const curve = (xs, ys) => {
    const X = bez(...xs),
      Y = bez(...ys);
    return (x) => {
      let l = 0,
        h = 1;
      for (let i = 0; i < 30; i++) {
        const m = (l + h) / 2;
        X(m) < x ? (l = m) : (h = m);
      }
      return Y(l);
    };
  };

  // You and the airline: the curve starts below the sentence. The numbers shrink until the field has room
  for (const sl of document.querySelectorAll('.sl.airline')) {
    const W = sl.offsetWidth,
      H = sl.offsetHeight,
      n = +sl.dataset.n,
      k = JSON.parse(sl.dataset.k),
      z = W / 390;
    const f = curve([0, 130 * z, 270 * z, 390 * z], [0, -6 * z, -32 * z, -90 * z]);
    const top = sl.querySelector('.top'),
      num = sl.querySelector('.num'),
      n2 = sl.querySelector('.num2'),
      share = sl.querySelector('.share'),
      after = sl.querySelector('.after');
    let Y, U;
    const s1 = parseFloat(num.style.fontSize);
    for (let q = 1; q >= 0.55; q -= 0.05) {
      num.style.fontSize = s1 * q + 'px';
      if (n2) n2.style.fontSize = 84 * q + 'px';
      const T = at(top, sl).b,
        xr = Math.max(text(after, sl).r, 24);
      Y = Math.max(((n === 0 ? 520 : share ? 478 : 470) * H) / 844, T + 12 + 38 * z - f(xr));
      U = share ? at(share, sl).t - 2 : H - 18;
      if (n === 0 || U - Y >= (share ? 170 : 150)) break;
    }
    const c = (x) => Y + f(x);
    const path = (dy) =>
      `M0 ${(Y + dy).toFixed(1)} C${130 * z} ${(Y + dy - 6 * z).toFixed(1)} ${270 * z} ${(Y + dy - 32 * z).toFixed(1)} ${W} ${(Y + dy - 90 * z).toFixed(1)} L${W} ${H} L0 ${H} Z`;
    let g = k.band
      ? `<path d="${path(-38)}" style="fill: ${k.band}"></path><path d="${path(-10)}" fill="#ffffff"></path>`
      : `<path d="${path(-30)}" fill="#ffffff"></path>`;
    g += `<path d="${path(0)}" style="fill: ${k.a}"></path>`;
    const ang = (x) => 90 + (Math.atan2(c(x + 1) - c(x - 1), 2) * 180) / Math.PI;
    const pl = (x, y, s, f) =>
      `<path d="${PLANE}" style="fill: ${f}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${ang(x).toFixed(1)}) scale(${s.toFixed(3)})"></path>`;
    if (n === 0) {
      const x = W * 0.5;
      g += pl(x, (c(x) + H) / 2 + 6, 5 * z, k.own);
    } else {
      // The largest aircraft with which exactly n fit, in rows along the curve. The pilot's own one has free space around it
      let best;
      for (let p = 62 * z; p > 6; p -= 0.25) {
        const rows = [];
        const rp = p * 1.02;
        const count = () => rows.reduce((s, r) => s + r.length, 0);
        const fits = (r, x) => c(x) + 0.95 * p + r * rp + 0.45 * p <= U;
        let R = 0;
        while (fits(R, 20 * z) && R < 40) R++;
        if (!R) continue;
        for (let used = 1; used <= (n < 8 ? 1 : R); used++) {
          const ox = 0.64 * W,
            oy = c(ox) + 0.95 * p + ((used - 1) / 2) * rp;
          rows.length = 0;
          for (let r = 0; r < used; r++) {
            const row = [];
            const a = 0.93 * p + (r % 2 ? 0.45 * p : 0);
            for (let x = a; x <= W - 0.75 * p; x += p) {
              const y = c(x) + 0.95 * p + r * rp;
              if (Math.hypot(x - ox, y - oy) > 1.2 * p) row.push([x, y]);
            }
            rows.push(row);
          }
          if (count() >= n - 1) {
            let e = count() - (n - 1),
              last = rows[rows.length - 1];
            if (e >= last.length && used > 1) continue;
            for (let i = 0; e > 0; i++, e--) i % 2 ? last.shift() : last.pop();
            best = { p, rows, ox, oy, free: U - (c(20 * z) + 0.95 * p + (used - 1) * rp + 0.45 * p) };
            break;
          }
        }
        if (best) break;
      }
      const d = Math.min(best.free / 2, 40 * z);
      const sc = best.p * 0.0237;
      g +=
        best.rows
          .flat()
          .map(([x, y]) => pl(x, y + d, sc, k.others))
          .join('') + pl(best.ox, best.oy + d, sc * 1.77, k.own);
    }
    sl.querySelector('.field').innerHTML = g;
  }

  // Flights and hours: with the line, the hours shrink until they are clear of the curve
  for (const sl of document.querySelectorAll('.sl.flights')) {
    if (!sl.querySelector('.cmp')) continue;
    const W = sl.offsetWidth,
      H = sl.offsetHeight;
    const c = curve(
      [0, 130, 270, 390].map((v) => (v * W) / 390),
      [560, 540, 430, 200].map((v) => (v * H) / 844),
    );
    const e = sl.querySelector('.low .num');
    let s = parseFloat(e.style.fontSize);
    for (; s > 80; s -= 2) {
      e.style.fontSize = s + 'px';
      const r = text(e, sl),
        m = s * 0.05;
      if (r.t + m > c(Math.max(0, r.l)) + 8) break;
    }
  }

  // Passengers and cargo: the drawing moves down, 20 px below the line. The bottom edge may cut it off
  for (const sl of document.querySelectorAll('.sl.passengers, .sl.cargo')) {
    const e = sl.querySelector('.down'),
      b = sl.querySelector('.body');
    const T = Math.max(...[...b.children].map((x) => at(x, sl).b)),
      t = at(e, sl).t + (sl.matches('.cargo') ? 8 : 0);
    if (T + 20 > t) e.style.bottom = 44 - (T + 20 - t) + 'px';
  }
  const smaller = (e, min, ok) => {
    let v = parseFloat(e.style.fontSize);
    while (!ok() && v > min) {
      v -= 2;
      e.style.fontSize = v + 'px';
    }
  };

  // Longest flight: first use the free space at the bottom, then make the time smaller
  for (const sl of document.querySelectorAll('.sl.longest')) {
    const r = sl.querySelector('.route'),
      c = sl.querySelector('.cmp');
    if (!c) continue;
    const gap = () => at(r.querySelector('svg'), sl).t + ((89 - 52) * sl.offsetWidth) / 390 - at(c, sl).b - 14;
    let g = gap();
    if (g < 0) r.style.paddingBottom = Math.max(0, 60 + g) + 'px';
    smaller(sl.querySelector('h1'), 56, () => gap() >= 0);
  }

  // Distance: first move the globe down, by at most 28 px, then make the number smaller
  for (const sl of document.querySelectorAll('.sl.distance')) {
    const g = sl.querySelector('.globe'),
      c = sl.querySelector('.cmp');
    if (!c) continue;
    const gap = () => at(g, sl).t + 30 - at(c, sl).b - 14;
    let v = gap();
    if (v < 0) g.style.bottom = -170 - Math.min(28, -v) + 'px';
    smaller(sl.querySelector('.num'), 72, () => gap() >= 0);
  }
};

addColours();
Promise.all([600, 700, 800, 900].map((weight) => document.fonts.load(weight + ' 20px Archivo'))).then(layOut, layOut);
