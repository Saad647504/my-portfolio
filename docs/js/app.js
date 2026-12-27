import boardShader from './board.glsl.js';

const RM = matchMedia('(prefers-reduced-motion:reduce)');
let still = RM.matches;
const $ = (i) => document.getElementById(i),
  touch = matchMedia('(hover:none)').matches;
// The résumé, a PDF in assets/. Leave this empty to show a "soon" message instead
const RESUME = 'assets/Saad-Bachaoui-resume.pdf';
// the five landmarks on the board, and the pictures that the canvas itself has to draw
const NAME = ['Valex', 'UART', 'Aircraft tracker', 'Bombardier', 'ProcrastiMate'],
  SHOT = { 0: 'valex-city.webp', 3: 'hangar.webp', 7: 'hangar-in/inside.webp', 8: 'hangar-in/inside-tall.webp', 5: 'street-wait.webp', 6: 'street-end.webp' };
// everything that depends on which artwork is showing. area = [x,y,w,h], zoom = camera target, end = where a signal lands
const BOARD = {
  desk: {
    as: [16, 9],
    e: [640, 360],
    g: [320, 180],
    area: [
      [0.06, 0.02, 0.15, 0.43],
      [0.445, 0.005, 0.112, 0.2],
      [0.875, 0, 0.112, 0.21],
      [0.045, 0.745, 0.26, 0.235],
      [0.795, 0.735, 0.17, 0.24],
    ],
    zoom: [
      [0.14, 0.24],
      [0.5, 0.105],
      [0.93, 0.11],
      [0.17, 0.87],
      [0.882, 0.85],
    ],
    end: [
      [0.205, 0.29],
      [0.5, 0.197],
      [0.925, 0.225],
      [0.245, 0.86],
      [0.83, 0.835],
    ],
  },
  phone: {
    as: [9, 16],
    e: [360, 640],
    g: [180, 320],
    area: [
      [0.085, 0.02, 0.32, 0.24],
      [0.44, 0.58, 0.22, 0.13],
      [0.6, 0.04, 0.32, 0.21],
      [0.025, 0.56, 0.4, 0.16],
      [0.68, 0.55, 0.29, 0.17],
    ],
    zoom: [
      [0.24, 0.14],
      [0.55, 0.645],
      [0.77, 0.14],
      [0.23, 0.645],
      [0.83, 0.63],
    ],
    end: [
      [0.24, 0.245],
      [0.55, 0.72],
      [0.77, 0.235],
      [0.23, 0.715],
      [0.83, 0.7],
    ],
  },
};
let booted = false,
  hover = -1,
  now = 0,
  B = null,
  bname = '';
const H = [0, 0, 0, 0, 0],
  T0 = [0, 0, 0, 0, 0],
  blip = [0, 0, 0, 0, 0];
const wake = (i) => {
  if (hover !== i && i >= 0) T0[i] = now;
  hover = i;
  [...$('hot').children].forEach((b, k) => b.classList.toggle('on', k === i));
};
NAME.forEach((n, i) => {
  const stop = [2, 3, 0, 1, 4][i], // which scene this landmark opens. 0: none yet
    lit = (b) => {
      if (!touch) {
        b.onpointerenter = () => {
          wake(i);
          ahead(stop);
        };
        b.onpointerleave = () => wake(-1);
      }
      b.onfocus = () => wake(i);
      b.onblur = () => wake(-1);
    };
  const h = document.createElement('button');
  h.dataset.i = i;
  h.innerHTML = '<span></span>';
  h.firstChild.textContent = n.toUpperCase();
  lit(h);
  if (stop) {
    h.tabIndex = -1; // the same project is one Tab away in the list of names
    h.setAttribute('aria-hidden', 'true');
    h.onclick = () => to(stop, 'click');
    const b = document.createElement('button');
    b.dataset.i = i;
    b.style.order = stop;
    b.textContent = n;
    lit(b);
    b.onclick = () => to(stop, touch ? 'click' : 'line');
    $('nav').append(b);
  } else {
    // planned next: a name and nothing else to open
    h.firstChild.insertAdjacentHTML('beforeend', '<small>Coming soon</small>');
    h.setAttribute('aria-label', n + ', coming soon');
    let off = 0;
    h.onclick = () => {
      wake(i);
      $('live').textContent = n + ', coming soon';
      clearTimeout(off);
      off = setTimeout(() => hover === i && wake(-1), 2600);
    };
  }
  $('hot').append(h);
});

// ---------- WebGL
const gl = $('c').getContext('webgl2', { antialias: false, alpha: false });
// no 3D graphics on this computer: show the plain version of the page instead
if (!gl) {
  document.documentElement.className = '';
  throw Error('no webgl');
}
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
    const a = gl.getActiveUniform(p, i).name;
    u[a.replace('[0]', '')] = gl.getUniformLocation(p, a);
  }
  return { p, u };
};
// electricity: every copper pixel copies its brightest neighbour, minus a little, so light runs along the traces
const E = prog(`uniform sampler2D e,m;uniform vec4 s[8];uniform float fade;uniform vec2 AS;
void main(){ivec2 q=ivec2(gl_FragCoord.xy);vec2 sz=vec2(textureSize(e,0)),uv=gl_FragCoord.xy/sz;float c=smoothstep(.10,.34,texture(m,uv).g),a=texelFetch(e,q,0).r,b=0.;
for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)b=max(b,texelFetch(e,clamp(q+ivec2(x,y),ivec2(0),ivec2(sz)-1),0).r);float v=max(a-fade,b-2./255.)*c;
for(int i=0;i<8;i++){float d=length((uv-s[i].xy)*AS/16.);v=max(v,s[i].z*smoothstep(s[i].w,s[i].w*.3,d)*c);}o=vec4(max(v,0.));}`),
  F = prog(boardShader),
  T = prog(`uniform sampler2D a,b;uniform vec4 ra,rb;uniform vec2 res,fa,fb_,z;uniform float p,t,nar;
float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+1.),f.x),f.y);}
float fb(vec2 p){float a=0.,b=.5;for(int i=0;i<4;i++){a+=b*ns(p);p=p*2.03+7.;b*=.5;}return a;}
vec3 pic(sampler2D s,vec4 r,vec2 px){vec2 k=(px-r.xy)/r.zw;vec3 c=texture(s,clamp(k,.001,.999)).rgb;float o=max(smoothstep(0.,-.02,min(k.x,k.y)),smoothstep(1.,1.02,k.x));o=max(o,nar>.5&&abs(r.w)<res.y*.9?smoothstep(.78,1.,k.y):smoothstep(1.,1.02,k.y));return mix(c,vec3(.078,.102,.131),o);}
void main(){vec2 px=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y);vec3 A=pic(a,ra,fa+(px-fa)/z.x),B=pic(b,rb,fb_+(px-fb_)/z.y);vec2 u=px/res.x;
float f=fb(u*vec2(5.,5.)+vec2(t*.05,-t*.02)),w=smoothstep(-.12,.12,p*1.4-.2-f*.95),bu=sin(3.14159*clamp(p,0.,1.));vec3 c=mix(A,B,w);c=mix(c,vec3(.20,.255,.36),bu*fb(px/res.y*3.+t*.2)*.8);c+=vec3(1.,.6,.26)*bu*.28*exp(-pow((p*1.4-.2-f*.95)*7.,2.));o=vec4(c,1);}`);
const clamp2 = () => {
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
};
const tex = (img, mip, pre) => {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!pre);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  if (mip) gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  clamp2();
  return t;
};
const load = (s) =>
  new Promise((r, j) => {
    const i = new Image();
    i.onload = () => r(i);
    i.onerror = j;
    i.src = s;
  });
const tD = tex(await load('assets/board/dish.png'), true, true),
  shots = [];

// one flood fill per landmark, done once: afterwards the route from anywhere is just "follow the arrows"
function field(b, end) {
  const [GW, GH] = b.g,
    id = ((end[0] * GW) | 0) + GW * ((end[1] * GH) | 0),
    D = new Float64Array(GW * GH).fill(1e9),
    to = new Int32Array(GW * GH).fill(-1),
    h = [[0, id]];
  D[id] = 0;
  const push = (v) => {
      h.push(v);
      let i = h.length - 1;
      while (i) {
        const p = (i - 1) >> 1;
        if (h[p][0] <= h[i][0]) break;
        [h[p], h[i]] = [h[i], h[p]];
        i = p;
      }
    },
    pop = () => {
      const r = h[0],
        l = h.pop();
      if (h.length) {
        h[0] = l;
        let i = 0;
        for (;;) {
          let m = i,
            c = 2 * i + 1;
          if (c < h.length && h[c][0] < h[m][0]) m = c;
          if (++c < h.length && h[c][0] < h[m][0]) m = c;
          if (m === i) break;
          [h[m], h[i]] = [h[i], h[m]];
          i = m;
        }
      }
      return r;
    };
  while (h.length) {
    const [d, i] = pop();
    if (d > D[i]) continue;
    const x = i % GW,
      y = (i / GW) | 0;
    for (let dy = -1; dy < 2; dy++)
      for (let dx = -1; dx < 2; dx++) {
        const X = x + dx,
          Y = y + dy;
        if ((!dx && !dy) || X < 0 || Y < 0 || X >= GW || Y >= GH) continue;
        const n = Y * GW + X,
          v = d + b.cost[n] * (dx && dy ? 1.414 : 1);
        if (v < D[n]) {
          D[n] = v;
          to[n] = i;
          push([v, n]);
        }
      }
  }
  return to;
}
function route(a, k) {
  const [GW, GH] = B.g,
    f = B.to[k] || (B.to[k] = field(B, B.end[k])),
    c = (v, n) => Math.min(n - 1, Math.max(0, (v * n) | 0)),
    o = [];
  for (let i = c(a[0], GW) + GW * c(a[1], GH); i >= 0; i = f[i]) o.push([((i % GW) + 0.5) / GW, (((i / GW) | 0) + 0.5) / GH]);
  return o;
}
const along = (r, k) => {
  if (r.length < 2) return r[0];
  const f = Math.min(1, Math.max(0, k)) * (r.length - 1),
    i = Math.min(r.length - 2, f | 0),
    w = f - i;
  return [r[i][0] + (r[i + 1][0] - r[i][0]) * w, r[i][1] + (r[i + 1][1] - r[i][1]) * w];
};
async function use(n) {
  if (n === bname) return;
  bname = n;
  const b = BOARD[n];
  if (!b.A) {
    const [a, g, m] = await Promise.all(['board.jpg', 'glow.jpg', 'map.png'].map((f) => load('assets/board/' + n + '-' + f)));
    b.A = tex(a, true);
    b.G = tex(g, true);
    b.M = tex(m, false);
    b.to = [];
    const [GW, GH] = b.g,
      c = document.createElement('canvas');
    c.width = GW;
    c.height = GH;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(m, 0, 0, GW, GH);
    const d = x.getImageData(0, 0, GW, GH).data;
    b.cost = new Float32Array(GW * GH);
    for (let i = 0; i < GW * GH; i++) b.cost[i] = 1 + 16 * Math.pow(1 - Math.min(1, d[i * 4 + 1] / 70), 2);
    b.en = [0, 1].map(() => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 6, gl.RGBA8, ...b.e);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      clamp2();
      const f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      return { t, f };
    });
    b.end.forEach((e, i) => setTimeout(() => b.to[i] || (b.to[i] = field(b, e)), 500 + i * 250));
  }
  if (bname === n) {
    B = b;
    loadFilm();
    runner = null;
    amb = [];
    size();
    if (!booted) {
      booted = true;
      boot();
    } else lay();
  }
}

let KC = null; // where the clock tower picture sits
// ---------- layout: measure the text first, then give the board all the space that is left
let P = [0, 1, 2];
const stopsAt = () => {
  P = [...$('len').children].map((d) => Math.round(d.offsetTop));
};
let R = [0, 0, 1, 1],
  KR = [0, 0, 1, 1],
  W,
  HH,
  dpr = 1,
  scaleQ = 1,
  nar = false; // tall window: picture on top, words below
// a narrow window on a computer is not a phone
function shape() {
  return W / HH < 0.8 && (touch || W < 480) ? 'phone' : 'desk';
}
function size() {
  W = document.documentElement.clientWidth;
  HH = innerHeight;
  stopsAt();
  const want = shape();
  if (want !== bname) {
    use(want);
    if (!B) return;
  }
  if (!B) return;
  nar = W <= 700 || W / HH < 1.36;
  document.documentElement.classList.toggle('nar', nar);
  dpr = Math.min(devicePixelRatio || 1, 1.75) * scaleQ;
  clockSize();
  $('c').width = W * dpr;
  $('c').height = HH * dpr;
  const [aw, ah] = B.as,
    u = $('ui').style,
    tall = B === BOARD.phone;
  let s = Math.min(W / aw, HH / ah),
    w = s * aw,
    h = s * ah,
    y = (HH - h) / 2;
  if (tall) {
    y = Math.max(0, (HH - h) * 0.35);
    Object.assign(u, { left: '10px', width: W - 20 + 'px' });
    u.top = Math.min(y + h * 0.745, HH - $('ui').offsetHeight - 2) + 'px';
  } else {
    u.left = (W - w) / 2 + w * 0.31 + 'px'; // centred on the name, between the hangar and the clock tower
    u.width = w * 0.38 + 'px';
    const need = $('ui').offsetHeight;
    if (need <= h * 0.215) u.top = y + h * 0.775 + (h * 0.215 - need) / 2 + 'px';
    else {
      u.left = '12px';
      u.width = W - 24 + 'px';
      const n = $('ui').offsetHeight,
        free = HH - n - 14;
      s = Math.min(W / aw, free / ah);
      w = s * aw;
      h = s * ah;
      y = Math.max(0, (free - h) * 0.45);
      u.top = y + h + 4 + 'px';
    }
  }
  R = [(W - w) / 2, y, w, h];
  // where the scenes sit. they hang from the top edge, because that is where the titles are.
  // a very wide window would cut the bottom off, so there the picture stops growing and melts into the sides
  if (nar) {
    const k = Math.max(W / 16, (HH * 0.63) / 9);
    KR = [Math.min(0, Math.max(W - k * 16, W / 2 - k * 16 * 0.335)), 0, k * 16, k * 9];
  } else {
    const k = Math.min(Math.max(W / 16, HH / 9), HH / 9 / 0.87);
    KR = [(W - k * 16) * (W < k * 16 ? 0.12 : 0.5), 0, k * 16, k * 9];
  }
  [...$('hot').children].forEach((b, i) => {
    const a = B.area[i];
    Object.assign(b.style, {
      left: R[0] + a[0] * w + 'px',
      top: y + a[1] * h + 'px',
      width: a[2] * w + 'px',
      height: a[3] * h + 'px',
    });
  });
}
addEventListener('resize', () => {
  setTimeout(() => ab && abLay(), 0);
  const rest = !flying(),
    k = P[1] ? Y / P[1] : 0;
  size();
  words();
  bar();
  if (fog && !fog.film) settle();
  loadFilm();
  lay();
  Y = ab ? P[deskAt()] : rest ? P[at] : k * P[1];
  sy = Y;
  wrote = Math.round(sy);
  if (!touch) scrollTo({ top: wrote, behavior: 'instant' });
});

