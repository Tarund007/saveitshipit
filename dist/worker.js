import { capture } from './capture.js';
const TTL = 120000;
let queue = Promise.resolve();
function serial(fn) {
    const next = queue.then(fn, fn);
    queue = next.then(()=>{}, ()=>{});
    return next;
}
function valid(s) {
    return s && s.status === 'attempted' && Number.isInteger(s.excluded) && s.excluded >= 0 && Array.isArray(s.fields) && s.fields.length > 0 && s.fields.length <= 100 && s.fields.every((f)=>f && typeof f.label === 'string' && f.label.length <= 200 && typeof f.value === 'string' && f.value.length <= 4000);
}
async function get(key) {
    const v = (await chrome.storage.session.get(key))[key];
    if (v && v.expires > Date.now()) return v;
    await chrome.storage.session.remove(key);
    return null;
}
async function handle(m, s) {
    if (!m || s.id !== chrome.runtime.id) throw Error('Unauthorized');
    const ui = s.url === chrome.runtime.getURL('popup.html') && !s.tab;
    if (!ui) throw Error('Unauthorized sender');
    if (!Number.isInteger(m.tabId) || m.tabId < 0) throw Error('Invalid tab');
    const key = 'tab:' + m.tabId;
    if (m.type === 'clear') {
        await chrome.storage.session.remove(key);
        return {
            ok: true
        };
    }
    const tab = await chrome.tabs.get(m.tabId);
    if (!tab.url || !/^https?:/i.test(tab.url)) return {
        ok: false,
        code: 'restricted'
    };
    const url = new URL(tab.url);
    if (m.type === 'read') {
        const v = await get(key);
        return {
            ok: true,
            record: v?.origin === url.origin ? v : null
        };
    }
    if (m.type === 'approve' || m.type === 'attest') {
        const v = await get(key);
        if (!v?.snapshot || v.origin !== url.origin || typeof m.nonce !== 'string' || v.nonce !== m.nonce) return {
            ok: false,
            code: 'expired'
        };
        const flag = m.type === 'approve' ? 'accepted' : 'userAttested';
        if (v[flag]) return {
            ok: true,
            duplicate: true
        };
        v[flag] = true;
        await chrome.storage.session.set({
            [key]: v
        });
        return {
            ok: true
        };
    }
    if (m.type !== 'arm') throw Error('Unknown request');
    const previous = await get(key);
    if (previous?.origin === url.origin && !previous.accepted) {
        if (previous.armed) return {
            ok: true,
            watching: true
        };
        return {
            ok: false,
            code: 'pending'
        };
    }
    const nonce = crypto.randomUUID();
    await chrome.storage.session.set({
        [key]: {
            nonce,
            origin: url.origin,
            armed: true,
            expires: Date.now() + 31000
        }
    });
    void chrome.scripting.executeScript({
        target: {
            tabId: m.tabId
        },
        func: capture,
        args: [
            'watch'
        ]
    }).then((results)=>serial(async ()=>{
            const v = await get(key);
            if (v?.nonce !== nonce) return;
            const current = await chrome.tabs.get(m.tabId);
            if (current.url !== tab.url) {
                await chrome.storage.session.remove(key);
                return;
            }
            const snapshot = results[0]?.result;
            if (!valid(snapshot)) {
                await chrome.storage.session.remove(key);
                return;
            }
            await chrome.storage.session.set({
                [key]: {
                    nonce,
                    origin: url.origin,
                    snapshot,
                    accepted: false,
                    expires: Date.now() + TTL
                }
            });
        })).catch(()=>serial(async ()=>{
            if ((await get(key))?.nonce === nonce) await chrome.storage.session.remove(key);
        }));
    return {
        ok: true
    };
}
chrome.runtime.onMessage.addListener((m, s, reply)=>{
    serial(()=>handle(m, s)).then(reply, ()=>reply({
            ok: false,
            error: 'Request rejected or page inaccessible'
        }));
    return true;
});
chrome.tabs.onRemoved.addListener((id)=>{
    void serial(()=>chrome.storage.session.remove('tab:' + id));
});
chrome.tabs.onUpdated.addListener((id, change)=>{
    if (change.url || change.status === 'loading') void serial(()=>chrome.storage.session.remove('tab:' + id));
});
async function sweep() {
    const all = await chrome.storage.session.get(null);
    const expired = Object.keys(all).filter((k)=>k.startsWith('tab:') && (!Number.isFinite(all[k]?.expires) || all[k].expires <= Date.now()));
    if (expired.length) await chrome.storage.session.remove(expired);
}
async function initialize() {
    await chrome.storage.session.setAccessLevel({
        accessLevel: 'TRUSTED_CONTEXTS'
    });
    if (!await chrome.alarms.get('expiry')) await chrome.alarms.create('expiry', {
        periodInMinutes: 0.5
    });
    await sweep();
}
chrome.alarms.onAlarm.addListener((a)=>{
    if (a.name === 'expiry') void serial(sweep).catch(()=>{});
});
void serial(initialize).catch(()=>{});
