#ifdef GL_ES
precision mediump float;
#endif

uniform vec2    u_resolution;
uniform float   u_time;

// 3D SDF solids and operators, one sphere-traced cell each (5x3 grid, left->right, top->bottom):
// arrowSDF, boxFrameSDF, cubeSDF, dodecahedronSDF (+radius overload), ellipsoidSDF,
// icosahedronSDF, linkSDF, octahedronSDF, octogonPrismSDF, tetrahedronSDF,
// opOnion (hollow sphere, cut open), opRound (rounded box), opRevolve (torus from a 2D circle), dodecahedronSDF(p) (default radius)
// Rendering uses the raymarch helpers: raymarchCast, raymarchAO and raymarchFog / raymarchColorFog / raymarchHeightFog.
#define FOG_DENSITY 0.05
#define FOG_FALLOFF 0.35
#define LIGHT_DIRECTION normalize(vec3(0.6, 0.8, -0.5))
#define RAYMARCH_SAMPLES 64
#define RAYMARCH_MIN_DIST 0.5
#define RAYMARCH_MAX_DIST 12.0
#define RAYMARCH_MIN_HIT_DIST 0.001
#include "lygia/sdf/arrowSDF.glsl"
#include "lygia/sdf/boxFrameSDF.glsl"
#include "lygia/sdf/cubeSDF.glsl"
#include "lygia/sdf/dodecahedronSDF.glsl"
#include "lygia/sdf/ellipsoidSDF.glsl"
#include "lygia/sdf/icosahedronSDF.glsl"
#include "lygia/sdf/linkSDF.glsl"
#include "lygia/sdf/octahedronSDF.glsl"
#include "lygia/sdf/octogonPrismSDF.glsl"
#include "lygia/sdf/tetrahedronSDF.glsl"
#include "lygia/sdf/sphereSDF.glsl"
#include "lygia/sdf/opOnion.glsl"
#include "lygia/sdf/opRound.glsl"
#include "lygia/sdf/opRevolve.glsl"
#include "lygia/sdf/boxSDF.glsl"
#include "lygia/sdf/planeSDF.glsl"
#include "lygia/sdf/opUnion.glsl"
#include "lygia/space/rotate.glsl"
#include "lygia/color/space/hsv2rgb.glsl"
#include "lygia/lighting/material/new.glsl"
#include "lygia/lighting/raymarch/cast.glsl"
#include "lygia/lighting/raymarch/ao.glsl"
#include "lygia/lighting/raymarch/fog.glsl"

int gCell = 0;

float solid(int i, vec3 p) {
    if (i == 0) return arrowSDF(p, vec3(-0.6, -0.5, 0.0), vec3(0.6, 0.5, 0.0), 0.12, 0.25, 0.4);
    if (i == 1) return boxFrameSDF(p, vec3(0.5), 0.06);
    if (i == 2) return cubeSDF(p, 0.5);
    if (i == 3) return dodecahedronSDF(p, 0.6);
    if (i == 4) return ellipsoidSDF(p, vec3(0.7, 0.4, 0.5));
    if (i == 5) return icosahedronSDF(p, 0.6);
    if (i == 6) return linkSDF(p, 0.3, 0.4, 0.12);
    if (i == 7) return octahedronSDF(p, 0.6);
    if (i == 8) return octogonPrismSDF(p, 0.5, 0.3);
    if (i == 9) return tetrahedronSDF(p, 0.5);
    if (i == 10) return max(opOnion(sphereSDF(p, 0.6), 0.04), p.y - 0.2);
    if (i == 11) return opRound(boxSDF(p, vec3(0.4)), 0.12);
    if (i == 12) return length(opRevolve(p, 0.5)) - 0.18;
    if (i == 13) return dodecahedronSDF(p);
    return 1.0e3;
}

Material raymarchMap(in vec3 pos) {
    vec3 p = pos;
    p.xz = rotate(p.xz, u_time * 0.6);
    float d = solid(gCell, p);
    vec3 albedo = hsv2rgb(vec3(float(gCell) / 14.0, 0.55, 0.95));
    Material m = materialNew(albedo, 0.5, 0.0, d);
    return m;
}

vec3 calcNormal(vec3 p) {
    vec2 e = vec2(0.001, 0.0);
    return normalize(vec3(
        raymarchMap(p + e.xyy).sdf - raymarchMap(p - e.xyy).sdf,
        raymarchMap(p + e.yxy).sdf - raymarchMap(p - e.yxy).sdf,
        raymarchMap(p + e.yyx).sdf - raymarchMap(p - e.yyx).sdf));
}

void main(void) {
    vec2 st = gl_FragCoord.xy / u_resolution.xy;
    vec2 g = st * vec2(5.0, 3.0);
    vec2 id = floor(g);
    vec2 uv = fract(g) * 2.0 - 1.0;
    gCell = int(id.x) + 5 * (2 - int(id.y));

    vec3 ro = vec3(0.0, 0.9, -2.2);
    vec3 fw = normalize(-ro);
    vec3 ri = normalize(cross(vec3(0.0, 1.0, 0.0), fw));
    vec3 up = cross(fw, ri);
    vec3 rd = normalize(fw * 1.8 + ri * uv.x + up * uv.y);

    vec3 bg = mix(vec3(0.75, 0.82, 0.9), vec3(0.35, 0.45, 0.6), fract(g.y) * 0.8);
    vec3 color = bg;
    Material m = raymarchCast(ro, rd);
    float t = m.sdf;
    if (gCell < 14 && t < RAYMARCH_MAX_DIST && abs(raymarchMap(ro + rd * t).sdf) < 0.02) {
        vec3 pos = ro + rd * t;
        vec3 n = calcNormal(pos);
        vec3 l = LIGHT_DIRECTION;
        float diff = max(dot(n, l), 0.0);
        float occ = raymarchAO(pos, n);
        color = m.albedo.rgb * (0.25 + 0.75 * diff) * occ + 0.15 * pow(max(dot(reflect(rd, n), l), 0.0), 16.0);
        if (id.x < 2.0) color = raymarchFog(color, t);
        else if (id.x < 4.0) color = raymarchColorFog(color, t, rd, l);
        else color = raymarchHeightFog(color, t, ro, rd);
        color = raymarchFog(color, t, ro, rd);
    }
    color *= step(0.02, min(fract(g.x), fract(g.y)));
    gl_FragColor = vec4(pow(color, vec3(0.8)), 1.0);
}
