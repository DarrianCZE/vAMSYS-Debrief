# Privacy policy guide for virtual airlines

For owners of any virtual airline (VA) that hosts Debrief. It leads you to a finished text for your own public privacy policy, and says what else the policy needs. Checked against the app on 2 January 2027.

> This is a practical guide, not legal advice. Your VA is responsible for the personal data it receives, so have the final text checked by someone qualified. The guide and the texts follow the EU's General Data Protection Regulation (GDPR), and were compared with its Articles 7, 12, 13, 14 and 21 on 2 January 2027. Other countries can have additional rules.

**In short:**

1. [Choose the finished text](privacy-policy/README.md) for the slides you use, and copy it into your policy.
2. Fill in the square brackets: the name of your VA, your hosting provider and its country, and how long it keeps access logs.
3. Publish it **before** the VA Owner activates the Pilot API client, also if you only want to test.
4. Enter the same address in vAMSYS and in Debrief.
5. Come back [when you change something](#4-when-you-have-to-change-it).

The consent screen in Debrief doesn't replace the policy. It is short, and links to it.

## 1. What depends on your slides

There is a [finished text for every combination](privacy-policy/README.md) of these slides, so you never have to change single lines. The consent screen changes by itself, but your policy doesn't.

| You use | Debrief also loads |
|---|---|
| The other slides | Nothing more |
| **Activities,** with at least one activity chosen | The pilot's progress in these activities |
| **Passengers** or **Cargo** | Completed bookings |
| **Badges** | Badges. vAMSYS asks for permission to read the pilot profile |
| **All activities** | Registrations, personal rosters, and progress in some activities |
| **You and the airline** | Nothing more about the pilot, but it compares them with the totals of the airline |
| A slide of your own in `custom/slides/` | Whatever it asks for. No finished text covers it: describe that data yourself, and have the slide checked first |

Every text also names the source of the data, the lawful bases, and the right to object. For the other rights, your contact and the complaint to an authority, it points to the rest of your policy, so nothing is said twice. It covers the staff login and the check under "Debug tools". The airport names, aircraft types, registrations, activities and airline-wide totals that staff download aren't about single people, so the policy doesn't need to mention them.

**Notes of older versions** tell you to add a single line, such as "All activities" or "Comparison". Take the finished text with that slide instead.

## 2. What the rest of your policy must contain

vAMSYS shows your policy to pilots when they log in, so its address must work without a login. According to the vAMSYS [Terms of Service](https://vamsys.co.uk/legal/terms-of-service), section 11.6, and GDPR, Article 13, it needs at least the points below. Most of them are probably there already.

- [ ] Who is responsible, and how to contact them. This must be a real person or organisation, not only the name of the VA
- [ ] The contact of your data protection officer, if you have one
- [ ] What data you receive, including through the vAMSYS Pilot API
- [ ] Why you use it, and the lawful basis of each purpose
- [ ] Who receives it. At least your hosting provider
- [ ] How long you keep it
- [ ] Whether data leaves the European Economic Area, and how it is protected there
- [ ] Pilots' rights: access, correction, deletion, restriction, objection, portability, and withdrawing consent
- [ ] The right to object to everything that is based on a legitimate interest, clearly and apart from other information (Article 21(4)). The finished text has it for Debrief
- [ ] How to complain to a data protection authority, with the name of yours
- [ ] The date of the last change

## 3. Check your own situation

These things depend on you, and Debrief can't know them:

- **Hosting provider:** have a data processing agreement with them. Find out where the server is and how long access logs are kept, and use the real number.
- **Services in front of your server,** such as Cloudflare: they can see the data on its way, so name them as recipients. If they are outside the European Economic Area, explain the transfer. Switch off anything that adds scripts to the page or counts visitors.
- **Backups:** your host's backups may contain the pilot IDs of staff for a while after you remove them.
- **Shared Debriefs:** if you collect them, for example on Discord or for an advertisement, that is a new purpose. Ask the author first, and describe it in your policy.
- **A cookie policy,** if you have one: list the staff cookie `debrief_staff`, which is necessary and lasts up to 30 minutes. The person who sets Debrief up gets a similar one, `debrief_setup` or `debrief_recover`. Pilots get no cookie. Their browser keeps the queue ticket and the login check in its session storage until the login is finished. Both are necessary for a service they asked for.

## 4. When you have to change it

Change the policy **first**, then Debrief.

| You want to | In the policy |
|---|---|
| Switch on Activities, Passengers, Cargo, Badges, All activities or You and the airline | Replace the text about Debrief with the [one for your new combination](privacy-policy/README.md) |
| Switch such a slide off for good | The same, afterwards |
| Move to another host, or put a service in front | Change the recipients, the country and how long logs are kept |
| Install an update | Read its warnings first. An update that changes what is loaded says so before the installation |
| Use pilots' data for anything else | Debrief doesn't do that. It needs its own purpose, lawful basis and text |

Update the date of the last change each time. The address of the policy is part of what pilots agree to, so you can change it in Debrief only while it is switched off, and with a setup code.

## More

- [GDPR.md](GDPR.md): how Debrief handles personal data, and the full checklist for each VA
- [VAMSYS-SETUP.md](VAMSYS-SETUP.md): creating the vAMSYS clients, step by step
