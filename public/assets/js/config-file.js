// Writes and reads custom/config.php. Files are only read as text and never run.

/** A PHP text in single quotes. Only \ and ' have a meaning there, so nothing can escape. */
const text = (value) => `'${String(value).replace(/\r\n?/g, '\n').replace(/[\\']/g, '\\$&')}'`;
const scalar = (value) => {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean') return String(value);
  if (typeof value === 'number') {
    const digits = String(value);
    if (!Number.isSafeInteger(value) && !/^-?\d{1,9}\.\d{1,6}$/.test(digits)) throw new Error('This number can’t be saved.');
    return digits;
  }
  return text(value);
};
const list = (values) => `[${values.map(scalar).join(', ')}]`;
const pairs = (object, keys = Object.keys(object)) => `[${keys.map((key) => `${text(key)} => ${scalar(object[key])}`).join(', ')}]`;
const rows = (items, write) => (items.length === 0 ? '[]' : `[\n${items.map((item) => `        ${write(item)},\n`).join('')}    ]`);

/** @returns the finished file */
export function writeConfig(c) {
  const title = (t) => pairs(t, ['rule', 'name', 'percent', 'minutes', 'flights'].filter((key) => key === 'name' || t[key] !== undefined));
  const slides = [];
  for (let i = 0; i < c.slides.length; i += 6) slides.push(c.slides.slice(i, i + 6).map(text).join(', '));
  return `<?php
// custom/config.php, made with the Debrief settings page.
return [
    'va' => [
        'website'     => ${scalar(c.va.website)},
        'privacy_url' => ${scalar(c.va.privacy_url)},
        'timezone'    => ${scalar(c.va.timezone)}, // opening dates, and if the browser sends none
    ],
    'app' => [
        'title'         => ${scalar(c.app.title)},
        'language'      => ${scalar(c.app.language)},
        'distance'      => ${scalar(c.app.distance)}, // nm or km
        'weight'        => ${scalar(c.app.weight)}, // kg or lbs
        'demo'          => ${scalar(c.app.demo)},
        'settings_page' => ${scalar(c.app.settings_page)},
    ],
    'vamsys' => [
        'pilot_client_id'   => ${scalar(c.vamsys.pilot_client_id)},
        'redirect_uri'      => ${scalar(c.vamsys.redirect_uri)},
        // Optional. Use a client limited to ops:read, and remove it after the download.
        'ops_client_id'     => ${scalar(c.vamsys.ops_client_id)},
        'ops_client_secret' => ${scalar(c.vamsys.ops_client_secret)},
        'rate_reserve'      => ${scalar(c.vamsys.rate_reserve)},
        // Expected requests per visit for the queue. null = worked out from the slides.
        'visit_cost'        => ${scalar(c.vamsys.visit_cost)},
    ],
    'queue' => ${pairs(c.queue, ['max_waiting'])},
    // Pilot IDs, not usernames. The staff login shows people their own ID.
    'staff' => ${list(c.staff)},
    'slides' => [
        ${slides.join(',\n        ')},
    ],
    'stats' => [
        'statuses'          => ${list(c.stats.statuses)},
        'min_coverage'      => ${scalar(c.stats.min_coverage)}, // percent
        'landing_unit'      => ${scalar(c.stats.landing_unit)}, // fpm or g
        // Only landings above this count, because very soft ones are often a technical fault.
        'landing_above_fpm' => ${scalar(c.stats.landing_above_fpm)},
        'landing_above_g'   => ${scalar(c.stats.landing_above_g)},
    ],
    // First match wins. 'name' => null uses the language file.
    'titles' => ${rows(c.titles, title)},
    // Up to 10. The ID is the vAMSYS activity ID.
    'activities' => ${rows(c.activities, (a) => pairs(a, ['id', 'name']))},
    'thanks' => ${pairs(c.thanks, ['message', 'signed'])},
    'button' => ${pairs(c.button, ['label', 'url'])},
    // Replaces single texts, for example 'welcome.heading' => 'Hello, {first_name}!'
    'texts' => ${rows(Object.entries(c.texts), ([key, value]) => `${text(key)} => ${text(value)}`)},
];
`;
}

export class ConfigError extends Error {
  constructor(message, line) {
    super(line ? `${message} (line ${line})` : message);
  }
}

/**
 * Reads the values from a config.php. Understands lists, texts, numbers, true, false
 * and null. Anything that would need PHP to work it out is refused.
 */
