// simulate/grayscott: Gray-Scott reaction-diffusion (double buffer)
// Functions shown: grayscott (default and full-parameter overloads)
//   Left half: default feed/kill. Right half: custom feed/kill/diffusion.
#ifdef GL_ES
precision mediump float;
#endif

uniform vec2        u_resolution;
uniform float       u_time;
uniform sampler2D   u_doubleBuffer0;

#include "lygia/simulate/grayscott.glsl"
#include "lygia/color/palette/heatmap.glsl"

float seeds(vec2 st) {
    vec2 p = st * 2.0 - 1.0;
    float s = 0.0;
    for (int i = 0; i < 6; i++) {
        float fi = float(i);
        vec2 c = vec2(sin(fi * 2.3 + 1.0), cos(fi * 1.7 + 2.0)) * 0.7;
        s += smoothstep(0.05, 0.0, length(p - c));
    }
    return s;
}

void main (void) {
    vec2 pixel = 1.0 / u_resolution;
    vec2 st = gl_FragCoord.xy * pixel;

#ifdef DOUBLE_BUFFER_0
    // seeds are injected only during the first second
    float src = (u_time < 1.0) ? seeds(st) * 0.4 : 0.0;
    vec3 s;
    if (st.x < 0.5)
        s = grayscott(u_doubleBuffer0, st, pixel, src);
    else
        s = grayscott(u_doubleBuffer0, st, pixel, src, 0.25, 0.05, 0.037, 0.06);
    gl_FragColor = vec4(s, 1.0);

#else
    vec3 s = texture2D(u_doubleBuffer0, st).rgb;
    vec3 color = heatmap(1.0 - s.b * 2.0);
    color *= step(0.003, abs(st.x - 0.5));
    gl_FragColor = vec4(color, 1.0);
#endif
}
