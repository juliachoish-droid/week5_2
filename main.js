const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');

const bottleCanvas = document.getElementById('bottle-canvas');
const bottleCtx = bottleCanvas.getContext('2d');

const cursor = document.getElementById('cursor');
const coordsEl = document.getElementById('coords');
const btnWrap = document.getElementById('btn-wrap');
const timeEl = document.getElementById('time-display');
const overlay = document.getElementById('section-overlay');
const collectBtn = document.getElementById('collect-btn');
const returnBtn = document.getElementById('return-btn');
const viewLatestBtn = document.getElementById('view-latest-btn');
const moreBtn = document.getElementById('more-btn');

const popup = document.getElementById('popup');
const popupCanvas = document.getElementById('popup-canvas');
const popupClose = document.getElementById('popup-close');
const popupBackdrop = document.getElementById('popup-backdrop');
const popupViewButtons = document.querySelectorAll('.view-btn');
const popupItemsList = document.getElementById('popup-items-list');
const popupItemsCount = document.getElementById('popup-items-count');

const grid = document.getElementById('grid');
const bottleItemCountEl = document.getElementById('bottle-item-count');

let W = 0, H = 0;
let mouse = { x: -1000, y: -1000, active: false };
let prevMouseX = -1000, prevMouseY = -1000;
let mouseSpeed = 0, mouseVX = 0, mouseVY = 0;
let trail = [], allTrail = [];
let hasMoved = false;
let startTime = Date.now();
let totalCount = 0;
let records = [];
let latestRecord = null;
let currentPopupRecord = null;
let currentPopupView = 'blob';
let lastMoveTime = Date.now();
let popupHoverType = null;
let popupHoverPoint = null;
let popupItemRowsByType = new Map();
let lastScrolledPopupType = null;
const TOTAL_CELLS_INITIAL = 40;

/* ══════════════════════════════════════════
   BOTTLE  GEOMETRY
══════════════════════════════════════════ */

const B = {
  cx:0, baseY:0, totalH:0,
  bodyH:0, bodyW:0,
  shoulderH:0, neckH:0, neckW:0,
  lipH:0, lipW:0,
  floorY:0, bodyTopY:0, neckTopY:0,
};

const SHAPE = {
  bodyWidthRatio:  0.68,
  bodyHeightRatio: 0.52,
  shoulderRatio:   0.06,
  neckWidthRatio:  0.42,
  neckHeightRatio: 0.12,
  lipWidthRatio:   0.48,
  lipHeightRatio:  0.02,
};

function lerp(a, b, t) { return a + (b - a) * t; }

function computeBottleGeometry() {
  const totalH = Math.min(H * 0.52, 310);
  const bX     = W * 0.5;
  const bottomClearance = Math.max(136, H * 0.165);
  const baseY  = H - bottomClearance;

  B.cx      = bX;
  B.baseY   = baseY;
  B.totalH  = totalH;
  B.bodyH   = totalH * SHAPE.bodyHeightRatio;
  B.bodyW   = totalH * SHAPE.bodyWidthRatio;
  B.shoulderH = totalH * SHAPE.shoulderRatio;
  B.neckH   = totalH * SHAPE.neckHeightRatio;
  B.neckW   = totalH * SHAPE.neckWidthRatio;
  B.lipH    = totalH * SHAPE.lipHeightRatio;
  B.lipW    = totalH * SHAPE.lipWidthRatio;

  B.floorY   = baseY  - totalH * 0.06;
  B.bodyTopY = B.floorY - B.bodyH;
  B.shoulderTopY = B.bodyTopY - B.shoulderH;
  B.neckTopY     = B.shoulderTopY - B.neckH;
}

function bottleInnerBounds(y) {
  const cx = B.cx;
  if (y > B.floorY || y < B.neckTopY) return null;
  if (y >= B.bodyTopY) {
    const t = (y - B.bodyTopY) / B.bodyH;
    const bulge = Math.sin(t * Math.PI) * 0.025;
    const hw = (B.bodyW / 2) * (0.90 + bulge);
    return { left: cx - hw, right: cx + hw };
  }
  if (y >= B.shoulderTopY) {
    const t = (y - B.shoulderTopY) / B.shoulderH;
    const hw = lerp(B.neckW / 2 * 0.96, B.bodyW / 2 * 0.90, t);
    return { left: cx - hw, right: cx + hw };
  }
  if (y >= B.neckTopY) {
    const hw = B.neckW / 2 * 0.90;
    return { left: cx - hw, right: cx + hw };
  }
  return null;
}

/* ══════════════════════════════════════════
   ITEM  TYPES  &  SHAPES
══════════════════════════════════════════ */

const ITEM_TYPES = ['ticket','pebble','shell','coin','receipt','wrapper','leaf','button','stamp','key'];

const ITEM_LABELS = {
  ticket:  { name: '티켓',   note: '짧고 가볍게 움직임' },
  pebble:  { name: '조약돌', note: '천천히 묵직하게 움직임' },
  shell:   { name: '조개껍질', note: '곡선을 그리며 움직임' },
  coin:    { name: '동전',   note: '또렷하고 빠르게 움직임' },
  receipt: { name: '영수증', note: '길게 흔들리며 움직임' },
  wrapper: { name: '포장지', note: '불규칙하게 튀며 움직임' },
  leaf:    { name: '잎사귀', note: '빠르게 스치듯 움직임' },
  button:  { name: '단추',   note: '작고 잦게 움직임' },
  stamp:   { name: '우표',   note: '반듯한 흐름으로 움직임' },
  key:     { name: '열쇠',   note: '무게감 있게 흔들리며 움직임' },
};

