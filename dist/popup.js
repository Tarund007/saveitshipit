import { locate } from './locate.js';
import { explain } from './exclusions.js';
import { capture } from './capture.js';
import './consent.js';
const $ = (id)=>document.getElementById(id);
const restricted = 'Open a regular HTTP or HTTPS form page. Browser internal pages cannot be captured.';
function unsupported(url) {
    return !!url && !/^https?:/i.test(url);
}
const output = $('result');
let generation = 0, pending, origin = '';
function format(s) {
    $('limits').hidden = s.fields.length < 100 && !s.fields.some((f)=>f.value.length >= 4000 || f.label.length >= 200);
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
        const { files = [], fileCount = files.length, positions = [], ...answers } = s;
        if (!answers.fields.length && !files.length) {
            output.textContent = format(s) + '\nNo answers or files available to save.';
            return;
        }
        pending = answers;
        expire(Date.now() + 120000);
        const documentId = response.documentId;
        if (documentId && files.length) {
            const rows = files.map((file)=>{
                const check = document.createElement('input');
                check.type = 'checkbox';
                check.disabled = file.size > 10485760;
                check.checked = !check.disabled;
                const label = document.createElement('label');
                const name = document.createElement('span');
                name.textContent = file.name + ' · ' + Math.ceil(file.size / 1024) + ' KB' + (check.disabled ? ' (too large)' : '');
                label.append(check, name);
                $('fileChoice').append(label);
                check.onchange = update;
                return {
                    check,
                    file
                };
            });
            fileSource = {
                tabId: tab.id,
                documentId,
                rows
            };
            function update() {
                const n = selectedFiles().length;
                $('fileCount').textContent = fileCount + (fileCount === 1 ? ' attachment' : ' attachments') + ' detected · ' + n + ' included' + (fileCount > files.length ? ' · first 100 shown' : '');
                $('save').textContent = n ? 'Save to vault with ' + n + (n === 1 ? ' file' : ' files') : 'Save answers only';
            }
            update();
            $('filePanel').hidden = false;
        } else $('fileHelp').hidden = false;
        output.textContent = format(s);
        if (documentId && positions.length === s.fields.length) interactive(s, positions, ticket, tab.id, documentId);
        showControls(false);
        $('status').textContent = 'Check the preview before saving.';
        output.focus?.();
    } catch  {
        if (current === generation) {
            reset();
            output.textContent = 'Could not read this form. Refresh the website and try again.';
        }
    }
}
let nonce;
let expiry, clock;
let fileSource;
export function selectedFiles() {
    const source = fileSource;
    if (!source) return [];
    return source.rows.filter((r)=>r.check.checked && !r.check.disabled).map(({ file })=>({
            file,
            target: {
                tabId: source.tabId,
                documentIds: [
                    source.documentId
                ]
            }
        }));
}
function expire(deadline) {
    expiresAt = deadline;
    const counter = $('countdown');
    counter.hidden = false;
    const tick = ()=>{
        const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
        counter.textContent = 'Review · ' + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') + ' left';
    };
    tick();
    clock = window.setInterval(tick, 1000);
    expiry = window.setTimeout(()=>{
        reset();
        output.textContent = 'Review expired. Capture again to save a copy.';
    }, Math.max(0, deadline - Date.now()));
}
function reset() {
    for (const id of [
        'pass',
        'repeat'
    ])$(id).value = '';
    stopLocator?.();
    stopLocator = undefined;
    $('limits').hidden = true;
    $('locHint').hidden = true;
    $('why').hidden = true;
    $('why').open = false;
    $('whyList').textContent = '';
    fileSource = undefined;
    $('fileChoice').replaceChildren();
    $('save').textContent = 'Save to vault';
    $('filePanel').hidden = $('fileHelp').hidden = true;
    attested = false;
    expiresAt = Infinity;
    clearTimeout(expiry);
    clearInterval(clock);
    $('countdown').hidden = true;
    $('countdown').textContent = '';
    $('notice').textContent = '';
    $('advanced').open = false;
    pending = undefined;
    nonce = undefined;
    $('attest').hidden = true;
    $('controls').hidden = true;
    $('choices').hidden = false;
    $('save').hidden = true;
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
function showControls(watch) {
    $('advanced').open = false;
    $('controls').hidden = false;
    $('choices').hidden = true;
    $('review').hidden = !watch;
    $('save').hidden = !pending;
}
export async function resume() {
    const current = generation;
    try {
        const state = await request('state');
        if (current !== generation || !state?.active) return;
        showControls(true);
        output.textContent = state.ready ? 'Temporary answers ready. Review before they expire.' : 'Watching for submission. Reopen after submitting.';
    } catch  {}
}
async function action(type) {
    const current = type === 'attest' ? generation : reset();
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
        if (reply.google || reply.watching || reply.code === 'pending' || type === 'arm' && reply.ok) showControls(true);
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
                if (record?.armed) showControls(true);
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
            showControls(!!record.armed);
            $('status').textContent = record.armed ? 'Partial preview. Watching until expiry.' : (record.userAttested ? 'Success reported by you.' : 'Attempt only. Delivery unknown.') + ' Save below to keep a copy.';
            expire(record.expires);
        } else if (type === 'attest') {
            await action('read');
        } else output.textContent = type === 'arm' ? 'Watching for 30 seconds. Submit, then reopen here within 2 minutes to review and save.' : 'Cleared.';
    } catch  {
        if (current === generation) {
            reset();
            output.textContent = 'Could not reach the form. Reopen the extension on the original tab.';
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
$('recover').onclick = $('review').onclick;
$('stop').onclick = $('clear').onclick = ()=>void action('clear');
let attested = false, expiresAt = Infinity;
export function reviewed() {
    if (!pending || !pending.fields.length && !selectedFiles().length || Date.now() >= expiresAt) return;
    return {
        snapshot: pending,
        origin,
        userAttested: attested
    };
}
export function discardPreview(saved = false) {
    if (saved && nonce) void request('consume').catch(()=>{});
    reset();
}
