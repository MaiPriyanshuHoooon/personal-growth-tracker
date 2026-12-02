export const glslCommon = `
uniform float uTime;
uniform vec2 uResolution;
uniform float uDensity;
uniform float uSpeed;
uniform vec3 uTint;

float hash11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float hash21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 hash22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec4 hash24(vec2 p){vec4 q=fract(vec4(p.xyxy)*vec4(.1031,.1030,.0973,.1099));q+=dot(q,q.wzxy+33.33);return fract((q.xxyz+q.yzzw)*q.zywx);}
float noise(vec2 p){
  vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash21(i),hash21(i+vec2(1.,0.)),f.x),mix(hash21(i+vec2(0.,1.)),hash21(i+vec2(1.,1.)),f.x),f.y);
}
float fbm(vec2 p){
  float a=.5;float s=0.;
  mat2 m=mat2(1.6,1.2,-1.2,1.6);
  for(int i=0;i<5;i++){s+=a*noise(p);p=m*p;a*=.5;}
  return s;
}
float fbm3(vec2 p){
  float a=.5;float s=0.;
  mat2 m=mat2(1.6,1.2,-1.2,1.6);
  for(int i=0;i<3;i++){s+=a*noise(p);p=m*p;a*=.5;}
  return s;
}
mat2 rot(float a){float c=cos(a);float s=sin(a);return mat2(c,-s,s,c);}
float luma(vec3 c){return dot(c,vec3(.299,.587,.114));}

vec2 tumble(vec2 f,float t,vec4 r,float rate,out float face){
  float th=t*rate*(.6+r.x)+r.y*6.2831;
  float w=cos(th);
  float spin=sin(t*.45*(.5+r.z)+r.w*6.2831)*.9+r.w*6.2831;
  vec2 q=f-vec2(sin(th)*.12+sin(t*.6+r.z*9.)*.05,0.);
  q=rot(spin)*q;
  face=w;
  q.x/=max(abs(w),.2);
  return q;
}

vec3 finish(vec3 c,vec2 fragCoord){
  c=c/(1.+.12*c);
  c=pow(max(c,0.),vec3(.96));
  c+=(hash21(fragCoord+fract(uTime))-.5)/110.;
  return clamp(c,0.,1.);
}
`;
