# Debrief

A personal year in review for pilots of any [vAMSYS](https://vamsys.io) virtual airline (VA), shown as full-screen, tap-through story slides.

![All slides of a made-up pilot in one picture, in the green and yellow of a made-up airline](docs/design/readme.png)

- **Made for your VA:** your own logo, colours, texts, languages and choice of slides
- **Privacy by design:** nothing is loaded before the pilot agrees, and neither flights nor anything else about a pilot's year is stored. The server keeps only your settings with the pilot IDs of your staff, and data of the airline itself, such as airports, aircraft, and activities with their banners
- **Once a year:** staff open it for a few weeks, and it always shows the last full year
- **Easy to host:** one folder of plain PHP 8.3+, set up in the browser, with no database, framework or build step
- **Easy to keep safe:** staff install signed updates in the console, and nothing installs itself
- **Extendable:** each slide is a self-contained module

Each virtual airline hosts its own copy and registers its own vAMSYS API client.

**On this page:** [What you need](#what-you-need) · [Installation](#installation) · [Opening it to your pilots](#opening-it-to-your-pilots) · [Every year](#every-year) · [Updates](#updates) · [If something doesn't work](#if-something-doesnt-work) · [All documents](#all-documents)

## What you need

- **Web hosting with PHP 8.3 or newer and HTTPS.** Ordinary shared hosting is enough.
  - PHP needs the extensions curl, json, hash, ctype and filter. Nearly every host has them.
  - gd is needed for uploading logos and for the banners of activities. sodium and zip are needed for updates in the console. Debrief works without these three, and the setup tells you if one is missing.
- **A subdomain only for Debrief,** such as `debrief.example.com`. In a folder of your website, a security hole in the website could also affect Debrief.
- **Access to the files on your server,** through FTP or your host's file manager.
- **The VA Owner of your airline in vAMSYS.** Nobody else can activate the API client.
- **A public privacy policy** of your airline that you can change. Debrief gets one section in it, and the text for that is ready to copy.

## Installation

Do the steps in this order: vAMSYS asks for the address of your privacy policy before it gives you a client.

### 1. Update your privacy policy

Your privacy policy needs one more section, about Debrief:

1. [Choose the finished text](docs/privacy-policy/README.md) for the slides you want to use. If you don't know yet, take the first one, "None of them". You can replace it later.
2. Copy the whole text into your policy, and fill in the square brackets.
3. Check that the rest of your policy has everything it needs, with the list in the [privacy policy guide](docs/PRIVACY-POLICY.md#2-what-the-rest-of-your-policy-must-contain).

The new section must be online before the VA Owner activates the client, also if you only want to test.

### 2. Upload the files

1. Open the [latest release](https://github.com/DarrianCZE/vAMSYS-Debrief/releases/latest) and download `debrief-….zip` under "Assets". Don't use "Source code": it's for developers and can't update itself.
2. Unpack it on your computer.
3. Create a folder `debrief` on your server, and upload everything from the ZIP into it, in binary mode. This includes the files called `.htaccess`. Some FTP programs and computers hide files that begin with a dot.
4. Point your subdomain to the folder `public` inside it. If your host doesn't let you choose that folder, point the subdomain to `debrief` itself. This works on servers with Apache or LiteSpeed.
5. Switch on HTTPS for the subdomain, and the setting that sends visitors from HTTP to HTTPS. Many hosts call it "Force HTTPS".

### 3. Open the address and enter the setup code

Open your subdomain in the browser. Debrief first checks that nobody can open your private files from the web. Then it asks for a setup code, so that no stranger can set up your copy. The page says which file on your server contains the code.

### 4. Follow the seven steps

Your progress is saved. If you come back later, enter the setup code again.

| Step | What you do |
|---|---|
| 1. Server | Debrief checks your server, and says how to fix what is missing |
| 2. Connect | In Orwell, open **Settings → API** and create a **Pilot API** client. Copy the redirect URI from the page, and tick only the four scopes it shows. Enter the address of your privacy policy both there and in Debrief. Then the VA Owner selects **Attest & Activate** |
| 3. Client ID | Copy the client ID from Orwell. This client has no secret |
| 4. Staff | Select "Log in with vAMSYS to add yourself". Add others by their pilot ID |
| 5. Airport and aircraft names (optional) | In Orwell, create an **Operations API** client with **only `ops:read`**, and copy its ID and secret. Without it, several slides are left out, such as the map of the year and the aircraft |
| 6. Look | The name of your VA, two logos and two colours. Debrief calculates all other colours |
| 7. Summary | Check everything and finish. Debrief stays off |

More about the two clients is in the [vAMSYS setup guide](docs/VAMSYS-SETUP.md).

### 5. Download the airline data

Log in to the staff console at `https://debrief.example.com/staff/`, with your own address, and bookmark it. Pilots don't see a link to it.

Select **Download now** in the row "Airline data". It contains airports, aircraft, activities and a few totals of your airline, but nothing about single pilots. If you have many aircraft, it can take a few minutes. Afterwards, let Debrief remove the secret, and **revoke the Operations API client in Orwell**. You don't need it again until next year, unless you want to download the data again.

### 6. Make it yours, and test it

- Choose your slides, activities, pilot titles and messages in the console. If a slide needs another text in your privacy policy, the console says so. [Replace the text](docs/privacy-policy/README.md) first.
- Select **View my Debrief** to see your own year. This works while Debrief is off, and only for staff.

## Opening it to your pilots

1. Go through the [checklist for each VA](docs/GDPR.md#checklist-for-each-va), and check once more that the text in your privacy policy is the one for the slides that are on now.
2. Set the dates, and turn Debrief on. Debrief runs a security check first, and stays off if it finds a serious problem.
3. Give your pilots the link. January and February are the best months, because Debrief then has the fewest flights to load.

**Announce it in groups, if you have many pilots.** All tools of your airline together may ask vAMSYS 100 times a minute, which is enough for about 20 pilots a minute. At busy times, pilots wait in a queue.

**On Discord,** links open in a small browser inside the app. No website can change that. Debrief works there, but saving and sharing pictures can be easier in a normal browser. Pilots can use the menu of that window to open the page in their browser, or change it for all links in Discord's own settings.

**To close it at once,** turn it off in the console. If nobody can get into the console, delete the file `var/status.php` on your server.

## Every year

Debrief always shows the last full calendar year, and closes by itself on the date you set. In the next January:

1. Install the latest version.
2. Create a new Operations API client, enter its secret in the console, and select **Download now**. Then remove the secret and revoke the client again.
3. Choose the activities of the year. If you use the slide "Activities" for the first time, [replace the text](docs/privacy-policy/README.md) in your privacy policy first.
4. Look at your own Debrief, set the dates, and turn it on.

## Updates

The row "Version" in the console shows new versions, with everything that changed and what you have to do. Turn Debrief off, select **See what's new** and then **Install**. Nothing ever installs itself, and your settings stay. Every version is signed, and the console refuses files that aren't genuine. If you install by hand, nothing checks that, so download the ZIP only from this repository.

If your host doesn't let Debrief change its own files, or the console doesn't open after an update, follow [Repairing an update by hand](docs/RELEASING.md#repairing-an-update-by-hand). **Never delete the folders `custom` and `var`:** they contain your settings.

## If something doesn't work

| You see | What helps |
|---|---|
| "Your private files can be opened from the web" | Point the subdomain to the folder `public`. On servers without Apache or LiteSpeed, such as nginx, this is necessary. If it already points to `debrief`, check that the file `.htaccess` was uploaded |
| The same message after an update, and the old version is back | If the security check finds nothing, try the update again. Updates from 0.13.1 and older can stop like this by mistake |
| The file with the setup code isn't there | Keep the page with the code open, and load the list of files again in your FTP program. Many show an old list |
| "Debrief can't save files" | Allow the web server to write to the folder `var` inside `debrief`. If there is none yet, create it. Your host can help you with that |
| "Debrief also opens without HTTPS" | Switch on "Force HTTPS" at your host |
| "PHP shows errors to visitors" | Switch off `display_errors` in your host's PHP settings |
| An error from vAMSYS when you log in | Check in Orwell that the client is active, and that the redirect URI is exactly the address of your Debrief, with `https://` and the `/` at the end |
| "You're not on the staff list" | The page shows your pilot ID. Somebody on the list can add it under "Protected settings" |
| Nobody can log in to the console any more | Select "I can't log in any more" on its login page. With a setup code from your server, you can change the staff list |
| The map or the aircraft are missing | Download the airline data. Pilots with very few flights see fewer slides, and that is intended |
| A pilot sees fewer hours than in vAMSYS | Hours transferred from another airline don't count, because they aren't flights |

**Questions and mistakes:** open an [issue](https://github.com/DarrianCZE/vAMSYS-Debrief/issues). Issues are public, so never include secrets, or names and data of pilots. For security problems, follow [SECURITY.md](SECURITY.md) instead.

## All documents

For airlines:

| Document | Contents |
|---|---|
| [docs/privacy-policy/](docs/privacy-policy/README.md) | Finished texts for your own privacy policy, one for every combination of slides |
| [docs/PRIVACY-POLICY.md](docs/PRIVACY-POLICY.md) | What else your privacy policy needs, and when to change it |
| [docs/VAMSYS-SETUP.md](docs/VAMSYS-SETUP.md) | The two API clients, and the vAMSYS rules |
| [docs/GDPR.md](docs/GDPR.md) | What Debrief does with personal data, and what each VA must do |
| [CHANGELOG.md](CHANGELOG.md) | What changed in each version |

For developers:

| Document | Contents |
|---|---|
| [docs/DESIGN.md](docs/DESIGN.md) | What is built and why: architecture, slides, configuration |
| [docs/VAMSYS-API.md](docs/VAMSYS-API.md) | The vAMSYS API facts this project depends on |
| [docs/SECURITY.md](docs/SECURITY.md) | How data, tokens and secrets are protected, and the remaining risks |
| [docs/TESTING.md](docs/TESTING.md) | Automated tests and the live test checklist |
| [docs/RELEASING.md](docs/RELEASING.md) | How releases are made, signed and withdrawn |
| [AGENTS.md](AGENTS.md) | Instructions for AI coding agents |

**To look at it without installing it,** you need PHP and a copy of this repository. Run `php -S localhost:8000 -t public`, then open `http://localhost:8000/?demo`. The setup page is at `/setup/?demo` and the staff console at `/staff/?demo`. All data in the demo is made up. `php tests/run.php` runs the tests.

## Credits

- Typeface: [Archivo](https://github.com/Omnibus-Type/Archivo), SIL Open Font License 1.1
- Land outlines: [Natural Earth](https://www.naturalearthdata.com/), public domain

## Disclaimer

This is an unofficial community project. It is not operated, run or endorsed by vAMSYS. vAMSYS is a registered trade mark of its owner and is mentioned only to say which platform Debrief works with.

Licensed under [Apache-2.0](LICENSE).
