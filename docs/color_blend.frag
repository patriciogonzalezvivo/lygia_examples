#ifdef GL_ES
precision mediump float;
#endif

uniform vec2    u_resolution;
uniform float   u_time;

// Blend modes grid (7x4), left->right, top->bottom:
// blendAdd, blendAverage, blendColor, blendColorBurn, blendColorDodge, blendDarken, blendDifference,
// blendExclusion, blendGlow, blendHardLight, blendHardMix, blendHue, blendLighten, blendLinearBurn,
// blendLinearDodge, blendLinearLight, blendLuminosity, blendMultiply, blendNegation, blendOverlay, blendPhoenix,
// blendPinLight, blendReflect, blendSaturation, blendScreen, blendSoftLight, blendSubtract, blendVividLight
// Each cell: a rainbow (base) blended with a vertical blue->yellow ramp (blend).
#include "lygia/color/blend.glsl"

vec3 blendMode(int i, vec3 b, vec3 s) {
    if (i == 0) return blendAdd(b, s);
    if (i == 1) return blendAverage(b, s);
    if (i == 2) return blendColor(b, s);
    if (i == 3) return blendColorBurn(b, s);
    if (i == 4) return blendColorDodge(b, s);
    if (i == 5) return blendDarken(b, s);
    if (i == 6) return blendDifference(b, s);
    if (i == 7) return blendExclusion(b, s);
    if (i == 8) return blendGlow(b, s);
    if (i == 9) return blendHardLight(b, s);
    if (i == 10) return blendHardMix(b, s);
    if (i == 11) return blendHue(b, s);
    if (i == 12) return blendLighten(b, s);
    if (i == 13) return blendLinearBurn(b, s);
    if (i == 14) return blendLinearDodge(b, s);
    if (i == 15) return blendLinearLight(b, s);
    if (i == 16) return blendLuminosity(b, s);
    if (i == 17) return blendMultiply(b, s);
    if (i == 18) return blendNegation(b, s);
    if (i == 19) return blendOverlay(b, s);
    if (i == 20) return blendPhoenix(b, s);
    if (i == 21) return blendPinLight(b, s);
    if (i == 22) return blendReflect(b, s);
    if (i == 23) return blendSaturation(b, s);
    if (i == 24) return blendScreen(b, s);
    if (i == 25) return blendSoftLight(b, s);
    if (i == 26) return blendSubtract(b, s);
    return blendVividLight(b, s);
}

void main(void) {
    vec2 st = gl_FragCoord.xy / u_resolution.xy;
    st.y = 1.0 - st.y;

    vec2 grid = vec2(7.0, 4.0);
    vec2 cell = floor(st * grid);
    vec2 uv = fract(st * grid);
    int index = int(cell.y * grid.x + cell.x);

    vec3 base = 0.5 + 0.5 * cos(6.28318 * (uv.x + vec3(0.0, 0.33, 0.67)));
    vec3 src = mix(vec3(0.1, 0.3, 0.9), vec3(1.0, 0.8, 0.2), uv.y);

    vec3 color = blendMode(index, base, src);

    // thin separators
    vec2 edge = step(vec2(0.97), uv);
    color *= 1.0 - max(edge.x, edge.y) * 0.85;

    gl_FragColor = vec4(color, 1.0);
}
