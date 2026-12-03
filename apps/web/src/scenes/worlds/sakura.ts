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
  vec3 pink=mix(vec3(1.,.78,.88),vec3(.98,.52,.72),r2.x);
  pink=mix(pink,vec3(1.,.9,.94),smoothstep(.8,1.,r2.y));
  float shade=.95+.3*abs(face);
  tone=pink*shade*(1.-.22*smoothstep(.25,0.,length(l-vec2(0.,-.5))));
  return body*present*(1.-blur*2.5);
}
float limb(vec2 p,vec2 a,vec2 b,float ra,float rb,float px){
  vec2 pa=p-a;vec2 ba=b-a;
  float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);
  float r=mix(ra,rb,h);
  return smoothstep(r+px,r-px,length(pa-ba*h));
}
float blossoms(vec2 q,float scale,float seed,out float pick){
  vec2 g=rot(.6+seed)*q*scale+seed*17.;
  vec2 cell=floor(g);
  vec2 f=fract(g)-.5;
  vec4 h=hash24(cell+seed);
  float r=.18+.2*h.z;
  float d=length(f-(h.xy-.5)*.6);
  pick=h.w;
  return smoothstep(r,r*.35,d)*step(.25,h.z);
}
float cluster(vec2 p,vec2 c,float r,float t,float seed,float cover,inout vec3 bloom,float px){
  vec2 q=p-c;
  float n=fbm3(q*8.+seed*7.);
  float shape=length(q*vec2(.82,1.12))-r-(n-.5)*r*.6;
  float a=smoothstep(px*2.,-px*2.,shape);
  float lit=smoothstep(-r,r*.7,q.y+(n-.5)*.08);
  vec3 deep=vec3(.95,.5,.7);
  vec3 mid=vec3(1.,.66,.82);
  vec3 light=vec3(1.,.87,.93);
  vec3 tone=mix(deep,mid,.35+.65*lit);
  tone=mix(tone,mid*.9,smoothstep(.55,.75,fbm3(q*22.+seed)));
  float pickA;float pickB;
  float fa=blossoms(q,46.,seed,pickA);
  float fb=blossoms(q,31.,seed+3.,pickB);
  tone=mix(tone,mix(mid,light,pickA),fa*.7);
  tone=mix(tone,mix(light,vec3(1.,.95,.97),pickB),fb*.55*lit);
  tone*=.92+.1*sin(t*1.2+seed+n*6.);
  bloom=mix(bloom,tone,a);
  return max(cover,a);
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

  float px=1.6/uResolution.y;
  float sway=(sin(t*.9)*.6+sin(t*2.3+1.)*.25)*.012*ws;
  float bx=.5*asp-.3;
  float trunkX=bx-.16*uv.y*uv.y+.025*sin(uv.y*7.);
  float trunkW=.05*(1.-uv.y*.85)+.006;
  float wood=smoothstep(trunkW+px,trunkW-px,abs(p.x-trunkX))*step(uv.y,.66);
  wood=max(wood,limb(p,vec2(bx-.03,.40),vec2(bx-.44,.73+sway),.022,.006,px));
  wood=max(wood,limb(p,vec2(bx-.06,.52),vec2(bx-.2,.93+sway),.019,.005,px));
  wood=max(wood,limb(p,vec2(bx-.07,.62),vec2(bx+.13,.88+sway),.017,.005,px));
  wood=max(wood,limb(p,vec2(bx-.02,.30),vec2(bx+.22,.58+sway*.6),.015,.004,px));
  wood=max(wood,limb(p,vec2(bx-.27,.61),vec2(bx-.6,.66+sway),.011,.003,px));
  float bark=.85+.3*noise(vec2(p.x*40.,uv.y*6.));
  col=mix(col,vec3(.24,.13,.18)*bark,wood);

  float canopy=0.;
  vec3 bloom=vec3(0.);
  canopy=cluster(p,vec2(bx-.6+sway*1.2,.69),.11,t,1.,canopy,bloom,px);
  canopy=cluster(p,vec2(bx-.44+sway*1.2,.77),.16,t,2.,canopy,bloom,px);
  canopy=cluster(p,vec2(bx+.22+sway*.8,.62),.12,t,3.,canopy,bloom,px);
  canopy=cluster(p,vec2(bx-.06+sway,.76),.17,t,4.,canopy,bloom,px);
  canopy=cluster(p,vec2(bx+.13+sway*1.1,.9),.16,t,5.,canopy,bloom,px);
  canopy=cluster(p,vec2(bx-.21+sway*1.2,.96),.19,t,6.,canopy,bloom,px);
  canopy=cluster(p,vec2(bx-.3+sway,.64),.1,t,7.,canopy,bloom,px);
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
