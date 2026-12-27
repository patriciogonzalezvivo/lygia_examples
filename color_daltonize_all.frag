#ifdef GL_ES
precision mediump float;
#endif

uniform vec2    u_resolution;
uniform float   u_time;

// Colour-vision deficiency simulation, one cell per operator (4x3 grid, left->right, top->bottom):
// original, daltonizeProtanope, daltonizeProtanopia, daltonizeProtanomaly,
// daltonizeDeuteranope, daltonizeDeuteranopia, daltonizeDeuteranomaly (vec4 overload),
// daltonizeTritanope, daltonizeTritanopia, daltonizeTritanomaly,
// daltonizeAchromatopsia, daltonizeAchromatomaly
// Also (bottom strip of each cell, 10%): daltonizeCorrection(vec3) / (vec4) of the original.
#include "lygia/color/daltonize.glsl"
#include "lygia/color/space/hsv2rgb.glsl"

vec3 cvd(int i, vec3 c) {
    if (i == 1) return daltonizeProtanope(c);
    if (i == 2) return daltonizeProtanopia(c);
    if (i == 3) return daltonizeProtanomaly(c);
    if (i == 4) return daltonizeDeuteranope(c);
    if (i == 5) return daltonizeDeuteranopia(c);
    if (i == 6) return daltonizeDeuteranomaly(vec4(c, 1.0)).rgb;
    if (i == 7) return daltonizeTritanope(c);
    if (i == 8) return daltonizeTritanopia(c);
    if (i == 9) return daltonizeTritanomaly(c);
    if (i == 10) return daltonizeAchromatopsia(c);
    if (i == 11) return daltonizeAchromatomaly(c);
    return c;
}

void main(void) {
    vec2 st = gl_FragCoord.xy / u_resolution.xy;
    vec2 g = st * vec2(4.0, 3.0);
    vec2 id = floor(g);
    vec2 uv = fract(g);
    int i = int(id.x) + 4 * (2 - int(id.y));

    // saturated hue sweep on top, grey-to-colour ramp at the bottom
    float sat = 0.4 + 0.6 * uv.y;
    vec3 src = hsv2rgb(vec3(uv.x, sat, 0.9));
    if (uv.y < 0.1) {
        vec3 c = hsv2rgb(vec3(uv.x, 1.0, 1.0));
        src = c;
        vec3 corr = (mod(float(i), 2.0) < 1.0) ? daltonizeCorrection(c) : daltonizeCorrection(vec4(c, 1.0)).rgb;
        gl_FragColor = vec4(clamp(corr, 0.0, 1.0), 1.0);
        return;
    }
    vec3 color = cvd(i, src);
    float border = step(0.97, max(uv.x, uv.y)) + step(uv.x, 0.03) + step(uv.y, 0.03);
    gl_FragColor = vec4(mix(color, vec3(0.0), clamp(border, 0.0, 1.0)), 1.0);
}
