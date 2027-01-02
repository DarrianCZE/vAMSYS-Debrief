# Design source files

The approved screens as plain HTML. Open them in a browser to see exact shapes, sizes, spacing and type.

| File | Screen |
|---|---|
| [flights.html](flights.html) | Flights and hours |
| [welcome.html](welcome.html) | Welcome: the runway |
| [aircraft.html](aircraft.html) | Aircraft: the types, and the favourite aircraft parked side by side |
| [title.html](title.html) | Pilot title: the rosette |
| [slides/](slides) | More backgrounds and states of these three slides |
| [airline.html](airline.html) | You and the airline. More states are in [airline/](airline) |
| [comparison/](comparison) | The line with a comparison on five other slides |
| [comparison.js](comparison.js) | How both make room for long texts |
| [participation/](participation) | All activities, in every state |
| [bars/](bars) | The colours of the bars on white slides and of the busiest month |
| [summary.html](summary.html) | Summary |
| [map.html](map.html) | Map of the year, with [globe.js](globe.js), [map-slide.js](map-slide.js) and [globe-land.js](globe-land.js) |
| [share-panel.html](share-panel.html) | "Keep your Debrief" panel over the summary |
| [saved-image.html](saved-image.html) | The image that "Share the summary" creates |
| [queue-waiting.html](queue-waiting.html) | Waiting in the queue |
| [queue-turn.html](queue-turn.html) | Your turn |
| [closed.html](closed.html) | Closed |
| [staff-console.html](staff-console.html) | Staff console |
| [setup/](setup) | Setup page, every step and state |
| [console/](console) | New settings in the staff console, and the staff login |
| [link/](link) | The picture that other apps show for a link |
| [version/](version) | "Version" row, update and going back |
| [palette.js](palette.js) | Calculates all colours from the VA's two colours |

To try other colours, add them to the address: `flights.html?primary=5b1a6e&secondary=7fe0b0`

**These are references, not app code.** Take over the look, the SVG shapes and the colour calculation, but build the app to the rules in `AGENTS.md`:

- The font is loaded from Google here. The app must host it itself.
- Styles are inline here. The app's Content-Security-Policy needs them in CSS files.
- Phone screens have a fixed size of 390 × 844 here, except the map, which fits every window. The app must fit every screen.
- Some pictures of states ("states" below) show one element several times, with a small label above each. The labels aren't part of the app.
- Nothing works or moves here, except the globe. Behaviour and animations are described in `docs/DESIGN.md`.
- All names and numbers are made up.
- **For texts, the app counts,** not these drawings: they keep the words they were approved with. For example, they say "hours in the air" where the app says "flight hours" since 0.12.0. The texts are in `lang/en.php`, and the demo shows every screen.
- `closed.html` has a button that the app doesn't have (owner's decision).

**Map of the year** ([first picture](../map.png), [sign and zooming](../map-zoom.png)):

