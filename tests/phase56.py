"""Disposable synthetic fixtures. No real form is submitted."""
from pathlib import Path
from playwright.sync_api import sync_playwright

source=Path('dist/capture.js').read_text().replace('export function capture','window.capture = function capture')
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chromium')
    ctx=browser.new_context(service_workers='block')
    page=ctx.new_page()
    ctx.set_offline(True)
    page.set_content("""<form>
      <label>Applicant<input value="Sample"></label>
      <fieldset><legend>Bank account</legend><div role="group" aria-label="Details">
      <label>Number<input value="privateA"></label>
      <div role="radio" aria-checked="true">privateB</div></div></fieldset>
      <label>Verification code<input value="privateC"></label>
      <label>Month<input autocomplete="section-red billing cc-exp-month" value="privateD"></label>
      <label>Reference<input value="ref123456789012end"></label>
      <div inert><label>Notes<input value="privateE"></label></div>
      <label>Passphrase<input value="privateF"></label>
      <label>OTP<input value="privateG"></label>
      <label>Access<input type=password value="privateH"></label>
      <label>Aadhaar<input value="privateI"></label>
      <label>Passport<input value="privateJ"></label>
    </form>""")
    page.evaluate(source)
    result=page.evaluate('capture()')
    assert result['fields']==[{'label':'Applicant','value':'Sample'}]
    assert 'privateA' not in str(result)
    print('PASS offline sensitive financial, identity and credential fixtures')
    session=ctx.new_cdp_session(page)
    session.send('Performance.enable')
    page.evaluate("""() => {
      document.body.innerHTML='<form>'+Array.from({length:1000},(_,i)=>
        '<label>Question '+i+'<input value="Demo"></label>').join('')+'</form>';
    }""")
    def metrics():
        return {m['name']:m['value'] for m in session.send('Performance.getMetrics')['metrics']}
    before=metrics()
    samples=page.evaluate("""() => Array.from({length:20},()=>{
      const start=performance.now(),s=capture();
      if(s.fields.length!==100||s.fields[99].label!=='Question 99')throw Error('Limit');
      return performance.now()-start;
    })""")
    after=metrics()
    print('PASS 1000 inputs, first 100 answers, 20 scans. Median ms %.2f, CPU task delta ms %.2f, heap after MiB %.2f'%
          (sorted(samples)[10],1000*(after['TaskDuration']-before['TaskDuration']),after['JSHeapUsedSize']/1048576))
    ctx.set_offline(False)
    url='https://docs.google.com/forms/d/e/synthetic/viewform'
    ctx.route('**/*',lambda route:route.fulfill(content_type='text/html',body="""<form>
     <div role="listitem" data-item-id="section1"><div role="heading">City</div>
     <input aria-label="Answer" value="Demo"></div>
     <div role="button">Next</div></form>"""))
    page.goto(url)
    page.evaluate(source)
    page.evaluate("""() => {
      window.steps=[];
      window.chrome.runtime={sendMessage:async m=>steps.push(m)};
      if(!capture('watch',-1,null,'test',location.origin,'e/synthetic',Date.now()+120000))throw Error();
    }""")
    page.get_by_text('Next',exact=True).click()
    page.evaluate("""() => {
      document.querySelector('[role=listitem]').dataset.itemId='section2';
      document.querySelector('[role=heading]').textContent='Role';
      document.querySelector('input').value='Developer';
      document.querySelector('[role=button]').textContent='Submit';
    }""")
    page.get_by_text('Submit',exact=True).click()
    page.get_by_text('Submit',exact=True).click()
    steps=page.evaluate('steps')
    assert [m['snapshot']['status'] for m in steps]==['preview','attempted']
    assert [m['snapshot']['fields'][0]['value'] for m in steps]==['Demo','Developer']
    assert steps[0]['pageKey']!=steps[1]['pageKey']
    print('PASS simulated Google Forms section transitions and one-shot submission')
    browser.close()
