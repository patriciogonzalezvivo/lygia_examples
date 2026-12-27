// Placeholder for the future WebGPU backend (WGSL / WESL). Not wired yet: it only documents the extension point.
//
// To add it:
//   1. add `language: 'wgsl' | 'wesl'` examples to data/examples.json (scripts/build_site.py)
//   2. implement run(job, opts) / mount(parent, job, opts) following the contract in webgl2.js
//      (e.g. runner/webgpu.html using navigator.gpu, or the WESL tooling `wesl` npm package for linking)
//   3. replace `unavailable` with a real check and register it in js/backends/index.js
export const webgpu = {
    id: 'webgpu',
    label: 'WebGPU (WGSL/WESL) — coming soon',
    languages: ['wgsl', 'wesl'],
    available: () => false,
    async run() { return { ok: false, problems: ['WebGPU backend not implemented yet'], stage: 'unavailable' }; },
    async mount() { throw new Error('WebGPU backend not implemented yet'); },
};
