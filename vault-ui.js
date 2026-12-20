import {backup,readBackup,limit} from './backup.js';
import {snapshotVault,restoreEmpty} from './vault.js';
import {fileDigest,saveOnce} from './duplicates.js';
import {enroll,quickKey} from './quick.js';
import {updateQuick} from './vault.js';
let promptController;
import {explain} from './dist/exclusions.js';
import {readSelected,encryptFile,decryptFile,safeName} from './pdf.js';
import {attachOnce,ensureInbox,newEnvelope,recordKey,unlockInbox} from './vault.js';
import {describe,pageOf,payloadSize,formatSize} from './history.js';
import {random,derive,seal,open,store} from './vault.js';
import {resume,reviewed,discardPreview,selectedFiles} from './dist/popup.js';
const el=id=>document.getElementById(id);
function note(text,tone='info'){
 const panel=el('notice');
 panel.dataset.tone=tone;
 panel.textContent=text;
}
let privateKey, key, epoch=0, timer, idleUntil=0, busy=false;
function lock() {
  epoch++;
  el('restorePass').value=el('backupFile').value='';
  promptController?.abort();
  el('enableQuick').checked=false;
  clearTimeout(timer);
  idleUntil=0;
  privateKey=key=undefined;
  el('pass').value=el('repeat').value='';
  clearList();
  el('unlocked').hidden=true;
  el('locked').hidden=false;
  discardPreview();
  note('Locked');
}
function expired(){
 if(!key||!idleUntil||Date.now()<idleUntil)return false;
 lock();
 note('Locked after 60 seconds of inactivity.');
 return true;
}
function touch(event) {
  if(!key||expired()||(event&&!event.isTrusted))return;
  idleUntil=Date.now()+60000;
  clearTimeout(timer);
  timer=setTimeout(lock,60000);
}
for(const event of ['pointerdown','keydown','wheel'])document.addEventListener(event,touch,true);
for(const event of ['focus','pageshow'])window.addEventListener(event,expired);
document.addEventListener('visibilitychange',expired);
document.addEventListener('click',event=>{
 if(expired()){event.stopImmediatePropagation();event.preventDefault()}
},true);
window.addEventListener('pagehide',lock);
el('lock').onclick=()=>{lock();channel.postMessage('lock')};
function task(fn) {
  return async event=>{
    if(busy||expired())return;
    const button=event?.currentTarget;
    if(button?.tagName==='BUTTON')button.setAttribute('aria-busy','true');
    busy=true;
    const version=epoch;
    try{await fn(()=>!expired()&&version===epoch)}
    catch(error){if(version===epoch)note(error?.name==='QuotaExceededError'?'Storage full. Free space and try again.':'Could not complete. Check the passphrase and local storage.')}
    finally{busy=false;button?.removeAttribute('aria-busy')}
  };
}
const dashboard=location.hash==='#dashboard';
document.body.classList.toggle('dashboard',dashboard);
el('save').hidden=true;
if(!dashboard)void resume();
const system=matchMedia('(prefers-color-scheme: dark)');
const theme=el('theme');
theme.value=localStorage.getItem('appearance')||'auto';
function paint(){
 document.documentElement.dataset.theme=theme.value==='auto'?(system.matches?'dark':'light'):theme.value;
}
theme.onchange=()=>{localStorage.setItem('appearance',theme.value);paint()};
system.onchange=paint;
paint();
const channel=new BroadcastChannel('vault-updates');
channel.onmessage=()=>{if(key)lock()};
const root=el('records');
const search=el('search');
let entries=[],page=0,failed=0;
function clearList(){
 entries=[];
 page=failed=0;
 el('order').value='newest';
 el('paging').hidden=true;
 for(const id of ['page','size','fileTotal','capacity','empty'])el(id).textContent='';
 root.replaceChildren();
 search.value='';
 el('filter').value='all';
 el('management').open=false;
 el('count').textContent='';
}
function storageSummary(){
 const bytes=entries.reduce((sum,e)=>sum+e.size,0);
 const files=entries.reduce((sum,e)=>sum+e.item.fileCount,0);
 el('size').textContent=formatSize(bytes)+' encrypted data';
 el('fileTotal').textContent=files+(files===1?' attachment':' attachments')+' across readable copies';
 el('capacity').textContent=failed?'Unreadable copies excluded. Backup unavailable.':
  bytes>=limit?'Over the 64 MiB backup limit.':
  bytes>=limit*0.9?'Near the 64 MiB backup limit. Archive overhead adds space.':'Excludes vault and database overhead.';
}
function filter(requested=0){
 const result=pageOf(entries,search.value,el('filter').value,el('order').value,requested);
 page=result.page;
 root.replaceChildren();
 for(const entry of result.rows)render(entry);
 el('paging').hidden=result.pages<2;
 el('prev').disabled=page===0;
 el('next').disabled=page+1>=result.pages;
 el('page').textContent=result.pages?'Page '+(page+1)+' of '+result.pages:'';
 el('count').textContent=entries.length?result.total+' of '+entries.length+(entries.length===1?' copy':' copies'):'No saved copies yet.';
 el('management').hidden=!entries.length&&!failed;
 el('empty').hidden=result.total>0;
 el('empty').textContent=entries.length?'No matches. Try another search or type.':'Your encrypted copies will appear here.';
}
search.oninput=el('filter').onchange=el('order').onchange=()=>filter();
el('prev').onclick=()=>filter(page-1);
el('next').onclick=()=>filter(page+1);
function node(tag,text){
 const element=document.createElement(tag);
 element.textContent=text;
 return element;
}
function attachmentPanel(id,copy,body){
 const files=copy.attachments??(copy.attachment?[copy.attachment]:[]);
 if(files.length){
  files.forEach((meta,index)=>{
  const download=node('button',files.length===1?'Download original file':'Download file '+(index+1));
  body.append(node('p',meta.name+' · '+Math.ceil(meta.size/1024)+' KB'),download);
  download.onclick=task(async active=>{
   if(!key||!confirm('Download an unencrypted file? Only open files you trust.'))return;
   const box=await store('get',id);
   if(!active())return;
   const bytes=await decryptFile(await recordKey(key,privateKey,id,box),id,meta,copy.attachments?box.files[index]:box.pdf);
   if(!active())return;
   const a=document.createElement('a');
   a.href=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));
   a.download=safeName(meta.name);
   a.click();
   setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  });
  });
  return;
 }
 const pick=document.createElement('input');
 pick.type='file';pick.hidden=true;
 const add=node('button','Attach file');
 add.onclick=()=>pick.click();
 pick.onchange=task(async active=>{
  const file=pick.files[0];
  pick.value='';
  if(!file||!key)return;
  if(file.size>10485760)return note('Choose a file up to 10 MiB.');
  if(!confirm('Attach '+safeName(file.name)+' to this saved copy? The full document will be encrypted without redaction.'))return;
  try{
   const previous=await store('get',id);
   if(!active())return;
   const fileKey=await recordKey(key,privateKey,id,previous);
   const saved=await open(fileKey,id,previous);
   if(!active()||saved.attachment||saved.attachments)return;
   const raw=await file.arrayBuffer();
   if(!active())return;
   const {meta,pdf}=await encryptFile(fileKey,id,file,raw);
   if(!active())return;
   const envelope=await seal(fileKey,id,{...saved,attachment:meta});
   if(previous.wrapped)envelope.wrapped=previous.wrapped;
   if(!active())return;
   await attachOnce(id,previous,{...envelope,pdf});
   channel.postMessage('changed');
   if(!active())return;
   copy.attachment=meta;
   const entry=entries.find(e=>e.id===id);
   if(entry){
    entry.item=describe(copy);
    entry.size=payloadSize({...envelope,pdf});
    storageSummary();
    filter(page);
   }
   note('File encrypted and attached.');
  }catch{if(active())note('File not attached. Check storage and whether this copy still exists.')}
 });
 body.append(add,pick);
}

