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
| [setup/](setup) | Setup page, every step and state |
| [console/](console) | New settings in the staff console, and the staff login |
| [version/](version) | "Version" row, update and going back |
| [palette.js](palette.js) | Calculates all colours from the VA's two colours |

To try other colours, add them to the address: `flights.html?primary=5b1a6e&secondary=7fe0b0`

**These are references, not app code.** Take over the look, the SVG shapes and the colour calculation, but build the app to the rules in `AGENTS.md`:

- The font is loaded from Google here. The app must host it itself.
- Styles are inline here. The app's Content-Security-Policy needs them in CSS files.
- Phone screens have a fixed size of 390 × 844 here. The app must fit every screen.
- Some pictures of states ("states" below) show one element several times, with a small label above each. The labels aren't part of the app.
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
