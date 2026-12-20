// Session-only deduplication; no hashes or responses persisted.
export class Consent {
    seen = new Set();
    mode = 'ask';
    trustedOrigin = '';
    accept(s, origin, approved) {
        if (!s.fields.length || s.candidates?.length)
            return false;
        if (!approved && !(this.mode === 'auto' && origin === this.trustedOrigin && origin.startsWith('https://') && s.status === 'confirmed'))
            return false;
        const key = JSON.stringify([origin, s.status, s.fields]);
        if (this.seen.has(key))
            return false;
        if (this.seen.size >= 20)
            this.seen.clear();
        this.seen.add(key);
        return true;
    }
    clear() { this.seen.clear(); this.trustedOrigin = ''; }
}
