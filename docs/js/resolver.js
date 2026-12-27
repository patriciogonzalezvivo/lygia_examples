// Resolves `#include "lygia/..."` on the client by asking a LYGIA server (default https://lygia.xyz).
// The server returns each file with its own dependencies already inlined, so one request per include line is enough.
// glslViewer's WASM ships its own bundled LYGIA; resolving here guarantees we test the published (or any other) LYGIA instead.
const INCLUDE = /^\s*#include\s+"lygia\/([^"]+)"\s*(?:\/\/.*)?$/;

export class LygiaResolver {
    // lygia.xyz allows ~100 requests per minute: stay under it (perMinute) and back off on 429
    constructor({ base = 'https://lygia.xyz', concurrency = 4, retries = 6, perMinute = 80 } = {}) {
        this.perMinute = perMinute;
        this.sent = [];              // timestamps of recent requests
        this.base = base.replace(/\/+$/, '');
        this.retries = retries;
        this.cache = new Map();      // path -> Promise<{text, status}>
        this.active = 0;
        this.limit = concurrency;
        this.waiting = [];
        this.stats = { requests: 0, hits: 0, retried: 0, failed: 0 };
    }

    async _slot() {
        if (this.active >= this.limit) await new Promise((r) => this.waiting.push(r));
        this.active++;
        for (;;) {
            const now = Date.now();
            this.sent = this.sent.filter((t) => now - t < 60000);
            if (this.sent.length < this.perMinute) { this.sent.push(now); return; }
            await new Promise((r) => setTimeout(r, this.sent[0] + 60000 - now + 50));
        }
    }
    _release() {
        this.active--;
        const next = this.waiting.shift();
        if (next) next();
    }

    async _fetch(path) {
        const url = this.base + '/' + path;
        let delay = 1000;
        for (let attempt = 0; ; attempt++) {
            await this._slot();
            let res = null, err = null;
            try {
                this.stats.requests++;
                res = await fetch(url);
            } catch (e) { err = e; } finally { this._release(); }

            if (res && res.ok) return { text: await res.text(), status: res.status };
            const transient = err || res.status === 429 || res.status >= 500;
            if (!transient || attempt >= this.retries) {
                this.stats.failed++;
                return { text: null, status: res ? res.status : 0, error: err ? String(err) : 'HTTP ' + res.status };
            }
            this.stats.retried++;
            // Retry-After is not exposed through CORS, so a 429 waits for the rate window to slide
            const retryAfter = res && +res.headers.get('Retry-After');
            const wait = retryAfter ? retryAfter * 1000 : (res && res.status === 429 ? 15000 : delay);
            await new Promise((r) => setTimeout(r, wait));
            delay *= 2;
        }
    }

    include(path) {
        if (this.cache.has(path)) { this.stats.hits++; return this.cache.get(path); }
        const p = this._fetch(path);
        this.cache.set(path, p);
        return p;
    }

    // Returns { source, includes: [{path, status, bytes, error?}], errors: [string] }
    async resolve(source) {
        const lines = source.split(/\r?\n/);
        const jobs = lines.map((l) => { const m = INCLUDE.exec(l); return m ? this.include(m[1]) : null; });
        const out = [], includes = [], errors = [];
        for (let i = 0; i < lines.length; i++) {
            if (!jobs[i]) { out.push(lines[i]); continue; }
            const path = INCLUDE.exec(lines[i])[1];
            const r = await jobs[i];
            includes.push({ path, status: r.status, bytes: r.text ? r.text.length : 0, error: r.error });
            if (r.text == null) {
                errors.push(`cannot resolve lygia/${path} (${r.error})`);
                out.push(lines[i]);
            } else out.push(r.text);
        }
        return { source: out.join('\n'), includes, errors };
    }
}
