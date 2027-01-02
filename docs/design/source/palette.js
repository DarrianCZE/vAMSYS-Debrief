// Design reference: calculates every colour from the VA's two colours.
// The rules are explained in docs/DESIGN.md, section 9. Try other colours with
// ?primary=5b1a6e&secondary=7fe0b0 at the end of a page's address.

const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

// amount 0 gives a, 1 gives b
const mix = (a, b, amount) => {
  const x = toRgb(a);
  const y = toRgb(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * amount).toString(16).padStart(2, '0')).join('');
};

// WCAG 2 relative luminance and contrast ratio
const luminance = (hex) => {
  const [r, g, b] = toRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

// How different two colours look, from 0 to 1 (OKLab). Contrast only compares how light they are.
const difference = (a, b) => {
  const [x, y] = [a, b].map((hex) => {
    const [r, g, b2] = toRgb(hex).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
    const [l, m, s] = [0.4122 * r + 0.5363 * g + 0.0514 * b2, 0.2119 * r + 0.6807 * g + 0.1074 * b2, 0.0883 * r + 0.2817 * g + 0.63 * b2].map(Math.cbrt);
    return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
  });
  return Math.hypot(...x.map((v, i) => v - y[i]));
};

function palette(primary, secondary) {
  const white = '#ffffff';
  const black = '#000000';
  const darker = contrast(primary, white) >= contrast(secondary, white) ? primary : secondary;
  let ink = darker;
  for (let t = 0; contrast(ink, white) < 9 && t <= 1; t += 0.05) ink = mix(darker, black, t);
  const textOn = (area) => (contrast(white, area) >= 4.5 ? white : contrast(ink, area) >= 4.5 ? ink : black);
  // Land stands out from the sea, but never so much that text on it becomes hard to read
  const text = textOn(primary);
  const towardsText = mix(primary, text, 0.16);
  const land = contrast(text, towardsText) >= 4.5 ? towardsText : mix(primary, text === white ? black : white, 0.16);
  // Routes use the secondary colour only where it stands out from both the sea and the land
  const route = contrast(secondary, primary) >= 3 && contrast(secondary, land) >= 2.4 ? secondary : text;
  const button = contrast(primary, white) >= 3 ? primary : ink;
  // Lines, buttons and symbols on primary: the secondary colour only where it can be seen
  const line = contrast(secondary, primary) >= 3 ? secondary : text;
  // An area in the text colour of another one, such as the current section or the button in the band
  const onReverse = (area) => (textOn(area) === white ? ink : white);
  // The second colour of an area. If the VA's colours are nearly the same, it would be invisible
  const accentOn = (area, other) => (contrast(area, other) >= 1.3 ? other : textOn(area));
  const onPrimary = accentOn(primary, secondary);
  const onSecondary = accentOn(secondary, primary);
  // Bars on a white slide have the VA's colour that the large shape beside them doesn't have.
  const shape = button === primary ? primary : darker;
  const second = shape === primary ? secondary : primary;
  const bars = contrast(second, white) >= 1.3 ? second : button;
  // "Busiest month": the best one is white among bars in the VA's other colour. Where that wouldn't stand out, the others step back.
  const months = (area, other) => (contrast(white, area) >= 1.3 && difference(other, white) >= 0.18 ? [other, white] : [mix(area, textOn(area), 0.35), other]);
  const [monthsPrimary, bestPrimary] = months(primary, onPrimary);
  const [monthsSecondary, bestSecondary] = months(secondary, onSecondary);
  return {
    primary,
    secondary,
    ink,
    'on-primary': textOn(primary),
    'on-secondary': textOn(secondary),
    'track-primary': mix(primary, textOn(primary), 0.35),
    'track-secondary': mix(secondary, textOn(secondary), 0.35),
    'track-white': mix(white, ink, 0.35),
    soft: mix(ink, white, 0.2),
    'map-land': land,
    'map-route': route,
    button,
    'on-button': textOn(button),
    tint: mix(ink, white, 0.92),
    'line-primary': line,
    'on-line-primary': textOn(line),
    'on-reverse-primary': onReverse(primary),
    'on-reverse-secondary': onReverse(secondary),
    'accent-primary': onPrimary,
    'on-accent-primary': textOn(onPrimary),
    'accent-secondary': onSecondary,
    'on-accent-secondary': textOn(onSecondary),
    'bars-white': bars,
    'on-bars-white': textOn(bars),
    'months-white': difference(bars, button) >= 0.18 ? bars : mix(white, ink, 0.35),
    'best-white': button,
    'months-primary': monthsPrimary,
    'best-primary': bestPrimary,
    'months-secondary': monthsSecondary,
    'best-secondary': bestSecondary,
  };
}

if (typeof document !== 'undefined') {
  const query = new URLSearchParams(location.search);
  const pick = (name, fallback) => (/^[0-9a-f]{6}$/i.test(query.get(name) ?? '') ? '#' + query.get(name) : fallback);
  const root = document.documentElement;
  // Pages without a VA look, such as the setup, name their own default colours
  const own = (name, fallback) => (root.dataset[name] ? '#' + root.dataset[name] : fallback);
  const set = (prefix, colours) => {
    for (const [name, value] of Object.entries(colours)) root.style.setProperty('--' + prefix + name, value);
  };
  set('', palette(pick('primary', own('primary', '#00594f')), pick('secondary', own('secondary', '#ffc72c'))));
  // The colours the owner enters during the setup, for the preview there
  set('va-', palette('#00594f', '#ffc72c'));
}
