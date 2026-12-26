// =========================
// MoeFang Subs v3 Config
// =========================
const ASSET_BASE_URL = 'https://ik.imagekit.io/moephotos/web/assets';
const IMAGEKIT_TRANSFORM = '';

const CENTER_IMAGE_URL = `${ASSET_BASE_URL}/pan_center.png${IMAGEKIT_TRANSFORM}`;
const TOTAL_SIDE_FRAMES = 100;
const CENTER_ZONE_PX = 8;

const POINTER_FOLLOW_SPEED = 10; //
const RETURN_CENTER_SPEED = 5.2; //
const STOP_THRESHOLD_PX = 0.35;

const IS_LOW_SPEC = (() => {
  const mem = navigator.deviceMemory || 0;
  const cores = navigator.hardwareConcurrency || 0;
  return (mem > 0 && mem <= 4) || (cores > 0 && cores <= 4);
})();

const FRAME_STEP = IS_LOW_SPEC ? 3 : 2;
const MAX_DPR = IS_LOW_SPEC ? 1 : Math.min(window.devicePixelRatio || 1, 1.25);

const TYPEWRITER_TEXT = 'Login dengan akun Google untuk bisa masuk.';
const TYPEWRITER_SPEED = 32;
const TYPEWRITER_DELAY = 400;

const ENABLE_BASIC_PROTECTION = false;

// =========================
// Render UI ke #app
// =========================
function renderApp() {
  const app = document.getElementById('app');
  if (!app) return;

  app.innerHTML = `
    <div class="page-shell">
        <canvas
          id="background-canvas"
          class="background-sequence"
          aria-hidden="true"
        ></canvas>
        <img
          id="background-fallback"
          class="background-sequence background-fallback"
          src="${CENTER_IMAGE_URL}"
          alt=""
          aria-hidden="true"
          draggable="false"
        >
        <div class="background-vignette" aria-hidden="true"></div>

        <main class="hero">
            <section class="auth-stage" aria-label="Area masuk MoeFang Subs">
                <div class="pixel-box form-container" id="login-box">
                    <div class="pixel-box-border" aria-hidden="true"></div>
                    <div class="pixel-box-inner">
                        <h1>Selamat Datang</h1>
                        <p class="typewriter-line">
                            <span id="typewriter-text"></span><span id="typewriter-cursor" class="typewriter-cursor" aria-hidden="true"></span>
                        </p>

                        <div class="button-group">
                            <button type="button" class="retro-btn btn-google" id="google-login-btn">
                                <img
                                  src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg"
                                  alt=""
                                  width="18"
                                  height="18"
                                >
                                <span>Login dengan Google</span>
                            </button>
                        </div>
                    </div>
                </div>

                <div class="pixel-box form-container" id="welcome-back-box" style="display: none;">
                    <div class="pixel-box-border" aria-hidden="true"></div>
                    <img
                      class="scuba-badge"
                      src="https://ik.imagekit.io/moearchive/scuba.gif"
                      width="84"
                      height="84"
                      alt="Scuba Cat"
                    >
                    <div class="pixel-box-inner">
                        <h1>Halo, <span id="welcome-username"></span>!</h1>
                        <p class="welcome-subtitle">Kamu sudah login. Klik tombol di bawah untuk masuk ke website.</p>

                        <div class="button-group">
                            <a href="sitemap.html" class="retro-btn btn-submit">Masuk ke Website</a>
                        </div>
                    </div>
                </div>
            </section>
        </main>

        <footer class="site-caption">
            <span>Website masih dalam tahap pembangunan</span>
            <img src="sprite/main.svg" alt="MoeFang Subs">
        </footer>

        <p id="message-area" class="message-area" role="status" aria-live="polite"></p>
    </div>
  `;
}

// Render dulu sebelum query DOM agar seluruh elemen sudah tersedia untuk script ini & firebase-auth.js
renderApp();

// =========================
// DOM References
// =========================
const canvas = document.getElementById('background-canvas');
const ctx = canvas ? canvas.getContext('2d', { alpha: false }) : null;
const typewriterText = document.getElementById('typewriter-text');
const typewriterCursor = document.getElementById('typewriter-cursor');
const messageArea = document.getElementById('message-area');
const googleLoginBtn = document.getElementById('google-login-btn');

