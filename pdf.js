// Executed in the original top document's isolated world only after a user selection.
export async function readSelected(id){
 const ids=globalThis.__sisFileIds;
 if(!ids)return null;
 for(const input of document.querySelectorAll('input[type=file]')){
  if(input.disabled||input.webkitdirectory)continue;
  for(const file of input.files||[]){
   if(ids.get(file)!==id)continue;
   if(file.size>10485760)return null;
   return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result.split(',')[1]);
    reader.onerror=reader.onabort=()=>reject(Error('Cannot read PDF'));
    reader.readAsDataURL(file);
   });
  }
 }
 return null;
}
export function fileBytes(data,size){
 if(!Number.isInteger(size)||size<0||size>10485760||data.byteLength!==size)
  throw Error('Size mismatch');
 const bytes=new Uint8Array(data);

 return bytes;
}
export function safeName(name){
 const clean=name.replace(/[\\/:*?"<>|\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,'_').replace(/[. ]+$/g,'').trim()||'attachment';
 const base=/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(clean)?'_'+clean:clean;
 return base.length>180?base.slice(0,120)+base.slice(-60):base;
}
// Keep the original vault AAD and encrypted pdf property for v0.4.4–6 compatibility.
function params(id,token,iv){
 return {name:'AES-GCM',iv,additionalData:new TextEncoder().encode('saveitshipit/pdf/1/'+id+'/'+token)};
}
export async function encryptFile(key,id,file,data){
 const bytes=fileBytes(data,file.size);
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const token=crypto.randomUUID();
 const encrypted=await crypto.subtle.encrypt(params(id,token,iv),key,bytes);
 return {meta:{name:safeName(file.name),size:file.size,token},pdf:{iv,data:encrypted}};
}
export async function decryptFile(key,id,meta,pdf){
 const raw=await crypto.subtle.decrypt(params(id,meta.token,pdf.iv),key,pdf.data);
 return fileBytes(raw,meta.size);
}
