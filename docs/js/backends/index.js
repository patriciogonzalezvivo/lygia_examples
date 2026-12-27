import { webgl2 } from './webgl2.js';
import { webgpu } from './webgpu.js';

export const backends = [webgl2, webgpu];
export const getBackend = (id) => backends.find((b) => b.id === id) || webgl2;
