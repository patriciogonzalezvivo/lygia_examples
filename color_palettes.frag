#ifdef GL_ES
precision mediump float;
#endif

uniform sampler2D   u_tex0; // assets/mixbox_lut.png

uniform vec2        u_resolution;
uniform float       u_time;

// Palettes (rows, top->bottom):
// 0 palette (Inigo Quiles cosine palette)
// 1 flexoki (FLEXOKI_* base grays and 400 accent colors)
// 2 ridgway (RIDGWAY_* / plain named colors)
// 3 wada (wada, wadaDyad, wadaTriad, wadaTetrad)
// 4 mixBox (pigment-like mix, LUT in u_tex0) vs mix (below, linear blend)
#define MIXBOX_SRGB
#include "lygia/color/mixBox.glsl"
#include "lygia/color/palette.glsl"
#include "lygia/color/palette/flexoki.glsl"
#include "lygia/color/palette/ridgway.glsl"
#include "lygia/color/palette/wada.glsl"

vec3 flexoki(int i) {
    if (i == 0) return FLEXOKI_PAPER;
    if (i == 1) return FLEXOKI_BASE_100;
    if (i == 2) return FLEXOKI_BASE_300;
    if (i == 3) return FLEXOKI_BASE_500;
    if (i == 4) return FLEXOKI_BASE_700;
    if (i == 5) return FLEXOKI_BLACK;
    if (i == 6) return FLEXOKI_RED_400;
    if (i == 7) return FLEXOKI_ORANGE_400;
    if (i == 8) return FLEXOKI_YELLOW_400;
    if (i == 9) return FLEXOKI_GREEN_400;
    if (i == 10) return FLEXOKI_CYAN_400;
    if (i == 11) return FLEXOKI_BLUE_400;
    if (i == 12) return FLEXOKI_PURPLE_400;
    return FLEXOKI_MAGENTA_400;
}

vec3 ridgway(int i) {
    if (i == 0) return RIDGWAY_ABSINTHE_GREEN;
    if (i == 1) return ACAJOU_RED;
    if (i == 2) return RIDGWAY_ACETIN_BLUE;
    if (i == 3) return RIDGWAY_ACKERMANNS_GREEN;
    if (i == 4) return RIDGWAY_ACONITE_VIOLET;
    if (i == 5) return RIDGWAY_AGERATUM_VIOLET;
    if (i == 6) return ALICE_BLUE;
    return ZINC_ORANGE;
}

void main(void) {
    vec2 st = gl_FragCoord.xy / u_resolution.xy;
    st.y = 1.0 - st.y;

    float row = floor(st.y * 5.0);
    vec2 uv = vec2(st.x, fract(st.y * 5.0));
    vec3 color = vec3(0.0);

    if (row < 1.0) {
        vec3 a = vec3(0.5, 0.5, 0.5);
        vec3 b = vec3(0.5, 0.5, 0.5);
        vec3 c = mix(vec3(1.0, 1.0, 1.0), vec3(1.0, 0.7, 0.4), step(0.5, uv.y));
        vec3 d = mix(vec3(0.0, 0.33, 0.67), vec3(0.0, 0.1, 0.2), step(0.5, uv.y));
        color = palette(uv.x + 0.1 * u_time, a, b, c, d);
    }
    else if (row < 2.0) {
        color = flexoki(int(floor(uv.x * 14.0)));
    }
    else if (row < 3.0) {
        color = ridgway(int(floor(uv.x * 8.0)));
    }
    else if (row < 4.0) {
        // 4 columns: single colors, dyad, triad, tetrad (cycling every second)
        float k = floor(u_time);
        float column = floor(uv.x * 4.0);
        float local = fract(uv.x * 4.0);
        if (column < 1.0) {
            color = wada(int(mod(floor(local * 4.0) + k * 4.0, float(WADA_TOTAL))));
        }
        else if (column < 2.0) {
            ivec2 d = wadaDyad(int(mod(k, float(WADA_DYAD_TOTAL))));
            color = wada(local < 0.5 ? d.x : d.y);
        }
        else if (column < 3.0) {
            ivec3 t = wadaTriad(int(mod(k, float(WADA_TRIAD_TOTAL))));
            float s = floor(local * 3.0);
            color = wada(s < 1.0 ? t.x : (s < 2.0 ? t.y : t.z));
        }
        else {
            ivec4 q = wadaTetrad(int(mod(k, float(WADA_TETRAD_TOTAL))));
            float s = floor(local * 4.0);
            color = wada(s < 1.0 ? q.x : (s < 2.0 ? q.y : (s < 3.0 ? q.z : q.w)));
        }
    }
    else {
        vec3 A = vec3(0.0, 0.2, 0.7);
        vec3 B = vec3(0.95, 0.8, 0.0);
        color = (uv.y < 0.5) ? mixBox(A, B, uv.x) : mix(A, B, uv.x);
    }

    gl_FragColor = vec4(color, 1.0);
}
