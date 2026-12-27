// simulate/ripple: water ripple propagation (double buffer)
// Functions shown: ripple
#ifdef GL_ES
precision mediump float;
#endif

uniform vec2        u_resolution;
uniform float       u_time;
uniform sampler2D   u_doubleBuffer0;

#include "lygia/simulate/ripple.glsl"

void main (void) {
    vec2 pixel = 1.0 / u_resolution;
    vec2 st = gl_FragCoord.xy * pixel;

#ifdef DOUBLE_BUFFER_0
    vec3 s = ripple(u_doubleBuffer0, st, pixel);

    // periodic drops at pseudo random positions
    float id = floor(u_time * 1.5);
    vec2 c = fract(sin(vec2(id * 12.9898, id * 78.233)) * 43758.5453) * 0.8 + 0.1;
    float pulse = step(fract(u_time * 1.5), 0.05);
    s.x += pulse * smoothstep(0.03, 0.0, length(st - c)) * 0.4;

    // initialize on the first frames, or whenever the buffer is still empty (alpha is always 1.0 once written)
    if (u_time < 0.2 || texture2D(u_doubleBuffer0, st).a < 0.5)
        s = vec3(0.5 + 0.4 * smoothstep(0.1, 0.0, length(st - 0.5)), 0.5, 0.0);
    gl_FragColor = vec4(s, 1.0);

#else
    float h = texture2D(u_doubleBuffer0, st).r - 0.5;
    float hx = texture2D(u_doubleBuffer0, st + vec2(pixel.x, 0.0)).r - texture2D(u_doubleBuffer0, st - vec2(pixel.x, 0.0)).r;
    float hy = texture2D(u_doubleBuffer0, st + vec2(0.0, pixel.y)).r - texture2D(u_doubleBuffer0, st - vec2(0.0, pixel.y)).r;
    vec3 n = normalize(vec3(-hx * 12.0, -hy * 12.0, 1.0));
    vec3 l = normalize(vec3(-0.5, 0.6, 0.7));
    vec3 water = vec3(0.05, 0.35, 0.55) + h * vec3(0.5, 0.8, 1.0);
    vec3 color = water * (0.4 + 0.8 * max(dot(n, l), 0.0));
    color += pow(max(dot(reflect(-l, n), vec3(0.0, 0.0, 1.0)), 0.0), 40.0);
    gl_FragColor = vec4(color, 1.0);
#endif
}
