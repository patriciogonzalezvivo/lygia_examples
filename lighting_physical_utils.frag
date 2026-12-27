// Copyright Patricio Gonzalez Vivo, 2022 - http://patriciogonzalezvivo.com/

// Physical lighting terms in a 4x3 grid of panels (left to right, top to bottom):
//   blackbody, wavelength, exposure, debugCube,
//   ashikhmin, charlie, clampNoV, gtaoMultiBounce,
//   penner, specularWard (along), specularWard (across), lightSpot

#ifdef GL_ES
precision mediump float;
#endif

uniform vec2    u_resolution;
uniform float   u_time;

#include "lygia/math/const.glsl"
#include "lygia/math/saturate.glsl"
#include "lygia/color/space/linear2gamma.glsl"

vec3 g_surface = vec3(0.0);

#define SURFACE_POSITION    g_surface
#define LIGHT_POSITION      vec3(0.8 * cos(u_time), 0.5 * sin(u_time * 1.3), 1.5)
#define LIGHT_COLOR         vec3(1.0, 0.9, 0.7)
#define LIGHT_INTENSITY     4.0
#define LIGHT_DIRECTION     vec3(0.0, 0.0, -1.0)
#define LIGHT_SPOT_CUTOFF   40.0
#define LIGHT_SPOT_FACTOR   25.0
#define LIGHT_SPOT_DISTANCE 6.0

#include "lygia/lighting/blackbody.glsl"
#include "lygia/lighting/wavelength.glsl"
#include "lygia/lighting/exposure.glsl"
#include "lygia/lighting/debugCube.glsl"
#include "lygia/lighting/common/ashikhmin.glsl"
#include "lygia/lighting/common/charlie.glsl"
#include "lygia/lighting/common/clampNoV.glsl"
#include "lygia/lighting/common/gtaoMultiBounce.glsl"
#include "lygia/lighting/common/penner.glsl"
#include "lygia/lighting/specular/ward.glsl"
#include "lygia/lighting/light/spot.glsl"

vec3 sphereNormal(vec2 p) {
    return vec3(p, sqrt(max(1.0 - dot(p, p), 0.0)));
}

void main(void) {
    vec2 st = gl_FragCoord.xy / u_resolution.xy;
    vec2 grid = vec2(4.0, 3.0);
    vec2 cell = floor(st * grid);
    vec2 uv = fract(st * grid);
    float id = cell.x + (grid.y - 1.0 - cell.y) * grid.x;

    vec2 p = uv * 2.0 - 1.0;
    vec3 N = sphereNormal(p);
    vec3 V = vec3(0.0, 0.0, 1.0);
    vec3 L = normalize(vec3(cos(u_time), 0.6 * sin(u_time * 0.7), 0.8));
    vec3 H = normalize(L + V);
    float inSphere = step(dot(p, p), 1.0);
    float NoH = saturate(dot(N, H));
    float NoV = dot(N, V);

    vec3 color = vec3(0.1);

    if (id < 0.5) {
        // blackbody: 1000K -> 40000K
        color = blackbody(mix(1000.0, 40000.0, uv.x));
    }
    else if (id < 1.5) {
        // visible spectrum 380nm -> 780nm
        color = wavelength(mix(380.0, 780.0, uv.x));
    }
    else if (id < 2.5) {
        // exposure: shutter speed 1/1000 -> 1/15 along x, aperture f/2 -> f/16 along y
        float shutter = 1.0 / mix(1000.0, 15.0, uv.x);
        float aperture = mix(2.0, 16.0, uv.y);
        color = vec3(2000.0 * exposure(aperture, shutter, 100.0));
        color *= blackbody(5500.0);
    }
    else if (id < 3.5) {
        // debugCube: pulls the non-dominant components of the direction away from the cube edges
        vec3 d = debugCube(normalize(vec3(p, 1.0)), 64.0, 4.0 * uv.x);
        color = abs(d);
    }
    else if (id < 4.5) {
        // ashikhmin distribution, roughness grows along x
        float r = mix(0.2, 0.9, uv.x);
        color = vec3(ashikhmin(NoH, r)) * inSphere * 0.5;
    }
    else if (id < 5.5) {
        // charlie sheen distribution, roughness grows along x
        float r = mix(0.2, 0.9, uv.x);
        color = vec3(charlie(NoH, r)) * inSphere * 0.5;
    }
    else if (id < 6.5) {
        // clampNoV: 1/NoV explodes at the silhouette without the clamp
        color = vec3(log2(1.0 + 1.0 / clampNoV(NoV)) * 0.25) * inSphere;
        color += vec3(0.0, 0.0, 0.3) * (1.0 - inSphere);
    }
    else if (id < 7.5) {
        // gtaoMultiBounce: visibility along x, albedo along y (row 0: dark, row 1: bright)
        vec3 albedo = mix(vec3(0.1, 0.2, 0.6), vec3(0.9, 0.7, 0.4), uv.y);
        color = gtaoMultiBounce(uv.x, albedo);
    }
    else if (id < 8.5) {
        // penner pre-integrated SSS: NoL along x, curvature along y
        float NoL = mix(-1.0, 1.0, uv.x);
        color = penner(NoL, uv.y);
    }
    else if (id < 10.5) {
        // anisotropic ward highlight, fiber direction rotated 90 degrees between both panels
        vec3 fiber = id < 9.5 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
        float s = specularWard(L, N, V, fiber, 0.15, 0.6);
        color = vec3(0.05) + vec3(1.0, 0.9, 0.8) * s * inSphere;
        color *= inSphere;
    }
    else {
        // spot light over a plane
        g_surface = vec3(p, 0.0);
        vec3 diff, spec;
        lightSpot(vec3(0.8), vec3(1.0), vec3(0.0, 0.0, 1.0), V, 1.0, 0.4, 0.04, diff, spec);
        color = diff + spec;
    }

    // thin separators
    vec2 b = min(uv, 1.0 - uv);
    color *= smoothstep(0.0, 0.015, min(b.x, b.y));

    color = linear2gamma(color);
    gl_FragColor = vec4(color, 1.0);
}