const ITEM_SHAPES = {
  ticket: (c, s) => {
    c.rect(-s, -s * 0.44, s * 2, s * 0.88);
    c.moveTo(-s * 0.7, -s * 0.44);
    c.arc(-s * 0.7, -s * 0.44, s * 0.13, 0, Math.PI);
    c.moveTo(s * 0.7, -s * 0.44);
    c.arc(s * 0.7, -s * 0.44, s * 0.13, Math.PI, 0);
  },
  pebble: (c, s) => {
    c.ellipse(0, 0, s * 0.90, s * 0.66, 0.35, 0, Math.PI * 2);
  },
  shell: (c, s) => {
    c.moveTo(0, s * 0.28);
    for (let a = Math.PI + 0.25; a <= Math.PI * 2 - 0.25; a += 0.06) {
      const r = s * (0.92 + 0.07 * Math.sin((a - Math.PI) * 8));
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r + s * 0.28);
    }
    c.closePath();
  },
  coin: (c, s) => {
    c.arc(0, 0, s * 0.72, 0, Math.PI * 2);
  },
  receipt: (c, s) => {
    const w = s * 0.58, h = s * 1.25;
    c.moveTo(-w, -h);
    c.lineTo(w, -h);
    c.lineTo(w, h * 0.65);
    for (let i = 5; i >= 0; i--) {
      const x = lerp(-w, w, i / 5);
      c.lineTo(x, h * (i % 2 === 0 ? 0.65 : 0.95));
    }
    c.closePath();
  },
  wrapper: (c, s) => {
    const pts = [[-1,-0.48],[-.38,-.88],[.42,-.92],[.96,-.38],[.98,.18],[.58,.82],[-.08,.92],[-.72,.56],[-.96,.12]];
    pts.forEach(([px,py], i) => { i===0 ? c.moveTo(px*s,py*s) : c.lineTo(px*s,py*s); });
    c.closePath();
  },
  leaf: (c, s) => {
    c.moveTo(0, -s);
    c.bezierCurveTo(s*.85,-s*.5, s*.85,s*.5, 0, s);
    c.bezierCurveTo(-s*.85,s*.5, -s*.85,-s*.5, 0, -s);
  },
  button: (c, s) => {
    c.arc(0, 0, s * 0.72, 0, Math.PI * 2);
    c.moveTo(s*0.38, 0);
    c.arc(0, 0, s * 0.38, 0, Math.PI * 2, true);
  },
  stamp: (c, s) => {
    const w = s * 0.80, h = s * 0.96, n = s * 0.09, steps = 4;
    const notchEdge = (start, end, axis, fixed, horiz, rev) => {
      for (let i = 0; i <= steps; i++) {
        const v = lerp(start, end, i / steps);
        const bumpOut = (i === 0 || i === steps) ? 0 : (i % 2 === 0 ? -n : n) * (rev ? -1 : 1);
        if (horiz) c.lineTo(v, fixed + bumpOut);
        else c.lineTo(fixed + bumpOut, v);
      }
    };
    c.moveTo(-w + n, -h);
    notchEdge(-w + n, w - n, null, -h, true, false);
    notchEdge(-h + n, h - n, null, w, false, false);
    notchEdge(w - n, -w + n, null, h, true, true);
    notchEdge(h - n, -h + n, null, -w, false, true);
    c.closePath();
  },
  key: (c, s) => {
    c.arc(-s*0.36, 0, s*0.46, 0, Math.PI*2);
    c.moveTo(-s*0.14, 0);
    c.arc(-s*0.36, 0, s*0.22, 0, Math.PI*2, true);
    c.rect(-s*0.02, -s*0.13, s*0.96, s*0.26);
    c.rect(s*0.52, s*0.13, s*0.18, s*0.30);
    c.rect(s*0.76, s*0.13, s*0.16, s*0.22);
  },
};

/* ══════════════════════════════════════════
   PHYSICS
══════════════════════════════════════════ */

let bottleItems = [];
let spawnCooldown = 0;
const GRAVITY=0.40, FRICTION=0.68, BOUNCE=0.22, MAX_ITEMS=80;

function spawnItem(speed) {
  if (bottleItems.length >= MAX_ITEMS) return;
  const type = ITEM_TYPES[Math.floor(Math.random() * ITEM_TYPES.length)];
  const base = B.bodyW * 0.074;
  const sf   = Math.min(speed / 35, 1);
  const sz   = base * (0.60 + sf * 0.44 + Math.random() * 0.28);
  bottleItems.push({
    type,
    collectedAtMs: Date.now() - startTime,
    x: B.cx + (Math.random()-0.5) * B.neckW * 0.32,
    y: B.neckTopY - sz * 1.4,
    vx: (Math.random()-0.5)*0.9 + mouseVX*0.03,
    vy: 1.5 + Math.random()*1.6,
    rotation: Math.random()*Math.PI*2,
    angularVel: (Math.random()-0.5)*0.13,
    radius: sz,
    opacity: 0,
    settled: false,
    settleTimer: 0,
  });
}

