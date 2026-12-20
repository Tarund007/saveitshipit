# saveitshipit 0.5.7 · Chrome prototype

Use synthetic data only. Run update.cmd and reload the same unpacked extension in chrome://extensions. Keep the same folder and Chrome profile. Removing the extension or clearing its storage can lose the vault.

## Popup
Save this form opens a preview. Review detected files and use Save to vault to finish. Capture on submit watches for 30 seconds. Reopen on the same tab within two minutes and choose Review answers. More options includes Google Forms, manual recovery and clearing. A completed observation is cleared after saving on a best-effort basis. Partial Google Forms watches continue until cleared or expired.

## Try the vault
Create a unique passphrase of at least 12 characters and repeat it. There is no recovery. Preview a synthetic HTTP(S) form, inspect every field and click Save to vault. Open My saved forms, unlock and view the copy. Verify a wrong passphrase fails. Lock, or leave the popup idle for 60 seconds. Delete one copy or delete all copies after confirmation. Bulk deletion retains the passphrase. Clear removes temporary review data separately.

## Privacy boundaries
Only explicit saves write encrypted payloads to extension IndexedDB. PBKDF2-SHA-256 uses 600,000 iterations and a random 16-byte salt. AES-256-GCM uses a fresh 12-byte IV per write and authenticates the record ID. The dashboard holds the unlocked keys in memory. Record count, IDs and ciphertext sizes remain visible. Backups are manual. No automatic sync. Deletion does not guarantee physical erasure. An unlocked device, malicious extension update or compromised browser can expose plaintext.

Observed submissions use unencrypted browser session memory for up to two minutes of review with best-effort cleanup. Lock hides the vault and clears popup previews. Clear separately invalidates the observation. Navigation can discard attempts. A user report of success is not provider verification. Filtering can miss confidential details. No automatic persistent saving.

## Development
Node 22, npm install --ignore-scripts, npm run build, npm test. vault.js and vault-ui.js are native modules. test-windows.cmd installs browser test dependencies. tests/installed.py uses a disposable Chromium profile and a synthetic seeded record. It does not exercise the toolbar activeTab flow. Manual Watch, Review, Save and Clear testing remains necessary.

## Dashboard
My saved forms launches a separate tab. Unlock it separately. Question text, origin, answers, local date and status are searchable in memory. The vault format is unchanged. The unlocked view decrypts all copies to build the search index. Lock clears that index and the search field. Saving or deleting in one window locks other open vault views. Only the appearance preference is kept in localStorage.

Click a site name to expand an entry. Export JSON downloads plaintext. Print / Save PDF opens the browser print dialog for that entry only. Select Save as PDF and disable browser headers and footers if desired. Keep exports private. They are outside the encrypted vault and remain after deleting a saved copy.

## 0.4.3
Search, export and deletion live in Open dashboard. The popup focuses on preview, watch and encrypted save. Watching injects a one-shot listener only on the current page. It sends an attempt to the worker with a single-use ticket. The worker checks the extension, top frame, tab, origin and ticket. A received attempt can survive same-origin navigation. Fast redirects may still race delivery. Changing origin discards the attempt. No redirect proves delivery.

## 0.4.3 — experimental Google Forms
On a disposable Google Form you control, open More options and choose Watch a Google Form. Consent lasts two minutes in the current tab, limited to the same docs.google.com form ID. Only English Next and Submit clicks on supported controls qualify. Clear revokes the session. The temporary listener can remain until timeout, but the worker rejects revoked tickets. No new host permissions, permanent trust or automatic disk writes.

Use Review before saving. A Next click records a partial preview. A Submit click is an attempt, even when validation fails. Repeated sections are identified by question IDs or headings, falling back to labels. Revisiting a section replaces that section and removes subsequent sections to avoid retaining stale branches. Identical sections can collide. Unanswered sections, other languages, grids, uploads, keyboard-only submissions and quick redirects may be missed. The limit is 100 answers. Avoid real or sensitive data. The browser integration still needs live validation.

