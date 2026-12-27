#ifdef GL_ES
precision mediump float;
#endif

uniform vec2    u_resolution;
uniform float   u_time;

// Color space conversions (4x4 panels) over a hue (x) / luminance (y) field, left->right, top->bottom:
//  0 hcy2rgb (source field)         1 rgb2hcy -> hcy2rgb round trip   2 rgb2lch -> lch2rgb round trip
//  3 srgb2lab -> lab2lch (L,C,h)    4 srgb2lab (L,a,b)                5 srgb2lch (L,C,h)
//  6 srgb2oklab -> oklab2srgb trip  7 srgb2oklab (L,a,b)              8 srgb2xyz (X,Y,Z)
//  9 srgb2xyz -> xyz2xyY (x,y,Y)   10 rgb2xyY -> xyY2rgb round trip  11 rgb2xyY (x,y,Y)
// 12 rgb2hcy (H,C,Y)               13 rgb2hue                        14 rgb2heat
// 15 srgb2luma
#include "lygia/color/space/hcy2rgb.glsl"
#include "lygia/color/space/lab2lch.glsl"
#include "lygia/color/space/lch2rgb.glsl"
#include "lygia/color/space/oklab2srgb.glsl"
#include "lygia/color/space/rgb2hcy.glsl"
#include "lygia/color/space/rgb2heat.glsl"
#include "lygia/color/space/rgb2hue.glsl"
#include "lygia/color/space/rgb2lch.glsl"
#include "lygia/color/space/rgb2xyY.glsl"
#include "lygia/color/space/srgb2lab.glsl"
#include "lygia/color/space/srgb2lch.glsl"
#include "lygia/color/space/srgb2luma.glsl"
#include "lygia/color/space/srgb2oklab.glsl"
#include "lygia/color/space/srgb2xyz.glsl"
#include "lygia/color/space/xyY2rgb.glsl"
#include "lygia/color/space/xyz2xyY.glsl"
#include "lygia/math/saturate.glsl"

// XYZ is 0..1 across the whole chain; Lab/LCh use the standard scale (L 0..100, a/b about +-100, C up to ~130).
void main(void) {
    vec2 st = gl_FragCoord.xy / u_resolution.xy;
    st.y = 1.0 - st.y;

    vec2 cell = floor(st * 4.0);
    vec2 uv = fract(st * 4.0);
    int index = int(cell.y * 4.0 + cell.x);

    float h = fract(uv.x + 0.05 * u_time);
    vec3 rgb = saturate(hcy2rgb(vec3(h, 0.7, 0.15 + 0.7 * (1.0 - uv.y))));
    vec3 color = rgb;

    if (index == 1) color = hcy2rgb(rgb2hcy(rgb));
    else if (index == 2) color = lch2rgb(rgb2lch(rgb));
    else if (index == 3) {
        vec3 lch = lab2lch(srgb2lab(rgb));
        color = vec3(lch.x * 0.01, lch.y / 130.0, lch.z / 360.0 + 0.5);
    }
    else if (index == 4) {
        vec3 lab = srgb2lab(rgb);
        color = vec3(lab.x * 0.01, lab.yz / 200.0 + 0.5);
    }
    else if (index == 5) {
        vec3 lch = srgb2lch(rgb);
        color = vec3(lch.x * 0.01, lch.y / 130.0, lch.z / 360.0 + 0.5);
    }
    else if (index == 6) color = oklab2srgb(srgb2oklab(rgb));
    else if (index == 7) {
        vec3 ok = srgb2oklab(rgb);
        color = vec3(ok.x, ok.yz * 2.0 + 0.5);
    }
    else if (index == 8) color = srgb2xyz(rgb);
    else if (index == 9) color = xyz2xyY(srgb2xyz(rgb));
    else if (index == 10) color = xyY2rgb(rgb2xyY(rgb));
    else if (index == 11) color = rgb2xyY(rgb);
    else if (index == 12) color = rgb2hcy(rgb);
    else if (index == 13) color = vec3(rgb2hue(rgb));
    else if (index == 14) color = vec3(rgb2heat(rgb));
    else if (index == 15) color = vec3(srgb2luma(rgb));

    vec2 edge = step(vec2(0.98), uv);
    color *= 1.0 - max(edge.x, edge.y) * 0.85;

    gl_FragColor = vec4(color, 1.0);
}
