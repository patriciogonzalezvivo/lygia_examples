#ifdef GL_ES
precision mediump float;
#endif

uniform vec2    u_resolution;
uniform float   u_time;

// Shading terms on lit spheres (5x3 grid, left->right, top->bottom):
// row 1 (float / vector overloads): diffuseLambert(L, N), diffuseBurley(NoV, NoL, LoH, roughness),
//        specularPhong(L, N, V, shininess), specularGaussian(NoH, roughness), beckmann(NoH, roughness)
// row 2 (ShadingData overloads): diffuseLambert, diffuseBurley, specularPhong, specularGaussian, specularBeckmann
// row 3: specularPhongRoughness(ShadingData) then 4 plots of beckmann(NoH, roughness) with growing roughness
// The light orbits the sphere.
#include "lygia/math/const.glsl"
#include "lygia/lighting/shadingData/new.glsl"
#include "lygia/lighting/common/beckmann.glsl"
#include "lygia/lighting/diffuse/lambert.glsl"
#include "lygia/lighting/diffuse/burley.glsl"
#include "lygia/lighting/specular/phong.glsl"
#include "lygia/lighting/specular/gaussian.glsl"
#include "lygia/lighting/specular/beckmann.glsl"

void main(void) {
    vec2 st = gl_FragCoord.xy / u_resolution.xy;
    vec2 g = st * vec2(5.0, 3.0);
    vec2 id = floor(g);
    vec2 uv = fract(g);
    int row = 2 - int(id.y);
    int col = int(id.x);
    vec2 p = uv * 2.0 - 1.0;

    float roughness = 0.35;
    vec3 L = normalize(vec3(cos(u_time), sin(u_time * 0.7), 0.8));
    vec3 V = vec3(0.0, 0.0, 1.0);
    vec3 color = vec3(0.05);

    if (row == 2 && col > 0) {
        float r = 0.15 * float(col);
        float f = beckmann(clamp(uv.x, 0.02, 1.0), r);
        float y = clamp(f * 0.15, 0.0, 1.0);
        color = vec3(0.08) + vec3(0.9, 0.6, 0.2) * step(uv.y, y) * (0.4 + 0.6 * uv.y);
    }
    else if (dot(p, p) < 0.8) {
        vec3 N = normalize(vec3(p, sqrt(1.0 - dot(p, p) / 0.8)));
        vec3 H = normalize(L + V);
        float NoV = max(dot(N, V), 0.0);
        float NoL = max(dot(N, L), 0.0);
        float NoH = max(dot(N, H), 0.0);
        float LoH = max(dot(L, H), 0.0);

        ShadingData sd = shadingDataNew();
        sd.V = V; sd.N = N; sd.H = H; sd.L = L;
        sd.NoV = NoV; sd.NoL = NoL; sd.NoH = NoH;
        sd.roughness = roughness;
        sd.linearRoughness = roughness * roughness;

        float v = 0.0;
        if (row == 0) {
            if (col == 0) v = diffuseLambert(L, N);
            else if (col == 1) v = diffuseBurley(NoV, NoL, LoH, roughness * roughness);
            else if (col == 2) v = specularPhong(-L, N, -V, 40.0);
            else if (col == 3) v = specularGaussian(NoH, roughness);
            else v = beckmann(NoH, roughness) * 0.1;
        }
        else if (row == 1) {
            if (col == 0) v = diffuseLambert(sd);
            else if (col == 1) v = diffuseBurley(sd);
            else if (col == 2) { sd.L = -L; sd.V = -V; v = specularPhong(sd); }
            else if (col == 3) v = specularGaussian(sd);
            else v = specularBeckmann(sd) * 0.1;
        }
        else {
            sd.L = -L; sd.V = -V;
            v = specularPhongRoughness(sd);
        }
        color = vec3(clamp(v, 0.0, 1.0));
    }
    gl_FragColor = vec4(color, 1.0);
}