// ---------- interaction
let cur = [-1, -1],
  aim = [0.5, 0.62],
  par = [0, 0],
  start = 0,
  runner = null,
  amb = [],
  nextAmb = 4.5,
  nextSpark = 0,
  moved = 0,
  spin = 0,
  touched = false;
const toUV = (e) => [(e.clientX - R[0]) / R[2], (e.clientY - R[1]) / R[3]],
  inside = (p) => p.map((v) => Math.min(0.98, Math.max(0.02, v)));
addEventListener('pointermove', (e) => {
  if (sc) return;
  const p = toUV(e);
  moved += Math.hypot(p[0] - aim[0], p[1] - aim[1]);
  aim = p;
  touched = true;
});
addEventListener('pointerdown', (e) => {
  if (sc) return;
  aim = toUV(e);
  cur = aim.slice();
  moved = 1;
  touched = true;
});
const need = (i) => shots[i] || ((shots[i] = {}), load('assets/scenes/' + SHOT[i]).then((m) => (shots[i].t = tex(m, true))));

// ---------- a small Kanban board: drag a card, or just press it to send it to the next column
let sent = -9;
function board(el, cols, moved, drag) {
  const box = cols.map((c) => {
      const d = document.createElement('div'),
        h = document.createElement('i');
      h.textContent = c;
      d.append(h);
      el.append(d);
      return d;
    }),
    cards = new Map();
  const label = (b) => b.setAttribute('aria-label', b.textContent + ', in ' + cols[b.dataset.c] + '. Press to move');
  const place = (id, c, quiet) => {
    const b = cards.get(id);
    if (!b) return;
    const a = b.getBoundingClientRect();
    b.style.transform = '';
    box[c].append(b);
    b.dataset.c = c;
    label(b);
    const z = b.getBoundingClientRect();
    if (!still)
      b.animate([{ transform: `translate(${a.left - z.left}px,${a.top - z.top}px)` }, { transform: 'none' }], {
        duration: quiet ? 420 : 180,
        easing: 'cubic-bezier(.2,.8,.2,1)',
      });
  };
  const add = (id, text, c = 0) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.dataset.c = c;
    cards.set(id, b);
    box[c].append(b);
    label(b);
    if (!still)
      b.animate(
        [
          { opacity: 0, transform: 'translateY(-10px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 260 },
      );
    let x,
      y,
      far = 0;
    const over = (e) =>
      box.findIndex((d) => {
        const r = d.getBoundingClientRect();
        return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top - 20 && e.clientY <= r.bottom + 20;
      });
    b.onpointerdown = (e) => {
      x = e.clientX;
      y = e.clientY;
      far = 0;
      b.setPointerCapture(e.pointerId);
      b.classList.add('up');
    };
    b.onpointermove = (e) => {
      if (!b.classList.contains('up')) return;
      far = Math.max(far, Math.hypot(e.clientX - x, e.clientY - y));
      b.style.transform = `translate(${e.clientX - x}px,${e.clientY - y}px)`;
      const o = over(e);
      if (drag && far > 6) {
        const r = el.getBoundingClientRect();
        drag(id, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
      }
      box.forEach((d, i) => d.classList.toggle('hot', far > 6 && i === o && i != b.dataset.c));
    };
    const end = (e) => {
      if (!b.classList.contains('up')) return;
      b.classList.remove('up');
      box.forEach((d) => d.classList.remove('hot'));
      if (far > 6) {
        const o = e.type === 'pointerup' ? over(e) : -1,
          c = +b.dataset.c;
        if (o >= 0 && o !== c) {
          place(id, o);
          moved(id, o);
        } else place(id, c);
      } else b.style.transform = '';
    };
    b.onpointerup = end;
    b.onpointercancel = end;
    b.onclick = () => {
      if (far > 6) {
        far = 0;
        return;
      }
      const o = (+b.dataset.c + 1) % cols.length;
      place(id, o);
      b.focus({ preventScroll: true });
      moved(id, o);
    };
  };
  return {
    place,
    add,
    cards,
    at: (id) => +cards.get(id).dataset.c,
    clear() {
      cards.forEach((b) => b.remove());
      cards.clear();
    },
  };
}
const COL = ['To do', 'Doing', 'Done'];
// ---------- Valex: one project board, shown three times. your HTML board, your tower and your teammate's tower
let sc = 0,
  trip = null,
  m0 = -99;
const TASK = ['Fix login', 'Write tests', 'New design', 'Launch page'],
  FACE = [
    { x: [0.2542, 0.3395], y: [0.3614, 0.2659, 0.7568, 0.6818] },
    { x: [0.3713, 0.4552], y: [0.2127, 0.1193, 0.6443, 0.5625] },
  ],
  mixf = (a, b, k) => a + (b - a) * k;
const onFace = (j, w, v) => {
    const f = FACE[j],
      a = mixf(f.y[0], f.y[1], w),
      b = mixf(f.y[2], f.y[3], w);
    return [mixf(f.x[0], f.x[1], w), mixf(a, b, v)];
  },
  fromFace = (j, p) => {
    const f = FACE[j],
      w = (p[0] - f.x[0]) / (f.x[1] - f.x[0]),
      a = mixf(f.y[0], f.y[1], w),
      b = mixf(f.y[2], f.y[3], w);
    return [w, (p[1] - a) / (b - a)];
  };
const START = [0, 0, 1, 0],
  lists = [[], []],
  L = [0, 1].map(() => TASK.map(() => ({ x: 0.5, y: 1.15, g: 0, a: 0 }))),
  packs = [];
let hand = null,
  over = null,
  lastMove = 0,
  auto = 0;
const reset = () => {
  for (const j of [0, 1]) {
    lists[j] = [[], [], []];
    START.forEach((c, i) => lists[j][c].push(i));
  }
};
reset();
const slot = (j, i) => {
    for (let c = 0; c < 3; c++) {
      const r = lists[j][c].indexOf(i);
      if (r >= 0) return [(c * 4 + 1.5) / 11, (4.5 + r * 4) / 22];
    }
  },
  put = (j, i, c) => {
    for (const l of lists[j]) {
      const r = l.indexOf(i);
      if (r >= 0) l.splice(r, 1);
    }
    lists[j][c].push(i);
  },
  where = (j, i) => lists[j].findIndex((l) => l.includes(i));
// a card was dropped on side j: remember it, then fire it across to the other tower
function send(j, i, c, who) {
  const o = 1 - j;
  put(j, i, c);
  lastMove = now;
  L[j][i].g = 1;
  if (j === 1 || who !== 'panel') kb.place(i, c, true);
  const go = () => {
    put(o, i, c);
    L[o][i].g = 1;
  };
  if (still) go();
  else packs.push({ i, j, t: now, go });
  $('say').textContent =
    who === 'mate'
      ? 'Your teammate moved "' + TASK[i] + '" to ' + COL[c]
      : '"' + TASK[i] + '" moved to ' + COL[c] + ' for everyone';
}
const kb = board(
  $('k1'),
  COL,
  (i, c) => {
    hand = null;
    auto = 9;
    send(0, i, c, 'panel');
  },
  (i, x, y) => {
    hand = { i, j: 0, w: x, v: 0.12 + y * 0.62, panel: true };
  },
);
TASK.forEach((t, i) => {
  kb.add(i, t, START[i]);
  kb.cards.get(i).style.setProperty('--k', ['#ff9933', '#ffe6bd', '#ff5c2b', '#8cbdff'][i]);
});
addEventListener('pointerup', () => {
  if (hand?.panel) hand = null;
});
// how close the camera stands to the towers. the films arrive at and leave from 1.2, the visitor sees the whole towers
let near_ = 1.2;
const kz = () => (nar ? 1.04 : near_),
  toK = (e) => [0.32 + ((e.clientX - KR[0]) / KR[2] - 0.32) / kz(), 0.42 + ((e.clientY - KR[1]) / KR[3] - 0.42) / kz()],
  pick = (e) => {
    if (at !== 2 || flying() || mt() < 2.4) return null;
    const p = toK(e),
      q = touch ? 0.035 : 0.02;
    let best = null,
      bd = q;
    for (const j of [0, 1])
      TASK.forEach((_, i) => {
        const s = onFace(j, L[j][i].x, L[j][i].y),
          d = Math.hypot(p[0] - s[0], (p[1] - s[1]) * 0.5625);
        if (d < bd) {
          bd = d;
          best = { i, j };
        }
      });
    return best;
  };
$('c').addEventListener('pointerdown', (e) => {
  const h = pick(e);
  if (!h) return;
  e.preventDefault();
  const [w, v] = fromFace(h.j, toK(e));
  hand = { ...h, w, v };
  auto = 9;
  $('c').setPointerCapture(e.pointerId);
  $('c').className = 'grabbing';
});
$('c').addEventListener('pointermove', (e) => {
  if (hand && !hand.panel) {
    const k = toK(e),
      f = (x) => {
        const F = FACE[x].x;
        return Math.abs(k[0] - (F[0] + F[1]) / 2);
      };
    const j = f(0) < f(1) ? 0 : 1;
    hand.on = j;
    const [w, v] = fromFace(hand.j, k);
    hand.w = w;
    hand.v = v;
  } else {
    over = pick(e);
    $('c').className = over ? 'grab' : '';
  }
});
const drop = () => {
  if (!hand || hand.panel) return;
  const h = hand;
  hand = null;
  $('c').className = '';
  const other = h.on !== undefined && h.on !== h.j,
    p = onFace(h.j, h.w, h.v),
    w = other ? fromFace(h.on, p)[0] : h.w,
    c = Math.min(2, Math.max(0, Math.floor((w * 11) / 4 + 0.1)));
  if (c !== where(h.j, h.i)) send(h.j, h.i, c, h.j ? 'mate2' : 'you');
};
$('c').addEventListener('pointerup', drop);
$('c').addEventListener('pointercancel', () => {
  hand = null;
});
const mt = () => (m0 < -50 ? 0 : still ? 99 : now - m0);
const sm = (a, b, x) => {
  x = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return x * x * x * (x * (x * 6 - 15) + 10);
};
// one map, one camera, one path. x runs from 0 (whole board) to 1 (standing at the towers), forwards or backwards
const DUR = { race: 2.6, film: 1.35, dive: 1.35, soft: 1.35 },
  MATCH = { desk: { ua: [0.129, 0.2263], M: [2.385, 2.145] }, phone: { ua: [0.2442, 0.1283], M: [1.321, 4.269] } },
  KA = [0.314, 0.44];
const DV = { desk: { 1: [0.5, 0.1], 4: [0.8816, 0.838] }, phone: { 1: [0.55, 0.645], 4: [0.84, 0.616] } };
let X = 0,
  path = null;
function camera() {
  const m = MATCH[bname],
    z = kz(),
    pv = [0.32, 0.42],
    mid = [(W / 2 - R[0]) / R[2], (HH / 2 - R[1]) / R[3]],
    fe = [0, 1].map((i) => (KR[i] + KR[i + 2] * (pv[i] + (KA[i] - pv[i]) * z) - R[i]) / R[i + 2]),
    zE = ((m.M[0] * KR[2] * z) / R[2] + (m.M[1] * KR[3] * z) / R[3]) / 2,
    race = trip?.k === 'race',
    a = race ? sm(0, 0.62, X) : 0,
    b = race ? sm(0.38, 1, X) : sm(0, 1, X),
    g = race ? sm(0.06, 1, X) : sm(0, 1, X);
  const sig = path ? along(path, sm(0.04, 0.86, X)) : m.ua,
    see = path ? along(path, sm(0.02, 0.92, X)) : m.ua,
    cc = [0, 1].map((i) => mixf(mixf(mid[i], see[i], a), m.ua[i], b)),
    f = [0, 1].map((i) => mixf(mid[i], fe[i], b)),
    zs = Math.exp(Math.log(zE) * g),
    nat = [0, 1].map((i) => (zE * R[i + 2]) / (KR[i + 2] * z)),
    k = sm(0.55, 1, X);
  return { cc, f, zs, sig, ua: m.ua, M: [0, 1].map((i) => mixf(m.M[i], nat[i], k)), te: X };
}
const calm = (r) => {
  for (let n = 0; n < 10; n++)
    r = r.map((p, i) => (i && i < r.length - 1 ? [0, 1].map((q) => (r[i - 1][q] + p[q] * 2 + r[i + 1][q]) / 4) : p));
  return r;
};
// put the camera at the towers. film=true: the lights start where the film left them, then glide to the visitor's own layout
const ready = () => {
  packs.length = 0;
  TASK.forEach((_, i) =>
    [0, 1].forEach((j) => {
      const p = slot(j, i);
      Object.assign(L[j][i], { x: p[0], y: p[1], a: 1, g: 0 });
    }),
  );
};
function towers(film) {
  near_ = film ? 1.2 : 1;
  need(0);
  sc = 1;
  X = 1;
  path = null;
  trip = { k: 'soft', t: now };
  if (film) {
    const c = lists.map((l) => l.map((q) => [...q]));
    reset();
    ready();
    for (const j of [0, 1]) lists[j] = c[j];
  } else ready();
  m0 = now - 3.9;
  auto = Math.max(auto, 0);
  lastMove = now + 1;
}
// ---------- flights. A: name -> jet -> hangar, B: hangar -> street -> towers, C: name -> street -> towers
const film = $('film'),
  FL = {
    A: { id: 'A', el: $('land'), src: 'assets/film/bombardier.mp4', mb: 13262825, to: 1, from: 0 },
    B: { id: 'B', el: $('hop'), src: 'assets/film/hangar-valex.mp4', mb: 7110451, to: 2, from: 1 },
    C: { id: 'C', el: film, src: 'assets/film/street.mp4', mb: 7105847, to: 2, from: 0 },
    D: { id: 'D', el: $('dive'), src: 'assets/film/valex-uart.mp4', mb: 4783542, to: 3, from: 2 },
    U: { id: 'U', el: $('send'), src: 'assets/film/uart-send.mp4', mb: 6036485, to: 3, from: 3 },
    G: { id: 'G', el: $('go'), src: 'assets/film/hangar-in.mp4', mb: 5257380, to: 1, from: 1 }, // through the hangar door
    H: { id: 'H', el: $('out'), src: 'assets/film/hangar-out.mp4', mb: 2732426, to: 1, from: 1 }, // and back out
    E: { id: 'E', el: $('climb'), src: 'assets/film/uart-clock.mp4', mb: 8388546, to: 4, from: 3, k0: 0 },
    Q: { id: 'Q', el: $('drop'), src: 'assets/film/uart-dive.mp4', mb: 2229353, to: 3, from: 0 },
    P: { id: 'P', el: $('fall'), src: 'assets/film/clock-dive.mp4', mb: 7056763, to: 4, from: 0, k0: 44 / 60 },
  };
const KN = 492;
for (const f of Object.values(FL)) {
  f.st = 0;
  f.pc = 0;
} // st: 0 not started, 1 loading, 2 ready, 3 not possible
let fl = null,
  flT = 0,
  tok = 0,
  pend = null,
  hang = false,
  hangT = 0,
  flyFrom = 0;
const thrifty = navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType || '');
const canFly = () => bname === 'desk' && !still && !thrifty && W / HH >= 1,
  ok = (f) =>
    f.st === 2 &&
    f.el.readyState >= 2 &&
    !f.el.seeking &&
    f.el.currentTime < 0.05 &&
    (f.to === 1
      ? $('hgi').complete && (f.id !== 'G' || ($('ini').complete && !!shots[7]?.t))
      : f.to === 2
        ? !!shots[0]?.t
        : f.to === 4
          ? !!K
          : !!shots[5]?.t && !!shots[6]?.t && $('sti').complete);
async function loadFlight(f) {
  if (!canFly() || f.st) return;
  f.st = 1;
  if (f.to === 3) scene();
  if (f.to === 4) loadClock();
  if (f.id === 'G') openRoom();
  const v = f.el;
  v.oncanplay = () => {
    if (f.st === 1) {
      f.st = 2;
      f.pc = 1;
      setTimeout(ahead, 400);
    }
  };
  v.onerror = () => {
    f.st = 3;
  };
  v.onended = () => {
    if (fl === f) arrive();
  };
  v.preload = 'auto';
  try {
    // the whole film goes into memory first, so it can never stall half way
    const r = await fetch(f.src);
    if (!r.ok) throw 0;
    const all = +r.headers.get('content-length') || f.mb,
      rd = r.body.getReader(),
      parts = [];
    let n = 0;
    for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      parts.push(value);
      n += value.length;
      f.pc = Math.min(0.99, n / all);
    }
    v.src = URL.createObjectURL(new Blob(parts, { type: 'video/mp4' }));
  } catch (e) {
    v.src = f.src;
  }
  v.load();
}
// one film at a time, and only the ones that can start from here. stop: the visitor is pointing at this one
const NEXT = ['AQPC', 'GBH', 'D', 'UE', ''];
function ahead(stop) {
  const l = Object.values(FL);
  if (stop && at === 0) {
    const f = l.find((f) => f.from === 0 && f.to === stop);
    if (f && !f.st) loadFlight(f);
    return;
  }
  if (l.some((f) => f.st === 1)) return;
  const n = [...NEXT[at]].find((n) => !FL[n].st);
  // on the board, the second and later films wait until the visitor has settled in
  if (n) setTimeout(() => FL[n].st || loadFlight(FL[n]), at === 0 && n !== 'A' ? 5000 : 0);
}
const loadFilm = () => {
  if (!$('hgi').src) $('hgi').src = 'assets/scenes/hangar.webp';
  if (at === 0) loadFlight(FL.A);
  else ahead();
};
const seat = (el, r) => {
  el.style.transform = `translate(${r[0]}px,${r[1]}px) scale(${r[2] / 1600},${r[3] / 900})`;
};
// where the film sits: starts exactly on the page (board or hangar), fills the window, ends exactly on the next view
const full_ = (f) => 'BDUEQPGH'.includes(f.id);
function lay() {
  seat($('hg'), KR);
  seatRoom();
  seat($('st'), UR(car));
  seat($('lv'), UR(car));
  edges();
  if (stOn && !fl) seat(send_(), KR);
  if (!fl) return;
  const d = fl.el.duration || 9,
    t = fl.el.currentTime,
    cs = Math.max(W / 16, HH / 9),
    cv = [(W - cs * 16) / 2, Math.min(0, (HH - cs * 9) * 0.35), cs * 16, cs * 9],
    a = full_(fl) ? KR : R,
    wide = full_(fl),
    k = wide ? 0 : sm(0.07, 1.4, t),
    e = fl.id === 'A' ? sm(d - 2.6, d - 0.4, t) : sm(d - 2.3, d - 0.35, t);
  if (fl.to === 4 && !KC) clockSize();
  const z = fl.to === 4 && KC,
    g = !z ? 0 : fl.id === 'P' ? 1 : sm(1.5, 6.6, t);
  seat(fl.el, (fl.r = [0, 1, 2, 3].map((i) => (z ? mixf(KR[i], KC[i], g) : mixf(mixf(a[i], cv[i], k), KR[i], e)))));
}
// stop 3, the wet street. car: 0 = waiting for the visitor, 2 = the message has been read
let car = 0,
  stOn = false,
  stT = 0;
