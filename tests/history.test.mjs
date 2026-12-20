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

import {pageOf,payloadSize,formatSize} from '../history.js';
test('5000 copies paginate, sort without mutation and find off-page filenames',()=>{
 const entries=Array.from({length:5000},(_,i)=>({size:i,item:{index:'record '+i,kind:'preview'}}));
 entries[4999].item=describe({...copy,attachments:[{name:'Résumé.pdf'},{name:'Photo.PNG'}]});
 const select=(q='',kind='all',sort='newest',page=0)=>pageOf(entries,q,kind,sort,page);
 assert.equal(select().pages,250);
 assert.equal(select().rows.length,20);
 assert.equal(select('photo.png delhi').total,1);
 assert.equal(select('photo.png','attempted').total,0);
 assert.equal(select('','all','largest').rows[0].size,4999);
 assert.equal(entries[0].size,0);
 entries.splice(20);
 assert.equal(select('','all','newest',1).page,0);
 assert.equal(select('absent').rows.length,0);
});
test('payload accounting counts each encrypted file, IV and wrapped key once',()=>{
 const part={data:new Uint8Array(500),iv:new Uint8Array(12)};
 assert.equal(payloadSize(part),512);
 assert.equal(payloadSize({...part,pdf:part}),1024);
 assert.equal(payloadSize({...part,wrapped:new Uint8Array(384),files:[part,part]}),1920);
 assert.equal(formatSize(1024),'1.0 KiB');
 assert.equal(formatSize(1048576),'1.0 MiB');
});
