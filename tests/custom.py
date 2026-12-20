from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as p:
 b=p.chromium.launch(channel='chromium');page=b.new_page()
 page.set_content('''<div role=form aria-label="Survey"><div role=listitem><div role=heading>Project</div><input aria-label="Answer" value="Demo"></div><div role=radiogroup aria-label="Color"><div role=radio aria-checked=true aria-label=Blue>Blue</div><div role=radio aria-checked=false>Red</div></div><div role=group aria-label="Bank account"><div role=checkbox aria-checked=true>Secret</div></div></div><form aria-label="Other"><label>Name<input value="Other"></label></form>''')
 page.evaluate(Path('dist/capture.js').read_text().replace('export function capture','window.capture = function capture'))
 a=page.evaluate('capture()');assert len(a['candidates'])==2 and not a['fields'];print('PASS multiple form selection required')
 a=page.evaluate('capture("manual",0)');v=[f['value'] for f in a['fields']];assert 'Demo' in v;print('PASS Google-style text fixture');assert 'Blue' in v and 'Red' not in v;print('PASS ARIA checked choice');assert 'Secret' not in v and 'Other' not in v;print('PASS sensitive and unrelated field exclusion');b.close()
