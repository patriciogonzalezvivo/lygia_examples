#version 120

#ifdef GL_ES
precision mediump float;
#endif

uniform vec2        u_resolution;
uniform float       u_time;

// Transform matrices applied to wireframe cubes and point grids:
// rotate3d, rotate3dY, rotate4dX/Y/Z, scale2d/3d/4d, translate4d

#include "lygia/math/rotate3d.glsl"
#include "lygia/math/rotate3dY.glsl"
#include "lygia/math/rotate4dX.glsl"
#include "lygia/math/rotate4dY.glsl"
#include "lygia/math/rotate4dZ.glsl"
#include "lygia/math/scale2d.glsl"
#include "lygia/math/scale3d.glsl"
#include "lygia/math/scale4d.glsl"
#include "lygia/math/translate4d.glsl"

float segment(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a, ba = b - a;
    float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    return length(pa - ba * h);
}

vec2 project(vec3 v) { return v.xy / (v.z + 3.0); }

vec3 cubeVertex(float i) {
    return vec3(mod(i, 2.0), mod(floor(i / 2.0), 2.0), floor(i / 4.0)) - 0.5;
}

// Wireframe cube transformed by a 4x4 matrix
float cube(vec2 p, mat4 M) {
    float d = 1e3;
    for (int i = 0; i < 8; i++) {
        float fi = float(i);
        vec2 a = project((M * vec4(cubeVertex(fi), 1.0)).xyz);
        d = min(d, length(p - a) - 0.02);
        for (int b = 0; b < 3; b++) {
            float s = pow(2.0, float(b));
            if (mod(floor(fi / s), 2.0) < 0.5) {
                vec2 c = project((M * vec4(cubeVertex(fi + s), 1.0)).xyz);
                d = min(d, segment(p, a, c));
            }
        }
    }
    return d;
}

// Wireframe cube transformed by a 3x3 matrix
float cube(vec2 p, mat3 M) {
    float d = 1e3;
    for (int i = 0; i < 8; i++) {
        float fi = float(i);
        vec2 a = project(M * cubeVertex(fi));
        d = min(d, length(p - a) - 0.02);
        for (int b = 0; b < 3; b++) {
            float s = pow(2.0, float(b));
            if (mod(floor(fi / s), 2.0) < 0.5) {
                vec2 c = project(M * cubeVertex(fi + s));
                d = min(d, segment(p, a, c));
            }
        }
    }
    return d;
}

// 5x5 grid of points on the XY plane transformed by a 4x4 matrix
float points4(vec2 p, mat4 M) {
    float d = 1e3;
    for (int i = 0; i < 5; i++)
        for (int j = 0; j < 5; j++) {
            vec3 v = vec3(float(i) - 2.0, float(j) - 2.0, 0.0) * 0.25;
            d = min(d, length(p - project((M * vec4(v, 1.0)).xyz)));
        }
    return d - 0.02;
}

// 7x7 grid of points in 2D transformed by a 2x2 matrix
float points2(vec2 p, mat2 M) {
    float d = 1e3;
    for (int i = 0; i < 7; i++)
        for (int j = 0; j < 7; j++) {
            vec2 v = (vec2(float(i), float(j)) - 3.0) * 0.1;
            d = min(d, length(p - M * v));
        }
    return d - 0.016;
}

void main(void) {
    vec2 st = gl_FragCoord.xy / u_resolution.xy;
    vec2 q = fract(st * 2.0) * 2.0 - 1.0; // panel coords -1..1
    vec2 panel = floor(st * 2.0);
    float t = u_time;
    float px = 3.0 / u_resolution.y * 2.0;

    float d = 1e3;
    vec3 col = vec3(0.9, 0.45, 0.1);

    if (panel.y > 0.5 && panel.x < 0.5) {
        // top-left: rotate4dX/Y/Z, scale4d(vec3), translate4d(vec3)
        mat4 M = translate4d(vec3(0.0, 0.2 * sin(t), 0.0)) *
                 rotate4dX(t * 0.7) * rotate4dY(t * 0.5) * rotate4dZ(t * 0.3) *
                 scale4d(vec3(1.2, 0.8, 1.0));
        d = cube(q, M);
        col = vec3(1.0, 0.5, 0.2);
    }
    else if (panel.y > 0.5) {
        // top-right: rotate3d about an arbitrary axis, scale3d(float) and scale3d(vec3)
        mat3 M = rotate3d(vec3(1.0, 1.0, 0.3), t) *
                 scale3d(0.6 + 0.3 * sin(t)) *
                 scale3d(vec3(1.0, 1.0 + 0.4 * sin(t * 1.3), 1.0)) *
                 scale3d(1.0, 1.0, 1.0);
        d = cube(q, M);
        col = vec3(0.3, 0.8, 1.0);
    }
    else if (panel.x < 0.5) {
        // bottom-left: translate4d(x,y,z), scale4d(float / x,y,z / x,y,z,w / vec4), rotate4dY
        mat4 M = translate4d(0.0, 0.0, 0.5 * sin(t)) *
                 rotate4dY(t * 0.4) * rotate4dX(0.5) *
                 scale4d(1.0) * scale4d(1.2, 1.2, 1.2) * scale4d(1.0, 1.0, 1.0, 1.0) *
                 scale4d(vec4(1.0 + 0.4 * sin(t), 1.0, 1.0, 1.0));
        d = points4(q, M);
        col = vec3(0.6, 1.0, 0.3);
    }
    else {
        // bottom-right: rotate3dY on a cube plus scale2d on a 2D grid
        mat3 M = rotate3dY(t * 0.8) * scale3d(0.5);
        d = cube(q * 1.0, M);
        float a = t * 0.5;
        mat2 R = mat2(cos(a), sin(a), -sin(a), cos(a));
        mat2 S = scale2d(0.7 + 0.2 * sin(t)) * scale2d(vec2(1.0, 0.8)) * scale2d(1.0, 1.0);
        d = min(d, points2(q * 1.0 + vec2(0.0), R * S) + 0.0);
        col = vec3(0.9, 0.4, 0.9);
    }

    vec3 color = vec3(0.07) + 0.05 * step(0.98, max(abs(q.x), abs(q.y)));
    color = mix(color, col, 1.0 - smoothstep(0.0, 0.012, d));
    gl_FragColor = vec4(color, 1.0);
}
