import {store,random} from './vault.js';
export async function fileDigest(data){
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)));
}
export async function tag(copy,files,secret){
 const key=await crypto.subtle.importKey('raw',new Uint8Array(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const input=JSON.stringify([copy.origin,copy.snapshot.status,copy.userAttested,copy.snapshot.fields.map(f=>[f.label,f.value]),files]);
 return String(new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(input))));
}
// Keep only a short-lived receipt for the latest save. Never persist a searchable answer digest.
export function saveOnce(copy,files,box,id,active){
 return navigator.locks.request('sis-save',async()=>{
  const session=chrome.storage.session;
  const prior=(await session.get('recentSave')).recentSave;
  if(prior?.expires>Date.now()&&prior.tag===await tag(copy,files,prior.secret)){
   const previous=await store('get',prior.id);
   if(previous&&String(previous.iv)===prior.iv&&active()&&!confirm('You saved these answers and files in the last 2 minutes. Save another copy?'))return false;
  }
  const secret=Array.from(random(32));
  const receipt={secret,tag:await tag(copy,files,secret),id,iv:String(box.iv),expires:Date.now()+120000};
  if(!active())return false;
  await store('add',box,id);
  try{await session.set({recentSave:receipt})}catch{ /* The encrypted write already committed. */ }
  return true;
 });
}
