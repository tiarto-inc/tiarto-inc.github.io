/* tiarto temporary home page picture: an interference field.
 *
 * A row of phased sources focuses into one steered beam. Every line is a real
 * wavefront of the summed field, drawn wider where the field is stronger.
 *
 *   field pass: complex sum over all sources, on a coarse grid (9 samples per
 *               wavelength, so its cost does not depend on the screen's pixels)
 *   ink pass:   turns that field into anti-aliased lines at screen resolution
 *
 * Without WebGL2, on a software renderer, or after a lost context, the static
 * <picture> under the canvas is what people see.
 */
(() => {
  'use strict';

  const MAX_DPR = 2;
  const MAX_PIXELS = 3.7e6;
  const FRAME_MS = 1000 / 30;     // the motion is slow, 30 fps is enough
  const START = 7.3;              // seconds; also the frame in the static images
  const WAVE = 0.019;             // wavelength in picture heights
  const PITCH = 0.0108;           // distance between sources
  const MAX_SOURCES = 64;

  const canvas = document.getElementById('scene');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  const VERT = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.-1., 0, 1); }`;

  const HEAD = `#version 300 es
precision highp float;
precision highp int;
out vec4 o;
uniform vec2 uRes;
uniform vec4 uArray;    // centre x, centre y, tilt, number of sources
uniform vec2 uFocus;    // focus, seen from the array
const float L = ${WAVE}, D = ${PITCH};
vec2 local(vec2 frag){
  vec2 p = (frag-.5*uRes)/uRes.y - uArray.xy;
  float c = cos(uArray.z), s = sin(uArray.z);
  return vec2(p.x*c+p.y*s, p.y*c-p.x*s);
}
`;

  const FIELD = HEAD + `
void main(){
  vec2 l = local(gl_FragCoord.xy), z = vec2(0);
  float sum = 0., half_ = (uArray.w-1.)*.5;
  int n = int(uArray.w);
  for (int i=0;i<${MAX_SOURCES};i++){
    if (i >= n) break;
    float x = (float(i)-half_)*D, r = length(l-vec2(x,0)), u = x/(uArray.w*D);
    float w = exp(-pow(u/.44,4.))/sqrt(r+.12);
    float ph = 6.2831853*fract((r-length(uFocus-vec2(x,0)))/L);
    z += w*vec2(cos(ph),sin(ph)); sum += w;
  }
  z /= sum;
  // around the focus the finite row leaves torn wavefronts; ease into the ideal
  // focused beam there (same phase on the axis), so the lines pass through whole
  float far = length(uFocus); vec2 d = uFocus/far;
  float s = dot(l,d)-far, t = dot(l,vec2(d.y,-d.x)), B = .085, k = s*s+B*B;
  float ph = 6.2831853/L*s*sqrt(1.+t*t/k) - .5*atan(s/B);
  float amp = .92*pow(k/(B*B),-.25)*exp(-t*t*B*B*3.14159/(1.25*L*B*k)) + .035;
  float W = smoothstep(.21,.07,length(vec2(s*.75,t*1.05)));
  o = vec4(mix(z, amp*vec2(cos(ph),sin(ph)), W), 0, 1);
}`;

  const INK = HEAD + `