const UR = (c) => {
  if (W / HH >= 1) return KR;
  const w = c === 2 ? Math.min(W / 0.55, (HH * 0.62 * 16) / 9) : Math.max(W, HH),
    h = (w * 9) / 16;
  return [Math.min(0, Math.max(W - w, W / 2 - w * (c === 2 ? 0.715 : 0.2))), 0, w, h];
};
function scene() {
  need(5);
  need(6);
  if (!$('sti').src) {
    $('sti').src = 'assets/scenes/street-wait.webp';
    $('ste').src = 'assets/scenes/street-end.webp';
  }
}
const send_ = () => FL.U.el,
  rest = () => canFly() && FL.U.st === 2;
// while the visitor waits, the film is already there, paused on its first picture. pressing the button only lets it run
function hold() {
  const v = send_();
  if (!stOn || !rest() || fl || fog) return;
  const want = car === 2 ? 1 : 0;
  if (want ? !v.ended && v.currentTime < (v.duration || 9) - 0.1 : v.currentTime > 0.02 || v.seeking) return;
  seat(v, KR);
  v.style.transition = 'none';
  v.classList.add('on');
}
function letGo() {
  const v = send_();
  if (fl === FL.U) return;
  v.style.transition = 'none';
  v.classList.remove('on');
  v.pause();
  if (v.currentTime > 0)
    try {
      v.currentTime = 0;
    } catch (e) {}
}
function live(on) {
  const e = $('lv').classList;
  e.toggle('end', car === 2);
  e.toggle('on', !!on);
  seat($('lv'), UR(car));
}
function street(on, now_) {
  if (!on) letGo();
  stOn = !!on;
  live(on);
  stT = now;
  scene();
  const e = $('st').classList;
  e.toggle('now', !!now_);
  e.toggle('end', car === 2);
  seat($('st'), UR(car));
  e.toggle('on', stOn);
}
function sendCar() {
  if (flying() || at !== 3) return;
  if (canFly() && FL.U.st < 3) {
    if (car === 2) {
      again(FL.U);
      letGo();
    } else {
      launch = performance.now();
      boost = 0;
      pend = { f: FL.U, t: now || 0.001 };
      if (ok(FL.U)) play(FL.U);
      else loadFlight(FL.U);
    }
    return;
  }
  const a = still ? null : snapshot(null, false);
  street(false, true);
  car = 2;
  fog = a ? { a, to: 3, t: now, zoomA: mid_(), zA: 1.02, zoomB: mid_(), zB: 1.1 } : null;
  if (a) {
    panels(0);
    paint();
  } else settle();
}
$('sc').onclick = sendCar;
function off(f, ms) {
  f.el.classList.remove('on');
  setTimeout(() => {
    if (fl !== f) {
      f.el.pause();
      try {
        f.el.currentTime = 0;
      } catch (e) {}
    }
  }, ms || 300);
}
function play(f) {
  if (f.id === 'U' || f.id === 'E') {
    live(false);
    f.el.style.transition = 'none';
  } else if ('QP'.includes(f.id)) f.el.style.transition = '';
  if (f.to === 4 && K) {
    K.film((kN = KN - 30));
    $('cu').value = 25;
  }
  fl = f;
  pend = null;
  flT = now;
  flyFrom = f.id === 'U' ? 2 : 'GH'.includes(f.id) ? 0 : f.from;
  rate = 1;
  const my = ++tok,
    v = f.el;
  v.playbackRate = 1;
  fog = null;
  lay();
  v.classList.add('on');
  $('skip').classList.add('on');
  panels(0);
  const p = v.play();
  if (p)
    p.catch(() => {
      if (fl === f && my === tok && !document.hidden) finish();
    });
}
// ---------- the words. every title has its own place in the picture, measured on a scene of 1920 x 1080
const PANEL = ['', 'v2', 'v1', 'v3', 'v4'],
  SHADES = ['', '', 'shade-valex', 'shade-street', 'shade-clock'];
let inner = '', // the demo that is open inside a project: 'plane' or 'board'
  dtOn = 0; // the project whose details are open
const src_ = (el, name) => el.src || (el.src = 'assets/scenes/' + name + '.webp');
function panels(i, pre) {
  if (!i || pre) demo('', true);
  else if (i === 1) demo(room ? 'plane' : '', true);
  $('v2').classList.toggle('in_', i === 1 && room);
  $('in').classList.toggle('say', i === 1 && room);
  for (let k = 1; k < 5; k++) {
    const e = $(PANEL[k]).classList;
    e.toggle('pre', i === k && !!pre);
    e.toggle('on', i === k);
    $('sh' + k).classList.toggle('on', i === k && !(i === 3 && (nar || car === 2)) && i !== 1);
  }
  $('floor').classList.toggle('on', nar && i > 0 && !(i === 1 && room));
  if (SHADES[i]) src_($('sh' + i), SHADES[i]);
  if (i === 4) src_($('spire'), 'spire');
  if (i === 3) {
    $('se3').textContent =
      car === 2
        ? 'The circuit sent “Pj Lr”, ten bits for every letter. The screen turns it back into words.'
        : 'A digital circuit that sends traffic light changes to a computer, one bit at a time.';
    $('v3').classList.toggle('read', car === 2 && !nar); // the message is on the screen: the title steps aside
    $('sc').firstChild.textContent = car === 2 ? 'Send another car' : 'Send a car';
  }
  if (i) words();
  bar();
  if (i && !pre && focus_) {
    $(focus_).focus({ preventScroll: true });
    focus_ = '';
  }
}
let focus_ = ''; // where the keyboard goes when the camera has stopped
const seatTowers = () => {
  const z = kz();
  seat($('sh2'), [KR[0] + KR[2] * 0.32 * (1 - z), KR[1] + KR[3] * 0.42 * (1 - z), KR[2] * z, KR[3] * z]);
};
function words() {
  if (!B) return;
  const s = KR[2] / 1920,
    u = nar ? (W > 700 ? 0.95 : 0.7) : Math.min(s, W / 1650);
  document.documentElement.style.setProperty('--u', u + 'px');
  seat($('sh1'), KR);
  seatTowers();
  seat($('sh3'), KR);
  if (!KC) clockSize();
  seat($('sh4'), KC);
  const k = KC[2] / 1920,
    // x and y in the picture, and how much room the words need to each side
    spot_ = [
      0,
      [1492, 212, 380 * u],
      [1492, 212, Math.max(262, 350 * u)],
      car === 2 ? [1330, 806, 320 * u] : [1592, 58, Math.max(170, 215 * u)],
      [1368, 858, 300 * k],
    ];
  for (let i = 1; i < 5; i++) {
    const e = $(PANEL[i]),
      [x, y, half] = spot_[i],
      r = i === 4 ? KC : KR,
      box = [...e.children].find((b) => !b.hidden && b.matches('.in, .ix')),
      demo_ = !!box?.classList.contains('ix');
    if (i === 1 && room) {
      roomWords(e, box);
      continue;
    }
    let cx = Math.max(half + 20, Math.min(W - half - 20, r[0] + (x * r[2]) / 1920)),
      ty = r[1] + (y * r[2]) / 1920 - (demo_ ? 46 * u : 0);
    if (nar) {
      const pic = i === 3 ? UR(car) : r,
        h = box?.offsetHeight || 200;
      cx = W / 2;
      ty = Math.max(20, Math.min(pic[1] + pic[3] - 36, HH - (W > 700 ? 56 : 104) - h));
      if (i === at) $('floor').style.setProperty('--floor', ty - 84 + 'px');
    } else if (i === 4 || (i === 3 && car === 2)) ty = Math.min(ty, HH - 6 - (box?.offsetHeight || 70));
    e.style.setProperty('--cx', cx + 'px');
    e.style.setProperty('--ty', ty + 'px');
  }
  // PROCRASTIMATE stands behind the tower. the spire has to pass exactly between the I and the M
  $('ti').style.transform = `translate(${KC[0]}px,${KC[1]}px) scale(${k})`;
  const h = $('h4');
  h.style.left = '0px';
  const o = $('ti').getBoundingClientRect().left,
    gap = 0.27 * 75,
    I = ($('tI').getBoundingClientRect().right - o) / k - gap,
    M = ($('tM').getBoundingClientRect().left - o) / k;
  h.style.left = 872 - (I + M) / 2 + 'px';
  // the length of a session is set at the counter on the tower
  $('mi').style.transform = `translate(${KC[0] + 859 * k}px,${KC[1] + 897 * k}px)`;
  $('mm').style.left = -Math.max(214 * k, 86) + 'px';
  $('mp').style.left = Math.max(214 * k, 86) + 'px';
  Object.assign($('cu').style, {
    width: 316 * k + 'px',
    marginLeft: -158 * k + 'px',
    height: 74 * k + 'px',
    marginTop: -37 * k + 'px',
  });
}
// very wide windows: hide the straight edge of the picture
let edgeA = 0;
function edges(dt = 0) {
  const l = nar ? 0 : Math.max(0, KR[0]),
    [a, b] = $('edge').children;
  if (!l) {
    a.style.width = b.style.width = 0;
    return;
  }
  let want = at > 0 && !ab ? 1 : 0;
  if (fl && !full_(fl)) edgeA = want = sm(fl.el.duration - 2.6, fl.el.duration - 0.4, fl.el.currentTime);
  edgeA += (want - edgeA) * Math.min(1, dt * 7);
  for (const e of [a, b]) {
    e.style.width = l + 120 + 'px';
    e.style.setProperty('--solid', (l / (l + 120)) * 100 + '%');
    e.style.opacity = edgeA;
  }
}
// the small links at the bottom: back, replay, and what comes next
function bar() {
  const b = $('bar');
  b.classList.toggle('off', (!at && !ab) || ab?.dir < 0 || !!dtOn || (at === 4 && kMode === 'hush'));
  b.classList.toggle('no', flying() || ab?.m === 'contact' || (!!ab && abStack()));
  for (const [id, on] of [
    ['b0', ab?.m === 'about'],
    ['b2', ab?.m === 'contact'],
  ])
    on ? $(id).setAttribute('aria-current', 'page') : $(id).removeAttribute('aria-current');
  if (ab || at) $('next').textContent = 'Next: ' + (ab ? 'Contact' : at === LAST ? 'About' : NAMES[at + 1]);
  $('re').hidden = !at || !canFly() || wayIn().st === 3;
}
const wayIn = () => (at === 1 ? FL.A : at === 2 ? (FL.B.st < 3 ? FL.B : FL.C) : at === 3 ? FL.D : FL.E);
$('home').onclick = () => (ab ? about('', true) : to(0, 'line'));
$('next').onclick = () => (ab ? about('contact', true) : at === LAST ? about('about', true) : to(at + 1, 'click'));
$('re').onclick = () => again(wayIn());

