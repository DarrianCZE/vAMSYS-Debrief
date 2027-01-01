# Releasing

How releases of Debrief are made, signed and withdrawn. For the project owner. VA staff need only the section [Repairing an update by hand](#repairing-an-update-by-hand).

**Only the owner signs, publishes, withdraws or deletes a release.** Agents and helpers may prepare one, but never touch the keys, the tags or published releases.

> The release script and the updater aren't built yet. This document describes how they will work.

## Versions

- Versions follow [Semantic Versioning](https://semver.org): `1.2.3` is major, minor, patch.
  - **Patch:** fixes only. **Minor:** new functions; everything keeps working. **Major:** VA staff must do something, or something works differently.
- The file `VERSION` is the only place where the number is written. The tag is the same with a `v`: `v1.2.3`.
- **A number is never used twice.** A fix always gets a new, higher number, even if the broken release existed for only a minute.
- `CHANGELOG.md` says what changed, in plain language for VA staff. Each release has these lines, even if the answer is "none":
  - **Security fixes**
  - **Privacy changes:** does the consent text or the privacy policy need a change?
  - **Manual steps**

## The keys

Releases are signed with Ed25519. The app contains two public keys: the main key and a spare. It accepts a release signed by either.

- Create both keys with the script, on your own computer. It asks for a password for each and stores them encrypted, outside the repository.
- Keep the spare key somewhere else, for example on a USB stick in a drawer. It is useless there if it burns with the computer or is stolen with it.
- Keep a copy of both passwords in a password manager.
- Never put a private key or its password in the repository, GitHub, GitHub Actions, an email, a chat or an AI assistant.

If both keys are lost, no installed copy can be updated any more. Every VA would have to install the next version by hand.

## What a release contains

| File | Content |
|---|---|
| `debrief-1.2.3.zip` | The app, with a list of all its files and their checksums |
| `release.json` | Version, SHA-256 and size of the ZIP, minimum PHP version, oldest safe version, and the warnings for staff |
| `release.json.sig` | The signature of `release.json` |

- **Oldest safe version:** the oldest version without a known serious security hole. After fixing such a hole, set it to the version with the fix. Installed copies never go below the highest value they have seen, so never set it higher than necessary.
- **Warnings for staff** (new PHP version, privacy change, manual steps) are inside the signed file. The release notes on GitHub aren't signed and can be edited later, so the console shows them only as additional text.

## Before every release

- [ ] All tests pass, and none was skipped
- [ ] A separate security review found no open problems. Required for every change to login, tokens, setup, staff, storage or the updater
- [ ] GDPR.md, the consent text and the sample privacy policy match the code
- [ ] No secrets, personal information or details of a real VA in the code, documents, pictures or history
- [ ] `VERSION` and `CHANGELOG.md` are right, with all three lines filled in
- [ ] The oldest safe version is right
- [ ] Updating from the previous version was tested, and settings and secrets survived
- [ ] Going back to the previous version was tested too
- [ ] The documents describe what this version does

## Making a release

Run the script on your own computer. It:

1. refuses uncommitted changes, failing or skipped tests, a wrong or used version number, and a changelog without an entry
2. builds the ZIP, without tests, design files, `docs/vendor/`, `custom/` or `var/`
3. writes `release.json`, asks for the password of your key, and signs it
4. checks the finished files exactly like the app does
5. prepares a **draft** release on GitHub with all three files

Then look at the draft yourself: read the notes, and compare the SHA-256 with the one the script printed. Select **Publish release** only when everything is right. Attach all files before publishing, because they can't be added or changed later.

Once published, update a test installation first.

## Immutable releases

Turn this on once, before the first release: on GitHub, open the repository's **Settings**, go to **Releases** and select **Enable release immutability**. It applies only to releases published afterwards.

GitHub then refuses to change or delete the files of a published release or to move its tag, and a deleted tag name can't be used again. Title and notes can still be edited, which is why warnings are in the signed file. [GitHub's explanation](https://docs.github.com/en/code-security/supply-chain-security/understanding-your-software-supply-chain/immutable-releases)

## Withdrawing a release

Withdraw a release when it is harmful: it loses data, opens a security hole, or doesn't start.

1. Check that an earlier release which is still safe exists. If not, publish a fix instead: withdrawing would leave VAs with nothing to go back to.
2. On GitHub, open the release and select **Delete**. Leave its tag. (GitHub's documentation implies that this also works for immutable releases, but doesn't say so clearly. Try it once with a test repository before the first release.)
3. Installed copies notice it when staff next open the console, at most a day later. They show a warning and offer the latest earlier release that is still published and safe.
4. Note it in `CHANGELOG.md`, and publish a fix with a new, higher number.

Debrief never goes back by itself. VAs whose staff don't open the console don't see the warning, so also announce it where VA owners will read it.

## If something is compromised

**A private key, or its password**

1. Treat it as urgent: with access to the GitHub account as well, someone could send code to every VA.
2. Secure your GitHub account (next list), even if it looks untouched.
3. Make a new key pair. Publish a release, signed with the **other** key, that contains only the public keys that are still good: the other one and the new one.
4. Set its oldest safe version to this release, so nobody can go back to a version that trusts the stolen key.
5. Tell VA owners to update at once, and why. Copies that haven't updated still trust the stolen key.

**If both keys may be known,** no signature can be trusted. Ask all VAs to switch the updater off and to install the next version by hand from a place you name on a second channel.

**Your GitHub account**

1. Change the password, check two-factor login, end all sessions, and remove unknown keys, tokens, apps and collaborators.
2. Look through releases, tags, commits and settings for changes that aren't yours.
3. The thief can't sign releases without a key. But they can delete releases, which makes them look withdrawn, and edit notes and websites. Publish again what was deleted, with new, higher numbers.
4. Tell VA owners what happened and what they should check.

## Repairing an update by hand

For VA staff, if the staff console doesn't open after an update. You need FTP or your host's file manager. Pilots see nothing of this, because Debrief is off during an update.

1. Open the folder `app` inside the Debrief folder. It contains a folder for each version, such as `1.2.2` and `1.2.3`, and the file `active.php`.
2. Download `active.php` as a copy, then open it in a text editor. It contains one version number. Replace it with the number of the older folder, and save. Change nothing else.
3. Open the staff console. It finishes cleaning up and shows what happened.

If that doesn't help, install the version by hand:

1. Download the ZIP of a published release from GitHub and unpack it on your computer.
2. Upload its contents over the Debrief folder. It contains no `custom` or `var` folder, so your settings stay. **Never delete these two folders.**
3. Open the staff console and run the security check.

The same steps work on hosts where Debrief isn't allowed to change its own files.
