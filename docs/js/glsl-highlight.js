// Minimal GLSL syntax highlighter (no dependencies). highlight(source) returns HTML.
const KEYWORDS = new Set(('attribute const uniform varying buffer shared coherent volatile restrict readonly writeonly layout centroid flat smooth noperspective patch sample break continue do for while switch case default if else subroutine in out inout invariant precise discard return struct true false highp mediump lowp precision').split(' '));
const TYPES = new Set(('void bool int uint float double vec2 vec3 vec4 dvec2 dvec3 dvec4 bvec2 bvec3 bvec4 ivec2 ivec3 ivec4 uvec2 uvec3 uvec4 mat2 mat3 mat4 mat2x2 mat2x3 mat2x4 mat3x2 mat3x3 mat3x4 mat4x2 mat4x3 mat4x4 sampler1D sampler2D sampler3D samplerCube sampler2DShadow sampler2DArray isampler2D usampler2D').split(' '));
const BUILTINS = new Set(('radians degrees sin cos tan asin acos atan sinh cosh tanh pow exp log exp2 log2 sqrt inversesqrt abs sign floor ceil fract mod min max clamp mix step smoothstep length distance dot cross normalize faceforward reflect refract matrixCompMult transpose determinant inverse lessThan lessThanEqual greaterThan greaterThanEqual equal notEqual any all not texture2D texture3D textureCube texture textureLod texelFetch dFdx dFdy fwidth round trunc isnan isinf floatBitsToInt intBitsToFloat gl_FragColor gl_FragCoord gl_Position gl_FragData').split(' '));

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const span = (cls, s) => `<span class="${cls}">${esc(s)}</span>`;

// comment | string | preprocessor line | number | identifier | anything else
const TOKEN = /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|("(?:[^"\\\n]|\\.)*"?)|(^[ \t]*#[^\n]*)|(\b(?:0[xX][0-9a-fA-F]+[uU]?|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?[fFuU]?)\b)|([A-Za-z_]\w*)|([\s\S])/gm;

export function highlight(src) {
    let out = '';
    TOKEN.lastIndex = 0;
    for (let m; (m = TOKEN.exec(src)); ) {
        if (m[1] !== undefined) out += span('tok-comment', m[1]);
        else if (m[2] !== undefined) out += span('tok-string', m[2]);
        else if (m[3] !== undefined) out += span('tok-pre', m[3]);
        else if (m[4] !== undefined) out += span('tok-num', m[4]);
        else if (m[5] !== undefined) {
            const w = m[5];
            if (KEYWORDS.has(w)) out += span('tok-kw', w);
            else if (TYPES.has(w)) out += span('tok-type', w);
            else if (BUILTINS.has(w)) out += span('tok-builtin', w);
            else if (w.startsWith('u_')) out += span('tok-uniform', w);
            else if (w.startsWith('v_')) out += span('tok-varying', w);
            else if (src[TOKEN.lastIndex] === '(' ) out += span('tok-fn', w);
            else out += esc(w);
        } else out += esc(m[6]);
    }
    return out;
}
