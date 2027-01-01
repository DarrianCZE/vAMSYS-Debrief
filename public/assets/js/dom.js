// Small helpers to build pages from elements, never from HTML text, so nothing can become code.

const SVG = 'http://www.w3.org/2000/svg';

function fill(element, props, children) {
  for (const [name, value] of Object.entries(props ?? {})) {
    if (value === null || value === undefined || value === false) continue;
    if (name.startsWith('on')) element.addEventListener(name.slice(2), value);
    else if (name === 'vars') for (const [k, v] of Object.entries(value)) element.style.setProperty('--' + k, v);
    else if (name !== 'value') element.setAttribute(name, value === true ? '' : value);
  }
  element.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  // A select needs its options before it can have a value.
  if (props?.value !== undefined && props.value !== null) element.value = props.value;
  return element;
}

export const h = (tag, props, ...children) => fill(document.createElement(tag), props, children);
export const s = (tag, props, ...children) => fill(document.createElementNS(SVG, tag), props, children);

export const pageData = () => JSON.parse(document.getElementById('data').textContent);
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
