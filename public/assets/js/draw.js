// Draws a slide from the page onto a canvas. Browsers have no function for this, and a library
// isn't allowed, so this reads the finished layout (colours, positions, shapes, letters) from
// the page itself. It knows only what our slides use. The picture therefore matches the slide.

const STRETCH = [[62.5, 'extra-condensed'], [75, 'condensed'], [87.5, 'semi-condensed'], [100, 'normal'], [112.5, 'semi-expanded'], [125, 'expanded']];
const stretchName = (value) => {
  const percent = parseFloat(value) || 100;
  return STRETCH.reduce((best, entry) => (Math.abs(entry[0] - percent) < Math.abs(best[0] - percent) ? entry : best))[1];
};
const seen = (colour) => colour && colour !== 'none' && colour !== 'transparent' && !/^rgba\(.*, 0\)$/.test(colour);
const length = (value, whole) => (value.trim().endsWith('%') ? (parseFloat(value) / 100) * whole : parseFloat(value) || 0);

/** Long names end with "…" on the page. A canvas doesn't do that, so shorten the text itself. */
function shortenLongTexts(root) {
  for (const element of root.querySelectorAll('*')) {
    if (!/^\d+$/.test(getComputedStyle(element).webkitLineClamp) || element.childNodes.length !== 1) continue;
    const words = element.textContent.split(' ');
    while (words.length > 1 && element.scrollHeight > element.clientHeight + 1) {
      words.pop();
      element.textContent = `${words.join(' ')}…`;
    }
  }
}

function roundedBox(c, box, style, inset = 0) {
  const radii = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].map((corner) => Math.max(0, length(style[`border${corner}Radius`].split(' ')[0], box.width) - inset));
  c.beginPath();
  c.roundRect(box.left + inset, box.top + inset, box.width - 2 * inset, box.height - 2 * inset, radii);
}

function clipToPolygon(c, box, value) {
  const corners = value.match(/^polygon\((.*)\)$/)?.[1].split(',');
  if (!corners) return;
  c.beginPath();
  for (const corner of corners) {
    const [x, y] = corner.match(/-?[\d.]+(?:px|%)?/g);
    c.lineTo(box.left + length(x, box.width), box.top + length(y, box.height));
  }
  c.clip();
}

function drawDrawing(c, svg) {
  if (getComputedStyle(svg).overflow !== 'visible') {
    const box = svg.getBoundingClientRect();
    c.beginPath();
    c.rect(box.left, box.top, box.width, box.height);
    c.clip();
  }
  for (const shape of svg.querySelectorAll('path, rect, circle')) {
    const style = getComputedStyle(shape);
    if (style.display === 'none') continue;
    const number = (name) => Number(shape.getAttribute(name)) || 0;
    const outline = new Path2D(shape.tagName === 'path' ? shape.getAttribute('d') : undefined);
    if (shape.tagName === 'circle') outline.arc(number('cx'), number('cy'), number('r'), 0, 2 * Math.PI);
    if (shape.tagName === 'rect') outline.roundRect(number('x'), number('y'), number('width'), number('height'), number('rx'));
    c.save();
    const m = shape.getScreenCTM();
    c.transform(m.a, m.b, m.c, m.d, m.e, m.f);
    if (seen(style.fill)) {
      c.fillStyle = style.fill;
      c.fill(outline);
    }
    if (seen(style.stroke)) {
      c.strokeStyle = style.stroke;
      c.lineWidth = parseFloat(style.strokeWidth);
      c.lineCap = style.strokeLinecap;
      c.lineJoin = style.strokeLinejoin;
      c.setLineDash(style.strokeDasharray === 'none' ? [] : style.strokeDasharray.split(/[\s,]+/).map(parseFloat));
      c.stroke(outline);
    }
    c.restore();
  }
}

const letters = (text) => (Intl.Segmenter ? [...new Intl.Segmenter().segment(text)].map((part) => part.segment) : [...text]);

