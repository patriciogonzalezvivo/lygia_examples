#ifdef GL_ES
precision mediump float;
#endif

uniform vec2    u_resolution;
uniform vec2    u_mouse;
uniform float   u_time;

varying vec2    v_texcoord;

#include "lygia/draw/char.glsl"
#include "lygia/generative/random.glsl"

void main(void) {
    vec4 color = vec4(vec3(0.0), 1.0);
    vec2 pixel = 1.0/u_resolution.xy;
    vec2 st = gl_FragCoord.xy * pixel;
    vec2 uv = v_texcoord;

    int char_code[13];
    char_code[0] = CHAR_H;
    char_code[1] = CHAR_E;
    char_code[2] = CHAR_L;
    char_code[3] = CHAR_L;
    char_code[4] = CHAR_O;
    char_code[5] = CHAR_COMMA;
    char_code[6] = CHAR_SPACE;
    char_code[7] = CHAR_W;
    char_code[8] = CHAR_O;
    char_code[9] = CHAR_R;
    char_code[10] = CHAR_L;
    char_code[11] = CHAR_D;
    char_code[12] = CHAR_EXCLAMATION;

    uv *= vec2(13.0, 8.0);
    vec2 uv_f = fract(uv);
    vec2 uv_i = floor(uv);

    int index = int(uv_i.x);

    // #if defined(PLATFORM_WEBGL)
    int c = 0;
    for (int i = 0; i < 13; i++) {
        if (i == index) 
            c = char_code[i];
    }
    // #else
    // int c = char_code[index];
    // #endif

    color.rgb += drawChar(uv_f, c) * (uv_i.y / 8.0);

    gl_FragColor = color;
}