// ---------- demos. the introduction steps aside, the demo takes its place, one link brings the words back
function demo(n, quiet) {
  if (n === inner) return;
  const was = inner,
    panel = n || was,
    [box, open_, own] = panel === 'plane' ? ['v2', 'bx', 'ap'] : ['v1', 'vx', 'bo'];
  inner = n;
  $(box).querySelector('.in').hidden = !!n;
  $(own).hidden = !n;
  if (panel === 'plane') bulletins();
  if (!n && !still)
    $(box)
      .querySelector('.in')
      .animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450 });
  words();
  if (!quiet) $(n ? 'boh' : open_).focus({ preventScroll: true });
}
$('vx').onclick = () => demo('board');
document.querySelectorAll('[data-back]').forEach((b) => (b.onclick = () => demo('')));

// Bombardier, inside the hangar. three made-up bulletins are stuck, one for each part of the plane.
// where each picture sits, where the part grows from, which way the light runs along it, and its outline for the mouse
const PARTS = [
    {
      n: 'Wing',
      f: 'wing',
      at: [0, 465, 610, 265],
      from: [545, 597],
      dir: '96deg',
      gap: 1,
      d: 'M27 539 46 598 67 617 104 633 241 625 251 624 422 615 544 614 541 604 513 580 479 565 429 563 428 568 100 612 79 612 40 543Z',
      h: "It's late.",
      p: 'Someone forgot to answer.',
      b: 'Send a reminder',
      ok: 'Reminder sent.',
    },
    {
      n: 'Cabin',
      f: 'cabin',
      at: [220, 300, 520, 375],
      from: [500, 431],
      dir: '115deg',
      d: 'M308 463 311 480 328 506 354 523 419 553 427 562 478 564 511 578 534 598 527 577 526 546 545 516 582 507 625 519 694 490 679 482 639 489 521 444 442 413 397 402 365 403 340 412 313 444Z',
      h: 'Waiting for a yes.',
      p: 'It needs one approval.',
      b: 'Approve',
      ok: 'Approved.',
    },
    {
      n: 'Tail',
      f: 'tail',
      at: [560, 190, 595, 455],
      from: [819, 550],
      dir: '15deg',
      gap: 1,
      d: 'M590 319 592 322 609 325 726 322 769 329 769 344 702 458 678 486 711 520 753 545 791 560 855 355 860 335 888 321 1126 322 1113 317 878 306 819 287 789 282 782 303 607 315Z',
      h: 'Ready to go.',
      p: 'Nobody has published it yet.',
      b: 'Publish',
      ok: 'Published.',
    },
  ],
  apT = [];
let room = false, // the camera is inside, or on its way there
  low = false, // no space beside the plane: the words go under it
  IN = [0, 0, 1600, 900], // where the picture sits in the window
  sel = -1,
  hov = -1,
  dark = 0,
  stop_ = 0,
  end_ = -9;
const later = (f, ms) => apT.push(setTimeout(f, ms));
const inRect = () => {
  const k = IN[2] / 1600;
  return low ? [IN[0] - 21.1 * k, IN[1] - 405.8 * k, 1259.3 * k, 1801.4 * k] : IN;
};
function openRoom() {
  const s = 'assets/scenes/hangar-in/';
  const want = SHOT[low ? 8 : 7];
  need(low ? 8 : 7);
  if (!$('ini').src.endsWith(want)) $('ini').src = 'assets/scenes/' + want;
  if ($('inp').firstChild) return;
  for (const q of PARTS) {
    const [x, y, w, h] = q.at,
      e = document.createElement('div'),
      img = (c, n) => Object.assign(new Image(), { className: c, src: s + n + '.webp', alt: '' });
    e.className = 'pt';
    Object.assign(e.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
    q.g = document.createElement('div');
    q.g.style.transformOrigin = `${q.from[0] - x}px ${q.from[1] - y}px`;
    q.own = img('own', q.f);
    q.lit = img('lit', q.f + '-lit');
    q.band = document.createElement('i');
    q.band.style.setProperty('--shape', `url(${new URL(s + q.f + '.webp', document.baseURI)})`);
    q.band.style.setProperty('--dir', q.dir);
    q.g.append(q.own, q.lit, q.band);
    if (q.gap) e.append((q.hole = img('gap', q.f + '-gap')));
    e.append(q.g);
    $('inp').append(e);
  }
}
PARTS.forEach((q, i) => {
  Object.assign(q, { l: 0, u: 0, k: 0, v: 0, t: 0, done: false });
  q.w = document.createElement('button');
  q.w.innerHTML = q.n + '<svg viewBox="0 0 13 13" aria-hidden="true"><path d="M2 7l3.2 3.2L11 3.5"/></svg>';
  q.path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  q.path.setAttribute('d', q.d);
  $('apw').append(q.w);
  $('hit').append(q.path);
  for (const e of [q.w, q.path]) {
    e.onclick = () => choose(i);
    e.onpointerenter = () => {
      hov = i;
      names();
    };
    e.onpointerleave = () => {
      if (hov === i) hov = -1;
      names();
    };
  }
});
// put the picture in the window. beside the plane there must be space for the words. if not, they go under it
function seatRoom() {
  const u = nar ? 0 : Math.min(KR[2] / 1920, W / 1650),
    side = W - (KR[0] + (KR[2] * 1195) / 1600);
  const was = low;
  low = nar || side < Math.max(208, 330 * u);
  if (!low) IN = KR;
  else {
    const k = W / 1247,
      say = Math.min(250, HH * 0.42),
      top = Math.max(16, (HH - 545 * k - say) / 2) - 190 * k;
    IN = [15 * k, HH > 1801 * k ? 405 * k : Math.min(405 * k, Math.max(HH - 1395 * k, top)), 1600 * k, 900 * k];
  }
  $('in').classList.toggle('low', low);
  $('v2').classList.toggle('low_', low);
  seat($('in'), IN);
  seat($('hit'), IN);
  if (was !== low && $('ini').src) openRoom();
}
function roomWords(e, box) {
  seatRoom();
  const u = low ? (W > 700 ? 0.8 : 0.62) : Math.min(KR[2] / 1920, W / 1650),
    k = IN[2] / 1600,
    edge = IN[0] + 1195 * k,
    right = Math.min(W, IN[0] + IN[2]);
  const room_ = low ? Math.min(420, W - 32) : Math.min(right - edge - 12, 420 * u + 40);
  e.style.setProperty('--room', room_ + 'px');
  $('ap').classList.toggle('slim', room_ < 250);
  e.style.setProperty('--u', u + 'px');
  const h = box?.offsetHeight || 230;
  e.style.setProperty('--cx', (low ? W / 2 : (edge + right) / 2 - 4) + 'px');
  e.style.setProperty(
    '--ty',
    (low ? Math.min(IN[1] + 742 * k + 10, HH - (W > 700 ? 52 : 104) - h) : Math.max(12, Math.min(IN[1] + 270 * k, HH - 60 - h))) + 'px',
  );
}
// the words change softly, the picture does the rest
const tell = (l, t, p, b, more) => {
  $('apl').textContent = l;
  $('aph').textContent = t;
  $('aps').textContent = p;
  $('apy').hidden = !b;
  if (b) $('apy').firstChild.textContent = b;
  $('apd').hidden = !more;
  $('ap').classList.toggle('fin', !!more);
  if (!still)
    for (const e of ['apl', 'aph', 'aps', 'apy', 'apd'])
      $(e).animate(
        [
          { opacity: 0, transform: 'translateY(5px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 420, easing: 'cubic-bezier(.2,.7,.2,1)' },
      );
  names();
  if (at === 1 && room) words();
};
const names = () =>
  PARTS.forEach((q, i) => {
    q.w.classList.toggle('ok', q.done);
    q.w.classList.toggle('lit', hov === i || sel === i);
    q.w.setAttribute('aria-pressed', sel === i);
    q.w.disabled = q.done;
    q.w.setAttribute('aria-label', q.n + (q.done ? ', moving again' : ', stuck'));
    q.path.classList.toggle('no', q.done);
  });
function overview() {
  sel = -1;
  const n = PARTS.filter((q) => !q.done).length;
  if (n)
    tell(
      'Made-up bulletins',
      n === 3 ? '3 bulletins are stuck.' : n === 2 ? '2 are still stuck.' : '1 is still stuck.',
      n === 3 ? 'Pick a part and get it moving.' : n === 2 ? 'Pick another part.' : 'One more to go.',
    );
  else {
    end_ = now;
    tell('Made-up bulletins', 'All 3 are moving again.', 'The real apps send reminders and record approvals.', 'Play again', true);
  }
}
function bulletins() {
  while (apT.length) clearTimeout(apT.pop());
  stop_ = now;
  end_ = -9;
  for (const q of PARTS) q.done = false;
  hov = -1;
  $('apv').textContent = '';
  overview();
}
function choose(i) {
  const q = PARTS[i];
  if (q.done || flying() || !room) return;
  while (apT.length) clearTimeout(apT.pop());
  sel = i;
  q.t = now;
  tell(q.n, q.h, q.p, q.b);
  $('aph').focus({ preventScroll: true });
}
$('apy').onclick = () => {
  if (sel < 0) {
    bulletins();
    $('aph').focus({ preventScroll: true });
    return;
  }
  const q = PARTS[sel];
  q.done = true;
  q.t = now;
  tell(q.n, q.ok, 'This one is moving again.');
  $('aph').focus({ preventScroll: true });
  later(() => {
    overview();
    $('apv').textContent = $('aph').textContent + ' ' + $('aps').textContent;
  }, 1500);
};
// one step back: from a part to the whole plane, then out of the hangar
function back() {
  if (sel >= 0) {
    while (apT.length) clearTimeout(apT.pop());
    overview();
    $('aph').focus({ preventScroll: true });
  } else leave();
}
$('apb').onclick = back;
function walk(f, there) {
  if (flying() || at !== 1 || room === there) return;
  seatRoom();
  launch = performance.now();
  boost = 0;
  focus_ = there ? 'aph' : 'bx';
  if (canFly() && !low && f.st < 3) {
    if (there) openRoom();
    if (ok(f)) {
      room = there;
      play(f);
    } else {
      loadFlight(f);
      pend = { f, t: now || 0.001 };
    }
    return;
  }
  openRoom();
  const a = still ? null : snapshot(null, hang);
  room = there;
  hangar(false, true);
  fog = a ? { a, to: 1, t: now, zoomA: mid_(), zA: there ? 1.22 : 1, zoomB: mid_(), zB: there ? 1 : 1.12 } : null;
  if (a) {
    panels(0);
    paint();
  } else settle();
}
$('bx').onclick = () => walk(FL.G, true);
const leave = () => walk(FL.H, false);
// every frame: the glow, the small pop and the dark around a part
function roomStep(dt) {
  const T = now - stop_,
    set = (e, k, v) => {
      if (e['_' + k] !== v) e.style[k] = e['_' + k] = v;
    },
    open_ = inner === 'plane';
  dark += ((sel >= 0 && open_ ? 0.5 : 0) - dark) * (1 - Math.exp(-dt * 8));
  if (still) dark = sel >= 0 && open_ ? 0.5 : 0;
  if (dark < 0.002) dark = 0;
  set($('ind'), 'opacity', dark.toFixed(3));
  PARTS.forEach((q, i) => {
    if (!q.g) return;
    const on = open_ && sel === i,
      age = now - q.t,
      w = (T - 0.25 - i * 0.8) % 2.7,
      wave = still ? 0.45 : T > 0.25 + i * 0.8 && w < 1.15 ? Math.sin((Math.PI * w) / 1.15) ** 2 * 0.62 : 0,
      ew = now - end_ - 0.15 - i * 0.22,
      fin = end_ > 0 && ew > 0 && ew < 1.5 ? Math.sin((Math.PI * ew) / 1.5) ** 2 * 0.85 : 0,
      want = !open_
        ? 0
        : on
          ? q.done
            ? 0.95 * Math.max(0, 1 - age / 1.3)
            : 0.93 + (still ? 0 : 0.05 * Math.sin(now * 4))
          : sel >= 0 || q.done
            ? hov === i && !q.done
              ? 0.35
              : fin
            : hov === i
              ? 0.72
              : wave,
      m = still ? 1 : 1 - Math.exp(-dt * (on ? 14 : 9));
    q.l += (want - q.l) * m;
    q.u += ((on ? 1 : 0) - q.u) * (still ? 1 : 1 - Math.exp(-dt * 8));
    // a small spring, so the part pops out and settles
    const h = Math.min(dt, 0.034),
      to_ = on ? (q.done ? 0.35 : 1) : 0;
    if (still) q.k = 0;
    else
      for (let n = 0; n < 2; n++) {
        q.v += ((to_ - q.k) * 190 - q.v * 17) * (h / 2);
        q.k += q.v * (h / 2);
      }
    const show = q.u > 0.004 || Math.abs(q.k) > 0.003 ? 1 : 0;
    set(q.own, 'opacity', show);
    set(q.own, 'filter', show ? `brightness(${(1 - dark * (1 - q.u)).toFixed(3)})` : 'none');
    if (q.hole) {
      set(q.hole, 'opacity', show);
      set(q.hole, 'filter', show ? `brightness(${(1 - dark).toFixed(3)})` : 'none');
    }
    set(q.lit, 'opacity', q.l < 0.004 ? 0 : q.l.toFixed(3));
    set(q.g, 'transform', show ? `scale(${(1 + 0.03 * q.k).toFixed(5)})` : 'none');
    // the light that runs along the part: slowly while it waits, once and fast when it is fixed
    const p = q.done ? age / 0.8 : (age % 2.4) / 1.5,
      b = on && !still && p < 1 ? Math.sin(Math.PI * p) * (q.done ? 1 : 0.75) : 0;
    set(q.band, 'opacity', b.toFixed(3));
    if (b) set(q.band, 'backgroundPosition', `${(100 - p * 100).toFixed(1)}% ${(100 - p * 100).toFixed(1)}%`);
  });
}

// ---------- details: plain text over a dark scene. works at any moment, with or without films
let dtFrom = null;
function details(i, push) {
  if (i === dtOn) return;
  if (i && !dtOn) dtFrom = $(PANEL[i]).querySelector('[data-details]'); // some browsers do not focus a button on click
  dtOn = i;
  document.body.classList.toggle('read', !!i);
  $('dim').classList.toggle('on', !!i);
  $('dt').hidden = !i;
  for (let k = 1; k < 5; k++) $('d' + k).hidden = k !== i;
  $('main').inert = $('bar').inert = !!i;
  if (i) {
    $('dt').scrollTop = 0;
    $('d' + i + 't').focus({ preventScroll: true });
  } else if (dtFrom?.isConnected) dtFrom.focus({ preventScroll: true });
  bar();
  if (push) write(HASH[at] + (i ? '-details' : ''), true);
}
document.querySelectorAll('[data-details]').forEach((b) => (b.onclick = () => details(+b.dataset.details, true)));
$('dx').onclick = () => details(0, true);
$('dt').addEventListener('keydown', (e) => {
  // Tab stays inside while it is open
  if (e.key !== 'Tab') return;
  const l = [...$('dt').querySelectorAll('button,a')].filter((x) => x.offsetParent),
    a = document.activeElement;
  if (e.shiftKey ? a === l[0] : a === l[l.length - 1]) {
    e.preventDefault();
    l[e.shiftKey ? l.length - 1 : 0].focus();
  }
});
function hangar(on, now_) {
  hang = on ? (room ? 2 : 1) : 0;
  hangT = now;
  $('hg').classList.toggle('now', !!now_);
  if (!$('hgi').src) $('hgi').src = 'assets/scenes/hangar.webp';
  seat($('hg'), KR);
  $('hg').classList.toggle('on', on);
  seatRoom();
  $('in').classList.toggle('now', !!now_);
  $('in').classList.toggle('on', hang === 2);
}
// the film (or the short move) is over: show the real stop underneath it
let kN = 0;
function arrive() {
  const f = fl;
  fl = null;
  fog = null;
  pend = null;
  $('skip').classList.remove('on');
  if (at === 1) {
    room = f?.id === 'G';
    hangar(true, true);
    sc = 0;
    X = 0;
    panels(1);
    if (f) off(f);
  } else if (at === 2) {
    towers(!!f);
    hangar(false, !!f);
    if (f) off(f);
    panels(2);
  } else if (at === 3) {
    sc = 0;
    X = 0;
    car = f?.id === 'U' ? 2 : 0;
    hangar(false, true);
    street(true, true);
    if (f && f.id !== 'U') off(f);
    hold();
    panels(3);
  } else if (at === 4) {
    sc = 0;
    X = 0;
    hangar(false, true);
    street(false, true);
    if (f && K) {
      while (kN < KN) {
        K.tick(1 / 60);
        kN++;
      }
      K.draw();
    }
    clock(true, true);
    if (f) off(f, 60);
    panels(4);
  }
}
// Replay shows the flight again without leaving. a cut in time, so it goes through the fog too
function again(f) {
  if (flying()) return;
  launch = performance.now();
  boost = 0;
  flyFrom = f.id === 'U' ? 2 : f.from;
  f.again = 1;
  pend = { f, t: now || 0.001 };
  loadFlight(f);
}
function replay(f) {
  pend = null;
  f.again = 0;
  const a = still ? null : snapshot(null, hang),
    v = f.el;
  room = false;
  panels(0);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tC);
  try {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v);
  } catch (e) {
    play(f);
    return;
  }
  hangar(false, true);
  street(false, true);
  clock(false, true);
  fog = { a, to: at, film: f, t: now, zoomA: mid_(), zA: 1.02, zoomB: mid_(), zB: 1.13 };
  paint();
}
// ---------- fog: from whatever is on screen right now (even half a flight) to a stop
const tA = gl.createTexture(),
  tB = gl.createTexture(),
  tC = gl.createTexture();
for (const t of [tA, tB, tC]) {
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  clamp2();
}
let fog = null;
const FOG = 1.05,
  full = () => [0, 0, W, HH],
  mid_ = () => [W / 2, HH / 2],
  spot = (i) => [R[0] + B.zoom[i][0] * R[2], R[1] + B.zoom[i][1] * R[3]];
const grabCanvas = (t) => {
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGB, 0, 0, $('c').width, $('c').height, 0);
};
// flip: a copy of the canvas is stored upside down compared to a loaded picture
let painting = false;
const paint = () => {
  painting = true;
  step(0, true);
  painting = false;
};
const flip = (r) => [r[0], r[1] + r[3], r[2], -r[3]];
let deskA = null; // the desk, when a project comes after it
function snapshot(was, wasHang) {
  // what the visitor sees now: a film frame, the hangar, or the live canvas
  if (deskA) return deskA;
  if (was && was.el.readyState >= 2 && now - flT > 0.2) {
    const v = was.el;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tA);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v);
      return { t: tA, r: was.r || KR };
    } catch (e) {}
  }
  if (kOn && !fog && K) return { t: clockTex(tA), r: full() };
  if (stOn && !fog && shots[car === 2 ? 6 : 5]?.t) return { t: shots[car === 2 ? 6 : 5].t, r: UR(car) };
  if (wasHang === 2 && !fog && shots[low ? 8 : 7]?.t) return { t: shots[low ? 8 : 7].t, r: inRect() };
  if (wasHang && !fog && shots[3]?.t) return { t: shots[3].t, r: KR };
  paint();
  grabCanvas(tA);
  return { t: tA, r: flip(full()) };
}
// stop 4, the clock tower. loaded when the visitor gets close, then it keeps its own time, even while they look at something else
let K = null,
  kErr = false,
  kLoad = null,
  kOn = false,
  kWait = 0;