- The globe works: drag it, use two fingers, the mouse wheel or the buttons, or focus it and use the keys. `globe.js` is the app's own `globe-maths.js` and `globe.js` with zooming and the sign added. New parts are marked with "New". `map-slide.js` connects it with the sign, the text and the buttons.
- Made-up pilots: `map.html?pilot=region`, `world`, `few`, `one` and `islands`. Add `&still=1` for the saved image, `&calm=1` for reduced motion, and `&zoom=2` for presses on "Zoom in".
- Every route is a great circle. Great circles look straight from directly above, so the globe is seen at an angle and the lines are raised, like a flight.
- `palette.js` also calculates `map-land` and `map-route`.
- The land outlines come from [Natural Earth](https://www.naturalearthdata.com/), which is in the public domain. Small islands are left out.

### Map: the sign and zooming

Approved by the owner on 2 January 2027. In `map.png`, the small text at the bottom left is the old version.

**The sign**

- A hand in a circle in the colours `line-primary` and `on-line-primary`, with the text beside it. It stands below the lowest place for airports in the first view, so it never covers a route's end or a code.
- It is there from the start. After 0.8 seconds, the circle moves 10 design pixels to both sides, twice, in 2.4 seconds. The globe turns with it, by 26 design pixels. Then both stand still, exactly in the first view.
- While the globe follows the hand, no code appears or disappears. This doesn't count as turning, so the story goes on.
- With reduced motion, nothing moves. The arrows in the circle say the same.
- The first drag, pinch, wheel, key or button ends it. It doesn't come back, also not after "Reset view". Then only "Drag to see 2 more airports" is shown, without the hand, and only if airports are on the far side.
- "scroll to zoom" with `(hover: hover) and (pointer: fine)`, otherwise "pinch to zoom". The text may take several lines and grows upwards.

**Zooming**

- The first view is the smallest size. The closest one shows about 500 nautical miles from the left to the right edge. The steps of the buttons are equal, about 1.6 times each, so the number of presses depends on the pilot.
- Two fingers and the wheel keep the place under them where it is. Two fingers can turn the globe at the same time. One finger must be on the globe, the other may be beside it. When one is lifted, the other goes on turning.
- The buttons and keys have no place of their own. They go to the main base, or after turning to the airport nearest to the middle, and bring it closer to the middle. So nobody ends in an empty sea.
- **The globe stays tilted while zooming,** so that great circles never look straight. A globe that is shown whole leans over during the first two steps.
- **The horizon stays below the heading.** When the real one is higher, a line with the same look is drawn there, and nothing is drawn above it.
- More codes when closer: 7 times the zoom, as far as they fit. Codes keep clear of the zoom buttons and "Reset view". Lines and dots keep their thickness.
- If an airport would be under the zoom buttons in the first view, that view makes room for them. The whole globe stays where it is.
- A press on a button moves for 0.3 seconds, "Reset view" for 0.6. With reduced motion, both are immediate.
- Zooming pauses the story, like turning. The wheel counts only over the globe, and must not scroll the page there.

**Buttons**

- At the right edge above the curve, one above the other, 8 px apart, and never smaller than 44 × 44 px. At the closest or smallest size, the one that can't be used has a dashed border and `aria-disabled="true"`. It stays focusable, and pressing it does nothing.
- A press on a button is never a tap on the slide. Around them, tapping and swiping work as before.

**Keyboard and screen reader**

- Focus order: globe, "Reset view" (only after turning or zooming), "Zoom in", "Zoom out", then the rest of the story.
- On the globe: arrow keys turn, `+` (or `=`) and `-` zoom. Everywhere else, the arrow keys change the slide.
- "Reset view" disappears when it was pressed. With the keyboard, the focus then goes to the globe. A mouse never focuses the globe.
- **Announcements:** none while turning or zooming, because the description of the slide already has everything important. Screen readers say by themselves when a button can't be used any more. The label of the globe changes to "Globe with the routes flown, main base QEX. Turn it with the arrow keys, zoom with plus and minus."

**Saved images and PDF:** the first view, without the sign and the buttons. If airports are on the far side, they say "2 airports beyond the horizon", as before.

Tested in Chromium only, at 390 × 844, 393 × 660, 320 × 568 and as a card on a desktop, with simulated fingers. The owner tried it with two fingers on real phones on 2 January 2027, and it works.

### Welcome, Aircraft and Pilot title

Approved by the owner on 2 January 2027 ([picture](../slides-without-fins.png)). They replace the versions with a tail fin. Debrief uses no tail fins any more.

| Slide | Files |
|---|---|
| Welcome | [Secondary background](welcome.html) · [Primary background](slides/welcome-primary.html) · [Very long name](slides/welcome-long.html) · [Without the name](slides/welcome-no-name.html) · [Saved picture and PDF](slides/welcome-saved.html) |
| Aircraft | [Secondary background, three of each](aircraft.html) · [White background](slides/aircraft-white.html) · [Primary background](slides/aircraft-primary.html) · [Two types, two registrations](slides/aircraft-two.html) · [One type, one registration](slides/aircraft-one.html) · [No registration known](slides/aircraft-none.html) · [Long type name, fleets without a code](slides/aircraft-long.html) |
| Pilot title | [Secondary background](title.html) · [Primary background](slides/title-primary.html) · [White background](slides/title-white.html) · [Three lines, long text](slides/title-long.html) · [Very long title](slides/title-longest.html) · [Saved picture and PDF, without the name](slides/title-saved.html) |

**For all three**

- The text comes first. The drawing gets the space that is left below it, so no text ever stands on a drawing by accident. Sizes of names, titles and headings are calculated as before (`fitWords`, `fitLine`, `fitTwoLines`).
- Nothing moves, so there is nothing to change for reduced motion. The drawings are hidden from screen readers.
- Colours: `accent-…` and `on-accent-…` of the background, as the app calculates them already. They and `track-white` are now in `palette.js` here, too. If the two colours of a VA are nearly the same, the accent is the text colour.
- The lines between areas are white. Around the rosette, too.
- The drawings are only `<path>`, `<rect>` and `<circle>`, some in a `<g>` with a `transform`. All were drawn from scratch.
- Saved pictures are the same, without the progress bar and the pause button.

**Welcome**

- The runway is at most 458 design pixels high and stands on the bottom edge. It stretches to the full width (`preserveAspectRatio="none"`). With a long name it gets flatter, which looks like a lower point of view.

**Aircraft**

- "Your favourite tails" is now "Your favourite aircraft" (text `aircraft.tails`).
- **New: the ICAO type code** below each registration, such as "A20N". It comes from the fleet of the aircraft in the names file, so it needs no new data and no new request. The slide has to receive it with each registration. If a fleet has no code, leave the line out, and keep the planes level when another one has it.
- The bars and the heading stay as they are, with the codes.
- The lower area is at most 384 design pixels high and gets lower when the window is low. The planes take the height that is left between the heading and the registrations.
- One, two or three aircraft share the width and stand in the middle. A single one may be 260 design pixels wide, the others 200.
- **No registration known:** one large parked plane without text, and no second heading.
- For screen readers, add the type: "EX-NTA, A20N, 23 flights".

**Pilot title**

- The rosette keeps its size: the drawing is as wide as the slide, 390 to 362. When the text needs more room, it moves down and the bottom edge cuts it off (`xMidYMin slice`).
- It fits every title, also those a VA makes up. It is a general award, so it never shows what the title is about.
- "Tail Loyalist" keeps its name.

Tested in Chromium only, at 390 × 844, 393 × 660, 320 × 568 and as a card on a desktop, in the live previews, with five colour pairs and with 30% longer texts.

### You and the airline, and the line with a comparison

Approved by the owner on 2 January 2027 ([picture](../airline.png)). The texts and the rules for when something is shown are in `docs/DESIGN.md`, section 7.

- **You and the airline:** [Both facts, white](airline.html) · [Secondary background](airline/secondary.html) · [Primary background](airline/primary.html) · [1 in 5](airline/five.html) · [1 in 200](airline/most.html) · [Only the landings](airline/landings.html) · [Only the share](airline/share.html) · [Very long name](airline/long-name.html) · [Texts 50% longer](airline/translation.html) · [Saved picture and PDF](airline/saved.html)
- **The line:** [Flights and hours, with the note](comparison/flights.html) · [Flights and hours, only the line](comparison/flights-only.html) · [Flights and hours, very long name](comparison/flights-long.html) · [Flights and hours, saved picture and PDF](comparison/flights-saved.html) · [Distance](comparison/distance.html) · [Distance, very long name](comparison/distance-long.html) · [Passengers](comparison/passengers.html) · [Passengers, very long name](comparison/passengers-long.html) · [Passengers, white background](comparison/passengers-white.html) · [Cargo](comparison/cargo.html) · [Cargo, very long name](comparison/cargo-long.html) · [Longest flight](comparison/longest.html) · [Longest flight, very long name](comparison/longest-long.html) · [Longest flight, primary background](comparison/longest-primary.html)

These files work: `comparison.js` lays them out in the browser. Everything that depends on the length of a text is in there.

**Colours**

`comparison.js` calculates two more colours for each background. The app's `palette.js` has them, too:

| Colour | Used for | Rule |
|---|---|---|
| `field-…` | The aircraft of the others | The colour of the lower area, mixed with 35% of its text colour |
| `own-…` | The pilot's own aircraft | The VA's other colour if its contrast with the lower area is at least 3:1, otherwise the text colour there |

The lower area is the accent colour of the background. On white, it is the button colour, with a band in the secondary colour above it.

**You and the airline**

- The large number stands between the words before and after it. Keep the order of the sentence, also in translations, where the number can come first or last.
- **The field** has exactly as many aircraft as the sentence says, from 5 to 200, with the pilot's own one included. It is 1.77 times as large and has free space around it. The others are as large as possible. Fewer than 8 stand in one row.
- **Only the landings:** the pilot's own aircraft, large and alone, because a number of aircraft would mean nothing.
- **Only the share:** its number is the large one at the top, and the field fills the whole lower area.
- **Long texts:** the curve moves down with the sentence. If the field gets lower than 170 design pixels, both numbers shrink in steps of 5%, to 55% at the least. The sentences are never cut off. The VA's name in the header still ends with "…", as on every slide.
- **Movement:** the digits flip for 1.2 seconds. Then the drawing builds in about 1 second: the aircraft appear from left to right, the pilot's own one last. With reduced motion, the finished picture is there at once.

**The line**

- A rounded bar that runs off the right edge, like those of the aircraft slide, 18 px below the number and its label. On "Longest flight" it is below the distance. 17 px, weight 700, as many lines as it needs, never cut off.
- White with ink on a coloured background. On white: `bars-white` with `on-bars-white`, as in the other bars.
- It is no button, and nothing moves.
- **Without a comparison** the bar isn't there, and the slide is exactly as before. Never leave an empty place.

| Slide | What makes room |
|---|---|
| Flights and hours | The hours shrink until they are clear of the curve: 122 instead of 168 with the note about the days, 156 without it, 80 at the least. The bar stands between the label and the note. The flights keep their size |
| Distance | The globe moves down by at most 28 px. If that isn't enough, the number shrinks, to 72 at the least |
| Passengers, Cargo | The drawing moves down, to 20 px below the bar, and the bottom edge may cut it off |
| Longest flight | The arc uses the free space at the bottom. If that isn't enough, the time shrinks, to 56 at the least |

**Two corrections to the slides as they were built** (both are in the app since 0.12.0)

- **Passengers on white:** the white windows can't be seen there. They get `track-white`.
- **Longest flight on primary:** the aircraft is in ink, which is nearly the same as a dark primary. It gets the text colour of the background.

**Screen readers**

- The drawings are hidden. The order is that of the slide: heading, the landings, the share of flights.
- The comparison is read right after the number and its label, and before any other note, as a normal sentence.

**Saved pictures** are the same, without the progress bar and the pause button.

Tested in Chromium only, at 390 × 844, 393 × 660, 320 × 568 and as a card on a desktop, in the live previews, with five colour pairs, a very long name and 50% longer texts.

### All activities ([picture](../participation.png))

Approved by the owner on 2 January 2027. All names and the banner are made up.

- **The three backgrounds, and the saved picture:** [Primary background](participation/primary.html) · [White background](participation/white.html) · [Secondary background](participation/secondary.html) · [In the picture of all slides](participation/saved.html)
- **What can be missing:** [Highlight not completed](participation/taken.html) · [Highlight without a banner](participation/no-picture.html) · [One kind only, without a highlight](participation/no-top.html) · [One kind only: a single tour](participation/one.html)
- **All nine kinds, long names and long translations:** [All nine kinds](participation/nine.html) · [Very long name](participation/nine-long.html) · [Very long name, no banner](participation/nine-long-none.html) · [Long translation](participation/german.html)
- **Banners of every shape:** [Very wide, 4 to 1: whole](participation/wide.html) · [3 to 1: whole](participation/three.html) · [16 to 9: whole](participation/tv.html) · [Square: beside the name, whole](participation/square.html)
- **Sizes:** [Small phone, 320 x 568](participation/small.html) · [Small phone, all nine kinds](participation/small-nine.html) · [Phone on its side: it scrolls](participation/low.html) · [Desktop](participation/desk.html)
- **Other colours:** [Plum and mint](participation/plum.html) · [Light primary, dark secondary](participation/sky.html) · [Two pale colours](participation/pale.html) · [Two nearly identical colours](participation/same.html)

- **Banner:** it keeps its own shape and is never distorted. Above the name, at least 85% of its height can be seen; what is cut goes equally at the top and bottom. Without the room for that, it stands beside the name, whole. Anything wider than 4 to 1 is cut at the sides.
- **Without a banner,** the ticket has only the name. Without a highlight, there is no ticket.
- **One kind only:** its name stands below the number, and there is no list.
- **From seven kinds on,** the number, the heading and the distances are smaller, so that nine fit.
- **Stripe at the bottom:** with up to six kinds and no banner, or with one kind only.
- Nothing moves except the digits of the number.

### Bars in the airline's colours ([picture](../bars.png))

Chosen by the owner on 2 January 2027. Only the colours are new. The app's own slides are binding for the shapes.

- **On white:** [Airports](bars/airports.html) · [Online networks](bars/networks.html) · [Distance](bars/distance.html). The second and later bars, and the line with a comparison, are `bars-white` with `on-bars-white`. The same goes for Aircraft, Cargo, Passengers and Longest flight.
- **Busiest month:** [Primary background](bars/month-primary.html) · [Secondary background](bars/month-secondary.html) · [White background](bars/month-white.html). The best month is `best-…` and the others are `months-…` of the background.

### Link preview ([picture](../link-preview.png))

Approved by the owner on 2 January 2027: [With a name](link/name.html) · [With a logo](link/logo.html) · [Very long name](link/long.html) · [Long translation](link/translation.html). 1200 × 630 pixels.

- The name is 44 px, 36 from 25 letters on and 30 from 41 on. A logo is at most 460 × 72.
- The line below the year is 68 px, or as small as it needs to end before the plane.

### Saving and sharing ([picture](../saving.png))

- Saved files leave out the progress bar and buttons. Only the summary gets new spacing, to fill the free space.
- With "Show my name" off, "Alex, your 2026 title is" becomes "Your 2026 title is", and "flights, Alex." becomes "flights". Every text with a name needs such a version.
- All slides in one picture ([picture](../all-slides.png)) have no file here. The app lays them out itself, see `posterPlan` in `public/assets/js/save.js` and `public/assets/css/save.css`. The rules are in `docs/DESIGN.md`, "Saving and sharing".

## Setup page, console settings and "Version" row

Pictures: [setup](../setup.png), [console settings](../console-settings.png), [activities](../console-activities.png), [version](../version.png), [other colours](../console-colours.png). Long phone pages are cut off in the pictures, not in the files. `console-settings.png` still shows the first version of "Activities"; `console-activities.png` replaces that part.

Phone and desktop are separate files, but one page in the app. Below 1000 px, use the phone layout. From 1000 to 1160 px, keep the desktop layout, but put the live preview of the console sections behind its button. Phone files also work at 320 px.

### Shared rules

- **Setup colours:** the neutral pair `#24425c` and `#c9d6df` up to step 7, also after the owner has chosen colours. Only the preview shows the VA's colours. The page "Debrief is set up." is the first one in them.
- **New colours in `palette.js`:**

| Colour | Used for |
|---|---|
| `tint` | Calm boxes, locked fields, the chosen option |
| `line-primary`, `on-line-primary` | Lines and buttons on primary. Secondary if its contrast is at least 3:1, otherwise the text colour |
| `on-reverse-primary`, `on-reverse-secondary` | Text on an area in the text colour: the current section, and the button in the "withdrawn" band |

- `--va-…` is only for the preview in the setup files. In the app, those are the colours the owner enters.
- **States have a shape, never only a colour:** a tick in a circle is fine, a triangle is a warning, a cross in an octagon is a problem, dots in a dashed circle mean waiting, an "i" is a note, and a padlock means locked. There is no red.
- **Three strengths of boxes:** filled for a problem, outlined for a warning, pale for everything else.
- **Buttons that can't be used** have a dashed border. Keep them focusable with `aria-disabled="true"`, and say why in the text nearby.
- **Locked fields** are `disabled` here. Use `readonly` for text fields in the app, so that screen readers can reach them.
- **Long texts:** buttons have a minimum height and grow. Never cut off a label.

### What the drawings can't show

**Movement.** With reduced motion, nothing moves and every change is immediate.

- Setup and installing: when a step is finished, the plane rolls to the next one in about 0.6 seconds, and the line behind it becomes solid.
- Waiting: the dashed circle turns slowly.
- Slides and rules: the other rows make room in about 0.2 seconds while one is moved.
- "Saved." disappears after about 4 seconds, and the bar with it. Errors stay until the next try.

**Focus**

- A new setup step moves the focus to its heading. Tab order: heading, fields from top to bottom, "Back", "Skip", "Continue", then finished steps.
- "Continue" with an error moves the focus to the first wrong field. Its message is linked with `aria-describedby` and announced once.
- After "Remove", the focus goes to the next entry, or to the "Add" field if the list is empty.
- Dialogs: as in "Keep your Debrief". The focus starts on the heading. Escape means "Cancel", but does nothing while installing.
- After "Add another", the focus goes to the new field. For "Add an activity", see "Choosing activities".

**Setup code.** Accept it with or without dashes and spaces, in upper or lower case. The field wraps into two lines. The code stays in the field after an error. Nothing is checked before "Start setup".

**Setup steps.** Finished steps are links in the desktop list. On a phone, use "Back". "Continue" on step 1 and "Finish setup" can't be used while a problem is shown.

**Moving slides and rules.** Drag the handle with a mouse or finger. Pressing it (Enter, Space, click or tap) opens the row with "Move up" and "Move down". While the handle has the focus, the up and down arrow keys move the row, too. Announce the new place, such as "Distance, place 4 of 19". Slides that are off stay in the list where they are, without a number. "Everyone else" stays last in the titles, because no rule after it could ever win.

**Unsaved changes.** The bar sticks to the bottom of the window, below the content. It must never cover the focused element. Ask before leaving a section with unsaved changes.

**Live preview.** On a desktop it stays visible beside the form. On a phone it opens as a full page from "Show the preview". It shows the slide that belongs to the field in use, and is hidden from screen readers.

**While Debrief is on,** the slides, the activities and the VA name are locked, because they are part of the consent text. Colours and logos stay open.

**Debug tools** ([picture](../debug-tools.png)). Approved by the owner on 2 January 2027. English only.

- **The steps:** [Before the check](console/debug-phone-start.html) · [Running](console/debug-phone-running.html) · [Your own login](console/debug-phone-own.html) · [Back from the login](console/debug-phone-looking.html)
- **The answer:** [Fine](console/debug-phone-fine.html) · [First check](console/debug-phone-first.html) · [Only changes](console/debug-phone-changed.html) · [Something is missing](console/debug-phone-problem.html) · [Report open](console/debug-phone-report.html) · [Copied](console/debug-phone-copied.html) · [Many problems](console/debug-phone-many.html) · [One part skipped](console/debug-phone-skipped.html)
- **In the way:** [No secret](console/debug-phone-no-secret.html) · [Secret refused](console/debug-phone-refused.html) · [No answer](console/debug-phone-silent.html) · [Login failed](console/debug-phone-login-failed.html) · [Debrief is on](console/debug-phone-on.html)
- **Desktop:** [Before](console/debug-desktop-start.html) · [Your own login](console/debug-desktop-own.html) · [Fine](console/debug-desktop-fine.html) · [Only changes](console/debug-desktop-changed.html) · [Something is missing](console/debug-desktop-problem.html) · [Report open](console/debug-desktop-report.html) · [Many problems](console/debug-desktop-many.html) · [No secret](console/debug-desktop-no-secret.html)
- After every step, the focus moves to the heading of the next one. "Copied" stays for 4 seconds. If the browser doesn't allow copying, the report opens with its text selected.

**Choosing activities** ([picture](../console-activities.png)). Approved by the owner on 2 January 2027. English only.

- "Add an activity" is replaced by the search box, with the focus in the search field. "Close" and Escape bring the button back and put the focus on it.
- The search looks at the names, without looking at upper and lower case. The latest activities come first. 10 are shown, and "Show more" adds 10 and moves the focus to the first new one. Announce the number of results once the typing stops.
- **After "Add",** the box stays open and the button becomes a tick with "Added". Keep the focus in that row and announce the name. With the tenth activity, the box is replaced by "That is the most you can add: 10 activities.", which gets the focus.
- "Name pilots see" starts with the name from vAMSYS. The field grows with a long name.
- **Dates** use the VA's time zone (owner's decision) and leave out what is the same: "12 September 2026", "2 to 8 March 2026", "1 June to 31 August 2026", "15 December 2025 to 31 January 2026". With only one of the two: "from 1 December 2026" or "until 31 January 2026". There is no text for an activity without any date, because every activity should have one. If one does turn up, show only its kind.
- **Same name, kind and dates:** add the ID to all of them, as in "Event, 2 to 8 March 2026, ID 118", in the results and in the chosen rows.
- "Enter an ID instead" closes the box and adds a row with the fields for ID and name. If the ID is in the airline data, the row changes to the normal one, and an empty name is filled in. Wait until the ID field loses the focus. Otherwise the fields stay, with "Not in the airline data of 2026."
- **No airline data,** or a download from before activities were part of it: the note is shown, every row has both fields, and "Add an activity" adds an empty one. The link leads to the "Airline data" row.
- "2026" is the year of the Debrief.

