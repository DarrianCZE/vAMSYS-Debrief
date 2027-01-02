// The pilot title, with the VA's own name for it if there is one.
export const titleName = (title, t) => title.name ?? t(`title.${title.rule}`);
export const titleText = (title, { t, percent, month }) =>
  t(`title.${title.rule}.text`, { percent: title.percent === null ? '' : percent(title.percent), count: title.count ?? 0, month: title.month ? month(title.month) : '' });

const EXAMPLES = { streak: ['days', 12], globetrotter: ['laps', 6], fleet_hopper: ['types', 7], frequent: ['flights', 164] };
/** Made-up numbers for the live preview: realistic, and never below the limit in the form. */
export function exampleTitle(entry, month) {
  const atLeast = (limit, usual) => Math.max(usual, Number(limit) || 0);
  const [limit, usual] = EXAMPLES[entry.rule] ?? [];
  return { rule: entry.rule, percent: entry.percent ? Math.min(100, atLeast(entry.percent, 34)) : null, count: limit ? atLeast(entry[limit], usual) : null, month };
}
