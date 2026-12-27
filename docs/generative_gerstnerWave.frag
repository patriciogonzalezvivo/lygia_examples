// generative/gerstnerWave: sum of Gerstner waves displacing a water surface, shaded as an ocean seen from above.
// Functions shown: gerstnerWave (position only, position + tangent/binormal, position + normal)
#ifdef GL_ES
precision mediump float;
#endif

uniform vec2        u_resolution;
uniform float       u_time;

#include "lygia/generative/gerstnerWave.glsl"
#include "lygia/space/lookAt.glsl"
#include "lygia/math/saturate.glsl"

// Surface height at the plane point xz, with its normal
float ocean(vec2 xz, out vec3 normal) {
    vec3 tangent = vec3(1.0, 0.0, 0.0);
    vec3 binormal = vec3(0.0, 0.0, 1.0);
    vec3 p = vec3(0.0);
    p += gerstnerWave(xz, vec2(1.0, 0.2), 0.2, 5.0, u_time, tangent, binormal);
    p += gerstnerWave(xz, vec2(0.6, 1.0), 0.15, 3.0, u_time, tangent, binormal);
    p += gerstnerWave(xz, vec2(-0.3, 1.0), 0.1, 2.0, u_time);
    normal = normalize(cross(binormal, tangent));
    return p.y;
}

void main (void) {
    vec2 st = gl_FragCoord.xy / u_resolution;
    vec2 p = st - 0.5;
    vec3 ro = vec3(0.0, 3.0, -5.0);
    vec3 rd = lookAt(vec3(0.0, -0.5, 1.0)) * normalize(vec3(p * 1.4, 1.0));

    vec3 sky = mix(vec3(0.75, 0.85, 1.0), vec3(0.3, 0.5, 0.9), saturate(rd.y * 3.0));
    vec3 color = sky;

    if (rd.y < -0.01) {
        float t = -ro.y / rd.y;
        vec3 q = ro + rd * t;
        vec3 n;
        float h = ocean(q.xz, n);
        // refine the hit once with the wave height
        t = (h - ro.y) / rd.y;
        q = ro + rd * t;
        h = ocean(q.xz, n);

        vec3 l = normalize(vec3(0.4, 0.6, 0.7));
        float fres = pow(1.0 - saturate(dot(n, -rd)), 4.0);
        vec3 deep = vec3(0.02, 0.15, 0.25);
        vec3 shallow = vec3(0.1, 0.5, 0.55);
        vec3 water = mix(deep, shallow, saturate(h * 1.5 + 0.5)) * (0.4 + 0.6 * max(dot(n, l), 0.0));
        water += pow(max(dot(reflect(rd, n), l), 0.0), 30.0) * 0.5;
        color = mix(water, sky, fres * 0.8);
        color = mix(color, sky, saturate(t / 40.0));
    }

    gl_FragColor = vec4(color, 1.0);

    // inset: normal of a single wave through the inout-normal overload (should point mostly up: green)
    if (st.x < 0.2 && st.y > 0.8) {
        vec3 wn;
        gerstnerWave((st - vec2(0.0, 0.8)) * 25.0, vec2(1.0, 0.3), 0.3, 4.0, u_time, wn);
        gl_FragColor = vec4(wn * 0.5 + 0.5, 1.0);
    }
}
