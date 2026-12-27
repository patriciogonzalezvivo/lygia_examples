// simulate/latticeBoltzmann: stable fluid inspired by the Lattice Boltzmann method (double buffer)
// Functions shown: latticeBoltzmann (with and without force)
//   A blob of "mass" (W) is pushed around by an orbiting force.
#ifdef GL_ES
precision mediump float;
#endif

uniform vec2        u_resolution;
uniform float       u_time;
uniform sampler2D   u_doubleBuffer0;

#define LATTICEBOLTZMANN_BOUNDARY
#include "lygia/simulate/latticeBoltzmann.glsl"
#include "lygia/color/space/hsv2rgb.glsl"

void main (void) {
    vec2 pixel = 1.0 / u_resolution;
    vec2 st = gl_FragCoord.xy * pixel;

#ifdef DOUBLE_BUFFER_0
    vec4 d;
    float t = u_time * 0.9;
    vec2 p = 0.5 + 0.25 * vec2(cos(t), sin(t * 1.3));
    vec2 f = 40.0 * vec2(-sin(t), cos(t * 1.3)) * smoothstep(0.15, 0.0, length(st - p));
    if (st.y > 0.95)
        d = latticeBoltzmann(u_doubleBuffer0, st, pixel);
    else
        d = latticeBoltzmann(u_doubleBuffer0, st, pixel, f);

    // initialize on the first frames, or whenever the buffer is still empty
    vec4 prev = texture2D(u_doubleBuffer0, st);
    if (u_time < 0.2 || dot(prev, prev) == 0.0)
        d = vec4(0.0, 0.0, 0.0, smoothstep(0.25, 0.2, length(st - 0.5)) + 0.01);
    gl_FragColor = d;

#else
    vec4 d = texture2D(u_doubleBuffer0, st);
    float a = atan(d.y, d.x) / 6.2831853 + 0.5;
    vec3 color = hsv2rgb(vec3(a, 0.7, saturate(length(d.xy) * 2.0 + 0.1)));
    color = mix(color, vec3(saturate(d.w)), 0.5);
    color += vec3(abs(d.b)) * 0.5;
    gl_FragColor = vec4(color, 1.0);
#endif
}
