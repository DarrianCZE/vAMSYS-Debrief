# Releasing

How releases of Debrief are made, signed and withdrawn. For the project owner. VA staff need only the section [Repairing an update by hand](#repairing-an-update-by-hand).

**Only the owner signs, publishes, withdraws or deletes a release.** Agents and helpers may prepare one, but never touch the keys, the tags or published releases.

## In short

```
php tools/release.php keys    once: makes the main key and the spare
php tools/release.php try     builds and checks a release, without signing or uploading it
php tools/release.php draft   builds, signs and uploads it as a draft
```

Then look at the draft on GitHub and select **Publish release**. The script needs PHP with sodium, zip and gd, Node 22, Chrome or Edge, and GitHub's command line tool `gh`, signed in as the owner.

## Versions

- Versions follow [Semantic Versioning](https://semver.org): `1.2.3` is major, minor, patch.
  - **Patch:** fixes only. **Minor:** new functions; everything keeps working. **Major:** VA staff must do something, or something works differently.
- The file `VERSION` is the only place where the number is written. The tag is the same with a `v`: `v1.2.3`.
- **A number is never used twice.** A fix always gets a new, higher number, even if the broken release existed for only a minute.
- `CHANGELOG.md` says what changed, in plain language for VA staff. Each release has these lines, even if the answer is "none":
  - **Security fixes**
  - **Privacy changes:** does the consent text or the privacy policy need a change?
  - **Manual steps**
- The console shows the privacy changes and manual steps as warnings before an update, in exactly these words, so write them as complete sentences for VA staff. "None." shows nothing. Airlines can skip versions and then see the lines of every version they skipped, so never change these lines of a published version.

## The keys

Releases are signed with Ed25519. The app contains two public keys: the main key and a spare. It accepts a release signed by either.

- Create both keys with `php tools/release.php keys`, on your own computer and in your own terminal. It asks for a password for each, stores them encrypted in the folder `debrief-keys` of your user account, and writes the public halves into `src/Update/Keys.php`. Commit that file.
- Keep the spare key somewhere else, for example on a USB stick in a drawer. It is useless there if it burns with the computer or is stolen with it.
- Keep a copy of both passwords in a password manager.
- Never put a private key or its password in the repository, GitHub, GitHub Actions, an email, a chat or an AI assistant.

If both keys are lost, no installed copy can be updated any more. Every VA would have to install the next version by hand.

## What a release contains

| File | Content |
|---|---|
| `debrief-1.2.3.zip` | The app, with a list of all its files and their checksums |
| `release.json` | Version, SHA-256 and size of the ZIP, minimum PHP version, oldest safe version, and the warnings for staff, also those of all earlier versions |
| `release.json.sig` | The signature of `release.json` |

- **Oldest safe version:** the oldest version without a known serious security hole. After fixing such a hole, set it to the version with the fix. Installed copies never go below the highest value they have seen, so never set it higher than necessary.
- **Warnings for staff** (new PHP version, privacy change, manual steps) are inside the signed file. The release notes on GitHub aren't signed and can be edited later, so the console shows them only as additional text.

## Before every release

- [ ] All tests pass, and none was skipped
- [ ] A separate security review found no open problems. Required for every change to login, tokens, setup, staff, storage or the updater
- [ ] GDPR.md, the consent text and PRIVACY-POLICY.md match the code
- [ ] No secrets, personal information or details of a real VA in the code, documents, pictures or history
- [ ] `VERSION` and `CHANGELOG.md` are right, with all three lines filled in
- [ ] `php tests/settings/make.php` wrote down the settings of this version, and no setting of an earlier version was renamed, removed or changed in meaning
- [ ] `tools/release.json` has the right oldest safe version and minimum PHP version
- [ ] Updating from the previous version was tested, and settings and secrets survived
- [ ] Going back to the previous version was tested too
- [ ] The documents describe what this version does

## Making a release

Run `php tools/release.php draft` on your own computer. To sign with the spare key, add the path of its file. The script:

1. refuses uncommitted or unpushed changes, failing or skipped tests, a wrong or used version number, missing keys, and a changelog without an entry
2. builds the ZIP, without tests, design files, `docs/vendor/`, `custom/` or `var/`
3. writes `release.json`, asks for the password of your key, and signs it
4. checks the finished files exactly like the app does
5. prepares a **draft** release on GitHub with all three files

Then look at the draft yourself: read the notes, and compare the SHA-256 with the one the script printed. Select **Publish release** only when everything is right. Attach all files before publishing, because they can't be added or changed later.

Once published, update a test installation first.

## Immutable releases

Turn this on once, before the first release: on GitHub, open the repository's **Settings**. It opens on the page **General**. Scroll down there to the heading **Releases** (it isn't in the menu on the left) and select **Enable release immutability**. It applies only to releases published afterwards.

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

1. Download the ZIP of a published release from this repository's page on GitHub, never from a link somebody sent you, and unpack it on your computer. Nothing checks its signature when you install by hand.
2. Upload its contents over the Debrief folder. It contains no `custom` or `var` folder, so your settings stay. **Never delete these two folders.**
3. Open the staff console and run the security check.

The same steps work on hosts where Debrief isn't allowed to change its own files.

Upload the files in binary mode. In text mode, some FTP programs change line endings, and the next update then reports the files in `public` as changed.
