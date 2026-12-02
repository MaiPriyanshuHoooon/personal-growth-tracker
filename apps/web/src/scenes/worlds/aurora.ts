import { glslCommon } from "./common";

export const fragmentSource = `${glslCommon}
float stars(vec2 fc,float t){
  float s=0.;
  for(int i=0;i<2;i++){
    float sc=i==0?3.:6.;
    vec2 cell=floor(fc/sc);
    vec2 f=fract(fc/sc)-.5;
    vec4 r=hash24(cell+float(i)*17.);
    float on=step(r.z,.045*uDensity+.01);
    float d=length(f-(r.xy-.5)*.5);
    float tw=.55+.45*sin(t*(1.2+r.w*3.)+r.x*60.);
    s+=on*smoothstep(.2,0.,d)*tw*(.4+.8*r.w);
  }
  return s;
}

vec3 curtain(vec2 s,float t,float seed,float base,float height,vec3 core,vec3 top){
  float fold=fbm3(vec2(s.x*1.3+seed+t*.02,seed*3.+t*.015));
  float yb=base+(fold-.5)*.22+.04*sin(s.x*2.2+t*.06+seed);
  float v=(s.y-yb)/height;
  float shear=s.x+v*.35*sin(s.x*1.1+seed+t*.04)+.06*sin(v*4.+t*.07+seed);
  float ridge=1.-abs(2.*fbm3(vec2(shear*2.4+seed,t*.03+seed))-1.);
  float rays=noise(vec2(shear*34.+seed*9.,t*.35+seed));
  rays=.35+.9*pow(rays,1.5);
  float shape=smoothstep(-.02,.06,v)*exp(-v*2.3)*step(-.05,v)*(1.-smoothstep(.9,1.2,v));
  float inten=shape*pow(ridge,1.6)*rays*(.75+.25*sin(t*.3+seed*5.));
  vec3 c=mix(core,top,smoothstep(.1,.85,v));
  c=mix(c,vec3(1.,.4,.75),smoothstep(.6,1.,v)*.5);
  return c*inten;
}

vec3 sky(vec2 s,float t){
  vec3 c=mix(vec3(.02,.05,.1),vec3(.01,.015,.05),smoothstep(.2,.9,s.y));
  c+=vec3(.02,.06,.07)*exp(-(s.y-.3)*6.)*.5;
  c+=stars(vec2(s.x*uResolution.y*1.,s.y*uResolution.y),t)*vec3(.85,.9,1.)*smoothstep(.3,.7,s.y+.2)*.9;
  vec3 green=vec3(.1,1.,.5);
  vec3 violet=vec3(.5,.2,.95);
  vec3 a=curtain(s,t,1.,.38,.55,green,violet);
  a+=curtain(s,t,7.,.46,.5,mix(green,vec3(.2,.9,.8),.5),violet*1.1)*.8;
  a+=curtain(s,t,13.,.33,.4,green*.9,vec3(.9,.3,.7))*.6;
  a+=uTint*a*.15;
  return c+a*1.15;
}

void main(){
  vec2 uv=gl_FragCoord.xy/uResolution;
  float asp=uResolution.x/uResolution.y;
  vec2 s=vec2((uv.x-.5)*asp,uv.y);
  float t=uTime;
  float shore=.24;
  float ridgeTop=shore+.025+.03*fbm3(vec2(s.x*3.+4.,1.))+.012*noise(vec2(s.x*18.,2.));
  vec3 col;
  if(uv.y>=shore){
    col=sky(s,t);
    float land=smoothstep(ridgeTop+.002,ridgeTop-.002,uv.y);
    vec3 skyAbove=sky(vec2(s.x,ridgeTop+.03),t);
    float lightLand=luma(skyAbove);
    vec3 snow=vec3(.55,.66,.85)*(.1+.45*lightLand)*(.6+.8*smoothstep(shore,ridgeTop,uv.y))+skyAbove*.4;
    float rim=smoothstep(ridgeTop-.012,ridgeTop,uv.y);
    snow+=skyAbove*rim*.5;
    col=mix(col,snow,land);
  }else{
    float depth=shore-uv.y;
    float ripple=(fbm3(vec2(s.x*14.,depth*60.-t*.12))-.5)*.05*(.4+depth*4.);
    vec2 rs=vec2(s.x+ripple,shore+depth*.95);
    float ridgeR=shore+.025+.03*fbm3(vec2((s.x+ripple)*3.+4.,1.));
    vec3 refl=sky(rs,t);
    float landR=smoothstep(ridgeR+.002,ridgeR-.002,rs.y);
    vec3 skyAboveR=sky(vec2(s.x,ridgeR+.03),t);
    refl=mix(refl,vec3(.5,.6,.78)*(.1+.4*luma(skyAboveR))+skyAboveR*.35,landR);
    vec3 water=vec3(.01,.03,.06);
    col=mix(water,refl*.7,.85*exp(-depth*3.));
    col+=vec3(.04,.08,.1)*smoothstep(.0,.02,depth)*exp(-depth*60.);
  }
  col*=.82+.18*smoothstep(1.3,.4,length((uv-.5)*vec2(asp*.7,1.)));
  gl_FragColor=vec4(finish(col,gl_FragCoord.xy),1.);
}
`;
