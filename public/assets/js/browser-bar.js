// Gives the bars of the browser the colour of the page below them, such as the one with the time and
// the battery on a phone. Otherwise, many browsers leave it white.

let watching = false;
const opaque = (colour) => colour !== 'transparent' && !/^rgba\(.*, 0\)$/.test(colour);

/** The colour at the top of the page, or null if the page is scrolled and can't tell. */
function colourAtTop() {
  // Beside the middle, where the demo has its button.
  let element = scrollY > 0 ? null : document.elementFromPoint(innerWidth * 0.8, 1);
  if (!element) return null;
  // The top of a slide can be a shape, which has no background. Its header knows the area.
  const area = element.closest('.stage')?.querySelector('.chrome, .header')?.className.match(/tone-(\w+)/)?.[1];
  if (area) return area === 'white' ? '#ffffff' : getComputedStyle(document.documentElement).getPropertyValue(`--${area}`).trim();
  for (; element && element !== document.body; element = element.parentElement) {
    const { backgroundColor } = getComputedStyle(element);
    if (opaque(backgroundColor)) return backgroundColor;
  }
  return '#ffffff';
}

/** Call it after the top of the page has changed. */
export function matchBrowser() {
  // On a large screen, a slide is a card on a grey area, so the size matters, too.
  if (!watching) addEventListener('resize', matchBrowser);
  watching = true;
  const colour = colourAtTop();
  if (!colour) return;
  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.append(meta);
  }
  if (meta.content !== colour) meta.content = colour;
  // Safari ignores the theme colour since iOS 26 and looks at the background of the page instead.
  document.documentElement.style.setProperty('--browser-bar', colour);
}
