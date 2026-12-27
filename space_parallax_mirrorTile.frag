#ifdef GL_ES
precision mediump float;
#endif

uniform sampler2D   u_tex0; // assets/rocks.png
uniform vec2        u_tex0Resolution;

uniform vec2        u_resolution;
uniform float       u_time;

// Texture-coordinate tricks (3x2 grid, left->right, top->bottom):
// row 1: parallaxMapping_relief, parallaxMapping_occlusion (the texture red channel is the height field,
//        view vector orbits with time), plain texture for comparison
// row 2: mirrorXTile, mirrorYTile, mirrorTile (the last one only as a reference for the 2 others)
#define PARALLAXMAPPING_OCCLUSION
#define PARALLAXMAPPING_SCALE 0.15
#define PARALLAXMAPPING_NUMSEARCHES 20.0
#include "lygia/space/parallaxMapping.glsl"
#include "lygia/space/mirrorTile.glsl"

void main(void) {
    vec2 st = gl_FragCoord.xy / u_resolution.xy;
    vec2 g = st * vec2(3.0, 2.0);
    vec2 id = floor(g);
    vec2 uv = fract(g);
    int i = int(id.x) + 3 * (1 - int(id.y));

    vec3 V = normalize(vec3(cos(u_time) * 0.8, sin(u_time) * 0.8, 1.0));
    float h = 0.0;
    vec3 color = vec3(0.0);

    if (i == 0) {
        vec2 t = parallaxMapping_relief(u_tex0, V, uv, h);
        color = texture2D(u_tex0, t).rgb * (0.6 + 0.4 * h);
    }
    else if (i == 1) {
        vec2 t = parallaxMapping_occlusion(u_tex0, V, uv, h);
        color = texture2D(u_tex0, t).rgb * (0.6 + 0.4 * h);
    }
    else if (i == 2) {
        color = texture2D(u_tex0, uv).rgb;
    }
    else {
        vec2 p = uv * 2.0 + vec2(0.0, 0.0);
        vec4 t = vec4(0.0);
        if (i == 3) t = mirrorXTile(p * 1.5);
        else if (i == 4) t = mirrorYTile(p * 1.5);
        else t = mirrorTile(p * 1.5);
        vec2 q = (i == 3) ? vec2(t.x, fract(p.y * 1.5)) : (i == 4) ? vec2(fract(p.x * 1.5), t.y) : t.xy;
        color = texture2D(u_tex0, q).rgb;
    }
    color *= step(0.01, min(uv.x, uv.y));
    gl_FragColor = vec4(color, 1.0);
}
