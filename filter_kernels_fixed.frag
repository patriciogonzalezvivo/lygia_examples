#ifdef GL_ES
precision mediump float;
#endif

uniform sampler2D   u_tex0; // assets/danny.png
uniform vec2        u_tex0Resolution;

uniform vec2        u_resolution;
uniform float       u_time;

// Fixed-size filter kernels on one image (5x3 grid, left->right, top->bottom):
// boxBlur5, boxBlur9, boxBlur13, boxBlur2D_fast9, mean4,
// gaussianBlur5, gaussianBlur9, gaussianBlur13, gaussianBlur1D_fast5, gaussianBlur1D_fast9,
// gaussianBlur1D_fast13, edgeSobelDirectional (direction as colour), laplacian_w4, laplacian_w8, laplacian_w12
// laplacian_w4 with padding (4 args) is shown in the lower half of the laplacian_w4 cell.
#include "lygia/filter/boxBlur.glsl"
#include "lygia/filter/boxBlur/2D_fast9.glsl"
#include "lygia/filter/mean.glsl"
#include "lygia/filter/gaussianBlur.glsl"
#include "lygia/filter/gaussianBlur/1D_fast5.glsl"
#include "lygia/filter/gaussianBlur/1D_fast9.glsl"
#include "lygia/filter/gaussianBlur/1D_fast13.glsl"
#include "lygia/filter/edge/sobelDirectional.glsl"
#include "lygia/filter/laplacian.glsl"

void main(void) {
    vec2 st = gl_FragCoord.xy / u_resolution.xy;
    vec2 g = st * vec2(5.0, 3.0);
    vec2 id = floor(g);
    vec2 uv = fract(g);
    int i = int(id.x) + 5 * (2 - int(id.y));

    vec2 pixel = 1.0 / u_tex0Resolution;
    vec2 dir = vec2(1.0, 0.0) * pixel * (4.0 + 3.0 * sin(u_time));
    vec2 dir2 = vec2(2.0) * pixel * (4.0 + 3.0 * sin(u_time));
    vec4 c = vec4(0.0);

    if (i == 0) c = boxBlur5(u_tex0, uv, dir);
    else if (i == 1) c = boxBlur9(u_tex0, uv, dir);
    else if (i == 2) c = boxBlur13(u_tex0, uv, dir);
    else if (i == 3) c = boxBlur2D_fast9(u_tex0, uv, dir2);
    else if (i == 4) c = mean4(u_tex0, uv, dir2);
    else if (i == 5) c = gaussianBlur5(u_tex0, uv, dir);
    else if (i == 6) c = gaussianBlur9(u_tex0, uv, dir);
    else if (i == 7) c = gaussianBlur13(u_tex0, uv, dir);
    else if (i == 8) c = gaussianBlur1D_fast5(u_tex0, uv, dir);
    else if (i == 9) c = gaussianBlur1D_fast9(u_tex0, uv, dir);
    else if (i == 10) c = gaussianBlur1D_fast13(u_tex0, uv, dir);
    else if (i == 11) c = vec4(edgeSobelDirectional(u_tex0, uv, pixel), 1.0);
    else if (i == 12) {
        c = (uv.y > 0.5) ? laplacian_w4(u_tex0, uv, pixel) : laplacian_w4(u_tex0, uv, pixel, 2.0);
        c = vec4(vec3(0.5) + c.rgb, 1.0) * (laplacian_isOutside(uv) ? 0.0 : 1.0);
    }
    else if (i == 13) c = vec4(vec3(0.5) + laplacian_w8(u_tex0, uv, pixel).rgb, 1.0);
    else if (i == 14) c = vec4(vec3(0.5) + laplacian_w12(u_tex0, uv, pixel).rgb, 1.0);

    gl_FragColor = vec4(c.rgb, 1.0);
}
