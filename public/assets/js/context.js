// Everything a slide or screen may use: texts, number formats, units, the VA and its colours.
import { createTexts } from './texts.js';
import { contrast, palette } from './palette.js';

const KM_PER_NM = 1.852;
const LBS_PER_KG = 2.20462;

export function createContext(settings, withName = true) {
  const { texts, language, year, va, distance, weight } = settings;
  const text = createTexts(texts, language, withName);
  const colours = palette(va.primary, va.secondary);
  const area = { primary: colours.primary, secondary: colours.secondary, white: '#ffffff' };
  return {
    ...text,
    year,
    va,
    withName,
    /** The same, but the pilot's name can't appear anywhere. */
    withoutName: () => createContext(settings, false),
    colours,
    isDark: (tone) => contrast('#ffffff', area[tone]) >= 4.5,
    distance: (nm) => text.number(Math.round(distance === 'km' ? nm * KM_PER_NM : nm)),
    distanceUnit: text.t(`unit.${distance}`),
    weight: (kg) => text.number(Math.round(weight === 'lbs' ? kg * LBS_PER_KG : kg)),
    weightUnit: text.t(`unit.${weight}`),
    landing: ({ value, unit }) => (unit === 'g' ? text.number(value, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : text.number(value)),
    laps: (laps) => text.number(laps, { maximumFractionDigits: 1 }),
  };
}
