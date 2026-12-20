export function capture(mode = 'manual', selection = -1, exactRoot, ticket, site, formId, deadline) {
    const blocked = /password|passcode|passphrase|verification[ _-]*code|auth[ _-]*code|security[ _-]*answer|recovery[ _-]*(code|key|phrase)|upi[ _-]*pin|mpin|secret|token|otp|\bpin\b|cvv|cvc|card|credit|debit|bank|account|routing|iban|aadhaar|aadhar|ssn|social.security|passport|tax.id|\bpan\b|security.code|medical|health|one.time|credential|authentication|salary|income/i;
    const secretValue = /(?:\d[ -]?){12,19}|\b\d{3}-\d{2}-\d{4}\b|\b[A-Z]{5}\d{4}[A-Z]\b/i;
    function question(el) {
        const item = el.closest('[role="listitem"]');
        return item?.querySelector('[role="heading"]')?.textContent?.trim() || '';
    }
    function references(el) {
        return (el?.getAttribute('aria-labelledby') || '').split(/\s+/).map((id)=>document.getElementById(id)?.textContent || '').join(' ').trim();
    }
    function nativeControls(root, selector) {
        if (typeof HTMLFormElement !== 'undefined' && root instanceof HTMLFormElement) {
            const controls = Object.getOwnPropertyDescriptor(HTMLFormElement.prototype, 'elements')?.get?.call(root);
            if (controls) return Array.from(controls).filter((el)=>el.matches(selector));
        }
        return Array.from(root.querySelectorAll(selector));
    }
    function privateGroup(el) {
        for(let parent = el.parentElement; parent; parent = parent.parentElement){
            if (!parent.matches('fieldset,[role=group],[role=radiogroup],[role=listitem],[role=listbox]')) continue;
            const title = parent.querySelector(':scope > legend,:scope > [role=heading]')?.textContent;
            const context = [
                title,
                parent.getAttribute('aria-label'),
                references(parent)
            ].join(' ');
            if (blocked.test(context) || secretValue.test(context)) return true;
        }
        return false;
    }
    const positions = [];
    const nodes = new Map();
    function read(root) {
        const fields = [];
        let excluded = 0, position = 0;
        const skips = [];
        let current;
        function remember() {
            if (mode === 'manual' && ticket) nodes.set(position, new WeakRef(current));
        }
        function skip(reason) {
            excluded++;
            if (skips.length < 100) {
                remember();
                skips.push({
                    position,
                    reason
                });
            }
        }
        const controls = nativeControls(root, 'input,textarea,select');
        for (const el of controls){
            position++;
            current = el;
            if (fields.length >= 100) break;
            if (el.matches(':disabled') || el.closest('[inert],[aria-hidden="true"],[aria-disabled="true"]') || !el.getClientRects().length || getComputedStyle(el).visibility !== 'visible') continue;
            if (el instanceof HTMLInputElement && ![
                'text',
                'email',
                'tel',
                'url',
                'number',
                'date',
                'time',
                'radio',
                'checkbox'
            ].includes(el.type)) {
                skip(el.type === 'file' ? 'file' : el.type === 'password' ? 'password' : 'unsupported');
                continue;
            }
            if (el instanceof HTMLInputElement && [
                'radio',
                'checkbox'
            ].includes(el.type) && !el.checked) continue;
            const referenced = references(el);
            const group = el.closest('fieldset,[role="group"],[role="radiogroup"], [role="listitem"]');
            const context = question(el) || group?.querySelector('legend,[role="heading"]')?.textContent || group?.getAttribute('aria-label') || references(group) || '';
            const label = [
                context,
                Array.from(el.labels ?? []).map((x)=>x.textContent ?? '').join(' ').trim() || el.getAttribute('aria-label') || referenced
            ].filter(Boolean).join(' — ');
            if (!label || privateGroup(el) || secretValue.test(label) || blocked.test([
                label,
                el.getAttribute('aria-label'),
                el.name,
                el.id,
                el.autocomplete,
                el.getAttribute('placeholder'),
                referenced,
                references(group),
                group?.getAttribute('aria-label')
            ].join(' ')) || /(?:^|\s)(cc-|new-password|current-password|one-time-code)/i.test(el.autocomplete)) {
                skip(!label ? 'unlabeled' : 'private');
                continue;
            }
            const value = el instanceof HTMLSelectElement ? Array.from(el.selectedOptions).map((x)=>x.textContent ?? '').join(', ') : el.value;
            if (!value) continue;
            if (secretValue.test(value)) {
                skip('pattern');
                continue;
            }
            remember();
            positions.push(position);
            fields.push({
                label: label.slice(0, 200),
                value: value.slice(0, 4000)
            });
        }
        for (const el of root.querySelectorAll('[role="radio"][aria-checked="true"],[role="checkbox"][aria-checked="true"],[role="listbox"] [role="option"][aria-selected="true"]')){
            position++;
            current = el;
            const control = el.closest('[role="listbox"]') || el;
            current = control;
            if (el.matches('input,option') || el.closest('[aria-hidden="true"],[aria-disabled="true"]')) continue;
            if (fields.length >= 100 || !control.getClientRects().length || getComputedStyle(control).visibility !== 'visible' || el.getAttribute('aria-disabled') === 'true') continue;
            const group = el.closest('[role="radiogroup"],[role="group"],[role="listitem"]');
            const label = question(el) || control.getAttribute('aria-labelledby')?.split(/\s+/).map((id)=>document.getElementById(id)?.textContent).join(' ').trim() || group?.getAttribute('aria-label') || group?.querySelector('[role="heading"]')?.textContent || references(group) || '';
            const value = el.getAttribute('aria-label') || el.textContent || '';
            if (!label || !value || privateGroup(el) || secretValue.test(label + ' ' + value) || blocked.test([
                label,
                value,
                references(group),
                references(control),
                group?.getAttribute('aria-label'),
                control.getAttribute('aria-label')
            ].join(' ')) || /\b(?:\d[ -]?){12,19}\b/.test(value)) {
                skip(!label ? 'unlabeled' : !value ? 'empty' : 'private');
                continue;
            }
            remember();
            positions.push(position);
            fields.push({
                label: label.slice(0, 200),
                value: value.slice(0, 4000)
            });
        }
        return {
            fields,
            status: 'preview',
            excluded,
            skips
        };
    }
    const roots = Array.from(document.querySelectorAll('form,[role="form"]')).filter((r)=>!r.parentElement?.closest('form,[role="form"]'));
    if (mode === 'manual') {
        if (exactRoot) return read(exactRoot);
        if (roots.length > 1 && (selection < 0 || selection >= roots.length)) return {
            fields: [],
            status: 'preview',
            excluded: 0,
            candidates: roots.map((r, i)=>`Form ${i + 1}: ${(r.getAttribute('aria-label') || r.querySelector('h1,h2,legend')?.textContent || '').slice(0, 100)}`)
        };
        const root = roots[selection >= 0 ? selection : 0] || document;
        const snapshot = read(root);
        if (!ticket) return snapshot;
        let fileCount = 0;
        const files = [];
        const ids = globalThis.__sisFileIds ??= new WeakMap();
        for (const input of nativeControls(root, 'input[type=file]')){
            if (input.disabled || input.matches?.(':disabled') || input.webkitdirectory || input.closest?.('[inert]') || privateGroup(input)) continue;
            for (const file of Array.from(input.files ?? [])){
                fileCount++;
                if (files.length >= 100) continue;
                const id = ids.get(file) ?? crypto.randomUUID();
                ids.set(file, id);
                files.push({
                    id,
                    name: file.name,
                    size: file.size
                });
            }
        }
        const world = globalThis;
        world.__sisPreview?.clear?.();
        world.__sisPreview = {
            ticket,
            nodes,
            sequence: 0
        };
        return {
            ...snapshot,
            files,
            fileCount,
            positions
        };
    }
    if (ticket) {
        if (location.origin !== site) return false;
        const runtime = globalThis.chrome.runtime;
        const currentForm = ()=>location.origin === 'https://docs.google.com' && location.pathname.match(/^\/forms\/(?:u\/\d+\/)?d\/(e\/[\w-]+|[\w-]+)\/(?:viewform|formResponse)\/?$/)?.[1];
        if (formId && currentForm() !== formId) return false;
        const click = (event)=>{
            if (deadline && Date.now() >= deadline) {
                stop();
                return;
            }
            if (!event.isTrusted || !(event.target instanceof Element) || currentForm() !== formId) return;
            const button = event.target.closest('[role="button"],button');
            if (!button || button.matches('[aria-disabled="true"],:disabled')) return;
            const text = (button.getAttribute('aria-label') || button.textContent || '').trim().toLowerCase();
            if (text !== 'next' && text !== 'submit') return;
            const form = button.closest('form');
            if (!form || !form.querySelector('[role="listitem"]')) return;
            const snapshot = read(form);
            const section = Array.from(form.querySelectorAll('[role="listitem"]')).slice(0, 100).map((item)=>item.getAttribute('data-item-id') || item.querySelector('[role="heading"]')?.textContent?.trim().slice(0, 150) || '');
            const pageKey = section.some(Boolean) ? JSON.stringify(section) : '';
            if (text === 'submit') {
                snapshot.status = 'attempted';
                stop();
            }
            void runtime.sendMessage({
                type: 'step',
                nonce: ticket,
                snapshot,
                pageKey
            }).catch(()=>{});
        };
        const stop = ()=>{
            if (formId) document.removeEventListener('click', click, true);
            clearTimeout(timer);
            document.removeEventListener('submit', submit, true);
            window.removeEventListener('pagehide', stop);
        };
        const submit = (event)=>{
            if (deadline && Date.now() >= deadline) {
                stop();
                return;
            }
            if (!event.isTrusted || !(event.target instanceof HTMLFormElement)) return;
            stop();
            const snapshot = read(event.target);
            snapshot.status = 'attempted';
            void runtime.sendMessage({
                type: 'attempt',
                nonce: ticket,
                snapshot
            }).catch(()=>{});
        };
        const timer = setTimeout(stop, formId ? Math.max(0, (deadline ?? Date.now() + 120000) - Date.now()) : 30000);
        window.addEventListener('pagehide', stop, {
            once: true
        });
        if (formId) document.addEventListener('click', click, true);
        else document.addEventListener('submit', submit, true);
        return true;
    }
    return new Promise((resolve)=>{
        const finish = (result)=>{
            clearTimeout(timer);
            document.removeEventListener('submit', onSubmit, true);
            resolve(result);
        };
        const onSubmit = (event)=>{
            if (!event.isTrusted || !(event.target instanceof HTMLFormElement)) return;
            const result = read(event.target);
            result.status = 'attempted';
            finish(result);
        };
        const timer = setTimeout(()=>finish(null), 30000);
        document.addEventListener('submit', onSubmit, true);
    });
}
