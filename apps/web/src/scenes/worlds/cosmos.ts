import { glslCommon } from "./common";

export const fragmentSource = `${glslCommon}
vec3 starColor(float h){
  return mix(vec3(1.,.72,.5),vec3(.65,.8,1.),h)*1.1+vec3(.1);
}

vec3 starLayer(vec2 p,float t,float scale,float drift,float seed,float rate){
  vec2 q=p*scale+vec2(t*drift,0.);
  vec2 cell=floor(q);
  vec2 f=fract(q)-.5;
  vec4 r=hash24(cell+seed);
  float on=step(r.z,rate*(.4+.6*uDensity));
  vec2 pos=(r.xy-.5)*.7;
  float d=length(f-pos);
  float tw=.65+.35*sin(t*(.8+r.w*2.5)+r.x*50.);
  float core=smoothstep(.09,0.,d)*tw;
  float glow=.012/(d*d+.012)*.12*tw;
  return starColor(r.w)*(core+glow)*on*(.5+.7*r.x);
}

vec3 brightStars(vec2 p,float t){
  float sc=2.1;
  vec2 q=p*sc+vec2(t*.002,0.);
  vec2 cell=floor(q);
  vec2 f=fract(q)-.5;
  vec4 r=hash24(cell+77.);
  float on=step(r.z,.3*(.4+.6*uDensity));
  vec2 f2=f-(r.xy-.5)*.6;
  float tw=.8+.2*sin(t*1.3+r.x*40.);
  float d=length(f2);
  float glow=.0018/(d*d+.0012);
  vec2 a=abs(f2);
  float spikes=exp(-a.y*150.)*exp(-a.x*9.)+exp(-a.x*150.)*exp(-a.y*9.);
  vec2 g=rot(.785)*f2;
  vec2 b=abs(g);
  spikes+=.35*(exp(-b.y*180.)*exp(-b.x*14.)+exp(-b.x*180.)*exp(-b.y*14.));
  return starColor(r.w)*(glow*.55+spikes*.7)*tw*on;
}

void main(){
  vec2 uv=gl_FragCoord.xy/uResolution;
  float asp=uResolution.x/uResolution.y;
  vec2 p=vec2((uv.x-.5)*asp,uv.y-.5);
  float t=uTime;

  vec3 tint=normalize(uTint+.05)*.9;
  float hi=max(uTint.r,max(uTint.g,uTint.b));
  float lo=min(uTint.r,min(uTint.g,uTint.b));
  vec3 comp=mix(normalize(vec3(hi+lo)-uTint+.05),vec3(1.,.5,.35),.4)*.9;

  vec2 q=p*1.5+vec2(t*.004,-t*.003);
  vec2 w=vec2(fbm3(q+vec2(0.,t*.004)),fbm3(q+vec2(4.7,1.9)));
  float n1=fbm(q+2.*w);
  float n2=fbm(q*1.7+3.*w+vec2(8.,3.));
  vec3 neb=mix(tint,comp,smoothstep(.35,.7,n2));
  float body=smoothstep(.3,.8,n1);
  vec3 col=vec3(.006,.008,.02);
  col+=neb*body*body*.85;
  col+=mix(vec3(1.,.8,.7),neb,.5)*pow(smoothstep(.62,.9,n1),2.)*.35;
  float dust=smoothstep(.45,.72,fbm(q*2.2+vec2(5.,t*.003)+w));
  col*=1.-.78*dust*smoothstep(.2,.6,n1);
  col+=comp*.025*(1.-uv.y);

  col+=starLayer(p,t,28.,.004,1.,.22)*.6;
  col+=starLayer(p,t,16.,.008,2.,.2)*.9;
  col+=starLayer(p,t,8.,.015,3.,.16);
  col+=brightStars(p,t);

  float period=14.;
  float slot=floor(t/period);
  float lt=(t-slot*period)/1.1;
  float live=step(.55,hash11(slot*1.7))*step(lt,1.)*step(.001,uSpeed);
  vec2 start=vec2((hash11(slot*2.3)-.5)*asp*.9,.2+.3*hash11(slot*4.1));
  vec2 dir=normalize(vec2(.8+hash11(slot*6.3)*.4,-.55));
  vec2 head=start+dir*lt*.7;
  vec2 pa=p-head;
  float along=-dot(pa,dir);
  float across=length(pa+dir*along);
  float trail=smoothstep(.0,.002,.0035-across*(1.+along*3.))*smoothstep(.0,.01,along)*exp(-along*7.)*step(0.,along);
  float tip=exp(-length(pa)*180.);
  col+=vec3(.9,.95,1.)*(trail*.8+tip*1.2)*live*(1.-lt*.4);

  col*=.8+.2*smoothstep(1.4,.3,length((uv-.5)*vec2(asp*.7,1.)));
  gl_FragColor=vec4(finish(col,gl_FragCoord.xy),1.);
}
`;