// =========================
// Toast Helper (fallback lokal)
// =========================
let localToastTimer = null;

function showLocalToast(message, isError = false) {
  if (!messageArea) return;
  messageArea.textContent = message;
  messageArea.style.backgroundColor = isError ? '#c70000' : 'var(--moe)';
  messageArea.classList.add('show');

  window.clearTimeout(localToastTimer);
  localToastTimer = window.setTimeout(() => {
    messageArea.classList.remove('show');
  }, 3500);
}

// =========================
// Frame List & Cache
// =========================
const availableOffsets = [0];
for (let f = FRAME_STEP; f <= TOTAL_SIDE_FRAMES; f += FRAME_STEP) {
  availableOffsets.push(-f);
  availableOffsets.push(f);
}
if (!availableOffsets.includes(-TOTAL_SIDE_FRAMES)) availableOffsets.push(-TOTAL_SIDE_FRAMES);
if (!availableOffsets.includes(TOTAL_SIDE_FRAMES)) availableOffsets.push(TOTAL_SIDE_FRAMES);
availableOffsets.sort((a, b) => a - b);

const frameCache = new Map();
let currentDrawnOffset = null;
let targetOffset = 0;

function getOffsetUrl(offset) {
  if (offset === 0) return CENTER_IMAGE_URL;
  const side = offset < 0 ? 'left' : 'right';
  const frameNumber = String(Math.abs(offset)).padStart(4, '0');
  return `${ASSET_BASE_URL}/${side}/frame_${frameNumber}.jpg${IMAGEKIT_TRANSFORM}`;
}

function loadFrame(offset) {
  if (frameCache.has(offset)) {
    return frameCache.get(offset);
  }

  const entry = {
    image: new Image(),
    loaded: false,
    failed: false,
  };
  const url = getOffsetUrl(offset);
  entry.image.decoding = 'async';

  entry.image.onload = () => {
    const markReady = () => {
      entry.loaded = true;
      if (currentDrawnOffset === null || offset === targetOffset) {
        drawFrameIfReady(targetOffset);
      }
      if (offset === 0) {
        document.documentElement.classList.add('background-canvas-ready');
      }
    };

    if (typeof entry.image.decode === 'function') {
      entry.image.decode().then(markReady, markReady);
    } else {
      markReady();
    }
  };

  entry.image.onerror = () => {
    entry.failed = true;
  };

  entry.image.src = url;
  frameCache.set(offset, entry);
  return entry;
}

function preloadSequence() {
  loadFrame(0);

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const saveData = Boolean(navigator.connection && navigator.connection.saveData);
  if (prefersReducedMotion || saveData) {
    return;
  }

  const queue = [];
  const seen = new Set([0]);
  const addOffset = (off) => {
    if (!seen.has(off)) {
      seen.add(off);
      queue.push(off);
    }
  };

  [20, 40, 60, 80, 100].forEach((step) => {
    const closest = findNearestAvailable(-step);
    const closestR = findNearestAvailable(step);
    addOffset(closest);
    addOffset(closestR);
  });

  const sortedByCenter = [...availableOffsets].sort((a, b) => Math.abs(a) - Math.abs(b));
  sortedByCenter.forEach(addOffset);

  let cursor = 0;
  const maxPerTick = IS_LOW_SPEC ? 2 : 3;

  function loadNextBatch() {
    let started = 0;
    while (cursor < queue.length && started < maxPerTick) {
      loadFrame(queue[cursor]);
      cursor += 1;
      started += 1;
    }

    if (cursor < queue.length) {
      if ('requestIdleCallback' in window) {
        window.requestIdleCallback(loadNextBatch, { timeout: 250 });
      } else {
        window.setTimeout(loadNextBatch, 80);
      }
    }
  }

  if ('requestIdleCallback' in window) {
    window.requestIdleCallback(loadNextBatch, { timeout: 250 });
  } else {
    window.setTimeout(loadNextBatch, 100);
  }
}

// =========================
// Canvas Cover Rendering (Zero DOM Thrash)
// =========================
let canvasCssWidth = 0;
let canvasCssHeight = 0;

