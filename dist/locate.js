export function locate(ticket, sequence, position) {
    const state = globalThis.__sisPreview;
    if (!state || state.ticket !== ticket || sequence <= state.sequence) return false;
    state.sequence = sequence;
    state.clear?.();
    if (!position) return true;
    const input = state.nodes.get(position)?.deref();
    if (!input?.isConnected || input.ownerDocument !== document) return false;
    let target = input;
    const visible = (el)=>{
        const r = el.getBoundingClientRect(), css = getComputedStyle(el);
        return r.width > 4 && r.height > 4 && css.opacity !== '0' && css.visibility === 'visible';
    };
    if (input.matches('input[type=file]') || !visible(input)) {
        const label = Array.from(input.labels || []).find(visible);
        let parent = input.parentElement;
        if (label) target = label;
        else if (!visible(input)) {
            while(parent && !visible(parent))parent = parent.parentElement;
            if (!parent || parent.matches('form,body,html') || parent.querySelectorAll('input,textarea,select').length !== 1) return false;
            target = parent;
        }
    }
    const rect = target.getBoundingClientRect();
    if (rect.top < 40 || rect.bottom > innerHeight - 16 || rect.left < 0 || rect.right > innerWidth) target.scrollIntoView({
        block: 'center',
        inline: 'nearest',
        behavior: 'instant'
    });
    const mark = document.createElement('div');
    mark.setAttribute('aria-hidden', 'true');
    mark.style.cssText = 'all:initial!important;position:fixed!important;pointer-events:none!important;z-index:2147483647!important;box-sizing:border-box!important;border:3px solid #08764f!important;box-shadow:0 0 0 2px #c2ff76!important;border-radius:7px!important;background:#abfa5920!important';
    const badge = document.createElement('span');
    badge.textContent = 'Field ' + position;
    badge.style.cssText = 'all:initial;position:absolute;left:-3px;white-space:nowrap;background:#07553a;color:white;font:600 13px system-ui;padding:4px 9px;border-radius:5px;pointer-events:none';
    mark.append(badge);
    document.documentElement.append(mark);
    const paint = ()=>{
        if (!input.isConnected || !target.isConnected) {
            state.clear?.();
            return;
        }
        const r = target.getBoundingClientRect();
        for (const [name, n] of Object.entries({
            top: r.top - 4,
            left: r.left - 4,
            width: r.width + 8,
            height: r.height + 8
        }))mark.style.setProperty(name, n + 'px', 'important');
        badge.style.top = r.top > 36 ? '-29px' : r.height + 8 + 'px';
    };
    const timer = setTimeout(()=>state.clear?.(), 4500);
    state.clear = ()=>{
        clearTimeout(timer);
        window.removeEventListener('scroll', paint, true);
        window.removeEventListener('resize', paint);
        window.removeEventListener('pagehide', state.clear);
        mark.remove();
        state.clear = undefined;
    };
    window.addEventListener('scroll', paint, true);
    window.addEventListener('resize', paint);
    window.addEventListener('pagehide', state.clear);
    paint();
    return true;
}
