import { glslCommon } from "./common";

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
vec3 skyColor(vec2 uv,vec2 p,vec2 sun){
  vec3 c=mix(vec3(.96,.78,.8),vec3(.86,.58,.72),smoothstep(.1,.45,uv.y));
  c=mix(c,vec3(.56,.5,.8),smoothstep(.45,.85,uv.y));
  c=mix(c,vec3(.32,.32,.64),smoothstep(.85,1.1,uv.y));
  float d=length(p-sun);
  c+=vec3(1.,.9,.86)*exp(-d*2.2)*.35+vec3(1.,.97,.93)*smoothstep(.07,.05,d)*.6;
  c+=uTint*.03;
  return c;
}
float hills(float x,float seed,float base,float amp){
  return base+fbm3(vec2(x*1.6+seed,seed))*amp;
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
  vec3 pink=mix(vec3(1.,.93,.96),vec3(1.,.72,.84),r2.x);
  pink=mix(pink,vec3(1.,.95,.96),smoothstep(.75,1.,r2.y));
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

void main(){
  vec2 uv=gl_FragCoord.xy/uResolution;
  float asp=uResolution.x/uResolution.y;
  vec2 p=vec2((uv.x-.5)*asp,uv.y);
  float t=uTime;
  float ws=windSpeed(t);
  vec2 sun=vec2(.3*asp,.78);
  vec3 col=skyColor(uv,p,sun);

  float cl=fbm(vec2(p.x*1.5-windTravel(t)*.05,uv.y*4.));
  col=mix(col,vec3(1.,.93,.95),smoothstep(.55,.8,cl)*smoothstep(.45,.75,uv.y)*.35);

  float h0=hills(p.x,3.,.22,.16);
  float h1=hills(p.x*1.4,9.,.1,.14);
  col=mix(col,mix(vec3(.7,.56,.74),col,.35),smoothstep(h0+.01,h0-.01,uv.y));
  col=mix(col,vec3(.46,.36,.56),smoothstep(h1+.008,h1-.008,uv.y));
  col=mix(col,vec3(1.,.9,.93),exp(-max(uv.y-.05,0.)*9.)*.35);

  float tx=-.5*asp+.12;
  float trunkX=tx+.05*sin(uv.y*3.+.5)+.03*uv.y;
  float trunkW=.035*(1.25-uv.y);
  float trunk=smoothstep(trunkW+.004,trunkW-.004,abs(p.x-trunkX))*step(uv.y,.8);
  vec2 bp=p-vec2(tx,.55);
  float branchY=.12*bp.x+.08*sin(bp.x*5.);
  float branchW=.012*(1.-bp.x/.5);
  float branch=smoothstep(branchW+.004,branchW-.002,abs(bp.y-branchY))*step(0.,bp.x)*step(bp.x,.45);
  col=mix(col,vec3(.25,.15,.21),max(trunk,branch));

  float sway=sin(t*.8)*.012*ws;
  vec2 cp=p-vec2(tx+.12+sway,.82);
  float n=fbm(cp*5.+vec2(t*.05,0.));
  float blob=length(cp*vec2(.75,1.25))-.32-n*.18;
  float canopy=smoothstep(.02,-.02,blob);
  vec3 bloom=mix(vec3(.96,.62,.76),vec3(1.,.86,.92),smoothstep(.35,.75,n));
  bloom*=.85+.25*smoothstep(-.1,.2,cp.y);
  col=mix(col,bloom,canopy);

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
