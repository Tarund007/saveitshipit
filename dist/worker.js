import { cleanSkips } from './exclusions.js';
import { capture } from './capture.js';
const TTL = 120000;
let queue = Promise.resolve();
function serial(fn) {
    const next = queue.then(fn, fn);
    queue = next.then(()=>{}, ()=>{});
    return next;
}
function valid(s, step = false) {
    return s && (s.status === 'attempted' || step && s.status === 'preview') && Number.isInteger(s.excluded) && s.excluded >= 0 && Array.isArray(s.fields) && s.fields.length > 0 && s.fields.length <= 100 && s.fields.every((f)=>f && typeof f.label === 'string' && f.label.length <= 200 && typeof f.value === 'string' && f.value.length <= 4000);
}
async function get(key) {
    const v = (await chrome.storage.session.get(key))[key];
    if (v && v.expires > Date.now()) return v;
    await chrome.storage.session.remove(key);
    return null;
}
function google(url) {
    const u = new URL(url);
    if (u.origin !== 'https://docs.google.com') return;
    return u.pathname.match(/^\/forms\/(?:u\/\d+\/)?d\/(e\/[\w-]+|[\w-]+)\/(?:viewform|formResponse)\/?$/)?.[1];
}
async function inject(id, v) {
    const [result] = await chrome.scripting.executeScript({
        target: {
            tabId: id
        },
        func: capture,
        args: [
            'watch',
            -1,
            null,
            v.ticket || v.nonce,
            v.origin,
            v.formId || null,
            v.expires || null
        ]
    });
    if (result?.result !== true) throw Error('Injection failed');
}
async function handle(m, s) {
    if (!m || s.id !== chrome.runtime.id) throw Error('Unauthorized');
    if (m.type === 'step' || m.type === 'attempt') {
        const step = m.type === 'step';
        if (s.frameId !== 0 || !Number.isInteger(s.tab?.id) || !s.origin || new URL(s.url).origin !== s.origin) throw Error('Invalid source');
        const key = 'tab:' + s.tab.id;
        const v = await get(key);
        if (!v?.armed || v.origin !== s.origin || (step ? v.ticket : v.nonce) !== m.nonce || !!v.formId !== step || typeof m.nonce !== 'string') throw Error('Expired watch');
        const tab = await chrome.tabs.get(s.tab.id);
        if (step && (!tab.url || google(tab.url) !== v.formId || google(s.url) !== v.formId)) throw Error('Wrong form');
        if (step) {
            if (!valid(m.snapshot, true)) return {
                ok: false
            };
            const fields = m.snapshot.fields.map(({ label, value })=>({
                    label,
                    value
                }));
            const pages = v.pages || [];
            const identity = typeof m.pageKey === 'string' && m.pageKey.length <= 20000 && m.pageKey || JSON.stringify(fields.map((f)=>f.label));
            const signature = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(identity)))).join('-');
            const index = pages.findIndex((p)=>p.signature === signature);
            const page = {
                signature,
                fields,
                skips: cleanSkips(m.snapshot.skips, m.snapshot.excluded),
                excluded: m.snapshot.excluded
            };
            if (index < 0) pages.push(page);
            else pages.splice(index, pages.length - index, page);
            const combined = pages.flatMap((p)=>p.fields);
            if (combined.length > 100) {
                await chrome.storage.session.remove(key);
                return {
                    ok: false
                };
            }
            const done = m.snapshot.status === 'attempted';
            const snapshot = {
                status: m.snapshot.status,
                fields: combined,
                skips: pages.flatMap((p, i)=>cleanSkips(p.skips, p.excluded, i + 1)).slice(0, 100),
                excluded: pages.reduce((n, p)=>n + p.excluded, 0)
            };
            const next = {
                origin: v.origin,
                formId: v.formId,
                nonce: crypto.randomUUID(),
                snapshot,
                accepted: false,
                pageCount: pages.length,
                expires: done ? Date.now() + TTL : v.expires,
                ...done ? {} : {
                    armed: true,
                    ticket: v.ticket,
                    pages
                }
            };
            await chrome.storage.session.set({
                [key]: next
            });
            return {
                ok: true
            };
        }
        if (!tab.url || new URL(tab.url).origin !== v.origin || !valid(m.snapshot)) {
            await chrome.storage.session.remove(key);
            return {
                ok: false
            };
        }
        const snapshot = {
            status: 'attempted',
            skips: cleanSkips(m.snapshot.skips, m.snapshot.excluded),
            excluded: m.snapshot.excluded,
            fields: m.snapshot.fields.map(({ label, value })=>({
                    label,
                    value
                }))
        };
        await chrome.storage.session.set({
            [key]: {
                nonce: v.nonce,
                origin: v.origin,
                snapshot,
                accepted: false,
                expires: Date.now() + TTL
            }
        });
        return {
            ok: true
        };
    }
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
    const existing = await get(key);
    if (existing?.formId && existing.formId !== google(tab.url)) {
        await chrome.storage.session.remove(key);
        return {
            ok: false,
            code: 'different'
        };
    }
    if (m.type === 'state') {
        const active = existing?.origin === url.origin;
        return {
            ok: true,
            active,
            ready: active && !!existing.snapshot
        };
    }
    if (m.type === 'read') {
        const v = await get(key);
        return {
            ok: true,
            record: v?.origin === url.origin ? v : null
        };
    }
    if (m.type === 'approve' || m.type === 'attest' || m.type === 'consume') {
        const v = await get(key);
        if (v?.armed || !v?.snapshot || v.origin !== url.origin || typeof m.nonce !== 'string' || v.nonce !== m.nonce) return {
            ok: false,
            code: 'expired'
        };
        if (m.type === 'consume') {
            await chrome.storage.session.remove(key);
            return {
                ok: true
            };
        }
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
    if (m.type === 'trust') {
        const formId = google(tab.url);
        if (!formId) return {
            ok: false,
            code: 'unsupported'
        };
        if (existing?.armed) return {
            ok: true,
            watching: true,
            google: true
        };
        if (existing && !existing.accepted) return {
            ok: false,
            code: 'pending'
        };
        const v = {
            origin: url.origin,
            formId,
            armed: true,
            ticket: crypto.randomUUID(),
            expires: Date.now() + TTL
        };
        await chrome.storage.session.set({
            [key]: v
        });
        try {
            await inject(m.tabId, v);
        } catch  {
            await chrome.storage.session.remove(key);
            return {
                ok: false,
                code: 'restricted'
            };
        }
        return {
            ok: true,
            google: true
        };
    }
    if (m.type !== 'arm') throw Error('Unknown request');
    const previous = await get(key);
    if (previous?.origin === url.origin && !previous.accepted) {
        if (previous.armed) return {
            ok: true,
            watching: true,
            google: !!previous.formId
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
    try {
        await inject(m.tabId, {
            nonce,
            origin: url.origin,
            expires: Date.now() + 30000
        });
    } catch  {
        await chrome.storage.session.remove(key);
        return {
            ok: false,
            code: 'restricted'
        };
    }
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
chrome.tabs.onUpdated.addListener((id, change, tab)=>{
    if (!change.url && !change.status) return;
    void serial(async ()=>{
        const key = 'tab:' + id;
        const v = await get(key);
        if (!v) return;
        const next = change.url || tab?.url;
        if (v.formId) {
            if (!next || google(next) !== v.formId) {
                await chrome.storage.session.remove(key);
                return;
            }
            if (v.armed && change.status === 'loading') {
                v.rearm = true;
                await chrome.storage.session.set({
                    [key]: v
                });
            }
            if (v.armed && v.rearm && change.status === 'complete') {
                delete v.rearm;
                v.ticket = crypto.randomUUID();
                await chrome.storage.session.set({
                    [key]: v
                });
                try {
                    await inject(id, v);
                } catch  {
                    await chrome.storage.session.remove(key);
                }
            }
            return;
        }
        if (change.status === 'complete' && !change.url) return;
        if (!v.snapshot || !next || !/^https?:/i.test(next) || new URL(next).origin !== v.origin) await chrome.storage.session.remove(key);
    });
});
async function sweep() {
    const all = await chrome.storage.session.get(null);
    const expired = Object.keys(all).filter((k)=>(k.startsWith('tab:') || k === 'recentSave') && (!Number.isFinite(all[k]?.expires) || all[k].expires <= Date.now()));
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
