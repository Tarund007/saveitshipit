import {test} from 'node:test';
import assert from 'node:assert/strict';
import {encryptFile,decryptFile,readSelected,fileBytes,safeName} from '../pdf.js';
import {seal,open} from '../vault.js';
const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
const bytes=new TextEncoder().encode('%PDF-1.7\nRésumé\n%%EOF');
const file={name:'résumé.pdf',size:bytes.length};
const {meta,pdf}=await encryptFile(key,'abc',file,bytes);
test('encrypted attachment and metadata survive a structured clone',async()=>{
 const stored=structuredClone({...await seal(key,'abc',{attachment:meta}),pdf});
 const copy=await open(key,'abc',stored);
 assert.equal(copy.attachment.name,file.name);
 assert.deepEqual(await decryptFile(key,'abc',copy.attachment,stored.pdf),bytes);
 assert.ok(!JSON.stringify(stored).includes(file.name));
});
test('swapped, stale or modified PDFs fail authentication',async()=>{
 await assert.rejects(decryptFile(key,'xyz',meta,pdf));
 await assert.rejects(decryptFile(key,'abc',{...meta,token:'changed'},pdf));
 const changed=structuredClone(pdf);
 new Uint8Array(changed.data)[0]^=1;
 await assert.rejects(decryptFile(key,'abc',meta,changed));
});
test('reject incorrect size, excessive size',()=>{
 for(const n of [0,10485761,bytes.length+1])assert.throws(()=>fileBytes(bytes,n));
 assert.equal(fileBytes(new Uint8Array(10),10).length,10);
 assert.equal(safeName('folder/resume.PDF'),'folder_resume.PDF');
});
test('removed or replaced file cannot be read using stale selection',async()=>{
 globalThis.__sisFileIds=new WeakMap([[file,'ref']]);
 globalThis.document={querySelectorAll:()=>[{files:[{...file}]}]};
 assert.equal(await readSelected('ref'),null);
});
test('preview discovers a hidden PDF without reading bytes and reads only the explicit selection',async()=>{
 const {capture}=await import('../dist/capture.js');
 const input={files:[file],type:'file'};
 const root={querySelectorAll:q=>q==='input[type=file]'?[input]:[],parentElement:null};
 globalThis.document={querySelectorAll:q=>q==='input[type=file]'?[input]:[root]};
 let reads=0;
 globalThis.FileReader=class {readAsDataURL(f){reads++;assert.equal(f,file);this.result='data:application/pdf;base64,'+Buffer.from(bytes).toString('base64');this.onload()}};
 const preview=capture('manual',-1,null,'preview');
 assert.equal(reads,0);
 assert.equal(preview.files[0].name,file.name);
 const value=await readSelected(preview.files[0].id);
 assert.equal(reads,1);
 assert.deepEqual(new Uint8Array(Buffer.from(value,'base64')),bytes);
});
test('preview, explicit selection and byte-for-byte vault retrieval for arbitrary files',async()=>{
 const {capture}=await import('../dist/capture.js');
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
 const samples=[['Sp-2.png',png],['photo.JPG',[255,216,255,224,0,255,217]],['cv.docx',[80,75,3,4]],['notes.txt',[65]],['data.zip',[0,255,7]],['no-extension',[0,128,255]],['empty',[]]];
 const files=samples.map(([name,value])=>({name,size:value.length,bytes:Buffer.from(value)}));
 const input={files,type:'file'};
 const root={querySelectorAll:q=>q==='input[type=file]'?[input]:[],parentElement:null};
 globalThis.document={querySelectorAll:q=>q==='input[type=file]'?[input]:[root]};
 let reads=0;
 globalThis.FileReader=class {readAsDataURL(f){reads++;this.result='data:;base64,'+f.bytes.toString('base64');this.onload()}};
 const preview=capture('manual',-1,null,'preview');
 assert.equal(preview.fields.length,0);
 assert.equal(reads,0);
 assert.equal(preview.files.length,files.length);
 for(const [i,choice] of preview.files.entries()){
  const raw=Buffer.from(await readSelected(choice.id),'base64');
  const sealed=await encryptFile(key,'id',choice,raw);
  assert.equal(sealed.meta.name,files[i].name);
  assert.deepEqual(Buffer.from(await decryptFile(key,'id',sealed.meta,sealed.pdf)),files[i].bytes);
 }
 assert.equal(reads,files.length);
});
test('previous PDF records remain readable',async()=>{
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const additionalData=new TextEncoder().encode('saveitshipit/pdf/1/old/token');
 const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData},key,bytes);
 assert.deepEqual(await decryptFile(key,'old',{token:'token',size:bytes.length},{iv,data}),bytes);
});
test('download names retain the extension and remove unsafe path components',()=>{
 assert.equal(safeName('NUL.jpg'),'_NUL.jpg');
 assert.equal(safeName('a/b.png'),'a_b.png');
 assert.equal(safeName('report.docx'),'report.docx');
});
