import test from 'node:test';
import assert from 'node:assert/strict';
import {capture} from '../dist/capture.js';
test('delivery time is included while passwords and sensitive controls stay excluded',()=>{
 globalThis.HTMLInputElement=class {
  constructor(type,label){Object.assign(this,{type,labels:[{textContent:label}],value:'22:16'})}
  getClientRects(){return [1]} matches(){return false} closest(){return null} getAttribute(){return null}
 };
 globalThis.HTMLSelectElement=class {};
 globalThis.getComputedStyle=()=>({visibility:'visible'});
 globalThis.document={getElementById:()=>null,querySelectorAll:()=>[]};
 const inputs=[new HTMLInputElement('time','Preferred delivery time:'),new HTMLInputElement('password','Test'),new HTMLInputElement('time','OTP')];
 const root={querySelectorAll:q=>q.startsWith('input')?inputs:[]};
 const r=capture('manual',-1,root);
 assert.deepEqual(r.fields,[{label:'Preferred delivery time:',value:'22:16'}]);
 assert.equal(r.excluded,2);
});
