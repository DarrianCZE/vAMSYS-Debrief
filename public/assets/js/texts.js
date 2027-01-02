// Fills texts with values, chooses plurals and formats numbers in the VA's language.

/** @param withName false uses the version of each text without the pilot's name, and never fills in the name */
export function createTexts(texts, language, withName = true) {
  // Plain "en" would mean American dates.
  const locale = language === 'en' ? 'en-GB' : language;
  const plural = new Intl.PluralRules(locale);
  const number = (value, options) => new Intl.NumberFormat(locale, options).format(value).replace('-', '−');
  // A count decides about the plural and is written like every other number. A year isn't one, so it stays as it is.
  const shown = (name, value) => (name === 'count' && typeof value === 'number' ? number(value) : value);
  const replace = (text, values) => text.replace(/\{(\w+)\}/g, (all, name) => shown(name, values[name]) ?? all);
  const choose = (key, values) => {
    const text = (withName ? null : texts[`${key}.no_name`]) ?? texts[key] ?? key;
    return typeof text === 'string' ? text : text[plural.select(values.count ?? 0)] ?? text.other ?? '';
  };
  const filled = (text, values) => replace(text, withName ? values : { ...values, first_name: '' });
  const t = (key, values = {}) => filled(choose(key, values), values);
  return {
    t,
    /** The two parts of a text before and after one of its values, for a value that is drawn in its own way. */
    around(key, name, values) {
      const [before, after = ''] = choose(key, values).split(`{${name}}`);
      return [filled(before, values), filled(after, values)];
    },
    number,
    percent: (value) => number(value / 100, { style: 'percent', maximumFractionDigits: 0 }),
    month: (month) => new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(Date.UTC(2024, month - 1, 1)),
    monthLetter: (month) => new Intl.DateTimeFormat(locale, { month: 'narrow', timeZone: 'UTC' }).format(Date.UTC(2024, month - 1, 1)),
    date: (day, options = { day: 'numeric', month: 'long' }) =>
      new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(new Date(day + 'T00:00:00Z')),
    duration: (minutes) =>
      minutes < 60
        ? t('time.short', { minutes })
        : t('time.long', { hours: number(Math.floor(minutes / 60)), minutes: String(minutes % 60).padStart(2, '0') }),
  };
}
