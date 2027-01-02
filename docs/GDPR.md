# GDPR

How Debrief handles personal data, and what each VA must do itself. Written for the EU's General Data Protection Regulation (GDPR), checked on 1 January 2027.

> This is a practical guide, not legal advice. The software can support compliance, but can't guarantee it. Each VA is responsible for its own installation and should have this checked by someone qualified.

## What Debrief does

| Principle | How |
|---|---|
| Nothing before consent | No data is requested from vAMSYS until the pilot agrees |
| One purpose | Data is used only to create that pilot's own presentation |
| As little data as possible | Only the calls the chosen slides need. Surname and email arrive with the login, can't be avoided, and are dropped at once |
| No storage | Flights and tokens exist only while one request runs. Results exist only in the open browser page, unless the pilot saves a copy on their own device |
| Anonymous queue | The queue holds only random ticket numbers, times and status, for minutes. No names, pilot IDs or IP addresses |
| No tracking | No analytics, no third-party requests, no cookies for pilots. The browser's time zone is used for the calculation and not stored |
| Open only when needed | Off by default, and open for a limited time each year |

## Data flow

1. The pilot agrees on the Debrief consent screen.
2. If Debrief is busy, the pilot waits in a queue with a random ticket.
3. The pilot logs in at vAMSYS and approves the listed permissions.
4. The VA's server receives the data, calculates the results and discards the data when the request ends.
5. The browser shows the results until the page is closed.
6. If the pilot saves pictures, they are created in the browser and belong to the pilot. The server never sees them. The pilot can leave out their name.

Handling data for a few seconds still counts as processing, so GDPR applies even though nothing is stored.

## Why flights aren't stored without names

Removing names doesn't make flights anonymous. To show a pilot their own year, the data must lead back to that pilot, and then it is still personal data ([GDPR, Article 4](https://eur-lex.europa.eu/eli/reg/2016/679/oj), points 1 and 5). Without any code, the combination of aircraft, route and time can still point to one flight, which the VA can look up in vAMSYS. See also the EU Court of Justice's judgment in case C-413/23 P and the European Data Protection Board's [draft Guidelines 02/2026 on anonymisation](https://www.edpb.europa.eu/system/files/2026-09/edpb_guidelines_202602_anonymisation_v1_en_0.pdf).

**Downloading all PIREPs in advance and matching them by their IDs** would be the same problem, also without the pilot's name or ID. vAMSYS and the VA can look up each PIREP ID, and the whole point would be to find the pilot's flights with it. It would also hold the flights of every pilot who never agreed or never opens Debrief. So Debrief doesn't do it, although it would save requests.

The names file holds only airports with their positions, aircraft types and registrations. It is downloaded as a whole, so it doesn't show what any pilot looked up.

## Airline data

Staff can download airports, fleets, aircraft, the airline's activities and a few totals of the airline. These aren't about single people. Two kinds of "flights" are deliberately left out:

- **Routes and timetable:** not personal data, but no slide needs them.
- **Flown flights (PIREPs):** personal data, because each one belongs to a pilot. Downloading them for the whole airline would also include pilots who never agreed.

**The activities** are events, tours and the like, with their dates and conditions, not who took part. Pilots can also make personal rosters. vAMSYS mixes them into its general list of activities, so Debrief never downloads that list, only the separate ones without them. Whether a pilot took part is worked out during their own visit, from flights they have agreed to, and isn't saved. In the console, staff choose the featured activities from a list with their kinds, names and dates. It contains nothing about pilots.

**The banners** of the activities are downloaded by our server, together with the lists. The pilot's browser never contacts the picture server, so nobody else learns who opens Debrief. A pilot gets the one banner of their slide inside the slide's data. It has no address of its own, because the log of the web server would then show who took part in what.

**The totals** are the number of accepted PIREPs in the year, the average landing rate, the flight time, the distance, the passengers and the cargo, for the comparisons with the airline. vAMSYS calculates them; Debrief never receives the flights or pilots behind them. Nothing else of the answers is kept, and of the number of pilots only whether it is large enough.

**An average of few people can reveal one of them.** In an airline with two pilots, each could work out the other's figures. So nothing is compared with fewer than 20 current pilots, with fewer than 500 accepted PIREPs in the year, or if the pilot flew more than 20% of them. VAs can't change these limits. Rankings, percentiles and positions stay out: they would need the data of pilots who never agreed.

The comparisons load no new data about the pilot, but they are a new use of their flights, flight time, distance and landing rates, and with their slides also of passengers and cargo. So the consent text names exactly what is compared, and the VA's privacy policy must, too. They are off until the VA switches on the slide "You and the airline".

The map of the year needs nothing more. It is drawn from the flights the pilot has agreed to, already loaded for the other slides, and the airports' positions. The browser gets each route only once, with its number of flights and without dates. The recorded path of a flight is never requested, and turning the globe sends nothing.

## Check of the vAMSYS API

The check notices when vAMSYS changes its API. One part uses the airline's client and sees nothing about pilots. Like the download, it never asks for the general list of activities. The other part uses the login of the staff member who starts it, and loads only their own data: profile, flights, bookings, badges, registrations, rosters and activity progress. That data is in memory for a few seconds, only to look at its form. The report and the file for the next check have names and types of fields, but no value, name or ID of a person. If vAMSYS ever used a name or an ID as the name of a field, it would only be counted, because only names of fields that we know are written down. Until version 0.13.1, the first part also loaded the general list of activities with the personal rosters of pilots. Nothing of it was saved or shown except how many there were.

