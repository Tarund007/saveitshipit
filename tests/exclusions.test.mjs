import test from 'node:test';
import assert from 'node:assert/strict';
import {capture} from '../dist/capture.js';
import {cleanSkips,explain} from '../dist/exclusions.js';
test('file, password, missing label, unsupported and privacy reasons omit skipped data',()=>{
 globalThis.HTMLInputElement=class {
  constructor(type,label){Object.assign(this,{type,labels:[{textContent:label}],value:'123456789012'})}
  getClientRects(){return [1]} matches(){return false} closest(){return null} getAttribute(){return null}
 };
 globalThis.HTMLSelectElement=class {};
 globalThis.getComputedStyle=()=>({visibility:'visible'});
 globalThis.document={getElementById:()=>null,querySelectorAll:()=>[]};
 const inputs=[['file','Resume'],['password','Login'],['text',''],['color','Shade'],['text','OTP'],['text','Reference']].map(x=>new HTMLInputElement(...x));
 const r=capture('manual',-1,{querySelectorAll:q=>q.startsWith('input')?inputs:[]});
 assert.equal(r.excluded,6);
 assert.deepEqual(r.skips.map(x=>x.reason),['file','password','unlabeled','unsupported','private','pattern']);
 assert.doesNotMatch(JSON.stringify(r),/Resume|Login|Shade|OTP|Reference|123456789012/);
 assert.match(explain(r),/Field 1 — File upload/);
});
test('multi-page reports keep only approved metadata',()=>{
 const skips=cleanSkips([{position:4,reason:'file',value:'secret'},{position:2,reason:'constructor'}],2,3);
 assert.deepEqual(skips,[{position:4,reason:'file',section:3}]);
 assert.match(explain({excluded:1,skips}),/Section 3 · Field 4/);
 assert.match(explain({excluded:2}),/not recorded/);
});
