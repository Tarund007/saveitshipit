// Self-contained injection; no network, storage, or page-world hooks.
export function capture(mode: 'manual'|'watch' = 'manual', selection = -1, exactRoot?: HTMLFormElement, ticket?:string, site?:string) {
 type Field={label:string;value:string};
 type Snapshot={fields:Field[];status:'preview'|'attempted';excluded:number; candidates?:string[]};
 const blocked=/password|passcode|secret|token|otp|\bpin\b|cvv|cvc|card|credit|debit|bank|account|routing|iban|aadhaar|aadhar|ssn|social.security|passport|tax.id|\bpan\b|security.code|medical|health|one.time|credential|authentication|salary|income/i;
 function read(root:ParentNode):Snapshot {
  const fields:Field[]=[]; let excluded=0;
  const controls=root.querySelectorAll<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement>('input,textarea,select');
  for(const el of controls){
   if(fields.length>=100) break;
   if(el.matches(':disabled') || !el.getClientRects().length || getComputedStyle(el).visibility!=='visible') continue;
   if(el instanceof HTMLInputElement && !['text','email','tel','url','number','date','time','radio','checkbox'].includes(el.type)){excluded++;continue;}
   if(el instanceof HTMLInputElement && ['radio','checkbox'].includes(el.type) && !el.checked) continue;
   const referenced=(el.getAttribute('aria-labelledby')||'').split(/\s+/).map(id=>document.getElementById(id)?.textContent||'').join(' ').trim();
   const group=el.closest('fieldset,[role="group"],[role="radiogroup"], [role="listitem"]');
   const context=group?.querySelector('legend,[role="heading"]')?.textContent||group?.getAttribute('aria-label')||'';
   const label=[context,Array.from(el.labels??[]).map(x=>x.textContent??'').join(' ').trim()||el.getAttribute('aria-label')||referenced].filter(Boolean).join(' — ');
   if(!label || blocked.test([label,el.name,el.id,el.autocomplete,el.getAttribute('placeholder'),referenced].join(' ')) || /^(cc-|new-password|current-password|one-time-code)/i.test(el.autocomplete)){excluded++;continue;}
   const value=el instanceof HTMLSelectElement ? Array.from(el.selectedOptions).map(x=>x.textContent??'').join(', ') : el.value;
   if(!value) continue;
   if(/\b(?:\d[ -]?){12,19}\b|\b\d{3}-\d{2}-\d{4}\b|\b[A-Z]{5}\d{4}[A-Z]\b/i.test(value)){excluded++;continue;}
   fields.push({label:label.slice(0,200),value:value.slice(0,4000)});
  }
  // Custom ARIA widgets: only explicit checked options with safe question labels.
  for(const el of root.querySelectorAll('[role="radio"][aria-checked="true"],[role="checkbox"][aria-checked="true"]')) {
   if(fields.length>=100 || !el.getClientRects().length || getComputedStyle(el).visibility!=='visible' || el.getAttribute('aria-disabled')==='true') continue;
   const group=el.closest('[role="radiogroup"],[role="group"],[role="listitem"]');
   const label=group?.getAttribute('aria-label')||group?.querySelector('[role="heading"]')?.textContent||'';
   const value=el.getAttribute('aria-label')||el.textContent||'';
   if(!label || !value || blocked.test(label+' '+value) || /\b(?:\d[ -]?){12,19}\b/.test(value)){excluded++;continue;}
   fields.push({label:label.slice(0,200),value:value.slice(0,4000)});
  }
  return {fields,status:'preview',excluded};
 }
 // Scope capture to one form; Google-style role groups are fixture-supported only.
 const roots=Array.from(document.querySelectorAll('form,[role="form"]')).filter(r=>!r.parentElement?.closest('form,[role="form"]'));
 if(mode==='manual') {
  if(exactRoot) return read(exactRoot);
  if(roots.length>1 && (selection<0 || selection>=roots.length)) return {fields:[],status:'preview',excluded:0,candidates:roots.map((r,i)=>`Form ${i+1}: ${(r.getAttribute('aria-label')||r.querySelector('h1,h2,legend')?.textContent||'').slice(0,100)}`)};
  return read(roots[selection>=0?selection:0]||document);
 }
 // Return immediately so the worker may suspend. The submit event wakes it.
 if(ticket){
  if(location.origin!==site)return false;
  const runtime=(globalThis as any).chrome.runtime;
  const stop=()=>{
   clearTimeout(timer);
   document.removeEventListener('submit',submit,true);
   window.removeEventListener('pagehide',stop);
  };
  const submit=(event:Event)=>{
   if(!event.isTrusted || !(event.target instanceof HTMLFormElement))return;
   stop();
   const snapshot=read(event.target);
   snapshot.status='attempted';
   void runtime.sendMessage({type:'attempt',nonce:ticket,snapshot}).catch(()=>{});
  };
  const timer=setTimeout(stop,30000);
  window.addEventListener('pagehide',stop,{once:true});
  document.addEventListener('submit',submit,true);
  return true;
 }
 // A bounded, explicitly armed observer. Native submit is only an attempt.
 return new Promise<Snapshot|null>(resolve=>{
  const finish=(result:Snapshot|null)=>{clearTimeout(timer);document.removeEventListener('submit',onSubmit,true);resolve(result);};
  const onSubmit=(event:Event)=>{if(!event.isTrusted || !(event.target instanceof HTMLFormElement))return;const result=read(event.target);result.status='attempted';finish(result);};
  const timer=setTimeout(()=>finish(null),30000);
  document.addEventListener('submit',onSubmit,true);
 });
}