const kReady = () => K || kErr;
function loadClock() {
  if (kLoad) return kLoad;
  return (kLoad = import('./clock.js')
    .then((m) => m.clock($('k'), 'assets/clock/', { still, running: true }))
    .then((k) => {
      K = k;
      k.on(clockUI);
      clockSize();
      clockUI();
    })
    .catch((e) => {
      kErr = true;
      console.warn('clock', e);
    }));
}
function clockSize() {
  const d = Math.min(devicePixelRatio || 1, 2, 2560 / W) * scaleQ;
  let q,
    f = 0;
  const cover = Math.min(Math.max(W / 1920, HH / 1080), HH / 1080 / 0.87);
  if (nar) {
    // tall window: the tower and its title, words below
    const u = Math.min(W / 1040, (HH * 0.72) / 1080);
    q = [Math.min(0, Math.max(W - 1920 * u, W / 2 - 700 * u)), 0, 1920 * u, 1080 * u];
    f = 1;
  } else {
    const w = 1920 * cover;
    q = [w > W ? Math.min(0, Math.max(W - w, W / 2 - (920 / 1920) * w)) : (W - w) / 2, 0, w, 1080 * cover];
  }
  KC = q;
  K?.size(
    Math.round(W * d),
    Math.round(HH * d),
    q.map((v) => v * d),
    f,
  );
}
function clock(on, now_) {
  kOn = !!on;
  const e = $('k').classList;
  e.toggle('now', !!now_);
  e.toggle('on', kOn);
  if (on) loadClock();
}
const clockTex = (t) => {
  K.draw();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, $('k'));
  return t;
};
let kMode = '',
  kFocus = 0;
function clockUI() {
  const S = K.S,
    m = S.mode === 'quiet' && !S.end ? 'hush' : S.mode;
  if (m === kMode) return;
  kMode = m;
  const inside = $('v4').contains(document.activeElement),
    run = m === 'quiet' || m === 'pause';
  $('v4').classList.toggle('off', m === 'hush');
  $('v4').classList.toggle('run', run);
  bar();
  if (m === 'hush') return;
  $('pa').hidden = run;
  $('pb').hidden = !run;
  $('pz').textContent = m === 'pause' ? 'Keep going' : 'Pause';
  $('se4').textContent = m === 'done' ? 'Done. The city is waking up again.' : 'A focus timer that helps you get started.';
  $('gs').firstChild.textContent = m === 'done' ? 'Start another one' : 'Start focus';
  $('ls').textContent =
    m === 'quiet' ? 'Focus session started' : m === 'pause' ? 'Paused' : m === 'done' ? 'Session finished' : '';
  if (kFocus || (inside && at === 4)) {
    kFocus = 0;
    (run ? $('pz') : $('gs')).focus({ preventScroll: true });
  }
}
$('gs').onclick = () => {
  if (K) {
    kFocus = 1;
    K.start();
  }
};
$('pz').onclick = () => K?.pause();
$('rs').onclick = () => K?.reset();
$('sk').onclick = () => K?.skip();
// the length: minus and plus beside the counter, or type it straight onto the counter
const minutes = (m) => {
  m = Math.min(180, Math.max(1, m));
  $('cu').value = m;
  K?.set(m);
};
const five = (d) => () => {
  const v = +$('cu').value || 25;
  minutes(d > 0 ? Math.floor(v / 5) * 5 + 5 : Math.ceil(v / 5) * 5 - 5);
};
$('mm').onclick = five(-1);
$('mp').onclick = five(1);
$('cu').onfocus = () => $('cu').select();
$('cu').oninput = () => {
  const v = ($('cu').value = $('cu').value.replace(/\D/g, ''));
  if (+v > 0) K?.set(Math.min(180, +v));
};
$('cu').onblur = () => minutes(+$('cu').value || Math.round((K?.S.total || 1500) / 60));
$('cu').onkeydown = (e) => {
  if (e.key === 'Enter') $('gs').click();
  else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    e.preventDefault();
    five(e.key === 'ArrowUp' ? 1 : -1)();
  }
};
let dive = null;
const DIVE = 1.35;
function drift(from, was, wasHang) {
  const a = still ? null : snapshot(was, wasHang);
  dive = null;
  if (was) {
    was.el.style.transition = 'none';
    was.el.classList.remove('on');
    const f = was;
    setTimeout(() => {
      f.el.style.transition = '';
    }, 60);
    off(was, 0);
  }
  // the page itself is already at the new stop. the fog only hides the change
  fog = null;
  hangar(false, true);
  street(false, true);
  clock(false, true);
  if (at === 4) loadClock();
  if (at === 2) towers(false);
  else {
    sc = 0;
    X = 0;
  }
  if (!a) {
    settle();
    return;
  }
  const home = at === 0,
    city = from === 0 && !was && !deskA;
  fog = {
    a,
    t: now,
    zoomA: city ? spot([0, 3, 0, 1, 4][at]) : mid_(),
    zA: city ? 1.5 : home ? 1.02 : 1.13,
    zoomB: home ? spot([0, 3, 0, 1, 4][from]) : mid_(),
    zB: home ? 1.5 : 1.13,
    to: at,
  };
  paint();
}
function settle() {
  const g = fog;
  fog = null;
  if (g?.film) {
    if (g.film.from === 0) {
      sc = 0;
      X = 0;
    } else if (g.film.from === 1) hangar(true, true);
    else if (g.film.from === 3) {
      car = g.film.id === 'E' ? 2 : 0;
      street(true, true);
    } else towers(true);
    play(g.film);
    return;
  }
  if (at === 1) hangar(true, true);
  else if (at === 2) lastMove = now;
  else if (at === 3) street(true, true);
  else if (at === 4) clock(true, true);
  if (at) panels(at);
  else if (soon) to(soon.i, soon.by);
}
function drawFog() {
  const k = Math.min(1, (now - fog.t) / FOG),
    e = k * k * (3 - 2 * k);
  let b;
  if (fog.film) b = { t: tC, r: full_(fog.film) ? KR : R };
  else if (fog.to === 1 && room) {
    b = { t: shots[low ? 8 : 7]?.t || tD, r: inRect() };
  } else if (fog.to === 1) {
    if (!shots[3]?.t) {
      need(3);
      b = { t: tD, r: KR };
    } else b = { t: shots[3].t, r: KR };
  } else if (fog.to === 3) {
    const q = shots[car === 2 ? 6 : 5];
    scene();
    b = { t: q?.t || tD, r: UR(car) };
  } else if (fog.to === 4) {
    b = K ? { t: clockTex(tB), r: full() } : { t: tD, r: KR };
  } else {
    grabCanvas(tB); // the board, the towers or the desk: whatever the canvas shows now
    b = { t: tB, r: flip(full()) };
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, $('c').width, $('c').height);
  gl.useProgram(T.p);
  const u = T.u,
    D = (v) => v.map((x) => x * dpr);
  [
    [fog.a.t, 'a'],
    [b.t, 'b'],
  ].forEach(([t, n], i) => {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.uniform1i(u[n], i);
  });
  gl.activeTexture(gl.TEXTURE0);
  gl.uniform4f(u.ra, ...D(fog.a.r));
  gl.uniform4f(u.rb, ...D(b.r));
  gl.uniform2f(u.res, $('c').width, $('c').height);
  gl.uniform2f(u.fa, ...D(fog.zoomA));
  gl.uniform2f(u.fb_, ...D(fog.zoomB));
  gl.uniform2f(u.z, 1 + (fog.zA - 1) * e, fog.zB + (1 - fog.zB) * e);
  gl.uniform1f(u.p, k);
  gl.uniform1f(u.t, now);
  gl.uniform1f(u.nar, nar ? 1 : 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}
// ---------- stops along a normal page. P = where each stop sits on the scroll bar, at = the stop we are at or flying to
// scrolling down starts the flight, scrolling more makes it faster (up to FAST), scrolling up goes back at once
const HASH = ['', 'bombardier', 'valex', 'uart', 'procrastimate'],
  NAMES = ['Home', 'Bombardier', 'Valex', 'UART', 'ProcrastiMate'],
  LAST = 4,
  FAST = navigator.vendor.startsWith('Apple') ? 1 : 1.6; // Safari can freeze when a film changes speed
let at = 0,
  uiOff = false,
  arrived = -9,
  wasFly = false;
let kGo = null;
const flying = () => !!fl || !!pend || !!fog || !!kWait;
// the address: #valex, #valex-details, #about, #contact
const url = (i, push) => write(HASH[i] + (dtOn ? '-details' : ''), push);
const write = (h, push) => {
  try {
    if (location.hash.slice(1) !== h)
      history[push ? 'pushState' : 'replaceState']({}, '', location.pathname + location.search + (h ? '#' + h : ''));
  } catch (e) {}
};
const read = () => {
  const h = location.hash.slice(1).replace(/-details$/, '');
  return { i: Math.max(0, HASH.indexOf(h)), d: /-details$/.test(location.hash), desk: h === 'about' || h === 'contact' ? h : '' };
};
let soon = null; // a project clicked while the fog over the city was still clearing. only the last click counts
function to(i, by) {
  soon = null;
  if (i && !at && !ab && fog && !fog.film && (by === 'click' || by === 'line') && canFly()) {
    soon = { i, by };
    return;
  }
  const desk_ = !!ab && i > 0;
  deskA = ab && i && !still && ab.dir > 0 && abLive() ? snapshot(null, false) : null;
  leaveDesk();
  if (dtOn) details(0);
  if (!B || i < 0 || i > LAST) return;
  if (i === at) return;
  const from = at,
    was = fl,
    wh = hang,
    quick = by === 'back' || desk_;
  at = i;
  room = false;
  boost = 0;
  up = 0;
  armed = false;
  launch = performance.now();
  const flyWas = flyFrom;
  flyFrom = desk_ ? i : Math.min(from, i);
  if (by !== 'scroll') {
    far = 0;
    dir = 0;
    Y = Math.min(Y, Math.max(P[from], P[i]));
  }
  if (by === 'click' || by === 'line') url(i, true);
  $('skip').classList.remove('on');
  wake(-1);
  amb = [];
  panels(0);
  hand = null;
  $('c').className = '';
  loadFilm();
  const dv = dive;
  dive = null;
  const undo = !dv && pend && i === flyWas && !pend.f.again && pend.f.id !== 'U';
  const cab = car === 2,
    f =
      i === 1 && from === 0
        ? FL.A
        : i === 2 && from === 1
          ? FL.B
          : i === 2 && from === 0
            ? FL.C
            : i === 3 && from === 2
              ? FL.D
              : i === 3 && from === 0
                ? FL.Q
                : i === 4 && from === 3
                  ? FL.E
                  : i === 4 && from === 0
                    ? FL.P
                    : null;
  if (f === FL.B) f.again = wh === 2 ? 1 : 0; // from inside, the film starts through the fog
  if (f === FL.E) f.again = cab && ok(FL.E) ? 0 : 1;
  if (i === 3) {
    car = 0;
    scene();
  }
  pend = null;
  dive = dv;
  if (undo) {
    room = wh === 2;
    settle();
  } else if (f && !quick && !was && !fog && (f.id !== 'B' || wh) && canFly() && f.st < 3) {
    if ((f.id === 'Q' || f.id === 'P') && !was) {
      dive = { i: f.id === 'Q' ? 1 : 4, t: now };
      $('skip').classList.add('on');
      loadFlight(f);
      pend = { f, t: now || 0.001 };
    } else if (ok(f) && !f.again && f.id !== 'D') play(f);
    else {
      loadFlight(f);
      pend = { f, t: now || 0.001 };
    }
  } else if (i === 4 && !kReady() && !was) {
    kWait = now || 0.001;
    kGo = { from, wh };
    loadClock();
  } else {
    fl = null;
    kWait = 0;
    drift(kGo ? kGo.from : from, was, wh);
    kGo = null;
  }
  deskA = null;
  if (touch && by !== 'scroll') scrollTo({ top: P[at], behavior: 'smooth' });
}
// end whatever is running, cleanly, at the stop it was heading for
function finish() {
  boost = 0;
  if (kWait) {
    const g = kGo;
    kWait = 0;
    kGo = null;
    kErr = kErr || !K;
    drift(g.from, null, g.wh);
    return;
  }
  if (fl) {
    const w = fl;
    fl = null;
    $('skip').classList.remove('on');
    panels(0);
    if (w.id === 'U' || w.id === 'E') car = 2;
    room = w.id === 'G';
    drift(w.id === 'U' ? 2 : w.from, w, hang);
  } else if (pend) {
    const f = pend.f,
      wh = hang;
    pend = null;
    $('skip').classList.remove('on');
    if (f.id === 'U' || f.id === 'E') car = 2;
    room = f.id === 'G';
    drift(f.from, null, wh);
  } else if (fog) {
    if (fog.film) {
      const f = fog.film;
      fog.film = null;
      fog = null;
      if (f.id === 'U') car = 2;
      drift(f.from, null, false);
    } else settle();
  }
}
$('skip').onclick = () => (ab ? (ab.skip = 1) : finish());
RM.addEventListener?.('change', () => {
  still = RM.matches;
  if (still) finish();
});
addEventListener('keydown', (e) => {
  if (ab && !e.metaKey && !e.ctrlKey && !e.altKey) {
    const d = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1, ' ': e.shiftKey ? -1 : 1 }[e.key];
    if (d && !(e.key === ' ' && e.target.closest?.('a, button')) && !reads({ target: $(ab.m === 'contact' ? 'abc' : 'abt') }, d)) {
      e.preventDefault();
      if (!e.repeat) desk(d);
      return;
    }
  }
  if (e.key !== 'Escape') return;
  if (dtOn) details(0, true);
  else if (ab) about('', true);
  else if (flying()) finish();
  else if (inner === 'plane') back();
  else if (inner) demo('');
});
try {
  history.scrollRestoration = 'manual';
} catch (e) {}
addEventListener('popstate', () => {
  const q = read();
  if (q.desk) {
    if (dtOn) details(0);
    about(q.desk);
  } else if (ab && !q.i) about('');
  else {
    if (q.i !== at || ab) to(q.i, 'back');
    details(q.d ? q.i : 0);
  }
});
document.addEventListener('visibilitychange', () => {
  const v = fl?.el;
  stuck = performance.now();
  if (!v) return;
  if (document.hidden) v.pause();
  else v.play().catch(() => finish());
});
// can this panel still scroll in that direction? then let the visitor read it first
const reads = (e, d) => {
  const b = e.target.closest?.('#dt, #abt, #abc');
  return (
    !!b && b.scrollHeight > b.clientHeight + 2 && (d > 0 ? b.scrollTop + b.clientHeight < b.scrollHeight - 1 : b.scrollTop > 0)
  );
};
// ---------- the scroll bar. Y = where the visitor wants to be, sy = where the bar is drawn
let Y = 0,
  sy = 0,
  wrote = -1,
  boost = 0,
  up = 0,
  armed = true,
  launch = -9e9,
  lastIn = -9e9,
  lastNat = -9e9,
  dir = 0,
  held = false,
  dragBar = false;
