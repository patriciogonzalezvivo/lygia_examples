#version 120

#ifdef GL_ES
precision mediump float;
#endif

uniform vec2    u_resolution;
uniform float   u_time;

// Reference colour charts and spectral mixing.
// Top, 8 strips of swatches (24 / 24 / 24 / 24 / 48 / 48 / 48 / 157 patches):
//   macbethXYZ, macbethLAB, macbethLCH, macbethXYY, spyderLAB, spyderALAB, spyderBLAB, wadaCMYK
// Bottom row, left->right: colorCheckerMacbethXYZ, colorCheckerMacbethLAB, colorCheckerMacbethLCH,
//   colorCheckerMacbethXYZ(xyY), colorCheckerSpyderALAB, colorCheckerSpyderBLAB, colorCheckerSpyder (4 on the first line, 3 + mix)
// Last bottom cell: mixSpectral3 (3 pigments) animated, plus mixSpectral4 stripe
#include "lygia/color/palette/macbeth.glsl"
#include "lygia/color/palette/spyder.glsl"
#include "lygia/color/palette/wada/value.glsl"
#include "lygia/color/space/xyz2rgb.glsl"
#include "lygia/color/space/xyY2rgb.glsl"
#include "lygia/color/space/lab2rgb.glsl"
#include "lygia/color/space/lch2rgb.glsl"
#include "lygia/color/space/cmyk2rgb.glsl"
#include "lygia/color/mixSpectral.glsl"
#include "lygia/draw/colorChecker.glsl"

vec3 strip(int row, float x) {
    if (row == 0) return xyz2rgb(macbethXYZ(int(x * 24.0)));
    if (row == 1) return lab2rgb(macbethLAB(int(x * 24.0)));
    if (row == 2) return lch2rgb(macbethLCH(int(x * 24.0)));
    if (row == 3) return xyY2rgb(macbethXYY(int(x * 24.0)));
    if (row == 4) return lab2rgb(spyderLAB(int(x * 48.0)));
    if (row == 5) return lab2rgb(spyderALAB(int(x * 48.0)));
    if (row == 6) return lab2rgb(spyderBLAB(int(x * 48.0)));
    return cmyk2rgb(wadaCMYK(int(x * 157.0))).rgb;
}

// the chart functions return raw XYZ / LAB / LCH / xyY values; convert them for display
vec4 checker(int i, vec2 uv) {
    vec4 c = vec4(0.0);
    if (i == 0) { c = colorCheckerMacbethXYZ(uv); c.rgb = xyz2rgb(c.rgb); }
    else if (i == 1) { c = colorCheckerMacbethLAB(uv); c.rgb = lab2rgb(c.rgb); }
    else if (i == 2) { c = colorCheckerMacbethLCH(uv); c.rgb = lch2rgb(c.rgb); }
    else if (i == 3) { c = colorCheckerMacbethXYY(uv); c.rgb = xyY2rgb(c.rgb); }
    else if (i == 4) { c = colorCheckerSpyderALAB(uv); c.rgb = lab2rgb(c.rgb); }
    else if (i == 5) { c = colorCheckerSpyderBLAB(uv); c.rgb = lab2rgb(c.rgb); }
    else c = colorCheckerSpyder(uv);
    return c;
}

void main(void) {
    vec2 st = gl_FragCoord.xy / u_resolution.xy;
    vec3 color = vec3(0.1);

    if (st.y > 0.4) {
        float y = (st.y - 0.4) / 0.6;
        int row = int(floor((1.0 - y) * 8.0));
        float sw = fract(((1.0 - y) * 8.0));
        color = strip(row, st.x) * step(0.08, sw) * step(sw, 0.92);
    }
    else {
        vec2 g = vec2(st.x * 4.0, st.y / 0.4 * 2.0);
        vec2 id = floor(g);
        vec2 uv = fract(g);
        int i = int(id.x) + 4 * (1 - int(id.y));
        if (i < 7) {
            vec4 c = checker(i, uv);
            color = mix(vec3(0.12), c.rgb, c.a);
        }
        else {
            vec3 A = vec3(0.0, 0.1, 0.8);
            vec3 B = vec3(1.0, 0.9, 0.0);
            vec3 C = vec3(0.9, 0.1, 0.1);
            vec3 D = vec3(0.1, 0.7, 0.2);
            float a = 0.5 + 0.5 * sin(u_time);
            float b = 0.5 + 0.5 * sin(u_time * 1.3 + 2.0);
            float c = 0.5 + 0.5 * cos(u_time * 0.7);
            if (uv.y > 0.5) color = mixSpectral3(A, uv.x * a + 0.01, B, uv.y * b + 0.01, C, c + 0.01);
            else color = mixSpectral4(A, a + 0.01, B, uv.x + 0.01, C, 1.0 - uv.x + 0.01, D, 2.0 * uv.y + 0.01);
        }
    }
    gl_FragColor = vec4(color, 1.0);
}