function updateBottlePhysics() {
  const items = bottleItems;
  const n = items.length;

  // 이동 + 벽/바닥 충돌
  for (let i = 0; i < n; i++) {
    const it = items[i];
    if (it.opacity < 1) it.opacity = Math.min(1, it.opacity + 0.055);
    if (it.settled) { it.rotation += it.angularVel; it.angularVel *= 0.80; continue; }

    it.vy += GRAVITY;
    it.vx *= 0.994;
    it.x  += it.vx;
    it.y  += it.vy;
    it.rotation   += it.angularVel;
    it.angularVel *= 0.975;

    const bounds = bottleInnerBounds(it.y);
    const r = it.radius;

    if (bounds) {
      if (it.x - r < bounds.left)  { it.x = bounds.left  + r; it.vx =  Math.abs(it.vx)*BOUNCE + 0.1; it.angularVel += 0.03; }
      if (it.x + r > bounds.right) { it.x = bounds.right - r; it.vx = -Math.abs(it.vx)*BOUNCE - 0.1; it.angularVel -= 0.03; }
    } else if (it.y < B.neckTopY) {
      it.x += (B.cx - it.x) * 0.05;
    }

    if (it.y + r > B.floorY) {
      it.y  = B.floorY - r;
      it.vy = -Math.abs(it.vy) * BOUNCE;
      it.vx *= FRICTION; it.angularVel *= FRICTION;
      if (Math.abs(it.vy) < 0.55 && Math.abs(it.vx) < 0.38) {
        if (++it.settleTimer > 10) { it.settled=true; it.vy=0; it.vx=0; }
      } else { it.settleTimer = 0; }
    }
  }

  // 아이템 간 충돌 — 겹침 완전 분리
  for (let i = 0; i < n; i++) {
    for (let j = i+1; j < n; j++) {
      const a = items[i], b = items[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const minD = (a.radius + b.radius) * 0.93;
      const dist = Math.sqrt(dx*dx + dy*dy);
      if (dist >= minD || dist < 0.001) continue;

      const overlap = minD - dist;
      const nx = dx/dist, ny = dy/dist;

      // 위치 분리: 정착한 쪽은 안 움직임
      const wA = a.settled ? 0 : 1;
      const wB = b.settled ? 0 : 1;
      const wT = wA + wB || 1;
      if (!a.settled) { a.x -= nx*overlap*(wB/wT); a.y -= ny*overlap*(wB/wT); }
      if (!b.settled) { b.x += nx*overlap*(wA/wT); b.y += ny*overlap*(wA/wT); }

      // 속도 임펄스
      const relVn = (b.vx-a.vx)*nx + (b.vy-a.vy)*ny;
      if (relVn > 0) continue;
      const imp = relVn * 0.40;
      if (!a.settled) { a.vx += imp*nx; a.vy += imp*ny; a.settleTimer=0; }
      if (!b.settled) { b.vx -= imp*nx; b.vy -= imp*ny; b.settleTimer=0; }
      if (a.settled && !b.settled) b.settleTimer += 3;
      if (b.settled && !a.settled) a.settleTimer += 3;
    }
  }

  bottleItemCountEl.textContent = bottleItems.length;
}

/* ══════════════════════════════════════════
   BOTTLE  PATH  (아름다운 약병 스타일)
══════════════════════════════════════════ */

function buildBottlePath(cx, floorY, bH, bW, shoulderH, neckH, neckW, lipH, lipW) {
  const p = new Path2D();
  const bodyH = bH * SHAPE.bodyHeightRatio;
  const bodyTopY     = floorY  - bodyH;
  const shoulderTopY = bodyTopY - shoulderH;
  const neckTopY     = shoulderTopY - neckH;
  const lipTopY      = neckTopY - lipH;
  const hw  = bW/2;
  const hnw = neckW/2;
  const hlw = lipW/2;

  // 입구
  p.moveTo(cx - hlw, lipTopY);
  p.lineTo(cx + hlw, lipTopY);
  p.lineTo(cx + hlw, neckTopY);

  // 넓은 목
  p.lineTo(cx + hnw, neckTopY);
  p.lineTo(cx + hnw, shoulderTopY);

  // 짧은 어깨
  p.bezierCurveTo(
    cx + hnw,             shoulderTopY + shoulderH*0.18,
    cx + hw*0.94,         bodyTopY     - shoulderH*0.08,
    cx + hw*0.96,         bodyTopY
  );

  // 몸통 오른쪽
  p.bezierCurveTo(
    cx + hw*1.01,  bodyTopY + bodyH*0.24,
    cx + hw*1.02,  floorY   - bodyH*0.12,
    cx + hw*0.92,  floorY
  );

  // 바닥
  p.bezierCurveTo(
    cx + hw*0.60,  floorY + bH*0.060,
    cx - hw*0.60,  floorY + bH*0.060,
    cx - hw*0.92,  floorY
  );

  // 몸통 왼쪽
  p.bezierCurveTo(
    cx - hw*1.02,  floorY   - bodyH*0.12,
    cx - hw*1.01,  bodyTopY + bodyH*0.24,
    cx - hw*0.96,  bodyTopY
  );

  // 어깨 왼쪽
  p.bezierCurveTo(
    cx - hw*0.94,         bodyTopY     - shoulderH*0.08,
    cx - hnw,             shoulderTopY + shoulderH*0.18,
    cx - hnw,             shoulderTopY
  );

  // 목 왼쪽 → 입구
  p.lineTo(cx - hnw, neckTopY);
  p.lineTo(cx - hlw, neckTopY);
  p.lineTo(cx - hlw, lipTopY);
  p.closePath();
  return p;
}

function getBottlePath() {
  return buildBottlePath(B.cx, B.floorY, B.totalH, B.bodyW,
    B.shoulderH, B.neckH, B.neckW, B.lipH, B.lipW);
}

/* 병 외관 효과 (path 위에) */
function applyBottleGlass(c, path, cx, hw, bodyTopY, floorY, totalH) {
  c.save();

  // 기본 채우기
  c.fillStyle = 'rgba(26,26,24,0.020)';
  c.fill(path);

  c.save();
  c.clip(path);

  // 왼쪽 하이라이트 스트라이프
  const hl1 = c.createLinearGradient(cx - hw*0.72, bodyTopY, cx - hw*0.44, floorY);
  hl1.addColorStop(0,   'rgba(255,255,255,0.00)');
  hl1.addColorStop(0.25,'rgba(255,255,255,0.09)');
  hl1.addColorStop(0.7, 'rgba(255,255,255,0.05)');
  hl1.addColorStop(1,   'rgba(255,255,255,0.00)');
  c.fillStyle = hl1;
  c.fillRect(cx - hw*0.80, bodyTopY - 40, hw*0.40, floorY - bodyTopY + 80);

  // 오른쪽 엣지 미세 반사
  const hl2 = c.createLinearGradient(cx + hw*0.78, bodyTopY, cx + hw*1.0, floorY);
  hl2.addColorStop(0,   'rgba(255,255,255,0.00)');
  hl2.addColorStop(0.5, 'rgba(255,255,255,0.05)');
  hl2.addColorStop(1,   'rgba(255,255,255,0.00)');
  c.fillStyle = hl2;
  c.fillRect(cx + hw*0.75, bodyTopY - 40, hw*0.30, floorY - bodyTopY + 80);

  c.restore();

  // 외곽선
  c.strokeStyle = 'rgba(26,26,24,0.17)';
  c.lineWidth   = 1.0;
  c.stroke(path);

  c.restore();
}

function drawBottle() {
  bottleCtx.clearRect(0, 0, W, H);
  const path = getBottlePath();

  // 1. 아이템 클리핑 렌더
  bottleCtx.save();
  bottleCtx.clip(path);
  for (const item of bottleItems) {
    bottleCtx.save();
    bottleCtx.globalAlpha = item.opacity * 0.76;
    bottleCtx.translate(item.x, item.y);
    bottleCtx.rotate(item.rotation);
    bottleCtx.beginPath();
    const fn = ITEM_SHAPES[item.type];
    if (fn) fn(bottleCtx, item.radius);
    bottleCtx.fillStyle = 'rgba(26,26,24,0.72)';
    bottleCtx.fill();
    bottleCtx.restore();
  }
  bottleCtx.restore();

  // 2. 유리 효과
  applyBottleGlass(bottleCtx, path, B.cx, B.bodyW/2, B.bodyTopY, B.floorY, B.totalH);
}

function bottleLoop() {
  bottleCtx.clearRect(0, 0, W, H);
  updateBottlePhysics();
  drawBottle();
  requestAnimationFrame(bottleLoop);
}

/* ══════════════════════════════════════════
   ARCHIVE  CELL  COMPOSITE
   병 실루엣 내부에 경로 + 병 스냅샷 합성
══════════════════════════════════════════ */

function drawCellComposite(canvasEl, trailData, itemsSnap, palette) {
  const c  = canvasEl.getContext('2d');
  const cw = canvasEl.width, ch = canvasEl.height;

  c.fillStyle = palette.archiveBg;
  c.fillRect(0, 0, cw, ch);

  const sc = (ch * 1.09) / B.totalH;
  const snapCx = cw * 0.5;
  const snapBaseY = ch * 0.92;

  const snapPath = buildBottlePath(
    snapCx, snapBaseY - B.totalH*0.05*sc /* floorY */,
    B.totalH*sc, B.bodyW*sc, B.shoulderH*sc, B.neckH*sc,
    B.neckW*sc, B.lipH*sc, B.lipW*sc
  );
  // floorY 재계산
  const snapFloorY    = snapBaseY - B.totalH*0.05*sc;
  const snapBodyH     = B.bodyH * sc;
  const snapBodyTopY  = snapFloorY - snapBodyH;
  const snapNeckTopY  = B.neckTopY * sc + (snapBaseY - B.baseY * sc);
  const innerLeft     = snapCx - B.bodyW * sc * 0.34;
  const innerRight    = snapCx + B.bodyW * sc * 0.34;
  const innerTop      = snapBodyTopY + snapBodyH * 0.10;
  const innerBottom   = snapFloorY - snapBodyH * 0.08;

  c.save();
  c.clip(snapPath);

  if (trailData && trailData.length) {
    const xs = trailData.map(p => p.x);
    const ys = trailData.map(p => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const trailW = Math.max(maxX - minX, 1);
    const trailH = Math.max(maxY - minY, 1);
    const availW = Math.max(innerRight - innerLeft, 1);
    const availH = Math.max(innerBottom - innerTop, 1);
    const fit = Math.min(availW / trailW, availH / trailH);
    const offsetX = innerLeft + (availW - trailW * fit) * 0.5;
    const offsetY = innerTop + (availH - trailH * fit) * 0.5;
    const mappedTrail = trailData.map(p => ({
      ...p,
      x: offsetX + (p.x - minX) * fit,
      y: offsetY + (p.y - minY) * fit,
    }));

    c.save();
    c.fillStyle = 'rgba(255,255,255,0.10)';
    c.fillRect(innerLeft - 6, snapNeckTopY, innerRight - innerLeft + 12, innerBottom - snapNeckTopY + 8);
    c.restore();

    drawDensityBlobOnCtx(c, mappedTrail, cw, ch, palette, cw, ch);
    drawDensityContours(c, mappedTrail, cw, ch, palette, cw, ch);
  }

  // 아이템 렌더 (좌표 스케일 변환)
  const scaleX = snapCx - B.cx * sc;   // translate offset
  const scaleY = snapBaseY - B.baseY * sc;

  if (itemsSnap && itemsSnap.length) {
    for (const item of itemsSnap) {
      c.save();
      c.globalAlpha = item.opacity * 0.52;
      c.translate(item.x * sc + scaleX, item.y * sc + scaleY);
      c.rotate(item.rotation);
      c.beginPath();
      const fn = ITEM_SHAPES[item.type];
      if (fn) fn(c, item.radius * sc);
      c.fillStyle = 'rgba(26,26,24,0.48)';
      c.fill();
      c.restore();
    }
  }
  c.restore();

  // 병 외관
  applyBottleGlass(c, snapPath, snapCx, B.bodyW*sc/2, snapBodyTopY, snapFloorY, B.totalH*sc);
}

/* ══════════════════════════════════════════
   PASTEL PALETTES
══════════════════════════════════════════ */

const PALETTES = [
  { name:'rose-lilac',       liveBg:'#f6f2f5', archiveBg:'#f7f1f5', popupBg:'#f5eef3', lineBg:'#f3efef', lineStroke:'rgba(85,74,92,0.62)',   inner:[92,63,126],  mid:[191,132,186], outer:[235,208,234] },
  { name:'mint-sage',        liveBg:'#f2f6f1', archiveBg:'#f1f7f2', popupBg:'#edf5ef', lineBg:'#eef3ed', lineStroke:'rgba(64,88,70,0.62)',    inner:[66,107,75],  mid:[142,193,144], outer:[216,236,220] },
  { name:'sky-lavender',     liveBg:'#f2f5f8', archiveBg:'#f1f5f8', popupBg:'#eef3f8', lineBg:'#edf1f5', lineStroke:'rgba(72,91,120,0.62)',   inner:[73,107,143], mid:[135,177,214], outer:[214,229,243] },
  { name:'peach-cream',      liveBg:'#f8f4ef', archiveBg:'#f8f2ee', popupBg:'#f7efe9', lineBg:'#f3efe9', lineStroke:'rgba(108,82,66,0.62)',   inner:[132,89,69],  mid:[214,155,123], outer:[241,223,205] },
  { name:'butter-pistachio', liveBg:'#f7f7ef', archiveBg:'#f6f7ee', popupBg:'#f3f6ec', lineBg:'#f1f3ea', lineStroke:'rgba(91,96,61,0.62)',    inner:[113,110,57], mid:[171,193,115], outer:[228,236,204] },
  { name:'violet-mist',      liveBg:'#f5f2f8', archiveBg:'#f4f1f8', popupBg:'#f2eef8', lineBg:'#f0edf4', lineStroke:'rgba(84,74,121,0.62)',   inner:[88,75,142],  mid:[164,145,220], outer:[224,216,242] },
];

function randomItem(arr) { return arr[Math.floor(Math.random()*arr.length)]; }
let currentPalette = randomItem(PALETTES);
function getNextPalette() { let p=randomItem(PALETTES); while(p.name===currentPalette.name) p=randomItem(PALETTES); return p; }
function applyPalette(palette) {
  currentPalette = palette;
  document.documentElement.style.setProperty('--bg', palette.liveBg);
  document.documentElement.style.setProperty('--overlay-bg', palette.archiveBg);
  document.documentElement.style.setProperty('--popup-backdrop', hexToRgba(palette.liveBg, 0.88));
  paintBaseBackground();
}

/* ══════════════════════════════════════════
   CONFIG
══════════════════════════════════════════ */

const CONFIG = {
  trailLength:140, liveFadeAlpha:0.026, liveBaseRadius:30,
  liveDwellRadiusBoost:6.2, liveBaseAlpha:0.0075, liveDwellAlphaBoost:0.0038,
  liveMaxAlpha:0.034, liveRecentPoints:240, idleSampleInterval:16,
  spawnSpeedThreshold:4, spawnRateBase:0.010, spawnRateFast:0.055,
  spawnSpeedFast:28, burstCooldown:18,
};

/* ══════════════════════════════════════════
   RESIZE / TIMER
══════════════════════════════════════════ */

function resize() {
  W = canvas.width = window.innerWidth;
  H = canvas.height = window.innerHeight;
  bottleCanvas.width = W; bottleCanvas.height = H;
  computeBottleGeometry();
  paintBaseBackground();
}

function formatTime(sec) {
  return `${String(Math.floor(sec/60)).padStart(2,'0')}:${String(sec%60).padStart(2,'0')}`;
}

function updateTimer() { timeEl.textContent = formatTime(Math.floor((Date.now()-startTime)/1000)); }
function paintBaseBackground() { ctx.clearRect(0,0,W,H); ctx.fillStyle=currentPalette.liveBg; ctx.fillRect(0,0,W,H); }

/* ══════════════════════════════════════════
   LIVE  TRAIL
══════════════════════════════════════════ */

function drawLiveBackgroundFade() { ctx.fillStyle=hexToRgba(currentPalette.liveBg,CONFIG.liveFadeAlpha); ctx.fillRect(0,0,W,H); }

function drawLiveTrailLine(points) {
  if (points.length < 2) return;
  for (let i=1;i<points.length;i++) {
    const t=i/points.length;
    ctx.beginPath();
    ctx.moveTo(points[i-1].x,points[i-1].y);
    ctx.lineTo(points[i].x,points[i].y);
    ctx.strokeStyle=`rgba(${currentPalette.inner[0]},${currentPalette.inner[1]},${currentPalette.inner[2]},${t*0.012})`;
    ctx.lineWidth=0.6; ctx.lineCap='round'; ctx.stroke();
  }
}

function drawLiveBlobPoint(p) {
  const dwell=Math.min((p.dt||16)/16,7);
  const radius=CONFIG.liveBaseRadius+dwell*CONFIG.liveDwellRadiusBoost;
  const alpha=Math.min(CONFIG.liveBaseAlpha+dwell*CONFIG.liveDwellAlphaBoost,CONFIG.liveMaxAlpha);
  const g=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,radius);
  g.addColorStop(0,`rgba(${currentPalette.inner[0]},${currentPalette.inner[1]},${currentPalette.inner[2]},${alpha})`);
  g.addColorStop(0.38,`rgba(${currentPalette.mid[0]},${currentPalette.mid[1]},${currentPalette.mid[2]},${alpha*0.56})`);
  g.addColorStop(0.72,`rgba(${currentPalette.outer[0]},${currentPalette.outer[1]},${currentPalette.outer[2]},${alpha*0.2})`);
  g.addColorStop(1,`rgba(${currentPalette.outer[0]},${currentPalette.outer[1]},${currentPalette.outer[2]},0)`);
  ctx.beginPath(); ctx.fillStyle=g; ctx.arc(p.x,p.y,radius,0,Math.PI*2); ctx.fill();
}

function drawLiveBlob() {
  if (!allTrail.length) return;
  const recent=allTrail.slice(-CONFIG.liveRecentPoints);
  for (const p of recent) drawLiveBlobPoint(p);
  drawLiveTrailLine(recent);
}

function animate() { drawLiveBackgroundFade(); drawLiveBlob(); requestAnimationFrame(animate); }

/* ══════════════════════════════════════════
   GRID / ARCHIVE
══════════════════════════════════════════ */

function initGrid() {
  for (let i=0;i<TOTAL_CELLS_INITIAL;i++) {
    const cell=document.createElement('div');
    cell.className='cell empty';
    cell.innerHTML=`<span class="cell-num">${String(i+1).padStart(3,'0')}</span>`;
    grid.appendChild(cell);
  }
}

function addMoreCells() {
  const cur=grid.querySelectorAll('.cell').length;
  for (let i=cur;i<cur+16;i++) {
    const cell=document.createElement('div');
    cell.className='cell empty';
    cell.innerHTML=`<span class="cell-num">${String(i+1).padStart(3,'0')}</span>`;
    grid.appendChild(cell);
  }
}

function addToGrid(trailData, duration, palette, itemsSnap) {
  let emptyCells=grid.querySelectorAll('.cell.empty');
  if (!emptyCells.length) { addMoreCells(); emptyCells=grid.querySelectorAll('.cell.empty'); }
  const cell=emptyCells[0];
  cell.classList.remove('empty'); cell.classList.add('filled','new');
  const mc=document.createElement('canvas');
  mc.width=180; mc.height=180;
  cell.appendChild(mc);
  drawCellComposite(mc, trailData, itemsSnap, palette);
  totalCount++;
  const rec={idx:totalCount, trail:trailData, duration, palette, items:itemsSnap};
  records.push(rec);
  latestRecord = rec;
  cell.addEventListener('click', ()=>openPopup(rec));
  cell.addEventListener('animationend', ()=>cell.classList.remove('new'), {once:true});
  document.getElementById('count').textContent=totalCount;
  document.getElementById('count2').textContent=totalCount;
  document.getElementById('total-count').textContent=totalCount;
}

/* ══════════════════════════════════════════
   COLLECT / RESET
══════════════════════════════════════════ */

function collect() {
  const duration=Math.floor((Date.now()-startTime)/1000);
  const trailCopy=[...allTrail];
  if (!trailCopy.length) return;
  const itemsSnap=bottleItems.map(it=>({...it}));
  const pal=currentPalette;
  btnWrap.classList.remove('visible');
  document.getElementById('overlay-stat').textContent=
    `${formatTime(duration)} 동안 ${trailCopy.length}개의 좌표가 기록되었습니다`;
  overlay.classList.add('visible');
  overlay.scrollTop=0;
  document.body.style.overflow='hidden';
  addToGrid(trailCopy, duration, pal, itemsSnap);
}

function resetAndReturn() {
  overlay.classList.remove('visible'); closePopup();
  allTrail=[]; trail=[]; hasMoved=false;
  startTime=Date.now(); lastMoveTime=Date.now();
  mouse.active=false; mouse.x=mouse.y=-1000;
  coordsEl.innerHTML='x:— &nbsp;y:—'; timeEl.textContent='00:00';
  btnWrap.classList.remove('visible');
  bottleItems=[]; bottleItemCountEl.textContent='0';
  applyPalette(getNextPalette());
  document.body.style.overflow='hidden';
}

function openLatestRecord() {
  if (!latestRecord) return;
  openPopup(latestRecord);
}

/* ══════════════════════════════════════════
   POPUP
══════════════════════════════════════════ */

function openPopup(rec) {
  currentPopupRecord=rec;
  popupHoverType = null;
  popupHoverPoint = null;
  lastScrolledPopupType = null;
  document.getElementById('popup-num').textContent=`RECORD — ${String(rec.idx).padStart(3,'0')}`;
  document.getElementById('popup-id').textContent=String(rec.idx).padStart(3,'0');
  document.getElementById('popup-duration').textContent=formatTime(rec.duration);
  document.getElementById('popup-coords-count').textContent=rec.trail.length.toLocaleString();
  popup.classList.add('visible');
  sizePopupCanvas();
  renderPopupItems(rec.items || []);
  setPopupView(currentPopupView,false);
}
function closePopup() {
  popup.classList.remove('visible');
  currentPopupRecord=null;
  popupHoverType = null;
  popupHoverPoint = null;
  popupItemRowsByType = new Map();
  lastScrolledPopupType = null;
}
function setPopupView(view, shouldRedraw=true) {
  currentPopupView=view;
  popupViewButtons.forEach(btn=>btn.classList.toggle('active',btn.dataset.view===view));
  if (!shouldRedraw||!currentPopupRecord) { renderPopupCanvas(); return; }
  renderPopupCanvas();
}
function renderPopupCanvas() {
  if (!currentPopupRecord) return;
  const palette=currentPopupRecord.palette||currentPalette;
  if (currentPopupView==='line') drawLineTrail(popupCanvas,currentPopupRecord.trail,{bg:palette.lineBg,stroke:palette.lineStroke});
  else drawDensityBlob(popupCanvas,currentPopupRecord.trail,{bg:palette.popupBg,palette});
  drawPopupHoverMarker(popupCanvas, popupHoverPoint, currentPopupView === 'line' ? palette.lineStroke : null);
}

function sizePopupCanvas() {
  const wrap = popupCanvas.parentElement;
  if (!wrap) return;
  const size = Math.max(240, Math.floor(wrap.clientWidth));
  popupCanvas.width = size;
  popupCanvas.height = size;
}

function buildItemSummary(items = []) {
  const grouped = new Map();
  for (const item of items) {
    const existing = grouped.get(item.type);
    if (existing) {
      existing.count += 1;
    } else {
      grouped.set(item.type, {
        type: item.type,
        count: 1,
      });
    }
  }
  return Array.from(grouped.values()).sort((a, b) => a.type.localeCompare(b.type, 'ko'));
}

function drawItemIcon(canvasEl, type) {
  const iconCtx = canvasEl.getContext('2d');
  const size = canvasEl.width;
  iconCtx.clearRect(0, 0, size, size);
  iconCtx.translate(size / 2, size / 2);
  iconCtx.beginPath();
  const fn = ITEM_SHAPES[type];
  if (fn) fn(iconCtx, size * 0.23);
  iconCtx.fillStyle = 'rgba(26,26,24,0.76)';
  iconCtx.fill();
  iconCtx.setTransform(1, 0, 0, 1, 0, 0);
}

function renderPopupItems(items = []) {
  const summary = buildItemSummary(items);
  popupItemsCount.textContent = `${summary.length}종`;
  popupItemsList.innerHTML = '';
  popupItemRowsByType = new Map();

  if (!summary.length) {
    const empty = document.createElement('div');
    empty.className = 'popup-item-empty';
    empty.textContent = '아직 병 안에 모인 물건이 없습니다.';
    popupItemsList.appendChild(empty);
    return;
  }

  for (const entry of summary) {
    const meta = ITEM_LABELS[entry.type] || { name: entry.type, note: '움직임이 기록됨' };
    const row = document.createElement('div');
    row.className = 'popup-item-row';
    row.dataset.itemType = entry.type;

    const icon = document.createElement('canvas');
    icon.className = 'popup-item-icon';
    icon.width = 34;
    icon.height = 34;

    const body = document.createElement('div');
    body.className = 'popup-item-body';

    const top = document.createElement('div');
    top.className = 'popup-item-top';

    const name = document.createElement('div');
    name.className = 'popup-item-name';
    name.textContent = meta.name;

    const count = document.createElement('div');
    count.className = 'popup-item-count';
    count.textContent = `${entry.count}개`;

    const shape = document.createElement('div');
    shape.className = 'popup-item-shape';
    shape.textContent = `${meta.name}: ${meta.note}`;

    top.append(name, count);
    body.append(top, shape);
    row.append(icon, body);
    popupItemsList.appendChild(row);
    popupItemRowsByType.set(entry.type, row);
    drawItemIcon(icon, entry.type);
  }

  updatePopupItemHighlight();
}

/* ══════════════════════════════════════════
   DRAW  HELPERS
══════════════════════════════════════════ */

function drawLineTrail(canvasEl, trailData, options={}) {
  const lc=canvasEl.getContext('2d'); const w=canvasEl.width,h=canvasEl.height;
  lc.clearRect(0,0,w,h); lc.fillStyle=options.bg||currentPalette.lineBg; lc.fillRect(0,0,w,h);
  if (!trailData||trailData.length<2) return;
  const sx=w/window.innerWidth, sy=h/window.innerHeight;
  for (let i=1;i<trailData.length;i++) {
    const t=i/trailData.length;
    lc.beginPath(); lc.moveTo(trailData[i-1].x*sx,trailData[i-1].y*sy);
    lc.lineTo(trailData[i].x*sx,trailData[i].y*sy);
    lc.strokeStyle=options.stroke||`rgba(60,60,60,${t*0.55})`; lc.lineWidth=1.05; lc.lineCap='round'; lc.stroke();
  }
}

function drawDensityBlob(canvasEl, trailData, options={}) {
  const dc=canvasEl.getContext('2d'); const w=canvasEl.width,h=canvasEl.height;
  dc.clearRect(0,0,w,h); dc.fillStyle=options.bg||currentPalette.archiveBg; dc.fillRect(0,0,w,h);
  if (!trailData||!trailData.length) return;
  const palette=options.palette||currentPalette;
  drawDensityBlobOnCtx(dc,trailData,w,h,palette,window.innerWidth,window.innerHeight);
  drawDensityContours(dc,trailData,w,h,palette,window.innerWidth,window.innerHeight);
}

function drawPopupHoverMarker(canvasEl, point, strokeStyle) {
  if (!point) return;
  const c = canvasEl.getContext('2d');
  c.save();
  c.beginPath();
  c.arc(point.x, point.y, 6, 0, Math.PI * 2);
  c.fillStyle = 'rgba(255,255,255,0.92)';
  c.fill();
  c.lineWidth = 1.2;
  c.strokeStyle = strokeStyle || 'rgba(26,26,24,0.62)';
  c.stroke();
  c.restore();
}

function updatePopupItemHighlight() {
  for (const [type, row] of popupItemRowsByType.entries()) {
    row.classList.toggle('active', type === popupHoverType);
  }
  if (popupHoverType && popupHoverType !== lastScrolledPopupType) {
    const activeRow = popupItemRowsByType.get(popupHoverType);
    if (activeRow) {
      activeRow.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      lastScrolledPopupType = popupHoverType;
    }
  }
  if (!popupHoverType) lastScrolledPopupType = null;
}

function findNearestPopupTrailPoint(rec, clientX, clientY) {
  if (!rec?.trail?.length) return null;
  const rect = popupCanvas.getBoundingClientRect();
  const localX = (clientX - rect.left) * (popupCanvas.width / rect.width);
  const localY = (clientY - rect.top) * (popupCanvas.height / rect.height);
  const sx = popupCanvas.width / window.innerWidth;
  const sy = popupCanvas.height / window.innerHeight;
  let best = null;

  for (const point of rec.trail) {
    const x = point.x * sx;
    const y = point.y * sy;
    const dx = localX - x;
    const dy = localY - y;
    const distSq = dx * dx + dy * dy;
    if (!best || distSq < best.distSq) best = { point, x, y, distSq };
  }

  if (!best) return null;
  const maxDist = currentPopupView === 'line' ? 16 : 28;
  return best.distSq <= maxDist * maxDist ? best : null;
}

function findHoveredItemType(rec, pointTime) {
  if (!rec?.items?.length) return null;
  let best = null;
  for (const item of rec.items) {
    const delta = Math.abs((item.collectedAtMs ?? 0) - pointTime);
    if (!best || delta < best.delta) best = { type: item.type, delta };
  }
  if (!best) return null;
  const durationMs = Math.max((rec.duration || 0) * 1000, 1000);
  const avgGap = durationMs / Math.max(rec.items.length, 1);
  const maxDelta = Math.max(900, Math.min(3500, avgGap * 1.4));
  return best.delta <= maxDelta ? best.type : null;
}

function handlePopupCanvasHover(event) {
  if (!currentPopupRecord) return;
  const nearest = findNearestPopupTrailPoint(currentPopupRecord, event.clientX, event.clientY);
  if (!nearest) {
    if (popupHoverType || popupHoverPoint) {
      popupHoverType = null;
      popupHoverPoint = null;
      updatePopupItemHighlight();
      renderPopupCanvas();
    }
    return;
  }

  popupHoverType = findHoveredItemType(currentPopupRecord, nearest.point.t);
  popupHoverPoint = popupHoverType ? { x: nearest.x, y: nearest.y } : null;
  updatePopupItemHighlight();
  renderPopupCanvas();
}

function clearPopupCanvasHover() {
  if (!popupHoverType && !popupHoverPoint) return;
  popupHoverType = null;
  popupHoverPoint = null;
  updatePopupItemHighlight();
  renderPopupCanvas();
}

function drawDensityBlobOnCtx(dc, trailData, w, h, palette, srcW, srcH) {
  const sx=w/srcW, sy=h/srcH;
  for (const p of trailData) {
    const dwell=Math.min((p.dt||16)/16,7);
    const radius=13+dwell*10.5;
    const alpha=Math.min(0.02+dwell*0.011,0.1);
    const x=p.x*sx, y=p.y*sy;
    const g=dc.createRadialGradient(x,y,0,x,y,radius);
    g.addColorStop(0,`rgba(${palette.inner[0]},${palette.inner[1]},${palette.inner[2]},${alpha})`);
    g.addColorStop(0.44,`rgba(${palette.mid[0]},${palette.mid[1]},${palette.mid[2]},${alpha*0.62})`);
    g.addColorStop(1,`rgba(${palette.outer[0]},${palette.outer[1]},${palette.outer[2]},0)`);
    dc.beginPath(); dc.fillStyle=g; dc.arc(x,y,radius,0,Math.PI*2); dc.fill();
  }
}

function drawDensityContours(dc, trailData, w, h, palette, srcW = window.innerWidth, srcH = window.innerHeight) {
  if (!trailData||trailData.length<3) return;
  const sx=w/srcW, sy=h/srcH;
  const sampled=trailData.filter((_,i)=>i%10===0);
  if (sampled.length<3) return;
  for (let ring=0;ring<4;ring++) {
    const spread=8+ring*6, alpha=0.028-ring*0.005;
    dc.beginPath();
    sampled.forEach((p,idx)=>{
      const x=p.x*sx+Math.sin(idx*0.8)*spread, y=p.y*sy+Math.cos(idx*0.8)*spread;
      idx===0?dc.moveTo(x,y):dc.lineTo(x,y);
    });
    dc.closePath();
    dc.strokeStyle=`rgba(${palette.inner[0]},${palette.inner[1]},${palette.inner[2]},${Math.max(alpha,0.006)})`;
    dc.lineWidth=0.7; dc.stroke();
  }
}

function hexToRgba(hex, alpha) {
  const n=parseInt(hex.replace('#',''),16);
  return `rgba(${(n>>16)&255},${(n>>8)&255},${n&255},${alpha})`;
}

/* ══════════════════════════════════════════
   RECORDING  +  SPAWN
══════════════════════════════════════════ */

function pushTrailPoint(x,y,dt,now) {
  const pt={x,y,t:now-startTime,dt:Math.min(dt,120)};
  trail.push(pt); if(trail.length>CONFIG.trailLength) trail.shift();
  allTrail.push(pt);
}

window.addEventListener('mousemove',(e)=>{
  const now=Date.now(), dt=now-lastMoveTime; lastMoveTime=now;
  prevMouseX=mouse.x; prevMouseY=mouse.y;
  mouse.x=e.clientX; mouse.y=e.clientY; mouse.active=true;
  cursor.style.left=`${e.clientX}px`; cursor.style.top=`${e.clientY}px`;
  coordsEl.innerHTML=`x:${e.clientX} &nbsp;y:${e.clientY}`;
  if (prevMouseX>-999&&dt>0) {
    mouseVX=e.clientX-prevMouseX; mouseVY=e.clientY-prevMouseY;
    mouseSpeed=Math.sqrt(mouseVX*mouseVX+mouseVY*mouseVY)/(dt/16);
  }
  pushTrailPoint(e.clientX,e.clientY,dt,now);
  if (!overlay.classList.contains('visible')) trySpawnItem();
  if (!hasMoved) { hasMoved=true; setTimeout(()=>btnWrap.classList.add('visible'),1000); }
});

function trySpawnItem() {
  if (spawnCooldown>0){spawnCooldown--;return;}
  if (mouseSpeed<CONFIG.spawnSpeedThreshold) return;
  const t=Math.min((mouseSpeed-CONFIG.spawnSpeedThreshold)/(CONFIG.spawnSpeedFast-CONFIG.spawnSpeedThreshold),1);
  const sp=CONFIG.spawnRateBase+t*(CONFIG.spawnRateFast-CONFIG.spawnRateBase);
  if (Math.random()<sp) {
    spawnItem(mouseSpeed);
    if (mouseSpeed>CONFIG.spawnSpeedFast*0.7) spawnCooldown=Math.floor(CONFIG.burstCooldown*(1-t*0.5));
  }
}

window.addEventListener('mouseleave',()=>{mouse.active=false;mouseSpeed=0;});

function sampleMousePosition() {
  if (mouse.active) pushTrailPoint(mouse.x,mouse.y,CONFIG.idleSampleInterval,Date.now());
  requestAnimationFrame(sampleMousePosition);
}

/* ══════════════════════════════════════════
   EVENTS
══════════════════════════════════════════ */

collectBtn.addEventListener('click', collect);
returnBtn.addEventListener('click', resetAndReturn);
viewLatestBtn.addEventListener('click', openLatestRecord);
moreBtn.addEventListener('click', addMoreCells);
popupClose.addEventListener('click', closePopup);
popupBackdrop.addEventListener('click', closePopup);
popupViewButtons.forEach(btn=>btn.addEventListener('click',()=>setPopupView(btn.dataset.view,true)));
popupCanvas.addEventListener('mousemove', handlePopupCanvasHover);
popupCanvas.addEventListener('mouseleave', clearPopupCanvasHover);
window.addEventListener('resize',()=>{
  resize();
  if (popup.classList.contains('visible')&&currentPopupRecord) {
    sizePopupCanvas();
    renderPopupCanvas();
  }
});

/* ══════════════════════════════════════════
   INIT
══════════════════════════════════════════ */

setInterval(updateTimer,1000);
resize(); initGrid(); animate(); bottleLoop(); sampleMousePosition(); updateTimer();
applyPalette(currentPalette);
console.log(`Session palette: ${currentPalette.name}`);
