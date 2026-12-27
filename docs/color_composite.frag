#ifdef GL_ES
precision mediump float;
#endif

uniform vec2    u_resolution;
uniform float   u_time;

// Porter-Duff compositing operators (3x3 grid) of a source (red disc) and a destination (blue square):
// compositeSourceOver, compositeSourceIn, compositeSourceOut, compositeSourceAtop,
// compositeDestinationOver, compositeDestinationIn, compositeDestinationOut, compositeDestinationAtop,
// compositeXor
#include "lygia/color/composite.glsl"

vec4 compositeMode(int i, vec4 s, vec4 d) {
    if (i == 0) return compositeSourceOver(s, d);
    if (i == 1) return compositeSourceIn(s, d);
    if (i == 2) return compositeSourceOut(s, d);
    if (i == 3) return compositeSourceAtop(s, d);
    if (i == 4) return compositeDestinationOver(s, d);
    if (i == 5) return compositeDestinationIn(s, d);
    if (i == 6) return compositeDestinationOut(s, d);
    if (i == 7) return compositeDestinationAtop(s, d);
    return compositeXor(s, d);
}

void main(void) {
    vec2 st = gl_FragCoord.xy / u_resolution.xy;
    st.y = 1.0 - st.y;

    vec2 cell = floor(st * 3.0);
    vec2 uv = fract(st * 3.0);
    int index = int(cell.y * 3.0 + cell.x);

    // checkerboard backdrop so transparency is visible
    vec2 ck = floor(uv * 12.0);
    vec3 bg = vec3(0.75 + 0.15 * mod(ck.x + ck.y, 2.0));

    float wob = 0.06 * sin(u_time * 1.5);
    float sd = length(uv - vec2(0.62 + wob, 0.5)) - 0.26;
    vec4 src = vec4(0.95, 0.2, 0.15, 1.0 - smoothstep(-0.01, 0.01, sd));

    vec2 q = abs(uv - vec2(0.38 - wob, 0.5)) - vec2(0.22);
    float dd = max(q.x, q.y);
    vec4 dst = vec4(0.15, 0.35, 0.95, 1.0 - smoothstep(-0.01, 0.01, dd));

    // operators work on premultiplied colors
    src.rgb *= src.a;
    dst.rgb *= dst.a;
    vec4 c = compositeMode(index, src, dst);
    vec3 color = c.rgb + bg * (1.0 - c.a);

    vec2 edge = step(vec2(0.98), uv);
    color *= 1.0 - max(edge.x, edge.y) * 0.85;

    gl_FragColor = vec4(color, 1.0);
}
