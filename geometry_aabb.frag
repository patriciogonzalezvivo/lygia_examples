#version 120

#ifdef GL_ES
precision mediump float;
#endif

uniform vec2        u_resolution;
uniform float       u_time;

// Screen-space ray vs AABB test (no raymarching), using lygia/geometry/aabb:
// AABB struct, intersect (vec3 and Ray overloads), aabbCentroid, diagonal, contain, expand, square

#include "lygia/geometry/aabb.glsl"
#include "lygia/math/rotate3dY.glsl"
#include "lygia/math/rotate3dX.glsl"

vec3 boxNormal(AABB b, vec3 p) {
    vec3 q = (p - aabbCentroid(b)) / (diagonal(b) * 0.5);
    return sign(q) * step(0.999, abs(q));
}

vec3 shade(AABB b, vec3 p, vec3 base, vec3 rd) {
    vec3 n = boxNormal(b, p);
    vec3 q = (p - b.min) / diagonal(b);
    // checker on the faces whose frequency follows the box size
    vec3 s = floor(q * diagonal(b) * 6.0);
    float chk = mod(s.x + s.y + s.z, 2.0);
    float l = 0.35 + 0.65 * max(dot(n, normalize(vec3(0.5, 0.8, -0.6))), 0.0);
    return base * l * (0.8 + 0.2 * chk) + 0.15 * pow(1.0 - abs(dot(n, rd)), 3.0);
}

void main(void) {
    vec2 st = (gl_FragCoord.xy - 0.5 * u_resolution.xy) / u_resolution.y;
    float t = u_time;

    // orbiting point P, expands box A and is tested against box B
    vec3 P = vec3(1.4 * cos(t), 0.9 * sin(t * 1.3), 0.8 * sin(t));

    AABB A = AABB(vec3(-1.1, -0.35, -0.35), vec3(-0.3, 0.35, 0.35));
    AABB A0 = A;
    expand(A, P);                       // grow to contain the point

    AABB B = AABB(vec3(0.2, -0.5, -0.5), vec3(0.9, 0.2, 0.5));
    expand(B, 0.05 + 0.05 * sin(t * 2.0)); // inflate by a scalar
    AABB C = AABB(vec3(-0.2, 0.4, 0.0), vec3(0.2, 0.7, 0.3));
    square(C);                          // longest-side cube (inout AABB)
    expand(B, C);                       // union with another box

    mat3 R = rotate3dY(0.6 * sin(t * 0.3) - 0.5) * rotate3dX(-0.45);
    vec3 ro = R * vec3(0.0, 0.0, -4.2);
    vec3 rd = R * normalize(vec3(st, 1.6));

    vec3 color = mix(vec3(0.08, 0.09, 0.14), vec3(0.2, 0.22, 0.3), gl_FragCoord.y / u_resolution.y);
    float best = 1e9;

    vec2 hA = intersect(A, ro, rd);            // vec3 overload
    if (hA.x < hA.y && hA.y > 0.0 && hA.x < best) {
        best = hA.x;
        vec3 base = contain(A0, P) ? vec3(0.3, 1.0, 0.4) : vec3(1.0, 0.45, 0.2);
        color = shade(A, ro + rd * hA.x, base, rd);
    }

    Ray ray = Ray(ro, rd);
    vec2 hB = intersect(B, ray);               // Ray overload
    if (hB.x < hB.y && hB.y > 0.0 && hB.x < best) {
        best = hB.x;
        vec3 base = contain(B, P) ? vec3(1.0, 1.0, 0.3) : vec3(0.25, 0.6, 1.0);
        color = shade(B, ro + rd * hB.x, base, rd);
    }

    // marker at P and centroids (distance from the ray to the point)
    vec3 pts[3];
    pts[0] = P; pts[1] = aabbCentroid(A); pts[2] = aabbCentroid(B);
    for (int i = 0; i < 3; i++) {
        float tp = dot(pts[i] - ro, rd);
        float d = length(ro + rd * tp - pts[i]);
        if (tp > 0.0 && d < 0.05)
            color = i == 0 ? vec3(1.0) : vec3(1.0, 0.1, 0.4);
    }

    gl_FragColor = vec4(color, 1.0);
}
