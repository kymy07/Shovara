/* Shovara — cinematic camera for the web
 * - Detects the phone camera's max resolution / fps and records at the best it allows
 * - GPU (WebGL) film grading baked into photos & videos
 * - Saves to Photos via the native share sheet (iOS "Save Video / Save Image")
 */
(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];

  /* ---------------- Looks ---------------- */
  const N = [0.5, 0.5, 0.5];
  const LOOKS = [
    { id: 'original', name: 'Original', p: { exp: 1, con: 1, sat: 1, temp: 0, tint: 0, fade: 0, split: 0, bw: 0, sh: N, hi: N } },
    { id: 'blockbuster', name: 'Blockbuster', p: { exp: 1.02, con: 1.14, sat: 1.06, temp: 0.08, tint: 0, fade: 0.03, split: 0.6, bw: 0, sh: [0.22, 0.5, 0.62], hi: [0.78, 0.56, 0.38] } },
    { id: 'alley', name: 'Alley', p: { exp: 0.9, con: 1.2, sat: 0.85, temp: 0.12, tint: -0.1, fade: -0.04, split: 0.75, bw: 0, sh: [0.2, 0.5, 0.5], hi: [0.86, 0.6, 0.3], gamma: 1.35, vig: 0.3 } },
    { id: 'neon', name: 'Neon Night', p: { exp: 0.92, con: 1.18, sat: 1.15, temp: -0.3, tint: 0.2, fade: -0.03, split: 0.7, bw: 0, sh: [0.3, 0.34, 0.72], hi: [0.86, 0.45, 0.72], gamma: 1.3, vig: 0.25 } },
    { id: 'kodak', name: 'Kodak 2383', p: { exp: 1.0, con: 1.08, sat: 0.92, temp: 0.35, tint: 0.1, fade: 0.06, split: 0.35, bw: 0, sh: [0.44, 0.46, 0.6], hi: [0.7, 0.56, 0.42] } },
    { id: 'golden', name: 'Golden Hour', p: { exp: 1.04, con: 1.05, sat: 1.12, temp: 0.7, tint: 0.15, fade: 0.04, split: 0.35, bw: 0, sh: [0.56, 0.44, 0.46], hi: [0.82, 0.6, 0.34] } },
    { id: 'noir', name: 'Noir', p: { exp: 1.0, con: 1.38, sat: 0, temp: 0, tint: 0, fade: 0.03, split: 0, bw: 1, sh: N, hi: N } },
    { id: 'midnight', name: 'Midnight', p: { exp: 0.95, con: 1.15, sat: 0.8, temp: -0.6, tint: -0.05, fade: 0.05, split: 0.4, bw: 0, sh: [0.3, 0.4, 0.66], hi: [0.55, 0.6, 0.7] } },
    { id: 'eterna', name: 'Eterna', p: { exp: 1.0, con: 0.92, sat: 0.76, temp: -0.05, tint: -0.2, fade: 0.08, split: 0.3, bw: 0, sh: [0.4, 0.56, 0.5], hi: [0.62, 0.6, 0.5] } },
    { id: 'dreamy', name: 'Dreamy', p: { exp: 1.06, con: 0.86, sat: 0.9, temp: 0.2, tint: 0.25, fade: 0.12, split: 0.3, bw: 0, sh: [0.55, 0.45, 0.6], hi: [0.7, 0.6, 0.62] } },
    { id: 'desert', name: 'Dune', p: { exp: 1.02, con: 1.1, sat: 0.85, temp: 0.55, tint: 0.05, fade: 0.05, split: 0.45, bw: 0, sh: [0.5, 0.44, 0.38], hi: [0.78, 0.62, 0.42] } },
    { id: 'vivid', name: 'Vivid', p: { exp: 1.03, con: 1.12, sat: 1.35, temp: 0, tint: 0, fade: 0, split: 0, bw: 0, sh: N, hi: N, gamma: 1, vig: 0 } },
    { id: 'vividwarm', name: 'Vivid Warm', p: { exp: 1.03, con: 1.12, sat: 1.3, temp: 0.6, tint: 0.05, fade: 0, split: 0.2, bw: 0, sh: [0.52, 0.48, 0.46], hi: [0.66, 0.56, 0.42], gamma: 1, vig: 0 } },
    { id: 'vividcool', name: 'Vivid Cool', p: { exp: 1.03, con: 1.12, sat: 1.28, temp: -0.6, tint: 0, fade: 0, split: 0.2, bw: 0, sh: [0.42, 0.5, 0.62], hi: [0.48, 0.54, 0.62], gamma: 1, vig: 0 } },
    { id: 'dramatic', name: 'Dramatic', p: { exp: 0.97, con: 1.32, sat: 0.82, temp: 0, tint: 0, fade: -0.02, split: 0.15, bw: 0, sh: [0.44, 0.5, 0.56], hi: [0.56, 0.52, 0.48], gamma: 1.1, vig: 0.15 } },
    { id: 'clean', name: 'Clean', p: { exp: 1.1, con: 0.98, sat: 1.04, temp: -0.05, tint: 0.05, fade: 0.02, split: 0, bw: 0, sh: N, hi: N, gamma: 0.85, vig: 0 } },
    { id: 'seoul', name: 'Seoul', p: { exp: 1.08, con: 0.92, sat: 0.92, temp: -0.15, tint: 0.2, fade: 0.06, split: 0.25, bw: 0, sh: [0.5, 0.5, 0.6], hi: [0.6, 0.55, 0.58], gamma: 0.88, vig: 0 } },
    { id: 'tokyo', name: 'Tokyo', p: { exp: 1.02, con: 1.04, sat: 0.9, temp: -0.35, tint: -0.1, fade: 0.05, split: 0.4, bw: 0, sh: [0.38, 0.52, 0.64], hi: [0.52, 0.58, 0.58], gamma: 1, vig: 0 } },
    { id: 'peach', name: 'Peach', p: { exp: 1.06, con: 0.94, sat: 1, temp: 0.35, tint: 0.2, fade: 0.05, split: 0.35, bw: 0, sh: [0.58, 0.46, 0.48], hi: [0.72, 0.56, 0.48], gamma: 0.9, vig: 0 } },
    { id: 'cream', name: 'Cream', p: { exp: 1.06, con: 0.9, sat: 0.8, temp: 0.35, tint: 0, fade: 0.08, split: 0.3, bw: 0, sh: [0.54, 0.5, 0.44], hi: [0.66, 0.6, 0.48], gamma: 0.9, vig: 0 } },
    { id: 'cafe', name: 'Cafe', p: { exp: 0.98, con: 1.02, sat: 0.75, temp: 0.5, tint: 0.05, fade: 0.05, split: 0.45, bw: 0, sh: [0.56, 0.46, 0.38], hi: [0.68, 0.56, 0.42], gamma: 1.08, vig: 0.1 } },
    { id: 'pastel', name: 'Pastel', p: { exp: 1.1, con: 0.8, sat: 0.85, temp: 0, tint: 0.15, fade: 0.12, split: 0.3, bw: 0, sh: [0.56, 0.5, 0.62], hi: [0.62, 0.56, 0.6], gamma: 0.88, vig: 0 } },
    { id: 'vintage', name: 'Vintage', p: { exp: 1, con: 0.92, sat: 0.75, temp: 0.5, tint: -0.05, fade: 0.1, split: 0.45, bw: 0, sh: [0.46, 0.52, 0.46], hi: [0.74, 0.62, 0.4], gamma: 1, vig: 0.15 } },
    { id: 'retro70', name: 'Retro 70s', p: { exp: 1.02, con: 1, sat: 0.9, temp: 0.8, tint: 0.1, fade: 0.09, split: 0.5, bw: 0, sh: [0.58, 0.46, 0.36], hi: [0.8, 0.6, 0.34], gamma: 1, vig: 0.15 } },
    { id: 'instant', name: 'Instant', p: { exp: 1.06, con: 0.9, sat: 0.85, temp: 0.15, tint: -0.1, fade: 0.12, split: 0.4, bw: 0, sh: [0.42, 0.52, 0.6], hi: [0.68, 0.62, 0.48], gamma: 0.95, vig: 0.1 } },
    { id: 'disposable', name: 'Disposable', p: { exp: 1.08, con: 1.18, sat: 1.15, temp: 0.3, tint: -0.1, fade: 0.04, split: 0.35, bw: 0, sh: [0.42, 0.54, 0.48], hi: [0.68, 0.58, 0.42], gamma: 1, vig: 0.2 } },
    { id: 'vhs', name: 'VHS', p: { exp: 1.02, con: 0.9, sat: 1.2, temp: -0.1, tint: 0.25, fade: 0.1, split: 0.4, bw: 0, sh: [0.5, 0.42, 0.66], hi: [0.6, 0.56, 0.5], gamma: 1, vig: 0.1 } },
    { id: 'y2k', name: 'Y2K', p: { exp: 1.12, con: 1.12, sat: 1.1, temp: -0.4, tint: 0.15, fade: 0.03, split: 0.35, bw: 0, sh: [0.42, 0.48, 0.68], hi: [0.56, 0.56, 0.64], gamma: 0.92, vig: 0 } },
    { id: 'sunset', name: 'Sunset', p: { exp: 1, con: 1.1, sat: 1.2, temp: 0.7, tint: 0.25, fade: 0.02, split: 0.55, bw: 0, sh: [0.56, 0.36, 0.6], hi: [0.88, 0.58, 0.34], gamma: 1.05, vig: 0.1 } },
    { id: 'ocean', name: 'Ocean', p: { exp: 1, con: 1.08, sat: 1.1, temp: -0.5, tint: -0.15, fade: 0.02, split: 0.5, bw: 0, sh: [0.28, 0.5, 0.66], hi: [0.5, 0.6, 0.62], gamma: 1, vig: 0 } },
    { id: 'forest', name: 'Forest', p: { exp: 0.95, con: 1.1, sat: 0.8, temp: 0.05, tint: -0.25, fade: 0.03, split: 0.5, bw: 0, sh: [0.36, 0.54, 0.42], hi: [0.6, 0.58, 0.44], gamma: 1.15, vig: 0.15 } },
    { id: 'autumn', name: 'Autumn', p: { exp: 1, con: 1.1, sat: 1.05, temp: 0.6, tint: 0.05, fade: 0.02, split: 0.5, bw: 0, sh: [0.54, 0.44, 0.38], hi: [0.82, 0.56, 0.3], gamma: 1.05, vig: 0.1 } },
    { id: 'cyber', name: 'Cyber', p: { exp: 0.95, con: 1.22, sat: 1.25, temp: -0.4, tint: 0.15, fade: -0.03, split: 0.8, bw: 0, sh: [0.2, 0.46, 0.76], hi: [0.9, 0.42, 0.66], gamma: 1.2, vig: 0.2 } },
    { id: 'bleach', name: 'Bleach Bypass', p: { exp: 1.02, con: 1.35, sat: 0.45, temp: -0.05, tint: 0, fade: 0, split: 0.15, bw: 0, sh: [0.46, 0.5, 0.54], hi: [0.54, 0.53, 0.5], gamma: 1.05, vig: 0.1 } },
    { id: 'mono', name: 'Mono', p: { exp: 1.02, con: 1.06, sat: 0, temp: 0, tint: 0, fade: 0.02, split: 0, bw: 1, sh: N, hi: N, gamma: 1, vig: 0 } },
    { id: 'sepia', name: 'Sepia', p: { exp: 1.02, con: 1, sat: 0, temp: 0, tint: 0, fade: 0.06, split: 0.6, bw: 1, sh: [0.6, 0.48, 0.36], hi: [0.7, 0.56, 0.36], gamma: 1, vig: 0.1 } },
  ];


  /* ---------------- Icons (SF Symbols-style line icons) ---------------- */
  const SVG = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
  const ICONS = {
    bolt: SVG('<path d="M13.4 2.6 5.2 13.4h6.1l-1.1 8 8.4-11.1h-6.2l1-7.7z" fill="currentColor" stroke="none"/>'),
    sliders: SVG('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>'),
    flip: SVG('<path d="M4 9.5A2.5 2.5 0 0 1 6.5 7h1.7l1.3-2h5l1.3 2h1.7A2.5 2.5 0 0 1 20 9.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5z"/><path d="M9 12.2a3.2 3.2 0 0 1 5.6-1.2M15 14.3a3.2 3.2 0 0 1-5.6 1.1"/><path d="M14.9 9.4v1.8h-1.8M9.1 17.1v-1.8h1.8"/>'),
    fullscreen: SVG('<path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4"/>'),
    photo: SVG('<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="8.5" cy="10" r="1.6"/><path d="m21 15.5-4.6-4.6L7 19"/>'),
    sparkles: SVG('<path d="M10 3.5l1.6 4.6 4.6 1.6-4.6 1.6L10 16l-1.6-4.7-4.6-1.6 4.6-1.6z" fill="currentColor" stroke="none"/><path d="M17.5 13.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" fill="currentColor" stroke="none"/>'),
    filters: SVG('<circle cx="12" cy="8.6" r="5"/><circle cx="8.6" cy="14.6" r="5"/><circle cx="15.4" cy="14.6" r="5"/>'),
    widescreen: SVG('<rect x="2.5" y="4.5" width="19" height="15" rx="3"/><path d="M2.5 8.5h19M2.5 15.5h19"/>'),
    save: SVG('<path d="M12 3.5v11M8 10.5l4 4 4-4"/><path d="M8 7.5H6.5A2.5 2.5 0 0 0 4 10v8.5A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5V10a2.5 2.5 0 0 0-2.5-2.5H16"/>'),
    download: SVG('<circle cx="12" cy="12" r="9"/><path d="M12 7.5v9M8.5 13l3.5 3.5 3.5-3.5"/>'),
    iphone: SVG('<rect x="6.5" y="2.5" width="11" height="19" rx="3"/><path d="M10.5 5h3"/>'),
    camera: SVG('<path d="M4 9.5A2.5 2.5 0 0 1 6.5 7h1.7l1.3-2h5l1.3 2h1.7A2.5 2.5 0 0 1 20 9.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5z"/><circle cx="12" cy="13.2" r="3.4"/>'),
    gauge: SVG('<path d="M4.2 17.5a8.5 8.5 0 1 1 15.6 0"/><path d="M12 14l4.2-4.2"/><circle cx="12" cy="14" r="1.2" fill="currentColor"/>'),
    video: SVG('<rect x="2.5" y="6" width="13" height="12" rx="3"/><path d="m15.5 10.6 6-3.4v9.6l-6-3.4z"/>'),
    videoFill: SVG('<rect x="2.5" y="6" width="13" height="12" rx="3" fill="currentColor"/><path d="m15.5 10.6 6-3.4v9.6l-6-3.4z" fill="currentColor"/>'),
    wand: SVG('<path d="m4 20 10.5-10.5"/><path d="m13 8 3 3"/><path d="M17 3.5v3M15.5 5h3M20 9v2M19 10h2"/>'),
    check: SVG('<circle cx="12" cy="12" r="9.5" fill="currentColor" stroke="none"/><path d="m7.8 12.3 2.8 2.8 5.6-6" stroke="#000" stroke-width="2"/>'),
    aperture: SVG('<circle cx="12" cy="12" r="9"/><path d="M14.3 3.3 9.6 11.4M20.6 9.6l-9.4.1M18.6 18l-4.6-8.1M9.7 20.7l4.7-8.1M3.4 14.4l9.4-.1M5.4 6l4.6 8.1"/>', 'stroke-width="1.5"'),
  };
  const icon = (n) => ICONS[n] || '';
  document.querySelectorAll('[data-icon]').forEach((el) => el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon)));
  // Swatch gradient for a look (highlight tint -> shadow tint)
  function swatch(l) {
    const p = l.p, to = (c, base, k) => c.map((v) => Math.round(Math.max(0, Math.min(255, base + (v - 0.5) * k)))).join(',');
    if (p.bw && !p.split) return 'linear-gradient(135deg,#e6e6e6,#2a2a2a)';
    if (l.id === 'vivid') return 'linear-gradient(135deg,#ff9f0a,#ff375f 50%,#0a84ff)';
    if (l.id === 'clean') return 'linear-gradient(135deg,#ffffff,#cfe3f5)';
    if (l.id === 'original') return 'linear-gradient(135deg,#f2f2f2,#8e8e93)';
    const dark = Math.round(45 - ((p.gamma || 1) - 1) * 40);
    return `linear-gradient(135deg,rgb(${to(p.hi, 128, 400)}),rgb(${to(p.sh, dark, 300)}))`;
  }

  /* ---------------- Settings ---------------- */
  const DEFAULTS = {
    mode: 'video', facing: 'environment', deviceId: null, res: 'auto', fps: 'auto', bars: 2.39,
    look: 'blockbuster', grain: 0.3, vignette: 0.35, bitrate: 'max', codec: 'h264',
    grid: true, mic: true, mirror: true, timer: 0, fill: true, autoSave: true,
  };
  const state = Object.assign({}, DEFAULTS, safeJSON(localStorage.getItem('shovara.settings.v2')));
  state.deviceId = null; // device ids can change between sessions
  function save() { localStorage.setItem('shovara.settings.v2', JSON.stringify(state)); }
  function safeJSON(s) { try { return JSON.parse(s) || {}; } catch { return {}; } }

  /* ---------------- DOM ---------------- */
  const video = $('#cam');
  const canvas = $('#view');
  const body = document.body;

  /* ---------------- Runtime ---------------- */
  let camStream = null, audioStream = null, track = null, caps = {}, camSettings = {};
  let videoInputs = [];
  const maxSpec = {}; // per facing: { long, short, fps }
  let recorder = null, chunks = [], recStart = 0, recTimer = null, recInfo = null;
  let recording = false, busy = false, wakeLock = null, torchOn = false;
  const clips = [];
  let deviceLabel = detectDevice();

  /* =====================================================
   * WebGL film engine
   * ===================================================== */
  let gl, prog, tex, U = {};
  const VS = `attribute vec2 p; varying vec2 v;
    void main(){ v = vec2(p.x*.5+.5, 1.-(p.y*.5+.5)); gl_Position = vec4(p,0.,1.); }`;
  const FS = `precision highp float;
    varying vec2 v; uniform sampler2D t;
    uniform vec2 res, scale; uniform float gamma, mirror, exposure, contrast, sat, temp, tint, fade, split, bw, vig, grain, time, bars;
    uniform vec3 shCol, hiCol;
    float rnd(vec2 c){ return fract(sin(dot(c, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec2 uv = v;
      float fa = res.x / res.y;
      if (bars > 0.) {
        if (fa < bars) { float b = (1. - fa / bars) * .5; if (uv.y < b || uv.y > 1. - b) { gl_FragColor = vec4(0.,0.,0.,1.); return; } }
        else { float b = (1. - bars / fa) * .5; if (uv.x < b || uv.x > 1. - b) { gl_FragColor = vec4(0.,0.,0.,1.); return; } }
      }
      vec2 tc = (uv - .5) * scale + .5;
      if (mirror > .5) tc.x = 1. - tc.x;
      vec3 c = pow(texture2D(t, tc).rgb, vec3(gamma)) * exposure;
      c.r *= 1. + temp * .08; c.b *= 1. - temp * .08; c.g *= 1. - tint * .05;
      float l = dot(c, vec3(.2126,.7152,.0722));
      c = mix(vec3(l), c, sat);
      c = (c - .5) * contrast + .5;
      c = mix(c, vec3(dot(c, vec3(.2126,.7152,.0722))), bw);
      l = clamp(dot(c, vec3(.2126,.7152,.0722)), 0., 1.);
      c += split * ((shCol - .5) * (1. - l) + (hiCol - .5) * l) * .55;
      c = fade + c * (1. - fade);
      float r = distance(uv, vec2(.5)) * 1.4142;
      c *= 1. - vig * smoothstep(.45, 1.15, r) * .85;
      float n = rnd(uv * res + fract(time) * 91.7) - .5;
      c += n * grain * .11 * (1. - abs(l - .5));
      gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
    }`;

  function initGL() {
    gl = canvas.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL not available');
    const sh = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog); gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    ['t', 'res', 'scale', 'gamma', 'mirror', 'exposure', 'contrast', 'sat', 'temp', 'tint', 'fade', 'split', 'bw', 'vig', 'grain', 'time', 'bars', 'shCol', 'hiCol']
      .forEach((n) => (U[n] = gl.getUniformLocation(prog, n)));
  }

  // Frame rate: 'auto' = the highest the camera exposes to the browser (up to 120)
  function requestFps() {
    if (state.mode !== 'video') return 30;
    if (state.fps !== 'auto') return state.fps;
    const m = maxSpec[state.facing];
    return Math.min(120, m ? m.fps : 60);
  }
  function effFps() {
    if (state.fps !== 'auto') return state.fps;
    return Math.round(camSettings.frameRate || requestFps());
  }

  function currentLook() { return LOOKS.find((l) => l.id === state.look) || LOOKS[0]; }
  function isMirrored() { return state.facing === 'user' && state.mirror; }

  let lockedSize = null; // canvas size locked while recording
  function render() {
    if (video.readyState < 2 || !video.videoWidth) return false;
    const vw = video.videoWidth, vh = video.videoHeight;
    const W = lockedSize ? lockedSize[0] : vw, H = lockedSize ? lockedSize[1] : vh;
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; layoutFrame(); }
    gl.viewport(0, 0, W, H);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
    const ca = W / H, va = vw / vh;
    const sx = va > ca ? ca / va : 1, sy = va > ca ? 1 : va / ca;
    const p = currentLook().p;
    gl.uniform1i(U.t, 0);
    gl.uniform2f(U.res, W, H); gl.uniform2f(U.scale, sx, sy);
    gl.uniform1f(U.mirror, isMirrored() ? 1 : 0);
    gl.uniform1f(U.exposure, p.exp); gl.uniform1f(U.contrast, p.con); gl.uniform1f(U.sat, p.sat);
    gl.uniform1f(U.temp, p.temp); gl.uniform1f(U.tint, p.tint); gl.uniform1f(U.fade, p.fade);
    gl.uniform1f(U.split, p.split); gl.uniform1f(U.bw, p.bw);
    gl.uniform3fv(U.shCol, p.sh); gl.uniform3fv(U.hiCol, p.hi);
    gl.uniform1f(U.gamma, p.gamma || 1);
    gl.uniform1f(U.vig, Math.min(1, state.vignette + (p.vig || 0))); gl.uniform1f(U.grain, state.grain);
    gl.uniform1f(U.time, performance.now() / 1000);
    gl.uniform1f(U.bars, W >= H ? (state.bars || 0) : 0); // bars only in landscape
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return true;
  }

  // Render loop tied to real camera frames (requestVideoFrameCallback) when available
  // rAF loop throttled to the camera/target frame rate (rVFC is unreliable for off-screen videos)
  let loopToken = 0;
  function startLoop() {
    const token = ++loopToken;
    let next = 0;
    const tick = (now) => {
      if (token !== loopToken) return;
      const fps = Math.min(120, Math.max(30, state.mode === 'video' ? effFps() : 30, Math.min(60, camSettings.frameRate || 30)));
      const interval = 1000 / fps;
      if (now >= next - 2) {
        render();
        next = Math.max(next + interval, now + interval * 0.5);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function layoutFrame() {
    const box = $('#frameBox');
    const cw = innerWidth, ch = innerHeight, a = canvas.width / canvas.height || 9 / 16;
    let w = cw, h = cw / a;
    if (state.fill ? h < ch : h > ch) { h = ch; w = ch * a; }
    body.classList.toggle('fill', state.fill);
    Object.assign(box.style, { width: w + 'px', height: h + 'px', left: (cw - w) / 2 + 'px', top: (ch - h) / 2 + 'px' });
  }
  addEventListener('resize', layoutFrame);

  /* =====================================================
   * Camera
   * ===================================================== */
  const VIDEO_TIERS = { '4k': [3840, 2160], '1080': [1920, 1080], '720': [1280, 720] };

  function targetDims() {
    const m = maxSpec[state.facing];
    if (state.mode === 'photo') {
      if (state.res === 'auto' || !VIDEO_TIERS[state.res]) {
        return m ? [m.photoLong, m.photoShort] : [4032, 3024];
      }
      const [w] = VIDEO_TIERS[state.res]; return [w, Math.round(w * 3 / 4)];
    }
    if (state.res === 'auto') {
      if (m) {
        if (m.long >= 3840) return [3840, 2160];
        if (m.long >= 1920) return [1920, 1080];
        return [1280, 720];
      }
      return [3840, 2160];
    }
    return VIDEO_TIERS[state.res];
  }

  function stopStream(s) { s && s.getTracks().forEach((t) => t.stop()); }

  async function openCamera(retried) {
    stopStream(camStream); camStream = null;
    const [w, h] = targetDims();
    const v = { width: { ideal: w }, height: { ideal: h }, frameRate: { ideal: requestFps() } };
    if (state.deviceId) v.deviceId = { exact: state.deviceId };
    else v.facingMode = { ideal: state.facing };
    try {
      camStream = await navigator.mediaDevices.getUserMedia({ video: v, audio: false });
    } catch (e) {
      if (state.deviceId) { state.deviceId = null; return openCamera(retried); }
      // relax constraints
      camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: state.facing }, audio: false });
    }
    track = camStream.getVideoTracks()[0];
    caps = (track.getCapabilities && track.getCapabilities()) || {};
    camSettings = track.getSettings ? track.getSettings() : {};
    if (camSettings.facingMode) state.facing = camSettings.facingMode === 'user' ? 'user' : 'environment';
    // Remember the hardware maximum for this camera
    if (caps.width && caps.height) {
      const L = Math.max(caps.width.max, caps.height.max), S = Math.min(caps.width.max, caps.height.max);
      maxSpec[state.facing] = {
        long: L, short: S, photoLong: L, photoShort: S,
        fps: caps.frameRate ? Math.round(caps.frameRate.max) : 30,
      };
    } else if (!maxSpec[state.facing]) {
      const L = Math.max(camSettings.width || 1920, camSettings.height || 1080);
      maxSpec[state.facing] = { long: L, short: Math.round(L * 9 / 16), photoLong: L, photoShort: Math.round(L * 3 / 4), fps: Math.round(camSettings.frameRate || 30) };
    }
    // Auto Max fps: first open didn't know the hardware max yet; reopen once at the real maximum
    if (!retried && state.mode === 'video' && state.fps === 'auto' && requestFps() > (v.frameRate.ideal || 0)) {
      return openCamera(true);
    }
    video.srcObject = camStream;
    await video.play().catch(() => {});
    torchOn = false;
    startLoop();
    await refreshDevices();
    updateHardwareUI();
  }

  async function openMic() {
    if (!state.mic || audioStream) return;
    try {
      audioStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 2 }, sampleRate: { ideal: 48000 } },
      });
    } catch (e) {
      try { audioStream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
      catch { toast('Microphone unavailable. Recording without sound.'); }
    }
  }

  async function refreshDevices() {
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      videoInputs = list.filter((d) => d.kind === 'videoinput');
    } catch { videoInputs = []; }
  }

  function backLenses() {
    return videoInputs.filter((d) => !/front|user|facetime/i.test(d.label) && d.label);
  }
  function lensName(label) {
    if (/ultra/i.test(label)) return '0.5× Ultra Wide';
    if (/tele/i.test(label)) return 'Telephoto';
    if (/triple/i.test(label)) return 'Triple';
    if (/dual wide/i.test(label)) return 'Dual Wide';
    if (/dual/i.test(label)) return 'Dual';
    if (/back camera$|wide/i.test(label)) return '1× Wide';
    return label.replace(/camera/i, '').trim() || 'Camera';
  }

  /* =====================================================
   * Recording (video)
   * ===================================================== */
  function isNativePipeline() {
    return state.look === 'original' && !(state.bars && canvas.width >= canvas.height) && !state.grain && !state.vignette && !isMirrored();
  }

  function codecSupport() {
    const ok = (m) => window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m);
    return {
      h264: ['video/mp4;codecs=avc1.640033,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4'].filter(ok),
      hevc: ['video/mp4;codecs=hvc1,mp4a.40.2', 'video/mp4;codecs=hvc1', 'video/mp4;codecs=hev1'].filter(ok),
      webm: ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].filter(ok),
    };
  }
  function pickMime(hasAudio) {
    const c = codecSupport();
    const strip = (list) => hasAudio ? list : list.map((m) => m.replace(/,(mp4a\.40\.2|opus)/, '')).filter((m, i, a) => a.indexOf(m) === i);
    const order = state.codec === 'hevc' ? [...c.hevc, ...c.h264, ...c.webm] : [...c.h264, ...c.webm];
    return strip(order)[0] || '';
  }
  function codecLabel(mime) {
    if (/hvc1|hev1/.test(mime)) return 'HEVC';
    if (/mp4/.test(mime)) return 'H.264';
    if (/vp9/.test(mime)) return 'VP9';
    if (/webm/.test(mime)) return 'VP8';
    return 'Auto';
  }
  function bitrateFor(w, h, fps) {
    const bpp = { standard: 0.08, high: 0.14, max: 0.22 }[state.bitrate] || 0.14;
    return Math.round(Math.min(100e6, Math.max(3e6, w * h * fps * bpp)));
  }
  function outDims() {
    if (isNativePipeline()) return [camSettings.width || video.videoWidth, camSettings.height || video.videoHeight];
    return [canvas.width || video.videoWidth, canvas.height || video.videoHeight];
  }

  async function startRecording() {
    if (!window.MediaRecorder) return toast('Recording isn’t supported in this browser.');
    await openMic();
    const native = isNativePipeline();
    const vTracks = native ? camStream.getVideoTracks() : canvas.captureStream(effFps()).getVideoTracks();
    const aTracks = state.mic && audioStream ? audioStream.getAudioTracks().filter((t) => t.readyState === 'live') : [];
    const stream = new MediaStream([...vTracks, ...aTracks]);
    const [w, h] = outDims();
    const mime = pickMime(aTracks.length > 0);
    const opts = { videoBitsPerSecond: bitrateFor(w, h, effFps()), audioBitsPerSecond: 192000 };
    if (mime) opts.mimeType = mime;
    try { recorder = new MediaRecorder(stream, opts); }
    catch { recorder = new MediaRecorder(stream); }
    chunks = [];
    recInfo = { w, h, fps: effFps(), native, mime: recorder.mimeType || mime, look: currentLook(), bitrate: opts.videoBitsPerSecond };
    recorder.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    recorder.onstop = onRecordingStop;
    recorder.onerror = (e) => { toast('Recording error: ' + (e.error && e.error.message || 'unknown')); };
    if (!native) lockedSize = [canvas.width, canvas.height];
    const isSafari = /^((?!chrome|android|crios|fxios).)*safari/i.test(navigator.userAgent);
    isSafari ? recorder.start() : recorder.start(1000);
    recording = true; recStart = performance.now();
    body.classList.add('recording');
    body.classList.toggle('native-rec', native);
    recTimer = setInterval(updateTimer, 250); updateTimer();
    requestWakeLock();
  }

  function stopRecording() {
    if (!recorder || recorder.state === 'inactive') return;
    recInfo.dur = (performance.now() - recStart) / 1000;
    recorder.stop();
    recording = false; lockedSize = null;
    body.classList.remove('recording', 'native-rec');
    clearInterval(recTimer);
    releaseWakeLock();
  }

  function onRecordingStop() {
    const type = (recInfo.mime || (chunks[0] && chunks[0].type) || 'video/mp4').split(';')[0];
    const blob = new Blob(chunks, { type });
    chunks = [];
    if (!blob.size) return toast('Nothing was recorded.');
    const ext = /mp4/.test(type) ? 'mp4' : 'webm';
    addClip({
      kind: 'video', blob, type, ext, w: recInfo.w, h: recInfo.h, fps: recInfo.fps, dur: recInfo.dur,
      codec: codecLabel(recInfo.mime), native: recInfo.native, look: recInfo.look, thumb: snapshotThumb(),
    });
  }

  function updateTimer() {
    const s = Math.floor((performance.now() - recStart) / 1000);
    const p = (n) => String(n).padStart(2, '0');
    $('#timer').textContent = `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
  }

  async function requestWakeLock() {
    try { wakeLock = navigator.wakeLock ? await navigator.wakeLock.request('screen') : null; } catch { wakeLock = null; }
  }
  function releaseWakeLock() { try { wakeLock && wakeLock.release(); } catch {} wakeLock = null; }

  /* =====================================================
   * Photo
   * ===================================================== */
  async function takePhoto() {
    if (state.timer) await countdown(state.timer);
    const flash = $('#flash');
    flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go');
    // Draw a fresh frame then grab the buffer in the same task (WebGL buffer is still valid)
    render();
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.95));
    if (!blob) return toast('Couldn’t capture the photo.');
    addClip({ kind: 'photo', blob, type: 'image/jpeg', ext: 'jpg', w: canvas.width, h: canvas.height, look: currentLook(), thumb: await blobThumb(blob) });
  }

  function countdown(n) {
    const el = $('#countdown');
    return new Promise((resolve) => {
      el.classList.add('on'); el.textContent = n;
      const iv = setInterval(() => {
        n--; if (n <= 0) { clearInterval(iv); el.classList.remove('on'); el.textContent = ''; resolve(); }
        else el.textContent = n;
      }, 1000);
    });
  }

  /* =====================================================
   * Clips / gallery / save
   * ===================================================== */
  function snapshotThumb() {
    try {
      render();
      const c = document.createElement('canvas');
      const s = 240 / Math.max(canvas.width, canvas.height);
      c.width = Math.round(canvas.width * s); c.height = Math.round(canvas.height * s);
      c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.7);
    } catch { return ''; }
  }
  function blobThumb(blob) {
    return new Promise((resolve) => {
      const img = new Image(); const url = URL.createObjectURL(blob);
      img.onload = () => {
        const c = document.createElement('canvas'); const s = 240 / Math.max(img.width, img.height);
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); resolve(c.toDataURL('image/jpeg', 0.7));
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(''); };
      img.src = url;
    });
  }

  const IS_ANDROID = /Android/.test(navigator.userAgent);
  function stamp() {
    const d = new Date(), p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
  }

  function addClip(c) {
    c.id = Date.now() + Math.random();
    c.url = URL.createObjectURL(c.blob);
    c.name = `Shovara_${c.kind === 'photo' ? 'IMG' : 'VID'}_${stamp()}.${c.ext}`;
    clips.unshift(c);
    updateThumbButton(true);
    storeClip(c);
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    if (IS_ANDROID && state.autoSave) downloadClip(c);
    if (c.kind === 'video') { updateSaveUI(); openReview(c); }
    else showQuickSave();
  }

  function updateThumbButton(pop) {
    const b = $('#btnGallery');
    const last = clips[0];
    b.innerHTML = last && last.thumb ? `<img src="${last.thumb}" alt="">` : icon('photo');
    if (pop) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
  }

  let reviewing = null;
  function openReview(c) {
    reviewing = c;
    const wrap = $('#reviewMedia');
    wrap.innerHTML = c.kind === 'video'
      ? `<video src="${c.url}" controls playsinline autoplay loop></video>`
      : `<img src="${c.url}" alt="">`;
    $('#reviewTitle').textContent = c.kind === 'video' ? 'Video' : 'Photo';
    const chips = [
      `${tierName(c.w, c.h)} · ${c.w}×${c.h}`,
      c.kind === 'video' ? `${c.fps} fps` : null,
      c.kind === 'video' ? fmtDur(c.dur) : null,
      c.kind === 'video' ? c.codec : 'JPEG',
      `<i class="sw" style="background:${swatch(c.look)}"></i>${c.look.name}`,
      c.kind === 'video' ? (c.native ? 'Native' : 'Graded') : null,
      fmtSize(c.blob.size),
    ].filter(Boolean);
    $('#reviewChips').innerHTML = chips.map((t) => `<span>${t}</span>`).join('');
    $('#saveHint').innerHTML = `On iPhone: tap <b>Save to Photos</b>, then choose <b>${c.kind === 'video' ? 'Save Video' : 'Save Image'}</b> in the share sheet.`;
    openSheet('#sheetReview');
  }

  /* Saving: one share sheet for one or many shots. Browsers never report where the
   * files went, so "saved" means the share sheet finished or a download started. */
  const unsaved = () => clips.filter((c) => !c.saved);
  let sharing = false;
  async function saveClips(list) {
    if (!list.length || sharing) return;
    const files = list.map((c) => new File([c.blob], c.name, { type: c.type }));
    if (navigator.canShare && navigator.canShare({ files })) {
      sharing = true;
      try {
        await navigator.share({ files });
        markSaved(list); closeSheets(); toast('Done');
      } catch (e) {
        if (e.name !== 'AbortError') toast('Couldn’t open the share sheet. Tap Save again.');
      } finally { sharing = false; }
      return;
    }
    for (const c of list) {
      downloadClip(c);
      await new Promise((r) => setTimeout(r, 400)); // browsers drop downloads fired all at once
    }
  }
  function markSaved(list) {
    list.forEach((c) => { c.saved = true; c.savedAt = Date.now(); storeClip(c); });
    updateSaveUI();
  }
  function downloadClip(c) {
    const a = document.createElement('a');
    a.href = c.url; a.download = c.name; document.body.appendChild(a); a.click(); a.remove();
    markSaved([c]);
    toast('Downloading…');
  }
  function deleteClip(c) {
    const i = clips.indexOf(c); if (i >= 0) clips.splice(i, 1);
    URL.revokeObjectURL(c.url);
    dbRun('readwrite', (st) => st.delete(c.id)).catch(() => {});
    updateThumbButton(false); updateSaveUI();
  }

  // Quick Save pill on the camera screen, and Save All in the Library
  function updateSaveUI() {
    const n = unsaved().length;
    if (!n) $('#quickSave').classList.remove('on');
    $('#btnQuickAll').hidden = n < 2;
    $('#quickAllLabel').textContent = `Save All ${n}`;
    $('#btnSaveAll').hidden = !n;
    $('#saveAllLabel').textContent = n === 1 ? 'Save 1 Item' : `Save All ${n} Items`;
    renderGallery();
  }
  function showQuickSave() {
    updateSaveUI();
    if (!unsaved().length) return;
    $('#quickSave').classList.add('on');
    clearTimeout(showQuickSave._t);
    showQuickSave._t = setTimeout(() => $('#quickSave').classList.remove('on'), 8000);
  }

  /* Shots are kept in IndexedDB so closing or reloading the tab doesn't lose them */
  const KEEP_SAVED_MS = 24 * 3600 * 1000;
  let dbPromise = null;
  function openDB() {
    return dbPromise || (dbPromise = new Promise((resolve, reject) => {
      const r = indexedDB.open('shovara', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('clips', { keyPath: 'id' });
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    }));
  }
  async function dbRun(mode, fn) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('clips', mode);
      const req = fn(tx.objectStore('clips'));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  }
  function storeClip(c) {
    const { url, look, ...rec } = c;
    rec.lookId = look.id;
    return dbRun('readwrite', (st) => st.put(rec)).catch(() => {
      if (!c.saved) toast('Couldn’t keep a copy in the browser. Save this shot now.', 4000);
    });
  }
  async function restoreClips() {
    let list;
    try { list = await dbRun('readonly', (st) => st.getAll()); } catch { return; }
    list.sort((a, b) => b.id - a.id).forEach((c) => {
      if (clips.some((x) => x.id === c.id)) return;
      if (c.saved && Date.now() - c.savedAt > KEEP_SAVED_MS) {
        dbRun('readwrite', (st) => st.delete(c.id)).catch(() => {});
        return;
      }
      c.look = LOOKS.find((l) => l.id === c.lookId) || LOOKS[0];
      c.url = URL.createObjectURL(c.blob);
      clips.push(c);
    });
    updateThumbButton(false); updateSaveUI();
  }

  function renderGallery() {
    const g = $('#galleryGrid');
    if (!clips.length) { g.innerHTML = `<div class="gallery-empty">${icon('photo')}<b>No Photos or Videos</b><span>Shots you take appear here.</span></div>`; return; }
    g.innerHTML = '';
    clips.forEach((c) => {
      const b = document.createElement('button');
      b.innerHTML = `<img src="${c.thumb}" alt="">${c.kind === 'video' ? `<span class="badge">${icon('videoFill')}${fmtDur(c.dur)}</span>` : ''}${c.saved ? `<span class="saved">${icon('check')}</span>` : ''}`;
      b.onclick = () => { closeSheets(); setTimeout(() => openReview(c), 250); };
      g.appendChild(b);
    });
  }

  /* =====================================================
   * UI
   * ===================================================== */
  function toast(msg, ms = 2400) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('on'), ms);
  }
  function openSheet(sel) { closeSheets(true); $('#scrim').classList.add('on'); $(sel).classList.add('on'); }
  function closeSheets(keepScrim) {
    $$('.sheet').forEach((s) => s.classList.remove('on'));
    if (!keepScrim) $('#scrim').classList.remove('on');
    const v = $('#reviewMedia video'); if (v) v.pause();
  }

  function tierName(w, h) {
    const L = Math.max(w, h);
    if (L >= 3800) return '4K'; if (L >= 2500) return '2.7K'; if (L >= 1900) return 'HD'; if (L >= 1260) return '720p'; return 'SD';
  }
  function photoMP(w, h) { return (w * h / 1e6).toFixed(1) + ' MP'; }
  function fmtDur(s) { s = Math.round(s || 0); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
  function fmtSize(b) { return b > 1e9 ? (b / 1e9).toFixed(2) + ' GB' : b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.round(b / 1e3) + ' KB'; }

  function seg(el, options, value, onChange) {
    el.innerHTML = '';
    options.forEach((o) => {
      const b = document.createElement('button');
      b.textContent = o.label; b.disabled = !!o.disabled;
      if (String(o.v) === String(value)) b.classList.add('on');
      b.onclick = () => { if (b.disabled || recording) return; onChange(o.v); };
      el.appendChild(b);
    });
  }

  function buildLooks() {
    const wrap = $('#looks'); wrap.innerHTML = '';
    LOOKS.forEach((l) => {
      const b = document.createElement('button');
      b.className = 'look glass' + (l.id === state.look ? ' on' : '');
      b.innerHTML = `<i class="sw" style="background:${swatch(l)}"></i>${l.name}`;
      b.onclick = () => {
        state.look = l.id; save();
        $$('.look').forEach((x) => x.classList.remove('on')); b.classList.add('on');
        b.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        updateChip();
      };
      wrap.appendChild(b);
    });
  }

  function setMode(mode) {
    if (recording) return;
    const changed = state.mode !== mode;
    state.mode = mode; save();
    body.classList.toggle('mode-photo', mode === 'photo');
    $$('#modes button').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
    $$('[data-video-only]').forEach((el) => (el.hidden = mode !== 'video'));
    $$('[data-photo-only]').forEach((el) => (el.hidden = mode !== 'photo'));
    if (changed && camStream) reopen();
    else buildSettings();
  }

  async function reopen() {
    if (busy) return; busy = true;
    try { await openCamera(); } catch (e) { toast(e.message); }
    busy = false; buildSettings();
  }

  function updateChip() {
    const w = camSettings.width || video.videoWidth, h = camSettings.height || video.videoHeight;
    if (!w) return;
    if (state.mode === 'photo') {
      $('#specChip').innerHTML = `<b>${photoMP(w, h).replace(' MP', '')}</b>&nbsp;MP`;
    } else {
      const mime = pickMime(state.mic);
      $('#specChip').innerHTML = `<b>${tierName(w, h)}</b><i></i>${effFps()}<i></i>${codecLabel(mime)}`;
    }
  }

  function updateHardwareUI() {
    // torch
    $('#btnTorch').hidden = !caps.torch;
    $('#btnTorch').classList.toggle('on', torchOn);
    // zoom
    const zr = $('#zoomRow');
    if (caps.zoom && caps.zoom.max > caps.zoom.min) {
      const { min, max } = caps.zoom;
      const stops = [...new Set([min, 1, 2, 3, 5].filter((z) => z >= min && z <= max).map((z) => +z.toFixed(1)))].slice(0, 5);
      const cur = camSettings.zoom || min;
      zr.innerHTML = '';
      stops.forEach((z) => {
        const b = document.createElement('button');
        b.textContent = (Math.abs(cur - z) < 0.05 ? z + '×' : z);
        b.className = Math.abs(cur - z) < 0.05 ? 'on' : '';
        b.onclick = () => setZoom(z);
        zr.appendChild(b);
      });
      zr.hidden = false;
    } else zr.hidden = true;
    updateChip();
    buildSettings();
  }

  async function setZoom(z) {
    if (!track || !caps.zoom) return;
    z = Math.max(caps.zoom.min, Math.min(caps.zoom.max, z));
    try { await track.applyConstraints({ advanced: [{ zoom: z }] }); camSettings = track.getSettings(); } catch {}
    $$('#zoomRow button').forEach((b) => {
      const v = parseFloat(b.textContent); const on = Math.abs(v - z) < 0.05;
      b.classList.toggle('on', on); b.textContent = on ? v + '×' : v;
    });
  }

  // pinch-to-zoom on viewfinder
  (() => {
    let d0 = 0, z0 = 1;
    const vf = $('#viewfinder');
    const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    vf.addEventListener('touchstart', (e) => { if (e.touches.length === 2) { d0 = dist(e.touches); z0 = (track && track.getSettings().zoom) || 1; } }, { passive: true });
    vf.addEventListener('touchmove', (e) => {
      if (e.touches.length === 2 && d0 && caps.zoom) {
        const z = z0 * dist(e.touches) / d0;
        clearTimeout(vf._t); vf._t = setTimeout(() => setZoom(z), 16);
        toast(`${z.toFixed(1)}×`, 700);
      }
    }, { passive: true });
    vf.addEventListener('touchend', () => (d0 = 0));
    vf.addEventListener('dblclick', () => flip());
  })();

  function buildSettings() {
    const m = maxSpec[state.facing] || { long: 1920, fps: 30 };
    // Spec card
    const w = camSettings.width || video.videoWidth || 0, h = camSettings.height || video.videoHeight || 0;
    const mime = pickMime(state.mic);
    const lensLabel = track ? (track.label || 'Camera') : '—';
    const lines = [
      ['iphone', `<b>${deviceLabel}</b>`],
      ['camera', `${lensLabel}`],
      ['gauge', `Hardware max: <b>${m.long >= 3800 ? '4K' : tierName(m.long, m.short || 0)}</b> (${m.long}px) · up to <b>${m.fps} fps</b>`],
      state.mode === 'video'
        ? ['video', `Recording: <b>${w}×${h}</b> @ <b>${effFps()} fps</b>${state.fps === 'auto' ? ' (auto max)' : ''} · ${codecLabel(mime)} · ${(bitrateFor(w, h, effFps()) / 1e6).toFixed(0)} Mbps`]
        : ['camera', `Photo: <b>${w}×${h}</b> · ${photoMP(w, h)} · JPEG 95%`],
      ['wand', state.mode === 'video' ? (isNativePipeline() ? '<b>Native</b> — straight from the camera' : '<b>Graded</b> — GPU film engine baked in') : '<b>GPU film engine</b> baked into the photo'],
    ];
    $('#specCard').innerHTML = `<h3>${icon('sparkles')}Tuned for This Device</h3>` +
      lines.map(([k, t]) => `<div class="line"><span class="k">${icon(k)}</span><span class="t">${t}</span></div>`).join('');

    // Resolution
    if (state.mode === 'video') {
      seg($('#segRes'), [
        { v: 'auto', label: 'Automatic' },
        { v: '4k', label: '4K', disabled: m.long < 3840 },
        { v: '1080', label: '1080p', disabled: m.long < 1920 },
        { v: '720', label: '720p' },
      ], state.res, (v) => { state.res = v; save(); reopen(); });
    } else {
      seg($('#segRes'), [
        { v: 'auto', label: `Max ${m.photoLong ? photoMP(m.photoLong, m.photoShort) : ''}`.trim() },
        { v: '1080', label: '2 MP' },
        { v: '720', label: '1 MP' },
      ], state.res === '4k' ? 'auto' : state.res, (v) => { state.res = v; save(); reopen(); });
    }

    seg($('#segFps'), [{ v: 'auto', label: 'Automatic' }, ...[24, 30, 60, 120].map((f) => ({ v: f, label: String(f), disabled: f > m.fps }))], state.fps,
      (v) => { state.fps = v; save(); reopen(); });

    seg($('#segBitrate'), [{ v: 'standard', label: 'Standard' }, { v: 'high', label: 'High' }, { v: 'max', label: 'Max' }], state.bitrate,
      (v) => { state.bitrate = v; save(); buildSettings(); });

    const cs = codecSupport();
    $('#codecWrap').hidden = state.mode !== 'video';
    seg($('#segCodec'), [
      { v: 'h264', label: cs.h264.length ? 'H.264 (MP4)' : 'WebM', disabled: false },
      { v: 'hevc', label: 'HEVC', disabled: !cs.hevc.length },
    ], cs.hevc.length ? state.codec : 'h264', (v) => { state.codec = v; save(); buildSettings(); updateChip(); });

    seg($('#segTimer'), [{ v: 0, label: 'Off' }, { v: 3, label: '3s' }, { v: 10, label: '10s' }], state.timer, (v) => { state.timer = v; save(); buildSettings(); });

    seg($('#segBars'), [
      { v: 0, label: 'Off' }, { v: 1.85, label: '1.85' }, { v: 2.0, label: '2.00' }, { v: 2.39, label: '2.39' }, { v: 2.76, label: '2.76' },
    ], state.bars, (v) => { state.bars = v; save(); buildSettings(); updateChip(); });

    // Lenses (back camera only)
    const lenses = backLenses();
    $('#lensRowWrap').hidden = !(state.facing === 'environment' && lenses.length > 1);
    if (lenses.length > 1) {
      const cur = camSettings.deviceId;
      seg($('#segLens'), lenses.map((d) => ({ v: d.deviceId, label: lensName(d.label) })), cur,
        (v) => { state.deviceId = v; reopen(); });
    }

    $('#rangeGrain').value = state.grain; $('#grainVal').textContent = Math.round(state.grain * 100) + '%';
    $('#rangeVig').value = state.vignette; $('#vigVal').textContent = Math.round(state.vignette * 100) + '%';
    $('#rowAutoSave').hidden = !IS_ANDROID; $('#togAutoSave').checked = state.autoSave;
    $('#togFill').checked = state.fill;
    $('#barsHint').hidden = !(state.bars && canvas.height > canvas.width);
    $('#togGrid').checked = state.grid; $('#togMic').checked = state.mic; $('#togMirror').checked = state.mirror;
    $('#grid').classList.toggle('on', state.grid);
    $$('[data-video-only]').forEach((el) => (el.hidden = state.mode !== 'video'));
    $$('[data-photo-only]').forEach((el) => (el.hidden = state.mode !== 'photo'));
    if (!cs.h264.length && !cs.hevc.length && !cs.webm.length) $('#codecWrap').hidden = true;
  }

  async function flip() {
    if (recording || busy) return;
    state.facing = state.facing === 'user' ? 'environment' : 'user';
    state.deviceId = null; save();
    canvas.style.transition = 'filter .25s'; canvas.style.filter = 'blur(20px)';
    await reopen();
    setTimeout(() => (canvas.style.filter = ''), 150);
  }

  function detectDevice() {
    const ua = navigator.userAgent; let m;
    if (/iPhone/.test(ua)) { m = ua.match(/OS (\d+)_(\d+)/); return `iPhone · iOS ${m ? m[1] + '.' + m[2] : ''}`; }
    if (/iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'iPad';
    if (/Android/.test(ua)) { m = ua.match(/Android ([\d.]+)/); return `Android ${m ? m[1] : ''}`; }
    if (/Mac/.test(ua)) return 'Mac';
    if (/Windows/.test(ua)) return 'Windows PC';
    return 'Device';
  }
  if (navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) {
    navigator.userAgentData.getHighEntropyValues(['model', 'platformVersion']).then((d) => {
      if (d.model) deviceLabel = `${d.model} · ${d.platform || ''} ${d.platformVersion || ''}`.trim();
    }).catch(() => {});
  }

  /* =====================================================
   * Events
   * ===================================================== */
  $('#shutter').onclick = async () => {
    if (!camStream || busy) return;
    if (state.mode === 'photo') {
      busy = true; try { await takePhoto(); } finally { busy = false; }
      return;
    }
    if (recording) stopRecording();
    else { busy = true; try { await startRecording(); } catch (e) { toast(e.message); } busy = false; }
  };
  $('#btnFlip').onclick = flip;
  $('#btnSettings').onclick = () => { buildSettings(); openSheet('#sheetSettings'); };
  $('#specChip').onclick = () => { buildSettings(); openSheet('#sheetSettings'); };
  $('#btnGallery').onclick = () => {
    if (clips.length === 1) openReview(clips[0]);
    else { renderGallery(); openSheet('#sheetGallery'); }
  };
  $('#btnTorch').onclick = async () => {
    torchOn = !torchOn;
    try { await track.applyConstraints({ advanced: [{ torch: torchOn }] }); } catch { torchOn = false; toast('Flash unavailable'); }
    $('#btnTorch').classList.toggle('on', torchOn);
  };
  $('#scrim').onclick = () => closeSheets();
  $$('[data-close]').forEach((b) => (b.onclick = () => closeSheets()));
  $$('#modes button').forEach((b) => (b.onclick = () => setMode(b.dataset.mode)));
  $('#btnSave').onclick = () => reviewing && saveClips([reviewing]);
  $('#btnQuickSave').onclick = () => saveClips(unsaved().slice(0, 1));
  $('#btnQuickAll').onclick = $('#btnSaveAll').onclick = () => saveClips(unsaved());
  $('#btnDownload').onclick = () => reviewing && downloadClip(reviewing);
  $('#btnDelete').onclick = () => { if (reviewing) { deleteClip(reviewing); reviewing = null; closeSheets(); toast('Deleted'); } };

  $('#rangeGrain').oninput = (e) => { state.grain = +e.target.value; $('#grainVal').textContent = Math.round(state.grain * 100) + '%'; save(); updateChip(); };
  $('#rangeVig').oninput = (e) => { state.vignette = +e.target.value; $('#vigVal').textContent = Math.round(state.vignette * 100) + '%'; save(); updateChip(); };
  $('#rangeGrain').onchange = $('#rangeVig').onchange = () => buildSettings();
  $('#togAutoSave').onchange = (e) => { state.autoSave = e.target.checked; save(); };
  $('#togFill').onchange = (e) => { state.fill = e.target.checked; save(); layoutFrame(); };
  $('#togGrid').onchange = (e) => { state.grid = e.target.checked; save(); $('#grid').classList.toggle('on', state.grid); };
  $('#togMic').onchange = async (e) => {
    state.mic = e.target.checked; save();
    if (state.mic) await openMic(); else { stopStream(audioStream); audioStream = null; }
    buildSettings(); updateChip();
  };
  $('#togMirror').onchange = (e) => { state.mirror = e.target.checked; save(); buildSettings(); updateChip(); };

  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) {
      if (recording) stopRecording();
    } else if (camStream && (!track || track.readyState === 'ended')) {
      reopen();
    }
  });
  addEventListener('keydown', (e) => { if (e.code === 'Space' && camStream && !$('.sheet.on')) { e.preventDefault(); $('#shutter').click(); } });

  /* =====================================================
   * Boot
   * ===================================================== */
  function enterFullscreen() {
    const el = document.documentElement;
    const fs = el.requestFullscreen || el.webkitRequestFullscreen;
    if (fs && !document.fullscreenElement && !document.webkitFullscreenElement) {
      try { const r = fs.call(el, { navigationUI: 'hide' }); r && r.catch && r.catch(() => {}); } catch {}
    }
  }
  const canFullscreen = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen) && !/iPhone|iPod/.test(navigator.userAgent);
  const isStandalone = window.navigator.standalone || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
  const updateFsBtn = () => { $('#btnFull').hidden = !canFullscreen || isStandalone || !!(document.fullscreenElement || document.webkitFullscreenElement); };
  $('#btnFull').onclick = enterFullscreen;
  document.addEventListener('fullscreenchange', updateFsBtn); document.addEventListener('webkitfullscreenchange', updateFsBtn);
  updateFsBtn();

  function preflight() {
    const err = $('#introErr');
    if (!window.isSecureContext) {
      err.innerHTML = 'The camera needs a secure (HTTPS) connection. Open this site through an <b>https://</b> link.';
      return false;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const inApp = /Instagram|FBAN|FBAV|TikTok|Line\//i.test(navigator.userAgent);
      err.innerHTML = inApp
        ? 'This in-app browser blocks the camera. Tap ••• and choose <b>Open in Safari</b>.'
        : 'This browser doesn’t support camera access. Try Safari (iPhone) or Chrome (Android).';
      return false;
    }
    return true;
  }

  $('#btnStart').onclick = async () => {
    if (!preflight()) return;
    enterFullscreen();
    const btn = $('#btnStart'); btn.disabled = true; btn.textContent = 'Starting…';
    $('#introErr').textContent = '';
    try {
      initGL();
      await openCamera();
      if (state.mode === 'video' && state.mic) await openMic();
      $('#intro').classList.add('hide');
      showQuickSave(); // shots left over from last time
      setTimeout(() => toast(`Tuned to ${tierName(camSettings.width || 0, camSettings.height || 0)} · ${deviceLabel}`), 500);
    } catch (e) {
      console.error(e);
      const msg = e.name === 'NotAllowedError'
        ? 'Camera access is off. Enable it in Settings → Safari → Camera, then reload.'
        : e.name === 'NotFoundError' ? 'No camera was found on this device.' : (e.message || String(e));
      $('#introErr').innerHTML = msg;
      btn.disabled = false; btn.textContent = 'Try Again';
    }
  };

  if (isStandalone) $('#introHint').hidden = true;
  else if (/iPhone|iPod/.test(navigator.userAgent)) $('#introHint').innerHTML = 'For full screen without the address bar, tap <b>Share</b>, then <b>Add to Home Screen</b>, and open Shovara from its icon.';
  else if (canFullscreen) $('#introHint').innerHTML = 'Shovara opens full screen when the camera starts.';
  buildLooks();
  $('.look.on').scrollIntoView({ inline: 'center', block: 'nearest' });
  updateThumbButton(false);
  restoreClips();
  setMode(state.mode);
  preflight();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
