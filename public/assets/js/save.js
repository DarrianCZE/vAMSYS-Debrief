// Saves the story as a picture: the summary alone, or all slides together.
// Everything happens on the pilot's device. Nothing is sent.
import { h } from './dom.js';
import { drawStage, startPicture } from './draw.js';
import { backdrop, brand, fitLine, path, planeOnBand, sized } from './shapes.js';

/** A VA can have any name, but a file can't. */
const safe = (name) => name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim();

/** One slide in its final state. @param still leaves out what only makes sense on screen, such as buttons */
export function stillPage({ data, module }, tone, ctx, still = true) {
  const slide = h('div', { class: `slide tone-${tone}` });
  const chromeTone = module.chromeTone ?? tone;
  module.render(slide, data, { ...ctx, tone, still, next() {}, hold() {} });
  return h('div', { class: 'stage is-still' }, h('div', { class: 'canvas' }, slide,
    h('div', { class: `chrome tone-${chromeTone}` }, h('div', { class: 'bars' }), h('div', { class: 'header' }, brand(ctx.va, ctx.isDark(chromeTone)), h('span', null, String(ctx.year))))));
}

/** Puts something where the browser lays it out, but nobody sees it. Returns the way to remove it. */
export async function layOut(content) {
  document.querySelector('.press')?.remove();
  const host = h('div', { class: 'press', 'aria-hidden': 'true', inert: true }, content);
  document.body.append(host);
  const arrange = () => host.querySelectorAll('.slide').forEach((slide) => slide.layOut?.());
  arrange();
  await Promise.all([document.fonts.ready, ...[...host.querySelectorAll('img')].map((image) => image.decode())]);
  await document.fonts.load('800 16px Archivo'); // for the codes on the globe
  await document.fonts.ready; // fonts for other alphabets are requested only once their letters are laid out
  arrange();
  return () => host.remove();
}

export async function png(canvas) {
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  canvas.width = canvas.height = 0; // phones have little memory for pictures, and would keep this one for a while
  return blob ?? Promise.reject(new Error('no picture'));
}

/** The phone's share menu, or a download. */
async function handOver(blob, name) {
  const file = new File([blob], `${safe(name)}.png`, { type: 'image/png' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (error) {
      if (error.name === 'AbortError') return 'cancelled';
    }
  }
  const link = h('a', { href: URL.createObjectURL(blob), download: file.name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  return 'saved';
}

/** The summary as a picture. */
export async function shareSummary(story, ctx, withName) {
  const pageCtx = withName ? ctx : ctx.withoutName();
  const { slide, tone } = story.current();
  const stage = stillPage(slide, tone, pageCtx);
  const remove = await layOut(stage);
  try {
    return await handOver(await png(drawStage(stage)), ctx.t('file.name', { va_name: ctx.va.name, year: ctx.year }));
  } finally {
    remove();
  }
}

/**
 * Three rows that are always full: a title at the top left, the slides in their order, and the summary
 * four times as large at the bottom right. The title is as wide as needed to leave no gap.
 * @param slides how many there are, with the summary
 */
export function posterPlan(slides) {
  const columns = Math.max(3, Math.ceil((slides + 5) / 3));
  return { columns, title: Math.min(columns, 3 * columns - slides - 3) };
}

const TILE = 390;
const GAP = 24;
/** Some phones refuse pictures with more than 16.7 million pixels. */
const MOST_PIXELS = 15e6;

function posterTitle(ctx, columns) {
  const space = columns * TILE + (columns - 1) * GAP - 112;
  const text = ctx.t('poster.title', { first_name: ctx.firstName ?? '', year: ctx.year });
  return h('div', { class: 'poster-title tone-primary', vars: { span: columns } },
    backdrop(path('M0 700 C130 716 280 690 390 600 L390 844 L0 844 Z', 'fill-accent'), path('M0 676 C130 692 280 666 390 576 L390 600 C280 690 130 716 0 700 Z', 'fill-white')),
    planeOnBand([[0, 688], [130, 704], [280, 678], [390, 588]], 0.84, 150, 'fill-white outline'),
    h('div', { class: 'header' }, brand(ctx.va, ctx.isDark('primary'))),
    sized('p', 'number', fitLine(String(ctx.year), 400, space * 1.14), String(ctx.year)),
    sized('p', 'huge', fitLine(text, 92, space * 0.8), text)); // a long name ends before the plane
}

/** All slides of this pilot's story in one picture. */
export async function sharePoster(story, ctx, withName, onProgress) {
  const pageCtx = withName ? ctx : ctx.withoutName();
  const slides = story.all();
  const plan = posterPlan(slides.length);
  // The summary is the slide that this was opened from.
  const last = story.current().slide;
  const stages = [...slides.filter(({ slide }) => slide !== last), story.current()].map(({ slide, tone }) => stillPage(slide, tone, pageCtx));
  const title = posterTitle(pageCtx, plan.title);
  const poster = h('div', { class: 'poster', vars: { columns: plan.columns } }, title, stages);
  const remove = await layOut(poster);
  try {
    const { width, height } = poster.getBoundingClientRect();
    const picture = startPicture(poster, Math.min(1.25, Math.sqrt(MOST_PIXELS / (width * height))));
    picture.draw(title);
    for (const [i, stage] of stages.entries()) {
      onProgress(i + 1, stages.length);
      await new Promise((resolve) => setTimeout(resolve)); // lets the page show the progress
      picture.draw(stage);
    }
    return await handOver(await png(picture.canvas), ctx.t('file.poster', { va_name: ctx.va.name, year: ctx.year }));
  } finally {
    remove();
  }
}

export const canDraw = () => typeof Path2D === 'function' && 'roundRect' in (window.CanvasRenderingContext2D?.prototype ?? {});
export const clearPages = () => document.querySelectorAll('.press').forEach((host) => host.remove());
