import { glslCommon } from "./common";

export const fragmentSource = `${glslCommon}
float pineRidge(float x,float freq,float seed,float hillAmp,float base,float treeAmp){
  float hills=(fbm3(vec2(x*1.7+seed,seed))-.45)*2.*hillAmp;
  float xw=x*freq+seed+.7*noise(vec2(x*freq*.23,seed));
  float cell=floor(xw);
  float local=fract(xw);
  float h=.3+.7*hash11(cell+seed*7.);
  float tri=1.-abs(local*2.-1.);
  float tiers=mix(tri,floor(tri*5.+.5)/5.,.3)+.08*sin(local*60.+cell);
  float cone=pow(max(tiers,0.),1.5);
  return base+hills+cone*h*treeAmp;
}

vec3 skyColor(vec2 uv,vec2 p,vec2 moon){
  vec3 top=vec3(.025,.035,.12);
  vec3 mid=vec3(.09,.1,.27);
  vec3 low=vec3(.2,.22,.45);
  vec3 c=mix(low,mid,smoothstep(.15,.6,uv.y));
  c=mix(c,top,smoothstep(.55,1.,uv.y));
  c+=uTint*.05*(1.-uv.y);
  float d=length(p-moon);
  c+=vec3(.5,.6,.95)*exp(-d*4.5)*.32;
  c+=vec3(.7,.78,1.)*exp(-d*14.)*.35;
  float disc=smoothstep(.052,.046,d);
  float shade=.85+.15*fbm3((p-moon)*18.);
  c=mix(c,vec3(.93,.95,1.)*shade,disc);
  float stars=step(.9965,hash21(floor(gl_FragCoord.xy/2.)));
  c+=stars*smoothstep(.45,.8,uv.y)*.5*(.5+.5*sin(uTime*2.+hash21(floor(gl_FragCoord.xy/2.))*50.));
  return c;
}

float snowLayer(vec2 p,float t,float scale,float fall,float radius,float soft,float seed,out float sparkle){
  float wind=t*.12+1.4*sin(t*.23)+pow(max(0.,sin(t*.09)*sin(t*.31+1.)),3.)*3.;
  vec2 q=vec2(p.x*scale+wind*(.6+scale*.05),p.y*scale+t*fall);
  vec2 cell=floor(q);
  vec2 f=fract(q)-.5;
  vec4 r=hash24(cell+seed);
  float present=step(r.z,uDensity*.6);
  vec2 pos=(r.xy-.5)*.1;
  pos.x+=sin(t*(.6+r.w)+r.y*40.)*.1;
  pos.y+=cos(t*(.5+r.x)+r.w*30.)*.05;
  float d=length(f-pos);
  float core=smoothstep(radius*soft,0.,d);
  float disc=smoothstep(radius,radius*.82,d);
  float body=mix(core,disc*.3+core*.9,step(.2,radius));
  sparkle=pow(max(0.,sin(t*(1.5+r.x*2.)+r.w*80.)),30.)*present*smoothstep(radius*1.6,0.,d);
  return body*present*(.55+.45*r.w);
}

void main(){
  vec2 uv=gl_FragCoord.xy/uResolution;
  float asp=uResolution.x/uResolution.y;
  vec2 p=vec2((uv.x-.5)*asp,uv.y);
  float t=uTime;
  vec2 moon=vec2(.22*asp,.78);
  vec3 col=skyColor(uv,p,moon);

  float e0=pineRidge(p.x+t*.0006,52.,3.,.09,.43,.035);
  float e1=pineRidge(p.x+t*.0012,26.,11.,.1,.31,.07);
  float e2=pineRidge(p.x+t*.0022,11.,23.,.08,.16,.15);
  float aa=1.5/uResolution.y;
  vec3 fogLight=vec3(.28,.32,.58);
  vec3 c0=mix(vec3(.12,.15,.33),fogLight,.55);
  vec3 c1=mix(vec3(.06,.08,.2),fogLight,.3);
  vec3 c2=vec3(.02,.03,.08);
  vec3 f0=mix(c0,fogLight*.9,smoothstep(.43,.2,uv.y)*.75);
  vec3 f1=mix(c1,fogLight*.7,smoothstep(.31,.12,uv.y)*.7);
  col=mix(col,f0,smoothstep(e0+aa,e0-aa,uv.y));
  col=mix(col,f1,smoothstep(e1+aa,e1-aa,uv.y));
  col=mix(col,c2,smoothstep(e2+aa,e2-aa,uv.y));
  float snowCap=smoothstep(e2+.002,e2-.006,uv.y)*smoothstep(e2-.02,e2-.006,uv.y);
  col+=vec3(.25,.3,.5)*snowCap*.25;

  float mistN=fbm(vec2(p.x*1.6+t*.025,uv.y*5.+t*.01));
  float mist=smoothstep(.3,0.,uv.y)*mistN+exp(-abs(uv.y-.3)*9.)*mistN*.25;
  col+=vec3(.45,.5,.75)*mist*.5;

  float flakes=0.;
  float glints=0.;
  float sp;
  flakes+=snowLayer(p,t,30.,.1,.07,.6,1.,sp)*.35;glints+=sp;
  flakes+=snowLayer(p,t,17.,.2,.1,.6,2.,sp)*.55;glints+=sp;
  flakes+=snowLayer(p,t,9.,.36,.13,.6,3.,sp)*.8;glints+=sp;
  float near=snowLayer(p,t,4.2,.62,.22,.3,4.,sp);glints+=sp;
  flakes+=near*.55;
  vec3 snowCol=vec3(.86,.92,1.);
  col+=snowCol*flakes*.95;
  col+=vec3(1.)*glints*.35;

  float vignette=smoothstep(1.25,.35,length((uv-.5)*vec2(asp*.7,1.)));
  col*=.75+.25*vignette;
  gl_FragColor=vec4(finish(col,gl_FragCoord.xy),1.);
}
`;
