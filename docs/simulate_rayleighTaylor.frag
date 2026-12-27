// simulate/rayleighTaylor: heavy fluid over a light one, sinking fingers and rising plumes (double buffer)
// Functions shown: rayleighTaylorInit, rayleighTaylor (with force), rayleighTaylor (plain)
//   Left: interface seeded with a force kick. Right: initialised from a source texture (dark = heavy).
#ifdef GL_ES
precision mediump float;
#endif

uniform vec2        u_resolution;
uniform float       u_time;
uniform sampler2D   u_doubleBuffer0;
uniform sampler2D   u_tex0;

#define RAYLEIGHTAYLOR_BOUNDARY
#include "lygia/simulate/rayleighTaylor.glsl"
#include "lygia/color/palette/heatmap.glsl"

void main (void) {
    vec2 pixel = 1.0 / u_resolution;
    vec2 st = gl_FragCoord.xy * pixel;

#ifdef DOUBLE_BUFFER_0
    vec4 d;
    if (u_time < 0.3) {
        if (st.x < 0.5)
            d = vec4(0.0, 0.0, step(0.5, st.y), 0.0);
        else
            d = rayleighTaylorInit(u_tex0, vec2(st.x * 2.0 - 1.0, st.y));
    }
    else if (st.x < 0.5) {
        vec2 force = vec2(sin(st.x * 40.0 + 1.3 * sin(st.x * 97.0)), 0.0) * 0.02;
        d = rayleighTaylor(u_doubleBuffer0, st, pixel, force);
    }
    else
        d = rayleighTaylor(u_doubleBuffer0, st, pixel);
    gl_FragColor = d;

#else
    vec4 d = texture2D(u_doubleBuffer0, st);
    vec3 color = heatmap(d.z);
    color *= step(0.004, abs(st.x - 0.5));
    gl_FragColor = vec4(color, 1.0);
#endif
}
