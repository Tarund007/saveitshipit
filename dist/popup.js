import { locate } from './locate.js';
import { explain } from './exclusions.js';
import { capture } from './capture.js';
import { Consent } from './consent.js';
const $ = (id)=>document.getElementById(id);
const restricted = 'Open a regular HTTP or HTTPS form page. Chrome internal pages cannot be captured.';
function unsupported(url) {
    return !!url && !/^https?:/i.test(url);
}
const output = $('result'), consent = new Consent();
let generation = 0, pending, origin = '', accepted = [];
function format(s) {
    $('why').hidden = !s.excluded;
    $('whyCount').textContent = s.excluded + ' excluded · Why?';
    $('whyList').textContent = s.excluded ? explain(s) : '';
    return [
        s.fields.length + ' answers' + (s.excluded ? '' : ' · 0 excluded'),
        ...s.fields.map((f)=>f.label.trim().replace(/:$/, '') + '\n' + f.value)
    ].join('\n\n');
}
let stopLocator;
function interactive(s, positions, ticket, tabId, documentId) {
    const hint = $('locHint');
    hint.hidden = false;
    const prompt = 'Hover or focus a row to find it on the form.';
    hint.textContent = prompt;
    let serial = 0, timer;
    function point(position) {
        const sequence = ++serial;
        const fail = ()=>{
            if (sequence === serial && position) hint.textContent = 'Field unavailable. Preview the form again.';
        };
        void chrome.scripting.executeScript({
            target: {
                tabId,
                documentIds: [
                    documentId
                ]
            },
            func: locate,
            args: [
                ticket,
                sequence,
                position
            ]
        }).then((r)=>{
            if (!r[0]?.result) fail();
        }).catch(fail);
    }
    function clear() {
        clearTimeout(timer);
        point(0);
        hint.textContent = prompt;
    }
    stopLocator = clear;
    function button(pos, text) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'locate';
        const tag = document.createElement('strong');
        tag.textContent = 'Field ' + pos;
        const content = document.createElement('span');
        content.textContent = text;
        b.append(tag, content);
        function show() {
            clearTimeout(timer);
            hint.textContent = 'Locating field ' + pos + '…';
            point(pos);
            hint.textContent = prompt;
        }
        b.onmouseenter = ()=>{
            clearTimeout(timer);
            timer = window.setTimeout(show, 180);
        };
        b.onfocus = show;
        b.onclick = show;
        b.onmouseleave = clear;
        b.onblur = clear;
        return b;
    }
    const why = $('whyList');
    why.replaceChildren();
    for (const skip of s.skips || []){
        const reason = explain({
            excluded: 1,
            skips: [
                skip
            ]
        }).split(' — ').slice(1).join(' — ');
        why.append(button(skip.position, reason));
    }
    if (s.excluded > (s.skips?.length || 0)) why.append('Additional fields excluded.');
    output.textContent = s.fields.length + ' answers';
    s.fields.forEach((field, i)=>output.append(button(positions[i], field.label.trim() + '\n' + field.value)));
}
window.addEventListener?.('pagehide', ()=>stopLocator?.());
async function run(mode, selection = -1) {
    const current = reset();
    pending = undefined;
    $('approve').hidden = true;
    $('forms').replaceChildren();
    output.textContent = mode === 'watch' ? 'Armed for 30 seconds. Keep this popup open.' : 'Reading…';
    try {
        const [tab] = await chrome.tabs.query({
            active: true,
            currentWindow: true
        });
        if (tab?.id === undefined) throw Error();
        if (unsupported(tab.url)) {
            if (current === generation) output.textContent = restricted;
            return;
        }
        const site = new URL(tab.url || '').origin;
        const ticket = crypto.randomUUID();
        const [response] = await chrome.scripting.executeScript({
            target: {
                tabId: tab.id
            },
            func: capture,
            args: [
                mode,
                selection,
                null,
                ticket
            ]
        });
        if (current !== generation) return;
        const s = response?.result;
        origin = site;
        if (!s) {
            output.textContent = 'No submission observed.';
            return;
        }
        if (s.candidates?.length) {
            output.textContent = 'Choose one form.';
            s.candidates.forEach((label, i)=>{
                const b = document.createElement('button');
                b.textContent = label;
                b.onclick = ()=>void run('manual', i);
                $('forms').append(b);
            });
            return;
        }
        const { files = [], positions = [], ...answers } = s;
        pending = answers;
        const documentId = response.documentId;
        if (documentId && files.length) {
            fileSource = {
                tabId: tab.id,
                documentId,
                files
            };
            const select = $('fileChoice');
            for (const file of files){
                const option = new Option(file.name + ' · ' + Math.ceil(file.size / 1024) + ' KB' + (file.size > 10485760 ? ' (too large)' : ''), file.id);
                option.disabled = file.size > 10485760;
                select.add(option);
            }
            $('filePanel').hidden = false;
        } else $('fileHelp').hidden = false;
        output.textContent = format(s);
        if (documentId && positions.length === s.fields.length) interactive(s, positions, ticket, tab.id, documentId);
        $('approve').hidden = !s.fields.length;
    } catch  {
        if (current === generation) output.textContent = 'Cannot access this page.';
    }
}
let nonce;
let expiry;
let fileSource;
export function selectedFile() {
    const source = fileSource;
    const file = source?.files.find((f)=>f.id === $('fileChoice').value);
    if (file && source) return {
        file,
        target: {
            tabId: source.tabId,
            documentIds: [
                source.documentId
            ]
        }
    };
}
function reset() {
    stopLocator?.();
    stopLocator = undefined;
    $('locHint').hidden = true;
    $('why').hidden = true;
    $('why').open = false;
    $('whyList').textContent = '';
    fileSource = undefined;
    $('fileChoice').length = 1;
    $('filePanel').hidden = $('fileHelp').hidden = true;
    attested = false;
    expiresAt = Infinity;
    clearTimeout(expiry);
    pending = undefined;
    nonce = undefined;
    $('approve').hidden = $('attest').hidden = true;
    $('forms').replaceChildren();
    output.textContent = $('status').textContent = '';
    return ++generation;
}
async function request(type) {
    const token = nonce;
    const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true
    });
    if (type !== 'clear' && (!tab?.url || unsupported(tab.url))) return {
        restricted: true
    };
    return chrome.runtime.sendMessage({
        type,
        tabId: tab.id,
        nonce: token
    });
}
async function action(type) {
    const current = [
        'approve',
        'attest'
    ].includes(type) ? generation : reset();
    try {
        const reply = await request(type);
        if (current !== generation) return;
        if (reply.restricted || reply.code === 'restricted') {
            output.textContent = restricted;
            return;
        }
        if (reply.code === 'unsupported') {
            output.textContent = 'Open a Google Forms response page to use this option.';
            return;
        }
        if (reply.code === 'different') {
            output.textContent = 'The form changed. The previous watch was discarded.';
            return;
        }
        if (reply.google) {
            output.textContent = reply.watching ? 'Already watching this form. Select Review.' : 'Watching this Google Form for 2 minutes. Use Next or Submit, then Review.';
            return;
        }
        if (reply.watching) {
            output.textContent = 'Already watching. Submit before the original 30 seconds end, then select Review.';
            return;
        }
        if (reply.code === 'pending') {
            output.textContent = 'An answer is waiting. Select Review to see it or Clear to discard it.';
            return;
        }
        if (reply.code === 'expired') {
            reset();
            output.textContent = 'This review expired or changed. Select Review again.';
            return;
        }
        if (!reply.ok) {
            reset();
            output.textContent = 'Capture unavailable. Reopen the extension on the form tab and check site access.';
            return;
        }
        if (type === 'read') {
            const record = reply.record;
            if (!record?.snapshot) {
                output.textContent = record?.armed ? 'Watching…' : 'No pending response.';
                return;
            }
            nonce = record.nonce;
            pending = record.snapshot;
            origin = record.origin;
            attested = !!record.userAttested;
            expiresAt = record.expires;
            output.textContent = (record.pageCount ? 'Sections captured: ' + record.pageCount + '\n' : '') + record.origin + '\n' + format(record.snapshot);
            $('attest').hidden = !!record.userAttested || !!record.armed;
            $('approve').hidden = !!record.accepted || !!record.armed;
            $('status').textContent = record.armed ? 'Partial preview. Watching until expiry.' : (record.userAttested ? 'Success reported by you.' : 'Attempt only. Delivery unknown.') + (record.accepted ? ' Accepted temporarily.' : '');
            expiry = window.setTimeout(()=>{
                reset();
                output.textContent = 'Review expired.';
            }, Math.max(0, record.expires - Date.now()));
        } else if (type === 'approve' || type === 'attest') {
            await action('read');
        } else output.textContent = type === 'arm' ? 'Watching for 30 seconds. Close this popup to submit.' : 'Cleared.';
    } catch  {
        if (current === generation) {
            reset();
            output.textContent = 'Could not complete ' + type + '. Reopen the popup on the form tab and retry.';
        }
    }
}
$('capture').onclick = ()=>void run('manual');
$('trust').onclick = ()=>{
    if (confirm('Watch Next and Submit on this Google Form for 2 minutes? Answers stay in temporary memory until you explicitly save a copy.')) void action('trust');
};
$('watch').onclick = ()=>void action('arm');
$('review').onclick = ()=>void action('read');
$('attest').onclick = ()=>void action('attest');
$('approve').onclick = ()=>{
    if (nonce) return void action('approve');
    if (!pending) return;
    if (consent.accept(pending, origin, true)) {
        if (accepted.length >= 20) accepted.shift();
        accepted.push(pending);
        $('status').textContent = 'Accepted in popup memory.';
    } else $('status').textContent = 'Duplicate or empty response.';
};
$('clear').onclick = ()=>{
    accepted = [];
    consent.clear();
    void action('clear');
};
$('mode').onchange = ()=>{
    consent.mode = $('mode').value;
    $('trust').hidden = $('watch').hidden = consent.mode === 'manual';
    if (consent.mode === 'manual') reset();
};
let attested = false, expiresAt = Infinity;
export function reviewed() {
    if (!pending || !pending.fields.length && !selectedFile() || Date.now() >= expiresAt) return;
    return {
        snapshot: pending,
        origin,
        userAttested: attested
    };
}
export function discardPreview() {
    reset();
    accepted = [];
    consent.clear();
}
