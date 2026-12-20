import test from 'node:test';
import assert from 'node:assert/strict';
import {capture} from '../dist/capture.js';
import {locate} from '../dist/locate.js';
test('same-type uploads map to original elements across reorder and stop after replacement',()=>{
 const markers=[];
 globalThis.window={addEventListener(){},removeEventListener(){}};
 globalThis.innerHeight=800;globalThis.innerWidth=1000;
 globalThis.document={
  createElement:()=>({style:{setProperty(k,v){this[k]=v}},setAttribute(){},append(b){this.badge=b},remove(){this.removed=true}}),
  documentElement:{append:m=>markers.push(m)},
  querySelectorAll:()=>[form]
 };
 globalThis.HTMLInputElement=class{
  constructor(type,top){Object.assign(this,{type,top,isConnected:true,ownerDocument:document,labels:[],files:[]})}
  getBoundingClientRect(){return {top:this.top,bottom:this.top+30,left:40,right:240,width:200,height:30}}
  getClientRects(){return [1]}
  matches(q){return q==='input[type=file]'&&this.type==='file'}
  closest(){return null}
  getAttribute(){return null}
 };
 globalThis.getComputedStyle=()=>({visibility:'visible',opacity:'1'});
 const first=new HTMLInputElement('file',80),last=new HTMLInputElement('file',400);
 const controls=[first,last];
 const form={querySelectorAll:q=>q.startsWith('input')?controls:[]};
 const preview=capture('manual',-1,null,'preview');
 assert.deepEqual(preview.skips.map(x=>x.position),[1,2]);
 controls.reverse();
 assert.equal(locate('preview',1,1),true);
 assert.equal(markers[0].style.top,'76px');
 assert.equal(locate('preview',2,2),true);
 assert.equal(markers[0].removed,true);
 assert.equal(markers[1].badge.textContent,'Field 2');
 assert.equal(markers[1].style.top,'396px');
 assert.equal(locate('preview',1,1),false);
 assert.equal(locate('old',3,1),false);
 last.isConnected=false;
 assert.equal(locate('preview',3,2),false);
 assert.equal(markers[1].removed,true);
 assert.equal(markers.length,2);
});
