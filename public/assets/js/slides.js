// Loads the drawing part of the slides a story needs.
export async function loadModules(slides) {
  return Promise.all(slides.map(async ({ id, data }) => ({ id, data, module: (await import(`../slides/${id}.js`)).default })));
}
