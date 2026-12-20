import {test} from 'node:test';
import assert from 'node:assert/strict';
import {encryptPdf,decryptPdf,readSelected,pdfBytes,safeName} from '../pdf.js';
import {seal,open} from '../vault.js';
const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
const bytes=new TextEncoder().encode('%PDF-1.7\nRésumé\n%%EOF');
const file={name:'résumé.pdf',size:bytes.length};
const {meta,pdf}=await encryptPdf(key,'abc',file,bytes);
test('encrypted attachment and metadata survive a structured clone',async()=>{
 const stored=structuredClone({...await seal(key,'abc',{attachment:meta}),pdf});
 const copy=await open(key,'abc',stored);
 assert.equal(copy.attachment.name,file.name);
 assert.deepEqual(await decryptPdf(key,'abc',copy.attachment,stored.pdf),bytes);
 assert.ok(!JSON.stringify(stored).includes(file.name));
});
test('swapped, stale or modified PDFs fail authentication',async()=>{
 await assert.rejects(decryptPdf(key,'xyz',meta,pdf));
 await assert.rejects(decryptPdf(key,'abc',{...meta,token:'changed'},pdf));
 const changed=structuredClone(pdf);
 new Uint8Array(changed.data)[0]^=1;
 await assert.rejects(decryptPdf(key,'abc',meta,changed));
});
test('reject incorrect size, excessive size and missing PDF marker',()=>{
 for(const n of [0,10485761,bytes.length+1])assert.throws(()=>pdfBytes(bytes,n));
 assert.throws(()=>pdfBytes(new Uint8Array(10),10));
 assert.equal(safeName('folder/resume.PDF'),'folder_resume.pdf');
});
test('removed or replaced file cannot be read using stale selection',async()=>{
 globalThis.__sisPdfIds=new WeakMap([[file,'ref']]);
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
