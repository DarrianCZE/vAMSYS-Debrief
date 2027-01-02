# Changes

What changed in each version, in plain language for the staff of virtual airlines. Every version has the three lines at the end, even if the answer is "None."

## 1.0.1

- Pilots with very few flights no longer read that an aircraft "was their office" after one single flight on it, or that a month with one flight was their busiest. "Aircraft" and "Busiest month" now appear only if one type or one month has at least 2 flights.
- **Security fixes:** None.
- **Privacy changes:** None.
- **Manual steps:** None.

## 1.0.0

The first version for the pilots of all airlines. It does the same as 0.13.3.

- Debrief has been tested with real flights and on real phones, and a separate security review is done.
- There are finished texts for your privacy policy on GitHub, one for every combination of slides. You copy the whole text and no longer add single lines. They also say where the data comes from, and point out the right to object. Debrief itself loads and stores the same as before, but if your policy has the earlier text, replace it when you have a moment.
- **Security fixes:** None.
- **Privacy changes:** None.
- **Manual steps:** None.

## 0.13.3

- On iPhones, the bar with the time and battery sometimes stayed white while the flights were loading. It should now have your colour there, too.
- **Security fixes:** None.
- **Privacy changes:** None.
- **Manual steps:** None.

## 0.13.2

- The picture that Discord and other apps show for a link is sharper now, above all your logo. The console makes the new one by itself. Apps can keep showing the old one for a while.
- Logos in saved pictures are smoother, too.
- If you opened the console without the slash at the end of its address, some web servers led you to an address with "public" in it. There, the security check warned by mistake that Debrief is in a folder of another website. Debrief now leads you to the right address.
- The symbol of a warning in the security check stands beside its text again.
- An expired setup code is replaced only after another check of your private files.
- "Debug tools" counts fields that Debrief doesn't know as "(unknown name)" and no longer shows their names. It also no longer names a server of your own that has pictures of activities.
- When many people open Debrief at once, it no longer says by mistake that it can't save files.
- **Security fixes:** A separate security review found these problems, and all of them are fixed. Somebody without a login could make an update fail, keep you from turning Debrief on, or make the check of your private files look fine. They could also make your server connect to other addresses. Pilot data, logins and secrets weren't reachable this way. On shared servers, new files are now private from the first moment. Please update soon. Afterwards, Debrief can't go back to an earlier version, because those have these problems.
- **Privacy changes:** The check of the airline data under "Debug tools" no longer loads the general list of activities, because it also has the personal rosters that pilots make for themselves. Nothing of them was ever saved or shown, except how many there were. You don't have to change your privacy policy.
- **Manual steps:** None.

## 0.13.1

- vAMSYS marks a finished activity as "Complete" with a capital letter, and Debrief only knew small letters. So some completed activities still said "Taken part" where Debrief has to ask vAMSYS, for example if an activity needs a certain rank. Now they say "Completed".
- "Debug tools" no longer reports this spelling as something new.
- A pilot who closes the page in the queue gives up their place within seconds. Before, the turn could go to a closed page, and the next pilot had to wait for 3 more minutes. Reloading the page still keeps the place.
- If you turn Debrief off while a pilot is logging in, they now read that Debrief has just closed. Before, it said that their slot had passed and that they could join the queue again.
- **Security fixes:** None.
- **Privacy changes:** None.
- **Manual steps:** None.

## 0.13.0

- New section "Debug tools" in the console. It checks whether vAMSYS still sends everything that Debrief needs, and ends with one clear answer. If something is missing, copy the report and open an issue on GitHub. The report has no names, IDs, flights or secrets.
- The check works only while Debrief is off, because your pilots need the requests to vAMSYS while it is on.
- A link to Debrief in Discord and other apps now shows a title, a text and a picture with your airline's name or logo, your colours and the year. Nothing about pilots is in it. The console makes the picture by itself as soon as somebody from your staff opens it. It needs PHP's gd extension, like an uploaded logo; without it, there is only the text.
- You can change these texts under "Texts": search for "link."
- **Security fixes:** None.
- **Privacy changes:** None for pilots. The second part of the check loads the data of the staff member who starts it, for a few seconds, and only after they agreed. PRIVACY-POLICY.md has an optional sentence for it.
- **Manual steps:** None.

## 0.12.2

- The slide "Activities" said "Taken part" for some tours and rosters that the pilot had completed, while "All activities" showed the tick. This could happen where pilots have to register. Now it also says "Completed" when the pilot's flights cover every leg.
- Bars on white slides now have your airline's other colour instead of a pale mix, for example on "Airports", "Aircraft" and "Online networks". The same goes for the lines that compare a pilot with the airline.
- "Busiest month" has bars in your airline's other colour, and the best month is white. Where that would be hard to see with your colours, it looks as before.
- **Security fixes:** None.
- **Privacy changes:** None.
- **Manual steps:** None.

## 0.12.1

- The buttons "Agree and continue" and "No thanks" are always on the screen now. With a long text or on a small phone, pilots had to scroll to find them, and nothing showed that they could.
- The picture of all slides is saved as "Example Virtual Debrief 2026 - All Slides". If you have your own version of this name, it stays as it is.
- There is an installation guide for airlines in the README on GitHub.
- **Security fixes:** None.
- **Privacy changes:** None.
- **Manual steps:** None.

## 0.12.0

