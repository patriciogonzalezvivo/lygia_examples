#ifdef GL_ES
precision mediump float;
#endif

uniform vec2    u_resolution;
uniform float   u_time;

// Easing curves that were not yet shown (4x4 grid): backInOut, bounceInOut, circularInOut, cubicInOut,
// elasticInOut, exponentialInOut, linearInOut, quadraticInOut, quarticInOut, quinticIn, quinticInOut,
// quinticOut, sineInOut. Each cell plots y = f(x) and a ball moving with fract(u_time).
#include "lygia/animation/easing/backInOut.glsl"
#include "lygia/animation/easing/bounceInOut.glsl"
#include "lygia/animation/easing/circularInOut.glsl"
#include "lygia/animation/easing/cubicInOut.glsl"
#include "lygia/animation/easing/elasticInOut.glsl"
#include "lygia/animation/easing/exponentialInOut.glsl"
#include "lygia/animation/easing/linearInOut.glsl"
#include "lygia/animation/easing/quadraticInOut.glsl"
#include "lygia/animation/easing/quarticInOut.glsl"
#include "lygia/animation/easing/quinticIn.glsl"
#include "lygia/animation/easing/quinticInOut.glsl"
#include "lygia/animation/easing/quinticOut.glsl"
#include "lygia/animation/easing/sineInOut.glsl"
#include "lygia/color/space/hsv2rgb.glsl"

float ease(int i, float t) {
    if (i == 0) return backInOut(t);
    if (i == 1) return bounceInOut(t);
    if (i == 2) return circularInOut(t);
    if (i == 3) return cubicInOut(t);
    if (i == 4) return elasticInOut(t);
    if (i == 5) return exponentialInOut(t);
    if (i == 6) return linearInOut(t);
    if (i == 7) return quadraticInOut(t);
    if (i == 8) return quarticInOut(t);
    if (i == 9) return quinticIn(t);
    if (i == 10) return quinticInOut(t);
    if (i == 11) return quinticOut(t);
    return sineInOut(t);
}

void main(void) {
    vec2 st = gl_FragCoord.xy / u_resolution.xy;
    vec2 g = st * 4.0;
    vec2 id = floor(g);
    vec2 uv = fract(g);
    int i = int(id.x) + 4 * (3 - int(id.y));
    if (i > 12) { gl_FragColor = vec4(vec3(0.08), 1.0); return; }

    // plot area with margin so overshooting curves (back, elastic) stay visible
    vec2 p = (uv - 0.5) * 1.6 + 0.5;
    float f = ease(i, clamp(p.x, 0.0, 1.0));
    vec3 hue = hsv2rgb(vec3(float(i) / 13.0, 0.7, 1.0));

    vec3 color = vec3(0.08);
    color += 0.12 * step(abs(p.y), 0.01) + 0.12 * step(abs(p.y - 1.0), 0.01);
    float line = 1.0 - smoothstep(0.012, 0.03, abs(p.y - f));
    color = mix(color, hue, line * step(0.0, p.x) * step(p.x, 1.0));

    float t = fract(u_time * 0.5);
    float ball = 1.0 - smoothstep(0.03, 0.04, length(p - vec2(t, ease(i, t))));
    color = mix(color, vec3(1.0), ball);
    color *= step(0.03, min(uv.x, uv.y)) * step(max(uv.x, uv.y), 0.97) * 0.9 + 0.1;
    gl_FragColor = vec4(color, 1.0);
}
