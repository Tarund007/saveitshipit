# saveitshipit 0.2.5 · Temporary review
Extract the archive into a new folder on E:. The compiled extension is included. In desktop Chrome open chrome://extensions, enable Developer mode, click Load unpacked and choose the folder containing manifest.json.

Use synthetic data only. In that folder open a terminal and run `py -3.12 -m http.server 8080 --bind 127.0.0.1`. Visit http://127.0.0.1:8080/demo.html. Open the toolbar popup, watch, close it, submit within 30 seconds, reopen and review. Expect Demo Person, no dummy password and an attempt only. Clear and verify review is empty. Stop the local server with Ctrl+C.

## Tests
With Python 3.12 and the Windows Python launcher, run test-windows.cmd. It installs test dependencies and Chromium in the local development environment. The installed smoke test opens the popup as a tab and checks initialization and rejection. Only the manual toolbar exercise tests activeTab access and popup closure. For source changes use Node 22, npm install --ignore-scripts, npm run build and npm test. CI includes the browser suite.

## Limits
Explicit activeTab injection, no global host permissions. Unencrypted session data expires on access after two minutes with best effort alarm cleanup. Navigation can discard captures. Filters can miss secrets. No persistent vault, confirmed delivery, automatic saving or live Google Forms validation.

Review shows the original site and a submission attempt. Use the success button only if you personally saw the site confirm delivery. That annotation never upgrades the attempt to a provider-verified receipt. Acceptance is separate. Both actions require the current record ID. Review or clear an unaccepted response before rearming. Clear invalidates late results, although the injected listener can remain until its 30-second deadline.

This package uses Node type stripping for the changed JS modules. Full TypeScript checking and installed Chromium tests remain outstanding.
