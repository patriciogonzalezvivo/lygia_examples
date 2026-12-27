#ifdef GL_ES
precision mediump float;
#endif

uniform vec2    u_resolution;
uniform float   u_time;

// Layer (blend + source-over alpha compositing) grid (7x4):
// layerAddSourceOver, layerAverageSourceOver, layerColorSourceOver, layerColorBurnSourceOver,
// layerColorDodgeSourceOver, layerDarkenSourceOver, layerDifferenceSourceOver, layerExclusionSourceOver,
// layerGlowSourceOver, layerHardLightSourceOver, layerHardMixSourceOver, layerHueSourceOver,
// layerLightenSourceOver, layerLinearBurnSourceOver, layerLinearDodgeSourceOver, layerLinearLightSourceOver,
// layerLuminositySourceOver, layerMultiplySourceOver, layerNegationSourceOver, layerOverlaySourceOver,
// layerPhoenixSourceOver, layerPinLightSourceOver, layerReflectSourceOver, layerSaturationSourceOver,
// layerScreenSourceOver, layerSoftLightSourceOver, layerSubtractSourceOver, layerVividLightSourceOver
// Each cell: a translucent animated disc (source) layered over a rainbow (destination).
#include "lygia/color/layer.glsl"

vec4 layerMode(int i, vec4 s, vec4 d) {
    if (i == 0) return layerAddSourceOver(s, d);
    if (i == 1) return layerAverageSourceOver(s, d);
    if (i == 2) return layerColorSourceOver(s, d);
    if (i == 3) return layerColorBurnSourceOver(s, d);
    if (i == 4) return layerColorDodgeSourceOver(s, d);
    if (i == 5) return layerDarkenSourceOver(s, d);
    if (i == 6) return layerDifferenceSourceOver(s, d);
    if (i == 7) return layerExclusionSourceOver(s, d);
    if (i == 8) return layerGlowSourceOver(s, d);
    if (i == 9) return layerHardLightSourceOver(s, d);
    if (i == 10) return layerHardMixSourceOver(s, d);
    if (i == 11) return layerHueSourceOver(s, d);
    if (i == 12) return layerLightenSourceOver(s, d);
    if (i == 13) return layerLinearBurnSourceOver(s, d);
    if (i == 14) return layerLinearDodgeSourceOver(s, d);
    if (i == 15) return layerLinearLightSourceOver(s, d);
    if (i == 16) return layerLuminositySourceOver(s, d);
    if (i == 17) return layerMultiplySourceOver(s, d);
    if (i == 18) return layerNegationSourceOver(s, d);
    if (i == 19) return layerOverlaySourceOver(s, d);
    if (i == 20) return layerPhoenixSourceOver(s, d);
    if (i == 21) return layerPinLightSourceOver(s, d);
    if (i == 22) return layerReflectSourceOver(s, d);
    if (i == 23) return layerSaturationSourceOver(s, d);
    if (i == 24) return layerScreenSourceOver(s, d);
    if (i == 25) return layerSoftLightSourceOver(s, d);
    if (i == 26) return layerSubtractSourceOver(s, d);
    return layerVividLightSourceOver(s, d);
}

void main(void) {
    vec2 st = gl_FragCoord.xy / u_resolution.xy;
    st.y = 1.0 - st.y;

    vec2 grid = vec2(7.0, 4.0);
    vec2 cell = floor(st * grid);
    vec2 uv = fract(st * grid);
    int index = int(cell.y * grid.x + cell.x);

    vec4 dest = vec4(0.5 + 0.5 * cos(6.28318 * (uv.x + vec3(0.0, 0.33, 0.67))), 1.0);
    dest.rgb *= 0.35 + 0.65 * uv.y;

    vec2 center = vec2(0.5) + 0.12 * vec2(cos(u_time + float(index)), sin(u_time + float(index)));
    float d = length(uv - center);
    float alpha = (1.0 - smoothstep(0.28, 0.4, d)) * 0.85;
    vec4 src = vec4(mix(vec3(0.95, 0.4, 0.1), vec3(0.2, 0.5, 1.0), uv.y), alpha);

    vec4 color = layerMode(index, src, dest);

    vec2 edge = step(vec2(0.97), uv);
    color.rgb *= 1.0 - max(edge.x, edge.y) * 0.85;

    gl_FragColor = vec4(color.rgb, 1.0);
}
