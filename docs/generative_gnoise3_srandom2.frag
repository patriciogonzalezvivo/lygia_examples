#ifdef GL_ES
precision mediump float;
#endif

uniform vec2    u_resolution;
uniform float   u_time;

// Gradient / signed noise vector fields (2x2 panels):
// top-left: gnoise3 (vec3 noise as RGB)          top-right: srandom2 (signed 2D random, as RG)
// bottom-left: srandom2 tileable (tileLength=4)  bottom-right: gnoise3 gradient flow, hatch lines following the field
#include "lygia/generative/gnoise.glsl"
#include "lygia/generative/srandom.glsl"

void main(void) {
    vec2 st = gl_FragCoord.xy / u_resolution.xy;
    vec2 g = st * 2.0;
    vec2 id = floor(g);
    vec2 uv = fract(g);
    vec3 color = vec3(0.0);

    if (id.y > 0.5 && id.x < 0.5) {
        color = gnoise3(vec3(uv * 6.0, u_time * 0.4)) * 0.5 + 0.5;
    }
    else if (id.y > 0.5) {
        color = vec3(srandom2(floor(uv * 24.0) + floor(u_time)) * 0.5 + 0.5, 0.5);
    }
    else if (id.x < 0.5) {
        vec2 p = floor(uv * 24.0);
        color = vec3(srandom2(p, 4.0) * 0.5 + 0.5, 0.5);
    }
    else {
        vec3 p = vec3(uv * 4.0, u_time * 0.3);
        vec3 gr = gnoise3(p);
        float a = atan(gr.y, gr.x);
        vec2 cell = fract(uv * 16.0) - 0.5;
        vec2 d = vec2(cos(a), sin(a));
        float line = abs(cell.x * d.y - cell.y * d.x);
        color = vec3(smoothstep(0.08, 0.03, line) * smoothstep(0.5, 0.3, length(cell)));
        color *= 0.5 + 0.5 * normalize(gr + 1e-4);
    }
    color *= step(0.01, min(uv.x, uv.y));
    gl_FragColor = vec4(color, 1.0);
}
