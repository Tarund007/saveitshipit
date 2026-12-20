// Version 1 uses a per-vault salt and independent authenticated envelopes.
const bytes = new TextEncoder();
export const random = n => crypto.getRandomValues(new Uint8Array(n));
export async function derive(password, salt) {
  if (password.length < 12 || salt.length !== 16) throw Error('Invalid parameters');
  const base = await crypto.subtle.importKey('raw', bytes.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},
    base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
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
