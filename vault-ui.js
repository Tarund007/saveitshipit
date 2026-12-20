import {random,derive,seal,open,store} from './vault.js';
import {reviewed,discardPreview} from './dist/popup.js';
const el=id=>document.getElementById(id);
const note=text=>el('notice').textContent=text;
let key, epoch=0, timer, busy=false;
function lock() {
  epoch++;
  clearTimeout(timer);
  key=undefined;
  el('pass').value=el('repeat').value='';
  el('records').replaceChildren();
  el('unlocked').hidden=true;
  el('locked').hidden=false;
  discardPreview();
  note('Locked');
}
function touch() {
  if (!key) return;
  clearTimeout(timer);
  timer=setTimeout(lock,60000);
}
for(const event of ['pointerdown','keydown','wheel'])document.addEventListener(event,touch);
window.addEventListener('pagehide',lock);
el('lock').onclick=lock;
function task(fn) {
  return async()=>{
    if(busy)return;
    busy=true;
    const version=epoch;
    try{await fn(()=>version===epoch)}
    catch{if(version===epoch)note('Could not complete. Check the passphrase and local storage.')}
    finally{busy=false}
  };
}
async function list(active) {
  const ids=await store('getAllKeys');
  if(!active())return;
  const root=el('records');
  root.replaceChildren();
  for(const id of ids.filter(x=>x!=='header')){
    const row=document.createElement('div');
    const view=document.createElement('button'),remove=document.createElement('button');
    const body=document.createElement('pre');
    view.textContent='View copy '+(root.childElementCount+1);
    view.onclick=task(async valid=>{
      if(body.textContent){body.textContent='';return}
      const box=await store('get',id);
      if(!valid())return;
      const value=await open(key,id,box);
      if(valid())body.textContent=JSON.stringify(value,null,2);
    });
    remove.textContent='Delete';
    remove.onclick=task(async valid=>{
      if(!confirm('Delete this encrypted copy permanently?'))return;
      await store('delete',id);
      if(valid()){row.remove();note('Copy deleted.')}
    });
    row.append(view,remove,body);
    root.append(row);
  }
}
async function setup(){
  const existing=await store('get','header');
  el('repeat').hidden=!!existing;
  el('unlock').textContent=existing?'Unlock':'Create vault';
  el('unlock').disabled=false;
}
el('unlock').onclick=task(async active=>{
  const password=el('pass').value,repeat=el('repeat').value;
  el('pass').value=el('repeat').value='';
  const header=await store('get','header');
  if(!active())return;
  if(password.length<12 || (!header && password!==repeat))return note('Use 12+ characters and match both entries when creating.');
  note('Opening…');
  const salt=header?.salt??random(16);
  const candidate=await derive(password,salt);
  if(!active())return;
  if(header){
    if(await open(candidate,'header',header)!=='ready')throw Error();
  }else{
    if((await store('getAllKeys')).length)throw Error();
    const box=await seal(candidate,'header','ready');
    if(!active())return;
    await store('add',{salt,...box},'header');
  }
  if(!active())return;
  key=candidate;
  el('locked').hidden=true;
  el('unlocked').hidden=false;
  el('repeat').hidden=true;
  el('unlock').textContent='Unlock';
  note('Unlocked · locks after 60 seconds idle');
  touch();
  await list(active);
});
el('save').onclick=task(async active=>{
  const copy=reviewed();
  if(!key||!copy)return note('Preview a form or review an attempt first.');
  const id=crypto.randomUUID();
  const box=await seal(key,id,{...copy,savedAt:new Date().toISOString()});
  if(!active()||reviewed()?.snapshot!==copy.snapshot)return;
  await store('add',box,id);
  if(!active())return;
  if(reviewed()?.snapshot===copy.snapshot)discardPreview();
  note('Encrypted copy saved on this device.');
  await list(active);
});
el('erase').onclick=task(async active=>{
  if(!key||!confirm('Permanently delete ALL saved copies? Your passphrase stays unchanged.'))return;
  await store('delete',IDBKeyRange.upperBound('header',true));
  if(active()){el('records').replaceChildren();note('All saved copies deleted.')}
});
setup().catch(()=>note('Browser storage unavailable.'));