function resizeCanvas() {
  if (!canvas || !ctx) return;
  canvasCssWidth = window.innerWidth;
  canvasCssHeight = window.innerHeight;
  const backingWidth = Math.max(1, Math.round(canvasCssWidth * MAX_DPR));
  const backingHeight = Math.max(1, Math.round(canvasCssHeight * MAX_DPR));

  if (canvas.width !== backingWidth || canvas.height !== backingHeight) {
    canvas.width = backingWidth;
    canvas.height = backingHeight;
  }

  ctx.setTransform(MAX_DPR, 0, 0, MAX_DPR, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = IS_LOW_SPEC ? 'low' : 'medium';

  if (currentDrawnOffset !== null) {
    const entry = frameCache.get(currentDrawnOffset);
    if (entry && entry.loaded) {
      drawImageCover(entry.image);
    }
  }
}

function drawImageCover(img) {
  if (!ctx || !img.naturalWidth || !img.naturalHeight) return;

  const vw = canvasCssWidth || window.innerWidth;
  const vh = canvasCssHeight || window.innerHeight;
  const imgRatio = img.naturalWidth / img.naturalHeight;
  const viewRatio = vw / vh;

  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (viewRatio > imgRatio) {
    sh = img.naturalWidth / viewRatio;
    sy = (img.naturalHeight - sh) * 0.5;
  } else {
    sw = img.naturalHeight * viewRatio;
    sx = (img.naturalWidth - sw) * 0.5;
  }

  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, vw, vh);
}

function findNearestAvailable(rawOffset) {
  let best = availableOffsets[0];
  let bestDiff = Math.abs(rawOffset - best);
  for (let i = 1; i < availableOffsets.length; i += 1) {
    const diff = Math.abs(rawOffset - availableOffsets[i]);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = availableOffsets[i];
    }
  }
  return best;
}

function findNearestLoaded(desiredOffset) {
  const exact = frameCache.get(desiredOffset);
  if (exact && exact.loaded) return desiredOffset;

  let bestOffset = null;
  let bestDiff = Infinity;
  frameCache.forEach((entry, off) => {
    if (!entry.loaded) return;
    const sameSide = (desiredOffset <= 0 && off <= 0) || (desiredOffset >= 0 && off >= 0);
    const diff = Math.abs(desiredOffset - off) + (sameSide ? 0 : 1000);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestOffset = off;
    }
  });
  return bestOffset;
}

function drawFrameIfReady(desiredOffset) {
  if (!ctx) return;
  targetOffset = desiredOffset;
  loadFrame(desiredOffset);

  const bestOffset = findNearestLoaded(desiredOffset);
  if (bestOffset === null || bestOffset === currentDrawnOffset) {
    return;
  }

  const entry = frameCache.get(bestOffset);
  if (entry && entry.loaded) {
    drawImageCover(entry.image);
    currentDrawnOffset = bestOffset;
  }
}

// =========================
// Delta-Time Smoothed Pointer Tracking
// =========================
let viewportWidth = window.innerWidth;
let targetMouseX = viewportWidth * 0.5;
let virtualMouseX = viewportWidth * 0.5;
let isPointerInside = true;
let panAnimationFrame = null;
let lastFrameTime = 0;

function resolveOffsetFromMouseX(mouseX) {
  const centerX = viewportWidth * 0.5;
  const distanceFromCenter = mouseX - centerX;

  if (Math.abs(distanceFromCenter) <= CENTER_ZONE_PX) {
    return 0;
  }

  const usableHalfWidth = Math.max(centerX - CENTER_ZONE_PX, 1);
  const progress = Math.min(Math.max((Math.abs(distanceFromCenter) - CENTER_ZONE_PX) / usableHalfWidth, 0), 1);
  const rawFrame = Math.min(TOTAL_SIDE_FRAMES, Math.max(1, Math.round(progress * TOTAL_SIDE_FRAMES)));
  return findNearestAvailable(distanceFromCenter < 0 ? -rawFrame : rawFrame);
}

