// Loads the drawing part of the slides a story needs.
/** @param own IDs of the VA's own slides, which aren't in a public folder @param root the way from this page to public/ */
export async function loadModules(slides, own = [], root = '') {
  const place = (id) => (own.includes(id) ? new URL(`${root}api/asset.php?slide=${id}`, document.baseURI).href : `../slides/${id}.js`);
  return Promise.all(slides.map(async ({ id, data }) => ({ id, data, module: (await import(place(id))).default })));
}