## 0.4.7 — attachments in any format
Select the résumé on the application first. Save this form lists up to 100 accessible filenames from native upload inputs, including hidden controls. Choose one explicitly before Save to vault. The default is answers only. The original input and document must still hold the selected file at save time. A filename displayed by an upload service is insufficient. No remote file retrieval occurs. If the site clears the input, or for a watched response, expand a saved copy in the dashboard and use Attach file to select the original file locally.

One file of any format up to 10 MiB per copy. Full contents including metadata are retained without redaction. Attachments are treated as opaque bytes. There is no antivirus scanning or automatic opening. The original bytes are encrypted separately with the same vault key and a fresh IV, bound to the record and attachment identifier. One IndexedDB record contains both ciphertexts. File size is observable. Delete copy removes both. JSON and print exports omit the original file. Download original file writes an unencrypted file outside the vault.

## Exclusion details
Expand Why? in Preview, Review or a newly saved copy. Only scan positions and fixed reason codes are recorded, never skipped labels or values. Native controls are scanned before custom options. Hidden, disabled, empty and unchecked native controls generally do not count as exclusions. Details are limited to 100 entries. Files are separate from text answers. Older records retain only their count.

## 0.4.6 — Find a field
In Save this form, hover over, tab to or click an answer or expanded exclusion. A temporary outline and field number identify the original control in that document. The page may scroll. The marker disappears on exit or after 4.5 seconds. Invisible controls may use a visible label or a single-control wrapper. Replaced controls require a fresh preview. No locator is saved in the vault. Review and historical records have no live links.

## 0.4.9 release checks
Manual previews expire after two minutes in an open popup. Closing the popup discards manual previews. Clear and expiry also empty pending passphrase inputs. The preview warns at the 100-answer, 200-character label and 4,000-character answer limits. Reaching a limit can mean data was omitted. Review against the original form before relying on a copy.

CI exercises the checked-in extension before rebuilding and testing the TypeScript output. Use dummy answers for a final toolbar check on Windows. In Save this form, verify the field highlights and select a small file. Save, reopen My saved forms and compare the downloaded file to the original. On a separate test form, use Capture on submit, submit within 30 seconds, reopen and review, then clear and verify there is no pending response. A submission attempt does not prove delivery. Check automatic locking after 60 idle seconds. Live site compatibility and toolbar grants require manual validation.

## Phase 5 beta — saving while locked
Keep your Chrome profile, extension ID and folder. Unlock My saved forms once, or choose Enable and save on a preview. New users create a passphrase once. After setup, preview and review the checked files, then click Save to vault. Wait for confirmation before closing. Reading, downloading and deleting require an unlocked dashboard. The dashboard still locks after 60 idle seconds.

The upgrade adds a public RSA-OAEP key and an encrypted private key to the existing header without rewriting saved copies. New records use fresh AES-GCM keys wrapped with RSA-OAEP (3072 bits, SHA-256) and bound to their record ID. Older records and files retain their original keys. Do not downgrade after upgrading. Earlier builds cannot read newer records.

Anyone using this Chrome profile can add records while locked. Saved records do not authenticate the author or prove submission. This assumes trusted local extension storage. A malicious local change to the public key can compromise future saves, and damage to the header can make records unreadable. No recovery, sync or independent audit. Use synthetic data during beta.

## 0.5.1 — automatic attachment selection
Save this form counts accessible native file selections, including hidden upload inputs. Review the filenames before saving. The first 100 are listed, with files up to 10 MiB checked by default. Uncheck any to omit them. The combined limit is 25 MiB. No bytes are read until you request a save. If a checked file becomes unavailable, the whole save stops. Preview again to refresh the list after changing the form. Each file has its own authenticated ciphertext. Download files individually from My saved forms. JSON and print exports omit file contents. Watched submissions and sites that already discarded their file inputs still require manual attachment through the dashboard.

## 0.5.2 — optional Quick Unlock
Open My saved forms in a full tab. Check Enable Quick Unlock when creating the vault or entering the existing passphrase. Confirm registration and verification. After locking, choose Unlock with device. Setup in the capture popup remains passphrase-only. Device prompts can close toolbar popups.

