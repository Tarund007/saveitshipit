# saveitshipit 0.3.0 · Chrome prototype

Use synthetic data only. Run update.cmd and reload the same unpacked extension in chrome://extensions. Keep the same folder and Chrome profile. Removing the extension or clearing its storage can lose the vault.

## Try the vault
Create a unique passphrase of at least 12 characters and repeat it. There is no recovery. Preview a synthetic HTTP(S) form, inspect every field and click Save encrypted copy. Accept in memory is temporary. Reopen the popup, unlock and view the copy. Verify a wrong passphrase fails. Lock, or leave the popup idle for 60 seconds. Delete one copy or delete all copies after confirmation. Bulk deletion retains the passphrase. Clear removes temporary review data separately.

## Privacy boundaries
Only explicit saves write encrypted payloads to extension IndexedDB. PBKDF2-SHA-256 uses 600,000 iterations and a random 16-byte salt. AES-256-GCM uses a fresh 12-byte IV per write and authenticates the record ID. The unlock key stays in popup memory. Record count, IDs and ciphertext sizes remain visible. No backup or sync. Deletion does not guarantee physical erasure. An unlocked device, malicious extension update or compromised browser can expose plaintext.

Observed submissions use unencrypted browser session memory for up to two minutes of review with best-effort cleanup. Lock hides the vault and clears popup previews. Clear separately invalidates the observation. Navigation can discard attempts. A user report of success is not provider verification. Filtering can miss confidential details. No automatic persistent saving.

## Development
Node 22, npm install --ignore-scripts, npm run build, npm test. vault.js and vault-ui.js are native modules. test-windows.cmd installs browser test dependencies. tests/installed.py uses a disposable Chromium profile and a synthetic seeded record. It does not exercise the toolbar activeTab flow. Manual Watch, Review, Save and Clear testing remains necessary.
