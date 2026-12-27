#ifdef GL_ES
precision mediump float;
#endif

uniform sampler2D   u_tex0; // assets/danny.png

uniform vec2        u_resolution;
uniform float       u_time;

// Color adjustments (4x4 panels), left->right, top->bottom:
// original, contrast, desaturate, exposure,
// levels, levelsInputRange, levelsGamma, levelsOutputRange,
// luminance, saturationMatrix, vibrance, whiteBalance (cool),
// whiteBalance (warm), colorDistance, colorDistanceOKLAB, colorDistanceLAB
#include "lygia/color/contrast.glsl"
#include "lygia/color/desaturate.glsl"
#include "lygia/color/distance.glsl"
#include "lygia/color/exposure.glsl"
#include "lygia/color/levels.glsl"
#include "lygia/color/levels/gamma.glsl"
#include "lygia/color/levels/inputRange.glsl"
#include "lygia/color/levels/outputRange.glsl"
#include "lygia/color/luminance.glsl"
#include "lygia/color/saturationMatrix.glsl"
#include "lygia/color/vibrance.glsl"
#include "lygia/color/whiteBalance.glsl"

void main(void) {
    vec2 st = gl_FragCoord.xy / u_resolution.xy;
    st.y = 1.0 - st.y;

    vec2 cell = floor(st * 4.0);
    vec2 uv = fract(st * 4.0);
    int index = int(cell.y * 4.0 + cell.x);

    vec3 rgb = texture2D(u_tex0, vec2(uv.x, 1.0 - uv.y)).rgb;
    vec3 ref = texture2D(u_tex0, vec2(0.5, 0.35)).rgb;

    float t = 0.5 + 0.5 * sin(u_time);
    vec3 color = rgb;

    if (index == 1) color = contrast(rgb, 0.4 + 2.0 * t);
    else if (index == 2) color = desaturate(rgb, t);
    else if (index == 3) color = exposure(rgb, mix(-1.5, 1.5, t));
    else if (index == 4) color = levels(rgb, 0.15, 1.6, 0.85, 0.1, 0.9);
    else if (index == 5) color = levelsInputRange(rgb, vec3(0.1, 0.2, 0.1), vec3(0.7, 0.8, 0.9));
    else if (index == 6) color = levelsGamma(rgb, mix(0.4, 2.5, t));
    else if (index == 7) color = levelsOutputRange(rgb, vec3(0.3, 0.0, 0.2), vec3(1.0, 0.8, 0.6));
    else if (index == 8) color = vec3(luminance(rgb));
    else if (index == 9) color = (saturationMatrix(mix(0.0, 3.0, t)) * vec4(rgb, 1.0)).rgb;
    else if (index == 10) color = vibrance(rgb, mix(-1.0, 2.0, t));
    else if (index == 11) color = whiteBalance(rgb, -0.5, 0.0);
    else if (index == 12) color = whiteBalance(rgb, 0.5, 0.2);
    else if (index == 13) color = vec3(colorDistance(rgb, ref) * 0.04);
    else if (index == 14) color = vec3(colorDistanceOKLAB(rgb, ref) * 3.0);
    else if (index == 15) color = vec3(colorDistanceLAB(rgb, ref) * 0.04);

    vec2 edge = step(vec2(0.98), uv);
    color *= 1.0 - max(edge.x, edge.y) * 0.85;

    gl_FragColor = vec4(color, 1.0);
}
