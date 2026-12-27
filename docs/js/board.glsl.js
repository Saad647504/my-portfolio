// The shader that paints the circuit board: copper, glow, fog, landmarks, and the two Valex towers.
export default `uniform sampler2D A,G,M,N,D,K;uniform float mt,te;uniform vec4 cd[8],pk[4];uniform vec2 ka,ua,kM;uniform vec4 rect,zoom,kr;uniform vec2 res,par,cur,AS;uniform vec3 run;uniform float cl,ct,t,rev,on,oy,ck,kf,dish;uniform int bd,ki,nb;uniform float h[5],ht[5];uniform int bits[8];
float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+1.),f.x),f.y);}
float fb(vec2 p){float a=0.,b=.5;for(int i=0;i<4;i++){a+=b*ns(p);p=p*2.03+7.;b*=.5;}return a;}
float seg(vec2 p,vec2 b,float w){float k=clamp(dot(p,b)/dot(b,b),0.,1.);return smoothstep(w+.8,w-.6,length(p-b*k));}
// windows on the slanted face of a tower: x = left,right edge  y = top-left, top-right, bottom-left, bottom-right
vec3 wins(vec2 u,vec2 x,vec4 y,bool flip,float s){float w=(u.x-x.x)/(x.y-x.x);if(w<=0.||w>=1.)return vec3(0);float v=(u.y-mix(y.x,y.y,w))/(mix(y.z,y.w,w)-mix(y.x,y.y,w));if(v<=0.||v>=1.)return vec3(0);
float cx=flip?7.-floor(w*8.):floor(w*8.);vec2 id=vec2(cx,floor(v*17.)),f=fract(vec2(w*8.,v*17.));float lt=step(.42,hs(id+3.))*smoothstep(0.,.12,s*1.1-(1.-id.y/17.)-cx*.02);
return vec3(1.,.6,.24)*lt*smoothstep(.16,.28,f.x)*smoothstep(.84,.72,f.x)*smoothstep(.18,.28,f.y)*smoothstep(.78,.68,f.y)*(.5+.4*hs(id));}
vec3 kcol(int i){return i==0?vec3(1.,.60,.20):i==1?vec3(1.,.90,.74):i==2?vec3(1.,.36,.17):vec3(.55,.74,1.);}
// the two towers as one live project board: 11 x 22 windows per face, a card lights every window it covers
vec3 tower(vec3 b,vec2 u,vec3 s){for(int j=0;j<2;j++){vec2 x=j==0?vec2(.2542,.3395):vec2(.3713,.4552);vec4 y=j==0?vec4(.3614,.2659,.7568,.6818):vec4(.2127,.1193,.6443,.5625);float w=(u.x-x.x)/(x.y-x.x),tp=mix(y.x,y.y,w),v=(u.y-tp)/(mix(y.z,y.w,w)-tp);
 for(int i=0;i<4;i++){vec4 k=cd[j*4+i];vec2 d=(u-vec2(mix(x.x,x.y,k.x),mix(mix(y.x,y.y,k.x),mix(y.z,y.w,k.x),k.y)))*vec2(16,9);b+=kcol(i)*k.w*(.17+.16*k.z)*exp(-dot(d,d)*1.3);}
 if(w>0.&&w<1.&&v>-.02&&v<1.08){float warm=smoothstep(.10,.24,s.r-s.b)*smoothstep(1.06,1.,v);b=mix(b,vec3(.055,.05,.05)+b*.12,warm*smoothstep(.05,.55,mt));
  if(v>0.&&v<1.){vec2 g=vec2(w*11.,v*22.),id=floor(g),f=fract(g),fw=fwidth(g);float gl=smoothstep(.10,.10+fw.x*1.5,f.x)*smoothstep(.92,.92-fw.x*1.5,f.x)*smoothstep(.14,.14+fw.y*1.5,f.y)*smoothstep(.88,.88-fw.y*1.5,f.y);
   vec3 l=vec3(.012,.016,.024);float fl=hs(id+floor(t*9.)+float(j)*31.),st=smoothstep(.15,.5,mt)*smoothstep(1.25,.8,mt);l+=vec3(1.,.62,.28)*step(.80,fl)*st*.8;
   l+=vec3(1.,.72,.45)*step(.955,hs(id+7.7+float(j)*3.))*.16*smoothstep(1.,1.6,mt)*step(14.5,id.y);
   if(id.y==1.&&mod(id.x,4.)!=3.)l+=vec3(1.,.85,.66)*.6*smoothstep(0.,.25,mt-.85-id.x*.03);
   vec2 wc=id+.5;for(int i=0;i<4;i++){vec4 k=cd[j*4+i];vec2 d=abs(wc-vec2(k.x*11.,k.y*22.))-vec2(1.5,1.5);float in_=clamp(.5-d.x*1.2,0.,1.)*clamp(.5-d.y*1.2,0.,1.);l+=kcol(i)*in_*k.w*(1.5+.7*k.z+.06*sin(t*3.+wc.x+wc.y));}
   b=mix(b,l,gl*.96*smoothstep(.05,.45,mt));}}}
 for(int i=0;i<4;i++)if(pk[i].z>0.){vec2 d=(u-pk[i].xy)*vec2(16,9);vec3 c=kcol(int(pk[i].w+.5));b+=c*pk[i].z*(1.6*smoothstep(.03,-.03,max(abs(d.x)-.19,abs(d.y)-.15))+.7*exp(-dot(d,d)*9.)+.22*exp(-dot(d,d)*1.1));}
 return b;}
// chip pins as real serial data: start bit 0, eight data bits, stop bit 1
vec3 pin(vec3 c,vec3 a,float ix,float amt){float L=dot(a,vec3(.33));int n=int(mod(floor(t*9.)-ix+4000.,float(nb*10))),by=n/10,b=n-by*10,v=b==0?0:b==9?1:(bits[by]>>(b-1))&1;return mix(c,v==1?a*vec3(1.35,.95,.5)+vec3(1.,.55,.2)*smoothstep(.22,.6,L):a*.35,amt*smoothstep(.15,.4,L));}
vec3 pins(vec3 c,vec2 u,vec3 a,vec4 X,vec4 Y,vec4 V,vec4 S,float amt){float i=-1.;if(u.x>X.x&&u.x<X.z&&((u.y>Y.x&&u.y<Y.y)||(u.y>Y.z&&u.y<Y.w)))i=floor((u.x-X.x)/X.y);else if(u.y>V.x&&u.y<V.z&&((u.x>S.x&&u.x<S.y)||(u.x>S.z&&u.x<S.w)))i=floor((u.y-V.x)/V.y);return i<0.?c:pin(c,a,i,amt);}
vec3 lights(vec2 u,vec4 n,vec4 f,float s,float k){vec3 c=vec3(0);for(int i=0;i<11;i++){float w=float(i)/10.,p=pow(max(0.,1.-fract(s*.8-w*.75)*1.7),2.);for(int j=0;j<2;j++){vec2 z=(u-(j==0?mix(n.xy,n.zw,w):mix(f.xy,f.zw,w)))*vec2(16,9)/k;float d=dot(z,z);c+=vec3(1.,.74,.4)*(.12+p)*(exp(-d*1500.)*1.6+exp(-d*70.)*.28);}}return c;}
vec3 hands(vec3 c,vec2 z,float k){float hr=ck/12.;c=mix(c,vec3(.06,.055,.055),max(max(seg(z/k,vec2(sin(ck),-cos(ck))*31.,1.1),seg(z/k,vec2(sin(hr),-cos(hr))*20.,1.8)),smoothstep(3.6,2.6,length(z/k))));return c;}
float rings(vec2 z,float s,float k){float d=length(z)/k,w=0.;for(int i=0;i<3;i++){float p=fract(s*.45+float(i)/3.);w+=smoothstep(.05,0.,abs(d-p*2.4))*(1.-p)*(1.-p);}return w;}
vec3 lamp(vec3 a,vec2 dl,vec2 g){float dd=dot(dl,dl);return a*vec3(1.,.72,.45)*exp(-dd*.55)*(.85+7.*max(0.,dot(g,dl/sqrt(dd+.02))))+vec3(1.,.8,.55)*(exp(-dd*260.)*1.3+exp(-dd*26.)*.16);}
vec2 grad(sampler2D s,vec2 u){vec2 k=vec2(1./1280.,1./720.);return vec2(dot(texture(s,u+vec2(k.x,0)).rgb-texture(s,u-vec2(k.x,0)).rgb,vec3(.33)),dot(texture(s,u+vec2(0,k.y)).rgb-texture(s,u-vec2(0,k.y)).rgb,vec3(.33)));}
void main(){vec2 px=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y);vec3 c;vec2 par_=par;float any=max(max(max(h[0],h[1]),max(h[2],h[3])),h[4]);
{vec2 q=(px-rect.xy)/rect.zw;q=zoom.xy+(q-zoom.xy)/zoom.z+vec2(-zoom.w,oy);
vec2 u=q;for(int i=0;i<3;i++)u=q+par*(texture(M,clamp(u,0.,1.)).b-.12);
vec3 a=texture(A,u).rgb,m=texture(M,u).rgb;
if(bd==0){vec2 z=(u*vec2(3840,2160)-vec2(3617,222));float s=sin(dish),k=cos(dish);z=vec2(k*z.x+s*z.y,k*z.y-s*z.x);vec2 st=z/vec2(211,235)+vec2(.52,.9);if(st.x>0.&&st.x<1.&&st.y>0.&&st.y<1.){vec4 d=texture(D,st);a=a*(1.-d.a)+d.rgb*.92;m.g*=1.-d.a;}}
float L=dot(a,vec3(.3,.59,.11));c=a*(.80+.2*on);
float r=smoothstep(0.,.035,rev-m.r),fl=exp(-max(rev-m.r,0.)*11.)*r;c+=texture(G,u).rgb*r*(.92+.05*sin(t*1.3+u.x*9.)+fl*1.1);
float cop=smoothstep(.05,.2,a.r-a.b)*smoothstep(.04,.2,m.g),e=texture(N,u).r,ha=textureLod(N,u,3.).r+textureLod(N,u,4.5).r;
c+=(cop*e*smoothstep(1.,.35,L)*(a*2.2+vec3(.95,.5,.17)*.75)+vec3(1.,.5,.17)*ha*.13)*on;
c+=lamp(a,(cur-q)*AS,grad(A,u))*on;
if(run.z>0.){vec2 z=(run.xy-q)*AS;float d=dot(z,z);c+=vec3(1.,.78,.5)*run.z*(exp(-d*130.)*1.8+exp(-d*9.)*.35);}
if(bd==0){
 if(h[0]>.01)c+=h[0]*(wins(u,vec2(.1045,.1385),vec4(.191,.1479,.4056,.3709),true,ht[0])+wins(u,vec2(.156,.187),vec4(.1231,.0804,.3509,.3185),false,ht[0]));
 if(h[1]>.01)c=pins(c,u,a,vec4(.4625,.00452,.5395,0),vec4(.014,.03,.177,.203),vec4(.04,.0079,.175,0),vec4(.445,.459,.541,.557),h[1]);
 if(h[2]>.01){vec2 z=(q-vec2(.9573,.031))*AS;c+=vec3(1.,.72,.42)*(rings(z,ht[2],1.)*.7+exp(-dot(z,z)*90.)*1.1)*h[2];}
 if(h[3]>.01){vec2 z=(u-vec2(.19,.885))*AS;c+=h[3]*(lights(u,vec4(.187,.9693,.2935,.9332),vec4(.1465,.9464,.253,.9066),ht[3],1.)+a*vec3(1.,.62,.3)*exp(-dot(z,z)*1.2)*.75);}
 vec2 z=(u-vec2(.88157,.83838))*vec2(3840,2160);float d=length(z);if(d<44.){c=hands(c,z,1.02);c+=vec3(1.,.8,.55)*.25*h[4]*smoothstep(42.,30.,d);}
}else{{vec2 w=(u-vec2(.83991,.61581))*vec2(2160,3840);float d=length(w);if(d<52.){c=hands(c,w,1.24);c+=vec3(1.,.8,.55)*.25*h[4]*smoothstep(50.,36.,d);}}vec2 z=(q-vec2(.881,.072))*AS;c+=vec3(1.,.72,.42)*rings(z,ht[2],1.)*.6*h[2];
 vec2 p[5]=vec2[5](vec2(.24,.14),vec2(.55,.645),vec2(.77,.14),vec2(.23,.645),vec2(.83,.63));for(int i=0;i<5;i++){vec2 y=(q-p[i])*AS;c+=a*h[i]*exp(-dot(y,y)*.7)*1.1;}}
vec2 ed=min(u,1.-u)*(bd==0?vec2(1.,.8):vec2(.7,1.4));float ring=smoothstep(.16,-.02,min(ed.x,ed.y));if(bd==0)ring*=smoothstep(.35,1.6,length((q-vec2(.945,.08))*AS));vec2 fp=q*AS*.31+par*-9.;float fg=fb(fp+vec2(t*.05,-t*.018)+fb(fp*1.4-t*.03));
c=mix(c,vec3(.17,.225,.33),clamp(ring*fg*1.15,0.,.85)*(1.-.45*any));
c=mix(c,vec3(.078,.102,.131),smoothstep(-.03,.012,max(max(-q.x,q.x-1.),max(-q.y,q.y-1.))));c*=1.-.18*any;if(ct>0.){float n9=fb(q*vec2(9.,6.)+4.);vec2 q0=min(q,1.-q);c=mix(c,vec3(.15,.195,.275)*(.45+1.*n9),smoothstep(.045,-.02,min(q0.x,q0.y*.7)+(n9-.5)*.13)*smoothstep(0.,.45,ct));}
// Valex: the close-up is pinned onto the painted towers, so zooming in only adds detail. nothing jumps
if(ki==0&&te>.001){vec2 k=ka+(q-ua)*kM,e2=min(k,1.-k);float d=length((q-ua)*AS),w=smoothstep(0.,1.,(te-.40)*4.4-d*.30)*max(smoothstep(0.,.05,min(e2.x,e2.y)),smoothstep(.9,1.,te)*step(0.,min(e2.x,e2.y)));if(res.y>res.x)w*=smoothstep(0.,.10,1.-k.y);
 if(te>.40){vec2 kc=clamp(k,.002,.998);vec3 s=texture(K,kc).rgb,b=s*mix(1.,.80,smoothstep(.0,.8,mt));b=tower(b,kc,s);float f2=fb(kc*vec2(5,2.8)+vec2(t*.05,-t*.02));vec2 z=(cur*rect.zw+rect.xy-px)/rect.z*16.;b+=lamp(s,z,grad(K,kc))*.7*smoothstep(.95,1.,te);
  c=mix(mix(c,vec3(.078,.102,.131),smoothstep(.80,1.,te)*(1.-w)),b,w);}
 if(run.z>0.){vec2 z=(run.xy-q)*AS*zoom.z*.55;float d3=dot(z,z);c+=vec3(1.,.78,.5)*run.z*w*(exp(-d3*130.)*1.8+exp(-d3*9.)*.35);}}}
// the close-up scene, dissolving in through fog
if(kf>.001&&ki!=0){vec2 k=(px-kr.xy)/kr.zw;k=vec2(.34,.5)+(k-vec2(.34,.5))/(1.16-.16*kf)+par*.35;vec2 kc=clamp(k,.002,.998);vec3 s=texture(K,kc).rgb,b=s;
 if(ki==1)b=pins(b,kc,s,vec4(.2017,.01502,.472,0),vec4(.13,.182,.742,.822),vec4(.2136,.0265,.717,0),vec4(.141,.178,.4965,.532),1.);
 if(ki==2){float f=fract(t*.07);vec2 pl=vec2(mix(-.03,1.03,f),.075+.05*sin(f*5.)),z=(kc-pl)*vec2(16,9),y=(kc-vec2(.508,.115))*vec2(16,9);float tr=smoothstep(.16,0.,abs(z.y+z.x*.02)*4.)*smoothstep(-3.,0.,z.x)*step(z.x,0.);b+=vec3(1.,.85,.66)*(exp(-dot(z,z)*420.)*1.5+tr*.13+exp(-dot(z,z)*30.)*.5*step(.6,fract(t*1.4)))+vec3(1.,.72,.42)*(rings(y,t,1.4)*.32+exp(-dot(y,y)*30.)*.6);}
 if(ki==4)b=hands(b,(kc-vec2(.3228,.4379))*vec2(1664,936),1.72);
 b+=lamp(s,(cur*rect.zw+rect.xy-px)/kr.z*16.,grad(K,kc))*.8*kf;
 float f2=fb(kc*vec2(5,2.8)+vec2(t*.05,-t*.02));vec2 ke=min(k,1.-k);b=mix(b,vec3(.078,.102,.131),smoothstep(.09,-.01,min(ke.y*(res.y>res.x?1.:9.),1.)));
 float w=smoothstep(-.12,.12,kf*1.4-.2-f2*.95),bu=sin(3.14159*clamp(kf,0.,1.));if(ki==0)bu*=.75;c=mix(c,b,w);c=mix(c,vec3(.20,.255,.36),bu*fb(px/res.y*3.+t*.2)*.8);c+=vec3(1.,.6,.26)*bu*.28*exp(-pow((kf*1.4-.2-f2*.95)*7.,2.));}
c=c/(1.+max(c-.6,0.)*.75);
if(cl>0.){vec2 p0=(px-res*vec2(.5,.46))/res.x;float A=0.,dn=cl;for(int k=0;k<5;k++){float g=ct*1.15+float(k)*.2,pp=fract(g),id=floor(g)*7.+float(k),z=.62/(1.06-pp),n=fb(p0/z*5.5+id*vec2(3.7,9.1)+20.),fd=min(1.,pp*4.)*min(1.,(1.-pp)*5.),th=1.02-dn*1.05,a=smoothstep(th*.62-.10,th*.62+.26,n)*fd*step(.001,dn);A+=a*(1.-A);}A=max(A,smoothstep(.72,1.,dn));c=mix(c,vec3(.227,.282,.376)*(.86+.28*fb(px/res.x*3.+9.)),clamp(A,0.,1.));}
c+=(hs(px+fract(t)*61.)-.5)*.014;o=vec4(c,1);}`;
