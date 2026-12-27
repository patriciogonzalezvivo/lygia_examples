// space extras (3x3 panels over assets/danny.png)
// Row 1 (bottom): flipY | kaleidoscope | unratio
// Row 2: polar2cart (2D spiral) | decimateNormal (left: smooth, right: decimated) | parallaxMapping (left: simple, right: steep)
// Row 3 (top): displace (heightmap ray-march) | rotateX/Y/Z + polar2cart 3D (sphere points) | eulerView + viewZ2depth
#ifdef GL_ES
precision mediump float;
#endif

uniform sampler2D   u_tex0;
uniform vec2        u_resolution;
uniform float       u_time;

#define CAMERA_NEAR_CLIP 0.5
#define CAMERA_FAR_CLIP 20.0
#define PARALLAXMAPPING_SCALE 0.12
#define DISPLACE_DEPTH 0.4

#include "lygia/space/flipY.glsl"
#include "lygia/space/kaleidoscope.glsl"
#include "lygia/space/unratio.glsl"
#include "lygia/space/polar2cart.glsl"
#include "lygia/space/decimateNormal.glsl"
#include "lygia/space/parallaxMapping.glsl"
#include "lygia/space/displace.glsl"
#include "lygia/space/rotateX.glsl"
#include "lygia/space/rotateY.glsl"
#include "lygia/space/rotateZ.glsl"
#include "lygia/space/eulerView.glsl"
#include "lygia/space/viewZ2depth.glsl"

vec3 tex(vec2 uv) {
    vec3 c = texture2D(u_tex0, uv).rgb;
    return c * step(0.0, min(uv.x, uv.y)) * step(max(uv.x, uv.y), 1.0);
}

float dots(vec2 p, vec2 c, float r) {
    return smoothstep(r, r * 0.5, length(p - c));
}

void main (void) {
    vec2 st = gl_FragCoord.xy / u_resolution;
    vec2 cell = floor(st * 3.0);
    vec2 uv = fract(st * 3.0);
    float idx = cell.x + cell.y * 3.0;
    float t = u_time;
    vec3 color = vec3(0.0);

    if (idx < 0.5) {
        // flipY on vec2 / vec4
        vec2 f = flipY(uv);
        vec4 f4 = flipY(vec4(uv, 0.0, 1.0));
        color = (uv.x < 0.5) ? tex(f) : tex(f4.xy);
    }
    else if (idx < 1.5) {
        color = tex(kaleidoscope(uv, 6.0, t * 0.3));
    }
    else if (idx < 2.5) {
        // unratio un-fixes an aspect ratio of 2:1
        color = tex(unratio(uv, vec2(1.0, 0.5)));
    }
    else if (idx < 3.5) {
        // polar2cart: Archimedean spiral and a ring
        float d = 0.0;
        for (int i = 0; i < 60; i++) {
            float f = float(i) / 60.0;
            vec2 c = polar2cart(vec2(f * 18.85 + t, f * 0.45)) + 0.5;
            d = max(d, dots(uv, c, 0.03));
        }
        for (int i = 0; i < 16; i++) {
            float f = float(i) / 16.0;
            d = max(d, 0.6 * dots(uv, polar2cart(vec2(f * 6.2831853 - t, 0.48)) + 0.5, 0.02));
        }
        color = vec3(d) * vec3(1.0, 0.7, 0.3) + vec3(0.05, 0.05, 0.1);
    }
    else if (idx < 4.5) {
        vec2 p = uv * 2.0 - 1.0;
        float r = length(p);
        if (r < 0.95) {
            vec3 n = vec3(p, sqrt(1.0 - r * r));
            n = normalize(n + vec3(0.0, 0.0, 0.0));
            vec3 nd = (uv.x < 0.5) ? n : decimateNormal(n, 4.0);
            color = nd * 0.5 + 0.5;
        }
        color *= step(0.01, abs(uv.x - 0.5));
    }
    else if (idx < 5.5) {
        vec3 V = normalize(vec3(sin(t) * 0.8, cos(t * 0.7) * 0.8, 1.0));
        float h = 0.0;
        vec2 p;
        if (uv.x < 0.5)
            p = parallaxMapping_simple(u_tex0, V, uv, h);
        else
            p = parallaxMapping_steep(u_tex0, V, uv, h);
        color = tex(p) * step(0.01, abs(uv.x - 0.5));
    }
    else if (idx < 6.5) {
        // the heightmap covers the XY plane centered at the origin; the hit xy comes back in UV space
        vec3 ro = vec3(sin(t) * 0.25, cos(t) * 0.25, 1.6);
        vec3 rd = normalize(vec3(-ro.xy * 0.5 + (uv - 0.5) * 0.9, -1.0));
        vec3 hit = displace(u_tex0, ro, rd);
        color = tex(hit.xy) * (0.4 + 0.8 * hit.z / DISPLACE_DEPTH);
    }
    else if (idx < 7.5) {
        // sphere points on a lat/long grid (polar2cart 3D) rotated by rotateX/Y/Z
        vec2 p = uv * 2.0 - 1.0;
        float d = 0.0;
        for (int i = 1; i < 12; i++) {
            for (int j = 0; j < 24; j++) {
                float phi = float(i) / 12.0 * 3.1415926;
                float theta = float(j) / 24.0 * 6.2831853;
                vec3 q = polar2cart(0.8, phi, theta);
                q = rotateX(q, t * 0.5);
                q = rotateY(q, t * 0.7, vec3(0.0));
                q = rotateZ(q, t * 0.3);
                q = rotateX(vec4(q, 1.0), 0.4).xyz;
                d = max(d, dots(p, q.xy, 0.07) * (0.35 + 0.65 * (q.z * 0.5 + 0.5)));
            }
        }
        color = vec3(d) * vec3(0.4, 0.8, 1.0);
    }
    else {
        // camera placed with eulerView; ray-cast a checkered floor, shown as viewZ2depth
        mat4 V = eulerView(vec3(0.0, 1.5, 0.0), vec3(-0.45, sin(t * 0.4) * 0.5, 0.0));
        vec2 p = uv * 2.0 - 1.0;
        vec3 rd = (V * vec4(normalize(vec3(p, -1.5)), 0.0)).xyz;
        vec3 ro = vec3(0.0, 1.5, 0.0);
        float tt = -ro.y / min(rd.y, -1e-4);
        if (tt > 0.0) {
            vec3 hit = ro + rd * tt;
            vec3 fwd = (V * vec4(0.0, 0.0, -1.0, 0.0)).xyz;
            float viewZ = -dot(hit - ro, fwd); // view space looks down -Z
            float depth = viewZ2depth(viewZ, CAMERA_NEAR_CLIP, CAMERA_FAR_CLIP);
            float depth2 = viewZ2depth(viewZ);
            float chk = mod(floor(hit.x * 1.5) + floor(hit.z * 1.5), 2.0);
            color = (uv.x > 0.5) ? vec3(depth2) : vec3(chk * 0.5 + 0.25) * (1.0 - depth);
        }
    }

    color *= step(0.01, min(uv.x, uv.y)) ;
    gl_FragColor = vec4(color, 1.0);
}
