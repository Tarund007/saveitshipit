"""Smoke test with the unmodified manifest and a disposable browser profile."""
import json, os
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

root = Path(os.environ.get('EXTENSION_DIR',Path(__file__).resolve().parents[1])).resolve()
channel=os.environ.get('BROWSER_CHANNEL','chromium')
manifest = json.loads((root / "manifest.json").read_text())
with TemporaryDirectory() as profile, sync_playwright() as pw:
    ctx = pw.chromium.launch_persistent_context(
        profile, channel=channel, headless=True,
        ignore_default_args=["--disable-extensions"],
        args=[f"--disable-extensions-except={root}", f"--load-extension={root}"])
    try:
        print("Browser",channel,ctx.browser.version if ctx.browser else "persistent profile")
        def ours(w):
            return w.url.startswith("chrome-extension://") and w.url.endswith("/dist/worker.js")
        worker = next((w for w in ctx.service_workers if ours(w)), None)
        if not worker:
            worker = ctx.wait_for_event("serviceworker", predicate=ours, timeout=20000)
        ui = ctx.new_page()
        ui.goto(worker.url.split("/dist/")[0] + "/popup.html")
        ui.locator("#capture").wait_for(timeout=5000)
        assert ui.evaluate("chrome.runtime.getManifest().version") == manifest["version"]
        ui.wait_for_function("async () => !!(await chrome.alarms.get('expiry'))", timeout=5000)
        ui.wait_for_selector("#guide[open]")
        ui.set_viewport_size({"width":390,"height":560})
        for appearance in ["dark","light","auto"]:
            ui.select_option("#theme",appearance)
            assert ui.evaluate("document.documentElement.scrollWidth <= innerWidth")
        ui.set_viewport_size({"width":1100,"height":800})
        assert ui.locator("#vault").is_hidden()
        assert ui.locator("#watch").is_visible()
        assert ui.locator("#controls").is_hidden()
        assert ui.evaluate("chrome.storage.session.get(null)") == {}
        assert ui.evaluate("chrome.alarms.get('expiry')")
        # A regular extension tab must not be treated as a toolbar popup.
        reply = ui.evaluate("chrome.runtime.sendMessage({type:'read',tabId:1})")
        assert reply["ok"] is False
        print("PASS worker, popup markup, empty session, alarm and rejected tab request")
        ui.goto(worker.url.split("/dist/")[0] + "/popup.html#dashboard")
        ui.reload()
        ui.set_default_timeout(8000)
        password = "demo-only-passphrase"
        ui.fill("#pass", password)
        ui.press("#pass","Enter")
        assert ui.evaluate("document.activeElement.id")=="repeat"
        ui.fill("#repeat", password+"x")
        ui.press("#repeat","Enter")
        ui.get_by_text("Passphrases don’t match.",exact=False).wait_for()
        assert ui.input_value("#repeat")=="" and ui.input_value("#pass")==password
        assert ui.evaluate("async () => (await import('./vault.js')).store('getAllKeys')")==[]
        ui.fill("#repeat",password)
        ui.press("#repeat","Enter")
        ui.wait_for_selector("#lock")
        # Seed a synthetic observation only in this disposable test profile.
        ui.evaluate("""async () => {
            const {store,seal,derive}=await import('./vault.js');
            const h=await store('get','header');
            const k=await derive('demo-only-passphrase',h.salt);
            await store('add',await seal(k,'a',{origin:'https://example.test',savedAt:new Date().toISOString(),snapshot:{status:'preview',fields:[{label:'Name',value:'Example value'}]}}),'a');
        }""")
        # Simulate an older header without the inbox, keeping the legacy copy.
        ui.evaluate("""async () => {
            const {store}=await import('./vault.js');
            const h=await store('get','header');
            delete h.inbox;
            await store('put',h,'header');
        }""")
        ui.reload()
        ui.fill("#pass", password+"x")
        ui.click("#unlock")
        ui.get_by_text("Could not unlock",exact=False).wait_for()
        assert ui.is_hidden("#unlocked")
        ui.fill("#pass", password)
        ui.click("#unlock")
        ui.fill("#search","absent")
        ui.get_by_text("0 of 1 copy").wait_for()
        ui.fill("#search","Example value")
        ui.get_by_role("button",name="https://example.test").click()
        ui.locator("#records dd").filter(has_text="Example value").wait_for()
        import base64
        sample=base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=")
        ui.once("dialog",lambda dialog: dialog.accept())
        ui.locator('#records input[type=file]').set_input_files(
            {"name":"demo.png","mimeType":"image/png","buffer":sample})
        ui.get_by_text("File encrypted and attached.").wait_for()
        ui.click("#lock")
        assert ui.locator("#records").text_content()=="" and ui.input_value("#search")==""
        ui.fill("#pass",password)
        ui.click("#unlock")
        ui.once("dialog",lambda dialog: dialog.accept())
        ui.get_by_role("button",name="https://example.test").click()
        with ui.expect_download() as pending:
            ui.get_by_role("button",name="Download original file").click()
        assert pending.value.path().read_bytes()==sample
        ui.click("#lock")
        popup=ctx.new_page()
        popup.goto(worker.url.split("/dist/")[0] + "/popup.html")
        popup.set_default_timeout(8000)
        # Only the active-tab boundary is simulated. Use the real popup, IndexedDB and crypto.
        popup.evaluate("""() => {
            chrome.tabs.query=async()=>[{id:5,url:'https://locked.example/'}];
            window.missing=true;
            chrome.scripting.executeScript=async({args})=>args[0]==='manual'?
              [{documentId:'demo',result:{status:'preview',excluded:0,
              files:[{id:'a',name:'resume.pdf',size:1},{id:'b',name:'photo.png',size:1},
                     {id:'c',name:'large.bin',size:10485761}],
              fields:[{label:'Test',value:'Locked save'}]}}]:
              [{result:window.missing&&args[0]==='b'?null:btoa(args[0])}];
        }""")
        popup.set_viewport_size({"width":390,"height":560})
        popup.wait_for_selector("#save:enabled",state="attached")
        assert not popup.locator("#guide").evaluate("el=>el.open")
        popup.click("#capture")
        popup.locator("#countdown").wait_for()
        assert "left" in popup.inner_text("#countdown")
        assert popup.evaluate("document.documentElement.scrollWidth <= innerWidth")
        popup.get_by_text("3 attachments detected · 2 included").wait_for()
        assert popup.locator("#fileChoice input").nth(2).is_disabled()
        popup.locator("#fileChoice input").first.uncheck()
        popup.get_by_text("Save to vault with 1 file",exact=True).wait_for()
        popup.locator("#fileChoice input").first.check()
        popup.click("#save")
        popup.get_by_text("Nothing saved.",exact=False).wait_for()
        assert popup.evaluate("async () => (await import('./vault.js')).store('getAllKeys')")==["a","header"]
        popup.evaluate("window.missing=false")
        popup.click("#save")
        popup.get_by_text("Saved to vault.",exact=False).wait_for()
        assert popup.is_hidden("#pass") and popup.is_hidden("#save")
        assert popup.is_hidden("#countdown") and popup.inner_text("#countdown")==""
        assert popup.evaluate("document.activeElement.id")=="status"
        popup.click("#capture")
        popup.once("dialog",lambda dialog: dialog.dismiss())
        popup.click("#save")
        popup.get_by_text("No new copy saved.").wait_for()
        popup.close()
        ui.fill("#pass",password)
        ui.click("#unlock")
        ui.get_by_text("2 of 2 copies").wait_for()
        ui.get_by_role("button",name="https://locked.example").click()
        ui.locator("#records dd").filter(has_text="Locked save").wait_for()
        for idx,expected in enumerate([b"a",b"b"],1):
            ui.once("dialog",lambda dialog: dialog.accept())
            with ui.expect_download() as pending:
                ui.get_by_role("button",name=f"Download file {idx}").click()
            assert pending.value.path().read_bytes()==expected
        print("PASS legacy upgrade, missing file rollback and locked multi-file save")
        ui.click("#lock")
        cdp=ctx.new_cdp_session(ui)
        cdp.send("WebAuthn.enable")
        cdp.send("WebAuthn.addVirtualAuthenticator",{"options":{
            "protocol":"ctap2","ctap2Version":"ctap2_1","transport":"internal",
            "hasResidentKey":True,"hasUserVerification":True,"isUserVerified":True,
            "hasPrf":True,"hasHmacSecret":True,"automaticPresenceSimulation":True}})
        ui.check("#enableQuick")
        ui.fill("#pass",password)
        ui.click("#unlock")
        ui.wait_for_selector("#lock")
        print(ui.locator("#notice").text_content())
        ui.click("#lock")
        ui.reload()
        ui.click("#quick")
        ui.get_by_text("2 of 2 copies").wait_for()
        with ui.expect_download() as archive:
            ui.click("#backup")
        payload=archive.value.path().read_bytes()
        assert b"Locked save" not in payload
        ui.once("dialog",lambda dialog: dialog.accept())
        ui.click("#disableQuick")
        ui.get_by_text("Quick Unlock disabled.",exact=False).wait_for()
        ui.click("#lock")
        assert ui.is_hidden("#quick")
        ui.fill("#pass",password)
        ui.click("#unlock")
        ui.get_by_text("2 of 2 copies").wait_for()
        print("PASS virtual device quick unlock, removal and passphrase fallback")
        ui.get_by_text("3 attachments across readable copies").wait_for()
        ui.fill("#search","photo.png")
        ui.get_by_text("1 of 2 copies").wait_for()
        ui.click("#lock")
        assert not ui.locator("#usage").text_content().strip()
        await_seed="""async () => {
            const {store,derive,seal}=await import('./vault.js');
            const header=await store('get','header');
            const k=await derive('demo-only-passphrase',header.salt);
            for(let i=0;i<59;i++){
                const id='b'+i;
                const copy={origin:'https://batch'+i+'.example',savedAt:new Date(1000000+i).toISOString(),
                  snapshot:{status:'preview',fields:[{label:'City',value:i===0?'UniqueTarget':'demo'}]}};
                await store('add',await seal(k,id,copy),id);
            }
        }"""
        ui.evaluate(await_seed)
        ui.fill("#pass",password)
        ui.click("#unlock")
        ui.get_by_text("61 of 61 copies").wait_for()
        assert ui.locator("#records article").count()==20
        ui.select_option("#order","largest")
        assert "locked.example" in ui.locator("#records article").first.inner_text()
        ui.select_option("#order","newest")
        ui.fill("#search","UniqueTarget")
        ui.get_by_text("1 of 61 copies").wait_for()
        ui.fill("#search","")
        for _ in range(3):
            ui.click("#next")
        ui.get_by_text("Page 4 of 4").wait_for()
        assert ui.locator("#records article").count()==1
        ui.locator("#records article > button").click()
        ui.once("dialog",lambda dialog: dialog.accept())
        ui.get_by_role("button",name="Delete copy",exact=True).click()
        ui.get_by_text("Page 3 of 3").wait_for()
        assert ui.locator("#records article").count()==20
        print("PASS 61-copy paging, file search, storage summary, sorting and deletion")
        ui.once("dialog",lambda dialog: dialog.accept())
        ui.click("#management summary")
        ui.click("#erase")
        ui.get_by_text("All saved copies deleted.").wait_for()
        assert ui.evaluate("async () => (await import('./vault.js')).store('getAllKeys')")==["header"]
        print("PASS vault reopen, incorrect password, lock and bulk deletion")
        ui.goto(worker.url.split("/dist/")[0] + "/check.html")
        ui.locator("#result").filter(has_text="5 of 5 checks passed").wait_for(timeout=15000)
        print("PASS installed self-checks")
    finally:
        ctx.close()

    with TemporaryDirectory() as fresh:
        other=pw.chromium.launch_persistent_context(
            fresh,channel=channel,headless=True,ignore_default_args=["--disable-extensions"],
            args=[f"--disable-extensions-except={root}",f"--load-extension={root}"])
        try:
            page=other.new_page()
            page.set_default_timeout(12000)
            page.goto(worker.url.split("/dist/")[0]+"/popup.html#dashboard")
            page.click("#restorePanel summary")
            page.locator("#backupFile").set_input_files({"name":"test.sisbackup","mimeType":"application/octet-stream","buffer":payload})
            page.fill("#restorePass",password+"x")
            page.click("#restore")
            page.get_by_text("Nothing restored.",exact=False).wait_for()
            assert page.evaluate("async () => (await import('./vault.js')).store('getAllKeys')")==[]
            page.fill("#restorePass",password)
            page.once("dialog",lambda dialog:dialog.accept())
            page.click("#restore")
            page.get_by_role("button",name="Unlock",exact=True).wait_for()
            assert page.is_hidden("#quick") and page.is_hidden("#restorePanel")
            page.fill("#pass",password)
            page.click("#unlock")
            page.get_by_text("2 of 2 copies").wait_for()
            page.get_by_role("button",name="https://locked.example").click()
            page.once("dialog",lambda dialog:dialog.accept())
            with page.expect_download() as downloaded:
                page.get_by_role("button",name="Download file 2").click()
            assert downloaded.value.path().read_bytes()==b"b"
            assert page.evaluate("""async () => {
              const {restoreEmpty}=await import('./vault.js');
              try{await restoreEmpty([['b',{}]],()=>true);return false}catch{return true}
            }""")
            page.evaluate("""() => {
                const now=Date.now();
                Date.now=()=>now+61000;
                window.dispatchEvent(new Event('focus'));
            }""")
            page.wait_for_selector("#locked")
            assert not page.locator("#records").text_content()
            print("PASS delayed idle timer on resume")
            print("PASS clean profile restore, passphrase rejection, restored file, no overwrite")
        finally:
            other.close()

        # Relaunch the same profile offline. No decrypted results should survive.
        restarted=pw.chromium.launch_persistent_context(
            fresh,channel=channel,headless=True,ignore_default_args=["--disable-extensions"],
            args=[f"--disable-extensions-except={root}",f"--load-extension={root}"])
        try:
            restarted.set_offline(True)
            test=restarted.new_page()
            test.set_default_timeout(12000)
            test.goto(worker.url.split("/dist/")[0]+"/popup.html#dashboard")
            test.get_by_role('button',name='Unlock',exact=True).wait_for()
            assert test.is_hidden('#unlocked')
            assert test.evaluate("chrome.storage.session.get(null)")=={}
            test.fill('#pass',password)
            test.click('#unlock')
            test.get_by_text('2 of 2 copies').wait_for()
            print('PASS offline browser restart and vault recovery')
        finally:
            restarted.close()