export function readConfig(source) {
  let at = 0;
  const line = () => source.slice(0, at).split('\n').length;
  const fail = (message) => { throw new ConfigError(message, line()); };

  function skip() {
    for (;;) {
      const space = /^(?:\s+|\/\/[^\n]*|#(?!\[)[^\n]*|\/\*[\s\S]*?\*\/)/.exec(source.slice(at));
      if (!space) return;
      // PHP would end at ?> even inside a comment.
      if (!space[0].startsWith('/*') && space[0].includes('?>')) fail('The file contains ?>, which ends the settings early.');
      at += space[0].length;
    }
  }
  const take = (pattern) => {
    skip();
    const match = pattern.exec(source.slice(at));
    if (!match) return null;
    at += match[0].length;
    return match;
  };

  function string() {
    const quote = source[at++];
    let value = '';
    for (;;) {
      if (at >= source.length) fail('A text has no closing quote.');
      const c = source[at++];
      if (c === quote) return value;
      if (c === '\\') {
        const next = source[at++];
        if (quote === "'") value += next === "'" || next === '\\' ? next : `\\${next ?? ''}`;
        else if ('"\\$'.includes(next)) value += next;
        else if (next === 'n') value += '\n';
        else if (next === 't') value += '\t';
        else fail('This text contains a special character code that can’t be read here.');
      } else if (c === '$' && quote === '"') fail('This text contains a PHP variable.');
      else value += c;
    }
  }

  function value(depth) {
    if (depth > 6) fail('The settings are nested too deeply.');
    skip();
    if (source[at] === "'" || source[at] === '"') return string();
    const number = take(/^-?\d+(?:\.\d+)?(?![\w.])/);
    if (number) {
      const result = Number(number[0]);
      if (Math.abs(result) > Number.MAX_SAFE_INTEGER) fail('This number is too large.');
      return result;
    }
    const word = take(/^(?:true|false|null)\b/i);
    if (word) return { true: true, false: false, null: null }[word[0].toLowerCase()];
    const open = take(/^(?:\[|array\s*\()/i);
    if (!open) fail('Something here isn’t a plain value, so it can’t be read.');
    const end = open[0] === '[' ? /^\]/ : /^\)/;
    const items = [];
    const entries = new Map();
    while (!take(end)) {
      const first = value(depth + 1);
      if (take(/^=>/)) {
        if (typeof first !== 'string' && typeof first !== 'number') fail('This name of a setting can’t be read.');
        entries.set(String(first), value(depth + 1));
      } else items.push(first);
      if (!take(/^,/)) {
        if (!take(end)) fail('A comma or a closing bracket is missing.');
        break;
      }
    }
    if (entries.size > 0 && items.length > 0) fail('A list mixes named and unnamed values.');
    return entries.size > 0 ? Object.fromEntries(entries) : items;
  }

  if (source.startsWith('\uFEFF')) source = source.slice(1);
  if (source.length > 200000) throw new ConfigError('This file is too large to be a settings file.');
  if (!take(/^<\?php(?=\s)/)) throw new ConfigError('This isn’t a Debrief settings file: it doesn’t start with <?php.');
  take(/^declare\s*\(\s*strict_types\s*=\s*1\s*\)\s*;/);
  if (!take(/^return\b/)) fail('This isn’t a Debrief settings file, or it contains code of its own.');
  const result = value(0);
  if (!take(/^;/)) fail('The semicolon at the end is missing.');
  take(/^\?>/);
  skip();
  if (at < source.length) fail('There is something after the end of the settings.');
  if (!isGroup(result)) throw new ConfigError('This file contains no Debrief settings.');
  return result;
}

const isGroup = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

/** Puts the values of a file over the defaults. Returns the settings and the names it didn't know. */
export function withDefaults(file, defaults) {
  const config = structuredClone(defaults);
  const unknown = [];
  for (const [section, value] of Object.entries(file)) {
    if (!Object.hasOwn(defaults, section)) unknown.push(section);
    else if (section === 'texts') {
      if (!isGroup(value) && !(Array.isArray(value) && value.length === 0)) throw new ConfigError('"texts" has the wrong form.');
      config.texts = isGroup(value) ? value : {};
    } else if (Array.isArray(defaults[section])) {
      if (!Array.isArray(value)) throw new ConfigError(`"${section}" has the wrong form.`);
      config[section] = value;
    } else {
      if (!isGroup(value)) throw new ConfigError(`"${section}" has the wrong form.`);
      for (const [key, entry] of Object.entries(value)) {
        if (Object.hasOwn(defaults[section], key)) config[section][key] = entry;
        else unknown.push(`${section}.${key}`);
      }
    }
  }
  if (unknown.length === Object.keys(file).length) throw new ConfigError('This file contains no Debrief settings.');
  return { config, unknown };
}
