import { glslCommon } from "./common";

export const fragmentSource = `${glslCommon}
const float WAVES=8.;
vec3 sunDir=vec3(.12,.055,1.);

vec3 waveParams(float i,out float k,out float amp,out float w){
  float ang=3.14+.95*sin(i*2.7+.5)+.25*i*.2;
  float wl=19.*pow(.66,i)+.5;
  k=6.2832/wl;
  amp=wl*.019*(.9+.2*sin(i*3.1));
  w=sqrt(9.8*k)*.6;
  return vec3(sin(ang),cos(ang),.55/(k*WAVES));
}

float waveHeight(vec2 xz,float t,float count){
  vec2 disp=vec2(0.);
  float h=0.;
  for(int pass=0;pass<2;pass++){
    vec2 base=pass==0?xz:xz-disp;
    h=0.;
    for(int i=0;i<8;i++){
      if(float(i)>=count)break;
      float k;float amp;float w;
      vec3 prm=waveParams(float(i),k,amp,w);
      float th=k*dot(prm.xy,base)-w*t;
      if(pass==0)disp+=prm.xy*prm.z*amp*k*cos(th)*.9;
      else h+=amp*sin(th);
    }
  }
  return h;
}

vec3 skyColor(vec3 rd,float t){
  vec3 sun=normalize(sunDir);
  float s=max(dot(rd,sun),0.);
  vec3 c=mix(vec3(1.,.6,.3),vec3(.8,.36,.5),smoothstep(0.,.16,rd.y));
  c=mix(c,vec3(.14,.2,.46),smoothstep(.1,.65,rd.y));
  c+=uTint*.03;
  c+=vec3(1.,.62,.3)*pow(s,6.)*.4+vec3(1.,.82,.55)*pow(s,60.)*.45;
  c+=vec3(1.,.92,.75)*smoothstep(.9996,.99985,s)*2.2;
  float cl=fbm(vec2(rd.x/(rd.y+.1)*.55+t*.008,rd.y*16.));
  float mask=smoothstep(.45,.78,cl)*smoothstep(.015,.12,rd.y)*(1.-smoothstep(.35,.55,rd.y));
  vec3 cc=mix(vec3(.42,.2,.36),vec3(1.,.6,.38),pow(s,2.5));
  c=mix(c,cc,mask*.65);
  return c;
}

void main(){
  vec2 uv=gl_FragCoord.xy/uResolution;
  float asp=uResolution.x/uResolution.y;
  vec2 q=vec2((uv.x-.5)*asp,uv.y-.52);
  float t=uTime;
  vec3 ro=vec3(0.,2.5,0.);
  vec3 rd=normalize(vec3(q.x,q.y,1.15));
  vec3 sun=normalize(sunDir);
  vec3 col;

  if(rd.y>=-.002){
    col=skyColor(rd,t);
  }else{
    float marchWaves=5.;
    float hmax=1.15;
    float tNear=(ro.y-hmax)/-rd.y;
    float tFar=min((ro.y+hmax)/-rd.y,160.);
    float dist=tNear;
    float prev=tNear;
    bool hit=false;
    float steps=24.+14.*uDensity;
    for(int i=0;i<40;i++){
      if(float(i)>=steps)break;
      vec3 pos=ro+rd*dist;
      float h=waveHeight(pos.xz,t,marchWaves);
      float gap=pos.y-h;
      if(gap<.02){hit=true;break;}
      prev=dist;
      dist+=max(.6*gap/max(-rd.y,.06),.12+dist*.01);
      if(dist>tFar)break;
    }
    vec3 horizonCol=skyColor(normalize(vec3(rd.x,.004,rd.z)),t);
    if(!hit){
      col=horizonCol;
    }else{
      float lo=prev;float hi=dist;
      for(int j=0;j<4;j++){
        float mid=.5*(lo+hi);
        vec3 pm=ro+rd*mid;
        if(pm.y<waveHeight(pm.xz,t,marchWaves))hi=mid;else lo=mid;
      }
      dist=.5*(lo+hi);
      vec3 pos=ro+rd*dist;
      float e=.04+dist*.004;
      float hc=waveHeight(pos.xz,t,WAVES);
      float hx=waveHeight(pos.xz+vec2(e,0.),t,WAVES);
      float hz=waveHeight(pos.xz+vec2(0.,e),t,WAVES);
      vec3 n=normalize(vec3(hc-hx,e,hc-hz));
      vec2 micro=vec2(noise(pos.xz*7.+t*.8),noise(pos.xz*7.+17.-t*.7))-.5;
      n=normalize(n+vec3(micro.x,0.,micro.y)*.1*exp(-dist*.02));
      n=normalize(mix(n,vec3(0.,1.,0.),smoothstep(25.,140.,dist)*.85));
      vec3 v=-rd;
      float fres=.02+.98*pow(1.-max(dot(n,v),0.),5.);
      vec3 rf=reflect(rd,n);
      rf.y=abs(rf.y)+.01;
      vec3 skyRef=skyColor(normalize(rf),t);
      float hn=clamp(hc/1.1*.5+.5,0.,1.);
      vec3 deep=vec3(.0,.075,.11);
      vec3 shallow=vec3(.02,.34,.35);
      vec3 body=mix(deep,shallow,pow(hn,2.)*.9)+vec3(.35,.18,.1)*pow(max(dot(n,sun),0.),2.)*.12;
      col=mix(body,skyRef*.85,clamp(fres*.85,0.,1.));
      float glint=pow(max(dot(normalize(rf),sun),0.),700.)*6.+pow(max(dot(normalize(rf),sun),0.),40.)*.4;
      col+=vec3(1.,.72,.4)*glint*smoothstep(0.,.3,1.-fres+.2);
      float steep=1.-n.y;
      float foamNoise=fbm3(pos.xz*1.4+t*.18);
      float foam=smoothstep(.62,.82,hn+steep*.9+foamNoise*.25-.1)*smoothstep(.1,.3,steep+foamNoise*.12);
      col=mix(col,vec3(.9,.94,.95)*(.45+.55*pow(max(dot(n,sun),0.),.5))+vec3(.3,.15,.08)*.4,foam*.75);
      float fog=1.-exp(-dist*.012);
      col=mix(col,horizonCol*.9,fog);
    }
    col+=vec3(1.,.66,.4)*exp(-abs(rd.y)*28.)*.22;
  }
  col*=.85+.15*smoothstep(1.3,.4,length((uv-.5)*vec2(asp*.7,1.)));
  gl_FragColor=vec4(finish(col,gl_FragCoord.xy),1.);
}
`;
