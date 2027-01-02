# Debrief

A personal year in review for pilots of any [vAMSYS](https://vamsys.io) virtual airline (VA), shown as full-screen, tap-through story slides.

> 🚧 **In development.** Everything is built and is being tested with the real vAMSYS. Versions below 1.0.0 are for testing, so don't use them for your pilots yet. To look at the demo: `php -S localhost:8000 -t public`, then open `http://localhost:8000/?demo`. The setup page is at `/setup/?demo` and the staff console at `/staff/?demo`.

- **Made for your VA:** your own logo, colours, texts, languages and choice of slides
- **Privacy by design:** nothing is loaded before the pilot agrees, and no pilot data is stored
- **Once a year:** staff open it for a few weeks, and it always shows the last full year
- **Easy to host:** one folder of plain PHP 8.3+, set up in the browser, with no database, framework or build step
- **Easy to keep safe:** staff install signed updates in the console, and nothing installs itself
- **Extendable:** each slide is a self-contained module

Each virtual airline hosts its own copy and registers its own vAMSYS API client.

## Documentation

| Document | Contents |
|---|---|
| [docs/DESIGN.md](docs/DESIGN.md) | What is built and why: architecture, slides, configuration, security |
| [docs/VAMSYS-API.md](docs/VAMSYS-API.md) | The vAMSYS API facts this project depends on |
| [docs/VAMSYS-SETUP.md](docs/VAMSYS-SETUP.md) | Registering API clients, privacy policy requirements, vAMSYS rules |
| [docs/PRIVACY-POLICY.md](docs/PRIVACY-POLICY.md) | For VA owners: text to copy into your own privacy policy, and when to change it |
| [docs/GDPR.md](docs/GDPR.md) | Privacy: what the app does and what each VA must do |
| [docs/SECURITY.md](docs/SECURITY.md) | How data, tokens and secrets are protected, and the remaining risks |
| [docs/TESTING.md](docs/TESTING.md) | Automated tests and the live test checklist |
| [docs/RELEASING.md](docs/RELEASING.md) | How releases are made, signed and withdrawn, and how to repair an update by hand |
| [AGENTS.md](AGENTS.md) | Instructions for AI coding agents |

## Credits

- Typeface: [Archivo](https://github.com/Omnibus-Type/Archivo), SIL Open Font License 1.1
- Land outlines: [Natural Earth](https://www.naturalearthdata.com/), public domain

## Disclaimer

This is an unofficial community project. It is not operated, run or endorsed by vAMSYS. vAMSYS is a registered trade mark of its owner and is mentioned only to say which platform Debrief works with.

Licensed under [Apache-2.0](LICENSE).
