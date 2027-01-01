// Finds mistakes while typing. The server checks everything again (src/Config/Config.php).

const isUrl = (value) => {
  try {
    return value.startsWith('https://') && new URL(value).hostname.includes('.') && !/\s/.test(value);
  } catch {
    return false;
  }
};
const whole = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;

/**
 * @param home the address Debrief would have, judging by this page, or null
 * @returns {{ path: string, text: string, warning: boolean, missing: boolean }[]}
 */
export function checkConfig(c, { home = null, timezones = [], limits = {} } = {}) {
  const found = [];
  const add = (path, text, warning = false) => found.push({ path, text, warning, missing: text.endsWith(' is missing.') });
  const needed = !c.app.demo;

  if (!c.va.privacy_url) needed && add('va.privacy_url', 'The privacy policy link is missing.');
  for (const [path, value, name] of [['va.privacy_url', c.va.privacy_url, 'The privacy policy link'], ['va.website', c.va.website, 'The website'], ['button.url', c.button.url, 'The link of the button'], ['vamsys.redirect_uri', c.vamsys.redirect_uri, 'The redirect URI']]) {
    if (value && !isUrl(value)) add(path, `${name} must be a full address that starts with https://.`);
  }
  if (!timezones.includes(c.va.timezone)) add('va.timezone', 'Choose a time zone from the list.');
  if (!/^[a-z]{2}(-[A-Z]{2})?$/.test(c.app.language)) add('app.language', 'Use a language code such as en.');

  if (needed && c.vamsys.pilot_client_id === null) add('vamsys.pilot_client_id', 'The Pilot API client ID is missing.');
  else if (c.vamsys.pilot_client_id !== null && !whole(c.vamsys.pilot_client_id, 1, Number.MAX_SAFE_INTEGER)) add('vamsys.pilot_client_id', 'The client ID is a number.');
  if (needed && !c.vamsys.redirect_uri) add('vamsys.redirect_uri', 'The redirect URI is missing.');
  else if (home && isUrl(c.vamsys.redirect_uri) && c.vamsys.redirect_uri !== home) add('vamsys.redirect_uri', `This page is at ${home}, so the redirect URI should probably be the same.`, true);
  const hasId = c.vamsys.ops_client_id !== null;
  if (hasId && !whole(c.vamsys.ops_client_id, 1, Number.MAX_SAFE_INTEGER)) add('vamsys.ops_client_id', 'The client ID is a number.');
  if (hasId !== Boolean(c.vamsys.ops_client_secret)) add('vamsys.ops_client_secret', 'Fill in both the ID and the secret, or neither.');
  if (!whole(c.vamsys.rate_reserve, 0, 90)) add('vamsys.rate_reserve', 'Use a whole number from 0 to 90.');
  if (c.vamsys.visit_cost !== null && !whole(c.vamsys.visit_cost, 1, 60)) add('vamsys.visit_cost', 'Use a whole number from 1 to 60, or leave it empty.');
  if (!whole(c.queue.max_waiting, 1, 500)) add('queue.max_waiting', 'Use a whole number from 1 to 500.');
  if (!whole(c.stats.min_coverage, 0, 100)) add('stats.min_coverage', 'Use a whole number from 0 to 100.');
  if (!whole(c.stats.landing_above_fpm, 0, 500)) add('stats.landing_above_fpm', 'Use a whole number from 0 to 500.');
  const g = c.stats.landing_above_g;
  if (typeof g !== 'number' || !(g >= 1 && g <= 2)) add('stats.landing_above_g', 'Use a number from 1 to 2, such as 1.01.');
  if (c.stats.landing_unit === 'g') add('stats.landing_unit', 'vAMSYS doesn’t send the G-force with a pilot’s login yet. Until it does, pilots won’t see a landing.', true);
  if (!c.stats.statuses.length || !c.stats.statuses.every((s) => typeof s === 'string' && s)) add('stats.statuses', 'Enter at least one status.');

  if (!c.staff.every((id) => whole(id, 1, Number.MAX_SAFE_INTEGER))) add('staff', 'Pilot IDs are whole numbers, separated by commas.');
  else if (c.staff.length === 0) add('staff', 'Without a pilot ID, nobody can open the staff console and turn Debrief on.', true);
  if (c.slides.length === 0) add('slides', 'Choose at least one slide.');
  c.titles.forEach((title, i) => {
    for (const limit of limits[title.rule] ?? []) {
      if (!whole(title[limit], 1, limit === 'percent' ? 100 : 2000)) add(`titles.${i}`, 'Every limit must be a whole number of at least 1.');
    }
  });
  if (c.activities.length > 10) add('activities', 'Up to 10 activities are possible.');
  else if (!c.activities.every((a) => whole(a.id, 1, Number.MAX_SAFE_INTEGER) && a.name)) add('activities', 'Every activity needs its vAMSYS ID (a number) and a name.');
  if (Boolean(c.button.label) !== Boolean(c.button.url)) add('button.url', 'The button needs both a label and a link.');
  return found;
}