uniform sampler2D uField;
uniform vec2 uGrid, uTurn;
// smooth (cubic B-spline) read of the coarse field
vec2 field(vec2 uv){
  vec2 p = uv*uGrid-.5, i = floor(p), f = p-i, f2 = f*f, f3 = f2*f;
  vec2 a = (1.-f)*(1.-f)*(1.-f)/6., b = (4.-6.*f2+3.*f3)/6., d = f3/6., c = 1.-a-b-d;
  vec2 g0 = a+b, g1 = c+d, h0 = (i-.5+b/g0)/uGrid, h1 = (i+1.5+d/g1)/uGrid;
  return g0.y*(g0.x*texture(uField,h0).xy + g1.x*texture(uField,vec2(h1.x,h0.y)).xy)
       + g1.y*(g0.x*texture(uField,vec2(h0.x,h1.y)).xy + g1.x*texture(uField,h1).xy);
}
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){
  vec2 l = local(gl_FragCoord.xy), z = field(gl_FragCoord.xy/uRes);
  float coh = length(z), cr = dot(z,uTurn)/max(coh,1e-5);
  float len = uArray.w*D, half_ = (uArray.w-1.)*.5, far = length(uFocus);

  // engraving: the stronger the field, the wider the line
  float wd = mix(.03,.62,smoothstep(.015,.60,coh));
  // where wavefronts tear (field nulls) the local wavelength is off: let the
  // line run out like a pen stroke there instead of drawing the tear
  vec2 h = vec2(.0016,0), uv = gl_FragCoord.xy/uRes, k1 = vec2(uRes.y/uRes.x,1);
  vec2 dx = field(uv+h.xy*k1)-field(uv-h.xy*k1), dy = field(uv+h.yx*k1)-field(uv-h.yx*k1);
  vec2 g = vec2(z.x*dx.y-z.y*dx.x, z.x*dy.y-z.y*dy.x)/max(coh*coh,1e-9)/(2.*h.x);
  float tear = abs(length(g)*L/6.2831853-1.);
  vec2 e2 = vec2(abs(l.x)-len*.5, l.y);
  float zone = max(exp(-pow(length(l-uFocus)/.23,6.)), exp(-dot(e2,e2)/.012));
  float calm = mix(1., smoothstep(.34,.07,tear), zone)*smoothstep(.02,.085,length(e2));
  wd *= mix(.4,1.,calm);
  float th = 1.-2.*wd*wd-.012;
  float aa = max(.06, .75*sqrt(max(1.-th*th,0.))*6.2831853/(uRes.y*L));
  float ln = smoothstep(th-aa, th+aa, cr)*calm;

  // the beam: a cone that narrows to the focus and opens again
  vec2 fd = uFocus/far;
  float s = dot(l,fd), side = abs(dot(l,vec2(fd.y,-fd.x)));
  float ap = .434*len*abs(1.-s/far)+.05;
  float m = smoothstep(ap*1.25,ap*.55,side)*smoothstep(-.02,.10,l.y);
  float hub = exp(-dot(l-uFocus,l-uFocus)/.012), away = length(l);
  float front = smoothstep(-.16,.03,l.y);

  vec3 c = vec3(.74,.70,.78)*ln*pow(coh,.75)*4.4*exp(-away)*(1.-m)*front;
  c += m*ln*(vec3(1.,0.,.3916)*(.28+1.6*smoothstep(.05,.5,coh)) + vec3(1.,.55,.80)*hub*1.7)*exp(-max(s-far-.15,0.)*1.6);
  c += m*vec3(.10,0.,.045)*smoothstep(.05,.6,coh);

  // the sources
  float k = clamp(round(l.x/D+half_),0.,uArray.w-1.), near = length(l-vec2((k-half_)*D,0)), e = .7/uRes.y;
  c = c*smoothstep(.004,.009,near) + vec3(1.,.95,.98)*smoothstep(.0031+e,.0031-e,near)*2.;

  c = pow(1.-exp(-c*1.25), vec3(1./2.2));
  o = vec4(c+(hash(gl_FragCoord.xy)-.5)*.022, 1);
}`;

  /* Composition per aspect ratio: phone portrait, laptop, ultrawide.
     [aspect, array x, array y, tilt, sources, steering angle, focus distance] */
  const LAYOUT = [
    [0.46, -0.030, -0.250, -0.36, 36, -0.15, 0.52],
    [0.75, -0.090, -0.235, -0.38, 50, 0.06, 0.62],
    [1.15, -0.235, -0.210, -0.41, 60, 0.28, 0.73],
    [1.60, -0.440, -0.190, -0.42, 64, 0.38, 0.80],
    [2.37, -0.640, -0.190, -0.54, 64, 0.45, 0.97]
  ];
  const compose = (aspect) => {
    const last = LAYOUT.length - 1;
    if (aspect <= LAYOUT[0][0]) return LAYOUT[0];
    if (aspect >= LAYOUT[last][0]) return LAYOUT[last];
    const i = LAYOUT.findIndex((row) => row[0] > aspect), a = LAYOUT[i - 1], b = LAYOUT[i];
    const t = (aspect - a[0]) / (b[0] - a[0]);
    return a.map((v, j) => v + (b[j] - v) * t);
  };

  let gl, field, ink, grid, layout, clock = START, last = 0, raf = 0, quality = 1, slow = 0, frames = 0;

  const program = (src) => {
    const p = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, src]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, text);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      if (!gl.isContextLost()) console.warn('hero.js: shader problem, showing the static image.', ...gl.getAttachedShaders(p).map((x) => gl.getShaderInfoLog(x)));
      return null;
    }
    const at = {};
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
      const { name } = gl.getActiveUniform(p, i);
      at[name] = gl.getUniformLocation(p, name);
    }
    return { p, at };
  };

  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR, Math.sqrt(MAX_PIXELS / (w * h))) * quality;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    layout = compose(w / h);
    const rows = Math.round(9 / WAVE), cols = Math.min(2048, Math.round(rows * w / h));
    if (grid) { gl.deleteTexture(grid.tex); gl.deleteFramebuffer(grid.fb); }
    const tex = gl.createTexture(), fb = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, cols, rows);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    grid = { tex, fb, cols, rows };
  };

  const draw = () => {
    const [, x, y, tilt, sources, steer, dist] = layout;
    const n = Math.round(sources), a = steer + 0.05 * Math.sin(clock * 0.2);
    const turn = 2 * Math.PI * ((clock * 0.35) % 1);
    const pass = (prog, fb, w, h) => {
      gl.useProgram(prog.p);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.viewport(0, 0, w, h);
      gl.uniform2f(prog.at.uRes, w, h);
      gl.uniform4f(prog.at.uArray, x, y, tilt, n);
      gl.uniform2f(prog.at.uFocus, Math.sin(a) * dist, Math.cos(a) * dist);
    };
    pass(field, grid.fb, grid.cols, grid.rows);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    pass(ink, null, canvas.width, canvas.height);
    gl.uniform2f(ink.at.uGrid, grid.cols, grid.rows);
    gl.uniform2f(ink.at.uTurn, Math.cos(turn), Math.sin(turn));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    canvas.classList.add('ready');
  };

  const stop = () => { cancelAnimationFrame(raf); raf = 0; last = 0; };

  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    const dt = last ? now - last : FRAME_MS;
    if (dt < FRAME_MS - 4) return;
    last = now;
    clock += Math.min(dt, 100) / 1000;
    draw();
    // a device that cannot hold about 20 fps gets fewer pixels, then a still picture
    if (dt > 50) slow++;
    if (++frames === 60) {
      if (slow > 30) {
        if (quality > 0.6) { quality *= 0.7; resize(); draw(); } else return stop();
      }
      frames = slow = 0;
    }
  };

  const run = () => {
    stop();
    if (!gl || gl.isContextLost() || document.hidden) return;
    if (reduced.matches) { clock = START; draw(); } else raf = requestAnimationFrame(frame);
  };

  const init = () => {
    grid = null;
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return;
    field = program(FIELD);
    ink = program(INK);
    if (!field || !ink) { gl = null; return; }
    gl.bindVertexArray(gl.createVertexArray());
    resize();
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { gl = null; return; }
    draw();
    run();
  };

  gl = canvas.getContext('webgl2', {
    alpha: false, antialias: false, depth: false, stencil: false, failIfMajorPerformanceCaveat: true
  });
  if (!gl) return;

  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stop(); canvas.classList.remove('ready'); });
  canvas.addEventListener('webglcontextrestored', init);
  document.addEventListener('visibilitychange', run);
  reduced.addEventListener('change', run);
  let queued = 0;
  addEventListener('resize', () => {
    cancelAnimationFrame(queued);
    queued = requestAnimationFrame(() => { if (gl && grid && !gl.isContextLost()) { resize(); draw(); } });
  });
  init();
})();
