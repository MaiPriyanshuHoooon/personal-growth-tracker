import { glslCommon } from "./common";

export const fragmentSource = `${glslCommon}
float cloudField(vec2 p,float t){
  vec2 q=p*vec2(.85,1.7)+vec2(t*.018,0.);
  vec2 w=vec2(fbm3(q+vec2(0.,t*.012)),fbm3(q+vec2(5.2,1.3)-t*.006));
  return fbm(q+1.7*w);
}

float rainLayer(vec2 p,float t,float cols,float speed,float len,float width,float seed){
  vec2 q=vec2(p.x*cols,p.y);
  float id=floor(q.x);
  float fx=fract(q.x)-.5;
  vec3 r=vec3(hash11(id+seed),hash11(id*1.31+seed+7.),hash11(id*2.17+seed+13.));
  float per=.5+r.y*.9;
  float yy=fract((p.y+t*speed*(.85+.3*r.x))/per+r.z);
  float lenFrac=len/per;
  float tail=clamp(1.-yy/lenFrac,0.,1.);
  float on=step(r.x,uDensity*.6);
  float w=smoothstep(width,0.,abs(fx-(r.y-.5)*.4));
  return w*pow(tail,1.6)*on*step(yy,lenFrac);
}

void main(){
  vec2 uv=gl_FragCoord.xy/uResolution;
  float asp=uResolution.x/uResolution.y;
  vec2 p=vec2((uv.x-.5)*asp,uv.y);
  float t=uTime;

  float c1=cloudField(p+vec2(0.,.2),t);
  float c2=cloudField(p+vec2(.04,-.05)+vec2(0.,.2),t);
  float density=smoothstep(.36,.7,c1);
  float lit=clamp((c1-c2)*16.+.45,0.,1.);
  vec3 gap=vec3(.2,.25,.35)+uTint*.04;
  vec3 dark=vec3(.055,.07,.1);
  vec3 body=mix(dark,vec3(.46,.52,.64),pow(lit,1.4)*.85+.05*c1);
  vec3 col=mix(gap,body,density);
  col=mix(col,col*.55,smoothstep(.55,1.,uv.y)*.6);
  col+=vec3(.5,.4,.42)*exp(-uv.y*5.5)*.28;

  float slot=floor(t/20.);
  float at=4.+8.*hash11(slot);
  float lt=t-slot*20.-at;
  float flash=step(0.,lt)*(exp(-lt*7.)*(.55+.45*sin(lt*55.))+step(.2,lt)*exp(-(lt-.2)*10.)*.6);
  flash*=step(.001,uSpeed)*step(lt,1.6);
  vec2 lp=vec2((hash11(slot*3.7)-.5)*asp*.8,.45+.3*hash11(slot*5.1));
  float reach=exp(-length((p-lp)*vec2(.8,1.))*2.4);
  col+=vec3(.55,.68,1.)*flash*(reach*1.5+.12)*(.25+density*1.3);
  col+=vec3(.9,.95,1.)*flash*exp(-length(p-lp)*14.)*.8;

  float wind=.2+.06*sin(t*.3)+.05*pow(max(0.,sin(t*.11)),3.);
  vec2 pr=rot(wind)*p;
  float rain=0.;
  rain+=rainLayer(pr,t,130.,1.5,.09,.18,1.)*.28;
  rain+=rainLayer(pr,t,70.,2.2,.14,.16,2.)*.32;
  rain+=rainLayer(pr,t,34.,3.2,.22,.12,3.)*.45;
  col+=vec3(.62,.74,.95)*rain*(.8+.5*lit);

  float beads=0.;
  float rim=0.;
  float hl=0.;
  vec2 g=vec2(uv.x*asp,uv.y)*8.;
  vec2 gc=floor(g);vec2 gf=fract(g)-.5;
  vec4 r=hash24(gc+3.);
  vec2 pos=(r.xy-.5)*.5;
  float rad=.05+.11*r.z;
  float life=smoothstep(0.,.15,fract(t*.025+r.w))*smoothstep(1.,.9,fract(t*.025+r.w));
  float dd=length(gf-pos);
  float m=smoothstep(rad,rad*.85,dd)*life*step(r.x,.45);
  vec2 n=(gf-pos)/rad;
  beads=m;
  hl=smoothstep(.45,.95,dot(n,normalize(vec2(-.6,.8))))*m;
  rim=smoothstep(.55,1.,length(n))*m*smoothstep(-.2,.8,dot(n,vec2(.5,-.7)));

  float trail=0.;
  for(int i=0;i<2;i++){
    vec2 cid=vec2(floor(uv.x*asp*3.),float(i));
    vec3 h=vec3(hash21(cid+11.),hash21(cid+23.),hash21(cid+37.));
    float period=8.+9.*h.x;
    float s=fract(t/period+h.y);
    float y=1.08-1.2*(s+.03*sin(s*30.));
    float xc=(cid.x+.2+.6*h.z)/(asp*3.)+.004*sin(y*26.+h.x*9.);
    vec2 dv=vec2((uv.x-xc)*asp,(uv.y-y)*.75);
    float drop=smoothstep(.016,.011,length(dv))*step(h.z,.8);
    float above=uv.y-y;
    float line=smoothstep(.003,0.,abs(uv.x-xc))*smoothstep(0.,.02,above)*smoothstep(.45,0.,above)*step(h.z,.8);
    trail+=line*.5;
    beads=max(beads,drop);
    hl+=smoothstep(.008,.014,length(dv-vec2(.004,.006)))*0.;
    rim+=drop*.4*smoothstep(.0,.015,dv.y*-1.+.006);
  }
  col=mix(col,col*.5+vec3(.03,.04,.06),beads*.8);
  col+=vec3(.75,.85,1.)*(hl*.75+rim*.3);
  col+=vec3(.5,.6,.8)*trail*.18;

  col*=.82+.18*smoothstep(1.3,.4,length((uv-.5)*vec2(asp*.7,1.)));
  gl_FragColor=vec4(finish(col,gl_FragCoord.xy),1.);
}
`;
