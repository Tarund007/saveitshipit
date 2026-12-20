"""Read-only public test pages, isolated from the extension and all profile data."""
from pathlib import Path
from playwright.sync_api import sync_playwright,Error

source=Path('dist/capture.js').read_text().replace('export function capture','window.capture = function capture')
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chromium')
    for name,url,selector in [
        ('httpbin','https://httpbin.org/forms/post','input[name=custname]'),
        ('Selenium','https://www.selenium.dev/selenium/web/web-form.html','input[name=my-text]')]:
        ctx=browser.new_context(service_workers='block')
        page=ctx.new_page()
        try:
            # Permit only the fixed GET. No scripts, subresources, redirects or form requests.
            page.route('**/*',lambda route:route.continue_() if route.request.url==url and route.request.method=='GET' and route.request.resource_type=='document' else route.abort())
            response=page.goto(url,timeout=15000)
            if not response or not response.ok or page.url!=url or not page.locator(selector).count():
                print('UNVERIFIED',name,'unavailable or markup changed')
                continue
            ctx.set_offline(True)
            page.evaluate(source)
            page.locator(selector).first.fill('Synthetic sample',timeout=3000)
            result=page.evaluate('capture()')
            assert any(f['value']=='Synthetic sample' for f in result['fields']),name
            print('PASS public HTML preview',name)
        except Error as exc:
            print('UNVERIFIED',name,type(exc).__name__)
        finally:
            ctx.close()
    browser.close()
