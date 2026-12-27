// Small helpers shared by the pages: header, element builder, status badge.
export function h(tag, attrs = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
        if (k === 'class') el.className = v;
        else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
        else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid != null) el.append(kid.nodeType ? kid : document.createTextNode(kid));
    return el;
}

export function header(active) {
    const link = (href, id, label) => h('a', { href, class: active === id ? 'on' : '' }, label);
    document.body.prepend(h('header', { class: 'top' },
        h('h1', {}, 'LYGIA examples'),
        h('nav', {}, link('index.html', 'gallery', 'Gallery'), link('test.html', 'test', 'Test all')),
        h('span', { class: 'grow' }),
        h('a', { href: 'https://lygia.xyz' }, 'lygia.xyz'),
        h('a', { href: 'https://github.com/patriciogonzalezvivo/lygia_examples' }, 'GitHub')));
}

// status from a Result: 'ok' | 'warn' | 'fail' | 'skip' (the browser could not give us a GL context: not a shader problem)
export function statusOf(r) {
    if (!r) return null;
    if (r.skipped) return 'skip';
    if (!r.ok) return 'fail';
    return (r.warnings > 0 || (r.problems && r.problems.length)) ? 'warn' : 'ok';
}

export function badge(status) {
    if (!status) return null;
    return h('span', { class: 'badge ' + status }, { ok: 'pass', warn: 'warn', skip: 'skipped' }[status] || 'fail');
}

// Collapses variable parts so equal driver errors group together.
export function normalizeMessage(m) {
    return String(m).replace(/\b\d+(\.\d+)?\b/g, 'N').replace(/'[^']{0,40}'/g, "'…'").replace(/\s+/g, ' ').trim().slice(0, 160);
}
