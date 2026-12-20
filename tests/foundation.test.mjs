import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
const manifest=JSON.parse(fs.readFileSync('manifest.json'));
test('minimal permissions',()=>{assert.deepEqual(manifest.permissions,['activeTab','scripting','storage','alarms']);assert.equal(manifest.host_permissions,undefined)});
test('extension CSP blocks connections',()=>assert.match(manifest.content_security_policy.extension_pages,/connect-src 'none'/));
test('session-only storage API',()=>assert.doesNotMatch(fs.readFileSync('dist/worker.js','utf8'),/storage\.(local|sync)/));
test('compiled entrypoint exists',()=>assert.ok(fs.existsSync('dist/popup.js')));
