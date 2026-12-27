// The City That Falls Silent. One clock drives the hands, the rooms and the mist; one number (W) drives the darkness, forwards and backwards.
export async function clock(cv, base = '', opt = {}) {
  const still = !!opt.still,
    gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) throw Error('no webgl');
  const img = (s) =>
    new Promise((r, j) => {
      const i = new Image();
      i.onload = () => r(i);
      i.onerror = () => j(Error(s));
      i.src = base + s;
    });
  const [lit, dark, desk, ids, field, hzL, hzN, mist, hour, minute, cap, dig, data] = await Promise.all([
    ...[
      'lit.webp',
      'dark.webp',
      'desk.webp',
      'ids.png',
      'field.png',
      'haze-lit.webp',
      'haze-dark.webp',
      'mist.png',
      'hour.png',
      'minute.png',
      'cap.png',
      'digits.webp',
    ].map(img),
    fetch(base + 'lights.json').then((r) => r.json()),
  ]);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  const T2 = gl.TEXTURE_2D,
    mk = (i, o = {}) => {
      const t = gl.createTexture();
      gl.bindTexture(T2, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!o.pre);
      gl.texImage2D(T2, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, i);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      if (o.mip) gl.generateMipmap(T2);
      gl.texParameteri(T2, gl.TEXTURE_MIN_FILTER, o.mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(T2, w, o.rep ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      return t;
    };
  const tx = {
    lit: mk(lit, { mip: 1 }),
    dark: mk(dark, { mip: 1 }),
    desk: mk(desk, { mip: 1 }),
    ids: mk(ids),
    field: mk(field),
    hzL: mk(hzL),
    hzN: mk(hzN),
    mist: mk(mist, { rep: 1 }),
    hour: mk(hour, { mip: 1, pre: 1 }),
    minute: mk(minute, { mip: 1, pre: 1 }),
    cap: mk(cap, { mip: 1, pre: 1 }),
    dig: mk(dig, { mip: 1 }),
  };
  const VS = '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}';
  const prog = (fs) => {
    const p = gl.createProgram();
    for (const [t, s] of [
      [gl.VERTEX_SHADER, VS],
      [gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float;out vec4 o;' + fs],
    ]) {
      const h = gl.createShader(t);
      gl.shaderSource(h, s);
      gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h));
      gl.attachShader(p, h);
    }
    gl.linkProgram(p);
    const u = {};
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const a = gl.getActiveUniform(p, i).name.replace('[0]', '');
      u[a] = gl.getUniformLocation(p, a);
    }
    return { p, u };
  };
  // 1. how bright is the lamp that owns this spot  2. a small blur, for light that spills
  const A = prog(
      `uniform sampler2D ids,amp;void main(){ivec2 q=ivec2(gl_FragCoord.xy)*4+2;vec4 i=texelFetch(ids,q,0);o=vec4(texelFetch(amp,ivec2(int(i.g*255.+.5)*256+int(i.r*255.+.5),0),0).rgb,1);}`,
    ),
    B = prog(
      `uniform sampler2D s;uniform vec2 d;void main(){vec2 k=1./vec2(textureSize(s,0)),u=gl_FragCoord.xy*k;vec3 c=vec3(0);float w=0.;for(int i=-6;i<=6;i++){float g=exp(-float(i*i)/11.52);c+=g*texture(s,u+d*k*float(i)).rgb;w+=g;}o=vec4(c/w,1);}`,
    ),
    F = prog(`uniform sampler2D lit,dark,desk,ids,idl,field,hzL,hzN,mist,hour,minute,cap,dig,amp,sl;
uniform vec4 rect;uniform vec2 res,hand,vel;uniform float zoom,W,dd,mv,t,ring,ringOn,fade,sig;uniform vec4 tile[5];uniform vec2 colon;uniform float foot;
const vec2 C=vec2(860.9,636.4);
vec3 l(vec3 c){return pow(c,vec3(2.2));}float ss(float x){x=clamp(x,0.,1.);return x*x*(3.-2.*x);}
float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
vec2 turn(vec2 p,float a){float s=sin(a),c=cos(a);return vec2(c*p.x+s*p.y,-s*p.x+c*p.y);}
// a hand, swept over the time one frame is on screen
vec4 arm(sampler2D s,vec2 p,float a,float da,float len,float tip,float pv,float wide,float lod){vec4 c=vec4(0);int n=int(clamp(abs(da)*70.,1.,20.));for(int i=0;i<n;i++){vec2 q=turn(p,a+da*((float(i)+.5)/float(n)-.5));vec2 u=vec2(.5+q.x/len*tip/240.*wide,(pv+q.y/len*tip)/1254.);if(u.x>.02&&u.x<.98&&u.y>.002&&u.y<.998)c+=textureLod(s,u,lod);}return c/float(n);}
vec3 glyph(float d,vec2 p,float lod){return l(textureLod(dig,vec2((d+1.+clamp(p.x,.01,.99))/11.,clamp(p.y,.004,.996)),lod).rgb);}
void main(){vec2 px=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y),q=(px-rect.xy)/rect.zw;vec2 pv=vec2(1010./1920.,650./1080.),u=pv+(q-pv)/zoom;u=clamp(u,.0002,.9998);vec2 P=u*vec2(1920,1080);float pxs=1920./(rect.z*zoom);
 vec3 N=l(texture(dark,u).rgb),M=l(texture(lit,u).rgb),D=vec3(0);
 vec2 du=(u*vec2(2560,1440)-vec2(1620,800))/400.;float in_=step(0.,min(min(du.x,du.y),min(1.-du.x,1.-du.y)));if(in_>0.)D=max(l(textureGrad(desk,du,dFdx(u)*6.4,dFdy(u)*3.6).rgb)-N-.0022,0.);
 vec4 I=texelFetch(ids,ivec2(P),0);float ws=texture(idl,u).b;vec3 am=texelFetch(amp,ivec2(int(I.g*255.+.5)*256+int(I.r*255.+.5),0),0).rgb,sp=texture(sl,u).rgb,fd=texture(field,u).rgb;
 vec3 k=mix(sp,am,ws);float far=fd.b,a=1.-fd.g*.5*ss((W-(fd.r*5.-.5))/1.3+.35);
 vec2 g=u*vec2(480,270);float n1=(texture(mist,vec2((g.x+mv)/1024.,(g.y+60.)/512.)).r-.5)*6.,n2=(texture(mist,vec2((g.x+mv*1.7+300.)/1024.,(g.y+200.)/512.)).g-.5)*6.;float f=clamp(.20+.17*(n1+.6*n2),0.,.62)*far;
 vec3 L=M-N-D,c=(N+L*k)*a;c=mix(c,l(texture(hzN,u).rgb)*a+l(texture(hzL,u).rgb)*sp*a,f)+D*(1.+.012*sin(t*1.7)+.008*sin(t*4.1));
 // the clock
 vec2 z=P-C;float R=length((P-vec2(858.9,637.7))/vec2(185.2,194.8));
 if(R<1.06){float in2=smoothstep(.930,.915,R);c=mix(c,M*mix(vec3(1),vec3(.40,.385,.37),dd),in2);
  float rr=smoothstep(.022,.006,abs(R-.965)),an=atan((P.x-858.9)/185.2,-(P.y-637.7)/194.8)/6.28318;an=an<0.?an+1.:an;
  float e=.0016,on_=ringOn*(smoothstep(ring+e,ring-e,an))*step(1e-5,ring);c+=vec3(1.,.50,.17)*rr*on_*(.10+M*2.6)*.9;float gw=exp(-pow((R-.965)/.035,2.));c+=vec3(1.,.45,.14)*gw*on_*.045;
  vec2 hd=vec2(an-ring,R-.965)*vec2(6.28*185.,185.);c+=vec3(1.,.72,.42)*exp(-dot(hd,hd)/22.)*ringOn*.9;
  vec2 y=z/vec2(.9506,1.);if(R<.93){float lod=clamp(log2(pxs*6.55),0.,6.);float dk=mix(1.,.55,dd);
   vec2 sh=y-vec2(4.5,8.);float s=max(arm(hour,sh,hand.y,vel.y,99.,771.,1009.,1.,4.6).a,max(arm(minute,sh,hand.x,vel.x,154.,995.,1012.,1.,4.4).a,smoothstep(20.,8.,length(sh))));c*=1.-.42*s*in2;
   vec4 h=arm(hour,y,hand.y,vel.y,99.,771.,1009.,1.,lod);c=c*(1.-h.a)+l(h.rgb/max(h.a,.01))*h.a*mix(.20,.9,smoothstep(.02,.09,(h.r-h.b)/max(h.a,.01)*.35))*dk;
   s=arm(minute,y-vec2(1.6,2.8),hand.x,vel.x,154.,995.,1012.,1.,4.).a;c*=1.-.25*s*h.a;
   h=arm(minute,y,hand.x,vel.x,154.,995.,1012.,1.,lod);c=c*(1.-h.a)+l(h.rgb/max(h.a,.01))*h.a*mix(.20,.9,smoothstep(.02,.09,(h.r-h.b)/max(h.a,.01)*.35))*dk;
   vec2 cu=y/31.+.5;if(max(abs(cu.x-.5),abs(cu.y-.5))<.5){h=textureLod(cap,cu,clamp(log2(pxs*4.),0.,4.));c=c*(1.-h.a)+l(h.rgb/max(h.a,.01))*h.a*.42*dk;}}}
 // the mechanical numbers: a flap falls, top half first
 if(P.x>702.&&P.x<1016.&&P.y>862.&&P.y<933.){vec2 S=vec2(46.,64.5);float lod=clamp(log2(pxs*3.35),0.,4.),b=mix(1.,.52,dd);
  for(int i=0;i<5;i++){vec4 T=tile[i];if(T.x<0.)continue;vec2 p=(P-vec2(T.x,865.2))/S;if(p.x<-.08||p.x>1.08||p.y<-.05||p.y>1.05)continue;if(p.x<0.||p.x>1.||p.y<0.||p.y>1.)continue;
   float e=T.w,th=e*3.14159,v;vec3 g=p.y<.5?glyph(T.z,p,lod):glyph(T.y,p,lod);if(e>0.&&e<1.){float co=cos(th);if(p.y<.5){if(co>0.){v=(.5-p.y)/co;if(v<.5)g=glyph(T.y,vec2(.5+(p.x-.5)/(1.+.10*sin(th)*v*2.),.5-v),lod)*(.35+.65*co);else g*=.45+.55*(1.-co);}}
     else{g*=1.-.55*smoothstep(.2,.9,e)*(1.-smoothstep(.95,1.,e));if(co<0.){v=(p.y-.5)/-co;if(v<.5)g=glyph(T.z,vec2(.5+(p.x-.5)/(1.+.10*sin(th)*v*2.),.5+v),lod)*(.35-.65*co);}}}
   vec2 ed=smoothstep(vec2(0),vec2(1.2*pxs,1.2*pxs),(.5-abs(p-.5))*S);c=mix(c,g*b*.78,ed.x*ed.y);}
  if(colon.x>0.)for(int i=0;i<2;i++){float d=length(P-vec2(colon.x,i==0?884.:911.));c=mix(c,l(vec3(.96,.90,.78))*b*.78*colon.y,smoothstep(3.6,3.6-1.3*max(pxs,.6),d));}}
 // signals running along the copper line in the street, on the same clock as everything else
 if(sig>.001&&P.x<585.&&P.y>690.&&P.x>470.){vec2 a0=vec2(499.6,918.6),b0=vec2(566.,766.6),d0=b0-a0;float h=clamp(dot(P-a0,d0)/dot(d0,d0),-.35,1.3),d=length(P-a0-d0*h),w=mix(3.4,1.5,h);float cop=smoothstep(.01,.05,N.r-N.b*.8);for(int i=0;i<3;i++){float p=fract(mv*.018+float(i)*.333)*1.9-.4,x=(p-h);float tr=x>0.?exp(-x*7.):exp(x*60.);c+=vec3(1.,.62,.28)*tr*(exp(-d*d/(w*w))*1.1+exp(-d*d/(w*w*20.))*.10)*sig;}}
 c=pow(max(c,0.),vec3(1./2.2));
 if(foot>0.){float y=(px.y-rect.y)/rect.w;c=mix(c,vec3(.078,.102,.131),smoothstep(.90,1.,y));}
 c*=fade;c+=(hs(px+fract(t)*61.)-.5)/255.*1.6;o=vec4(c,1);}`);
  const tgt = () => {
      const t = gl.createTexture();
      gl.bindTexture(T2, t);
      gl.texStorage2D(T2, 1, gl.RGBA8, 480, 270);
      gl.texParameteri(T2, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(T2, w, gl.CLAMP_TO_EDGE);
      const f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, T2, t, 0);
      return { t, f };
    },
    R0 = tgt(),
    R1 = tgt();
  const NL = 2048,
    buf = new Uint8Array(NL * 4).fill(255),
    tAmp = gl.createTexture();
  gl.bindTexture(T2, tAmp);
  gl.texImage2D(T2, 0, gl.RGBA, NL, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, buf);
  for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(T2, f, gl.NEAREST);
  const near = gl.createSampler();
  for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.samplerParameteri(near, f, gl.NEAREST);
  // ---------- the clock itself
  const sm = (x) => {
      x = Math.min(1, Math.max(0, x));
      return x * x * (3 - 2 * x);
    },
    n = data.T.length,
    DEAD = -1.2,
    DARK = 5.2,
    FASTEST = 760,
    TAU = Math.PI * 2;
  // the same dice every time, so the film and the live scene can agree on every window
  let seed = opt.seed ?? 7;
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const Lt = data.T.map((T, i) => ({ T, on: data.on[i], s: 1, to: 1, next: rnd() * 1400 + 60 }));
  const S = {
    mode: 'rush',
    ang: (opt.angle ?? 10 * 60 + 8) * 6,
    v: opt.running && !still ? FASTEST : 26,
    W: DEAD,
    X: 0,
    om: 0,
    ramp: opt.running ? 9 : 0,
    z: 1,
    left: 25 * 60,
    total: 25 * 60,
    end: 0,
    ringOn: 0,
    t: 0,
    mv: 0,
    sig: 0,
    wait: 0,
    ringV: 0,
  };
  let cb = () => {};
  const say = () => cb(S);
  const tiles = [];
  const show = (sec, instant) => {
    const m = Math.floor(sec / 60),
      s = Math.floor(sec % 60),
      str = (m > 99 ? String(m) : String(m).padStart(2, '0')) + String(s).padStart(2, '0'),
      n = str.length,
      w = 46,
      gap = 3,
      cg = 15,
      tot = n * w + (n - 2) * gap + cg;
    let x = 859 - tot / 2;
    const fresh = tiles.length !== n;
    tiles.length = n;
    [...str].forEach((c, i) => {
      const d = +c,
        o = tiles[i];
      if (i === n - 2) {
        tiles.cx = x - gap + cg / 2 + gap / 2;
        x += cg - gap;
      }
      if (!o || fresh) tiles[i] = { x, a: d, b: d, p: 1 };
      else {
        o.x = x;
        if (o.b !== d) {
          if (instant) {
            o.a = o.b = d;
            o.p = 1;
          } else {
            o.a = o.p < 0.5 ? o.a : o.b;
            o.b = d;
            o.p = 0;
          }
        }
      }
      x += w + gap;
    });
  };
  show(S.left, true);
  let last = -1;
  function tick(dt) {
    S.t += dt;
    const phase0 = S.ang;
    // hands
    if (S.mode === 'rush') {
      S.ramp += dt;
      const top = still ? 26 : FASTEST,
        goal = 26 + (top - 26) * Math.pow(sm(S.ramp / 3.1), 1.25) * (S.W < -0.2 ? 1 : 0.0);
      S.v += (goal - S.v) * (1 - Math.exp(-dt * (S.W < -0.2 ? 9 : 3)));
    } else if (S.mode === 'done') {
      S.v += (26 - S.v) * (1 - Math.exp(-dt * 0.8));
    } else {
      for (let i = 0; i < 4; i++) {
        const h = dt / 4;
        S.v += (S.om * S.om * (S.X - S.ang) - 1.6 * S.om * S.v) * h;
        S.ang += S.v * h;
      }
      if (Math.abs(S.v) < 0.4 && Math.abs(S.X - S.ang) < 0.05) {
        S.v = 0;
        S.ang = S.X;
      }
    }
    if (S.mode === 'rush' || S.mode === 'done') S.ang += S.v * dt;
    const turned = Math.max(0, S.ang - phase0);
    S.mv += turned * 0.125 + dt * 3.2;
    // darkness
    if (S.mode === 'quiet' || S.mode === 'pause') S.W = Math.min(DARK, S.W + dt);
    else S.W = Math.max(DEAD, S.W - dt * (S.mode === 'done' ? 0.85 : 1.9));
    // rooms: each on its own count, measured in turns of the clock, never by the second
    for (let i = 0; i < n; i++) {
      const l = Lt[i];
      if (l.on) {
        if (S.W < -0.1) {
          l.next -= turned;
          if (l.next <= 0) {
            l.to = 1 - l.to;
            l.next = -Math.log(1 - rnd() * 0.98) * (l.to ? 1500 : 260) + 90;
          }
        }
        if (l.s !== l.to) {
          const d = dt / 0.16;
          l.s = l.to > l.s ? Math.min(1, l.s + d) : Math.max(0, l.s - d);
        }
      }
      const a = sm(l.s) * (1 - sm((S.W - l.T) / 0.42 + 0.5)),
        j = i * 4;
      buf[j] = 255 * a + 0.5;
      buf[j + 1] = 255 * Math.pow(a, 1.18) + 0.5;
      buf[j + 2] = 255 * Math.pow(a, 1.5) + 0.5;
    }
    // countdown
    if (S.mode === 'quiet') {
      if (!S.end && S.W > 4.35) {
        S.end = performance.now() + S.left * 1000;
        say();
      }
      if (S.end) {
        S.left = Math.max(0, (S.end - performance.now()) / 1000);
        const c = Math.ceil(S.left - 0.001);
        if (c !== last) {
          last = c;
          show(c);
          say();
        }
        if (S.left <= 0) {
          S.mode = 'done';
          S.end = 0;
          S.wait = 0;
          say();
        }
      }
    }
    if (S.mode === 'done') {
      S.wait += dt;
    }
    for (const o of tiles) if (o.p < 1) o.p = Math.min(1, o.p + dt / (o.p < 0.5 ? 0.34 : 0.26));
    const e = (a, b, r) => a + (b - a) * (1 - Math.exp(-dt * r));
    S.ringOn = e(
      S.ringOn,
      (S.mode === 'quiet' && S.end) || S.mode === 'pause' ? 1 : S.mode === 'done' ? Math.max(0, 1 - S.wait / 5) : 0,
      2.2,
    );
    S.ringV = S.mode === 'rush' && S.ringOn < 0.02 ? 0 : S.mode === 'rush' ? S.ringV : e(S.ringV, 1 - S.left / S.total, 3);
    S.zt = still
      ? 0
      : S.mode === 'rush' || S.mode === 'done'
        ? Math.max(0, (S.zt || 0) - dt / 9)
        : Math.min(1, (S.zt || 0) + dt / 11);
    S.z = 1 + 0.045 * sm(S.zt);
    S.sig = e(S.sig, S.mode === 'rush' && S.W < -0.2 ? Math.min(1, S.v / 300) * 0.8 : 0, 2.5);
  }
  let Wd = 1,
    Hd = 1,
    rect = [0, 0, 1, 1],
    foot = 0;
  function draw() {
    const u = F.u;
    gl.activeTexture(gl.TEXTURE0);
    const bind = (i, t) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(T2, t);
    };
    bind(0, tAmp);
    gl.texSubImage2D(T2, 0, 0, 0, NL, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    gl.viewport(0, 0, 480, 270);
    gl.useProgram(A.p);
    bind(1, tx.ids);
    gl.bindSampler(1, near);
    gl.uniform1i(A.u.amp, 0);
    gl.uniform1i(A.u.ids, 1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, R0.f);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.useProgram(B.p);
    gl.uniform1i(B.u.s, 2);
    bind(2, R0.t);
    gl.uniform2f(B.u.d, 1, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, R1.f);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    bind(2, R1.t);
    gl.uniform2f(B.u.d, 0, 1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, R0.f);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, Wd, Hd);
    gl.useProgram(F.p);
    const set = {
      amp: tAmp,
      ids: tx.ids,
      sl: R0.t,
      idl: tx.ids,
      lit: tx.lit,
      dark: tx.dark,
      desk: tx.desk,
      field: tx.field,
      hzL: tx.hzL,
      hzN: tx.hzN,
      mist: tx.mist,
      hour: tx.hour,
      minute: tx.minute,
      cap: tx.cap,
      dig: tx.dig,
    };
    let i = 0;
    for (const k in set) {
      bind(i, set[k]);
      gl.uniform1i(u[k], i++);
    }
    gl.uniform4f(u.rect, ...rect);
    gl.uniform2f(u.res, Wd, Hd);
    const r = Math.PI / 180;
    const m = (S.ang % 360) * r,
      h = ((S.ang / 12) % 360) * r,
      dv = (S.v / 60) * r;
    gl.uniform2f(u.hand, m, h);
    gl.uniform2f(u.vel, dv, dv / 12);
    gl.uniform1f(u.zoom, S.z);
    gl.uniform1f(u.W, S.W);
    gl.uniform1f(u.dd, sm((S.W + 0.25) / 2.9));
    gl.uniform1f(u.mv, S.mv);
    gl.uniform1f(u.t, S.t % 1000);
    gl.uniform1f(u.ring, S.ringV);
    gl.uniform1f(u.ringOn, S.ringOn);
    gl.uniform1f(u.fade, 1);
    gl.uniform1f(u.sig, S.sig);
    gl.uniform1f(u.foot, foot);
    const a = new Float32Array(20).fill(-1);
    tiles.forEach((o, k) => {
      const p = o.p,
        q = p < 0.5 ? 2 * p * p : 1 - Math.pow(2 - 2 * p, 2) / 2;
      a.set([o.x, o.a, o.b, p >= 1 ? 1 : Math.min(0.999, Math.max(0.001, q))], k * 4);
      if (p >= 1) a[k * 4 + 1] = o.b;
    });
    gl.uniform4fv(u.tile, a);
    gl.uniform2f(u.colon, tiles.cx, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindSampler(1, null);
  }
  const api = {
    S,
    tick,
    draw,
    show,
    size(w, h, r, f) {
      cv.width = Wd = w;
      cv.height = Hd = h;
      rect = r;
      foot = f ? 1 : 0;
    },
    on(f) {
      cb = f;
    },
    set(min) {
      if (S.mode === 'quiet' || S.mode === 'pause') return;
      if (S.mode === 'done') S.mode = 'rush';
      S.total = S.left = min * 60;
      show(S.left);
      say();
    },
    start() {
      if (S.mode === 'quiet' || S.mode === 'pause') return;
      if (S.mode === 'done' || S.left <= 0) {
        S.left = S.total;
        show(S.left);
      }
      S.om = 5.2;
      if (S.v < 60) {
        S.om = 4;
      }
      S.X = S.ang + (1.6 * S.v) / S.om;
      S.mode = 'quiet';
      S.end = 0;
      last = -1;
      S.W = Math.max(S.W, -1.3 + (still ? 1 : 0));
      say();
    },
    pause() {
      if (S.mode === 'quiet' && S.end) {
        S.mode = 'pause';
        S.left = (S.end - performance.now()) / 1000;
        S.end = 0;
        say();
      } else if (S.mode === 'pause') {
        S.mode = 'quiet';
        S.end = performance.now() + S.left * 1000;
        say();
      }
    },
    reset() {
      S.mode = 'rush';
      S.ramp = 0;
      S.end = 0;
      S.left = S.total;
      show(S.left);
      say();
    },
    skip() {
      if (S.mode === 'pause') api.pause();
      if (S.mode === 'quiet' && S.end) {
        S.end = performance.now() + 3000;
        S.left = 3;
      }
    },
    film(n) {
      seed = opt.seed ?? 7;
      Lt.forEach((l, i) => Object.assign(l, { s: 1, to: 1, next: rnd() * 1400 + 60 }));
      Object.assign(S, {
        mode: 'rush',
        ang: (opt.angle ?? 10 * 60 + 8) * 6,
        v: FASTEST,
        W: DEAD,
        X: 0,
        om: 0,
        ramp: 9,
        z: 1,
        zt: 0,
        left: 25 * 60,
        total: 25 * 60,
        end: 0,
        ringOn: 0,
        t: 0,
        mv: 0,
        sig: 0,
        wait: 0,
        ringV: 0,
      });
      show(S.left, true);
      last = -1;
      for (let i = 0; i < n; i++) tick(1 / 60);
      say();
    },
    free() {
      const x = gl.getExtension('WEBGL_lose_context');
      x && x.loseContext();
    },
  };
  for (let i = 0; i < (opt.warm || 0); i++) tick(1 / 60);
  return api;
}