function render({id,copy,item,size}){
 const row=document.createElement('article');
 const view=node('button',item.origin);
 view.title='Show or hide answers';
 row.dataset.kind=item.kind;
 const body=document.createElement('div');
 body.hidden=true;
 view.setAttribute('aria-expanded','false');
 view.onclick=()=>{
  body.hidden=!body.hidden;
  view.setAttribute('aria-expanded',String(!body.hidden));
  if(body.hidden){body.replaceChildren();return}
  const dl=document.createElement('dl');
  for(const [question,answer] of item.fields)dl.append(node('dt',question),node('dd',answer));
  body.append(dl);
  if(copy.snapshot.excluded){
   const why=document.createElement('details');
   why.append(node('summary',copy.snapshot.excluded+' excluded · Why?'),node('pre',explain(copy.snapshot)));
   body.append(why);
  }
  if(dashboard){
   attachmentPanel(id,copy,body);
   const json=node('button','Export JSON'),pdf=node('button','Print / Save PDF');
   json.onclick=()=>{
    if(!key||!confirm('Download an unencrypted file containing these answers?'))return;
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([JSON.stringify({...copy,attachment:undefined,attachments:undefined},null,2)],{type:'application/json'}));
    link.download='saveitshipit-'+id+'.json';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),10000);
   };
   pdf.onclick=()=>{
    if(!key||!confirm('Printed copies and PDFs are unencrypted. Continue?'))return;
    row.classList.add('printing');
    try{window.print()}finally{row.classList.remove('printing')}
   };
   body.append(json,pdf);
  }
  const remove=node('button','Delete copy');
  remove.className='danger';
  remove.onclick=task(async valid=>{
   if(!confirm('Delete this encrypted copy permanently?'))return;
   await store('delete',id);
   channel.postMessage('changed');
   if(valid()){entries=entries.filter(e=>e.id!==id);storageSummary();filter(page);note('Copy deleted.')}
  });
  body.append(remove);
 };
 row.append(view,node('small',item.time+' · '+item.status+' · '+item.fields.length+' answers · '+formatSize(size)),body);
 root.append(row);

}
async function list(active){
 if(!dashboard)return;
 clearList();
 const ids=(await store('getAllKeys')).filter(id=>id!=='header');
 const copies=[];
 let cursor=0,errors=0;
 async function readNext(){
  while(active()&&cursor<ids.length){
   const id=ids[cursor++];
   try{
    const box=await store('get',id);
    if(!active())return;
    const record=await recordKey(key,privateKey,id,box);
    if(!active())return;
    const copy=await open(record,id,box);
    if(!active())return;
    copies.push({id,copy,item:describe(copy),size:payloadSize(box),date:Date.parse(copy.savedAt)||0});
   }catch{errors++}
  }
 }
 // Bound concurrent reads because each record can include large encrypted files.
 await Promise.all([readNext(),readNext()]);
 if(!active())return;
 entries=copies.sort((a,b)=>b.date-a.date||a.id.localeCompare(b.id));
 failed=errors;
 storageSummary();
 filter();
 if(failed)note(failed+' unreadable copies omitted. Delete all also removes unreadable copies.');
}
function quickControls(enabled){
 const supported=!!(window.PublicKeyCredential&&navigator.credentials?.create&&navigator.credentials?.get);
 el('offer').hidden=!dashboard||enabled||!supported;
 el('quick').hidden=!dashboard||!enabled||!supported;
 el('disableQuick').hidden=!dashboard||!enabled;
 el('enableQuick').checked=false;
}
async function setup(){
  const existing=await store('get','header');
  el('guide').open=!dashboard&&!existing;
  el('vaultTitle').textContent=existing?'Local vault':'Create your vault';
  if(dashboard)el('setupHelp').textContent=existing?'Enter your passphrase to see saved forms.':'Choose a unique passphrase. You’ll need it to read your forms and restore backups. It cannot be recovered.';
  if(!dashboard){
    if(existing?.inbox){
      el('locked').hidden=true;
      el('save').disabled=false;
      return;
    }
    el('setupHelp').textContent=existing?'Enter your passphrase once to enable saving while locked.':'Create a passphrase once. You’ll need it to read saved forms. It cannot be recovered.';
  }
  el('restorePanel').hidden=!dashboard||!!existing;
  quickControls(!!existing?.quick);
  el('repeatLabel').hidden=el('repeat').hidden=!!existing;
  el('unlock').textContent=dashboard?(existing?'Unlock':'Create vault'):(existing?'Enable and save':'Create vault and save');
  el('unlock').disabled=false;
}
for(const id of ['pass','repeat','restorePass']){
 el(id).onkeydown=event=>{
  if(event.key!=='Enter'||event.isComposing||event.repeat)return;
  event.preventDefault();
  if(id==='pass'&&!el('repeat').hidden){el('repeat').focus();return}
  el(id==='restorePass'?'restore':'unlock').click();
 };
}
el('unlock').onclick=task(async active=>{
  const initial=reviewed();
  const fileId=selectedFiles().map(x=>x.file.id).join(',');
  if(!dashboard&&!initial)return note('Preview a form first.');
  const password=el('pass').value,repeat=el('repeat').value;
  if(password.length<12){
   el('pass').focus();
   return note('Use at least 12 characters.','error');
  }
  if(!el('repeat').hidden&&password!==repeat){
   el('repeat').value='';
   el('repeat').focus();
   return note('Passphrases don’t match. Type the second one again.','error');
  }
  el('pass').value=el('repeat').value='';
  let header=await store('get','header');
  if(!active())return;
  if(password.length<12 || (!header && password!==repeat))return note('Use 12+ characters and match both entries when creating.');
  note(header?'Unlocking your vault…':'Creating your encrypted vault…');
  const salt=header?.salt??random(16);
  const candidate=await derive(password,salt);
  if(!active())return;
  if(header){
    try{if(await open(candidate,'header',header)!=='ready')throw Error()}
    catch{
     if(active()){
      el('pass').focus();
      note('Could not unlock. Check your passphrase and try again.','error');
     }
     return;
    }
  }else{
    if((await store('getAllKeys')).length)throw Error();
    const box=await seal(candidate,'header','ready');
    if(!active())return;
    header={salt,...box};
    await store('add',header,'header');
  }
  if(!active())return;
  el('guide').open=false;
  el('vaultTitle').textContent='Local vault';
  el('repeatLabel').hidden=el('repeat').hidden=true;
  el('unlock').textContent=dashboard?'Unlock':'Enable and save';
  const inbox=await ensureInbox(candidate,header);
  const reader=await unlockInbox(candidate,inbox);
  if(!active())return;
  if(!dashboard){
    el('locked').hidden=true;
    el('save').disabled=false;
    if(reviewed()?.snapshot!==initial.snapshot||selectedFiles().map(x=>x.file.id).join(',')!==fileId)return note('Preview changed. Review before saving.');
    return saveCopy(active);
  }
  let message='';
  if(el('enableQuick').checked&&!header.quick){
    promptController=new AbortController();
    note('Confirm your passkey to enable Quick Unlock…');
    try{
      const slot=await enroll(header,password,promptController.signal);
      await updateQuick(header,slot,active);
      message='Quick Unlock enabled. ';
    }catch{message='Quick Unlock unavailable or cancelled. Keep using your passphrase. '}
    if(!active())return;
  }
  await showVault(candidate,reader,active,message);
});
async function showVault(candidate,reader,active,message=''){
  const current=await store('get','header');
  if(!active())return;
  quickControls(!!current.quick);
  el('restorePanel').hidden=true;
  el('restorePass').value=el('backupFile').value='';
  privateKey=reader;
  key=candidate;
  el('locked').hidden=true;
  el('unlocked').hidden=false;
  el('repeat').hidden=true;
  el('unlock').textContent='Unlock';
  note('Loading saved forms…');
  touch();
  await list(active);
  if(active()&&!failed)note(message+'Unlocked · locks after 60 seconds idle');
}
el('quick').onclick=task(async active=>{
 if(!dashboard)return;
 el('pass').value='';
 promptController=new AbortController();
 try{
  const header=await store('get','header');
  if(!active())return;
  note('Confirm on your device…');
  const candidate=await quickKey(header,promptController.signal);
  const reader=await unlockInbox(candidate,header.inbox);
  const current=await store('get','header');
  if(!active()||String(header.quick.iv)!==String(current.quick?.iv))throw Error();
  await showVault(candidate,reader,active);
 }catch{
  if(active())note('Quick Unlock unavailable or cancelled. Use your passphrase.');
 }
});
el('disableQuick').onclick=task(async active=>{
 if(!dashboard||!key||!confirm('Disable Quick Unlock here? You will need your passphrase. The passkey may remain in your password manager.'))return;
 const header=await store('get','header');
 await updateQuick(header,null,active);
 channel.postMessage('changed');
 if(active()){quickControls(false);note('Quick Unlock disabled. Keep your passphrase.')}
});
el('save').onclick=task(saveCopy);
async function saveCopy(active){
  const copy=reviewed();
  if(dashboard||!copy)return note('Preview a form or review an attempt first.');
  const id=crypto.randomUUID();
  const choices=selectedFiles();
  if(choices.reduce((sum,c)=>sum+c.file.size,0)>25*1024*1024)return note('Nothing saved. Uncheck files to stay within 25 MiB total.');
  const unchanged=()=>active()&&reviewed()?.snapshot===copy.snapshot&&selectedFiles().map(c=>c.file.id).join(',')===choices.map(c=>c.file.id).join(',');
  note('Encrypting…');
  const header=await store('get','header');
  const {key:writeKey,wrapped}=await newEnvelope(header.inbox,id);
  if(!active()||reviewed()?.snapshot!==copy.snapshot)return;
  const attachments=[],digests=[];
  for(const choice of choices){
   if(!unchanged())return note('Selection changed. Review and save again.');
   try{
    note('Encrypting file '+(attachments.length+1)+' of '+choices.length+'…');
    const [r]=await chrome.scripting.executeScript({target:choice.target,func:readSelected,args:[choice.file.id]});
    if(!active())return;
    if(typeof r?.result!=='string')throw Error();
    const data=Uint8Array.from(atob(r.result),ch=>ch.charCodeAt(0));
    digests.push([choice.file.name,await fileDigest(data)]);
    attachments.push(await encryptFile(writeKey,id,choice.file,data));
    if(!active())return;
   }catch{
    if(active())note('Nothing saved. Preview again or save answers only and use Attach file on the dashboard.');
    return;
   }
  }
  const count=attachments.length;
  const metadata=count>1?{attachments:attachments.map(a=>a.meta)}:{attachment:attachments[0]?.meta};
  const box=await seal(writeKey,id,{...copy,savedAt:new Date().toISOString(),...metadata});
  box.wrapped=wrapped;
  if(count===1)box.pdf=attachments[0].pdf;
  if(count>1)box.files=attachments.map(a=>a.pdf);
  if(!unchanged())return note('Selection changed. Review and save again.');
  if(!await saveOnce(copy,digests,box,id,unchanged)){
    if(active())note('No new copy saved.');
    return;
  }
  channel.postMessage('changed');
  if(!active())return;
  if(reviewed()?.snapshot===copy.snapshot){
    discardPreview(true);
    el('status').textContent='Saved to vault. '+(count?count+(count===1?' file':' files')+' included. ':'')+'Encrypted on this device.';
    el('status').focus();
  }
  note('');
}
el('erase').onclick=task(async active=>{
  if(!key||!confirm('Permanently delete ALL saved copies? Your passphrase stays unchanged.'))return;
  await store('delete',IDBKeyRange.upperBound('header',true));
  channel.postMessage('changed');
  if(active()){clearList();storageSummary();filter();note('All saved copies deleted.')}
});
setup().catch(()=>{
 const message='Storage unavailable. Reopen the extension and check free space.';
 if(dashboard)note(message,'error');
 else el('status').textContent=message;
});
el('backup').onclick=task(async active=>{
 if(!dashboard||!key)return;
 try{
  note('Verifying saved forms and files…');
  const rows=await snapshotVault(limit,active);
  if(!active())return;
  const blob=await backup(rows,key,active);
  if(!active())return;
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);
  link.download='saveitshipit-'+new Date().toISOString().slice(0,10)+'.sisbackup';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  note('Encrypted backup prepared. Check your downloads.');
 }catch{if(active())note('Backup failed. Check for unreadable copies or a vault over 64 MiB.')}
});
el('restore').onclick=task(async active=>{
 if(!dashboard||key)return;
 const file=el('backupFile').files[0];
 const password=el('restorePass').value;
 el('restorePass').value='';
 if(!file||file.size>limit||!password)return note('Choose a backup up to 64 MiB and enter its passphrase.');
 try{
  note('Verifying backup…');
  const rows=await readBackup(file,password,active);
  if(!active()||!confirm('Restore '+(rows.length-1)+' saved forms and their attachments to this empty vault?'))return;
  await restoreEmpty(rows,active);
  channel.postMessage('changed');
  if(active())location.reload();
 }catch{if(active())note('Nothing restored. Check the passphrase, file and available space. The vault must be empty.')}
});
