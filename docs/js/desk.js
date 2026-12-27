// Behind the board: the room around the monitor. every thing stands at its own distance (metres) and wears the picture as seen from the last camera position
const F = 3400,
  CX = 1900,
  CY = 250,
  HD = 0.55,
  ZM = 1.57,
  S = [479, 697, 1008, 567],
  zd = (y) => (F * HD) / (y - CY);
const VS = `#version 300 es
in vec3 p;uniform vec3 cam;uniform vec4 view;uniform vec2 scr;out vec3 w;
void main(){w=p;float z=p.z-cam.z;vec2 q=((p.xy-cam.xy)*${F}.+vec2(${CX}.,${CY}.)*z)*view.x+view.yz*z;gl_Position=vec4(q.x/scr.x*2.-z,z-q.y/scr.y*2.,z-.06,z);}`;
const FS = `#version 300 es
precision highp float;in vec3 w;out vec4 o;uniform sampler2D T,R;uniform int m;uniform vec4 box;uniform vec3 cam;uniform vec4 view;uniform vec2 scr;uniform float tl,ex,t,pu,live,dpr,wall,lap;
const vec3 LS=vec3((1832.-${CX}.)*1.695/${F}.,(1190.-${CY}.)*1.695/${F}.,1.695); // middle of the laptop screen
float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
const vec3 BG=vec3(.078,.102,.131);
vec3 L(vec3 c){return pow(c,vec3(2.2));}
// the lamp catches, hesitates, then stays. its light needs a moment to cross the desk
float lamp(float x){float a=.55*smoothstep(0.,.05,x);a*=1.-.72*smoothstep(.07,.10,x)*(1.-smoothstep(.14,.18,x));a=max(a,.75*smoothstep(.15,.21,x));return mix(a,1.,smoothstep(.2,.75,x));}
vec3 off(vec3 c){vec3 l=L(c);vec3 d=vec3(.28*l.b+.03*l.r,.38*l.b+.028*l.r,.60*l.b+.03*l.r)*.8;return mix(d,l*vec3(.42,.5,.62),smoothstep(.15,.6,(c.b-c.r)/(c.b+.02)));}
void main(){vec2 pic=w.xy*${F}./w.z+vec2(${CX}.,${CY}.);
 if(m==1){ // outside: the far city, then the wet glass in front of it
  vec2 s=(vec2(gl_FragCoord.x,scr.y*dpr-gl_FragCoord.y)/dpr-view.yz)/view.x-vec2(${CX}.,${CY}.);
  vec2 g=(s*(2.12-cam.z)/${F}.+cam.xy)*${F}./2.12+vec2(${CX}.,${CY}.),c=(s*(60.-cam.z)/${F}.+cam.xy)*${F}./60.+vec2(${CX}.,${CY}.);
  float cw=46.,id=floor(g.x/cw),h=hs(vec2(id,3.)),go=step(.70,h);
  float still=texture(R,(g+vec2(0.,0.))/vec2(1840.,1080.)*vec2(1.,1.)).r-.502;
  float y2=g.y-(t*(50.+150.*fract(h*7.3))+h*900.)*live;float run=texture(R,vec2(g.x+h*700.,y2)/vec2(1840.,1080.)).r-.502;
  float d=mix(still,run,go);vec2 e=vec2(dFdx(d),dFdy(d));
  vec3 k=texture(T,(c+vec2(d*70.,d*46.))/vec2(3840.,2160.),.35).rgb;
  // a few far windows go dark and come back
  vec2 ce=floor(c/vec2(31.,37.));float q=hs(ce),lit=smoothstep(.10,.32,k.r-k.b)*(1.-smoothstep(400.,430.,c.y)*smoothstep(545.,515.,c.y));k*=1.-lit*.16*live*(1.-step(1120.,c.x))*(.5+.5*sin(t*.37+c.x*.004+floor(c.y/74.)*2.4));k=mix(k,k*vec3(.34,.42,.62),lit*step(1120.,c.x)*step(.86,q)*smoothstep(.35,.5,sin(t*live*(.10+.16*fract(q*31.))+q*90.)));
  vec3 l=L(k);float hz=smoothstep(200.,1500.,g.y);l=mix(l,vec3(.030,.056,.105),.10+.16*hz);l*=1.+d*2.1;l+=max(d,0.)*vec3(.045,.065,.095);o=vec4(mix(BG,pow(max(l,0.),vec3(1./2.2)),ex),1.);return;}
 vec2 uv=(pic-box.xy)/box.zw;if(wall>0.)uv.y=min(uv.y,wall);if(wall<0.)uv.x=min(uv.x,-wall);
 float ds=distance(w,vec3((690.-${CX}.)*1.42/${F}.,(440.-${CY}.)*1.42/${F}.,1.42)),Lp=lamp(tl-max(0.,ds-.16)*.42);
 if(m==2){ // the monitor, showing the live board behind its glass
  vec3 c=texture(T,vec2(uv.x,box.w<0.?uv.y:1.-uv.y)).rgb;if(box.w<0.)c=texture(T,vec2(uv.x,(pic.y-box.y)/-box.w)).rgb;vec2 v=(pic-vec2(${S[0]}.,${S[1]}.))/vec2(${S[2]}.,${S[3]}.);
  float gold=smoothstep(.10,.34,c.r-c.b*1.15)*max(smoothstep(.235,.25,v.y)*smoothstep(.475,.46,v.y)*smoothstep(.15,.17,v.x)*smoothstep(.78,.76,v.x),smoothstep(.49,.505,v.y)*smoothstep(.76,.745,v.y));float x=1.12-pu*1.3;
  c+=gold*vec3(1.,.82,.52)*(exp(-pow((v.x-x)*17.,2.))*.85+exp(-max(v.x-x,0.)*6.)*step(x,v.x)*.22)*step(.0001,pu)*smoothstep(1.,.86,pu);
  vec2 sh=vec2(-cam.x,cam.z)*.22;float rf=exp(-dot((v-vec2(.05,.03)-sh)/vec2(.26,.30),(v-vec2(.05,.03)-sh)/vec2(.26,.30)))*.13+exp(-dot((v-vec2(.075,.055)-sh)/vec2(.05,.045),(v-vec2(.075,.055)-sh)/vec2(.05,.045)))*.16;
  c=1.-(1.-c)*(1.-rf*Lp*vec3(1.,.72,.40));c+=vec3(.05,.08,.12)*exp(-pow((v.x+v.y*.35-.86-sh.x)/.10,2.))*.35*smoothstep(.2,1.,ex);
  c=mix(c,L(c)*.0+c*mix(1.,.93,smoothstep(.0,1.,ex)),1.);o=vec4(c,1.);return;}
 if(m==5){ // the laptop screen, waking up
  vec3 c=texture(T,uv).rgb;float e=smoothstep(0.,.55,lap)*(1.-.25*smoothstep(.10,.16,lap)*smoothstep(.30,.20,lap));vec2 q=uv-.5;float edge=smoothstep(.5,.485,abs(q.x))*smoothstep(.5,.475,abs(q.y));vec3 l=L(c)*e*(1.-.35*dot(q,q)*2.);float rf=exp(-dot((uv-vec2(.02,.14))/vec2(.22,.26),(uv-vec2(.02,.14))/vec2(.22,.26)))*.10*Lp;l+=rf*vec3(1.,.55,.24)*e;o=vec4(pow(l,vec3(1./2.2)),1.)*edge*smoothstep(0.,.12,lap);return;}
 vec4 c=texture(T,uv);float a=c.a;if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.)if(wall==0.)a=0.;
 vec3 dk=off(c.rgb);if(m==3){vec2 z=pic-vec2(690.,434.);z=mat2(.974,.225,-.225,.974)*z;dk*=1.-.93*smoothstep(1.12,.86,length(z/vec2(212.,58.)));}
 vec3 l=mix(dk,L(c.rgb),Lp);
 // soft light from the laptop on its keys and on the wood in front of it
 if(lap>0.&&m==0){vec3 v=w-LS;float dn=max(0.,-v.z+.03),ds2=dot(v,v);float k=lap*smoothstep(-.03,.06,v.y)*(1.-smoothstep(.0,.30,abs(v.x)-.16))/(1.+ds2*26.);l+=(L(c.rgb)*2.0+.0035)*vec3(.80,.80,1.)*k*smoothstep(-.02,.05,dn);}
 if(m==4)l*=mix(1.,.42,smoothstep(1366.,1900.,pic.y));
 // on its way to the bulb the signal is a glint on the brass
 if(m==3&&pu>.0){float f=(pu-.93)/.30;if(f>0.&&f<1.){vec2 A[5]=vec2[5](vec2(262,1330),vec2(262,1240),vec2(180,570),vec2(498,208),vec2(690,380));float s=f*4.;int i=int(s);vec2 q=mix(A[i],A[i+1],fract(s));l+=L(c.rgb)*vec3(5.,3.6,1.9)*exp(-dot(pic-q,pic-q)/5200.)*sin(f*3.14159);}}
 o=vec4(mix(BG,pow(l,vec3(1./2.2)),ex)*a,a);}`;
