// Copyright Patricio Gonzalez Vivo, 2022 - http://patriciogonzalezvivo.com/

// Ray / Camera API driving a glass raymarcher:
//   Camera, rayNew, rayDirection, rayCast, raymarchGlass

#ifdef GL_ES
precision highp float;
#endif

uniform vec2    u_resolution;
uniform float   u_time;

#include "lygia/math/saturate.glsl"
#include "lygia/color/space/linear2gamma.glsl"
#include "lygia/sdf.glsl"

// procedural environment: sky gradient with a bright stripe pattern to make refraction readable
vec3 skyEnv(vec3 d) {
    vec3 sky = mix(vec3(0.9, 0.55, 0.3), vec3(0.15, 0.3, 0.7), saturate(d.y * 0.5 + 0.5));
    float stripes = step(0.5, fract(atan(d.z, d.x) * 6.0 / 3.14159265 + d.y * 4.0));
    float floorMask = step(d.y, -0.05);
    vec3 floorCol = vec3(0.15 + 0.6 * stripes);
    return mix(sky * (0.6 + 0.4 * stripes), floorCol, floorMask);
}

#define ENVMAP_FNC(N, R, M) skyEnv(normalize(N))

#define RAYMARCH_MAX_DIST           30.0
#define RAYMARCH_SAMPLES            64
#define RAYMARCH_GLASS_DENSITY      0.35
#define RAYMARCH_GLASS_COLOR        vec3(0.85, 0.95, 1.0)
#define RAYMARCH_GLASS_WAVELENGTH
#define RAYMARCH_GLASS_ENABLE_REFLECTION

#include "lygia/lighting/envMap.glsl"
#include "lygia/lighting/ray.glsl"
#include "lygia/lighting/camera.glsl"
#include "lygia/lighting/ray/new.glsl"
#include "lygia/lighting/ray/direction.glsl"
#include "lygia/lighting/ray/cast.glsl"

vec4 raymarchMap(in vec3 pos) {
    float d = sphereSDF(pos, 1.0);
    d = opSubtraction(sphereSDF(pos - vec3(0.0, 0.0, 0.0), 0.65), d);
    return vec4(vec3(0.8), d);
}

#include "lygia/lighting/raymarch/glass.glsl"

void main(void) {
    vec2 st = gl_FragCoord.xy / u_resolution.xy;
    vec2 pos = st * 2.0 - 1.0;

    Camera cam;
    float a = u_time * 0.4;
    cam.pos = vec3(sin(a), 0.35, cos(a)) * 4.0;
    cam.dir = normalize(-cam.pos);
    cam.up = vec3(0.0, 1.0, 0.0);
    cam.side = normalize(cross(cam.dir, cam.up));
    cam.up = cross(cam.side, cam.dir);
    cam.invhalffov = 1.0 / tan(radians(45.0) * 0.5);
    cam.maxdist = RAYMARCH_MAX_DIST;

    // ray in camera space (-z forward), moved into world space with the camera basis
    Ray ray = rayNew();
    rayDirection(ray, cam.pos, pos, u_resolution, radians(45.0));
    ray.direction = normalize(cam.side * ray.direction.x + cam.up * ray.direction.y + cam.dir * -ray.direction.z);

    vec3 color = raymarchGlass(ray.direction, ray.origin, 1.5, 0.0).rgb;

    // depth slice: faint grid drawn where each ray crosses distance 4.0
    vec3 p = rayCast(ray, 4.0);
    vec2 g = abs(fract(p.xy * 2.0) - 0.5);
    color = mix(color, vec3(1.0), 0.15 * (1.0 - smoothstep(0.0, 0.03, min(g.x, g.y))));

    color = linear2gamma(color);
    gl_FragColor = vec4(color, 1.0);
}
