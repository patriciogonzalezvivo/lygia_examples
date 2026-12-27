#ifdef GL_ES
precision mediump float;
#endif

uniform vec2    u_resolution;
uniform float   u_time;

// Colour space conversions and perceptual distances (4x3 grid):
// row 1: rgb2yuv, rgb2YPbPr, rgb2lms, rgb2cmyk (displayed raw)
// row 2: round trip yuv2rgb, YPbPr2rgb, lms2rgb, cmyk2rgb (vec3 + vec4 overloads) -> should look like the source
// row 3: colorDistanceLABCIE94, colorDistanceYCbCr, colorDistanceYPbPr, colorDistanceYUV
//        (distance of each pixel to the reference colour, white dot = reference)
#include "lygia/color/space/rgb2yuv.glsl"
#include "lygia/color/space/yuv2rgb.glsl"
#include "lygia/color/space/rgb2YPbPr.glsl"
#include "lygia/color/space/YPbPr2rgb.glsl"
#include "lygia/color/space/rgb2lms.glsl"
#include "lygia/color/space/lms2rgb.glsl"
#include "lygia/color/space/rgb2cmyk.glsl"
#include "lygia/color/space/cmyk2rgb.glsl"
#include "lygia/color/space/hsv2rgb.glsl"
#include "lygia/color/distance.glsl"

void main(void) {
    vec2 st = gl_FragCoord.xy / u_resolution.xy;
    vec2 g = st * vec2(4.0, 3.0);
    vec2 id = floor(g);
    vec2 uv = fract(g);
    int row = 2 - int(id.y);
    int col = int(id.x);

    vec3 src = hsv2rgb(vec3(uv.x, 0.3 + 0.7 * uv.y, 0.4 + 0.6 * uv.y));
    vec3 color = src;

    if (row == 0) {
        if (col == 0) color = rgb2yuv(src) + vec3(0.0, 0.5, 0.5);
        else if (col == 1) color = rgb2YPbPr(src) + vec3(0.0, 0.5, 0.5);
        else if (col == 2) color = rgb2lms(vec4(src, 1.0)).rgb;
        else color = rgb2cmyk(src).rgb;
    }
    else if (row == 1) {
        if (col == 0) color = yuv2rgb(rgb2yuv(vec4(src, 1.0))).rgb;
        else if (col == 1) color = YPbPr2rgb(rgb2YPbPr(vec4(src, 1.0))).rgb;
        else if (col == 2) color = lms2rgb(rgb2lms(src));
        else color = cmyk2rgb(rgb2cmyk(src)).rgb;
    }
    else {
        vec3 ref = hsv2rgb(vec3(fract(0.15 + 0.1 * u_time), 0.8, 0.9));
        float d = 0.0;
        if (col == 0) d = colorDistanceLABCIE94(src, ref) * 0.02;
        else if (col == 1) d = colorDistanceYCbCr(src, ref);
        else if (col == 2) d = colorDistanceYPbPr(src, ref);
        else d = colorDistanceYUV(src, ref);
        color = vec3(1.0 - clamp(d * 1.5, 0.0, 1.0));
        color = mix(color, ref, step(length(uv - vec2(0.5, 0.5)), 0.05));
    }
    float border = step(0.97, max(uv.x, uv.y)) + step(uv.x, 0.03) + step(uv.y, 0.03);
    gl_FragColor = vec4(mix(clamp(color, 0.0, 1.0), vec3(0.0), clamp(border, 0.0, 1.0)), 1.0);
}
