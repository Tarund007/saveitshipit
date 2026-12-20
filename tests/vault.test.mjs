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
