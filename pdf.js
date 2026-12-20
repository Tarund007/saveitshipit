// Executed in the original top document's isolated world only after a user selection.
export async function readSelected(id){
 const ids=globalThis.__sisPdfIds;
 if(!ids)return null;
 for(const input of document.querySelectorAll('input[type=file]')){
  if(input.disabled||input.webkitdirectory)continue;
  for(const file of input.files||[]){
   if(ids.get(file)!==id)continue;
   if(!file.size||file.size>10485760||!/[.]pdf$/i.test(file.name))return null;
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
export function pdfBytes(data,size){
 if(!Number.isInteger(size)||size<5||size>10485760||data.byteLength!==size)
  throw Error('Size mismatch');
 const bytes=new Uint8Array(data);
 if(![37,80,68,70,45].every((b,i)=>bytes[i]===b))throw Error('Missing PDF header');
 return bytes;
}
export function safeName(name){
 return name.replace(/[\\/:*?"<>|\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,'_').replace(/[.]pdf$/i,'').slice(0,145)+'.pdf';
}
function params(id,token,iv){
 return {name:'AES-GCM',iv,additionalData:new TextEncoder().encode('saveitshipit/pdf/1/'+id+'/'+token)};
}
export async function encryptPdf(key,id,file,data){
 const bytes=pdfBytes(data,file.size);
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const token=crypto.randomUUID();
 const encrypted=await crypto.subtle.encrypt(params(id,token,iv),key,bytes);
 return {meta:{name:safeName(file.name),size:file.size,token},pdf:{iv,data:encrypted}};
}
export async function decryptPdf(key,id,meta,pdf){
 const raw=await crypto.subtle.decrypt(params(id,meta.token,pdf.iv),key,pdf.data);
 return pdfBytes(raw,meta.size);
}