const speedUp = (d) => {
  if (flying() && performance.now() - launch > 600) boost = Math.min(FAST - 1, boost + d / (HH * 4));
};
let past = 0,
  wT = -9e9,
  wPeak = 0,
  wStart = 0;
addEventListener(
  'wheel',
  (e) => {
    if (e.ctrlKey) return;
    if (dtOn) return; // reading the details: the page scrolls them itself
    // the browser's own clock says when the wheel moved, even if the page was busy at that moment
    const t = e.timeStamp || performance.now(),
      d = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight : 1),
      a = Math.abs(d);
    if (!a) return;
    const rev = dir * d < 0,
      fresh = t - wT > 170 || rev || (t - wStart > 450 && a > 40 && a > wPeak * 2.2);
    if (fresh) {
      past = 0;
      wStart = t;
      wPeak = 0;
      up = 0;
    }
    wPeak = Math.max(a, wPeak * 0.9);
    wT = t;
    if (reads(e, d)) {
      held = true;
      return;
    }
    if (fresh) held = false;
    e.preventDefault();
    if (held || hand || document.querySelector('.kb .up')) return;
    lastIn = performance.now();
    dir = Math.sign(d);
    if (ab) {
      if ((fresh && now - deskT > 0.25) || (now - deskT > 1.1 && a > 40 && a > wPeak * 0.7)) armed = true;
      if (armed && Math.abs((past += d)) > 60) desk(dir);
      return;
    }
    if (d > 0) {
      up = 0;
      if (
        !flying() &&
        ((fresh && now - arrived > 0.25) || (t - launch > 900 && now - arrived > 0.9 && a > 40 && a > wPeak * 0.7))
      )
        armed = true;
      speedUp(d);
      Y = Math.max(Y, Math.min(Y + d, flying() || !armed ? P[at] : P[at + 1]));
      if (!flying() && armed && at < LAST && Y > P[at] + 24) to(at + 1, 'scroll');
      else if (!flying() && armed && at === LAST) {
        // past the last project: the desk behind it all
        if ((past += d) > 60) desk(1);
      }
    } else {
      far = 0;
      if (rev || (fresh && t - launch > 300) || (t - launch > 900 && a > 40 && a > wPeak * 0.7)) armed = true;
      up -= d;
      Y = Math.min(Y, Math.max(Y + d, flying() || !armed ? P[at] : P[Math.max(0, at - 1)]));
      if (at > 0 && up > (armed ? 24 : 4500)) {
        to(flying() ? flyFrom : at - 1, 'scroll');
        Y = P[at];
      }
    }
  },
  { passive: false },
);
// the bar itself, the keyboard and fingers scroll the page natively: just read where it went
addEventListener('mousedown', (e) => {
  dragBar = e.clientX >= document.documentElement.clientWidth;
});
addEventListener('mousemove', (e) => {
  if (!e.buttons) dragBar = false;
});
addEventListener('mouseup', () => {
  dragBar = false;
});
addEventListener(
  'scroll',
  () => {
    if (dtOn) return;
    const y = scrollY;
    if (Math.abs(y - wrote) < 2) {
      wrote = -1e9;
      return;
    }
    const d = y - sy;
    sy = Y = y;
    if (!d) return;
    const t = performance.now();
    lastIn = lastNat = t;
    if (d * dir < 0) up = 0;
    dir = Math.sign(d);
    if (d < 0) up -= d;
    else {
      up = 0;
      speedUp(d);
    }
  },
  { passive: true },
);
// fingers: any clear, quick swipe moves one stop, even a short one that the browser would let spring back
let t0 = null;
addEventListener(
  'touchstart',
  (e) => {
    const p = e.touches[0];
    t0 =
      e.touches.length === 1 && !e.target.closest('.kb button,input')
        ? { x: p.clientX, y: p.clientY, t: performance.now(), at, e, m: ab?.m, r: [reads(e, -1), reads(e, 1)] }
        : null;
  },
  { passive: true },
);
addEventListener(
  'touchend',
  (e) => {
    const q = t0;
    t0 = null;
    if (!q || hand || dtOn || e.touches.length) return;
    const p = e.changedTouches[0],
      d = q.y - p.clientY;
    if (Math.abs(d) < 50 || Math.abs(d) < Math.abs(p.clientX - q.x) * 1.3 || performance.now() - q.t > 900 || q.r[+(d > 0)])
      return;
    if (ab || (at === LAST && q.at === LAST && d > 0)) {
      if (ab?.m === q.m) desk(Math.sign(d));
      return;
    }
    const i = Math.min(LAST, Math.max(0, q.at + Math.sign(d)));
    if (at === q.at) to(i, 'swipe');
    if (at === i) scrollTo({ top: P[i], behavior: 'smooth' });
  },
  { passive: true },
);
function steer(dt) {
  if (dtOn) return;
  const t = performance.now(),
    // with less motion no flight covers the end of a swipe: let the browser settle first
    nat = (t - lastNat < 400 || dragBar) && !(touch && still && (t - launch < 900 || now - deskT < 0.9)),
    tol = touch ? HH * 0.3 : 24;
  if (ab) {
    // About and Contact are the last two stops on the same bar
    if (flying() || ab.t < 3 || (ab.m === 'contact' && ab.cv < 0.6)) deskT = now;
    const g = ab.dir < 0 ? 0 : P[deskAt()];
    if (nat && ab.dir > 0 && dir > 0 && Y > g + tol) desk(1);
    else if (nat && ab.dir > 0 && dir < 0 && Y < g - tol) {
      // dragged a long way up: straight to that stop
      let i = LAST;
      while (i > 0 && Y < P[i] - HH * 0.25) i--;
      if (i === LAST) desk(-1);
      else if (!flying()) i ? to(i, 'desk') : about('', true);
      return;
    }
    if (touch) return;
    if (nat) far = dir > 0 ? Y : 0;
    else if (far > g + 24) desk(1);
    if (far <= g + 24 && t - lastIn > 220 && !dragBar) Y += (g - Y) * (1 - Math.exp(-dt * 10));
    glide(t, dt);
    return;
  }
  if (nat) {
    // follow the page to wherever it was scrolled
    if (dir > 0 && !flying() && Y > P[at] + tol) at < LAST ? to(at + 1, 'scroll') : desk(1);
    else if (dir < 0 && at > 0 && (flying() ? up > tol : Y < P[at] - tol)) {
      let i = flying() ? flyFrom : at - 1;
      while (i > 0 && Y < P[i] - HH * 0.25) i--;
      far = 0;
      to(i, 'scroll');
    }
    if (Y > P[at] + tol && flying()) {
      if (touch) finish();
      else boost = FAST - 1;
    }
  } else if (!touch && dir > 0 && !flying() && far > P[at] + 24) at < LAST ? to(at + 1, 'scroll') : desk(1); // dragged further down: carry on to the next stop
  if (nat) far = dir > 0 ? Y : 0;
  if (touch) return;
  if (flying() && far > P[at] + 24) boost = FAST - 1;
  if (t - lastIn > 220 && !dragBar) {
    const c = cam(),
      g = flying() ? Math.max(far > P[at] + 24 ? Y : Math.min(Y, P[at]), c) : P[at];
    Y += (g - Y) * (1 - Math.exp(-dt * 10));
    if (Math.abs(g - Y) < 0.6) Y = g;
  }
  glide(t, dt);
}
// move the bar itself
function glide(t, dt) {
  if (t - lastNat < 220 || dragBar) return;
  sy += (Y - sy) * (1 - Math.exp(-dt * 15));
  if (Math.abs(Y - sy) < 0.6) sy = Y;
  const r = Math.round(sy);
  if (Math.abs(r - scrollY) >= 1) {
    wrote = r;
    scrollTo({ top: r, behavior: 'instant' });
  }
}
// one stop further along the road after the last project: ProcrastiMate, About, Contact
const deskAt = () => (ab?.m === 'contact' ? LAST + 2 : LAST + 1);
let deskT = -9, // since when the desk stands still
  deskW = 0;
function desk(d) {
  if (flying() || now - deskT < 0.25 || ab?.dir < 0) return;
  if (d > 0) {
    if (ab?.m === 'contact') return;
    about(ab ? 'contact' : 'about', !ab);
    if (!ab) return;
    if (ab.m === 'contact') write('contact', false);
  } else {
    if (!ab) return;
    far = 0;
    if (ab.m === 'contact') {
      about('about');
      write('about', false);
    } else if (kReady()) to(LAST, 'desk');
    else {
      // the clock tower is not there yet: stay at the desk until it is
      if (!deskW) deskW = loadClock().then(() => ((deskW = 0), ab?.m === 'about' && ab.dir > 0 && to(LAST, 'desk')));
      return;
    }
  }
  deskT = now;
  armed = false;
  past = 0;
}
let far = 0;
const cam = () => {
  if (fl) return P[fl.from] + ((P[fl.to] - P[fl.from]) * fl.el.currentTime) / (fl.el.duration || 9);
  if (pend) return P[flyFrom];
  return P[at];
};
// every frame: speed, the intro text, and a guard so a broken video can never trap anyone
let rate = 1,
  rT = 0,
  stuck = 0,
  lastT = -1;
