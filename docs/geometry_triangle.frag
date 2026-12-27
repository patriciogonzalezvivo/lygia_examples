#version 120

#ifdef GL_ES
precision mediump float;
#endif

uniform vec2        u_resolution;
uniform float       u_time;

// lygia/geometry/triangle in four panels:
// TL: ray vs triangle: intersect (3 overloads), normal, barycentric(tri, pos), area
// TR: distanceSq, signedDistance (both overloads) on a slice plane, with iso-lines
// BL: closestPoint (both overloads) and contain for an orbiting point
// BR: barycentric(tri), triangleCentroid, area, 2D barycentric colouring

#include "lygia/geometry/triangle.glsl"
#include "lygia/geometry/triangle/triangle.glsl"
#include "lygia/geometry/triangle/area.glsl"
#include "lygia/geometry/triangle/barycentric.glsl"
#include "lygia/geometry/triangle/centroid.glsl"
#include "lygia/geometry/triangle/closestPoint.glsl"
#include "lygia/geometry/triangle/contain.glsl"
#include "lygia/geometry/triangle/distanceSq.glsl"
#include "lygia/geometry/triangle/intersect.glsl"
#include "lygia/geometry/triangle/normal.glsl"
#include "lygia/geometry/triangle/signedDistance.glsl"
#include "lygia/math/rotate3dY.glsl"
#include "lygia/math/rotate3dX.glsl"

float segDist(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a, ba = b - a;
    return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
}

void main(void) {
    vec2 st = gl_FragCoord.xy / u_resolution.xy;
    vec2 panel = floor(st * 2.0);
    vec2 q = fract(st * 2.0) * 2.0 - 1.0;
    float t = u_time;
    float px = 2.0 / (u_resolution.y * 0.5);

    mat3 R = rotate3dY(t * 0.6) * rotate3dX(0.4 * sin(t * 0.4));
    Triangle tri = Triangle(R * vec3(-0.8, -0.6, 0.0), R * vec3(0.8, -0.5, 0.2), R * vec3(0.1, 0.8, -0.1));
    Triangle slice = Triangle(vec3(-0.7, -0.6, 0.0), vec3(0.75, -0.5, 0.0), vec3(0.0, 0.75, 0.0));

    vec3 color = vec3(0.08);

    if (panel.y > 0.5 && panel.x < 0.5) {
        // TL: ray vs triangle
        vec3 ro = vec3(0.0, 0.0, -3.0);
        vec3 rd = normalize(vec3(q, 2.0));
        vec3 hit = vec3(0.0);
        float th = intersect(tri, ro, rd, hit);          // origin, direction, out point
        float th2 = intersect(tri, Ray(ro, rd));         // Ray only
        vec3 hit2;
        float th3 = intersect(tri, Ray(ro, rd), hit2);   // Ray + out point
        if (th < 1e6 && th2 < 1e6 && abs(th3 - th) < 1e-3) {
            vec3 p = ro + rd * th;
            vec3 n = normal(tri);
            n *= -sign(dot(n, rd));
            vec3 bc = barycentric(tri, p);
            float l = 0.4 + 0.6 * max(dot(n, normalize(vec3(-0.3, 0.6, -0.8))), 0.0);
            vec3 base = bc / max(bc.x + bc.y + bc.z, 1e-4);
            color = base * l + 0.15 * (1.0 - smoothstep(0.0, 0.03, min(min(bc.x, bc.y), bc.z)));
        } else {
            color = vec3(0.1, 0.11, 0.16);
        }
    }
    else if (panel.y > 0.5) {
        // TR: distance field on a slice of the triangle plane
        vec3 p = vec3(q, 0.15 * sin(t));
        float d = sqrt(distanceSq(slice, p));             // distanceSq is squared: take the root for iso-lines
        float sd = signedDistance(slice, p);              // normal computed internally
        float sd2 = signedDistance(slice, normal(slice), p); // explicit normal
        float iso = 0.5 + 0.5 * cos(sd2 * 60.0);
        color = (sd > 0.0 ? vec3(0.9, 0.5, 0.2) : vec3(0.2, 0.6, 0.95)) * (0.35 + 0.65 * iso);
        color = mix(color, vec3(1.0), 1.0 - smoothstep(0.0, 0.02, d - 0.0 * sd2 + 0.0));
    }
    else if (panel.x < 0.5) {
        // BL: closest point on the triangle for an orbiting point
        vec3 p = vec3(0.9 * cos(t), 0.9 * sin(t * 1.3), 0.4);
        vec3 c1 = closestPoint(slice, p);                  // normal computed internally
        vec3 c2 = closestPoint(slice, normal(slice), p);    // explicit normal
        bool in3 = contain(slice, vec3(c1.xy, 0.0));
        vec2 a = slice.a.xy, b = slice.b.xy, c = slice.c.xy;
        float e = min(min(segDist(q, a, b), segDist(q, b, c)), segDist(q, c, a));
        color = vec3(0.12) + vec3(0.2, 0.2, 0.3) * (1.0 - smoothstep(0.0, px * 2.0, e));
        color = mix(color, in3 ? vec3(0.3, 1.0, 0.4) : vec3(1.0, 0.4, 0.2), 1.0 - smoothstep(0.0, px * 1.5, segDist(q, p.xy, c1.xy)));
        color = mix(color, vec3(1.0), 1.0 - smoothstep(0.02, 0.025, length(q - p.xy)));
        color = mix(color, vec3(1.0, 0.1, 0.4), 1.0 - smoothstep(0.03, 0.035, length(q - c2.xy)));
        if (contain(slice, vec3(q, 0.0)) && !in3) color += 0.05;
    }
    else {
        // BR: barycentric / centroid / area
        vec3 bc = barycentric(slice, vec3(q, 0.0));
        float inTri = contain(slice, vec3(q, 0.0)) ? 1.0 : 0.15;
        color = bc * inTri;
        vec3 w = barycentric(slice);                        // coordinates of the triangle itself
        vec3 ce = triangleCentroid(slice);
        color = mix(color, vec3(1.0), 1.0 - smoothstep(0.03, 0.035, length(q - ce.xy)));
        // area bar
        float ar = area(slice);
        if (q.y < -0.92 && q.x > -0.95 && q.x < -0.95 + ar) color = vec3(1.0, 0.9, 0.3);
        color += 0.0 * w;
    }

    gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
