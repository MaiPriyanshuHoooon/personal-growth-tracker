import { glslCommon } from "./common";

export const fragmentSource = `${glslCommon}
float stemOf(vec2 q,float reach){return max(abs(q.x)-.045,max(-q.y-reach,q.y+.5));}
float birchSD(vec2 q){
  float w=.64*pow(max(1.-q.y*q.y,0.),.6)*(1.-.3*q.y)*(1.+.06*sin(q.y*30.));
  return min(max(abs(q.x)-w,abs(q.y)-1.),stemOf(q,1.35));
}
float oakSD(vec2 q){
  float w=.52*pow(max(1.-q.y*q.y,0.),.5)*(.76+.28*sin(q.y*11.+1.2))*(1.-.12*q.y);
  return min(max(abs(q.x)-w,abs(q.y)-1.),stemOf(q,1.3));
}
float mapleSD(vec2 q){
  float a=atan(q.x,q.y);
  float c=abs(cos(2.5*a));
  float r=(.4+.62*pow(c,1.5))*(1.+.06*sin(a*34.));
  return min(length(q)-r,stemOf(q,1.35));
}
float leafSD(vec2 q,float kind){
  if(kind<.34)return mapleSD(q*1.05);
  if(kind<.67)return oakSD(q);
  return birchSD(q);
}
vec3 leafColor(float r){
  vec3 c=mix(vec3(.62,.09,.06),vec3(.96,.4,.07),smoothstep(0.,.3,r));
  c=mix(c,vec3(.92,.66,.14),smoothstep(.3,.62,r));
  return mix(c,vec3(.45,.21,.07),smoothstep(.62,1.,r));
}

vec3 skyColor(vec2 uv,vec2 p,vec2 sun){
  vec3 c=mix(vec3(1.,.76,.4),vec3(.96,.5,.3),smoothstep(.18,.42,uv.y));
  c=mix(c,vec3(.66,.27,.34),smoothstep(.4,.72,uv.y));
  c=mix(c,vec3(.22,.13,.3),smoothstep(.7,1.05,uv.y));
  float d=length(p-sun);
  c+=vec3(1.,.62,.28)*exp(-d*1.7)*.5+vec3(1.,.86,.62)*exp(-d*6.)*.45;
  c+=uTint*.04;
  return c;
}

float treeLine(float x,float seed,float base,float amp){
  float crowns=fbm3(vec2(x*2.4+seed,seed))*amp;
  float bumps=noise(vec2(x*9.+seed*3.,seed))*amp*.35;
  return base+crowns+bumps;
}

float leafLayer(vec2 p,float t,float scale,float fall,float size,float blur,float seed,out vec3 tone){
  vec2 q=vec2(p.x*scale-t*.06*scale*.3+t*fall*.35,p.y*scale+t*fall);
  vec2 cell=floor(q);
  vec2 f=fract(q)-.5;
  vec4 r=hash24(cell+seed);
  vec4 r2=hash24(cell*1.3+seed+9.);
  tone=leafColor(r2.x);
  float present=step(r.z,uDensity*.2);
  vec2 pos=(r.xy-.5)*.1;
  float face;
  vec2 l=tumble(f-pos,t,r2,1.5,face)/size;
  float kind=r2.y;
  float d=leafSD(l,kind)*size;
  float edge=blur+.004;
  float body=smoothstep(edge,-edge,d);
  float vein=smoothstep(.05,0.,abs(l.x))*.22;
  float shade=.55+.55*abs(face);
  tone*=shade*(1.-vein)*(.85+.3*r.w);
  tone=mix(tone,tone*vec3(.9,.7,.5),step(face,0.)*.5);
  return body*present*(1.-blur*3.);
}

void main(){
  vec2 uv=gl_FragCoord.xy/uResolution;
  float asp=uResolution.x/uResolution.y;
  vec2 p=vec2((uv.x-.5)*asp,uv.y);
  float t=uTime;
  vec2 sun=vec2(-.5*asp*.85,.95);
  vec3 col=skyColor(uv,p,sun);

  vec2 d=p-sun;
  float a=atan(d.y,d.x);
  float rays=noise(vec2(a*5.,t*.08))*.65+noise(vec2(a*13.-t*.05,3.))*.35;
  rays=pow(rays,2.6)*exp(-length(d)*1.3);
  float glow=exp(-length(d)*1.6);

  float aa=.012;
  float e0=treeLine(p.x*.8+3.,5.,.3,.13);
  float e1=treeLine(p.x*1.1+7.,11.,.17,.14);
  float e2=treeLine(p.x*.7+1.,23.,.04,.15);
  col+=vec3(1.,.72,.4)*rays*.5*smoothstep(e0-.1,e0+.14,uv.y);
  vec3 farTree=mix(vec3(.5,.24,.22),vec3(.95,.55,.32),glow*.8);
  vec3 midTree=mix(vec3(.2,.07,.09),vec3(.62,.26,.16),glow*.6);
  vec3 nearTree=mix(vec3(.06,.025,.04),vec3(.3,.11,.08),glow*.45);
  col=mix(col,farTree,smoothstep(e0+aa*2.,e0-aa*2.,uv.y));
  col=mix(col,midTree,smoothstep(e1+aa*1.5,e1-aa*1.5,uv.y));
  col=mix(col,nearTree,smoothstep(e2+aa,e2-aa,uv.y));

  for(int i=0;i<2;i++){
    float sc=i==0?4.5:8.;
    vec2 q=vec2(p.x*sc+t*.01*float(i+1),uv.y*sc+t*.008);
    vec2 cell=floor(q);vec2 f=fract(q)-.5;
    vec4 r=hash24(cell+float(i)*13.);
    vec2 pos=(r.xy-.5)*.4;
    float rad=.14+.14*r.w;
    float dd=length(f-pos);
    float disc=smoothstep(rad,rad*.7,dd)*.55+smoothstep(rad,rad*.95,dd)*.25;
    float on=step(r.z,uDensity*.4)*smoothstep(.05,.45,uv.y)*smoothstep(1.,.5,uv.y);
    vec3 bc=mix(vec3(1.,.62,.2),vec3(1.,.4,.35),r.x);
    col+=bc*disc*on*(.06+.16*glow+.05*sin(t*.4+r.y*20.))*(i==0?1.2:.8);
  }

  vec3 tone;
  float body;
  body=leafLayer(p,t,11.,.07,.3,.004,1.,tone);col=mix(col,tone*.8,body*.9);
  body=leafLayer(p,t,7.,.12,.3,.007,2.,tone);col=mix(col,tone*.95,body*.95);
  body=leafLayer(p,t,4.3,.2,.3,.012,3.,tone);col=mix(col,tone*1.05,body);
  body=leafLayer(p,t,2.6,.32,.3,.05,4.,tone);col=mix(col,tone*1.1,body*.85);

  float lit=glow*.5+rays*1.4;
  for(int i=0;i<2;i++){
    float sc=i==0?34.:55.;
    vec2 q=vec2(p.x*sc+sin(t*.2+float(i))*2.,uv.y*sc-t*.35*float(i+1)*.3);
    vec2 cell=floor(q);vec2 f=fract(q)-.5;
    vec4 r=hash24(cell+31.+float(i));
    float dd=length(f-(r.xy-.5)*.6);
    float mote=smoothstep(.09,0.,dd)*step(r.z,uDensity*.4)*(.5+.5*sin(t*(.7+r.w)+r.x*30.));
    col+=vec3(1.,.82,.5)*mote*lit*.9;
  }

  float vignette=smoothstep(1.3,.4,length((uv-.5)*vec2(asp*.7,1.)));
  col*=.8+.2*vignette;
  gl_FragColor=vec4(finish(col,gl_FragCoord.xy),1.);
}
`;