function renderMouseFrame(now) {
  const dt = lastFrameTime ? Math.min((now - lastFrameTime) / 1000, 0.05) : 1 / 60;
  lastFrameTime = now;

  const centerX = viewportWidth * 0.5;
  const destinationX = isPointerInside ? targetMouseX : centerX;
  const speed = isPointerInside ? POINTER_FOLLOW_SPEED : RETURN_CENTER_SPEED;
  const distance = destinationX - virtualMouseX;

  if (Math.abs(distance) <= STOP_THRESHOLD_PX) {
    virtualMouseX = destinationX;
    drawFrameIfReady(isPointerInside ? resolveOffsetFromMouseX(virtualMouseX) : 0);
    panAnimationFrame = null;
    lastFrameTime = 0;
    return;
  }

  const factor = 1 - Math.exp(-speed * dt);
  virtualMouseX += distance * factor;
  drawFrameIfReady(resolveOffsetFromMouseX(virtualMouseX));

  panAnimationFrame = window.requestAnimationFrame(renderMouseFrame);
}

function startPanAnimation() {
  if (panAnimationFrame !== null) {
    return;
  }
  lastFrameTime = 0;
  panAnimationFrame = window.requestAnimationFrame(renderMouseFrame);
}

function handleMouseMove(event) {
  targetMouseX = event.clientX;
  isPointerInside = true;
  startPanAnimation();
}

function handleMouseLeave() {
  isPointerInside = false;
  targetMouseX = viewportWidth * 0.5;
  startPanAnimation();
}

function handleTouchMove(event) {
  if (!event.touches || event.touches.length === 0) return;
  targetMouseX = event.touches[0].clientX;
  isPointerInside = true;
  startPanAnimation();
}

function handleTouchEnd() {
  isPointerInside = false;
  targetMouseX = viewportWidth * 0.5;
  startPanAnimation();
}

let resizeTimer = null;
function handleResize() {
  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => {
    viewportWidth = window.innerWidth;
    virtualMouseX = Math.min(Math.max(virtualMouseX, 0), viewportWidth);
    targetMouseX = Math.min(Math.max(targetMouseX, 0), viewportWidth);
    if (!isPointerInside) {
      targetMouseX = viewportWidth * 0.5;
    }
    resizeCanvas();
    startPanAnimation();
  }, 80);
}

// =========================
// Typewriter Effect
// =========================
function startTypewriter() {
  if (!typewriterText || !typewriterCursor) return;

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    typewriterText.textContent = TYPEWRITER_TEXT;
    typewriterCursor.classList.add('is-hidden');
    return;
  }

  let index = 0;
  window.setTimeout(() => {
    const intervalId = window.setInterval(() => {
      index += 1;
      typewriterText.textContent = TYPEWRITER_TEXT.slice(0, index);
      if (index >= TYPEWRITER_TEXT.length) {
        window.clearInterval(intervalId);
        typewriterCursor.classList.add('is-hidden');
      }
    }, TYPEWRITER_SPEED);
  }, TYPEWRITER_DELAY);
}

// =========================
// Local Preview Guard & Optional Protection
// =========================
function setupLocalPreviewGuard() {
  if (!googleLoginBtn) return;
  googleLoginBtn.addEventListener('click', () => {
    if (typeof auth === 'undefined') {
      showLocalToast('Mode preview lokal: js/firebase-init.js belum dimuat.', true);
    }
  });
}

function setupBasicProtection() {
  if (!ENABLE_BASIC_PROTECTION) return;

  document.addEventListener('contextmenu', (event) => {
    event.preventDefault();
  });
  ['copy', 'paste', 'cut'].forEach((eventName) => {
    document.addEventListener(eventName, (event) => {
      if (!document.body.classList.contains('allow-copy')) {
        event.preventDefault();
      }
    });
  });
  document.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    const mod = event.ctrlKey || event.metaKey;
    if (
      event.key === 'F12' ||
      (mod && event.shiftKey && (key === 'i' || key === 'j')) ||
      (mod && key === 'u')
    ) {
      event.preventDefault();
    }
  });
}

// =========================
// Initialize
// =========================
function initialize() {
  setupBasicProtection();
  resizeCanvas();
  preloadSequence();
  startTypewriter();
  setupLocalPreviewGuard();

  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.documentElement.addEventListener('mouseleave', handleMouseLeave);
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('resize', handleResize, { passive: true });
  }
}

initialize();
