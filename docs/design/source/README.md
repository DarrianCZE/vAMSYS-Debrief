# Design source files

The approved screens as plain HTML. Open them in a browser to see exact shapes, sizes, spacing and type.

| File | Screen |
|---|---|
| [flights.html](flights.html) | Flights and hours |
| [aircraft.html](aircraft.html) | Aircraft types and registrations |
| [summary.html](summary.html) | Summary |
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
- Nothing works or moves here. Behaviour and animations are described in `docs/DESIGN.md`.
- All names and numbers are made up.

The other slides have no drawing yet and follow the same style. If the approved look changes, update these files and the pictures with it.