- The slides "Welcome", "Aircraft" and "Pilot title" have new drawings: a runway, parked aircraft and a rosette. Debrief shows no tail fins any more.
- The slide "Aircraft" shows the type of each of the pilot's favourite aircraft, such as A20N, below its registration.
- The heading "Your favourite tails" is now "Your favourite aircraft". If you have your own version of this text, it stays as it is.
- On a white background, all cabin windows of "Passengers" can be seen now, and on a dark primary colour the aircraft of "Longest flight".
- The hours on "Flights and hours" and "Summary" are now the ones vAMSYS credits. Before, they were only the time from takeoff to landing, so they were lower than in vAMSYS in airlines that also credit taxiing.
- So the slide "Flights and hours" now says "flight hours" and "That is 13 full days in the cockpit." instead of "hours in the air" and "without touching the ground". If you have your own version of these texts, it stays as it is.
- New slide "You and the airline": it tells pilots how much softer their landings were than the airline's average, and how many of the airline's flights were theirs. It is off until you switch it on under "Slides".
- While "You and the airline" is on, five other slides can get one more line: "Flights and hours", "Distance", "Passengers", "Cargo" and "Longest flight". For example, "Your flights were 20% longer than the average at Example Virtual."
- Only good news is shown. Nothing is compared in airlines with fewer than 20 pilots or 500 accepted PIREPs in the year, or for a pilot who flew more than 20% of them.
- New slide "All activities": how many events, tours, focus airports, rosters, goals and challenges a pilot took part in, with the banner of their top activity. It is off until you switch it on under "Slides". The banners need PHP's gd extension, like an uploaded logo.
- A wrong answer on "Which aircraft did you fly most?" turns red. If one of your airline's colours is similar to this red, it only gets a border, as before.
- Pilots can share all their slides in one picture, with the summary in large. It is made for chats and social networks. "Share the summary" gives the picture of the last slide, as before. The ZIP file with single pictures and the PDF are gone.
- If you have your own version of a text for the ZIP file, the PDF or the names of the slides in the ZIP file, it isn't used any more. Search for "keep." and "poster." under "Texts" to change the new ones.
- The top of the console says "Example Virtual Staff Section" now, instead of "Example Virtual staff".
- When you turn Debrief on or off, the console shows at once that it is working. The security check can take a few seconds.
- If you skip versions, the console shows what changed in each of them before you install, with everything you have to do. This works for updates from version 0.12.0 on.
- **Security fixes:** None.
- **Privacy changes:** This matters only if you switch on one of the two new slides, which are off after the update. The consent text then says so by itself, and pilots agree to the new text. "All activities" also loads the pilot's registrations for activities, their personal rosters and their progress in some activities. The airline data download also loads the banners of your activities from vAMSYS and keeps small copies on your server. With "You and the airline", Debrief compares the pilot's flights, flight time, distance and average landing rate with the totals of your airline, and with their slides also passengers and cargo. It loads nothing more about the pilot. The airline data download also keeps your airline's flight time, distance, passengers and cargo of the year.
- **Manual steps:** Only if you want to use one of the two new slides: first add its line from the privacy policy guide to your privacy policy, "All activities" or "Comparison". Then switch the slide on, and select "Download now" in the row "Airline data".

## 0.11.0

- Choose your featured activities from a list. Under "Activities", "Add an activity" now searches all activities of the year by name and shows their kind and dates. You only need an ID for an activity that isn't in the airline data.
- The list needs the airline data, downloaded with version 0.10.0 or later. If you don't see it, select "Download now" in the row "Airline data".
- The activities you chose before stay as they are.
- Pilots can zoom into the map of the year: with two fingers, the mouse wheel, two new buttons, or the keys + and -. A small moving hand shows that the globe can be turned.
- If you have your own version of the text "Drag to look around", it isn't used any more. Search for "map." under "Texts" to change the new ones.
- **Security fixes:** None.
- **Privacy changes:** None.
- **Manual steps:** None.

## 0.10.1

- The aircraft fly exactly along their lines now, on every phone and in saved pictures.
- The first heading no longer has a white frame when the page opens.
- The name of your airline is in the title of the browser tab. To choose its place, use {va_name} in "Page title", under "Language and units".
- **Security fixes:** None.
- **Privacy changes:** None.
- **Manual steps:** None.

## 0.10.0

- There are 13 new pilot titles, such as Early Bird, Shuttle Star and Globetrotter, so there are 20 now. If you have never changed the titles, you get the new list at once. If you have a list of your own, it stays as it is, and the new ones are under "Add a rule" in "Titles and landing".
- On phones, the bar with the time and battery has the colour of the slide. Before, it stayed white in many browsers.
- The airline data download also gets two totals of your airline (accepted PIREPs and average landing rate) and your activities of the year. They are for two slides that aren't there yet.
- The slide with your featured activities now finds most of them from the pilot's flights, so more pilots can get in at the same time. Download the airline data once to use it.
- A landing limit that was written without a minus in config.php no longer stops the console from saving titles.
- **Security fixes:** None.
- **Privacy changes:** None.
- **Manual steps:** None.

## 0.9.1

A small version to try the first real update. Nothing else changes.

- The version number is new, and that is all.
- **Security fixes:** None.
- **Privacy changes:** None.
- **Manual steps:** None.

## 0.9.0

The first version that can update itself. It is for testing, not yet for all your pilots.

- Pilots see their year as 15 slides, with a map of all their routes, and can save them as pictures or a PDF.
- Everything is set up in the browser: logins, staff, slides, texts, colours and logos.
- The new row "Version" in the staff console shows new versions and installs them.
- Settings stay as they are after every update, and also after going back.
- **Security fixes:** None.
- **Privacy changes:** None.
- **Manual steps:** None.
