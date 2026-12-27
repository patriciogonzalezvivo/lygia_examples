#ifdef GL_ES
precision mediump float;
#endif

uniform sampler2D   u_tex0; // assets/noise_blue.png
uniform vec2        u_tex0Resolution;

uniform vec2        u_resolution;
uniform float       u_time;

// A smooth ramp quantised to few levels (DITHER_PRECISION) and dithered with each method (rows, top->bottom):
// none (just decimate), ditherShift, ditherVlachos, ditherTriangleNoise, ditherInterleavedGradientNoise, ditherBlueNoise
// Left half: vec3 grey ramp; right half: coloured vec4 ramp (alpha untouched). Bottom of the screen: float overloads
// with explicit precision.
#define DITHER_PRECISION 4
#define BLUENOISE_TEXTURE u_tex0
#define BLUENOISE_TEXTURE_RESOLUTION u_tex0Resolution
#include "lygia/math/decimate.glsl"
#include "lygia/color/dither/shift.glsl"
#include "lygia/color/dither/vlachos.glsl"
#include "lygia/color/dither/triangleNoise.glsl"
#include "lygia/color/dither/interleavedGradientNoise.glsl"
#include "lygia/color/dither/blueNoise.glsl"
#include "lygia/color/space/hsv2rgb.glsl"

void main(void) {
    vec2 st = gl_FragCoord.xy / u_resolution.xy;
    vec2 pix = gl_FragCoord.xy;
    const int P = 4;
    const float PF = 4.0;

    float rows = 6.0;
    float r = floor((1.0 - st.y) * rows);
    float x = st.x * 2.0;
    bool left = x < 1.0;
    float t = fract(x);

    vec3 ramp3 = vec3(t);
    vec4 ramp4 = vec4(hsv2rgb(vec3(0.6, 0.8, t)), 1.0);
    vec3 c = left ? ramp3 : ramp4.rgb;

    if (r < 0.5)      c = decimate(c, PF);
    else if (r < 1.5) c = left ? ditherShift(ramp3, pix, P) : ditherShift(ramp4, pix).rgb;
    else if (r < 2.5) c = left ? ditherVlachos(ramp3, pix, P) : ditherVlachos(ramp4, pix).rgb;
    else if (r < 3.5) c = left ? ditherTriangleNoise(ramp3, pix, P) : ditherTriangleNoise(ramp4, pix).rgb;
    else if (r < 4.5) c = left ? ditherInterleavedGradientNoise(ramp3, pix, P) : ditherInterleavedGradientNoise(ramp4, pix).rgb;
    else {
        float f = ditherBlueNoise(u_tex0, t, pix, P);
        c = left ? ditherBlueNoise(u_tex0, ramp3, pix, P) : vec3(f) * vec3(0.4, 0.7, 1.0);
        c = left ? c : ditherBlueNoise(u_tex0, ramp4, pix).rgb;
    }
    gl_FragColor = vec4(c, 1.0);
}
