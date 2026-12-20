// Version 1 uses a per-vault salt and independent authenticated envelopes.
const bytes = new TextEncoder();
export const random = n => crypto.getRandomValues(new Uint8Array(n));
export async function derive(password, salt, exportable=false) {
  if (password.length < 12 || salt.length !== 16) throw Error('Invalid parameters');
  const base = await crypto.subtle.importKey('raw', bytes.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},
    base,{name:'AES-GCM',length:256},exportable,['encrypt','decrypt']);
}
const params = (id,iv) => ({name:'AES-GCM',iv,additionalData:bytes.encode('saveitshipit/v1/'+id)});
export async function seal(key,id,value) {
  const iv = random(12);
  const data = await crypto.subtle.encrypt(params(id,iv),key,bytes.encode(JSON.stringify(value)));
  return {iv,data};
}
export async function open(key,id,box) {
  const data = await crypto.subtle.decrypt(params(id,box.iv),key,box.data);
  return JSON.parse(new TextDecoder().decode(data));
}
let database;
function connect() {
  return database ??= new Promise((resolve,reject)=>{
    const req=indexedDB.open('saveitshipit-v1',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('vault');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
}
// A write succeeds only after its transaction commits.
export async function store(method,...args) {
  const db=await connect();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('vault',method.startsWith('get')?'readonly':'readwrite');
    const op=tx.objectStore('vault')[method](...args);
    tx.oncomplete=()=>resolve(op.result);
    tx.onabort=()=>reject(tx.error);
  });
}

// Compare the envelope in the same write transaction to avoid recreating deleted records.
export async function attachOnce(id,previous,next){
 const db=await connect();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('vault','readwrite');
  const records=tx.objectStore('vault');
  const req=records.get(id);
  req.onsuccess=()=>{
   const current=req.result;
   if(!current||current.pdf||String(current.iv)!==String(previous.iv))return tx.abort();
   records.put(next,id);
  };
  tx.oncomplete=()=>resolve();
  tx.onabort=()=>reject(Error('Record changed or unavailable'));
 });
}

// The inbox public key can wrap new record keys while the dashboard is locked.
const rsa={name:'RSA-OAEP',hash:'SHA-256'};
const wrapParams=id=>({name:rsa.name,label:bytes.encode('saveitshipit/inbox/1/'+id)});
export async function createInbox(master){
 const pair=await crypto.subtle.generateKey({...rsa,modulusLength:3072,publicExponent:new Uint8Array([1,0,1])},true,['wrapKey','unwrapKey']);
 const jwk=await crypto.subtle.exportKey('jwk',pair.privateKey);
 return {version:1,n:jwk.n,e:jwk.e,secret:await seal(master,'inbox-private',jwk)};
}
export async function unlockInbox(master,inbox){
 const jwk=await open(master,'inbox-private',inbox.secret);
 if(inbox.version!==1||jwk.n!==inbox.n||jwk.e!==inbox.e)throw Error('Inbox mismatch');
 return crypto.subtle.importKey('jwk',jwk,rsa,false,['unwrapKey']);
}
export async function newEnvelope(inbox,id){
 if(inbox?.version!==1||!inbox.secret?.data||inbox.e!=='AQAB'||inbox.n?.length!==512)throw Error('Invalid inbox');
 const pub=await crypto.subtle.importKey('jwk',{kty:'RSA',n:inbox.n,e:inbox.e},rsa,false,['wrapKey']);
 const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt']);
 const wrapped=await crypto.subtle.wrapKey('raw',key,pub,wrapParams(id));
 return {key,wrapped};
}
export async function recordKey(master,privateKey,id,box){
 if(!master)throw Error('Locked');
 if(!('wrapped' in box))return master;
 return crypto.subtle.unwrapKey('raw',box.wrapped,privateKey,wrapParams(id),'AES-GCM',false,['encrypt','decrypt']);
}
// Install once, even when two extension windows upgrade the same vault together.
export async function ensureInbox(master,header){
 if('inbox' in header)return header.inbox;
 const inbox=await createInbox(master);
 const db=await connect();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('vault','readwrite');
  const records=tx.objectStore('vault');
  const req=records.get('header');
  req.onsuccess=()=>{
   const current=req.result;
   if(!current||String(current.iv)!==String(header.iv))return tx.abort();
   if(!('inbox' in current))records.put({...current,inbox},'header');
  };
  tx.oncomplete=()=>resolve('inbox' in req.result?req.result.inbox:inbox);
  tx.onabort=()=>reject(Error('Vault changed'));
 });
}

// Change only the local passkey slot, preserving the inbox and legacy header.
export async function updateQuick(header,slot,active){
 const db=await connect();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('vault','readwrite');
  const records=tx.objectStore('vault');
  const req=records.get('header');
  req.onsuccess=()=>{
   const current=req.result;
   if(!active()||!current||String(current.iv)!==String(header.iv)||
      String(current.quick?.iv)!==String(header.quick?.iv))return tx.abort();
   if(slot)current.quick=slot;
   else delete current.quick;
   records.put(current,'header');
  };
  tx.oncomplete=resolve;
  tx.onabort=()=>reject(Error('Vault changed'));
 });
}

// Read keys and ciphertexts in one consistent snapshot. Bound memory before retaining more rows.
export async function snapshotVault(limit,active){
 const db=await connect();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('vault','readonly');
  const rows=[];
  let size=0;
  const req=tx.objectStore('vault').openCursor();
  req.onsuccess=()=>{
   const cursor=req.result;
   if(!cursor)return;
   const value=cursor.value;
   if(cursor.key==='header')delete value.quick;
   size+=value.data.byteLength+(value.pdf?.data.byteLength||0);
   for(const f of value.files||[])size+=f.data.byteLength;
   if(size>limit||!active())return tx.abort();
   rows.push([cursor.key,value]);
   cursor.continue();
  };
  tx.oncomplete=()=>resolve(rows);
  tx.onabort=()=>reject(Error('Snapshot unavailable'));
 });
}
export async function restoreEmpty(rows,active){
 const db=await connect();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('vault','readwrite');
  const records=tx.objectStore('vault');
  const count=records.count();
  count.onsuccess=()=>{
   if(count.result||!active())return tx.abort();
   try{for(const [id,value] of rows)records.add(value,id)}
   catch{tx.abort()}
  };
  tx.oncomplete=()=>resolve();
  tx.onabort=()=>reject(Error('Restore aborted'));
 });
}