Requires a platform WebAuthn authenticator with user verification and PRF support. Availability varies. Your provider may sync the passkey, but the local vault is not uploaded by the extension. Anyone who can verify with the enrolled passkey and access this profile can unlock. Keep the original passphrase. Disable Quick Unlock from the unlocked dashboard to remove the local wrapped key. Delete unwanted passkeys separately in your provider, including any left after incomplete registration.

The local header holds the credential ID, random PRF input, IV and authenticated wrapped vault key. No passphrase, biometric sample or PRF output is stored by the extension. The passphrase unlock path and 60-second idle lock remain available. A virtual authenticator test does not certify physical hardware.

## 0.5.3 — local recovery and repeat saves
In My saved forms, unlock and choose Download encrypted backup. The .sisbackup file contains all forms and their files, including items hidden by filters. Its limit is 64 MiB including overhead. An unreadable record prevents export. Keep the original passphrase separately and verify recovery in another profile before removing the extension. A backup remains after you delete the original records. Your downloads directory may be synced by other software.

In a fresh profile with no vault, open My saved forms and choose Restore an encrypted backup before creating a vault. Enter the original vault passphrase. The extension checks the archive, every copy and each attached file before adding the complete set in one transaction. It refuses to merge or replace existing data. Deleting all copies retains the vault header. Quick Unlock must be set up again after restoring.

During the next two minutes the extension warns if the latest save has the same origin, answers, review status and ordered attachment names and bytes. You can confirm intentional duplicates. Browser session memory temporarily holds a random secret and keyed receipt with the record ID and IV. Expiry is enforced at comparison and cleanup is best effort. No raw answers or filenames are placed in that receipt. Earlier copies are not compared. Pages on the same origin may share identical questions.

## 0.5.4 — form boundaries
Native form previews and submission attempts use the browser’s associated controls, including dynamically linked inputs outside the form. The privacy filter checks group labels referenced by aria-labelledby. A group or input can still be mislabeled. Review all answers and checked attachments. Custom widgets without standard semantics, embedded frames, shadow DOM and site-managed file uploads may be missed. Synthetic Chromium fixtures do not certify compatibility with live providers.

## 0.5.5 — dashboard performance and storage
Search covers all readable copies, including attachment names. The dashboard renders 20 rows per page and reads at most two records at a time. Unlock still reads every record and keeps decrypted answers in memory for searching until lock. Attachments remain encrypted until needed. Large vaults can still take time to open.

Largest first sorts by encrypted payload size. Totals include record and attachment ciphertext, IVs and wrapped keys, excluding the vault header, database overhead and unreadable records. This is not the browser quota or an exact backup size. The dashboard warns at 90% of the 64 MiB archive limit. Nothing is deleted automatically.

## 0.5.6 — first use and keyboard controls
The popup expands How to save a form until a vault exists. Expand it again at any time. Press Enter in the first passphrase field to move to confirmation during setup. Enter in the confirmation field creates the vault or creates and saves from the popup. On returning visits, Enter unlocks the dashboard. The preview timer shows the remaining review window. Closing the popup discards manual previews. Wait for the saved message before closing.

## 0.5.7 — Phase 5.6 compatibility checks
Run tests/phase56.py with Playwright for offline identity and payment fixtures, a 1,000-control timing sample and a simulated two-section Google Form. The capture cap is 100 answers. Timings are runner-specific. The installed test restarts a disposable profile offline and checks idle locking when timers are delayed. A controlled restart does not simulate power loss.

tests/public_forms.py requests the public httpbin and Selenium test forms in disposable contexts on main pushes. It blocks external scripts and resources and goes offline before filling synthetic text. No form is submitted. UNVERIFIED indicates the external page could not be checked. This checks the capture function against public markup, not actual toolbar permissions. No extra extension permissions are required.

Review every preview. Sensitive-field screening is heuristic and attachments retain all contents. Live provider flows, physical passkeys and independent security review remain open beta checks. Do not use sensitive data in testing.
