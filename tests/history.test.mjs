import test from 'node:test';
import assert from 'node:assert/strict';
import {describe,matches} from '../history.js';
const copy={origin:'https://example.test',savedAt:'2026-01-01T00:00:00Z',snapshot:{status:'preview',fields:[{label:' City: ',value:'New Delhi'}]}};
test('v0.3 copy labels and search across fields',()=>{
 const item=describe(copy);
 assert.deepEqual(item.fields,[['City','New Delhi']]);
 assert.ok(matches(item,'DELHI example city'));
 assert.ok(!matches(item,'delhi ranchi'));
 assert.ok(matches(item,''));
});
test('user report never becomes provider verification',()=>{
 assert.equal(describe({...copy,userAttested:true}).status,'Preview');
 const attempt={...copy,snapshot:{...copy.snapshot,status:'attempted'}};
 assert.match(describe(attempt).status,/unknown/);
 assert.match(describe({...attempt,userAttested:true}).status,/reported by you/);
});