function stage(dt) {
  if (stOn && !fl && !fog) hold();
  if (sc) {
    const want = at === 2 && !fl && !pend ? 1 : 1.2;
    if (near_ !== want) {
      near_ += (want - near_) * (1 - Math.exp(-dt * (want > 1.1 ? 6 : 2.6)));
      if (still || Math.abs(near_ - want) < 0.0006) near_ = want;
      seatTowers();
    }
  }
  if (hang === 2) roomStep(dt);
  if (KR[0] > 0) edges(dt);
  steer(dt);
  const home = at === 0 && !ab && !(fog && now - fog.t < FOG * 0.6);
  if (home === uiOff) {
    uiOff = !home;
    for (const n of ['ui', 'hot']) {
      $(n).style.opacity = home ? 1 : 0;
    }
  }
  // the names and buildings can already be clicked while the fog clears
  const city = home || (at === 0 && !ab && canFly());
  if ($('hot').inert === city) $('ui').inert = $('hot').inert = !city;
  const w = $('wait');
  if (pend) {
    const f = pend.f,
      t = now - pend.t;
    if (dive && t < DIVE);
    else if (ok(f)) {
      if (f.id === 'D' && !f.again && near_ < 1.194); // one small step closer, then the film takes over
      else if (f.again) replay(f);
      else play(f);
    } else if (t > 12 || f.st === 3) finish();
    else w.textContent = 'Loading ' + NAMES[f.to] + ', ' + Math.round(f.pc * 100) + '%';
  }
  if (kWait) {
    if (kReady() || now - kWait > 9) {
      const g = kGo;
      kWait = 0;
      kGo = null;
      drift(g.from, null, g.wh);
    } else w.textContent = 'Loading ProcrastiMate';
  }
  w.classList.toggle(
    'on',
    (!!pend && !ok(pend.f) && now - pend.t > (dive ? DIVE + 0.35 : 0.15)) || (!!kWait && now - kWait > 0.25),
  );
  if (at >= 2 || hover === 4 || (at === 0 && now - start > 12 && FL.D.st > 1)) loadClock();
  if (fog && now - fog.t >= FOG) settle();
  else if (fog && !fog.film && now - fog.t > FOG * 0.62 && at && !$(PANEL[at]).classList.contains('on')) panels(at);
  const v = fl?.el,
    p = performance.now();
  boost = Math.max(0, boost - dt * 0.3);
  if (fl && dive && now - flT > 0.5) dive = null;
  if (v && fl.to === 4 && K && !kOn) {
    const te = v.currentTime + fl.k0;
    while (kN < KN && (kN + 1) / 60 <= te + 0.002) {
      K.tick(1 / 60);
      kN++;
    }
    if (te >= KN / 60 - 0.012) {
      arrive();
      return;
    }
  }
  if (v) {
    lay();
    const w = 1 + boost;
    rate += (w - rate) * (1 - Math.exp(-dt * 2.5));
    const r = Math.round(rate * 10) / 10;
    if (v.playbackRate !== r && p - rT > 110) {
      rT = p;
      v.playbackRate = r;
    }
    if (v.currentTime !== lastT) {
      lastT = v.currentTime;
      stuck = p;
    } else if (p - stuck > 3500 && !document.hidden && !v.ended) finish();
    if (fl && fl.to === 2 && v.currentTime > 1.6) {
      if (!sc || X < 1) towers(true);
      m0 = now - 3.9;
      lastMove = now + 1;
    } // the live towers get ready behind the film
    // the title starts to come out of the fog while the camera is still settling
    if (fl && fl.id !== 'U' && fl.id !== 'G') {
      const end = fl.to === 4 ? KN / 60 - fl.k0 : v.duration || 9,
        on = end - v.currentTime < (fl.id === 'A' ? 1.5 : 0.95);
      if (on !== $(PANEL[fl.to]).classList.contains('on')) panels(on ? fl.to : 0, true);
    }
  } else {
    stuck = p;
    rate = 1;
  }
  const f = flying();
  if (wasFly && !f) {
    arrived = now;
    armed = false;
    if (at) $('live').textContent = room ? 'Inside the hangar' : NAMES[at];
  }
  if (!f && !ab && now - arrived > 0.3) url(at, false);
  if (f !== wasFly) bar();
  wasFly = f;
}
// open directly on a stop: a shared link or a refresh. no flight
function boot() {
  const q = read();
  if (q.desk) {
    start = now - 9;
    about(q.desk);
    ab.t = 99;
    ab.cv = q.desk === 'contact' ? 1 : 0;
    Y = sy = P[deskAt()];
    wrote = Math.round(sy);
    scrollTo({ top: wrote, behavior: 'instant' });
    loadFilm();
    return;
  }
  const i = q.i;
  if (!i) return;
  if (i === 4) loadClock();
  at = i;
  start = now - 9;
  loadFilm();
  arrive(true);
  Y = sy = P[i];
  wrote = Math.round(sy);
  scrollTo({ top: wrote, behavior: 'instant' });
  if (q.d) details(i);
}
// every frame: slide the lights to their places, move the packets, let the teammate join in
function tower(dt) {
  const m = mt();
  for (const j of [0, 1])
    TASK.forEach((_, i) => {
      const l = L[j][i],
        born = j ? 1.75 + i * 0.16 : 0.95 + i * 0.17,
        h = hand && hand.i === i && hand.j === j,
        [x, y] = h ? [hand.w, Math.min(0.98, Math.max(0.06, hand.v))] : slot(j, i),
        live = m > born + (j ? 0.42 : 0),
        k = 1 - Math.exp(-dt * (h ? 26 : m < 3 ? 7 : 10));
      if (live) {
        l.a += (1 - l.a) * Math.min(1, dt * (j ? 14 : 9));
        if (j && l.a < 0.3) {
          l.x = x;
          l.y = y;
        }
        l.x += (x - l.x) * k;
        l.y += (y - l.y) * k;
      }
      const hot = h || (over && over.i === i && over.j === j && !hand);
      l.g += ((hot ? 1 : 0) - l.g) * Math.min(1, dt * (hot ? 12 : 2.2));
    });
  for (let i = packs.length; i--;)
    if (now - packs[i].t > 0.46) {
      packs[i].go();
      packs.splice(i, 1);
    }

  if (sc && at === 2 && !fl && !still && auto < 2 && m > 5 && now - lastMove > 4.5 && !hand) {
    const i = [2, 1][auto++],
      c = (where(1, i) + 1) % 3;
    send(1, i, c, 'mate');
  }
}
const packets = () => {
  const o = [],
    m = mt(),
    add = (i, j, k) => {
      const a = onFace(j, L[j][i].x, L[j][i].y),
        [x, y] = slot(j, i),
        b = onFace(1 - j, x, y),
        e = k * k * (3 - 2 * k);
      o.push([mixf(a[0], b[0], e), mixf(a[1], b[1], e) - Math.sin(Math.PI * k) * 0.07, Math.min(1, k * 8, (1 - k) * 8), i]);
    };
  if (m > 1.6 && m < 3)
    TASK.forEach((_, i) => {
      const k = (m - 1.75 - i * 0.16) / 0.42;
      if (k > 0 && k < 1 && o.length < 4) add(i, 0, k);
    });
  for (const p of packs) if (o.length < 4) add(p.i, p.j, Math.min(1, (now - p.t) / 0.46));
  while (o.length < 4) o.push([0, 0, 0, 0]);
  return o.flat();
};
let skipped = 0,
  last = 0,
  slow = 0,
  fr = 0,
  ping = 0;
function frame(ms) {
  // details are open: the scene behind them is almost dark, a third of the work is plenty
  if (dtOn && skipped++ % 3) {
    requestAnimationFrame(frame);
    return;
  }
  const raw = Math.min(0.1, (ms - last) / 1000 || 0.016);
  last = ms;
  // a slow computer gets a slightly softer picture instead of a slow one. this has to happen before
  // drawing: changing the size of a canvas also empties it
  if (++fr > 30) {
    slow = slow * 0.95 + raw * 0.05;
    if (slow > 0.026 && scaleQ > 0.6 && fr % 40 === 0) {
      scaleQ *= 0.82;
      size();
    }
  }
  if (B)
    step(
      raw,
      !(
        (hang && now - hangT > 0.6 && at === 1 && !fl) ||
        (stOn && now - stT > 0.6 && at === 3 && !fog) ||
        (kOn && !fog) ||
        (fl && now - flT > 0.45 && !(fl.to === 2 && (fl.el.duration || 9) - fl.el.currentTime < 0.7))
      ),
    );
  requestAnimationFrame(frame);
}
function step(dt, draw = true) {
  now += dt;
  if (K && !painting && (kOn || (fog && fog.to === 4))) {
    K.tick(Math.min(0.05, dt));
    if (kOn && !fog && draw !== 0) K.draw();
  }
  const s = now - start;
  if (cur[0] < -0.5) cur = aim.slice();
  cur = cur.map((v, i) => v + (aim[i] - v) * Math.min(1, dt * 16));
  const rev = still ? 1.2 : s < 0.5 ? 0 : s < 1.35 ? ((s - 0.5) / 0.85) * 0.34 : s < 1.85 ? 0.36 : 0.5 + (s - 1.85) * 0.62,
    on = still ? 1 : Math.min(1, Math.max(0, (s - 2.3) / 0.8)),
    free = !sc && !at && !still && on >= 1;
  if (sc) tower(dt);
  if (at && start > now - 3) start = now - 9;
  if (!painting) abStep(dt);
  if (!painting) stage(dt);
  if (fl) {
  } else if (sc) {
    X = still ? 1 : shots[0]?.t ? Math.min(1, X + dt / DUR[trip.k]) : Math.min(0.38, X + dt / DUR[trip.k]);
    if (X >= 1 && m0 < -50) m0 = now - 9;
  } else if (X > 0) {
    X = 0;
    trip = null;
    m0 = -99;
  }
  par = par.map(
    (v, i) => v + ((still || touch ? 0 : (Math.min(1, Math.max(0, aim[i])) - 0.5) * -0.022 * on) - v) * Math.min(1, dt * 5),
  );
  // the cursor throws off sparks that keep running to the nearest landmark
  if (free && !ab && touched && moved > 0.09 && now > nextSpark && aim.every((v) => v > 0 && v < 1)) {
    moved = 0;
    nextSpark = now + 1.3;
    let k = 0,
      best = 9;
    B.end.forEach((e, i) => {
      const d = Math.hypot((e[0] - aim[0]) * B.as[0], (e[1] - aim[1]) * B.as[1]) + (i === hover ? 99 : 0);
      if (d < best || !i) {
        best = d;
        k = i;
      }
    });
    const r = route(aim, k);
    amb.push({ r, t: now, d: 0.35 + r.length / 170, k, p: 0.85 });
  }
  if (free && now > nextAmb) {
    nextAmb = now + 2.2;
    const a = (Math.random() * 5) | 0,
      k = (a + 1 + ((Math.random() * 4) | 0)) % 5,
      r = route(B.end[a], k);
    amb.push({ r, t: now, d: 0.8 + r.length / 130, k, p: 0.62 });
  }
  amb = amb.filter((a) => {
    if (now - a.t < a.d) return true;
    if (now > blip[a.k] && hover !== a.k) T0[a.k] = now;
    blip[a.k] = now + 1.1;
    return false;
  });
  for (let i = 0; i < 5; i++)
    H[i] += ((i === hover ? 1 : free && now < blip[i] ? 0.6 : 0) * on - H[i]) * Math.min(1, dt * (i === hover ? 7 : 4));
  const src = [];
  if (on > 0.5 && !sc && !ab && touched && !still) src.push([...cur, 1, 0.021]);
  let rn = [0, 0, 0];
  if (runner) {
    const k = (now - runner.t) / runner.d,
      p = along(runner.r, k < 1 ? k * k * (3 - 2 * k) : 1);
    if (k < 1.05) {
      src.push([...p, 1, 0.02]);
      rn = [...p, k < 1 ? 1 : 0];
    } else runner = null;
  }
  if (sc && path && X < 0.95) src.push([...along(path, sm(0.04, 0.86, X)), 1, 0.012]);
  if (hover >= 0) src.push([...B.end[hover], 0.9, 0.03]);
  for (const a of amb) if (src.length < 8) src.push([...along(a.r, (now - a.t) / a.d), a.p, 0.009]);
  while (src.length < 8) src.push([-9, -9, 0, 0.01]);
  const d = new Date(),
    real = 2 * Math.PI * ((d.getHours() % 12) + (d.getMinutes() + d.getSeconds() / 60) / 60);
  spin = hover === 4 ? spin + dt * 9 : spin * Math.max(0, 1 - dt * 2.5);
  if (!draw) return; // nothing on this canvas is visible right now: rest
  gl.useProgram(E.p);
  gl.viewport(0, 0, ...B.e);
  gl.uniform1i(E.u.e, 0);
  gl.uniform1i(E.u.m, 1);
  gl.uniform2f(E.u.AS, ...B.as);
  gl.uniform4fv(E.u.s, src.flat());
  gl.uniform1f(E.u.fade, Math.max(1, Math.round(dt * 62)) / 255);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, B.M);
  gl.activeTexture(gl.TEXTURE0);
  for (let i = 0; i < 4; i++) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, B.en[1 - ping].f);
    gl.bindTexture(gl.TEXTURE_2D, B.en[ping].t);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    ping = 1 - ping;
  }
  const al = abLive();
  let tg = null;
  if (al && abStack()) {
    abDraw(null);
    if (fog) drawFog();
    return;
  }
  if (al) {
    const q = Math.min(1, 2200 / (R[2] * dpr));
    tg = abK.target(R[2] * dpr * q, R[3] * dpr * q);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, tg ? tg.fb : null);
  const cw = tg ? tg.w : $('c').width,
    ch = tg ? tg.h : $('c').height;
  gl.viewport(0, 0, cw, ch);
  gl.useProgram(F.p);
  const U = F.u;
  [
    [B.A, 'A'],
    [B.G, 'G'],
    [B.M, 'M'],
    [tD, 'D'],
    [shots[0]?.t || tD, 'K'],
    [B.en[ping].t, 'N'],
  ].forEach(([t, n], i) => {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.uniform1i(U[n], i);
  });
  gl.generateMipmap(gl.TEXTURE_2D);
  const cm = X > 0 ? camera() : null,
    mid = tg ? [0.5, 0.5] : [(W / 2 - R[0]) / R[2], (HH / 2 - R[1]) / R[3]];
  gl.uniform4f(U.rect, ...(tg ? [0, 0, cw, ch] : R.map((v) => v * dpr)));
  gl.uniform4f(U.kr, ...KR.map((v) => v * dpr));
  gl.uniform2f(U.res, cw, ch);
  gl.uniform4f(U.zoom, ...mid, 1, 0);
  gl.uniform1f(U.oy, 0);
  if (dive) {
    const q = Math.min(1, (now - dive.t) / DIVE),
      e = q * q * (1.75 - 0.75 * q),
      e2 = sm(0, 0.66, q),
      z = Math.exp(Math.log(6.2) * e),
      c = DV[bname][dive.i],
      p = [0, 1].map((i) => mixf(mid[i], c[i], e2)),
      f = mid;
    gl.uniform4f(U.zoom, ...f, z, -(p[0] - f[0]));
    gl.uniform1f(U.oy, p[1] - f[1]);
  }
  gl.uniform1f(U.cl, dive ? sm(0.36, 1, (now - dive.t) / DIVE) : 0);
  gl.uniform1f(U.ct, dive ? now - dive.t : 0);
  if (cm) {
    gl.uniform4f(U.zoom, ...cm.f, cm.zs, -(cm.cc[0] - cm.f[0]));
    gl.uniform1f(U.oy, cm.cc[1] - cm.f[1]);
  }
  gl.uniform2f(U.AS, ...B.as);
  gl.uniform1i(U.bd, B === BOARD.desk ? 0 : 1);
  gl.uniform1i(U.ki, 0);
  gl.uniform1f(U.kf, 0);
  gl.uniform1f(U.mt, X > 0 ? (m0 < -50 ? 0 : mt()) : 0);
  gl.uniform4fv(
    U.cd,
    [0, 1].flatMap((j) => L[j].flatMap((l) => [l.x, l.y, l.g, l.a])),
  );
  gl.uniform4fv(U.pk, packets());
  gl.uniform1f(U.te, cm ? cm.te : 0);
  if (cm) {
    gl.uniform2f(U.ka, ...KA);
    gl.uniform2f(U.ua, ...cm.ua);
    gl.uniform2f(U.kM, ...cm.M);
    if (sc && path) rn = [...cm.sig, sm(0, 0.08, X) * (1 - sm(0.9, 1, X))];
  }
  gl.uniform2f(U.par, ...par);
  gl.uniform2f(U.cur, ...(ab || at === 2 ? [-9, -9] : cur));
  gl.uniform3f(U.run, ...rn);
  gl.uniform1f(U.t, now);
  gl.uniform1f(U.rev, rev);
  gl.uniform1f(U.on, on);
  gl.uniform1fv(U.h, H);
  gl.uniform1fv(
    U.ht,
    T0.map((_, i) => ht(i)),
  );
  gl.uniform1f(U.ck, real + spin);
  gl.uniform1iv(
    U.bits,
    [...Array(8)].map((_, i) => 'SAAD'.charCodeAt(i) || 0),
  );
  gl.uniform1i(U.nb, 4);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  if (tg) abDraw(tg);
  if (fog) drawFog();
}

