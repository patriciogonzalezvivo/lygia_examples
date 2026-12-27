// Texture sampling helpers. Panels (left to right, top to bottom):
//   0 sampleBumpMap      1 sampleDerivative   2 sampleFlow   3 sampleFXAA (raw | FXAA)  4 sampleHeatmap (raw | decoded)
//   5 sampleHue          6 normalFromHeightMap 7 sampleNormalMap (lit)  8 sampleYUV     9 sampleQuilt (+ mapQuilt)
// Functions shown: sampleBumpMap(), sampleDerivative(), sampleFlow(), sampleFXAA(), sampleHeatmap(),
//                  sampleHue(), normalFromHeightMap(), sampleNormalMap(), sampleYUV(), sampleQuilt(), mapQuilt()
// Synthetic inputs (heat-map colors, a normal map, Y / UV planes and a quilt) are generated in BUFFER_0..4.
#ifdef GL_ES
precision mediump float;
#endif

uniform sampler2D   u_tex0; // assets/danny.png
uniform sampler2D   u_tex1; // assets/rocks.png
uniform sampler2D   u_tex2; // assets/rock_moss.jpg

uniform sampler2D   u_buffer0;
uniform sampler2D   u_buffer1;
uniform sampler2D   u_buffer2;
uniform sampler2D   u_buffer3;
uniform sampler2D   u_buffer4;

uniform vec2        u_resolution;
uniform float       u_time;

#define SAMPLEBUMPMAP_Z 2.0
#include "lygia/sample.glsl"
#include "lygia/sample/bumpMap.glsl"
#include "lygia/sample/derivative.glsl"
#include "lygia/sample/flow.glsl"
#include "lygia/sample/fxaa.glsl"
#include "lygia/sample/heatmap.glsl"
#include "lygia/sample/hue.glsl"
#include "lygia/sample/normalFromHeightMap.glsl"
#include "lygia/sample/normalMap.glsl"
#include "lygia/sample/yuv.glsl"
#include "lygia/sample/quilt.glsl"

#include "lygia/color/space/hsv2rgb.glsl"
#include "lygia/color/space/rgb2YCbCr.glsl"
#include "lygia/draw/digits.glsl"

const vec2 GRID = vec2(5.0, 2.0);
const vec3 QUILT_TILE = vec3(4.0, 4.0, 16.0);

void main (void) {
    vec3 color = vec3(0.0);
    vec2 pixel = 1.0 / u_resolution;
    vec2 st = gl_FragCoord.xy * pixel;

#if defined(BUFFER_0)
    // rainbow encoded scalar field (inverse of rgb2heat)
    float h = 0.5 + 0.5 * sin(st.x * 9.0 + 2.0 * sin(st.y * 6.0));
    color = hsv2rgb(vec3((1.025 - h) / 1.538461538, 1.0, 1.0));

#elif defined(BUFFER_1)
    // normal map computed from a height map
    color = normalFromHeightMap(u_tex1, st, 12.0) * 0.5 + 0.5;

#elif defined(BUFFER_2)
    // Y plane (luma in red and alpha)
    color = vec3(rgb2YCbCr(texture2D(u_tex0, st).rgb).x, 0.0, 0.0);

#elif defined(BUFFER_3)
    // UV plane (chroma in red and green)
    color = vec3(rgb2YCbCr(texture2D(u_tex0, st).rgb).yz, 0.0);

#elif defined(BUFFER_4)
    // 4x4 quilt: each tile is a view of the image with a different parallax shift
    vec2 cell = floor(st * QUILT_TILE.xy);
    vec2 uv = fract(st * QUILT_TILE.xy);
    float view = (cell.x + cell.y * QUILT_TILE.x) / (QUILT_TILE.z - 1.0) - 0.5;
    float depth = texture2D(u_tex0, uv).r;
    color = texture2D(u_tex0, uv + vec2(view * 0.06 * (depth - 0.3), 0.0)).rgb;

#else
    vec2 cell = floor(st * GRID);
    vec2 uv = fract(st * GRID);
    vec2 px = pixel * GRID;
    float index = cell.x + (1.0 - cell.y) * GRID.x;

    if (index < 0.5) {
        vec3 n = sampleBumpMap(u_tex1, uv, px);
        color = n * 0.5 + 0.5;
    }
    else if (index < 1.5) {
        vec2 d = sampleDerivative(u_tex1, uv, px);
        color = vec3(d * 0.25 + 0.5, 0.5);
    }
    else if (index < 2.5) {
        vec2 dir = vec2(0.0, 0.25);
        color = sampleFlow(u_tex2, uv, dir, u_time * 0.2, 1.0).rgb;
    }
    else if (index < 3.5) {
        vec2 z = uv * 0.12 + vec2(0.52, 0.55);
        vec2 zpx = px * 0.12;
        color = mix(texture2D(u_tex0, z).rgb, sampleFXAA(u_tex0, z, zpx).rgb, step(0.5, uv.x));
        color -= (1.0 - step(px.x, abs(uv.x - 0.5))) * 0.5;
    }
    else if (index < 4.5) {
        float v = sampleHeatmap(u_buffer0, uv);
        float v2 = sampleHeatmap(u_buffer0, uv, 0.0, 1.0);
        color = mix(texture2D(u_buffer0, uv).rgb, vec3(mix(v, v2, 0.5)), step(0.5, uv.x));
    }
    else if (index < 5.5) {
        float hue = sampleHue(u_tex0, uv);
        color = hsv2rgb(vec3(hue, 1.0, 1.0)) * (0.3 + 0.7 * texture2D(u_tex0, uv).r);
    }
    else if (index < 6.5) {
        color = normalFromHeightMap(u_tex1, uv, 8.0, 0.4) * 0.5 + 0.5;
    }
    else if (index < 7.5) {
        vec3 n = normalize(sampleNormalMap(u_buffer1, uv));
        vec3 l = normalize(vec3(cos(u_time), sin(u_time), 0.7));
        color = vec3(0.1 + 0.9 * max(dot(n, l), 0.0));
    }
    else if (index < 8.5) {
        color = sampleYUV(u_buffer2, u_buffer3, uv).rgb;
    }
    else {
        color = sampleQuilt(u_buffer4, vec4(60.0, 1.0, 0.18, 0.0), QUILT_TILE, uv, u_resolution / GRID);
        // quilt layout preview in the corner
        vec2 q = (uv - 0.75) * 4.0;
        if (q.x > 0.0 && q.y > 0.0)
            color = texture2D(u_buffer4, q).rgb;
    }

    color += digits(uv - vec2(0.02), index, 0.0);
    color -= (1.0 - step(px.x * 3.0, fract(st.x * GRID.x))) * 0.5;
    color -= (1.0 - step(px.y * 3.0, fract(st.y * GRID.y))) * 0.5;
#endif

    gl_FragColor = vec4(color, 1.0);
}
