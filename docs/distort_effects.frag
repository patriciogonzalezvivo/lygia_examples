// Distort effects. Panels (left to right, top to bottom):
//   barrel, chromaAB, displace / grain, marble, stretch
// Functions shown: barrel(), chromaAB(), displace(), grain(), marble(),
//                  marbleEncode(), marbleDecode(), marbleReset(), marbleBake(), stretch()
#ifdef GL_ES
precision mediump float;
#endif

uniform sampler2D   u_tex0; // assets/danny.png
uniform sampler2D   u_tex1; // assets/noise_blue.png
uniform sampler2D   u_doubleBuffer0;
uniform sampler2D   u_doubleBuffer1;

uniform vec2        u_resolution;
uniform float       u_time;
uniform int         u_frame;

#define MARBLE_PERIOD 90.0

#include "lygia/sample/clamp2edge.glsl"
#define BARREL_SAMPLER_FNC(TEX, UV) sampleClamp2edge(TEX, UV).rgb
#include "lygia/distort/barrel.glsl"
#include "lygia/distort/chromaAB.glsl"
#define DISPLACE_VEL_SAMPLER_FNC(TEX, UV) ((texture2D(TEX, UV) - 0.5) * 30.0)
#include "lygia/distort/displace.glsl"
#include "lygia/distort/grain.glsl"
#include "lygia/distort/marble.glsl"
#include "lygia/distort/stretch.glsl"

#include "lygia/draw/digits.glsl"

#if defined(DOUBLE_BUFFER_0) || defined(DOUBLE_BUFFER_1)
// Swirling velocity field that drags the marble map
vec2 flowField(vec2 st, float t) {
    vec2 p = st - 0.5;
    vec2 swirl = vec2(-p.y, p.x) * 0.012 * exp(-8.0 * dot(p, p));
    vec2 wave = 0.0012 * vec2(sin(st.y * 12.0 + t), cos(st.x * 12.0 - t));
    return swirl + wave;
}
#endif

void main (void) {
    vec4 color = vec4(0.0, 0.0, 0.0, 1.0);
    vec2 pixel = 1.0 / u_resolution;
    vec2 st = gl_FragCoord.xy * pixel;
    float frame = float(u_frame);

#if defined(DOUBLE_BUFFER_0)
    // MAP buffer: where each pixel's ink came from
    if (marbleReset(frame))
        color = marbleEncode(st);
    else
        color = marbleEncode(marbleDecode(texture2D(u_doubleBuffer0, st - flowField(st, u_time))));

#elif defined(DOUBLE_BUFFER_1)
    // INK buffer: baked every MARBLE_PERIOD frames
    if (frame < 2.0)
        color = texture2D(u_tex0, st);
    else if (marbleBake(frame))
        color = marble(u_doubleBuffer1, u_doubleBuffer0, st);
    else
        color = texture2D(u_doubleBuffer1, st);

#else
    vec2 grid = vec2(3.0, 2.0);
    vec2 cell = floor(st * grid);
    vec2 uv = fract(st * grid);
    float index = cell.x + (1.0 - cell.y) * 3.0;

    if (index < 0.5) {
        // barrel
        color.rgb = barrel(u_tex0, uv, lengthSq(uv - 0.5) * (0.6 + 0.4 * sin(u_time)));
        // right half: coordinate-only version (pincushion)
        color.rgb = mix(color.rgb, sampleClamp2edge(u_tex0, barrel(uv, -0.8)).rgb, step(0.5, uv.x));
    }
    else if (index < 1.5) {
        // chromatic aberration
        color.rgb = chromaAB(u_tex0, uv, vec2(0.01 + 0.01 * sin(u_time), 0.0) * 1.0);
    }
    else if (index < 2.5) {
        // displace (velocity from blue noise)
        color = displace(u_tex1, u_tex0, uv, pixel * 3.0);
    }
    else if (index < 3.5) {
        // film grain
        color.rgb = grain(u_tex0, uv, u_resolution * 0.5, u_time, 2.0);
    }
    else if (index < 4.5) {
        // marble ink
        color.rgb = marble(u_doubleBuffer1, u_doubleBuffer0, uv).rgb;
    }
    else {
        // stretch
        color = stretch(u_tex0, uv, vec2(0.08, 0.03) * (0.5 + 0.5 * sin(u_time)));
    }

    color.rgb += digits(uv - vec2(0.02), index + 1.0, 0.0);
    color.rgb -= (1.0 - step(pixel.x * 3.0, fract(st.x * 3.0))) * 0.5;
    color.rgb -= (1.0 - step(pixel.y * 3.0, fract(st.y * 2.0))) * 0.5;
#endif

    gl_FragColor = color;
}
