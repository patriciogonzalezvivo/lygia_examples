// draw + sdf extras (3x3 panels)
// Row 1 (bottom): tri (fill / stroke) | hex (fill / stroke) | flip (animated pct on tri, hex)
// Row 2: bridge (on a hex sdf) | opElongate 2D (circle -> capsule) | opElongate 3D (sphere -> capsule, ray-marched)
// Row 3 (top): opExtrude (tri, ray-marched) | opExtrude (hex, ray-marched) | bridge + flip on a gradient
#ifdef GL_ES
precision mediump float;
#endif

uniform vec2        u_resolution;
uniform float       u_time;

#include "lygia/draw/tri.glsl"
#include "lygia/draw/hex.glsl"
#include "lygia/draw/flip.glsl"
#include "lygia/draw/bridge.glsl"
#include "lygia/draw/fill.glsl"
#include "lygia/sdf/opElongate.glsl"
#include "lygia/sdf/opExtrude.glsl"
#include "lygia/sdf/sphereSDF.glsl"
#include "lygia/sdf/triSDF.glsl"
#include "lygia/sdf/hexSDF.glsl"
#include "lygia/space/lookAt.glsl"
#include "lygia/color/palette/heatmap.glsl"

float map(vec3 p, int mode) {
    if (mode == 0) {
        float s = triSDF(p.xy * 0.4 + 0.5) - 0.9;
        return opExtrude(p, s * 0.2, 0.3);
    }
    else if (mode == 1) {
        float s = hexSDF(p.xy * 0.5 + 0.5) - 0.7;
        return opExtrude(p, s * 0.7, 0.3 + 0.2 * sin(u_time));
    }
    else {
        vec4 e = opElongate(p, vec3(0.0, 0.35 + 0.2 * sin(u_time), 0.0));
        return sphereSDF(e.xyz, 0.4) + e.w;
    }
}

vec3 march(vec2 uv, int mode) {
    float a = u_time * 0.6;
    vec3 ro = vec3(sin(a) * 2.6, 1.4, cos(a) * 2.6);
    vec3 rd = lookAt(-ro) * normalize(vec3((uv - 0.5) * 1.6, 1.0));
    float t = 0.0;
    float hit = 0.0;
    for (int i = 0; i < 64; i++) {
        float d = map(ro + rd * t, mode);
        if (d < 0.002) { hit = 1.0; break; }
        t += d;
        if (t > 8.0) break;
    }
    vec3 bg = vec3(0.1, 0.12, 0.16) + 0.15 * uv.y;
    if (hit < 0.5) return bg;
    vec3 p = ro + rd * t;
    vec2 e = vec2(0.003, 0.0);
    vec3 n = normalize(vec3(map(p + e.xyy, mode) - map(p - e.xyy, mode),
                            map(p + e.yxy, mode) - map(p - e.yxy, mode),
                            map(p + e.yyx, mode) - map(p - e.yyx, mode)));
    vec3 l = normalize(vec3(0.5, 0.8, 0.3));
    float dif = max(dot(n, l), 0.0);
    return vec3(0.9, 0.6, 0.3) * (0.2 + 0.8 * dif) + n * 0.15;
}

void main (void) {
    vec2 st = gl_FragCoord.xy / u_resolution;
    vec2 cell = floor(st * 3.0);
    vec2 uv = fract(st * 3.0);
    float idx = cell.x + cell.y * 3.0;
    float pct = 0.5 + 0.5 * sin(u_time);
    vec3 color = vec3(0.0);

    if (idx < 0.5) {
        float f = tri(uv, 0.9);
        float s = tri(uv, 1.4, 0.08);
        color = vec3(0.9, 0.5, 0.2) * f + vec3(0.2, 0.8, 1.0) * s;
    }
    else if (idx < 1.5) {
        float f = hex(uv, 0.5);
        float s = hex(uv, 0.8, 0.06);
        color = vec3(0.4, 0.9, 0.5) * f + vec3(1.0, 0.4, 0.8) * s;
    }
    else if (idx < 2.5) {
        // flip on float / vec3 / vec4
        float f = hex(uv, 0.55);
        float a = flip(f, pct);
        vec3 b = flip(vec3(f, 0.2, 0.5), pct);
        vec4 c = flip(vec4(b, 1.0), 0.0);
        color = (uv.y < 0.5) ? vec3(a) : c.rgb;
    }
    else if (idx < 3.5) {
        // bridge: carve a gap in the colour around an sdf contour and stroke it
        float d = hexSDF(uv);
        vec3 c = vec3(0.2, 0.5, 0.9) * (1.0 - uv.y);
        color = bridge(c, d, 0.6, 0.06 + 0.04 * sin(u_time * 2.0));
        float f = bridge(0.5, d, 0.35, 0.03);
        color += vec3(f * 0.6) * step(0.5, uv.y) * 0.0;
    }
    else if (idx < 4.5) {
        // opElongate in 2D: circle sdf stretched into a capsule
        vec2 p = uv * 2.0 - 1.0;
        vec2 h = vec2(0.45 * pct, 0.0);
        float d = length(opElongate(p, h)) - 0.35;
        color = heatmap(1.0 - saturate(d * 1.5 + 0.2)) * (0.5 + 0.5 * cos(d * 40.0));
        color = mix(color, vec3(1.0), 1.0 - step(0.02, abs(d)));
    }
    else if (idx < 5.5) {
        color = march(uv, 2);
    }
    else if (idx < 6.5) {
        color = march(uv, 0);
    }
    else if (idx < 7.5) {
        color = march(uv, 1);
    }
    else {
        // bridge on vec2 / vec4 plus flip over a radial gradient
        float d = length(uv - 0.5) * 2.0;
        vec2 c2 = bridge(vec2(uv.x, 0.3), d, 0.6, 0.05);
        vec4 c4 = bridge(vec4(0.1, 0.2, 0.4, 1.0), d, 0.9, 0.05);
        vec3 g = (uv.y < 0.5) ? vec3(c2, 0.2) : c4.rgb;
        color = flip(g, step(0.5, fract(u_time * 0.5)));
    }

    color *= step(0.01, min(uv.x, uv.y));
    gl_FragColor = vec4(color, 1.0);
}
