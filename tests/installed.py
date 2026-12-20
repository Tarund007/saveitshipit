"""Smoke test with the unmodified manifest and a disposable browser profile."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
manifest = json.loads((root / "manifest.json").read_text())
with TemporaryDirectory() as profile, sync_playwright() as pw:
    ctx = pw.chromium.launch_persistent_context(
        profile, channel="chromium", headless=True,
        ignore_default_args=["--disable-extensions"],
        args=[f"--disable-extensions-except={root}", f"--load-extension={root}"])
    try:
        def ours(w):
            return w.url.startswith("chrome-extension://") and w.url.endswith("/dist/worker.js")
        worker = next((w for w in ctx.service_workers if ours(w)), None)
        if not worker:
            worker = ctx.wait_for_event("serviceworker", predicate=ours, timeout=20000)
        assert worker.evaluate("chrome.runtime.getManifest().version") == manifest["version"]
        ui = ctx.new_page()
        ui.goto(worker.url.split("/dist/")[0] + "/popup.html")
        ui.locator("#capture").wait_for(timeout=5000)
        assert ui.evaluate("chrome.storage.session.get(null)") == {}
        assert ui.evaluate("chrome.alarms.get('expiry')")
        # A regular extension tab must not be treated as a toolbar popup.
        reply = ui.evaluate("chrome.runtime.sendMessage({type:'read',tabId:1})")
        assert reply["ok"] is False
        print("PASS worker, popup markup, empty session, alarm and rejected tab request")
    finally:
        ctx.close()
