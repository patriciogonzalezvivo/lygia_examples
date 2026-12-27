#ifdef GL_ES
precision mediump float;
#endif

uniform vec2    u_resolution;
uniform float   u_time;

// HDR ramp (x: exposure 2^-3 .. 2^5, rows: colour ramp) through every tone-mapper, one stripe each
// (top->bottom): untouched (clamped), tonemapACES, tonemapDebug, tonemapFilmic, tonemapReinhard,
// tonemapReinhardJodie, tonemapUncharted (vec3 + vec4), tonemapUncharted2 (vec3 + vec4, and the
// uncharted2Tonemap curve helper drawn as a white line over the last stripe).
#include "lygia/color/tonemap/aces.glsl"
#include "lygia/color/tonemap/debug.glsl"
#include "lygia/color/tonemap/filmic.glsl"
#include "lygia/color/tonemap/reinhard.glsl"
#include "lygia/color/tonemap/reinhardJodie.glsl"
#include "lygia/color/tonemap/uncharted.glsl"
#include "lygia/color/tonemap/uncharted2.glsl"
#include "lygia/color/space/hsv2rgb.glsl"

void main(void) {
    vec2 st = gl_FragCoord.xy / u_resolution.xy;
    float rows = 8.0;
    float r = floor((1.0 - st.y) * rows);
    float v = fract((1.0 - st.y) * rows);

    float expo = exp2(mix(-3.0, 5.0, st.x));
    vec3 hdr = hsv2rgb(vec3(0.0 + 0.9 * v, 0.5 + 0.5 * v, 1.0)) * expo;
    vec3 color = hdr;

    if (r < 0.5) color = clamp(hdr, 0.0, 1.0);
    else if (r < 1.5) color = tonemapACES(hdr);
    else if (r < 2.5) color = tonemapDebug(hdr);
    else if (r < 3.5) color = tonemapFilmic(hdr);
    else if (r < 4.5) color = tonemapReinhard(hdr);
    else if (r < 5.5) color = tonemapReinhardJodie(hdr);
    else if (r < 6.5) color = tonemapUncharted(vec4(hdr, 1.0)).rgb;
    else {
        color = tonemapUncharted2(vec4(hdr, 1.0)).rgb;
        float c = uncharted2Tonemap(vec3(expo)).g;
        color = mix(color, vec3(1.0), 1.0 - smoothstep(0.0, 0.03, abs(v - c)));
    }
    color *= step(0.02, v) * step(v, 0.98);
    gl_FragColor = vec4(color, 1.0);
}