/** Letter by letter, exactly where the browser put them, so spacing and line breaks are the same. */
function drawText(c, node, style) {
  if (!node.data.trim()) return;
  c.font = `${style.fontWeight} ${stretchName(style.fontStretch)} ${style.fontSize} ${style.fontFamily}`;
  c.fillStyle = style.color;
  c.textBaseline = 'alphabetic';
  const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = c.measureText('x');
  const spacing = parseFloat(style.letterSpacing) || 0;
  const range = document.createRange();
  const placed = [];
  let at = 0;
  for (const letter of letters(node.data)) {
    range.setStart(node, at);
    range.setEnd(node, (at += letter.length));
    const box = range.getClientRects()[0];
    if (box && box.width > 0 && letter.trim()) placed.push([letter, box]);
  }
  // A canvas knows only a few letter widths, and some browsers none at all. Make up the
  // difference. Small ones in normal text come from pairs like "AV" and are right.
  const wanted = placed.reduce((sum, [, box]) => sum + box.width - spacing, 0);
  const natural = placed.reduce((sum, [letter]) => sum + c.measureText(letter).width, 0);
  const exact = STRETCH.some(([percent]) => percent === (parseFloat(style.fontStretch) || 100));
  const squeeze = !exact || Math.abs(wanted / natural - 1) > 0.05 ? wanted / natural : 1;
  for (const [letter, box] of placed) {
    c.save();
    c.translate(box.left, box.top + (box.height - ascent - descent) / 2 + ascent);
    c.scale(squeeze, 1);
    c.fillText(letter, 0, 0);
    c.restore();
  }
}

function drawLogo(c, image, style, box) {
  const space = {
    left: box.left + parseFloat(style.paddingLeft), top: box.top + parseFloat(style.paddingTop),
    width: box.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight), height: box.height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom),
  };
  if (style.objectFit === 'cover') {
    const fill = Math.max(space.width / image.naturalWidth, space.height / image.naturalHeight);
    const [width, height] = [space.width / fill, space.height / fill];
    c.drawImage(image, (image.naturalWidth - width) / 2, (image.naturalHeight - height) / 2, width, height, space.left, space.top, space.width, space.height);
    return;
  }
  const scale = Math.min(space.width / image.naturalWidth, space.height / image.naturalHeight);
  c.imageSmoothingQuality = 'high'; // logos are often much larger than here
  const height = image.naturalHeight * scale;
  c.drawImage(image, space.left, space.top + (space.height - height) / 2, image.naturalWidth * scale, height);
}

function drawElement(c, element) {
  const style = getComputedStyle(element);
  if (style.display === 'none' || style.visibility === 'hidden') return;
  c.save();
  c.globalAlpha *= Number(style.opacity);
  if (element instanceof SVGSVGElement) drawDrawing(c, element);
  else {
    const box = element.getBoundingClientRect();
    if (style.clipPath !== 'none') clipToPolygon(c, box, style.clipPath);
    if (seen(style.backgroundColor)) {
      roundedBox(c, box, style);
      c.fillStyle = style.backgroundColor;
      c.fill();
    }
    if (style.overflowX === 'hidden' && parseFloat(style.borderTopLeftRadius) > 0) {
      roundedBox(c, box, style);
      c.clip();
    }
    const border = parseFloat(style.borderTopWidth);
    if (border > 0 && style.borderTopStyle === 'solid' && seen(style.borderTopColor)) {
      roundedBox(c, box, style, border / 2);
      c.strokeStyle = style.borderTopColor;
      c.lineWidth = border;
      c.stroke();
    }
    if (element instanceof HTMLImageElement) drawLogo(c, element, style, box);
    if (element instanceof HTMLCanvasElement) c.drawImage(element, box.left, box.top, box.width, box.height); // the globe
    for (const child of element.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) drawText(c, child, style);
      else if (child.nodeType === Node.ELEMENT_NODE) drawElement(c, child);
    }
  }
  c.restore();
}

/**
 * Starts a picture of something on the page, with its background. What is in it is drawn part by
 * part, so that the page can show the progress. Nothing of a part is seen outside its edges.
 */
export function startPicture(element, scale) {
  const canvas = document.createElement('canvas');
  const box = element.getBoundingClientRect();
  canvas.width = Math.round(box.width * scale);
  canvas.height = Math.round(box.height * scale);
  const c = canvas.getContext('2d');
  c.setTransform(scale, 0, 0, scale, -box.left * scale, -box.top * scale);
  c.fillStyle = getComputedStyle(element).backgroundColor;
  c.fillRect(box.left, box.top, box.width, box.height);
  return {
    canvas,
    draw(part) {
      shortenLongTexts(part);
      c.save();
      roundedBox(c, part.getBoundingClientRect(), getComputedStyle(part));
      c.clip();
      drawElement(c, part);
      c.restore();
    },
  };
}

/** @returns a canvas with the slide, 1080 pixels wide */
export function drawStage(stage) {
  const { canvas, draw } = startPicture(stage, 1080 / stage.getBoundingClientRect().width);
  draw(stage);
  return canvas;
}
