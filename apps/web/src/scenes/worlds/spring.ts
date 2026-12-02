import { glslCommon } from "./common";

export const fragmentSource = `${glslCommon}
float petalSD(vec2 q){
  float d=length(q*vec2(1.,.78))-1.;
  return max(d,-(length(q-vec2(0.,1.08))-.3));
}
float flowerSD(vec2 q){
  float a=atan(q.y,q.x);
  float c=abs(cos(2.5*a));
  float r=(.52+.48*sqrt(c))*(1.-.3*smoothstep(.16,0.,abs(sin(2.5*a))));
  return length(q)-r;
}
float seg(vec2 p,vec2 a,vec2 b,float w0,float w1){
  vec2 pa=p-a;vec2 ba=b-a;
  float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);
  return length(pa-ba*h)-mix(w0,w1,h);
}
vec2 branchPoint(float t){
  vec2 a=vec2(-.06,.1);vec2 b=vec2(.2,.26);vec2 c=vec2(.5,.12);
  return mix(mix(a,b,t),mix(b,c,t),t);
}

vec3 sky(vec2 uv,vec2 p,float asp){
  vec3 c=mix(vec3(1.,.9,.8),vec3(.99,.78,.84),smoothstep(.2,.45,uv.y));
  c=mix(c,vec3(.88,.74,.93),smoothstep(.45,.75,uv.y));
  c=mix(c,vec3(.58,.66,.93),smoothstep(.72,1.05,uv.y));
  vec2 sun=vec2(.22*asp,.34);
  float d=length(p-sun);
  c+=vec3(1.,.82,.6)*exp(-d*2.6)*.32+vec3(1.,.95,.8)*exp(-d*10.)*.22;
  c+=uTint*.03;
  return c;
}

float petalLayer(vec2 p,float t,float scale,float fall,float size,float blur,float seed,out vec3 tone){
  vec2 q=vec2(p.x*scale+t*fall*.5*(1.+.5*sin(t*.2)),p.y*scale+t*fall);
  vec2 cell=floor(q);
  vec2 f=fract(q)-.5;
  vec4 r=hash24(cell+seed);
  vec4 r2=hash24(cell*1.7+seed+4.);
  float present=step(r.z,uDensity*.22);
  float face;
  vec2 l=tumble(f-(r.xy-.5)*.1,t*.7,r2,1.2,face)/size;
  float d=petalSD(l)*size;
  float edge=blur+.003;
  float body=smoothstep(edge,-edge,d);
  tone=mix(vec3(1.,.74,.82),vec3(1.,.95,.96),smoothstep(-1.,1.,l.y)*.7+r2.x*.3);
  tone=mix(tone,vec3(.95,.5,.65),smoothstep(.6,-.2,length(l+vec2(0.,.9)))*.5);
  tone*=.8+.25*abs(face);
  return body*present*.92*(1.-blur*3.);
}

void main(){
  vec2 uv=gl_FragCoord.xy/uResolution;
  float asp=uResolution.x/uResolution.y;
  vec2 p=vec2((uv.x-.5)*asp,uv.y);
  float t=uTime;
  vec3 col=sky(uv,p,asp);

  float h0=.34+.07*fbm3(vec2(p.x*1.4+2.,1.));
  float h1=.25+.08*fbm3(vec2(p.x*1.8+9.,4.));
  float h2=.15+.07*fbm3(vec2(p.x*2.3+17.,7.));
  vec3 haze=vec3(.98,.84,.88);
  col=mix(col,mix(vec3(.78,.66,.86),haze,smoothstep(.15,.4,uv.y)*.55),smoothstep(h0+.01,h0-.01,uv.y));
  col=mix(col,mix(vec3(.64,.52,.78),haze,smoothstep(.1,.3,uv.y)*.38),smoothstep(h1+.008,h1-.008,uv.y));
  col=mix(col,mix(vec3(.46,.38,.64),haze,smoothstep(.04,.2,uv.y)*.25),smoothstep(h2+.006,h2-.006,uv.y));
  float mist=fbm(vec2(p.x*1.3+t*.015,uv.y*4.))*smoothstep(.45,.1,uv.y);
  col=mix(col,haze,mist*.35);

  vec2 b=vec2(.5*asp-abs(p.x),1.-uv.y);
  float side=step(0.,p.x);
  b.y*=1.+.22*side;
  b.x=b.x*(.88+.2*side)+.04*side;
  float wob=.012*noise(b*9.);
  float bd=seg(b,vec2(-.06,.1),vec2(.2,.26+wob),.02,.012);
  bd=min(bd,seg(b,vec2(.2,.26),vec2(.5,.12+wob),.012,.005));
  bd=min(bd,seg(b,vec2(.2,.26),vec2(.3,.45),.009,.004));
  bd=min(bd,seg(b,vec2(.36,.17),vec2(.46,.04),.006,.003));
  bd=min(bd,seg(b,vec2(.08,.17),vec2(.16,.05),.008,.004));
  vec3 wood=mix(vec3(.2,.1,.15),vec3(.38,.2,.26),noise(b*40.)*.5);
  float edge=.004;
  float woodMask=smoothstep(edge,-edge,bd);
  float bloomCount=6.+10.*uDensity;
  float blossoms=0.;
  vec3 bloomCol=vec3(0.);
  for(int i=0;i<16;i++){
    if(float(i)>=bloomCount)break;
    float tt=(float(i)+.5)/16.;
    vec4 r=hash24(vec2(float(i),side*7.+3.));
    vec2 c=branchPoint(tt)+(r.xy-.5)*vec2(.05,.07);
    if(i>11)c=vec2(.2,.26)+vec2(.1,.2)*(float(i)-11.)/5.+(r.xy-.5)*.04;
    float rad=.03+.02*r.z;
    vec2 q=rot(r.w*6.28+t*.05)*(b-c)/rad;
    float bd2=flowerSD(q)*rad;
    float m=smoothstep(.003,-.003,bd2);
    vec3 pc=mix(vec3(1.,.78,.85),vec3(1.,.93,.95),r.x);
    pc=mix(vec3(.9,.38,.55),pc,smoothstep(.0,.55,length(q)));
    bloomCol=mix(bloomCol,pc,m);
    blossoms=max(blossoms,m);
    float halo=exp(-length(b-c)/rad*1.8)*.15;
    col+=vec3(1.,.8,.88)*halo*(1.-blossoms);
  }
  col=mix(col,wood,woodMask);
  col=mix(col,bloomCol,blossoms);

  vec3 tone;
  float body;
  body=petalLayer(p,t,10.,.05,.15,.004,1.,tone);col=mix(col,tone*.95,body);
  body=petalLayer(p,t,6.,.09,.17,.006,2.,tone);col=mix(col,tone,body);
  body=petalLayer(p,t,3.6,.15,.19,.012,3.,tone);col=mix(col,tone*1.03,body);
  body=petalLayer(p,t,2.3,.24,.21,.04,4.,tone);col=mix(col,tone*1.05,body*.8);

  for(int i=0;i<2;i++){
    float sc=i==0?30.:48.;
    vec2 q=vec2(p.x*sc+sin(t*.25+float(i)*2.)*2.,uv.y*sc-t*.4*(float(i)+1.)*.3);
    vec2 cell=floor(q);vec2 f=fract(q)-.5;
    vec4 r=hash24(cell+21.+float(i));
    float d=length(f-(r.xy-.5)*.6);
    float tw=pow(.5+.5*sin(t*(.8+r.w*1.5)+r.x*40.),6.);
    col+=vec3(1.,.9,.6)*smoothstep(.1,0.,d)*step(r.z,uDensity*.2)*tw*.55;
  }

  col*=.86+.14*smoothstep(1.3,.4,length((uv-.5)*vec2(asp*.7,1.)));
  gl_FragColor=vec4(finish(col,gl_FragCoord.xy),1.);
}
`;
