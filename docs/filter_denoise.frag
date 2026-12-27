// Denoise filters on a noisy image. Panels: noisy | mean | jointBilateral (guided by the clean image) | smartDeNoise
// Functions shown: mean(), jointBilateral(), smartDeNoise()
#ifdef GL_ES
precision mediump float;
#endif

uniform sampler2D   u_tex0; // assets/danny.png
uniform sampler2D   u_buffer0;
uniform vec2        u_resolution;
uniform float       u_time;

#include "lygia/generative/random.glsl"
#include "lygia/sample/clamp2edge.glsl"

#include "lygia/filter/mean.glsl"
#include "lygia/filter/jointBilateral.glsl"
#include "lygia/filter/smartDeNoise.glsl"

#include "lygia/draw/digits.glsl"

void main (void) {
    vec3 color = vec3(0.0);
    vec2 pixel = 1.0 / u_resolution;
    vec2 st = gl_FragCoord.xy * pixel;

#if defined(BUFFER_0)
    // Noisy version of the source image
    vec3 n = vec3(random(vec3(st * 1024.0, 1.0)), random(vec3(st * 1024.0, 2.0)), random(vec3(st * 1024.0, 3.0)));
    color = texture2D(u_tex0, st).rgb + 0.3 * (n - 0.5);

#else
    float ix = floor(st.x * 4.0);
    vec2 uv = vec2(fract(st.x * 4.0), st.y);
    vec2 tpixel = pixel * vec2(4.0, 1.0);

    if (ix < 0.5)
        color = texture2D(u_buffer0, uv).rgb;

    else if (ix < 1.5)
        color = mean(u_buffer0, uv, tpixel).rgb;

    else if (ix < 2.5)
        // guide = clean image
        color = jointBilateral(u_buffer0, u_tex0, uv, tpixel, 9).rgb;

    else
        color = smartDeNoise(u_buffer0, uv, tpixel, 5.0, 2.0, 0.2).rgb;

    color += digits(vec2(fract(st.x * 4.0), st.y) - vec2(0.02), ix, 0.0);
    color -= step(1.0 - tpixel.x * 2.0, fract(st.x * 4.0)) * 0.5;
#endif

    gl_FragColor = vec4(color, 1.0);
}
