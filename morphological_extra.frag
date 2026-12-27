// Morphological / motion extras. Panels (left to right, top to bottom):
//   0 alphaHashing (stable stochastic alpha)    1 alphaHashingTest (discard)   2 jumpFlood (SDF of the flower's alpha)
//   3 lucasKanade (flow of a moving image)      4 pyramid (poisson fill)       5 sampleOpticalFlow (decoded flow)
// Functions shown: alphaHashing(), alphaHashingTest(), jumpFloodCalcIterTotal(), jumpFloodCalcIter(),
//                  jumpFloodEncode(), jumpFloodIterate(), jumpFloodSdf(), lucasKanade(), pyramid(),
//                  sampleOpticalFlow()
// Passes: BUFFER_0/1 current/previous frame, BUFFER_2 flow encoded as color,
//         DOUBLE_BUFFER_0 jump flooding, PYRAMID_0/PYRAMID_ALGORITHM convolution pyramid.
#ifdef GL_ES
precision mediump float;
#endif

uniform sampler2D   u_tex0; // assets/flower.png (alpha)
uniform sampler2D   u_tex1; // assets/danny.png

uniform sampler2D   u_buffer0;
uniform sampler2D   u_buffer1;
uniform sampler2D   u_buffer2;
uniform sampler2D   u_doubleBuffer0;

uniform sampler2D   u_pyramid0;
uniform sampler2D   u_pyramidTex0;
uniform sampler2D   u_pyramidTex1;
uniform bool        u_pyramidUpscaling;

uniform vec2        u_resolution;
uniform float       u_time;
uniform int         u_frame;

#define LUCASKANADE_RADIUS 3
#include "lygia/math/const.glsl"
#include "lygia/math/saturate.glsl"
#include "lygia/generative/random.glsl"
#include "lygia/color/space/hsv2rgb.glsl"
#include "lygia/draw/digits.glsl"

#include "lygia/morphological/alphaHashing.glsl"
#include "lygia/morphological/jumpFlood.glsl"
#include "lygia/morphological/lucasKanade.glsl"
#include "lygia/morphological/pyramid.glsl"
#include "lygia/sample/opticalFlow.glsl"

const vec2 GRID = vec2(3.0, 2.0);
const float SHIFT = 1.5; // texels per frame of the moving image

vec2 motion(float t) { return vec2(cos(t), sin(t)); }

float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

void main (void) {
    vec4 color = vec4(0.0, 0.0, 0.0, 1.0);
    vec2 pixel = 1.0 / u_resolution;
    vec2 st = gl_FragCoord.xy * pixel;
    float frame = float(u_frame);

#if defined(BUFFER_0)
    // current frame: image displaced along the motion direction
    color = vec4(vec3(luma(texture2D(u_tex1, st - motion(u_time) * SHIFT * pixel).rgb)), 1.0);

#elif defined(BUFFER_1)
    // previous frame
    color = vec4(vec3(luma(texture2D(u_tex1, st).rgb)), 1.0);

#elif defined(BUFFER_2)
    // lucasKanade flow encoded the way sampleOpticalFlow() decodes it (hue = angle, saturation = length)
    vec2 f = lucasKanade(u_buffer0, u_buffer1, st, pixel) / (SHIFT * 1.5);
    float a = atan(-f.y, f.x);
    color = vec4(hsv2rgb(vec3((a / PI + 1.0) * 0.5, saturate(length(f)), 1.0)), 1.0);

#elif defined(DOUBLE_BUFFER_0)
    // one jump flooding step per frame: seeds first, then iterate, then hold at jump = 1
    float total = jumpFloodCalcIterTotal(u_resolution);
    if (frame < 1.0)
        color = jumpFloodEncode(u_tex0, st);
    else if (frame <= total)
        color = jumpFloodIterate(u_doubleBuffer0, st, pixel, total, frame - 1.0);
    else
        color = jumpFloodIterate(u_doubleBuffer0, st, pixel, 1.0);

#elif defined(PYRAMID_0)
    // sparse random samples of the image: alpha marks the known pixels
    vec4 c = texture2D(u_tex1, st);
    float known = step(0.985, random(floor(st * 128.0)));
    color = vec4(c.rgb * known, known);

#elif defined(PYRAMID_ALGORITHM)
    // pyramid() = down/upscale + normalization by the weight stored in alpha
    color = pyramid(u_pyramidTex0, u_pyramidTex1, st, pixel, u_pyramidUpscaling);

#else
    vec2 cell = floor(st * GRID);
    vec2 uv = fract(st * GRID);
    vec2 px = pixel * GRID;
    float index = cell.x + (1.0 - cell.y) * GRID.x;
    vec3 img = texture2D(u_tex1, uv).rgb;

    if (index < 0.5) {
        // alpha gradient resolved with hashed alpha: stable noise, no flicker
        float alpha = uv.x;
        float threshold = alphaHashing(vec3(uv * 4.0, 0.5), 1.0);
        color.rgb = mix(vec3(0.1), img, step(threshold, alpha));
    }
    else if (index < 1.5) {
        // discard on a pixel by pixel basis (cleared pixels stay black)
        alphaHashingTest(vec3(uv * 4.0, 0.5), 0.2 + 0.8 * uv.y);
        color.rgb = img;
    }
    else if (index < 2.5) {
        float sdf = jumpFloodSdf(u_doubleBuffer0, uv);
        float inside = step(0.5, texture2D(u_tex0, uv).a);
        color.rgb = mix(hsv2rgb(vec3(0.6 - sdf * 0.8, 0.8, 0.5 + 0.5 * fract(sdf * 40.0))), texture2D(u_tex0, uv).rgb, inside);
    }
    else if (index < 3.5) {
        vec2 f = lucasKanade(u_buffer0, u_buffer1, uv, px) / SHIFT;
        color.rgb = vec3(f * 0.5 + 0.5, 0.5);
    }
    else if (index < 4.5) {
        color.rgb = mix(img * step(0.985, random(floor(uv * 128.0))),
                        texture2D(u_pyramid0, uv).rgb, step(0.5, uv.x));
    }
    else {
        vec2 f = sampleOpticalFlow(u_buffer2, uv);
        color.rgb = vec3(f * 0.5 + 0.5, 0.5);
        // same flow as a displacement of the image (max 8 texels)
        color.rgb = mix(color.rgb, texture2D(u_tex1, uv - sampleOpticalFlow(u_buffer2, uv, u_resolution / GRID, 8.0)).rgb, step(0.5, uv.x));
    }

    color.rgb += digits(uv - vec2(0.02), index, 0.0);
    color.rgb -= (1.0 - step(px.x * 3.0, fract(st.x * GRID.x))) * 0.5;
    color.rgb -= (1.0 - step(px.y * 3.0, fract(st.y * GRID.y))) * 0.5;
#endif

    gl_FragColor = color;
}