The staff member must be told what is loaded and agree before the second part starts. It must never be started with a pilot's login, so the pilot ID is compared with the staff list before anything but the profile is loaded. On the way to the login and back, the staff member's browser keeps what was found out about the airline's data, and nothing about the person.

## Saved and shared Debriefs

What a pilot saves is their own copy, and sharing it is their decision. But when a pilot posts it on the VA's Discord or website, or sends it to the VA, the VA handles personal data again, even without a name: others often know whose Debrief it is.

- Delete a shared Debrief when its author asks.
- Ask the author before using it anywhere else, for example in an advertisement or on social media.

## Updates

The server asks GitHub for the list of releases when staff open the console. GitHub sees the server's address and the time, but nothing about pilots or staff. A pilot's visit never causes such a request.

## Staff

- The settings contain the pilot IDs of staff, in `var/settings.php` or, if the VA uses it, in `custom/config.php`. That is personal data: tell staff about it, and remove people who leave. An update keeps a copy of the settings, without the secret, until the next one.
- During the setup, the owner's own pilot ID is read through the staff login and saved only when they add themselves.
- A staff login loads the person's pilot profile from vAMSYS, such as pilot ID, rank and hub, but no name or email address. Only the pilot ID is compared; everything is then dropped.
- One cookie keeps staff signed in for up to 30 minutes. It is needed for the console and used for nothing else.
- The legal basis is usually the VA's legitimate interest in protecting the console. The VA should confirm this.
- The console doesn't record who turned Debrief on or off.
- Staff who test Debrief see only their own flights, and agree on the consent screen like any pilot. Their consent text also mentions the pilot profile: for this check, the login asks for it, and vAMSYS then sends a part of it together with the name, such as pilot ID, username and rank. Only the pilot ID is compared; the rest is dropped at once.

## The queue

A ticket is a random number that exists only to keep a place in line. It is never connected to a pilot, not even while their visit is loading, and it is deleted when the visit ends or the ticket expires. Until then, the pilot's browser also keeps it in `sessionStorage`. That is needed for a service the pilot asked for, and it is used for nothing else.

The web server's own access log still records IP addresses and times of the checks, like for any page. Tickets are sent in the request body, so they don't appear there.

**Rule for contributors:** any new stored data, statistic across pilots, cache or log needs a new look at this document first.

## Consent

Consent is the legal basis (GDPR, Article 6(1)(a)). The consent screen must:

- say who is responsible, what is loaded, why, and that it isn't stored
- link to the VA's privacy policy
- explain how to withdraw
- need a clear action: a button, nothing ticked in advance
- offer "No thanks" just as clearly, with no disadvantage. Both answers are always on the screen, also with a long text on a small phone
- contain nothing unrelated, such as newsletters

Default text, for a visit with the slide "Activities" and no others that need more:

> **Your {year} Debrief**
> To create it, {va_name} will load your first name, flights and activity progress from vAMSYS, and use your browser's time zone. vAMSYS also sends your surname and email address with the login; we discard them immediately. We use the data only for this presentation and don't store it. Closing the page ends our use of it. If you save or share your Debrief, that copy is yours and stays wherever you put it. You can also withdraw access in vAMSYS at any time.

With a comparison, one more sentence names what of the pilot is compared with the airline's totals.

List only the data the chosen slides really use. The text is put together from the active slides: bookings appear only with the passenger or cargo slide, registrations and personal rosters only with the slide for all activities, and the pilot profile and badges only with the badge slide.

**Proof of consent.** The VA must be able to show that consent was given (Article 7(1)). Debrief keeps no list of who agreed, because that list would itself be personal data. Instead, it is built so that nothing can load without consent:

- the login can't start before the pilot agrees
- the server refuses requests without the current version of the consent text
- automated tests check both
- old versions of the text are kept in `var/` with the day they were first shown; the version is a fingerprint (hash) of the full text shown, so any change creates a new one. This archive holds no pilot data and no count of visits

The owner chose this approach knowing that a regulator might ask for more. VAs should have it checked.

**Withdrawing.** Closing the page is enough, because nothing remains with the VA. If a visit is still loading, the server notices it before the next vAMSYS call and stops. Copies that the pilot saved or shared stay where they are; the consent text says so. The next visit asks again.

**Age.** vAMSYS requires users to be at least 18 (Terms of Service, section 2) but doesn't check. Debrief therefore has no age check or parental consent.

## Checklist for each VA

- [ ] Update the VA's public privacy policy with a section about Debrief, **before** the VA Owner activates the Pilot API client, also for a test. Text to copy is in [PRIVACY-POLICY.md](PRIVACY-POLICY.md). The consent screen doesn't replace it
- [ ] Before opening Debrief, check that the policy still matches the slides in use ([the lines for each slide](PRIVACY-POLICY.md#2-lines-for-the-slides-you-use)), and that vAMSYS and `privacy_url` in the settings point to the same page
- [ ] Check that the consent text matches the slides in use, and keep old versions
- [ ] Have a data processing agreement with the hosting provider
- [ ] Choose hosting in the EU or EEA, or check the rules for transfers
- [ ] If a service such as Cloudflare is in front of your server, treat it as a data processor too: it can see the data in transit. Switch off anything that adds scripts to the page
- [ ] Set how long web server logs are kept; they contain IP addresses
- [ ] Switch off server features that record request contents or error details
- [ ] Add Debrief to the records of processing activities, where required
- [ ] Use a separate, read-only Operations API client, and protect its secret
- [ ] Tell staff that their pilot IDs are in the settings, and keep the list up to date
- [ ] Know who answers pilots' requests and what to do after a data breach
- [ ] Delete shared Debriefs when their author asks, and ask before reusing one
- [ ] Have someone qualified check the setup before launch
