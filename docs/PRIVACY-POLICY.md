# Privacy policy guide for virtual airlines

For owners of any virtual airline (VA) that hosts Debrief. It tells you what to add to your own public privacy policy, with text you can copy. Checked against the app on 2 January 2027.

> This is a practical guide, not legal advice. Your VA is responsible for the personal data it receives, so have the final text checked by someone qualified. The guide follows the EU's General Data Protection Regulation (GDPR). Other countries can have additional rules.

**In short:**

1. Copy the [text for your policy](#1-the-text-for-your-policy) and fill in the square brackets.
2. Add the [lines for the slides you use](#2-lines-for-the-slides-you-use).
3. Publish it **before** the VA Owner activates the Pilot API client, also if you only want to test.
4. Enter the same address in vAMSYS and in Debrief.
5. Come back to this guide [when you change something](#5-when-you-have-to-change-it).

The consent screen in Debrief doesn't replace the policy. It is short, and links to it.

## 1. The text for your policy

Add this as a section of your existing policy. It fits the slides that are on by default. Delete the line about activities if you don't list any activities in the staff console.

> ### Year in review (Debrief)
>
> Debrief shows you a personal summary of your flying year at [VA name]. Using it is voluntary.
>
> - **What we receive:** When you log in with vAMSYS, we receive your first name, surname and email address, and your flights (PIREPs) at our airline, for example times, airports, aircraft, distance and landing rate. Your browser also tells us its time zone.
> - **Activities:** We also receive your progress in selected activities.
> - **What we use it for:** Only to create your personal presentation. We don't need your surname and email address, and discard them immediately.
> - **Lawful basis:** Your consent (Art. 6(1)(a) GDPR), which you give on a separate screen before anything is loaded. If you don't agree, there is no disadvantage for you.
> - **How long we keep it:** We don't store this data. Our server discards it when your presentation is ready, and your browser discards it when you close the page. If you save or share your Debrief, that copy is yours and stays wherever you put it.
> - **Waiting queue:** At busy times, your browser gets a random ticket number that keeps your place. It isn't linked to you or your pilot account, and it is deleted when your presentation is ready or when it expires within minutes.
> - **Who receives it:** Only our web hosting provider, [name, country], which processes it for us while your presentation is being created. Debrief uses no advertising, analytics or tracking, and no cookies for pilots.
> - **Server logs:** Our web server keeps normal access logs, including IP addresses, for [number] days, to keep the service secure. The lawful basis is our legitimate interest (Art. 6(1)(f) GDPR).
> - **Withdrawing your consent:** Close the page at any time, or remove Debrief's access in your vAMSYS account. This doesn't affect what was done before.
> - **Staff access:** Staff who manage Debrief also log in with vAMSYS. We receive their pilot profile and use only the pilot ID, to check that they are allowed in. Everything else is discarded immediately. The pilot IDs of authorised staff are stored for as long as they have this role, and one necessary cookie keeps them signed in for up to 30 minutes. The lawful basis is our legitimate interest in protecting the administration area (Art. 6(1)(f) GDPR).

## 2. Lines for the slides you use

What Debrief loads depends on the slides that are on. The consent screen changes by itself, but your policy doesn't.

| You use | Debrief also loads | Add to the policy |
|---|---|---|
| The default slides, without activities | Nothing more | Delete the line "Activities" |
| **Activities** | Progress in the activities you listed | Keep the line "Activities" |
| **Passengers** or **Cargo** | Completed bookings | "**Bookings:** We also receive your completed bookings, to show how many passengers or how much cargo you carried." |
| **Badges** | Badges. vAMSYS asks for permission to read the pilot profile | "**Badges:** We also ask vAMSYS for access to your pilot profile, and use it only to load the badges you have earned." |
| **All activities** | Registrations, personal rosters, and progress in some activities | "**All activities:** We also receive your registrations for activities, your personal rosters and your progress in some activities, to show how many you took part in." |
| **You and the airline** | Nothing more about the pilot | "**Comparison:** We compare your number of flights, flight time, distance and average landing rate with the totals of our whole airline. We don't use or show the data of any other single pilot." With **Passengers** or **Cargo**, add "passengers" or "cargo" to this list |
| **Online networks** | Nothing more: the network is part of each flight | Optional: add "online network" to the examples of flight data |
| A slide of your own in `custom/slides/` | Whatever it asks for | Describe that data, and have the slide checked first |
| **Debug tools,** if your staff check their own data there | Nothing from pilots. From that staff member, for a few seconds: name, email address, profile, flights, bookings, badges, registrations, personal rosters and activity progress | Optional, at the end of "Staff access": "Staff can also agree to a check of the connection to vAMSYS. It loads their own data for a few seconds, looks only at its form, and stores none of it." |

The airport names, aircraft types, registrations, activities and airline-wide totals that staff download aren't about single people, so the policy doesn't need to mention them.

## 3. What the rest of your policy must contain

vAMSYS shows your policy to pilots when they log in, so its address must work without a login. According to the vAMSYS [Terms of Service](https://vamsys.co.uk/legal/terms-of-service), section 11.6, and GDPR, Article 13, it needs at least the points below. Most of them are probably there already.

- [ ] Who is responsible, and how to contact them. This must be a real person or organisation, not only the name of the VA
- [ ] The contact of your data protection officer, if you have one
- [ ] What data you receive, including through the vAMSYS Pilot API
- [ ] Why you use it, and the lawful basis of each purpose
- [ ] Who receives it. At least your hosting provider
- [ ] How long you keep it
- [ ] Whether data leaves the European Economic Area, and how it is protected there
- [ ] Pilots' rights: access, correction, deletion, restriction, objection, portability, and withdrawing consent
- [ ] How to complain to a data protection authority, with the name of yours
- [ ] The date of the last change

## 4. Check your own situation

These things depend on you, and Debrief can't know them:

- **Hosting provider:** have a data processing agreement with them. Find out where the server is and how long access logs are kept, and use the real number.
- **Services in front of your server,** such as Cloudflare: they can see the data on its way, so name them as recipients. If they are outside the European Economic Area, explain the transfer. Switch off anything that adds scripts to the page or counts visitors.
- **Backups:** your host's backups may contain the pilot IDs of staff for a while after you remove them.
- **Shared Debriefs:** if you collect them, for example on Discord or for an advertisement, that is a new purpose. Ask the author first, and describe it in your policy.
- **A cookie policy,** if you have one: list the staff cookie `debrief_staff`, which is necessary and lasts up to 30 minutes. The person who sets Debrief up gets a similar one, `debrief_setup` or `debrief_recover`. Pilots get no cookie. Their browser keeps the queue ticket and the login check in its session storage until the login is finished. Both are necessary for a service they asked for.

## 5. When you have to change it

Change the policy **first**, then Debrief.

| You want to | In the policy |
|---|---|
| Switch on Passengers, Cargo, Badges, All activities or You and the airline, or add activities | Add the line from section 2 |
| Switch such a slide off for good | Remove its line |
| Move to another host, or put a service in front | Change the recipients, the country and how long logs are kept |
| Install an update | Read its warnings first. An update that changes what is loaded says so before the installation |
| Use pilots' data for anything else | Debrief doesn't do that. It needs its own purpose, lawful basis and text |

Update the date of the last change each time. The address of the policy is part of what pilots agree to, so you can change it in Debrief only while it is switched off, and with a setup code.

## More

- [GDPR.md](GDPR.md): how Debrief handles personal data, and the full checklist for each VA
- [VAMSYS-SETUP.md](VAMSYS-SETUP.md): creating the vAMSYS clients, step by step
