import test from 'node:test';
import assert from 'node:assert/strict';
import {capture} from '../dist/capture.js';
test('isolated watcher checks origin, ignores synthetic events and sends only once',()=>{
 const listeners=new Map(),sent=[];
 const target={addEventListener:(k,f)=>listeners.set(k,f),removeEventListener:k=>listeners.delete(k)};
 globalThis.window=target;
 globalThis.document={...target,querySelectorAll:()=>[]};
 globalThis.location={origin:'https://example.test'};
 globalThis.HTMLFormElement=class {querySelectorAll(){return []}};
 globalThis.chrome={runtime:{sendMessage:async msg=>sent.push(msg)}};
 assert.equal(capture('watch',-1,null,'id','https://other.test'),false);
 assert.equal(capture('watch',-1,null,'id',location.origin),true);
 const form=new HTMLFormElement();
 listeners.get('submit')({isTrusted:false,target:form});
 assert.equal(sent.length,0);
 listeners.get('submit')({isTrusted:true,target:form});
 assert.equal(sent.length,1);
 assert.equal(sent[0].snapshot.status,'attempted');
 assert.equal(listeners.size,0);
});
test('Google mode scopes trusted button clicks and ignores unrelated actions',()=>{
 const listeners=new Map(),sent=[];
 const events={addEventListener:(k,f)=>listeners.set(k,f),removeEventListener:k=>listeners.delete(k)};
 globalThis.window=events;
 globalThis.document={...events,querySelectorAll:()=>[]};
 globalThis.location={origin:'https://docs.google.com',pathname:'/forms/d/e/alpha/viewform'};
 globalThis.chrome={runtime:{sendMessage:async m=>sent.push(m)}};
 const form={querySelector:()=>({}),querySelectorAll:()=>[]};
 globalThis.Element=class {
  closest(q){return q==='form'?form:this}
  matches(){return false}
  getAttribute(){return null}
 };
 const target=new Element();
 assert.equal(capture('watch',-1,null,'t',location.origin,'e/beta'),false);
 assert.ok(capture('watch',-1,null,'t',location.origin,'e/alpha'));
 for(const text of ['Back','Next','Submit']){
  target.textContent=text;
  listeners.get('click')({isTrusted:false,target});
  listeners.get('click')({isTrusted:true,target});
 }
 assert.deepEqual(sent.map(m=>m.snapshot.status),['preview','attempted']);
 assert.equal(listeners.size,0);
});
