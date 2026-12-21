# saveitshipit

**Keep a copy of the forms you fill out, even when the website offers no email receipt.**

Applied for a job and forgot which résumé you attached? With saveitshipit, you can review your answers and files before submitting, save an encrypted copy in your browser, and find it later by website, answer or filename.

**v0.6.0 · Beta · Manifest V3** · [Test runs](https://github.com/Tarund007/saveitshipit/actions/workflows/ci.yml) · [Implementation notes](docs/beta-notes.md) · [Privacy notice](PRIVACY.md)

> **Use made-up answers and sample files during the beta.** Capture can miss fields, and sensitive information can slip through the filters. The extension has not had an independent security audit.

## Try your first save

1. Clone this repository or extract a source download into a folder you plan to keep.
2. In Chrome, open `chrome://extensions`, enable **Developer mode** and select **Load unpacked**. Choose the folder containing [manifest.json](manifest.json). The compiled scripts are included.
3. Open a test form. For a local example, run the command below from the repository folder and visit [the demo](http://127.0.0.1:8765/demo.html).
4. Open the extension and click **Save this form**. Check the answers and uncheck any files you want to leave out. The demo password should be excluded.
5. Choose a unique passphrase of at least 12 characters and click **Create vault and save**. Open **My saved forms** to check your copy.

```sh
python -m http.server 8765 --bind 127.0.0.1
```

Stop the local server with Ctrl+C when finished. Saving a copy does not submit the form or prove that a website received it.

## Choose when to capture

| What you want | What to do |
| --- | --- |
| Keep a draft or an attachment | Choose **Save this form** before leaving the page. Review the preview, then choose **Save to vault**. |
| Record a submission attempt | Click **Capture on submit**, submit within 30 seconds and reopen the extension in the same tab within two minutes. Review and save. |
| Follow a multi-page Google Form | Under **More options**, choose **Watch a Google Form for 2 minutes**. Experimental support covers English Next and Submit buttons. |
| Discard a temporary capture | Click **Clear**. Saved copies are managed separately in the vault. |

After setup, you can save while the vault is locked. Unlock to view, download or delete copies. Optional **Quick Unlock** uses a compatible passkey. Keep the original passphrase for recovery.

## What stays on your device

- **Saved forms** live in encrypted browser storage in the current profile. There is no saveitshipit account, analytics service or cloud backup. The website still receives anything you submit to it.
- **Temporary answers** can be held unencrypted in browser memory during review. Navigation can discard a capture. The unlocked dashboard keeps decrypted answers in memory for search and locks after 60 seconds of inactivity.
- **Attachments** are preselected when accessible. Review all filenames, including files from hidden upload controls. Their contents and metadata are saved without redaction.
- **Exports** such as JSON, printed PDFs and downloaded originals leave the vault unencrypted. Your device or browser may sync downloaded files or passkeys independently.

### Protect your copies

Download an **encrypted backup** from the unlocked dashboard before changing profiles or removing the extension. Removing the extension or clearing its storage can erase your vault. To restore, open **My saved forms** in a fresh profile and choose **Restore an encrypted backup** before creating a new vault. You need the original passphrase.

For updates, keep the same folder and profile. Windows users with a Git clone can run `update.cmd`. Otherwise run `git pull --ff-only` from the clone. Reload the existing extension in Chrome.

## Beta limits

| Area | Current behavior |
| --- | --- |
| Answers | Up to 100 answers, 200 characters per label and 4,000 per answer |
| Files | First 100 accessible selections, 10 MiB per file and 25 MiB combined |
| Backups | 64 MiB including archive overhead. Restore into an empty profile only. |
| Compatibility | Some custom controls, embedded frames, redirects and uploads processed by the site can be missed. Live provider support varies. |

## Permissions

| Permission | Purpose |
| --- | --- |
| `activeTab` | Access the current tab when you invoke the extension |
| `scripting` | Read the form, highlight fields and watch for submission when requested |
| `storage` | Hold temporary review state and short-lived duplicate checks |
| `alarms` | Clean up expired temporary records |

The manifest requests no permanent host permissions. See [the vault implementation](vault.js), [capture engine](src/capture.ts) and [beta notes](docs/beta-notes.md) for technical details.

## Development

Use Node.js 22 and Python 3.12. Run these commands from the repository root.

```sh
npm install --ignore-scripts
npm run build
npm test
python -m pip install -r requirements.txt
python -m playwright install chromium
python tests/installed.py
python tests/browser.py
python tests/custom.py
python tests/phase56.py
```

The [CI workflow](.github/workflows/ci.yml) checks both the committed scripts and a fresh build. Public test-page previews use synthetic values offline. Provider simulations do not establish live compatibility.

## Help test the beta

Tell us which browser and version you used, the type of form, what you expected and what happened. A small example with fictional data is ideal. **Never share passphrases, backups, real applications, private form links or unredacted screenshots.**
