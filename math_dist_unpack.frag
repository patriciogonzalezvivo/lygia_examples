#ifdef GL_ES
precision mediump float;
#endif

uniform vec2    u_resolution;
uniform float   u_time;

// Math utilities that were not yet shown (4x4 grid, left->right, top->bottom):
// row 1: distEuclidean, distManhattan, distChebychev, distMinkowski  (vec2 overloads, distance rings to 3 moving points)
// row 2: same four on vec3 (a third coordinate oscillates)
// row 3: same four on vec4
// row 4: unpack8/16/32/64/128/256 (6 grey bands), hemisphereCosSample (scatter plot, colour = z),
//        quat2mat4 (rotated axis gizmo), jumpFloodCalcIter (bar = iteration index over frames)
#define DIST_MINKOWSKI_P 3.0
#include "lygia/math/const.glsl"
#include "lygia/math/dist.glsl"
#include "lygia/math/unpack.glsl"
#include "lygia/math/hammersley.glsl"
#include "lygia/math/quat/2mat4.glsl"
#include "lygia/morphological/jumpFlood.glsl"
#include "lygia/color/space/hsv2rgb.glsl"

float field(int kind, int dim, vec2 uv, vec2 c, float z) {
    if (dim == 2) {
        if (kind == 0) return distEuclidean(uv, c);
        if (kind == 1) return distManhattan(uv, c);
        if (kind == 2) return distChebychev(uv, c);
        return distMinkowski(uv, c);
    }
    if (dim == 3) {
        vec3 a = vec3(uv, 0.5);
        vec3 b = vec3(c, z);
        if (kind == 0) return distEuclidean(a, b);
        if (kind == 1) return distManhattan(a, b);
        if (kind == 2) return distChebychev(a, b);
        return distMinkowski(a, b);
    }
    vec4 a = vec4(uv, 0.5, 0.5);
    vec4 b = vec4(c, z, 1.0 - z);
    if (kind == 0) return distEuclidean(a, b);
    if (kind == 1) return distManhattan(a, b);
    if (kind == 2) return distChebychev(a, b);
    return distMinkowski(a, b);
}

float segment(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a, ba = b - a;
    return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
}

void main(void) {
    vec2 st = gl_FragCoord.xy / u_resolution.xy;
    vec2 g = st * 4.0;
    vec2 id = floor(g);
    vec2 uv = fract(g);
    int row = 3 - int(id.y);
    int col = int(id.x);
    vec3 color = vec3(0.0);

    if (row < 3) {
        float d = 10.0;
        for (int k = 0; k < 3; k++) {
            float fk = float(k);
            vec2 c = 0.5 + 0.3 * vec2(cos(u_time * 0.7 + fk * 2.1), sin(u_time * 0.9 + fk * 2.1));
            float z = 0.5 + 0.4 * sin(u_time + fk);
            d = min(d, field(col, row + 2, uv, c, z));
        }
        color = hsv2rgb(vec3(0.6 - d * 0.6, 0.7, 0.5 + 0.5 * cos(d * 40.0)));
    }
    else if (col == 0) {
        float band = floor(uv.y * 6.0);
        vec3 v = floor(vec3(uv.x, fract(uv.x * 7.0), fract(uv.x * 3.0)) * 7.0);
        float u = 0.0;
        if (band < 0.5) u = unpack8(v);
        else if (band < 1.5) u = unpack16(v);
        else if (band < 2.5) u = unpack32(v);
        else if (band < 3.5) u = unpack64(v);
        else if (band < 4.5) u = unpack128(v);
        else u = unpack256(v);
        color = vec3(fract(u * 4.0 + band * 0.1) );
    }
    else if (col == 1) {
        color = vec3(0.05);
        const int N = 96;
        for (int i = 0; i < N; i++) {
            vec2 u;
            #if __VERSION__ >= 130
            u = hammersley(uint(i), N);
            #else
            u = fract(vec2(float(i) * 0.61803, float(i) * 0.75488 + 0.3));
            #endif
            vec3 h = hemisphereCosSample(u);
            float m = 1.0 - smoothstep(0.015, 0.03, length(uv - (0.5 + 0.45 * h.xy)));
            color = mix(color, vec3(h.z, 0.5 + 0.5 * h.x, 1.0 - h.z), m);
        }
    }
    else if (col == 2) {
        float a = u_time;
        vec3 ax = normalize(vec3(0.5, 1.0, 0.3));
        mat4 M = quat2mat4(vec4(ax * sin(a * 0.5), cos(a * 0.5)));
        vec2 p = uv - 0.5;
        color = vec3(0.08);
        for (int k = 0; k < 3; k++) {
            vec3 e = vec3(k == 0 ? 1.0 : 0.0, k == 1 ? 1.0 : 0.0, k == 2 ? 1.0 : 0.0);
            vec3 r = (M * vec4(e, 0.0)).xyz;
            float s = 1.0 - smoothstep(0.01, 0.025, segment(p, vec2(0.0), r.xy * 0.4));
            color = mix(color, e * (0.6 + 0.4 * r.z) + 0.2, s);
        }
    }
    else {
        float total = jumpFloodCalcIterTotal(vec2(512.0));
        float frame = floor(u_time * 3.0);
        float bar = floor(uv.x * total);
        float it = jumpFloodCalcIter(total, frame);
        float h = (jumpFloodCalcIter(total, bar) + 1.0) / total;
        color = mix(vec3(0.1), hsv2rgb(vec3(bar / total, 0.7, 0.9)), step(uv.y, h));
        color = mix(color, vec3(1.0), step(abs(bar - it), 0.1) * step(0.9, uv.y));
    }
    color *= step(0.02, min(uv.x, uv.y));
    gl_FragColor = vec4(color, 1.0);
}
