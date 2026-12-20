import test from 'node:test';
import assert from 'node:assert/strict';
import {enroll,quickKey} from '../quick.js';
import {derive,random,seal,open} from '../vault.js';
const password='sample test only',salt=random(16),master=await derive(password,salt);
const header={salt,...await seal(master,'header','ready')};
const rawId=random(32).buffer,secret=random(32);
function mock(flags=5,output=secret){
 return {
  create:async({publicKey:p})=>{
   assert.equal(p.authenticatorSelection.userVerification,'required');
   return {rawId,getClientExtensionResults:()=>({prf:{enabled:true}})};
  },
  get:async({publicKey:p})=>{
   assert.equal(p.userVerification,'required');
   const data=new Uint8Array(37);data[32]=flags;
   return {rawId,response:{authenticatorData:data.buffer},getClientExtensionResults:()=>({prf:{results:{first:output?.slice().buffer}}})};
  }
 };
}
test('quick unlock requires verification, correct PRF, and intact vault',async()=>{
 const slot=await enroll(header,password,undefined,mock());
 const h={...header,quick:slot};
 const k=await quickKey(h,undefined,mock());
 assert.equal(k.extractable,false);
 assert.equal(await open(k,'header',header),'ready');
 for(const m of [mock(1),mock(5,null),mock(5,random(32)),{get:async()=>{throw Error('Cancelled')}}])
  await assert.rejects(quickKey(h,undefined,m));
 new Uint8Array(slot.wrapped)[0]^=1;
 await assert.rejects(quickKey(h,undefined,mock()));
 assert.equal(await open(master,'header',h),'ready');
 await assert.rejects(quickKey(header,undefined,mock()));
});
test('unsupported authenticator does not enroll',async()=>{
 await assert.rejects(enroll(header,password,undefined,{create:async()=>({getClientExtensionResults:()=>({})})}));
});
