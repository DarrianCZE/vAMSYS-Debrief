// Draws the summary as a picture, in the browser only. The server never sees it.
import { PLANE } from './shapes.js';

const FONT = 'Archivo, sans-serif';

function textLine(c, text, x, y, size, weight, space) {
  c.font = `${weight} ${size}px ${FONT}`;
  const width = c.measureText(text).width;
  if (width > space) c.font = `${weight} ${Math.floor((size * space) / width)}px ${FONT}`;
  c.fillText(text, x, y);
}

/** The VA's logo for this background, as in the header of a slide. Null if there is none. */
async function loadLogo(va, onDark) {
  const fitting = onDark ? va.logos?.dark : va.logos?.light;
  const source = fitting ?? va.logos?.light ?? va.logos?.dark;
  if (!source) return null;
  const image = new Image();
  image.src = source;
  try {
    await image.decode();
  } catch {
    return null; // the name is shown instead
  }
  return { image, plate: fitting ? null : onDark ? '#ffffff' : 'ink' };
}

function drawLogo(c, { image, plate }, ink) {
  const scale = Math.min(190 / image.width, 30 / image.height);
  const [width, height] = [image.width * scale, image.height * scale];
  if (plate) {
    c.fillStyle = plate === 'ink' ? ink : plate;
    c.beginPath();
    c.roundRect(20, 38 - height / 2, width + 16, height + 8, 6);
    c.fill();
  }
  c.drawImage(image, plate ? 28 : 24, 42 - height / 2, width, height);
}

/** A fact in one line, or a long name in two. */
function drawValue(c, value, x, y) {
  c.font = `900 36px ${FONT}`;
  const words = value.split(' ');
  if (words.length < 2 || c.measureText(value).width <= 220) return textLine(c, value, x, y, 36, 900, 164);
  // Break where both lines are about the same length.
  const cuts = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')]);
  const longest = (lines) => Math.max(...lines.map((line) => c.measureText(line).width));
  const lines = cuts.reduce((best, cut) => (longest(cut) < longest(best) ? cut : best));
  const size = Math.min(19, (36 * 164) / longest(lines));
  lines.forEach((line, i) => textLine(c, line, x, y - 17 + i * 18, size, 900, 164));
}

export async function drawPicture(content, { va, year, colours, t, isDark }) {
  const logo = await loadLogo(va, isDark('primary'));
  await Promise.all(['900 74px', '700 20px', '600 16px'].map((font) => document.fonts.load(`${font} ${FONT}`)));
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const c = canvas.getContext('2d');
  const scale = 1080 / 390;
  c.scale(scale, scale); // from here on: the 390-wide space of the slides, 693 high
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, 390, 694);
  c.fillStyle = colours.primary;
  c.fill(new Path2D('M0 0 L390 0 L390 210 C280 300 150 330 0 318 Z'));
  c.fillStyle = colours.secondary;
  c.fill(new Path2D('M0 318 C150 330 280 300 390 210 L390 244 C284 332 150 358 0 346 Z'));

  c.fillStyle = colours['on-primary'];
  if (logo) drawLogo(c, logo, colours.ink);
  else textLine(c, va.name, 24, 48, 16, 700, 260);
  c.fillStyle = colours['on-primary'];
  c.textAlign = 'right';
  textLine(c, String(year), 366, 48, 16, 700, 80);
  c.textAlign = 'left';
  textLine(c, content.small, 24, 104, 20, 700, 342);
  // Two lines, both in the size of the longer one.
  const words = content.large.split(/\s+/);
  const lines = words.length <= 2 ? words : [words.slice(0, -1).join(' '), words.at(-1)];
  c.font = `900 100px ${FONT}`;
  const widest = Math.max(...lines.map((line) => c.measureText(line).width));
  const size = Math.min(74, (100 * 290) / widest);
  lines.forEach((line, i) => textLine(c, line, 24, 118 + size * 0.8 + i * size * 0.94, size, 900, 342));

  content.facts.forEach(([value, label], i) => {
    const x = i % 2 ? 205 : 24;
    const y = 412 + Math.floor(i / 2) * 76;
    c.fillStyle = colours.ink;
    drawValue(c, value, x, y);
    c.fillStyle = colours.soft;
    textLine(c, label, x, y + 22, 16, 600, 164);
  });

  c.fillStyle = colours.ink;
  textLine(c, t('story.label', { year }), 24, 658, 16, 700, 290);
  c.translate(350, 652);
  c.rotate(Math.PI / 4);
  c.fill(new Path2D(PLANE));
  return canvas;
}

/** Opens the phone's share menu, or downloads the picture. */
export async function sharePicture(content, ctx) {
  try {
    const canvas = await drawPicture(content, ctx);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    const file = new File([blob], `debrief-${ctx.year}.png`, { type: 'image/png' });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return 'shared';
      } catch (error) {
        if (error.name === 'AbortError') return 'cancelled';
      }
    }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    return 'saved';
  } catch {
    return 'failed';
  }
}
