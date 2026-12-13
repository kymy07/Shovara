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
    { id: 'original', e: '⚪', name: 'Original', p: { exp: 1, con: 1, sat: 1, temp: 0, tint: 0, fade: 0, split: 0, bw: 0, sh: N, hi: N } },
    { id: 'blockbuster', e: '🌊', name: 'Blockbuster', p: { exp: 1.02, con: 1.14, sat: 1.06, temp: 0.08, tint: 0, fade: 0.03, split: 0.6, bw: 0, sh: [0.22, 0.5, 0.62], hi: [0.78, 0.56, 0.38] } },
    { id: 'alley', e: '🐈‍⬛', name: 'Alley', p: { exp: 0.9, con: 1.2, sat: 0.85, temp: 0.12, tint: -0.1, fade: -0.04, split: 0.75, bw: 0, sh: [0.2, 0.5, 0.5], hi: [0.86, 0.6, 0.3], gamma: 1.35, vig: 0.3 } },
    { id: 'neon', e: '🌃', name: 'Neon Night', p: { exp: 0.92, con: 1.18, sat: 1.15, temp: -0.3, tint: 0.2, fade: -0.03, split: 0.7, bw: 0, sh: [0.3, 0.34, 0.72], hi: [0.86, 0.45, 0.72], gamma: 1.3, vig: 0.25 } },
    { id: 'kodak', e: '🎞️', name: 'Kodak 2383', p: { exp: 1.0, con: 1.08, sat: 0.92, temp: 0.35, tint: 0.1, fade: 0.06, split: 0.35, bw: 0, sh: [0.44, 0.46, 0.6], hi: [0.7, 0.56, 0.42] } },
    { id: 'golden', e: '🌅', name: 'Golden Hour', p: { exp: 1.04, con: 1.05, sat: 1.12, temp: 0.7, tint: 0.15, fade: 0.04, split: 0.35, bw: 0, sh: [0.56, 0.44, 0.46], hi: [0.82, 0.6, 0.34] } },
    { id: 'noir', e: '🖤', name: 'Noir', p: { exp: 1.0, con: 1.38, sat: 0, temp: 0, tint: 0, fade: 0.03, split: 0, bw: 1, sh: N, hi: N } },
    { id: 'midnight', e: '🌙', name: 'Midnight', p: { exp: 0.95, con: 1.15, sat: 0.8, temp: -0.6, tint: -0.05, fade: 0.05, split: 0.4, bw: 0, sh: [0.3, 0.4, 0.66], hi: [0.55, 0.6, 0.7] } },
    { id: 'eterna', e: '🍃', name: 'Eterna', p: { exp: 1.0, con: 0.92, sat: 0.76, temp: -0.05, tint: -0.2, fade: 0.08, split: 0.3, bw: 0, sh: [0.4, 0.56, 0.5], hi: [0.62, 0.6, 0.5] } },
    { id: 'dreamy', e: '🌸', name: 'Dreamy', p: { exp: 1.06, con: 0.86, sat: 0.9, temp: 0.2, tint: 0.25, fade: 0.12, split: 0.3, bw: 0, sh: [0.55, 0.45, 0.6], hi: [0.7, 0.6, 0.62] } },
    { id: 'desert', e: '🏜️', name: 'Dune', p: { exp: 1.02, con: 1.1, sat: 0.85, temp: 0.55, tint: 0.05, fade: 0.05, split: 0.45, bw: 0, sh: [0.5, 0.44, 0.38], hi: [0.78, 0.62, 0.42] } },
  ];

  /* ---------------- Settings ---------------- */
  const DEFAULTS = {
    mode: 'video', facing: 'environment', deviceId: null, res: 'auto', fps: 'auto', bars: 2.39,
    look: 'blockbuster', grain: 0.3, vignette: 0.35, bitrate: 'max', codec: 'h264',
    grid: true, mic: true, mirror: true, timer: 0, fill: true,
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
      catch { toast('🎙️ Microphone blocked — recording without sound'); }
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
    if (/tele/i.test(label)) return '🔭 Telephoto';
    if (/triple/i.test(label)) return '✨ Triple (Auto)';
    if (/dual wide/i.test(label)) return '✨ Dual Wide';
    if (/dual/i.test(label)) return '✨ Dual';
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
    if (!window.MediaRecorder) return toast('❌ Recording not supported in this browser');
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
    recorder.onerror = (e) => { toast('⚠️ Recorder error: ' + (e.error && e.error.message || 'unknown')); };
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
    if (!blob.size) return toast('⚠️ Nothing was recorded');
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
    if (!blob) return toast('⚠️ Could not capture photo');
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
    if (c.kind === 'video') openReview(c);
    else toast(`📸 Photo captured · tap 🖼️ to save`);
  }

  function updateThumbButton(pop) {
    const b = $('#btnGallery');
    const last = clips[0];
    b.innerHTML = last && last.thumb ? `<img src="${last.thumb}" alt="">` : '<span>🖼️</span>';
    if (pop) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
  }

  let reviewing = null;
  function openReview(c) {
    reviewing = c;
    const wrap = $('#reviewMedia');
    wrap.innerHTML = c.kind === 'video'
      ? `<video src="${c.url}" controls playsinline autoplay loop></video>`
      : `<img src="${c.url}" alt="">`;
    $('#reviewTitle').textContent = c.kind === 'video' ? '🎬 Clip' : '📸 Photo';
    const chips = [
      `${tierName(c.w, c.h)} · ${c.w}×${c.h}`,
      c.kind === 'video' ? `${c.fps} fps` : null,
      c.kind === 'video' ? fmtDur(c.dur) : null,
      c.kind === 'video' ? c.codec : 'JPEG',
      `${c.look.e} ${c.look.name}`,
      c.kind === 'video' ? (c.native ? '⚡ Native' : '🎨 Graded') : null,
      fmtSize(c.blob.size),
    ].filter(Boolean);
    $('#reviewChips').innerHTML = chips.map((t) => `<span>${t}</span>`).join('');
    $('#saveHint').innerHTML = `On iPhone: tap <b>Save to Photos</b>, then choose <b>${c.kind === 'video' ? 'Save Video' : 'Save Image'}</b> in the share sheet.`;
    openSheet('#sheetReview');
  }

  async function saveClip(c) {
    const file = new File([c.blob], c.name, { type: c.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        c.saved = true; toast('✨ Done!');
        return;
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
    }
    downloadClip(c);
  }
  function downloadClip(c) {
    const a = document.createElement('a');
    a.href = c.url; a.download = c.name; document.body.appendChild(a); a.click(); a.remove();
    toast('⬇️ Downloading…');
  }
  function deleteClip(c) {
    const i = clips.indexOf(c); if (i >= 0) clips.splice(i, 1);
    URL.revokeObjectURL(c.url);
    updateThumbButton(false); renderGallery();
  }

  function renderGallery() {
    const g = $('#galleryGrid');
    if (!clips.length) { g.innerHTML = '<div class="gallery-empty">📭 No shots yet.<br>Go make something beautiful.</div>'; return; }
    g.innerHTML = '';
    clips.forEach((c) => {
      const b = document.createElement('button');
      b.innerHTML = `<img src="${c.thumb}" alt=""><span class="badge">${c.kind === 'video' ? '🎬 ' + fmtDur(c.dur) : '📸'}${c.saved ? ' ✅' : ''}</span>`;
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
      b.innerHTML = `<span class="e">${l.e}</span>${l.name}`;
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
    try { await openCamera(); } catch (e) { toast('⚠️ ' + e.message); }
    busy = false; buildSettings();
  }

  function updateChip() {
    const w = camSettings.width || video.videoWidth, h = camSettings.height || video.videoHeight;
    if (!w) return;
    if (state.mode === 'photo') {
      $('#specChip').innerHTML = `<b>${photoMP(w, h)}</b> · ${currentLook().e}`;
    } else {
      const mime = pickMime(state.mic);
      $('#specChip').innerHTML = `<b>${tierName(w, h)}</b> · ${effFps()} fps · ${codecLabel(mime)}${isNativePipeline() ? ' · ⚡' : ''}`;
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
        toast(`🔍 ${z.toFixed(1)}×`, 700);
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
      ['📱', `<b>${deviceLabel}</b>`],
      ['📷', `${lensLabel}`],
      ['🏆', `Hardware max: <b>${m.long >= 3800 ? '4K' : tierName(m.long, m.short || 0)}</b> (${m.long}px) · up to <b>${m.fps} fps</b>`],
      state.mode === 'video'
        ? ['🎥', `Recording: <b>${w}×${h}</b> @ <b>${effFps()} fps</b>${state.fps === 'auto' ? ' (auto max)' : ''} · ${codecLabel(mime)} · ${(bitrateFor(w, h, effFps()) / 1e6).toFixed(0)} Mbps`]
        : ['📸', `Photo: <b>${w}×${h}</b> · ${photoMP(w, h)} · JPEG 95%`],
      ['⚙️', state.mode === 'video' ? (isNativePipeline() ? '<b>⚡ Native</b> — straight from the camera sensor' : '<b>🎨 Graded</b> — GPU film engine baked in') : '<b>🎨 GPU film engine</b> baked into the photo'],
    ];
    $('#specCard').innerHTML = `<h3>✨ Auto-tuned for your device</h3>` +
      lines.map(([k, t]) => `<div class="line"><span class="k">${k}</span><span class="t">${t}</span></div>`).join('');

    // Resolution
    if (state.mode === 'video') {
      seg($('#segRes'), [
        { v: 'auto', label: '✨ Auto Max' },
        { v: '4k', label: '4K', disabled: m.long < 3840 },
        { v: '1080', label: '1080p', disabled: m.long < 1920 },
        { v: '720', label: '720p' },
      ], state.res, (v) => { state.res = v; save(); reopen(); });
    } else {
      seg($('#segRes'), [
        { v: 'auto', label: `✨ Max ${m.photoLong ? photoMP(m.photoLong, m.photoShort) : ''}` },
        { v: '1080', label: '2 MP' },
        { v: '720', label: '1 MP' },
      ], state.res === '4k' ? 'auto' : state.res, (v) => { state.res = v; save(); reopen(); });
    }

    seg($('#segFps'), [{ v: 'auto', label: '✨ Auto Max' }, ...[24, 30, 60, 120].map((f) => ({ v: f, label: f === 24 ? '24 🎬' : String(f), disabled: f > m.fps }))], state.fps,
      (v) => { state.fps = v; save(); reopen(); });

    seg($('#segBitrate'), [{ v: 'standard', label: 'Standard' }, { v: 'high', label: 'High' }, { v: 'max', label: '🔥 Max' }], state.bitrate,
      (v) => { state.bitrate = v; save(); buildSettings(); });

    const cs = codecSupport();
    $('#codecWrap').hidden = state.mode !== 'video';
    seg($('#segCodec'), [
      { v: 'h264', label: cs.h264.length ? 'H.264 (MP4)' : 'WebM', disabled: false },
      { v: 'hevc', label: 'HEVC', disabled: !cs.hevc.length },
    ], cs.hevc.length ? state.codec : 'h264', (v) => { state.codec = v; save(); buildSettings(); updateChip(); });

    seg($('#segTimer'), [{ v: 0, label: 'Off' }, { v: 3, label: '3s' }, { v: 10, label: '10s' }], state.timer, (v) => { state.timer = v; save(); buildSettings(); });

    seg($('#segBars'), [
      { v: 0, label: 'Off' }, { v: 1.85, label: '1.85' }, { v: 2.0, label: '2.00' }, { v: 2.39, label: '2.39 🎞️' }, { v: 2.76, label: '2.76' },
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
    else { busy = true; try { await startRecording(); } catch (e) { toast('⚠️ ' + e.message); } busy = false; }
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
    try { await track.applyConstraints({ advanced: [{ torch: torchOn }] }); } catch { torchOn = false; toast('🔦 Torch unavailable'); }
    $('#btnTorch').classList.toggle('on', torchOn);
  };
  $('#scrim').onclick = () => closeSheets();
  $$('[data-close]').forEach((b) => (b.onclick = () => closeSheets()));
  $$('#modes button').forEach((b) => (b.onclick = () => setMode(b.dataset.mode)));
  $('#btnSave').onclick = () => reviewing && saveClip(reviewing);
  $('#btnDownload').onclick = () => reviewing && downloadClip(reviewing);
  $('#btnDelete').onclick = () => { if (reviewing) { deleteClip(reviewing); reviewing = null; closeSheets(); toast('🗑️ Deleted'); } };

  $('#rangeGrain').oninput = (e) => { state.grain = +e.target.value; $('#grainVal').textContent = Math.round(state.grain * 100) + '%'; save(); updateChip(); };
  $('#rangeVig').oninput = (e) => { state.vignette = +e.target.value; $('#vigVal').textContent = Math.round(state.vignette * 100) + '%'; save(); updateChip(); };
  $('#rangeGrain').onchange = $('#rangeVig').onchange = () => buildSettings();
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
      err.innerHTML = '🔒 Camera needs a secure (HTTPS) connection. Open this site through an <b>https://</b> link.';
      return false;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const inApp = /Instagram|FBAN|FBAV|TikTok|Line\//i.test(navigator.userAgent);
      err.innerHTML = inApp
        ? '🧭 This in-app browser blocks the camera. Tap ••• and choose <b>Open in Safari</b>.'
        : '❌ This browser does not support camera access. Try Safari (iPhone) or Chrome (Android).';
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
      setTimeout(() => toast(`✨ Tuned to ${tierName(camSettings.width || 0, camSettings.height || 0)} · ${deviceLabel}`), 500);
    } catch (e) {
      console.error(e);
      const msg = e.name === 'NotAllowedError'
        ? '🚫 Camera permission denied. Enable it in Settings → Safari → Camera, then reload.'
        : e.name === 'NotFoundError' ? '📷 No camera found on this device.' : '⚠️ ' + (e.message || e);
      $('#introErr').innerHTML = msg;
      btn.disabled = false; btn.textContent = 'Try Again';
    }
  };

  if (isStandalone) $('#introHint').hidden = true;
  else if (/iPhone|iPod/.test(navigator.userAgent)) $('#introHint').innerHTML = '📲 <b>Full screen, no address bar:</b> tap Share <b>⬆️</b> → <b>Add to Home Screen</b>, then open Shovara from its icon.';
  else if (canFullscreen) $('#introHint').innerHTML = '⛶ Shovara goes full screen when the camera starts.';
  buildLooks();
  setMode(state.mode);
  preflight();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
