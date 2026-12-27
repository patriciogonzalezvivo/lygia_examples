#version 120

#ifdef GL_ES
precision mediump float;
#endif

uniform vec2        u_resolution;
uniform float       u_time;

// Quaternion operations as panels, each showing the quaternion (xyz -> rgb, w -> brightness bar):
// quatAdd, quatSub, quatNeg, quatDiv, quatLength, quatLengthSq, quatNorm, quatInverse
// (+ quatMul/quatConj used to verify q * inverse(q) == identity)

#include "lygia/math/quat/type.glsl"
#include "lygia/math/quat/add.glsl"
#include "lygia/math/quat/neg.glsl"
#include "lygia/math/quat/sub.glsl"
#include "lygia/math/quat/div.glsl"
#include "lygia/math/quat/length.glsl"
#include "lygia/math/quat/lengthSq.glsl"
#include "lygia/math/quat/norm.glsl"
#include "lygia/math/quat/inverse.glsl"
#include "lygia/math/quat/mul.glsl"

// Quaternion as colour (xyz mapped -1..1 -> 0..1), with a bar for w at the bottom
vec3 show(QUAT q, vec2 uv) {
    vec3 c = q.xyz * 0.5 + 0.5;
    if (uv.y < 0.18) {
        float w = q.w * 0.5 + 0.5;
        return uv.x < w ? vec3(1.0) : vec3(0.1);
    }
    return c;
}

vec3 bar(float v, float maxv, vec2 uv) {
    return uv.y < v / maxv ? vec3(0.9, 0.6, 0.1) : vec3(0.1);
}

void main(void) {
    vec2 st = gl_FragCoord.xy / u_resolution.xy;
    vec2 grid = vec2(4.0, 3.0);
    vec2 g = st * grid;
    vec2 uv = fract(g);
    float i = (grid.y - 1.0 - floor(g.y)) * grid.x + floor(g.x);

    float t = u_time;
    QUAT a = QUAT(0.6 * sin(t), 0.5 * cos(t * 0.7), 0.4, 0.5 + 0.4 * sin(t * 1.3));
    QUAT b = QUAT(0.3, -0.5 * sin(t * 0.5), 0.2 * cos(t), 0.4);

    vec3 color = vec3(0.0);
    if (i < 0.5)       color = show(a, uv);                         // a
    else if (i < 1.5)  color = show(b, uv);                         // b
    else if (i < 2.5)  color = show(quatAdd(a, b), uv);
    else if (i < 3.5)  color = show(quatSub(a, b), uv);
    else if (i < 4.5)  color = show(quatNeg(a), uv);
    else if (i < 5.5)  color = show(quatDiv(a, 2.0), uv);
    else if (i < 6.5)  color = bar(quatLength(a), 2.0, uv);
    else if (i < 7.5)  color = bar(quatLengthSq(a), 2.0, uv);
    else if (i < 8.5)  color = show(quatNorm(a), uv);
    else if (i < 9.5)  color = show(quatInverse(a), uv);
    else if (i < 10.5) color = show(quatMul(a, quatInverse(a)), uv); // identity: (0,0,0,1) -> grey with full bar
    else               color = show(quatMul(quatNorm(a), quatNeg(quatNorm(a))), uv);

    // cell border
    vec2 e = min(uv, 1.0 - uv);
    color *= smoothstep(0.0, 0.02, min(e.x, e.y)) * 0.85 + 0.15;
    gl_FragColor = vec4(color, 1.0);
}
