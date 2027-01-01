# Design source files

The approved screens as plain HTML. Open them in a browser to see exact shapes, sizes, spacing and type.

| File | Screen |
|---|---|
| [flights.html](flights.html) | Flights and hours |
| [aircraft.html](aircraft.html) | Aircraft types and registrations |
| [summary.html](summary.html) | Summary |
| [map.html](map.html) | Map of the year, with [globe.js](globe.js) and [globe-land.js](globe-land.js) |
| [share-panel.html](share-panel.html) | "Keep your Debrief" panel over the summary |
| [saved-image.html](saved-image.html) | The image that "Share as image" creates |
| [pdf.html](pdf.html) | Sample PDF with three slides. Print it to see the result |
| [queue-waiting.html](queue-waiting.html) | Waiting in the queue |
| [queue-turn.html](queue-turn.html) | Your turn |
| [closed.html](closed.html) | Closed |
| [staff-console.html](staff-console.html) | Staff console |
| [palette.js](palette.js) | Calculates all colours from the VA's two colours |

To try other colours, add them to the address: `flights.html?primary=5b1a6e&secondary=7fe0b0`

**These are references, not app code.** Take over the look, the SVG shapes and the colour calculation, but build the app to the rules in `AGENTS.md`:

- The font is loaded from Google here. The app must host it itself.
- Styles are inline here. The app's Content-Security-Policy needs them in CSS files.
- Phone screens have a fixed size of 390 × 844 here. The app must fit every screen.
- Nothing works or moves here, except the globe. Behaviour and animations are described in `docs/DESIGN.md`.
- All names and numbers are made up.

**Map of the year** ([picture](../map.png)):

- The globe works: drag it, or focus it and use the arrow keys. Its drawing and maths can be taken over into the app.
- Made-up pilots: `map.html?pilot=region`, `?pilot=world` and `?pilot=few`. Add `&still=1` for the saved image.
- Every route is a great circle. Great circles look straight from directly above, so the globe is seen at an angle and the lines are raised, like a flight.
- `palette.js` now also calculates `map-land` and `map-route`.
- The land outlines come from [Natural Earth](https://www.naturalearthdata.com/), which is in the public domain. Small islands are left out.

**Saving and sharing** ([picture](../saving.png)):

- Saved files leave out the progress bar and buttons. Only the summary gets new spacing, to fill the free space.
- With "Show my name" off, "Alex, your 2026 title is" becomes "Your 2026 title is", and "flights, Alex." becomes "flights". Every text with a name needs such a version.
- `pdf.html` was tested only in Chromium, with its own page size and on A4. Test the other browsers. The app uses another page size and a rule for Firefox, because `100vh` adds empty pages there; see `public/assets/css/save.css`.

The other slides have no drawing yet and follow the same style. If the approved look changes, update these files and the pictures with it.
