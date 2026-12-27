#version 120

#ifdef GL_ES
precision mediump float;
#endif

uniform vec2        u_resolution;
uniform float       u_time;

// Scalar math functions plotted as curves y = f(x), one per panel:
// aamirror, adaptiveThreshold, atan2, fcos, frac, highPass, inside, lengthSq,
// lerp, mmix, pack, unpack, pow3, pow7, round, select, smootherstep, within
// (everything is also pulled in through lygia/math.glsl)

// pow7.glsl and quat/sub.glsl have their own include guards now: no #undef needed
#include "lygia/math.glsl"
#include "lygia/math/aamirror.glsl"
#include "lygia/math/adaptiveThreshold.glsl"
#include "lygia/math/atan2.glsl"
#include "lygia/math/fcos.glsl"
#include "lygia/math/frac.glsl"
#include "lygia/math/highPass.glsl"
#include "lygia/math/inside.glsl"
#include "lygia/math/lengthSq.glsl"
#include "lygia/math/lerp.glsl"
#include "lygia/math/mmix.glsl"
#include "lygia/math/pack.glsl"
#include "lygia/math/unpack.glsl"
#include "lygia/math/pow3.glsl"
#include "lygia/math/pow7.glsl"
#include "lygia/math/round.glsl"
#include "lygia/math/select.glsl"
#include "lygia/math/smootherstep.glsl"
#include "lygia/math/within.glsl"

const float NONE = -10.0;

// Returns up to 4 curves (NONE = unused channel)
vec4 curves(float i, float x) {
    vec4 r = vec4(NONE);
    if (i < 0.5)       r.x = aamirror(x * 4.0);
    else if (i < 1.5) {
        float v = 0.5 + 0.5 * sin(x * 18.0);
        r.x = 0.5 * adaptiveThreshold(v, 0.5, 0.2);
        r.y = 0.5 + 0.5 * adaptiveThreshold(v, 0.5);
        r.z = v;
    }
    else if (i < 2.5) r.x = atan2(sin(x * TAU), cos(x * TAU)) / TAU;
    else if (i < 3.5) r.x = 0.5 + 0.5 * fcos(x * x * 120.0);
    else if (i < 4.5) r.x = frac(x * 3.0);
    else if (i < 5.5) { r.x = highPass(x, 0.5); r.y = highPass(x, 0.2); }
    else if (i < 6.5) r.x = inside(x, 0.3, 0.7) ? 1.0 : 0.0;
    else if (i < 7.5) { r.x = lengthSq(vec2(x - 0.5, 0.0)) * 4.0; r.y = lengthSq(vec3(x - 0.5, x - 0.5, 0.0)) * 2.0; r.z = lengthSq(vec4(x - 0.5)); }
    else if (i < 8.5) r.x = lerp(0.1, 0.9, x);
    else if (i < 9.5) { r.x = mmix(0.1, 0.9, 0.2, x); r.y = mmix(0.1, 0.9, 0.2, 0.8, x); }
    else if (i < 10.5) r = pack(x);
    else if (i < 11.5) {
        vec4 p = pack(x);
        r.x = unpack(p);
        r.y = unpack(p.xyz) * 8.0;
        r.z = unpack(vec3(x), 4.0) * 0.76;
    }
    else if (i < 12.5) { r.x = pow3(x * 2.0 - 1.0) * 0.5 + 0.5; r.y = pow3(vec2(x)).x; }
    else if (i < 13.5) { r.x = pow7(x * 2.0 - 1.0) * 0.5 + 0.5; r.y = pow7(vec3(x)).x; }
    else if (i < 14.5) r.x = round(x * 4.0) / 4.0;
    else if (i < 15.5) { r.x = select(x, 1.0 - x, x < 0.5); r.y = select(vec2(0.2), vec2(0.8), x > 0.7).x; r.z = float(select(0, 1, x > 0.3)) * 0.1; }
    else if (i < 16.5) { r.x = smootherstep(0.2, 0.8, x); r.y = smoothstep(0.2, 0.8, x); }
    else if (i < 17.5) { r.x = within(x, 0.25, 0.6); r.y = 0.5 * within(vec2(x, x), vec2(0.4), vec2(0.8)); }
    return r;
}

// Gradient panels (mmix / lerp / pack as colours)
vec3 ramp(float i, float x) {
    if (i < 18.5) return mmix(vec3(1.0, 0.0, 0.2), vec3(1.0, 0.9, 0.0), vec3(0.0, 0.5, 1.0), vec3(0.1, 0.0, 0.3), x);
    return pack(x).rgb;
}

void main(void) {
    vec2 st = gl_FragCoord.xy / u_resolution.xy;
    vec2 grid = vec2(5.0, 4.0);
    vec2 g = st * grid;
    vec2 uv = fract(g);
    float row = grid.y - 1.0 - floor(g.y);
    float i = row * grid.x + floor(g.x);

    vec3 color = vec3(0.08);
    vec2 p = (uv - 0.08) / 0.84;
    bool in_panel = inside(p, vec2(0.0), vec2(1.0));

    if (in_panel) {
        color = vec3(0.12);
        if (i > 17.5) {
            color = ramp(i, p.x);
        }
        else {
            // inside() as a tint: band in x between 0.3-0.7 and y 0.0-1.0
            if (inside(p, vec4(0.3, 0.0, 0.7, 1.0)) && i > 5.5 && i < 6.5) color = vec3(0.25, 0.15, 0.2);
            color += 0.1 * (1.0 - smoothstep(0.0, 0.01, abs(p.y - 0.5))) ;
            vec4 c = curves(i, p.x);
            float px = 1.5 / u_resolution.y * grid.y / 0.84;
            vec3 cols[4];
            cols[0] = vec3(1.0, 0.45, 0.1);
            cols[1] = vec3(0.2, 0.8, 1.0);
            cols[2] = vec3(0.6, 1.0, 0.3);
            cols[3] = vec3(1.0, 1.0, 1.0);
            for (int k = 0; k < 4; k++) {
                float v = c[k];
                float slope = length(vec2(dFdx(v), dFdy(v))) / max(length(vec2(dFdx(p.x), dFdy(p.x))), 1e-6);
                if (v > NONE + 1.0) {
                    // vertical distance scaled by the slope so steep curves (aamirror) stay continuous
                    float d = abs(p.y - v) / sqrt(1.0 + min(slope * slope, 400.0));
                    color = mix(color, cols[k], 1.0 - smoothstep(px, px * 2.0, d));
                }
            }
        }
    }
    gl_FragColor = vec4(color, 1.0);
}
