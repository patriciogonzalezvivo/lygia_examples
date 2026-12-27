// simulate/simpleAndFastFluid: GPU Pro 2 "Simple and Fast Fluids" (double buffer)
// Functions shown: simpleAndFastFluid (with and without external force)
//   Stirred by two orbiting emitters; velocity is colored, curl modulates brightness.
#ifdef GL_ES
precision mediump float;
#endif

uniform vec2        u_resolution;
uniform float       u_time;
uniform sampler2D   u_doubleBuffer0;

#define SIMPLEANDFASTFLUID_VORTICITY 0.11
#define SIMPLEANDFASTFLUID_BOUNDARY
#include "lygia/simulate/simpleAndFastFluid.glsl"
#include "lygia/color/space/hsv2rgb.glsl"

void main (void) {
    vec2 pixel = 1.0 / u_resolution;
    vec2 st = gl_FragCoord.xy * pixel;

#ifdef DOUBLE_BUFFER_0
    float t = u_time * 0.8;
    vec2 p1 = 0.5 + 0.28 * vec2(cos(t), sin(t));
    vec2 p2 = 0.5 - 0.28 * vec2(cos(t * 1.3), sin(t * 1.3));
    vec2 f1 = vec2(-sin(t), cos(t));
    vec2 f2 = vec2(sin(t * 1.3), -cos(t * 1.3));
    vec2 force = f1 * smoothstep(0.06, 0.0, length(st - p1)) * 1.0
               + f2 * smoothstep(0.06, 0.0, length(st - p2)) * 1.0;

    vec4 d;
    if (st.y > 0.9)
        d = simpleAndFastFluid(u_doubleBuffer0, st, pixel);
    else
        d = simpleAndFastFluid(u_doubleBuffer0, st, pixel, force);
    gl_FragColor = d;

#else
    vec4 d = texture2D(u_doubleBuffer0, st);
    float speed = length(d.xy);
    float a = atan(d.y, d.x) / 6.2831853 + 0.5;
    vec3 color = hsv2rgb(vec3(a, 0.8, saturate(speed * 3.0)));
    color += vec3(abs(d.w)) * 0.5;
    gl_FragColor = vec4(color, 1.0);
#endif
}
