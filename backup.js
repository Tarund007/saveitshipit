import {random,derive,open,unlockInbox,recordKey} from './vault.js';
import {decryptFile} from './pdf.js';
export const limit=64*1024*1024;
const magic=new TextEncoder().encode('SISB01');
const params=iv=>({name:'AES-GCM',iv,additionalData:magic});

// Length-prefixed metadata followed by binary ciphertexts. No base64 expansion.
async function pack(rows){
 const parts=[];
 const meta=JSON.stringify(rows,(_,v)=>{
  if(v instanceof ArrayBuffer||v instanceof Uint8Array){
   parts.push(v);
   return {binary:v.byteLength};
  }
  return v;
 });
 const bytes=new TextEncoder().encode(meta);
 const size=new DataView(new ArrayBuffer(4));
 size.setUint32(0,bytes.length);
 const blob=new Blob([size.buffer,bytes,...parts]);
 if(blob.size+50>limit)throw Error('Backup too large');
 return blob.arrayBuffer();
}
function unpack(data){
 const bytes=new Uint8Array(data);
 let offset=4+new DataView(data).getUint32(0);
 if(offset>bytes.length)throw Error();
 const rows=JSON.parse(new TextDecoder().decode(bytes.subarray(4,offset)),(_,v)=>{
  if(!v||!Object.hasOwn(v,'binary'))return v;
  const from=offset;
  offset+=v.binary;
  if(!Number.isSafeInteger(v.binary)||v.binary<0||offset>bytes.length)throw Error();
  return bytes.slice(from,offset);
 });
 if(offset!==bytes.length)throw Error();
 return rows;
}
async function verify(rows,master,active){
 const map=new Map(rows);
 const header=map.get('header');
 if(map.size!==rows.length||!header||'quick' in header||await open(master,'header',header)!=='ready')throw Error();
 const reader=await unlockInbox(master,header.inbox);
 map.delete('header');
 for(const [id,box] of map){
  if(!active()||typeof id!=='string'||!id||id>='header')throw Error();
  const key=await recordKey(master,reader,id,box);
  const copy=await open(key,id,box);
  if(!Array.isArray(copy.snapshot.fields))throw Error();
  const files=box.files??(box.pdf?[box.pdf]:[]);
  const meta=copy.attachments??(copy.attachment?[copy.attachment]:[]);
  if(files.length!==meta.length)throw Error();
  for(let i=0;i<files.length;i++){
   if(!active())throw Error();
   const plain=await decryptFile(key,id,meta[i],files[i]);
   plain.fill(0);
  }
 }
 return header;
}
export async function backup(rows,master,active=()=>true){
 const header=await verify(rows,master,active);
 const iv=random(12);
 const ciphertext=await crypto.subtle.encrypt(params(iv),master,await pack(rows));
 return new Blob([magic,header.salt,iv,ciphertext],{type:'application/octet-stream'});
}
export async function readBackup(file,password,active=()=>true){
 if(file.size>limit||file.size<50)throw Error();
 const data=new Uint8Array(await file.arrayBuffer());
 if(!magic.every((b,i)=>data[i]===b))throw Error();
 const salt=data.slice(6,22);
 const master=await derive(password,salt);
 const rows=unpack(await crypto.subtle.decrypt(params(data.slice(22,34)),master,data.subarray(34)));
 const header=await verify(rows,master,active);
 if(String(header.salt)!==String(salt))throw Error();
 return rows;
}
