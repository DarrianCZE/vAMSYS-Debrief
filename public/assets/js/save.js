// Saves the story: one picture, all pictures in a ZIP, or a PDF from the browser's print window.
// Everything happens on the pilot's device. Nothing is sent.
import { h } from './dom.js';
import { drawStage } from './draw.js';
import { brand } from './shapes.js';
import { createZip } from './zip.js';

/** A VA can have any name, but a file can't. */
const safe = (name) => name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim();
const fileName = (ctx) => safe(ctx.t('file.name', { va_name: ctx.va.name, year: ctx.year }));

/** One slide in its final state. @param still leaves out what only makes sense on screen, such as buttons */
export function stillPage({ data, module }, tone, ctx, still = true) {
  const slide = h('div', { class: `slide tone-${tone}` });
  const chromeTone = module.chromeTone ?? tone;
  module.render(slide, data, { ...ctx, tone, still, next() {}, hold() {} });
  return h('div', { class: 'stage is-still' }, h('div', { class: 'canvas' }, slide,
    h('div', { class: `chrome tone-${chromeTone}` }, h('div', { class: 'bars' }), h('div', { class: 'header' }, brand(ctx.va, ctx.isDark(chromeTone)), h('span', null, String(ctx.year))))));
}

/** Puts the slides where the browser lays them out, but nobody sees them. @param className press, or print-pages for the PDF */
async function layOut(className, slides, ctx, withName) {
  document.querySelector(`.${className}`)?.remove();
  const pageCtx = withName ? ctx : ctx.withoutName();
  const stages = slides.map(({ slide, tone }) => stillPage(slide, tone, pageCtx));
  // Pages for printing are hidden on the screen, and then nothing can be measured. So they get that name only at the end.
  const host = h('div', { class: 'press', 'aria-hidden': 'true', inert: true }, stages.map((stage) => h('div', { class: 'print-page' }, stage)));
  document.body.append(host);
  const arrange = () => host.querySelectorAll('.slide').forEach((slide) => slide.layOut?.());
  arrange();
  await Promise.all([document.fonts.ready, ...[...host.querySelectorAll('img')].map((image) => image.decode())]);
  await document.fonts.load('800 16px Archivo'); // for the codes on the globe
  await document.fonts.ready; // fonts for other alphabets are requested only once their letters are laid out
  arrange();
  host.className = className;
  return { host, stages };
}

const png = (canvas) => new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('no picture'))), 'image/png'));

function download(blob, name) {
  const link = h('a', { href: URL.createObjectURL(blob), download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

/** The summary as a picture: the phone's share menu, or a download. */
export async function shareImage(story, ctx, withName) {
  const { host, stages: [stage] } = await layOut('press', [story.current()], ctx, withName);
  let blob;
  try {
    blob = await png(drawStage(stage));
  } finally {
    host.remove();
  }
  const file = new File([blob], `${fileName(ctx)}.png`, { type: 'image/png' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (error) {
      if (error.name === 'AbortError') return 'cancelled';
    }
  }
  download(blob, file.name);
  return 'saved';
}

/** Every slide as a picture, in one ZIP file. */
export async function saveImages(story, ctx, withName, onProgress) {
  const slides = story.all();
  const { host, stages } = await layOut('press', slides, ctx, withName);
  const files = [];
  try {
    const canvas = document.createElement('canvas');
    for (const [i, stage] of stages.entries()) {
      onProgress(i + 1, stages.length);
      await new Promise((resolve) => setTimeout(resolve)); // lets the page show the progress
      const key = `slide.${slides[i].slide.id}`;
      const name = safe(ctx.t(key) === key ? slides[i].slide.id : ctx.t(key));
      files.push({ name: `${fileName(ctx)} - ${String(i + 1).padStart(2, '0')} ${name}.png`, bytes: new Uint8Array(await (await png(drawStage(stage, canvas))).arrayBuffer()) });
    }
  } finally {
    host.remove();
  }
  download(createZip(files, new Date()), `${fileName(ctx)}.zip`);
  return 'saved';
}

export const canPrint = () => typeof window.print === 'function';
export const canDraw = () => typeof Path2D === 'function' && 'roundRect' in (window.CanvasRenderingContext2D?.prototype ?? {});

/** All slides as pages of a PDF, through the browser's print window. */
export async function printStory(story, ctx, withName) {
  await layOut('print-pages', story.all(), ctx, withName);
  // Browsers print the title on the page and suggest it as the file name.
  const title = document.title;
  document.title = fileName(ctx);
  addEventListener('afterprint', () => { document.title = title; }, { once: true });
  // The pages stay until the panel closes: some phones still need them after print() has returned.
  window.print();
  return 'printed';
}
export const clearPages = () => document.querySelectorAll('.press, .print-pages').forEach((host) => host.remove());