let ab = null,
  abK = null,
  abL = null;
const TL = 2.2, // when the lamp catches
  e5 = (x) => {
    x = Math.min(1, Math.max(0, x));
    return x * x * x * (x * (x * 6 - 15) + 10);
  };
const loadDesk = () =>
  (abL =
    abL ||
    import('./desk.js')
      .then((m) => m.desk(gl, 'assets/desk/'))
      .then((k) => {
        abK = k;
      })
      .catch((e) => {
        abL = null;
        console.warn('desk', e);
      }));
const abStack = () => bname !== 'desk' || W <= 700 || W / HH < 1.42;
function abView() {
  if (abStack()) {
    const v = Math.max(W / 3840, Math.min(W / 2300, (HH * 0.6) / 2160)),
      x = W / 2300 > v ? (W - 2300 * v) / 2 : 0;
    return [v, Math.min(0, Math.max(W - 3840 * v, x)), 0];
  }
  const v = Math.max(W / 3840, HH / 2160);
  return [v, -(3840 * v - W) * 0.35, -(2160 * v - HH) * 0.3];
}
function abLay() {
  const e = $('ab'),
    st = abStack(),
    [v, x] = abView();
  e.classList.toggle('st', st);
  const l = 2600 * v + x;
  e.style.setProperty('--x', l + 'px');
  e.style.setProperty('--w', Math.min(W - l - Math.max(24, W * 0.045), W * 0.29, 620) + 'px');
  e.style.setProperty('--y', Math.min(HH * 0.52, 1960 * v) + 'px');
}
// where the camera stands. t=0: the screen covers exactly what the board covers on the home page
function abCam(t) {
  const k = abK,
    [v, ox, oy] = abView(),
    [sx, sy, sw, sh] = k.S,
    R0 = abStack() ? [0, (HH - W * 0.5625) * 0.32, W, W * 0.5625] : R,
    z0 = (sw * k.ZM * v) / R0[2],
    X = ((sx + sw / 2 - k.CX) * k.ZM) / k.F,
    Y = ((sy + sh / 2 - k.CY) * k.ZM) / k.F,
    c0 = [X - (((R0[0] + R0[2] / 2 - ox) / v - k.CX) * z0) / k.F, Y - (((R0[1] + R0[3] / 2 - oy) / v - k.CY) * z0) / k.F],
    u = Math.min(1, Math.max(0, (t - 0.2) / 3.35)),
    q = e5(u ** 0.92),
    z = k.ZM - Math.exp(Math.log(z0) * (1 - q) + Math.log(k.ZM) * q),
    b = still || touch ? 0 : sm(3, 4.2, t);
  // contact: one small step toward the laptop
  const c = e5(ab.cv) * sm(1.6, 3.4, t);
  return [
    c0[0] * (1 - e5(u ** 1.12)) + b * abP[0] * 0.011 + c * 0.035,
    c0[1] * (1 - e5(u ** 0.98)) + b * abP[1] * 0.006 + c * 0.03,
    z + c * 0.085,
  ];
}
let abP = [0, 0];
addEventListener('pointermove', (e) => {
  abQm = [(e.clientX / W - 0.5) * 2, (e.clientY / HH - 0.5) * 2];
});
let abQm = [0, 0];
// m: 'about', 'contact', or '' to go back to the city
function about(m, push, focus) {
  soon = null;
  if (m && ab) {
    // already at the desk: only the words, the laptop and one small step change
    const was = ab.m;
    ab.dir = 1;
    ab.m = m;
    if (was !== m) {
      if (ab.t > 3) $('ab').classList.add('in');
      deskWords();
      if (ab.t > 3) $(m === 'contact' ? 'ach' : 'abh').focus({ preventScroll: true });
    }
  } else if (m) {
    if (!B) return;
    for (let i = 0; i < 3 && flying(); i++) finish(); // something is still moving: end it cleanly first
    const from = at;
    if (from && !abK) {
      loadDesk().then(() => abK && at === from && !ab && about(m, push, focus));
      return;
    }
    loadDesk();
    const a = from && !still ? snapshot(null, hang) : null;
    if (from) {
      // from a project: through the fog, straight to the desk
      panels(0);
      if (dtOn) details(0);
      at = 0;
      hangar(false, true);
      street(false, true);
      clock(false, true);
      sc = 0;
      X = 0;
    }
    ab = {
      m,
      cv: from && m === 'contact' ? 1 : 0,
      t: still || from ? 99 : abStack() ? -0.42 : 0,
      dir: 1,
      wait: now,
      focus,
      quick: m === 'contact',
      say: '',
    };
    wake(-1);
    amb = [];
    abLay();
    deskWords();
    bar();
    if (a) {
      fog = { a, t: now, zoomA: mid_(), zA: 1.06, zoomB: mid_(), zB: 1.1, to: 0 };
      paint();
    }
  } else {
    if (!ab) return;
    ab.dir = -1;
    ab.t = Math.min(ab.t, 3.5);
    if (still) ab.t = -9;
    $('ab').classList.remove('in');
  }
  bar();
  deskT = now;
  armed = false;
  if (touch) scrollTo({ top: m ? P[deskAt()] : 0, behavior: 'smooth' });
  if (push) write(m, true);
}
function deskWords() {
  $('ab').classList.toggle('a', ab.m === 'about');
  $('ab').classList.toggle('c', ab.m === 'contact');
}
function leaveDesk() {
  if (!ab) return;
  ab = null;
  $('ab').classList.remove('on', 'in');
  $('abv').style.opacity = 0;
  bar();
}
const HELLO = 'Say hello';
function abStep(dt) {
  if (!ab) return;
  if (ab.dir > 0 && !abK) {
    if (!abL || now - ab.wait > 12) {
      // the desk could not load: the words still have to be there
      ab.t = Math.max(ab.t, 4);
      $('abv').style.opacity = 1;
    } else return;
  }
  const c = ab.m === 'contact';
  ab.t += ab.dir > 0 ? dt * (ab.skip ? 7 : ab.quick ? 1.9 : 1) : -dt * 2.9;
  ab.cv = Math.min(1, Math.max(0, ab.cv + (c && ab.dir > 0 ? (ab.t > 2 ? dt : 0) : -dt * 1.4)));
  if (still) ab.cv = c ? 1 : 0;
  ab.typed = c && ab.cv > 0.55 ? (ab.typed || 0) + dt : 0;
  ab.say = HELLO.slice(0, still ? 99 : Math.floor(ab.typed * 11)) + (still || (now * 1.7) % 2 < 1.15 ? '|' : ' ');
  const on = $('ab').classList;
  if (ab.dir > 0) {
    on.add('on');
    if (ab.t > (ab.quick ? 2.5 : 3.02) && !on.contains('in') && !(fog && now - fog.t < FOG * 0.6)) {
      on.add('in');
      $('live').textContent = c ? 'Contact' : 'About';
      (ab.focus ? $('ab').querySelector('.' + (c ? 'c' : 'a') + ' .cv') || $('abh') : $(c ? 'ach' : 'abh')).focus({
        preventScroll: true,
      });
    }
  }
  $('skip').classList.toggle('on', ab.dir > 0 && ab.t < 2.6 && !still);
  abP = abP.map((v, i) => v + (abQm[i] - v) * Math.min(1, dt * 1.6));
  if (abK) $('abv').style.opacity = abStack() ? (ab.t < 0 ? 1 + ab.t / 0.42 : sm(0.45, 0, ab.t)) : 0;
  if (ab.dir < 0 && ab.t < (abStack() ? -0.4 : 0)) {
    leaveDesk();
    $('skip').classList.remove('on');
    $(c ? 'm2' : 'm0').focus({ preventScroll: true });
  }
}
const abLive = () => ab && abK && ab.t >= 0;
function abDraw(tgt) {
  const st = abStack(),
    t = ab.t,
    far = ab.dir < 0;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, $('c').width, $('c').height);
  abK.draw({
    W,
    H: HH,
    dpr: $('c').width / W,
    cam: abCam(t),
    view: abView(),
    tl: far ? Math.min(9, (t - 1.2) * 1.4) : t - TL,
    ex: st ? sm(0, 0.7, t) : sm(0.05, 1.15, t),
    t: now,
    pu: far || t > 9 ? 0 : Math.max(0, Math.min(1.25, (t - 0.12) / 1.7)),
    live: still ? 0 : 1,
    screen: st ? null : tgt.t,
    lap: ab.cv * sm(1.4, 2.4, t),
    say: ab.say,
  });
}
const link = (id, f) =>
  ($(id).onclick = (e) => {
    e.preventDefault();
    f();
  });
link('m0', () => about('about', true));
link('m2', () => about('contact', true));
link('toc', () => about('contact', true));
link('b0', () => ((far = 0), about('about', true)));
link('b2', () => about('contact', true));
document.querySelectorAll('.cv').forEach((a) => {
  if (RESUME) {
    a.href = RESUME;
    a.download = '';
  } else
    a.onclick = (e) => {
      e.preventDefault();
      if (!ab) about('about', true, true);
      document.querySelectorAll('.nt').forEach((p) => (p.textContent = 'The résumé will be here soon.'));
    };
});
$('cp').onclick = async () => {
  const b = $('cp');
  try {
    await navigator.clipboard.writeText($('mail').textContent);
    b.textContent = 'Copied';
    $('cps').textContent = '';
    setTimeout(() => (b.textContent = 'Copy'), 2200);
  } catch (e) {
    // some browsers do not allow it: select the address, so one shortcut copies it
    getSelection().selectAllChildren($('mail'));
    $('cps').textContent = 'Selected. Press Ctrl C or Cmd C to copy.';
  }
};
addEventListener('click', (e) => {
  if (!ab || ab.t < 3 || ab.dir < 0 || e.target !== $('c') || abStack()) return;
  const [v, x, y] = abView(),
    S = abK.S,
    p = [(e.clientX - x) / v - S[0], (e.clientY - y) / v - S[1]];
  if (p[0] > 0 && p[1] > 0 && p[0] < S[2] && p[1] < S[3]) about('', true);
  else if (p[0] > 1067 && p[1] > 268 && p[0] < 1665 && p[1] < 675) about('contact', true); // the laptop
});
const ht = (i) => (still ? 9 : now - T0[i]);
size();
await use(shape());
document.fonts?.ready.then(() => {
  size();
  words();
});
setTimeout(() => need(3), 1500);
setTimeout(loadDesk, 4500);
need(0);
if (document.readyState === 'complete') loadFilm();
else addEventListener('load', loadFilm);
if (!window.__test) requestAnimationFrame(frame);
window.__ready = 1;
// only for the automatic tests: they set window.__test before the page starts and then drive it by hand
if (window.__test) {
  window.__sim = (n, d = 1 / 60) => {
    for (let i = 0; i < n; i++) step(d, i === n - 1);
  };
  window.__aim = (x, y) => {
    moved += 0.05;
    aim = [x, y];
    touched = true;
  };
  window.__wake = wake;
  window.__L = () => ({ lists, L });
  window.__fly = (k) => FL[k];
  window.__to = to;
  window.__panels = panels;
  window.__about = about;
  window.__ab = () => (ab ? { t: +ab.t.toFixed(2), dir: ab.dir, k: !!abK, c: $('ab').className } : null);
  window.__abt = (t) => {
    ab.t = t;
  };
  window.__car = (c) => {
    car = c;
    street(true, true);
  };
  const cl = (id) =>
    [...$(id).classList]
      .filter((c) => c !== 'pj' && c !== 'fm' && c !== 'read')
      .sort((a, b) => (b === 'on') - (a === 'on'))
      .join(' ');
  window.__load = (l = 'ABCDUEQP') => l.split('').forEach((k) => loadFlight(FL[k]));
  window.__P = () => ({
    inner,
    dt: dtOn,
    near: +near_.toFixed(3),
    fl: fl ? fl.id : '',
    t: fl ? +fl.el.currentTime.toFixed(2) : 0,
    rate: fl ? fl.el.playbackRate : 1,
    at,
    hang,
    sc,
    X: +X.toFixed(2),
    pend: !!pend,
    fog: !!fog,
    car,
    sts: $('st').className,
    v3: cl('v3'),
    v4: cl('v4'),
    k: $('k').className,
    km: K ? { m: K.S.mode, W: K.S.W, l: K.S.left, v: K.S.v } : null,
    kw: !!kWait,
    hold: cl('send') + $('send').currentTime.toFixed(2),
    lv: $('lv').className,
    s6: [FL.E.st, FL.Q.st, FL.P.st].join(''),
    dive: !!dive,
    s5: [FL.D.st, FL.U.st].join(''),
    busy: flying(),
    v1: cl('v1'),
    v2: cl('v2'),
    y: Math.round(scrollY),
    P,
    boost,
    hash: location.hash,
    cards: lists[0].map((c) => c.join('')).join('|'),
    st: [FL.A.st, FL.B.st, FL.C.st].join(''),
  });
}
