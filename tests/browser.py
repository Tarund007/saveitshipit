from playwright.sync_api import sync_playwright
from pathlib import Path
import json
source=Path('dist/capture.js').read_text().replace('export function capture','window.capture = function capture')
with sync_playwright() as p:
 b=p.chromium.launch(channel='chromium')
 page=b.new_page(); page.set_content('''<form><label>Name<input value="Synthetic Person"></label><label>Password<input type=password value="secret"></label><label>OTP<input value="123456"></label><label>Reference<input value="123456789012"></label><label>Role<select><option>Engineer</option></select></label><label>Hidden<input style="display:none" value="hidden"></label><label>Agree<input type=checkbox checked value=yes></label><label>Other<input type=checkbox value=no></label><button>Submit</button><div role=listitem><div role=heading>Project</div><input aria-label="Answer" value="Demo"></div></form><label>Outside<input value="Outside"></label>''')
 page.evaluate(source)
 result=page.evaluate('capture()'); values=[f['value'] for f in result['fields']]
 checks={'native text':'Synthetic Person' in values,'select':'Engineer' in values,'checkbox':'yes' in values and 'no' not in values,'credential exclusion':not any(v in values for v in ['secret','123456','123456789012']),'hidden exclusion':'hidden' not in values,'custom labeled input':'Demo' in values,'manual status':result['status']=='preview'}
 page.evaluate('document.querySelector("form").addEventListener("submit",e=>e.preventDefault()); window.pending=capture("watch"); void 0'); page.click('button'); result=page.evaluate('window.pending'); checks['native attempt']=result['status']=='attempted'; checks['form scope']=not any(f["value"]=="Outside" for f in result["fields"])
 page.evaluate('window.pending=capture("watch"); document.querySelector("form").dispatchEvent(new Event("submit",{bubbles:true}));'); page.click('button'); checks['synthetic event ignored']=page.evaluate('window.pending')['status']=='attempted'
 for k,v in checks.items(): print(('PASS' if v else 'FAIL'),k)
 assert all(checks.values()); b.close()