**Withdrawn version.** The band is the first thing on every console page and can't be closed. Announce it once per visit. If Debrief is on, its dialog says "Turn Debrief off first."

**Installing.** The dialog can't be closed. Announce each step when it starts. If the connection drops, keep the dialog and ask the server again. If the page was closed, the console opens with "The last update was interrupted."

**Release notes and lists of files** scroll inside their box, which can be focused. They are plain text: show headings and lists only if they can be recognised safely.

Tested in Chromium only, at 320, 390 and 1280 px, and with 30% longer texts. Text contrast is at least 4.5:1 in 50,000 random colour pairs.

### Files: setup page

| Part | Files |
|---|---|
| Setup code | [Setup code, empty, desktop](setup/code-desktop.html) · [Setup code, empty, phone](setup/code-phone.html) · [Setup code, wrong, phone](setup/code-phone-error.html) · [Setup code, all states](setup/code-states.html) |
| Blocked: shown instead of the code | [Private files are open, desktop](setup/blocked-desktop.html) · [No HTTPS, phone](setup/blocked-phone.html) · [Can't save files, phone](setup/blocked-phone-save.html) |
| Step 1: server check | [All fine, desktop](setup/server-desktop.html) · [A warning and a problem, desktop](setup/server-desktop-problem.html) · [A warning and a problem, phone](setup/server-phone.html) · [Every result, states](setup/server-states.html) |
| Step 2: address and privacy policy | [Connect, desktop](setup/connect-desktop.html) · [Connect, address copied, phone](setup/connect-phone.html) · [Errors and warning, states](setup/connect-states.html) |
| Step 3: Pilot API client | [Client ID, desktop](setup/client-desktop.html) · [Missing, phone](setup/client-phone.html) · [Not a number, phone](setup/client-phone-number.html) |
| Step 4: staff | [You were added, 4 people, desktop](setup/staff-desktop.html) · [Empty list, phone](setup/staff-phone.html) · [25 people, phone](setup/staff-phone-many.html) · [25 people, desktop](setup/staff-desktop-many.html) · [Messages, states](setup/staff-states.html) |
| Step 5: airport and aircraft names | [Empty, desktop](setup/names-desktop.html) · [Filled and tested, phone](setup/names-phone.html) · [Saved earlier, phone](setup/names-phone-saved.html) · [Test results, states](setup/names-states.html) |
| Step 6: look | [Filled, desktop](setup/look-desktop.html) · [Name missing, phone](setup/look-phone.html) · [Very long name, phone](setup/look-phone-long.html) |
| Step 7: summary | [All checks passed, desktop](setup/summary-desktop.html) · [Check failed, steps skipped, phone](setup/summary-phone.html) · [Check running, phone](setup/summary-phone-running.html) |
| Done, and two pages without a way in | [Done, in the VA's colours, desktop](setup/done-desktop.html) · [Done, in the VA's colours, phone](setup/done-phone.html) · [Setup address opened later, desktop](setup/finished-desktop.html) · [Setup address opened later, phone](setup/finished-phone.html) · [Damaged settings, desktop](setup/damaged-desktop.html) · [Damaged settings, phone](setup/damaged-phone.html) |

### Files: console settings

| Part | Files |
|---|---|
| Overview, with the sections | [Overview: approved rows, new sections and Version, desktop](console/overview-desktop.html) · [Overview, phone](console/overview-phone.html) · [For all settings, states](console/save-states.html) |
| Airline data | [Every state of the row, states](console/data-states.html) · [Remove the secret, phone](console/data-phone.html) |
| Slides | [Slides, one being moved, desktop](console/slides-desktop.html) · [Slides, one being moved, phone](console/slides-phone.html) · [Preview, opened from the button, phone](console/slides-phone-preview.html) · [While Debrief is on, desktop](console/slides-desktop-on.html) · [No slide chosen, phone](console/slides-phone-none.html) |
| Activities | [3 chosen, desktop](console/activities-desktop.html) · [3 chosen, phone](console/activities-phone.html) · [None, phone](console/activities-phone-none.html) · [10: no more can be added, desktop](console/activities-desktop-ten.html) · [Very long names, desktop](console/activities-desktop-long.html) |
| Activities: search | [300 activities, 3 already added, desktop](console/activities-desktop-search.html) · [300 activities, phone](console/activities-phone-search.html) · [One result, phone](console/activities-phone-one.html) · [Nothing found, phone](console/activities-phone-nothing.html) · [Same name, phone](console/activities-phone-same.html) · [Very long names, phone](console/activities-phone-long.html) |
| Activities: without the list, or locked | [No airline data, desktop](console/activities-desktop-no-data.html) · [No airline data, phone](console/activities-phone-no-data.html) · [ID not in the airline data, desktop](console/activities-desktop-unknown.html) · [ID missing, phone](console/activities-phone-error.html) · [While Debrief is on, desktop](console/activities-desktop-on.html) · [While Debrief is on, phone](console/activities-phone-on.html) |
| Pilot titles and smoothest landing | [Titles and landing, desktop](console/titles-desktop.html) · [Titles and landing, phone](console/titles-phone.html) · [Removed rules, and landing with the choice, states](console/landing-states.html) |
| Messages to pilots | [Message and button, desktop](console/messages-desktop.html) · [Without a button, phone](console/messages-phone.html) |
| Texts | [One text open, desktop](console/texts-desktop.html) · [Searching, phone](console/texts-phone.html) · [Nothing found, phone](console/texts-phone-none.html) |
| Language, units and more | [Two fields set in config.php, desktop](console/language-desktop.html) · [Language and units, phone](console/language-phone.html) · [More, desktop](console/more-desktop.html) · [More, phone](console/more-phone.html) |
| Protected settings | [Closed, desktop](console/protected-desktop.html) · [Closed, phone](console/protected-phone.html) · [Entering the code, phone](console/protected-phone-code.html) · [Open for 30 minutes, desktop](console/protected-desktop-open.html) |
| Staff login | [Login, desktop](console/login-desktop.html) · [Login, phone](console/login-phone.html) · [Not on the list, phone](console/login-phone-refused.html) · [Session ended, phone](console/login-phone-ended.html) · [Too many logins, phone](console/login-phone-busy.html) · [Can't log in any more: the code, desktop](console/recover-desktop.html) · [Can't log in any more: only the staff list, phone](console/recover-phone.html) |

### Files: "Version" row

| Part | Files |
|---|---|
| The row, and a withdrawn version | [Every state of the row, states](version/states.html) · [Withdrawn, while Debrief is on, desktop](version/withdrawn-desktop.html) · [Withdrawn, phone](version/withdrawn-phone.html) · [Nothing safe is left, phone](version/withdrawn-phone-none.html) |
| Update dialog | [Short notes, two warnings, desktop](version/install-desktop.html) · [Very long notes scroll inside, phone](version/install-phone.html) · [Debrief is on, phone](version/install-phone-on.html) · [PHP is too old, phone](version/install-phone-php.html) · [Going back, desktop](version/back-desktop.html) · [Going back, phone](version/back-phone.html) |
| Installing | [Installing, desktop](version/installing-desktop.html) · [Installing, phone](version/installing-phone.html) · [Installed, phone](version/done-phone.html) · [20 files left alone, phone](version/files-phone.html) · [By hand, phone](version/how-phone.html) |
| Other results | [Results, states](version/results.html) |

## Other slides

The other slides have no drawing yet and follow the same style. If the approved look changes, update these files and the pictures with it.
