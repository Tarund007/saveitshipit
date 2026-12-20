const reasons = {
    password: 'Password field · never copied',
    file: 'File upload · separate from answers. A file is included only if selected or attached.',
    unsupported: 'Unsupported input type',
    unlabeled: 'No readable question label',
    private: 'Potentially sensitive field · skipped for privacy',
    pattern: 'Answer matched a sensitive data pattern',
    empty: 'Selected option has no readable value'
};
export function cleanSkips(input, total, section) {
    if (!Array.isArray(input)) return [];
    return input.slice(0, Math.min(100, total)).filter((x)=>x && Number.isSafeInteger(x.position) && x.position > 0 && typeof x.reason === 'string' && Object.prototype.hasOwnProperty.call(reasons, x.reason)).map(({ position, reason })=>({
            position,
            reason,
            ...section ? {
                section
            } : {}
        }));
}
export function explain(s) {
    const rows = (s.skips || []).map((x)=>(x.section ? 'Section ' + x.section + ' · ' : '') + 'Field ' + x.position + ' — ' + reasons[x.reason]);
    if (!rows.length) return 'Details were not recorded for this copy.';
    if (rows.length < s.excluded) rows.push(s.excluded - rows.length + ' additional exclusions without details.');
    return rows.join('\n\n');
}