export async function desk(gl, base) {
  const J = await (await fetch(base + 'desk.json')).json(),
    img = (n) =>
      new Promise((r, x) => {
        const i = new Image();
        i.onload = () => r(i);
        i.onerror = () => x(Error(n));
        i.src = base + n + '.webp';
      });
  const N = ['city', 'room', 'wood', 'rain', 'board', 'plant', 'lap', 'mon', 'lamp', 'b1', 'sp', 'b2', 'chair'],
    I = await Promise.all(N.map(img)),
    X = gl.getExtension('EXT_texture_filter_anisotropic'),
    T = {};
  gl.activeTexture(gl.TEXTURE0);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  N.forEach((n, i) => {
    const t = (T[n] = gl.createTexture());
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, I[i]);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const w = n === 'rain' ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w);
    if (X && n === 'wood') gl.texParameterf(gl.TEXTURE_2D, X.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  });
  const sh = (k, s) => {
      const x = gl.createShader(k);
      gl.shaderSource(x, s);
      gl.compileShader(x);
      if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x));
      return x;
    },
    P = gl.createProgram();
  gl.attachShader(P, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(P, sh(gl.FRAGMENT_SHADER, FS));
  gl.bindAttribLocation(P, 0, 'p');
  gl.linkProgram(P);
  if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(P));
  const U = (n) => gl.getUniformLocation(P, n),
    u = {};
  for (const n of ['cam', 'view', 'scr', 'T', 'R', 'm', 'box', 'tl', 'ex', 't', 'pu', 'live', 'dpr', 'wall', 'lap']) u[n] = U(n);
  // corner of a thing: picture point + distance. on the desk the distance follows from the height in the picture
  const at = (x, y, z) => [((x - CX) * z) / F, ((y - CY) * z) / F, z],
    Q = [],
    V = [],
    q = (tex, m, box, c, wall = 0) => {
      const [a, b, d, e] = c;
      Q.push({ tex, m, box, wall });
      V.push(...a, ...b, ...e, ...b, ...d, ...e);
    },
    R = (x0, y0, x1, y1, z) => [at(x0, y0, z), at(x1, y0, z), at(x1, y1, z), at(x0, y1, z)];
  const full = [0, 0, 3840, 2160],
    wd = [0, 1360, 2420, 800],
    G = (x, y) => at(x, y, zd(y));
  q('room', 0, full, R(-400, -400, 2084, 1367, 2.08));
  q('room', 0, full, R(2083, 1180, 2600, 1367, 2.08), -2083 / 3840);
  q('room', 4, full, R(-900, 1364, 2600, 3600, 2.08), 1362 / 2160);
  q('room', 0, full, R(2060, -400, 5600, 3200, 1.95), 1);
  q('wood', 0, wd, R(0, 1949, 2410, 2160, zd(1829) + 0.02));
  q('wood', 0, wd, R(-300, 1828, 2410, 1950, zd(1829)));
  q('wood', 0, wd, [G(0, 1362), G(2300, 1362), G(2410, 1829.5), G(0, 1829.5)]);
  for (const n of ['plant', 'lap']) q(n, 0, box(n), R(...J[n]));
  q('SCREEN', 2, [...S], R(S[0] - 1, S[1] - 1, S[0] + S[2] + 1, S[1] + S[3] + 1, ZM));
  const LAP = [1546, 998, 572, 337], // the laptop's screen in the picture
    note = laptopScreen(gl);
  q('LAPTOP', 5, LAP, R(LAP[0], LAP[1], LAP[0] + LAP[2], LAP[1] + LAP[3], 1.694));
  for (const n of ['mon', 'lamp', 'b1', 'sp', 'b2', 'chair']) q(n, n === 'lamp' ? 3 : 0, box(n), R(...J[n]));
  function box(n) {
    const b = J[n];
    return [b[0], b[1], b[2] - b[0], b[3] - b[1]];
  }
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vb);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([...V, -9, -9, 1, 9, -9, 1, 9, 9, 1, -9, -9, 1, 9, 9, 1, -9, 9, 1]),
    gl.STATIC_DRAW,
  );
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  const n0 = V.length / 3;
  let fb = null,
    ft = null,
    fw = 0,
    fh = 0;
  return {
    S,
    ZM,
    F,
    CX,
    CY,
    board: T.board,
    target(w, h) {
      w = Math.round(w);
      h = Math.round(h);
      if (fw !== w || fh !== h) {
        fw = w;
        fh = h;
        if (ft) gl.deleteTexture(ft);
        ft = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, ft);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        fb = fb || gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ft, 0);
      }
      return { fb, t: ft, w, h };
    },
    draw({ W, H, dpr, cam, view, tl, ex, t, pu, live, screen, lap = 0, say = '' }) {
      if (lap > 0) note.write(say);
      gl.useProgram(P);
      gl.bindVertexArray(vao);
      gl.uniform3f(u.cam, ...cam);
      gl.uniform4f(u.view, ...view, 0);
      gl.uniform2f(u.scr, W, H);
      gl.uniform1f(u.tl, tl);
      gl.uniform1f(u.ex, ex);
      gl.uniform1f(u.t, t);
      gl.uniform1f(u.pu, pu);
      gl.uniform1f(u.live, live);
      gl.uniform1f(u.dpr, dpr);
      gl.uniform1f(u.lap, lap);
      gl.uniform1i(u.T, 0);
      gl.uniform1i(u.R, 1);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, T.rain);
      gl.activeTexture(gl.TEXTURE0);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.uniform1i(u.m, 1);
      gl.uniform1f(u.wall, 0);
      gl.uniform4f(u.box, 0, 0, 1, 1);
      gl.bindTexture(gl.TEXTURE_2D, T.city);
      gl.uniform3f(u.cam, ...cam);
      FULL(cam, view, W, H);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      Q.forEach((o, i) => {
        if (o.tex === 'LAPTOP' && lap <= 0) return;
        const s = o.tex === 'SCREEN';
        gl.bindTexture(gl.TEXTURE_2D, s ? screen || T.board : o.tex === 'LAPTOP' ? note.t : T[o.tex]);
        if (s && screen) gl.generateMipmap(gl.TEXTURE_2D);
        gl.uniform1i(u.m, o.m);
        gl.uniform1f(u.wall, o.wall);
        gl.uniform4f(u.box, ...(s && !screen ? [S[0], S[1], S[2], -S[3]] : o.box));
        gl.drawArrays(gl.TRIANGLES, i * 6, 6);
      });
      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);
    },
  };
  function FULL(cam, view, W, H) {
    // a sheet far away that always covers the window
    const z = 60,
      a = (x, y) => [
        (((x - view[1]) / view[0] - CX) * (z - cam[2])) / F + cam[0],
        (((y - view[2]) / view[0] - CY) * (z - cam[2])) / F + cam[1],
        z,
      ],
      b = [a(-9, -9), a(W + 9, -9), a(W + 9, H + 9), a(-9, H + 9)];
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferSubData(gl.ARRAY_BUFFER, n0 * 12, new Float32Array([...b[0], ...b[1], ...b[3], ...b[1], ...b[2], ...b[3]]));
    gl.drawArrays(gl.TRIANGLES, n0, 6);
  }
}
// what the laptop shows on Contact: a dawn sky and a line being typed. drawn once per letter
function laptopScreen(gl) {
  const c = document.createElement('canvas'),
    x = c.getContext('2d'),
    t = gl.createTexture();
  c.width = 1144;
  c.height = 674;
  gl.bindTexture(gl.TEXTURE_2D, t);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  let last = null;
  const write = (say) => {
    if (say === last) return;
    last = say;
    const g = x.createLinearGradient(0, 0, 0, 674);
    for (const [k, v] of [
      [0, '#2c4568'],
      [0.45, '#5a7296'],
      [0.72, '#b79c9f'],
      [0.86, '#e5b392'],
      [1, '#c79a86'],
    ])
      g.addColorStop(k, v);
    x.fillStyle = g;
    x.fillRect(0, 0, 1144, 674);
    x.font = '360 104px Mona, sans-serif';
    x.fillStyle = '#fbf7ef';
    x.textBaseline = 'middle';
    x.fillText(say.slice(0, -1), 572 - x.measureText('Say hello').width / 2, 330);
    if (say.endsWith('|'))
      x.fillRect(572 - x.measureText('Say hello').width / 2 + x.measureText(say.slice(0, -1)).width + 10, 280, 5, 100);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
  };
  write(' ');
  return { t, write };
}
