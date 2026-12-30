/** Shared shader code. All colour is linear and tone mapped once, at the very end. */
export const NOISE = /* glsl */ `
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for(int i=0;i<5;i++){ s += a*vn(p); p = mat2(1.6,1.2,-1.2,1.6)*p + 3.1; a *= .5; } return s; }
`;

export const COMMON = /* glsl */ `
precision highp float;
precision highp sampler3D;
uniform vec3 uZen, uMid, uHor, uSunC, uSun, uDustC, uAmb;
uniform float uT, uDust, uNight, uFill, uBreath, uDirt;
uniform vec2 uRes;
uniform sampler3D uVol;
#define PI 3.14159265
${NOISE}
float vol(vec3 p){ return texture(uVol, p).r; }
float smoke(vec3 p){ return vol(p)*.62 + vol(p*2.7 + .3)*.26 + vol(p*6.1 + .7)*.12; }

/** Clear sky, dust haze and the sun, without the storm or clouds. */
vec3 air(vec3 d){
  float h = max(d.y, 0.), s = max(dot(d, uSun), 0.);
  vec3 c = mix(uHor, uMid, 1. - exp(-h*6.5));
  c = mix(c, uZen, 1. - exp(-h*2.1));
  c += uSunC * (pow(s, 5.)*.10 + pow(s, 30.)*.22) * (1. - .8*uNight);
  float veil = uDust * exp(-h * mix(11., 1.1, uDust*uDust));
  vec3 lit = uDustC * (.62 + .75*pow(s, 3.) + 1.5*pow(s, 24.)*(1.-uNight));
  return mix(c, lit, veil * .94);
}
/** Haze between the eye and a point. */
vec3 hazed(vec3 c, vec3 eye, vec3 p){
  vec3 v = p - eye; float D = length(v); vec3 d = v / D;
  float k = 1. - exp(-D * mix(.0011, .0165, uDust*uDust) - max(0., D-60.)*mix(.0005,.004,uDust));
  return mix(c, air(normalize(vec3(d.x, max(d.y, .015), d.z))), k);
}
`;

/** Sand dunes: a gentle windward face, a sharp crest, a steep lee side. */
export const DUNES = /* glsl */ `
float ridge(float x){ x = fract(x); return x < .72 ? pow(smoothstep(0., 1., x/.72)*.4 + (x/.72)*.6, 1.35) : pow(1. - (x-.72)/.28, 1.15); }
float duneH(vec2 p){
  vec2 w = vec2(fbm(p*.011 + 7.), fbm(p*.011 + 31.));
  float amp = .35 + .9*vn(p*.0065 + 4.);
  float a = ridge(dot(p, vec2(.0042, .0118)) + w.x*1.15 + .16) * 13.5 * amp;
  float b = ridge(dot(p, vec2(-.0135, .0262)) + w.y*1.5) * 3.4 * (.3 + vn(p*.017 + 9.));
  float c = fbm(p*.03) * 2.2;
  float far = smoothstep(60., 420., length(p));
  return a*(1. + far*1.5) + b + c;
}`;
