import {test} from 'node:test';import assert from 'node:assert/strict';import {Consent} from '../dist/consent.js';
const s={fields:[{label:'Name',value:'Demo'}],status:'attempted',excluded:0};const origin='https://example.test';
test('explicit consent required',()=>{assert.equal(new Consent().accept(s,origin,false),false)});
test('duplicates rejected and clear resets',()=>{const c=new Consent();assert.ok(c.accept(s,origin,true));assert.equal(c.accept(s,origin,true),false);c.clear();assert.ok(c.accept(s,origin,true))});
test('auto rejects attempts and other origins',()=>{const c=new Consent();c.mode='auto';c.trustedOrigin=origin;assert.equal(c.accept(s,origin,false),false);assert.equal(c.accept({...s,status:'confirmed'},'https://other.test',false),false);assert.ok(c.accept({...s,status:'confirmed'},origin,false))});
test('empty rejected',()=>assert.equal(new Consent().accept({...s,fields:[]},origin,true),false));
