import test from 'node:test';
import assert from 'node:assert/strict';
import {derive,random,seal,open} from '../vault.js';
const salt=random(16), password='Synthetic testing only';
const key=await derive(password,salt);
const value={origin:'https://example.test',fields:[{value:'Demo'}]};
const box=await seal(key,'a',value);
test('reopen with original password and nonexportable key',async()=>{
 assert.equal(key.extractable,false);
 assert.deepEqual(await open(await derive(password,salt),'a',box),value);
});
test('wrong password fails',async()=>assert.rejects(open(await derive(password+'x',salt),'a',box)));
test('copy swapped to another record fails',()=>assert.rejects(open(key,'b',box)));
test('modified ciphertext fails',()=>{
 const changed=structuredClone(box);
 new Uint8Array(changed.data)[0]^=1;
 return assert.rejects(open(key,'a',changed));
});
test('repeated encryption uses independent IVs',async()=>assert.notDeepEqual((await seal(key,'a',value)).iv,box.iv));
test('short password rejected',()=>assert.rejects(derive('short',salt)));

test('locked writes, legacy fallback, private key protection and file round trip',async()=>{
 const {createInbox,newEnvelope,unlockInbox,recordKey}=await import('../vault.js');
 const {encryptFile,decryptFile}=await import('../pdf.js');
 const inbox=await createInbox(key);
 const reader=await unlockInbox(key,inbox);
 assert.equal(reader.extractable,false);
 assert.equal(await recordKey(key,reader,'a',box),key);
 await assert.rejects(unlockInbox(await derive('wrong password!',salt),inbox));
 await assert.rejects(unlockInbox(key,{...inbox,n:'other'}));
 const writer=await newEnvelope(inbox,'b');
 const raw=Uint8Array.of(23,56,7);
 const {meta,pdf}=await encryptFile(writer.key,'b',{name:'demo.png',size:3},raw);
 const record={...await seal(writer.key,'b',{value,meta}),wrapped:writer.wrapped,pdf};
 await assert.rejects(open(writer.key,'b',record));
 await assert.rejects(recordKey(key,reader,'other',record));
 await assert.rejects(recordKey(undefined,reader,'b',record));
 const k=await recordKey(key,reader,'b',record);
 assert.deepEqual(await open(k,'b',record),{value,meta});
 assert.deepEqual(await decryptFile(k,'b',meta,pdf),raw);
 record.wrapped=new Uint8Array(record.wrapped);
 record.wrapped[1]^=1;
 await assert.rejects(recordKey(key,reader,'b',record));
});
