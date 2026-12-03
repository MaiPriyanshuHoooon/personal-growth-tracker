import { glslCommon } from "./common";
import photo from "./sakura-photo.webp";

export const fragmentSource = `${glslCommon}
float windTravel(float t){
  return .3*t+.28*(t-sin(t*.55)/.55)+.12*(t-sin(t*1.7+1.)/1.7);
}
float windSpeed(float t){
  return .3+.28*(1.-cos(t*.55))+.12*(1.-cos(t*1.7+1.));
}
float petalSD(vec2 q){
  q.y+=.12;
  float body=length(q*vec2(1.25,.9))-.42;
  float notch=length(q-vec2(0.,.52))-.13;
  return max(body,-notch);
}
float petalLayer(vec2 p,float t,float scale,float drift,float fall,float seed,float blur,out vec3 tone){
  float travel=windTravel(t)*drift;
  vec2 q=vec2(p.x*scale-travel*scale,p.y*scale+t*fall*scale*.1+sin(p.x*1.7+t*.9+seed)*.35);
  vec2 cell=floor(q);
  vec2 f=fract(q)-.5;
  vec4 r=hash24(cell+seed);
  vec4 r2=hash24(cell*1.7+seed+5.);
  float present=step(r.z,.16+uDensity*.22);
  vec2 pos=(r.xy-.5)*.35+vec2(sin(t*1.3+r.w*6.2831),cos(t*1.1+r.x*6.2831))*.05;
  float size=.19+.07*r.w;
  float face;
  vec2 l=tumble(f-pos,t*1.6,r2,2.2,face)/size;
  float d=petalSD(l)*size;
  float edge=blur+.006;
  float body=smoothstep(edge,-edge,d);
  vec3 pink=mix(vec3(1.,.78,.88),vec3(.98,.52,.72),r2.x);
  pink=mix(pink,vec3(1.,.9,.94),smoothstep(.8,1.,r2.y));
  float shade=.95+.3*abs(face);
  tone=pink*shade*(1.-.22*smoothstep(.25,0.,length(l-vec2(0.,-.5))));
  return body*present*(1.-blur*2.5);
}
float streaks(vec2 p,float t){
  float s=0.;
  for(int i=0;i<2;i++){
    float fi=float(i);
    vec2 q=vec2(p.x*1.2-windTravel(t)*(1.5+fi),p.y*7.+fi*3.);
    q.y+=sin(q.x*1.3+fi)*.6;
    vec2 cell=vec2(floor(q.x*.5),floor(q.y));
    vec4 r=hash24(cell+fi*11.);
    float fy=fract(q.y)-.5;
    float fx=fract(q.x*.5);
    float line=smoothstep(.035,0.,abs(fy-(r.x-.5)*.5))*smoothstep(0.,.3,fx)*smoothstep(1.,.5,fx);
    s+=line*step(r.z,.25)*(.5+.5*r.y);
  }
  return s;
}

uniform sampler2D uPhoto;
uniform vec2 uPhotoSize;
vec2 coverUv(vec2 uv){
  float sa=uResolution.x/uResolution.y;
  float ia=uPhotoSize.x/uPhotoSize.y;
  vec2 span=sa>ia?vec2(1.,ia/sa):vec2(sa/ia,1.);
  vec2 centre=clamp(vec2(.5,.58),span*.5,1.-span*.5);
  return centre+(uv-.5)*span;
}

void main(){
  vec2 uv=gl_FragCoord.xy/uResolution;
  float asp=uResolution.x/uResolution.y;
  vec2 p=vec2((uv.x-.5)*asp,uv.y);
  float t=uTime;
  float ws=windSpeed(t);
  vec2 q=coverUv(uv);
  float canopy=smoothstep(.45,.85,q.y);
  vec2 gust=vec2(noise(q*5.+vec2(windTravel(t)*.6,t*.15)),noise(q*5.+vec2(7.,t*.2)))-.5;
  float sway=sin(t*.9+q.x*2.)*.6+sin(t*2.3+q.y*5.)*.25;
  vec2 bend=(gust*.006+vec2(sway*.0035,0.))*ws*canopy;
  vec3 col=texture2D(uPhoto,q+bend).rgb;
  col=mix(col,col*vec3(1.03,.97,1.01)+uTint*.015,.6);

  vec3 tone;
  float body;
  body=petalLayer(p,t,14.,.3,.2,1.,.004,tone);col=mix(col,tone*.92,body*.75);
  body=petalLayer(p,t,9.,.45,.3,2.,.006,tone);col=mix(col,tone,body*.85);
  col+=vec3(1.)*streaks(p,t)*.07*smoothstep(.35,.95,ws);
  body=petalLayer(p,t,5.5,.65,.45,3.,.01,tone);col=mix(col,tone*1.04,body*.95);
  body=petalLayer(p,t,3.,.95,.6,4.,.04,tone);col=mix(col,tone*1.06,body*.85);

  float vignette=smoothstep(1.3,.4,length((uv-.5)*vec2(asp*.7,1.)));
  col*=.86+.14*vignette;
  gl_FragColor=vec4(finish(col,gl_FragCoord.xy),1.);
}
`;

export { photo };
