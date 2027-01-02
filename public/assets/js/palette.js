// Calculates every colour from the VA's two colours. The rules are in docs/DESIGN.md, section 9.

const WHITE = '#ffffff';
const BLACK = '#000000';

const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb) => '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

// amount 0 gives a, 1 gives b
const mix = (a, b, amount) => {
  const y = toRgb(b);
  return toHex(toRgb(a).map((v, i) => v + (y[i] - v) * amount));
};

const luminance = (hex) => {
  const [r, g, b] = toRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** How different two colours look, from 0 to 1 (OKLab). Contrast only compares how light they are. */
const difference = (a, b) => {
  const [x, y] = [a, b].map((hex) => {
    const [r, g, b2] = toRgb(hex).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
    const [l, m, s] = [0.4122 * r + 0.5363 * g + 0.0514 * b2, 0.2119 * r + 0.6807 * g + 0.1074 * b2, 0.0883 * r + 0.2817 * g + 0.63 * b2].map(Math.cbrt);
    return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
  });
  return Math.hypot(...x.map((v, i) => v - y[i]));
};

/** WCAG 2 contrast ratio. */
export const contrast = (a, b) => {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

/**
 * Understands #00594F, 00594f, #05F, "0, 89, 79", "0 89 79" and rgb(0, 89, 79).
 * Returns six-digit hex, or null for anything else.
 */
export function parseColour(input) {
  const text = String(input).trim().toLowerCase();
  const hex = text.match(/^#?([0-9a-f]{6}|[0-9a-f]{3})$/);
  if (hex) return '#' + (hex[1].length === 3 ? hex[1].replace(/./g, '$&$&') : hex[1]);
  const inner = text.match(/^rgb\(([^()]*)\)$/)?.[1].trim() ?? text;
  const rgb = inner.match(/^(\d{1,3})(?:\s*,\s*|\s+)(\d{1,3})(?:\s*,\s*|\s+)(\d{1,3})$/);
  if (!rgb) return null;
  const values = rgb.slice(1).map(Number);
  return values.every((v) => v <= 255) ? toHex(values) : null;
}

/** The only colour that isn't the VA's own: a wrong answer on the guess slide. */
const WRONG = '#c62828';

export function palette(primary, secondary) {
  const darker = contrast(primary, WHITE) >= contrast(secondary, WHITE) ? primary : secondary;
  let ink = darker;
  for (let amount = 0; contrast(ink, WHITE) < 9 && amount <= 1; amount += 0.05) ink = mix(darker, BLACK, amount);

  const textOn = (area) => (contrast(WHITE, area) >= 4.5 ? WHITE : contrast(ink, area) >= 4.5 ? ink : BLACK);
  const button = contrast(primary, WHITE) >= 3 ? primary : ink;
  // Land stands out from the sea, but never so much that text on it becomes hard to read.
  const text = textOn(primary);
  const towardsText = mix(primary, text, 0.16);
  const land = contrast(text, towardsText) >= 4.5 ? towardsText : mix(primary, text === WHITE ? BLACK : WHITE, 0.16);
  // Routes use the secondary colour only where it stands out from both the sea and the land.
  const route = contrast(secondary, primary) >= 3 && contrast(secondary, land) >= 2.4 ? secondary : text;
  // Lines, buttons and symbols on primary in the setup and the console: the secondary colour
  // only where it can be seen.
  const line = contrast(secondary, primary) >= 3 ? secondary : text;
  // An area in the text colour of another one, such as the current section of the console.
  const onReverse = (area) => (textOn(area) === WHITE ? ink : WHITE);
  // The second colour of an area. If the VA's colours are nearly the same, it would be invisible.
  const accentOn = (area, other) => (contrast(area, other) >= 1.3 ? other : textOn(area));
  const onPrimary = accentOn(primary, secondary);
  const onSecondary = accentOn(secondary, primary);
  // "You and the airline": the aircraft of the others, and the pilot's own one in the VA's other colour where it can be seen.
  const field = (area) => mix(area, textOn(area), 0.35);
  const own = (area, other) => (contrast(other, area) >= 3 ? other : textOn(area));

  // Bars on a white slide have the VA's colour that the large shape beside them doesn't have.
  const shape = button === primary ? primary : darker;
  const second = shape === primary ? secondary : primary;
  const bars = contrast(second, WHITE) >= 1.3 ? second : button;
  // "Busiest month": the best one is white among bars in the VA's other colour. Where that wouldn't stand out, the others step back.
  const months = (area, other) => (contrast(WHITE, area) >= 1.3 && difference(other, WHITE) >= 0.18 ? [other, WHITE] : [mix(area, textOn(area), 0.35), other]);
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
    'track-white': mix(WHITE, ink, 0.35),
    soft: mix(ink, WHITE, 0.2),
    'map-land': land,
    'map-route': route,
    button,
    'on-button': textOn(button),
    tint: mix(ink, WHITE, 0.92),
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
    'months-white': difference(bars, button) >= 0.18 ? bars : mix(WHITE, ink, 0.35),
    'best-white': button,
    'months-primary': monthsPrimary,
    'best-primary': bestPrimary,
    'months-secondary': monthsSecondary,
    'best-secondary': bestSecondary,
    'field-white': field(button),
    'field-primary': field(onPrimary),
    'field-secondary': field(onSecondary),
    'own-white': own(button, secondary),
    'own-primary': own(onPrimary, primary),
    'own-secondary': own(onSecondary, secondary),
    // Beside red, orange, magenta or brown it would look like one of the VA's colours, so they have none.
    wrong: [primary, secondary].every((colour) => difference(WRONG, colour) >= 0.2) ? WRONG : null,
  };
}

export function applyPalette(element, colours) {
  for (const [name, value] of Object.entries(colours)) value === null ? element.style.removeProperty('--' + name) : element.style.setProperty('--' + name, value);
}
