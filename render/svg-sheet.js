// =============================================================================
// render/svg-sheet.js — RC Plan Pro v10.65 SVG Sheet Studio, Rebar Tables & ปร.4/ปร.5
// Extracted (move-only) from RC_Plan_Pro_v10.65-mozvmd.html
// Includes: Bar Bending Studio (2D/3D BBS), Footing Detail SVG,
//   1D Rebar Cutting Stock, SVG Sheet Layout Studio (A3L Composer + Drag/Drop),
//   and ปร.4 / ปร.5 Cost Estimation & Report Engine
// Classic <script src="render/svg-sheet.js"> (compatible with file:// protocol)
// =============================================================================

// --- สตูดิโอดัดเหล็กเสริม 2 มิติ & 3 มิติ (Interactive Bar Bending Studio — Typical Assembly Templates + Host Concrete + 3D Position & Offset Properties) ---
let barStudioTemplate = 'beam'; // 'footing' | 'column' | 'beam' | 'slab'
let barStudioList = [];
let barStudioSelectedIdx = 0;
let barStudioShowHost = true;
let barStudioShowAll3D = true;
let barStudioRotZ = -0.62;
let barStudioRotX = 0.45;
let barStudioZoom = 1.0;

const BAR_TEMPLATE_HOSTS = {
  footing: { label: '🧱 ฐานราก + ตอม่อ (Footing)', w: 1200, l: 1200, h: 450, colW: 250, colH: 750, desc: 'ชุดเหล็กตะแกรงล่าง X/Y งอฉาก 90° + เหล็กแกนตอม่อ + ปลอกตอม่อ' },
  column:  { label: '🏛️ เสา คสล. (Column)', w: 250, l: 250, h: 3200, colW: 250, colH: 3200, desc: 'ชุดเหล็กยืนแกนเสา 4–8 เส้น + ปลอกเสารัดรอบ + เขตทาบ/ปลอกถี่หัว-ท้ายเสา' },
  beam:    { label: '📏 คาน คสล. (Beam)', w: 250, l: 4200, h: 450, colW: 250, colH: 450, desc: 'ชุดเหล็กบน + เหล็กล่าง + เหล็กเสริมพิเศษหัวเสา L/4 + ปลอกคานครบชุด' },
  slab:    { label: '⬜ พื้น คสล. (Slab)', w: 3500, l: 4000, h: 120, colW: 0, colH: 0, desc: 'ชุดตะแกรงเหล็กล่าง 2 ทิศทาง (แกน X / แกน Y) + เหล็กเสริมบนหัวคาน' }
};

const BAR_SHAPE_DEFS = {
  '00': { code: '00', name: '00 — เหล็กเส้นตรง (Straight Bar)', aLbl: 'ความยาว L (mm)', bLbl: 'ระยะเสริม (mm)', cLbl: 'ระยะปลาย (mm)', hasB: false, hasC: false },
  '11': { code: '11', name: '11 — งอฉากปลายเดียว 90° (L-Bar)', aLbl: 'ขาตรง A (mm)', bLbl: 'ขางอ B (mm)', cLbl: 'รัศมีดัด (mm)', hasB: true, hasC: false },
  '21': { code: '21', name: '21 — งอฉาก 2 ปลาย 90° (U-Bar)', aLbl: 'ฐานยาว A (mm)', bLbl: 'ขางอ 2 ข้าง B (mm)', cLbl: 'ระยะเผื่อ (mm)', hasB: true, hasC: false },
  '41': { code: '41', name: '41 — เหล็กหนวดกุ้ง/รูปหมวก (Top-Hat)', aLbl: 'ช่วงกลาง A (mm)', bLbl: 'ความลึกงอ B (mm)', cLbl: 'ปีกยื่น C (mm)', hasB: true, hasC: true },
  '51': { code: '51', name: '51 — ปลอกสี่เหลี่ยม (Closed Stirrup)', aLbl: 'กว้าง A (mm)', bLbl: 'ลึก B (mm)', cLbl: 'ขอ C (mm)', hasB: true, hasC: true }
};

function buildBarTemplateItems(tplKey) {
  if (tplKey === 'footing') {
    const fSample = footings[0] || { tag: 'F1', w: 1.20, l: 1.20, d: 0.45, botBar: 'DB12', botSpace: 0.15 };
    const { w, l, d } = getFootingDims(fSample);
    const wMm = Math.round(w * 1000), lMm = Math.round(l * 1000), dMm = Math.round(d * 1000);
    const sp = Math.round((parseFloat(fSample.botSpace) || 0.15) * 1000);
    const nx = Math.max(4, Math.floor((lMm - 150) / sp) + 1);
    const ny = Math.max(4, Math.floor((wMm - 150) / sp) + 1);
    BAR_TEMPLATE_HOSTS.footing.w = wMm;
    BAR_TEMPLATE_HOSTS.footing.l = lMm;
    BAR_TEMPLATE_HOSTS.footing.h = dMm;
    return [
      { mark: `${fSample.tag}-BX`, desc: 'ตะแกรงล่างแกน X (งอฉาก 90°)', shape: '21', grade: 'SD40', diaMm: BAR_DIA_MM[fSample.botBar] || 12, A: wMm - 150, B: Math.min(250, dMm - 120), C: 0, qty: nx, spacingMm: sp, orient: 'bot_x', posX: 0, posY: 0, posZ: -dMm / 2 + 75, layer: 1 },
      { mark: `${fSample.tag}-BY`, desc: 'ตะแกรงล่างแกน Y (วางซ้อนชั้น 2)', shape: '21', grade: 'SD40', diaMm: BAR_DIA_MM[fSample.botBar] || 12, A: lMm - 150, B: Math.min(250, dMm - 135), C: 0, qty: ny, spacingMm: sp, orient: 'bot_y', posX: 0, posY: 0, posZ: -dMm / 2 + 90, layer: 2 },
      { mark: 'PC1-M1', desc: 'เหล็กยืนตอม่อ (งอตีนเป็ดก้นฐาน)', shape: '11', grade: 'SD40', diaMm: 16, A: dMm + 680, B: 200, C: 0, qty: 4, spacingMm: 170, orient: 'vert_col', posX: 0, posY: 0, posZ: -dMm / 2 + 105, layer: 1 },
      { mark: 'PC1-T1', desc: 'ปลอกตอม่อ (งอขอ 135°)', shape: '51', grade: 'SR24', diaMm: 6, A: 190, B: 190, C: 60, qty: 6, spacingMm: 150, orient: 'stirrup_h', posX: 0, posY: 0, posZ: -dMm / 2 + 160, layer: 1 }
    ];
  }

  if (tplKey === 'column') {
    const cSample = columns.find(c => c.floor >= 1) || columns[0] || { tag: 'C1', w: 0.25, l: 0.25, h: 3.20, mainBar: '4-DB16', tieBar: 'RB6@0.15' };
    const { w, l, h } = getColDims(cSample);
    const wMm = Math.round(w * 1000), lMm = Math.round(l * 1000), hMm = Math.round(h * 1000);
    const [mNStr, mDia] = (cSample.mainBar || '4-DB16').split('-');
    const mN = parseInt(mNStr, 10) || 4;
    const [tDia, tSpStr] = (cSample.tieBar || 'RB6@0.15').split('@');
    const tSp = Math.round((parseFloat(tSpStr) || 0.15) * 1000);
    BAR_TEMPLATE_HOSTS.column.w = wMm;
    BAR_TEMPLATE_HOSTS.column.l = lMm;
    BAR_TEMPLATE_HOSTS.column.h = hMm;
    return [
      { mark: `${cSample.tag}-M1`, desc: 'เหล็กยืนแกนเสา (ลากเต็มความสูง + ระยะทาบ)', shape: '00', grade: 'SD40', diaMm: BAR_DIA_MM[mDia] || 16, A: hMm + 600, B: 0, C: 0, qty: mN, spacingMm: Math.max(80, wMm - 70), orient: 'vert_col', posX: 0, posY: 0, posZ: -hMm / 2, layer: 1 },
      { mark: `${cSample.tag}-T1`, desc: 'ปลอกเสาสี่เหลี่ยม (งอขอ 135°)', shape: '51', grade: tDia.startsWith('RB') ? 'SR24' : 'SD40', diaMm: BAR_DIA_MM[tDia] || 6, A: Math.max(100, wMm - 60), B: Math.max(100, lMm - 60), C: 60, qty: Math.min(24, Math.floor(hMm / tSp) + 1), spacingMm: tSp, orient: 'stirrup_h', posX: 0, posY: 0, posZ: -hMm / 2 + 50, layer: 1 }
    ];
  }

  if (tplKey === 'slab') {
    const sSample = slabs.find(s => s.mode !== 'roof') || { tag: 'S1', w: 3.50, h: 4.00, thick: 0.12, mainBar: 'DB10@0.20', tempBar: 'RB9@0.20' };
    const wMm = Math.round((sSample.w || 3.50) * 1000), lMm = Math.round((sSample.h || 4.00) * 1000), tMm = Math.round((sSample.thick || 0.12) * 1000);
    const [mDia, mSpStr] = (sSample.mainBar || 'DB10@0.20').split('@');
    const mSp = Math.round((parseFloat(mSpStr) || 0.20) * 1000);
    const [tDia, tSpStr] = (sSample.tempBar || 'RB9@0.20').split('@');
    const tSp = Math.round((parseFloat(tSpStr) || 0.20) * 1000);
    BAR_TEMPLATE_HOSTS.slab.w = wMm;
    BAR_TEMPLATE_HOSTS.slab.l = lMm;
    BAR_TEMPLATE_HOSTS.slab.h = tMm;
    return [
      { mark: `${sSample.tag}-BX`, desc: 'ตะแกรงล่างช่วงสั้น X (Main Bar)', shape: '00', grade: 'SD40', diaMm: BAR_DIA_MM[mDia] || 10, A: wMm - 60, B: 0, C: 0, qty: Math.min(24, Math.floor(lMm / mSp) + 1), spacingMm: mSp, orient: 'bot_x', posX: 0, posY: 0, posZ: -tMm / 2 + 25, layer: 1 },
      { mark: `${sSample.tag}-BY`, desc: 'ตะแกรงล่างช่วงยาว Y (Temp Bar)', shape: '00', grade: tDia.startsWith('RB') ? 'SR24' : 'SD40', diaMm: BAR_DIA_MM[tDia] || 9, A: lMm - 60, B: 0, C: 0, qty: Math.min(24, Math.floor(wMm / tSp) + 1), spacingMm: tSp, orient: 'bot_y', posX: 0, posY: 0, posZ: -tMm / 2 + 36, layer: 2 },
      { mark: `${sSample.tag}-TX`, desc: 'เหล็กเสริมบนหัวคาน L/4 (Top Bar)', shape: '11', grade: 'SD40', diaMm: BAR_DIA_MM[mDia] || 10, A: Math.round(wMm * 0.28), B: Math.max(50, tMm - 45), C: 0, qty: Math.min(20, Math.floor(lMm / mSp) + 1), spacingMm: mSp, orient: 'top_x', posX: -wMm / 2 + Math.round(wMm * 0.14), posY: 0, posZ: tMm / 2 - 25, layer: 1 }
    ];
  }

  // Default: 'beam'
  const bSample = beams[0] || { tag: 'B1', size: '0.25x0.45', length: 4.2, topBar: '2-DB16', botBar: '3-DB16', stirrup: 'RB6@0.15' };
  const [bw, bd] = bSample.size.split('x').map(Number);
  const bDet = computeBeamRebarDetail(bSample);
  const bwMm = Math.round((bw || 0.25) * 1000), bdMm = Math.round((bd || 0.45) * 1000);
  const Lmm = Math.round((bSample.length || 4.2) * 1000);
  const aStir = Math.max(100, bwMm - 60);
  const bStir = Math.max(150, bdMm - 60);
  BAR_TEMPLATE_HOSTS.beam.w = bwMm;
  BAR_TEMPLATE_HOSTS.beam.l = Lmm;
  BAR_TEMPLATE_HOSTS.beam.h = bdMm;

  return [
    { mark: `${bSample.tag}-S1`, desc: 'ปลอกคานสี่เหลี่ยม (งอขอ 135°)', shape: '51', grade: bDet.sDia.startsWith('RB') ? 'SR24' : 'SD40', diaMm: BAR_DIA_MM[bDet.sDia] || 6, A: aStir, B: bStir, C: 60, qty: Math.min(28, bDet.stirrupCount || 22), spacingMm: Math.round((bDet.sSpace || 0.15) * 1000), orient: 'stirrup', posX: 0, posY: 0, posZ: 0, layer: 1 },
    { mark: `${bSample.tag}-T1`, desc: 'เหล็กเสริมบนคาน (งอฉาก 90°)', shape: '21', grade: 'SD40', diaMm: BAR_DIA_MM[bDet.top.dia] || 16, A: Lmm - 60, B: Math.min(350, bdMm - 90), C: 0, qty: bDet.top.n || 2, spacingMm: Math.max(60, aStir - 30), orient: 'top', posX: 0, posY: 0, posZ: bStir / 2 - 12, layer: 1 },
    { mark: `${bSample.tag}-B1`, desc: 'เหล็กเสริมล่างคาน (งอฉาก 90°)', shape: '21', grade: 'SD40', diaMm: BAR_DIA_MM[bDet.bot.dia] || 16, A: Lmm - 60, B: Math.min(350, bdMm - 90), C: 0, qty: bDet.bot.n || 3, spacingMm: Math.max(45, Math.round((aStir - 30) / Math.max(1, (bDet.bot.n || 3) - 1))), orient: 'bot', posX: 0, posY: 0, posZ: -bStir / 2 + 12, layer: 1 },
    { mark: `${bSample.tag}-XT`, desc: 'เหล็กเสริมพิเศษหัวเสา L/4 (Top Extra)', shape: '11', grade: 'SD40', diaMm: 16, A: Math.round(Lmm * 0.28), B: Math.min(300, bdMm - 100), C: 0, qty: 2, spacingMm: Math.max(50, aStir - 55), orient: 'top', posX: -Lmm / 2 + Math.round(Lmm * 0.14) + 30, posY: 0, posZ: bStir / 2 - 34, layer: 2 }
  ];
}

function selectBarTemplate(tplKey) {
  barStudioTemplate = tplKey;
  barStudioList = buildBarTemplateItems(tplKey);
  barStudioSelectedIdx = 0;
  barStudioShowAll3D = true;
  barStudioShowHost = true;
  if (tplKey === 'column') { barStudioRotZ = -0.58; barStudioRotX = 0.24; barStudioZoom = 0.92; }
  else if (tplKey === 'slab') { barStudioRotZ = -0.72; barStudioRotX = 0.56; barStudioZoom = 0.92; }
  else if (tplKey === 'footing') { barStudioRotZ = -0.65; barStudioRotX = 0.46; barStudioZoom = 1.15; }
  else { barStudioRotZ = -0.60; barStudioRotX = 0.42; barStudioZoom = 0.95; }
  renderBarBendingStudioContent();
}

function calcBarBendingMetrics(item) {
  const d = item.diaMm || 12;
  const isDeformed = item.grade === 'SD40' || item.grade === 'SD50';
  const rMinMm = isDeformed ? (d >= 20 ? 4 * d : 3 * d) : 2 * d;
  const unitWt = (d * d) / 162.162;

  let trueLenMm = item.A, cutLenMm = item.A;
  if (item.shape === '11') {
    trueLenMm = item.A + item.B;
    cutLenMm = Math.round(item.A + item.B - 0.5 * rMinMm);
  } else if (item.shape === '21') {
    trueLenMm = item.A + 2 * item.B;
    cutLenMm = Math.round(item.A + 2 * item.B - 1.0 * rMinMm);
  } else if (item.shape === '41') {
    trueLenMm = Math.round(item.A + 2 * Math.hypot(item.B, item.B) + 2 * item.C);
    cutLenMm = Math.round(item.A + 2 * item.B + 2 * item.C);
  } else if (item.shape === '51') {
    trueLenMm = 2 * (item.A + item.B) + 2 * item.C;
    cutLenMm = Math.round(2 * (item.A + item.B) + 2 * item.C + 2.5 * d);
  }
  const totalLenM = (cutLenMm / 1000) * (item.qty || 1);
  const totalWtKg = totalLenM * unitWt;
  return { rMinMm, unitWt, trueLenMm, cutLenMm, totalLenM, totalWtKg };
}

function openBarBendingStudioModal() {
  if (!barStudioList || barStudioList.length === 0) {
    barStudioList = buildBarTemplateItems(barStudioTemplate);
  }
  document.getElementById('report-modal').classList.remove('hidden');
  renderBarBendingStudioContent();
}

function selectBarStudioItem(idx) { barStudioSelectedIdx = idx; renderBarBendingStudioContent(); }
function addBarStudioItem() {
  const host = BAR_TEMPLATE_HOSTS[barStudioTemplate] || BAR_TEMPLATE_HOSTS.beam;
  barStudioList.push({
    mark: `${barStudioTemplate.toUpperCase()}-M${barStudioList.length + 1}`,
    desc: 'เหล็กเสริมเพิ่มใหม่ (กำหนดตำแหน่งเอง)',
    shape: '00', grade: 'SD40', diaMm: 16,
    A: Math.min(2400, host.l - 100), B: 200, C: 0,
    qty: 2, spacingMm: 120, orient: 'bot',
    posX: 0, posY: 0, posZ: 0, layer: 2
  });
  barStudioSelectedIdx = barStudioList.length - 1;
  renderBarBendingStudioContent();
}
function deleteBarStudioItem(idx, ev) {
  if (ev) ev.stopPropagation();
  if (barStudioList.length <= 1) return;
  barStudioList.splice(idx, 1);
  barStudioSelectedIdx = Math.max(0, Math.min(barStudioSelectedIdx, barStudioList.length - 1));
  renderBarBendingStudioContent();
}
function updateBarStudioField(field, val, isNum = true) {
  const item = barStudioList[barStudioSelectedIdx];
  if (!item) return;
  item[field] = isNum ? (parseFloat(val) || 0) : val;
  if (field === 'shape') {
    if (val === '51') { item.orient = 'stirrup'; if (!item.C) item.C = 60; }
    else if (val === '41') { item.orient = 'top'; if (!item.C) item.C = 250; }
    else if (item.orient === 'stirrup') item.orient = 'bot';
  }
  renderBarBendingStudioContent();
}
function updateBarStudioSignedField(field, val) {
  const item = barStudioList[barStudioSelectedIdx];
  if (!item) return;
  item[field] = parseFloat(val) || 0;
  renderBarBendingStudioContent();
}
function resetBarStudioItemPosition() {
  const item = barStudioList[barStudioSelectedIdx];
  if (!item) return;
  item.posX = 0; item.posY = 0;
  renderBarBendingStudioContent();
}
function setBarStudioPresetView(preset) {
  if (preset === 'iso') { barStudioRotZ = -0.62; barStudioRotX = 0.45; }
  else if (preset === 'front') { barStudioRotZ = 0.0; barStudioRotX = 0.04; }
  else if (preset === 'top') { barStudioRotZ = 0.0; barStudioRotX = 1.48; }
  drawBarStudio3DCanvas();
}
function zoomBarStudio3D(factor) {
  barStudioZoom = Math.max(0.35, Math.min(2.8, barStudioZoom * factor));
  drawBarStudio3DCanvas();
}

function drawBarStudio2DCanvas() {
  const c2 = document.getElementById('bar-studio-2d-canvas');
  if (!c2) return;
  const hi2 = typeof setupHiDPICanvas === 'function' ? setupHiDPICanvas(c2, 440, 270) : null;
  const g = hi2 ? hi2.ctx : c2.getContext('2d');
  const W = hi2 ? hi2.width : c2.width, H = hi2 ? hi2.height : c2.height;
  g.fillStyle = '#070d19';
  g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(148, 163, 184, 0.16)';
  for (let gx = 16; gx < W; gx += 18) for (let gy = 16; gy < H; gy += 18) g.fillRect(gx, gy, 1.2, 1.2);

  const item = barStudioList[barStudioSelectedIdx];
  if (!item) return;

  g.save();
  g.strokeStyle = '#60a5fa';
  g.lineWidth = 3.2;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.font = 'bold 11px monospace';
  g.textAlign = 'center';

  const cx = W / 2, cy = H / 2 + 6;
  const drawDim = (x1, y1, x2, y2, txt, offX = 0, offY = -8) => {
    g.save();
    g.strokeStyle = 'rgba(148, 163, 184, 0.55)';
    g.lineWidth = 1;
    g.setLineDash([3, 3]);
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    g.setLineDash([]);
    g.fillStyle = '#cbd5e1';
    g.fillText(txt, (x1 + x2) / 2 + offX, (y1 + y2) / 2 + offY);
    g.restore();
  };

  if (item.shape === '51') {
    const sc = Math.min(180 / Math.max(item.B, 100), 135 / Math.max(item.A, 100));
    const wPx = Math.max(64, item.A * sc), hPx = Math.max(96, item.B * sc);
    const x0 = cx - wPx / 2, y0 = cy - hPx / 2;
    g.beginPath(); g.roundRect(x0, y0, wPx, hPx, 10); g.stroke();
    g.beginPath(); g.moveTo(x0 + 4, y0 + 8); g.lineTo(x0 + 26, y0 + 30); g.moveTo(x0 + 9, y0 + 3); g.lineTo(x0 + 31, y0 + 25); g.stroke();
    drawDim(x0, y0 - 14, x0 + wPx, y0 - 14, `A = ${item.A}`, 0, -5);
    drawDim(x0 + wPx + 14, y0, x0 + wPx + 14, y0 + hPx, `B = ${item.B}`, 34, 4);
    g.fillStyle = '#38bdf8';
    g.fillText(`ขอ C = ${item.C} mm (135°)`, x0 + 58, y0 + 44);
  } else if (item.shape === '21') {
    const wPx = 220, hPx = Math.min(115, Math.max(38, (item.B / Math.max(item.A, 400)) * 220));
    const x0 = cx - wPx / 2, y0 = cy - hPx / 2;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0, y0 + hPx); g.lineTo(x0 + wPx, y0 + hPx); g.lineTo(x0 + wPx, y0); g.stroke();
    drawDim(x0, y0 + hPx + 16, x0 + wPx, y0 + hPx + 16, `A = ${item.A} mm`, 0, 14);
    drawDim(x0 - 14, y0, x0 - 14, y0 + hPx, `B = ${item.B}`, -32, 4);
  } else if (item.shape === '11') {
    const wPx = 210, hPx = 85, x0 = cx - wPx / 2, y0 = cy - hPx / 2;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0, y0 + hPx); g.lineTo(x0 + wPx, y0 + hPx); g.stroke();
    drawDim(x0, y0 + hPx + 16, x0 + wPx, y0 + hPx + 16, `A = ${item.A} mm`, 0, 14);
    drawDim(x0 - 14, y0, x0 - 14, y0 + hPx, `B = ${item.B}`, -32, 4);
  } else if (item.shape === '41') {
    const wMid = 130, wWing = 55, hCrank = 44, x0 = cx - wMid / 2 - wWing, yBot = cy + hCrank / 2, yTop = cy - hCrank / 2;
    g.beginPath(); g.moveTo(x0, yBot); g.lineTo(x0 + wWing, yBot); g.lineTo(x0 + wWing + 18, yTop); g.lineTo(x0 + wWing + wMid - 18, yTop); g.lineTo(x0 + wWing + wMid, yBot); g.lineTo(x0 + wWing * 2 + wMid, yBot); g.stroke();
    drawDim(x0 + wWing + 18, yTop - 14, x0 + wWing + wMid - 18, yTop - 14, `A = ${item.A}`, 0, -5);
    drawDim(x0, yBot + 15, x0 + wWing, yBot + 15, `C = ${item.C}`, 0, 13);
  } else {
    g.beginPath(); g.moveTo(cx - 115, cy); g.lineTo(cx + 115, cy); g.stroke();
    drawDim(cx - 115, cy - 14, cx + 115, cy - 14, `A = ${item.A} mm`, 0, -6);
  }
  g.restore();
}

function drawBarStudio3DCanvas() {
  const c3 = document.getElementById('bar-studio-3d-canvas');
  if (!c3) return;
  const hi3 = typeof setupHiDPICanvas === 'function' ? setupHiDPICanvas(c3, 440, 270) : null;
  const g = hi3 ? hi3.ctx : c3.getContext('2d');
  const W = hi3 ? hi3.width : c3.width, H = hi3 ? hi3.height : c3.height;
  g.fillStyle = '#070d19';
  g.fillRect(0, 0, W, H);

  const host = BAR_TEMPLATE_HOSTS[barStudioTemplate] || BAR_TEMPLATE_HOSTS.beam;
  const itemsToDraw = barStudioShowAll3D ? barStudioList : [barStudioList[barStudioSelectedIdx]].filter(Boolean);
  if (itemsToDraw.length === 0) return;

  const maxDim = Math.max(host.l, host.w, host.h, 800);
  const baseSc = (340 / maxDim) * barStudioZoom;
  const cz = Math.cos(barStudioRotZ), sz = Math.sin(barStudioRotZ);
  const cx = Math.cos(barStudioRotX), sx = Math.sin(barStudioRotX);

  const proj = (x, y, z) => {
    const x1 = x * cz - y * sz;
    const y1 = x * sz + y * cz;
    const y2 = y1 * cx - z * sx;
    return { x: W / 2 + x1 * baseSc, y: H / 2 + y2 * baseSc };
  };

  const drawSeg = (p1, p2, col, lw = 2.0, dash = []) => {
    const a = proj(...p1), b = proj(...p2);
    g.save();
    g.strokeStyle = col;
    g.lineWidth = lw;
    if (dash.length) g.setLineDash(dash);
    g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
    g.restore();
  };

  const drawWireBox = (x0, x1, y0, y1, z0, z1, col, lw = 1.0) => {
    drawSeg([x0, y0, z0], [x1, y0, z0], col, lw);
    drawSeg([x1, y0, z0], [x1, y1, z0], col, lw);
    drawSeg([x1, y1, z0], [x0, y1, z0], col, lw);
    drawSeg([x0, y1, z0], [x0, y0, z0], col, lw);
    drawSeg([x0, y0, z1], [x1, y0, z1], col, lw);
    drawSeg([x1, y0, z1], [x1, y1, z1], col, lw);
    drawSeg([x1, y1, z1], [x0, y1, z1], col, lw);
    drawSeg([x0, y1, z1], [x0, y0, z1], col, lw);
    drawSeg([x0, y0, z0], [x0, y0, z1], col, lw);
    drawSeg([x1, y0, z0], [x1, y0, z1], col, lw);
    drawSeg([x1, y1, z0], [x1, y1, z1], col, lw);
    drawSeg([x0, y1, z0], [x0, y1, z1], col, lw);
  };

  // วาดตัวคอนกรีต Host (Translucent Concrete Host Wireframe) ตาม Template ที่เลือก
  if (barStudioShowHost) {
    const hostCol = 'rgba(148, 163, 184, 0.34)';
    if (barStudioTemplate === 'column') {
      drawWireBox(-host.w / 2, host.w / 2, -host.l / 2, host.l / 2, -host.h / 2, host.h / 2, hostCol, 1.1);
    } else if (barStudioTemplate === 'footing') {
      drawWireBox(-host.w / 2, host.w / 2, -host.l / 2, host.l / 2, -host.h / 2, host.h / 2, hostCol, 1.1);
      drawWireBox(-host.colW / 2, host.colW / 2, -host.colW / 2, host.colW / 2, host.h / 2, host.h / 2 + host.colH, 'rgba(148, 163, 184, 0.28)', 1.0);
    } else {
      drawWireBox(-host.l / 2, host.l / 2, -host.w / 2, host.w / 2, -host.h / 2, host.h / 2, hostCol, 1.1);
    }
  }

  // วาดเหล็กเสริมแต่ละเบอร์พร้อมพิกัดตำแหน่ง (posX, posY, posZ) และระยะเรียงจริง
  itemsToDraw.forEach(item => {
    const isSelected = (item === barStudioList[barStudioSelectedIdx]);
    const col = isSelected ? '#38bdf8' : (item.orient.startsWith('top') ? '#f59e0b' : (item.orient.startsWith('bot') ? '#10b981' : '#94a3b8'));
    const lw = isSelected ? 2.4 : 1.5;
    const count = Math.min(28, Math.max(1, item.qty || 1));
    const sp = item.spacingMm || 150;
    const ox = item.posX || 0, oy = item.posY || 0, oz = item.posZ || 0;

    if (item.orient === 'stirrup') {
      // ปลอกคานแนวตั้งเรียงตามแกน X
      const hw = item.A / 2, hh = item.B / 2, totalLen = (count - 1) * sp;
      for (let k = 0; k < count; k++) {
        const x = ox - totalLen / 2 + k * sp;
        drawSeg([x, oy - hw, oz - hh], [x, oy + hw, oz - hh], col, lw);
        drawSeg([x, oy + hw, oz - hh], [x, oy + hw, oz + hh], col, lw);
        drawSeg([x, oy + hw, oz + hh], [x, oy - hw, oz + hh], col, lw);
        drawSeg([x, oy - hw, oz + hh], [x, oy - hw, oz - hh], col, lw);
        drawSeg([x, oy - hw, oz + hh], [x, oy - hw + 38, oz + hh - 38], col, lw);
      }
    } else if (item.orient === 'stirrup_h') {
      // ปลอกเสา / ปลอกตอม่อแนวนอนเรียงตามแกน Z
      const hw = item.A / 2, hl = item.B / 2;
      for (let k = 0; k < count; k++) {
        const z = oz + k * sp;
        drawSeg([ox - hw, oy - hl, z], [ox + hw, oy - hl, z], col, lw);
        drawSeg([ox + hw, oy - hl, z], [ox + hw, oy + hl, z], col, lw);
        drawSeg([ox + hw, oy + hl, z], [ox - hw, oy + hl, z], col, lw);
        drawSeg([ox - hw, oy + hl, z], [ox - hw, oy - hl, z], col, lw);
      }
    } else if (item.orient === 'vert_col') {
      // เหล็กยืนเสา / ตอม่อ 4, 6, 8 เส้นตามมุมและด้าน
      const hw = sp / 2;
      const pts2D = count <= 4
        ? [[-hw, -hw], [hw, -hw], [hw, hw], [-hw, hw]]
        : [[-hw, -hw], [0, -hw], [hw, -hw], [hw, 0], [hw, hw], [0, hw], [-hw, hw], [-hw, 0]].slice(0, count);
      pts2D.forEach(([px, py]) => {
        drawSeg([ox + px, oy + py, oz], [ox + px, oy + py, oz + item.A], col, lw);
        if (item.shape === '11' && item.B > 0) {
          const dirX = px >= 0 ? 1 : -1;
          drawSeg([ox + px, oy + py, oz], [ox + px + dirX * item.B, oy + py, oz], col, lw);
        }
      });
    } else if (item.orient === 'bot_y') {
      // เหล็กวางตามแนวแกน Y เรียงกระจายตามแกน X
      const totalW = (count - 1) * sp;
      for (let k = 0; k < count; k++) {
        const x = ox - totalW / 2 + k * sp;
        drawSeg([x, oy - item.A / 2, oz], [x, oy + item.A / 2, oz], col, lw);
        if (item.shape === '21' && item.B > 0) {
          drawSeg([x, oy - item.A / 2, oz], [x, oy - item.A / 2, oz + item.B], col, lw);
          drawSeg([x, oy + item.A / 2, oz], [x, oy + item.A / 2, oz + item.B], col, lw);
        }
      }
    } else {
      // เหล็กตามแนวแกน X (top / bot / top_x / bot_x) เรียงกระจายตามแกน Y
      const hookDir = (item.orient === 'top' || item.orient === 'top_x') ? -1 : 1;
      const totalW = (count - 1) * sp;
      for (let k = 0; k < count; k++) {
        const y = count === 1 ? oy : (oy - totalW / 2 + k * sp);
        const xL = ox - item.A / 2, xR = ox + item.A / 2;
        drawSeg([xL, y, oz], [xR, y, oz], col, lw);
        if (item.shape === '21' && item.B > 0) {
          drawSeg([xL, y, oz], [xL, y, oz + hookDir * item.B], col, lw);
          drawSeg([xR, y, oz], [xR, y, oz + hookDir * item.B], col, lw);
        } else if (item.shape === '11' && item.B > 0) {
          drawSeg([xL, y, oz], [xL, y, oz + hookDir * item.B], col, lw);
        }
      }
    }
  });
}

function bindBarStudio3DGestures() {
  const c3 = document.getElementById('bar-studio-3d-canvas');
  if (!c3 || c3._gesturesBound) return;
  c3._gesturesBound = true;
  const ptrs = new Map();
  let prevPinch = null;

  c3.addEventListener('pointerdown', (e) => {
    c3.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  c3.addEventListener('pointermove', (e) => {
    if (!ptrs.has(e.pointerId)) return;
    const prev = ptrs.get(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 1) {
      barStudioRotZ += (e.clientX - prev.x) * 0.012;
      barStudioRotX = Math.max(-1.5, Math.min(1.5, barStudioRotX + (e.clientY - prev.y) * 0.012));
      drawBarStudio3DCanvas();
    } else if (ptrs.size === 2) {
      const arr = Array.from(ptrs.values());
      const dist = Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y);
      if (prevPinch) {
        barStudioZoom = Math.max(0.35, Math.min(2.8, barStudioZoom * (dist / prevPinch)));
        drawBarStudio3DCanvas();
      }
      prevPinch = dist;
    }
  });
  const endPtr = (e) => { ptrs.delete(e.pointerId); if (ptrs.size < 2) prevPinch = null; };
  c3.addEventListener('pointerup', endPtr);
  c3.addEventListener('pointercancel', endPtr);
  c3.addEventListener('wheel', (e) => {
    e.preventDefault();
    barStudioZoom = Math.max(0.35, Math.min(2.8, barStudioZoom * (e.deltaY < 0 ? 1.1 : 0.9)));
    drawBarStudio3DCanvas();
  }, { passive: false });
}

function exportBarStudioCSV() {
  const rows = [
    ['Template', 'Bar Mark', 'รายละเอียด', 'Shape Code', 'เกรดเหล็ก', 'ขนาด (mm)', 'A (mm)', 'B (mm)', 'C (mm)', 'ตำแหน่ง X/Y/Z (mm)', 'จำนวน (เส้น)', 'ความยาวตัด/เส้น (mm)', 'น้ำหนักรวม (kg)']
  ];
  barStudioList.forEach(it => {
    const m = calcBarBendingMetrics(it);
    rows.push([barStudioTemplate.toUpperCase(), it.mark, it.desc, it.shape, it.grade, it.diaMm, it.A, it.B, it.C, `${it.posX || 0}/${it.posY || 0}/${it.posZ || 0}`, it.qty, m.cutLenMm, m.totalWtKg.toFixed(2)]);
  });
  const csv = '﻿' + rows.map(r => r.join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Bar_Bending_${barStudioTemplate}_${sheetNo}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function renderBarBendingStudioContent() {
  const cur = barStudioList[barStudioSelectedIdx] || barStudioList[0];
  const host = BAR_TEMPLATE_HOSTS[barStudioTemplate] || BAR_TEMPLATE_HOSTS.beam;
  const shDef = BAR_SHAPE_DEFS[cur.shape] || BAR_SHAPE_DEFS['51'];
  const met = calcBarBendingMetrics(cur);
  const totalAllKg = barStudioList.reduce((s, it) => s + calcBarBendingMetrics(it).totalWtKg, 0);

  const tplButtonsHtml = Object.entries(BAR_TEMPLATE_HOSTS).map(([k, info]) => {
    const active = k === barStudioTemplate;
    return `<button onclick="selectBarTemplate('${k}')" class="px-3 py-1.5 rounded-xl border text-xs font-bold transition ${active ? 'bg-amber-400 border-amber-300 text-slate-950 shadow' : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'}">${info.label}</button>`;
  }).join('');

  const listHtml = barStudioList.map((it, idx) => {
    const m = calcBarBendingMetrics(it);
    const active = idx === barStudioSelectedIdx;
    return `
      <div onclick="selectBarStudioItem(${idx})" class="cursor-pointer rounded-xl p-2.5 border transition flex items-center justify-between ${active ? 'bg-slate-800 border-sky-400 text-white shadow' : 'bg-slate-900/70 border-slate-700/80 text-slate-300 hover:border-slate-500'}">
        <div class="space-y-0.5">
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="font-black text-xs text-white">${it.mark}</span>
            <span class="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-mono text-[10px] font-bold">${it.grade} Ø${it.diaMm}</span>
            <span class="px-1.5 py-0.5 rounded bg-slate-700 text-slate-200 font-mono text-[10px]">Code ${it.shape}</span>
            <span class="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono text-[10px]">XYZ: ${it.posX||0}, ${it.posY||0}, ${it.posZ||0}</span>
          </div>
          <div class="text-[11px] text-slate-400">${it.desc} • <b>${it.qty} เส้น</b> (Cut: ${m.cutLenMm.toLocaleString()} mm • ${m.totalWtKg.toFixed(1)} kg)</div>
        </div>
        <button onclick="deleteBarStudioItem(${idx}, event)" class="text-slate-400 hover:text-rose-400 p-1.5 text-xs">🗑️</button>
      </div>`;
  }).join('');

  document.getElementById('report-content-body').innerHTML = `
    <div class="bg-slate-950 text-slate-100 rounded-2xl shadow-2xl border border-slate-800 p-4 space-y-4">
      <!-- Header & Typical Assembly Templates -->
      <div class="flex items-center justify-between border-b border-slate-800 pb-3 flex-wrap gap-2">
        <div>
          <div class="flex items-center gap-2">
            <span class="bg-sky-500 text-slate-950 px-2.5 py-0.5 rounded font-black text-xs">3D BAR BENDING STUDIO</span>
            <span class="font-bold text-sm">ชุดเหล็กมาตรฐาน (Typical Assembly Templates) + ปรับตำแหน่ง 3D</span>
          </div>
          <div class="text-[11px] text-slate-400 mt-1">${host.desc}</div>
        </div>
        <div class="flex items-center gap-2 text-xs">
          <span class="text-slate-400">น้ำหนักชุดนี้รวม: <b class="text-amber-300 font-mono">${totalAllKg.toFixed(1)} kg</b></span>
          <button onclick="addBarStudioItem()" class="bg-sky-600 hover:bg-sky-500 text-white px-2.5 py-1 rounded-lg font-bold">+ เพิ่มเบอร์เหล็ก</button>
          <button onclick="exportBarStudioCSV()" class="bg-emerald-600 hover:bg-emerald-500 text-white px-2.5 py-1 rounded-lg font-bold">📥 Export CSV</button>
        </div>
      </div>

      <!-- Template Selector Bar -->
      <div class="flex items-center justify-between flex-wrap gap-2 bg-slate-900/90 border border-slate-800 rounded-xl p-2.5">
        <div class="flex items-center gap-1.5 flex-wrap">
          <span class="text-[11px] text-slate-400 font-bold mr-1">เลือกชุดต้นแบบ:</span>
          ${tplButtonsHtml}
        </div>
        <div class="flex items-center gap-3 text-xs">
          <label class="flex items-center gap-1.5 font-bold text-amber-300 cursor-pointer">
            <input type="checkbox" ${barStudioShowHost ? 'checked' : ''} onchange="barStudioShowHost = this.checked; drawBarStudio3DCanvas();" class="rounded" />
            <span>แสดงตัวคอนกรีต (Host)</span>
          </label>
          <label class="flex items-center gap-1.5 font-bold text-sky-300 cursor-pointer">
            <input type="checkbox" ${barStudioShowAll3D ? 'checked' : ''} onchange="barStudioShowAll3D = this.checked; drawBarStudio3DCanvas();" class="rounded" />
            <span>แสดงเหล็กทุกเบอร์รวมกันใน 3D</span>
          </label>
        </div>
      </div>

      <!-- Bar Marks in Current Template -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-36 overflow-y-auto pr-1">${listHtml}</div>

      <!-- Parameter & 3D Placement Properties Editor -->
      <div class="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
        <div class="flex items-center justify-between flex-wrap gap-2">
          <div class="font-bold text-xs text-sky-300">แก้ไขพารามิเตอร์ &amp; ตำแหน่ง 3D: <span class="text-white font-mono">${cur.mark}</span></div>
          <span class="text-[11px] text-slate-400 font-mono">นน./เมตร = ${met.unitWt.toFixed(3)} kg/m | รวม = <b class="text-emerald-400">${met.totalWtKg.toFixed(2)} kg</b></span>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div><label class="text-slate-400 text-[11px] block mb-1">Bar Mark</label><input type="text" value="${cur.mark}" onchange="updateBarStudioField('mark', this.value, false)" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 font-mono font-bold text-white" /></div>
          <div><label class="text-slate-400 text-[11px] block mb-1">Shape Code</label><select onchange="updateBarStudioField('shape', this.value, false)" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 font-bold text-white">${Object.values(BAR_SHAPE_DEFS).map(sd => `<option value="${sd.code}" ${cur.shape===sd.code?'selected':''}>${sd.name}</option>`).join('')}</select></div>
          <div><label class="text-slate-400 text-[11px] block mb-1">เกรดเหล็ก</label><select onchange="updateBarStudioField('grade', this.value, false)" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 font-mono font-bold text-white"><option value="SR24" ${cur.grade==='SR24'?'selected':''}>SR24 (2,400)</option><option value="SD40" ${cur.grade==='SD40'?'selected':''}>SD40 (4,000)</option><option value="SD50" ${cur.grade==='SD50'?'selected':''}>SD50 (5,000)</option></select></div>
          <div><label class="text-slate-400 text-[11px] block mb-1">ขนาด (mm)</label><select onchange="updateBarStudioField('diaMm', this.value, true)" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 font-mono font-bold text-white">${[6,9,10,12,16,20,25].map(d => `<option value="${d}" ${cur.diaMm===d?'selected':''}>Ø${d} mm</option>`).join('')}</select></div>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
          <div><label class="text-slate-400 text-[11px] block mb-1">${shDef.aLbl}</label><input type="number" step="10" min="50" value="${cur.A}" onchange="updateBarStudioField('A', this.value, true)" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 font-mono font-bold text-white" /></div>
          <div class="${shDef.hasB ? '' : 'opacity-40 pointer-events-none'}"><label class="text-slate-400 text-[11px] block mb-1">${shDef.bLbl}</label><input type="number" step="10" min="0" value="${cur.B}" onchange="updateBarStudioField('B', this.value, true)" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 font-mono font-bold text-white" /></div>
          <div class="${shDef.hasC ? '' : 'opacity-40 pointer-events-none'}"><label class="text-slate-400 text-[11px] block mb-1">${shDef.cLbl}</label><input type="number" step="5" min="0" value="${cur.C}" onchange="updateBarStudioField('C', this.value, true)" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 font-mono font-bold text-white" /></div>
          <div><label class="text-slate-400 text-[11px] block mb-1">จำนวน (เส้น)</label><input type="number" step="1" min="1" max="200" value="${cur.qty}" onchange="updateBarStudioField('qty', this.value, true)" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 font-mono font-bold text-amber-300" /></div>
          <div><label class="text-slate-400 text-[11px] block mb-1">ระยะเรียง @ (mm)</label><input type="number" step="10" min="25" max="1000" value="${cur.spacingMm}" onchange="updateBarStudioField('spacingMm', this.value, true)" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 font-mono font-bold text-sky-300" /></div>
        </div>

        <!-- 3D Placement & Offset Properties (แก้จุดอ่อนในภาพตัวอย่างให้ปรับพิกัด X, Y, Z, ชั้นวาง และทิศทางได้จริง!) -->
        <div class="bg-slate-950/90 border border-sky-500/30 rounded-xl p-3 space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-[11px] font-bold text-emerald-300">📍 3D Placement &amp; Offset Properties (ปรับตำแหน่งจริงในกรงเหล็ก)</span>
            <button onclick="resetBarStudioItemPosition()" class="text-[10px] bg-slate-800 hover:bg-slate-700 text-slate-300 px-2 py-0.5 rounded border border-slate-700">↺ รีเซ็ตพิกัด X/Y</button>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
            <div><label class="text-slate-400 text-[10px] block mb-0.5">เลื่อนแกน X (mm)</label><input type="number" step="25" value="${cur.posX || 0}" onchange="updateBarStudioSignedField('posX', this.value)" class="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 font-mono font-bold text-rose-300" /></div>
            <div><label class="text-slate-400 text-[10px] block mb-0.5">เลื่อนแกน Y (mm)</label><input type="number" step="10" value="${cur.posY || 0}" onchange="updateBarStudioSignedField('posY', this.value)" class="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 font-mono font-bold text-emerald-300" /></div>
            <div><label class="text-slate-400 text-[10px] block mb-0.5">ระดับแกน Z (mm)</label><input type="number" step="10" value="${cur.posZ || 0}" onchange="updateBarStudioSignedField('posZ', this.value)" class="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 font-mono font-bold text-sky-300" /></div>
            <div class="col-span-2">
              <label class="text-slate-400 text-[10px] block mb-0.5">ทิศทางระนาบ 3D (Orientation Preset)</label>
              <select onchange="updateBarStudioField('orient', this.value, false)" class="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 font-bold text-white">
                <option value="top" ${cur.orient==='top'?'selected':''}>เหล็กบนตามแกน X (คว่ำ)</option>
                <option value="bot" ${cur.orient==='bot'?'selected':''}>เหล็กล่างตามแกน X (หงาย)</option>
                <option value="bot_y" ${cur.orient==='bot_y'?'selected':''}>เหล็กขวางตามแกน Y (หงาย)</option>
                <option value="stirrup" ${cur.orient==='stirrup'?'selected':''}>ปลอกคานแนวตั้ง (ตามแกน X)</option>
                <option value="stirrup_h" ${cur.orient==='stirrup_h'?'selected':''}>ปลอกเสา/ตอม่อแนวนอน (ตามแกน Z)</option>
                <option value="vert_col" ${cur.orient==='vert_col'?'selected':''}>เหล็กยืนแกนเสา/ตอม่อ (แนวดิ่ง Z)</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      <!-- Split 2D Detail & 3D Interactive Canvas -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div class="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-2">
          <div class="flex items-center justify-between flex-wrap gap-1">
            <div class="font-bold text-xs text-sky-300">📐 2D Detail — ${cur.mark} (Shape ${cur.shape})</div>
            <div class="text-[11px] font-mono text-slate-300">r_min = <b class="text-sky-400">${met.rMinMm} mm</b> &nbsp; Cut: <b class="text-emerald-400">${met.cutLenMm.toLocaleString()} mm</b> (จริง ${met.trueLenMm.toLocaleString()})</div>
          </div>
          <canvas id="bar-studio-2d-canvas" width="440" height="270" class="w-full rounded-lg border border-slate-800"></canvas>
        </div>
        <div class="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-2">
          <div class="flex items-center justify-between flex-wrap gap-1">
            <div class="font-bold text-xs text-emerald-300">🧊 3D Interactive (${host.label})</div>
            <div class="flex items-center gap-1 text-[11px] font-mono">
              <button onclick="setBarStudioPresetView('iso')" class="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-200">↺ Iso</button>
              <button onclick="setBarStudioPresetView('front')" class="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-200">Front</button>
              <button onclick="setBarStudioPresetView('top')" class="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-200">Top</button>
              <button onclick="zoomBarStudio3D(1.18)" class="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-200">🔍+</button>
              <button onclick="zoomBarStudio3D(0.85)" class="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-200">🔍-</button>
            </div>
          </div>
          <canvas id="bar-studio-3d-canvas" width="440" height="270" style="touch-action: none; cursor: grab;" class="w-full rounded-lg border border-slate-800"></canvas>
        </div>
      </div>
    </div>`;

  drawBarStudio2DCanvas();
  drawBarStudio3DCanvas();
  bindBarStudio3DGestures();
}

// สร้าง SVG ดีเทลฐานรากแบบย่อสำหรับฝังลงในเอกสารรายการคำนวณ (Calculation Report) ครบทุกฐาน!
function getTriCapPoints(cx, cy, wPx, lPx, inset = 0) {
  const hw = Math.max(8, wPx / 2 - inset);
  const hh = Math.max(8, lPx / 2 - inset);
  const c = Math.min(hw, hh) * 0.34;
  // 6-point chamfered triangle (base at bottom, apex at top)
  return [
    [cx - c * 0.72, cy - hh],
    [cx + c * 0.72, cy - hh],
    [cx + hw, cy + hh - c * 1.15],
    [cx + hw - c * 0.55, cy + hh],
    [cx - hw + c * 0.55, cy + hh],
    [cx - hw, cy + hh - c * 1.15]
  ];
}

function buildFootingDetailSVG(f) {
  const det = computeFootingRebarDetail(f);
  const { w, l, d } = getFootingDims(f);
  const pCount = f.pileCount || 0;
  const hookCm = Math.round(det.hook * 100);
  const pDiaMatch = (f.pileSize || 'I-0.22').match(/(\d+(\.\d+)?)/);
  const pileDimM = pDiaMatch ? parseFloat(pDiaMatch[1]) : 0.22;
  const matchCol = (typeof f.i === 'number' && typeof f.j === 'number')
    ? columns.find(c => c.floor === 0 && c.i === f.i && c.j === f.j)
    : null;
  const colW = matchCol ? getColDims(matchCol).w : 0.25;

  // 1. แปลนฐานราก (Plan View)
  const cxP = 54, cyP = 64, maxPlanBox = 72;
  const scP = Math.min(maxPlanBox / Math.max(w, 0.3), maxPlanBox / Math.max(l, 0.3));
  const pW = Math.max(30, w * scP);
  const pH = Math.max(30, l * scP);
  const px0 = cxP - pW / 2, py0 = cyP - pH / 2;
  const rx0 = px0 + 4, ry0 = py0 + 4, rW = Math.max(16, pW - 8), rH = Math.max(16, pH - 8);
  const pileR = Math.max(5.5, Math.min(10.5, (pileDimM * scP) / 2));
  const offsets = getPileOffsets(f);

  const planPilesSvg = offsets.map(([ox, oy]) => {
    const pcx = cxP + ox * scP, pcy = cyP + oy * scP;
    return `<circle cx="${pcx.toFixed(1)}" cy="${pcy.toFixed(1)}" r="${pileR.toFixed(1)}" fill="#e2e8f0" fill-opacity="0.85" stroke="#334155" stroke-width="1.0" stroke-dasharray="2.5,1.5"/>` +
           `<line x1="${(pcx - pileR + 2).toFixed(1)}" y1="${pcy.toFixed(1)}" x2="${(pcx + pileR - 2).toFixed(1)}" y2="${pcy.toFixed(1)}" stroke="#64748b" stroke-width="0.6"/>` +
           `<line x1="${pcx.toFixed(1)}" y1="${(pcy - pileR + 2).toFixed(1)}" x2="${pcx.toFixed(1)}" y2="${(pcy + pileR - 2).toFixed(1)}" stroke="#64748b" stroke-width="0.6"/>`;
  }).join('');

  let planOutlineSvg = `<rect x="${px0.toFixed(1)}" y="${py0.toFixed(1)}" width="${pW.toFixed(1)}" height="${pH.toFixed(1)}" fill="#fefce8" stroke="#0f172a" stroke-width="1.4"/>`;
  let planRebarSvg = '';

  if (det.isThreePileCap) {
    const pts = getTriCapPoints(cxP, cyP, pW, pH, 0).map(p => p.map(v => v.toFixed(1)).join(',')).join(' ');
    const ptsIn = getTriCapPoints(cxP, cyP, pW, pH, 4.5).map(p => p.map(v => v.toFixed(1)).join(',')).join(' ');
    const clipId = `clip-f3-${String(f.tag||'F3').replace(/[^a-zA-Z0-9]/g,'')}-${f.i||0}-${f.j||0}-${Math.round(w*100)}`;
    planOutlineSvg = `<defs><clipPath id="${clipId}"><polygon points="${ptsIn}"/></clipPath></defs><polygon points="${pts}" fill="#fefce8" stroke="#0f172a" stroke-width="1.4"/>`;
    const maxR = Math.max(pW, pH);
    const stepPx = Math.max(6.5, maxR / Math.max(5, Math.min(8, det.f3Tri.barsPerLayer)));
    const lCols = ['#15803d', '#0284c7', '#b45309'];
    let mesh3 = '';
    [0, 60, 120].forEach((deg, li) => {
      let linesG = '';
      for (let y = -maxR; y <= maxR; y += stepPx) {
        linesG += `<line x1="${(-maxR).toFixed(1)}" y1="${y.toFixed(1)}" x2="${maxR.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${lCols[li]}" stroke-width="0.95"/>`;
      }
      mesh3 += `<g transform="translate(${cxP},${cyP}) rotate(${deg})">${linesG}</g>`;
    });
    planRebarSvg += `<g clip-path="url(#${clipId})">${mesh3}</g><polygon points="${ptsIn}" fill="none" stroke="#dc2626" stroke-width="1.15"/>`;
  } else if (det.isTwoPileCap) {
    const nMain = Math.min(5, det.f2Beam.mainCount);
    const nStir = Math.min(8, det.f2Beam.stirrupCount);
    if (det.longIsY) {
      for (let k = 0; k < nStir; k++) {
        const y = ry0 + 2 + (k / Math.max(1, nStir - 1)) * (rH - 4);
        planRebarSvg += `<line x1="${rx0.toFixed(1)}" y1="${y.toFixed(1)}" x2="${(rx0 + rW).toFixed(1)}" y2="${y.toFixed(1)}" stroke="#dc2626" stroke-width="0.9"/>`;
      }
      for (let k = 0; k < nMain; k++) {
        const x = rx0 + 2.5 + (k / Math.max(1, nMain - 1)) * (rW - 5);
        planRebarSvg += `<line x1="${x.toFixed(1)}" y1="${ry0.toFixed(1)}" x2="${x.toFixed(1)}" y2="${(ry0 + rH).toFixed(1)}" stroke="#15803d" stroke-width="1.5"/>`;
      }
    } else {
      for (let k = 0; k < nStir; k++) {
        const x = rx0 + 2 + (k / Math.max(1, nStir - 1)) * (rW - 4);
        planRebarSvg += `<line x1="${x.toFixed(1)}" y1="${ry0.toFixed(1)}" x2="${x.toFixed(1)}" y2="${(ry0 + rH).toFixed(1)}" stroke="#dc2626" stroke-width="0.9"/>`;
      }
      for (let k = 0; k < nMain; k++) {
        const y = ry0 + 2.5 + (k / Math.max(1, nMain - 1)) * (rH - 5);
        planRebarSvg += `<line x1="${rx0.toFixed(1)}" y1="${y.toFixed(1)}" x2="${(rx0 + rW).toFixed(1)}" y2="${y.toFixed(1)}" stroke="#15803d" stroke-width="1.5"/>`;
      }
    }
  } else {
    // F1 (ตะแกรง + เหล็กยืนกรง + รัดรอบ) หรือ Standard Mesh
    if (det.tieBarSpec !== 'none') {
      planRebarSvg += `<rect x="${rx0.toFixed(1)}" y="${ry0.toFixed(1)}" width="${rW.toFixed(1)}" height="${rH.toFixed(1)}" fill="none" stroke="#dc2626" stroke-width="1.2"/>`;
    }
    const nH = Math.min(5, Math.max(3, Math.round(rH / 12)));
    const nV = Math.min(5, Math.max(3, Math.round(rW / 12)));
    for (let k = 0; k < nH; k++) {
      const y = ry0 + 3 + (k / Math.max(1, nH - 1)) * (rH - 6);
      planRebarSvg += `<line x1="${rx0.toFixed(1)}" y1="${y.toFixed(1)}" x2="${(rx0 + rW).toFixed(1)}" y2="${y.toFixed(1)}" stroke="#15803d" stroke-width="1.1"/>`;
    }
    for (let k = 0; k < nV; k++) {
      const x = rx0 + 3 + (k / Math.max(1, nV - 1)) * (rW - 6);
      planRebarSvg += `<line x1="${x.toFixed(1)}" y1="${ry0.toFixed(1)}" x2="${x.toFixed(1)}" y2="${(ry0 + rH).toFixed(1)}" stroke="#15803d" stroke-width="1.1"/>`;
    }
    if (det.vertCageCount && det.vertCageCount > 0) {
      [[rx0, ry0], [cxP, ry0], [rx0 + rW, ry0], [rx0, cyP], [rx0 + rW, cyP], [rx0, ry0 + rH], [cxP, ry0 + rH], [rx0 + rW, ry0 + rH]]
        .forEach(([dx, dy]) => { planRebarSvg += `<circle cx="${dx.toFixed(1)}" cy="${dy.toFixed(1)}" r="1.7" fill="#15803d"/>`; });
    }
  }

  const colWpxPlan = Math.max(11, Math.min(18, colW * scP));
  const planSvg = `
    ${planOutlineSvg}
    ${planPilesSvg}
    ${planRebarSvg}
    <rect x="${(cxP - colWpxPlan / 2).toFixed(1)}" y="${(cyP - colWpxPlan / 2).toFixed(1)}" width="${colWpxPlan.toFixed(1)}" height="${colWpxPlan.toFixed(1)}" fill="#cbd5e1" stroke="#0f172a" stroke-width="1.1"/>
    <text x="${cxP}" y="15" text-anchor="middle" font-size="8.5" font-family="monospace" font-weight="bold">${w.toFixed(2)}×${l.toFixed(2)}ม.</text>
    <text x="${cxP}" y="114" text-anchor="middle" font-size="8.5" font-weight="bold">แปลน ${f.tag}${pCount > 0 ? ` (${pCount}เข็ม)` : ''}</text>`;

  // 2. รูปตัด (Section Views)
  const secSpanM = Math.max(w, l);
  const shortM = Math.min(w, l);
  const secBaseY = 104;
  const scS = Math.min(det.isTwoPileCap ? 90 / Math.max(secSpanM, 0.4) : 108 / Math.max(secSpanM, 0.35), 48 / Math.max(d, 0.20));
  const secW = Math.max(36, secSpanM * scS);
  const secH = Math.max(24, d * scS);
  const secCx = det.isTwoPileCap ? 162 : 185;
  const sx0 = secCx - secW / 2, sx1 = secCx + secW / 2, sy0 = secBaseY - secH;
  const covPx = Math.max(3.5, Math.min(6, 0.075 * scS));
  const rxS0 = sx0 + covPx, rxS1 = sx1 - covPx;
  const botBarY = pCount > 0 ? Math.min(secBaseY - 7, secBaseY - Math.max(9, 0.14 * scS)) : (secBaseY - covPx - 1);
  const topBarY = sy0 + covPx;
  const colWsec = Math.max(13, Math.min(secW * 0.6, colW * scS));
  const colTopY = Math.max(12, sy0 - 34);
  const pileWsec = Math.max(11, Math.min(secW * 0.5, pileDimM * scS));
  const pileEmbedPx = Math.max(5, Math.min(9, 0.10 * scS));
  const pileTopY = secBaseY - pileEmbedPx;

  let pileSvg = '';
  if (pCount === 1) {
    pileSvg = `<rect x="${(secCx - pileWsec / 2).toFixed(1)}" y="${pileTopY.toFixed(1)}" width="${pileWsec.toFixed(1)}" height="${(138 - pileTopY).toFixed(1)}" fill="#e2e8f0" stroke="#334155" stroke-width="1.1"/>`;
  } else if (pCount >= 2) {
    const edgeOffM = Math.max(0.15, pileDimM / 2);
    const halfPileSpanM = Math.max(0.16, (secSpanM - 2 * edgeOffM - pileDimM) / 2);
    [secCx - halfPileSpanM * scS, secCx + halfPileSpanM * scS].forEach(px => {
      pileSvg += `<rect x="${(px - pileWsec / 2).toFixed(1)}" y="${pileTopY.toFixed(1)}" width="${pileWsec.toFixed(1)}" height="${(138 - pileTopY).toFixed(1)}" fill="#e2e8f0" stroke="#334155" stroke-width="1.1"/>`;
    });
  }

  let secRebarSvg = '';
  let crossSecSvg = '';
  if (det.isTwoPileCap) {
    // รูปตัดตามแนวยาว (Section A-A)
    secRebarSvg += `<polyline points="${rxS0.toFixed(1)},${(topBarY + 2).toFixed(1)} ${rxS0.toFixed(1)},${botBarY.toFixed(1)} ${rxS1.toFixed(1)},${botBarY.toFixed(1)} ${rxS1.toFixed(1)},${(topBarY + 2).toFixed(1)}" fill="none" stroke="#15803d" stroke-width="2.1"/>`;
    if (det.f2Beam.hasSideBars) {
      const midY = (topBarY + botBarY) / 2;
      secRebarSvg += `<line x1="${rxS0.toFixed(1)}" y1="${midY.toFixed(1)}" x2="${rxS1.toFixed(1)}" y2="${midY.toFixed(1)}" stroke="#7c3aed" stroke-width="1.1" stroke-dasharray="3,2"/>`;
    }
    const nSt = Math.min(8, det.f2Beam.stirrupCount);
    for (let k = 0; k < nSt; k++) {
      const sx = rxS0 + 2 + (k / Math.max(1, nSt - 1)) * (rxS1 - rxS0 - 4);
      secRebarSvg += `<line x1="${sx.toFixed(1)}" y1="${topBarY.toFixed(1)}" x2="${sx.toFixed(1)}" y2="${botBarY.toFixed(1)}" stroke="#dc2626" stroke-width="0.9"/>`;
    }
    // รูปตัดตามแนวขวาง (Section B-B: ปลอกปิด 135° + จุดเหล็ก)
    const bx = 242, bwPx = Math.max(26, Math.min(44, shortM * scS));
    const bx0 = bx - bwPx / 2, bx1 = bx + bwPx / 2;
    const br0 = bx0 + covPx, br1 = bx1 - covPx;
    let dots = '';
    const nBot = Math.min(5, det.f2Beam.mainCount);
    for (let k = 0; k < nBot; k++) {
      const dx = br0 + 2 + (k / Math.max(1, nBot - 1)) * (br1 - br0 - 4);
      dots += `<circle cx="${dx.toFixed(1)}" cy="${(botBarY - 1.5).toFixed(1)}" r="1.7" fill="#15803d"/>`;
    }
    if (det.f2Beam.hasSideBars) {
      const my = (topBarY + botBarY) / 2;
      dots += `<circle cx="${(br0 + 1.5).toFixed(1)}" cy="${my.toFixed(1)}" r="1.3" fill="#7c3aed"/>`;
      dots += `<circle cx="${(br1 - 1.5).toFixed(1)}" cy="${my.toFixed(1)}" r="1.3" fill="#7c3aed"/>`;
    }
    crossSecSvg = `
      <rect x="${bx0.toFixed(1)}" y="${sy0.toFixed(1)}" width="${bwPx.toFixed(1)}" height="${secH.toFixed(1)}" fill="#fefce8" stroke="#0f172a" stroke-width="1.3"/>
      <rect x="${br0.toFixed(1)}" y="${topBarY.toFixed(1)}" width="${(br1 - br0).toFixed(1)}" height="${(botBarY - topBarY).toFixed(1)}" fill="none" stroke="#dc2626" stroke-width="1.3" rx="1.5"/>
      <polyline points="${(br0 + 4.5).toFixed(1)},${(topBarY + 4.5).toFixed(1)} ${br0.toFixed(1)},${topBarY.toFixed(1)} ${(br0 + 5).toFixed(1)},${(topBarY + 2).toFixed(1)}" fill="none" stroke="#dc2626" stroke-width="1.1"/>
      ${dots}
      <text x="${bx}" y="122" text-anchor="middle" font-size="8" font-weight="bold">B-B (${shortM.toFixed(2)}×${d.toFixed(2)})</text>`;
  } else {
    // ตะแกรงล่าง (วางบนหัวเสาเข็ม) + งอฉาก 90° (F3 แสดง 3 ชั้นซ้อนกันงอขึ้นเต็มความสูง)
    const hookTopY = det.isThreePileCap
      ? (topBarY + 2)
      : Math.max(topBarY + 2, botBarY - Math.min(secH * 0.42, det.hook * scS));
    secRebarSvg += `<polyline points="${rxS0.toFixed(1)},${hookTopY.toFixed(1)} ${rxS0.toFixed(1)},${botBarY.toFixed(1)} ${rxS1.toFixed(1)},${botBarY.toFixed(1)} ${rxS1.toFixed(1)},${hookTopY.toFixed(1)}" fill="none" stroke="#15803d" stroke-width="1.9"/>`;
    if (det.isThreePileCap) {
      secRebarSvg += `<polyline points="${(rxS0+2.2).toFixed(1)},${(hookTopY+1.5).toFixed(1)} ${(rxS0+2.2).toFixed(1)},${(botBarY-2.6).toFixed(1)} ${(rxS1-2.2).toFixed(1)},${(botBarY-2.6).toFixed(1)} ${(rxS1-2.2).toFixed(1)},${(hookTopY+1.5).toFixed(1)}" fill="none" stroke="#0284c7" stroke-width="1.35"/>`;
      secRebarSvg += `<polyline points="${(rxS0+4.4).toFixed(1)},${(hookTopY+3.0).toFixed(1)} ${(rxS0+4.4).toFixed(1)},${(botBarY-5.2).toFixed(1)} ${(rxS1-4.4).toFixed(1)},${(botBarY-5.2).toFixed(1)} ${(rxS1-4.4).toFixed(1)},${(hookTopY+3.0).toFixed(1)}" fill="none" stroke="#b45309" stroke-width="1.35"/>`;
    }
    // เหล็กยืนกรงหุ้มเสาเข็ม (เช่น 8-DB12 งอฉากบน-ล่างเข้าด้านใน) หรือตะแกรงบน
    if (det.vertCageCount && det.vertCageCount > 0) {
      secRebarSvg += `<polyline points="${(rxS0 + 6).toFixed(1)},${topBarY.toFixed(1)} ${rxS0.toFixed(1)},${topBarY.toFixed(1)} ${rxS0.toFixed(1)},${(secBaseY - 4).toFixed(1)} ${(rxS0 + 6).toFixed(1)},${(secBaseY - 4).toFixed(1)}" fill="none" stroke="#15803d" stroke-width="1.4"/>` +
                     `<line x1="${secCx}" y1="${topBarY.toFixed(1)}" x2="${secCx}" y2="${(secBaseY - 4).toFixed(1)}" stroke="#15803d" stroke-width="1.1"/>` +
                     `<polyline points="${(rxS1 - 6).toFixed(1)},${topBarY.toFixed(1)} ${rxS1.toFixed(1)},${topBarY.toFixed(1)} ${rxS1.toFixed(1)},${(secBaseY - 4).toFixed(1)} ${(rxS1 - 6).toFixed(1)},${(secBaseY - 4).toFixed(1)}" fill="none" stroke="#15803d" stroke-width="1.4"/>`;
    } else if (!det.isThreePileCap && det.topBarSpec !== 'none') {
      secRebarSvg += `<polyline points="${rxS0.toFixed(1)},${(topBarY + 7).toFixed(1)} ${rxS0.toFixed(1)},${topBarY.toFixed(1)} ${rxS1.toFixed(1)},${topBarY.toFixed(1)} ${rxS1.toFixed(1)},${(topBarY + 7).toFixed(1)}" fill="none" stroke="#0284c7" stroke-width="1.5"/>`;
    }
    // เหล็กรัดรอบข้างฐาน (เช่น 2-RB9@0.10)
    if (det.isThreePileCap || det.tieBarSpec !== 'none') {
      const nT = Math.min(5, Math.max(2, det.tieRingsCount));
      const yBotTie = (det.vertCageCount && det.vertCageCount > 0) ? (secBaseY - 6) : (botBarY - 6);
      for (let k = 0; k < nT; k++) {
        const ty = topBarY + 4 + (k / Math.max(1, nT - 1)) * Math.max(8, yBotTie - topBarY - 8);
        secRebarSvg += `<line x1="${rxS0.toFixed(1)}" y1="${ty.toFixed(1)}" x2="${rxS1.toFixed(1)}" y2="${ty.toFixed(1)}" stroke="#dc2626" stroke-width="1.15"/>`;
      }
    }
  }

  const colBarOff = Math.max(3.2, colWsec * 0.28);
  const colHookLen = Math.min(9, (secW - colWsec) * 0.40);

  let specLines = [];
  if (det.isTwoPileCap) {
    const fb = det.f2Beam;
    specLines = [
      `• ล่าง: ${fb.mainCount}-${fb.mainDia} (งอ ${Math.round(fb.hookUp*100)}ซม.)`,
      `• ปลอก: ${fb.stirrupDia}@${fb.stirrupSpace.toFixed(2)} (${fb.stirrupCount}วง)`,
      `• ข้าง: ${fb.hasSideBars ? `${fb.sideBarsCount}-${fb.sideBarDia}` : 'ไม่มี (D<0.60)'}`,
      `• ตัดล่าง: ${fb.mainCutLen.toFixed(2)} ม.`,
      `• ตัดปลอก: ${fb.stirrupCutLen.toFixed(2)} ม.`
    ];
  } else if (det.isThreePileCap) {
    const f3 = det.f3Tri;
    specLines = [
      `• ตะแกรง 3 ชั้น (60°):`,
      `  3×(${f3.barsPerLayer}-${f3.dia}@${f3.space.toFixed(2)})`,
      `• ตัดไล่: ${f3.minCutLen.toFixed(2)}–${f3.maxCutLen.toFixed(2)} ม.`,
      `• งอขึ้น 90°: ${Math.round(f3.hookUp*100)} ซม.`,
      `• รัดรอบ: ${f3.tieRingsCount}-${f3.tieDia}@0.15`
    ];
  } else {
    const hasVC = det.vertCageCount && det.vertCageCount > 0;
    specLines = [
      `• ตะแกรง: ${det.countBotX}+${det.countBotY}-${det.botBar}@${det.botSpace.toFixed(2)}`,
      `• งอฉาก 90° = ${hookCm} ซม.`,
      `• ${hasVC ? `เหล็กยืน: ${det.vertCageCount}-${det.vertCageDia}` : `บน: ${det.topBarSpec === 'none' ? 'ไม่มี' : det.topBarSpec}`}`,
      `• รัดรอบ: ${det.tieBarSpec === 'none' ? 'ไม่มี' : det.tieBarSpec}`,
      `• ตัดX: ${det.cutLenBotX.toFixed(2)} | Y: ${det.cutLenBotY.toFixed(2)}`
    ];
  }

  const specX = det.isTwoPileCap ? 276 : 254;
  return `<svg viewBox="0 0 420 154" class="w-full h-36 bg-white border border-slate-200 rounded">
    ${planSvg}
    <g>
      <rect x="${(secCx - colWsec / 2).toFixed(1)}" y="${colTopY.toFixed(1)}" width="${colWsec.toFixed(1)}" height="${(sy0 - colTopY).toFixed(1)}" fill="#f1f5f9" stroke="#0f172a" stroke-width="1.2"/>
      <rect x="${sx0.toFixed(1)}" y="${sy0.toFixed(1)}" width="${secW.toFixed(1)}" height="${secH.toFixed(1)}" fill="#fefce8" stroke="#0f172a" stroke-width="1.4"/>
      <rect x="${(sx0 - 5).toFixed(1)}" y="${secBaseY}" width="${(secW + 10).toFixed(1)}" height="4" fill="#e2e8f0" stroke="#475569" stroke-width="0.7"/>
      <rect x="${(sx0 - 5).toFixed(1)}" y="${secBaseY + 4}" width="${(secW + 10).toFixed(1)}" height="6" fill="#cbd5e1" stroke="#475569" stroke-width="0.7"/>
      ${pileSvg}
      ${secRebarSvg}
      <polyline points="${(secCx - colBarOff - colHookLen).toFixed(1)},${(botBarY - 2).toFixed(1)} ${(secCx - colBarOff).toFixed(1)},${(botBarY - 2).toFixed(1)} ${(secCx - colBarOff).toFixed(1)},${(colTopY + 2).toFixed(1)}" fill="none" stroke="#dc2626" stroke-width="1.3"/>
      <polyline points="${(secCx + colBarOff + colHookLen).toFixed(1)},${(botBarY - 2).toFixed(1)} ${(secCx + colBarOff).toFixed(1)},${(botBarY - 2).toFixed(1)} ${(secCx + colBarOff).toFixed(1)},${(colTopY + 2).toFixed(1)}" fill="none" stroke="#dc2626" stroke-width="1.3"/>
      <text x="${secCx}" y="150" text-anchor="middle" font-size="8.2" font-weight="bold">รูปตัด ${det.isTwoPileCap ? 'A-A ' : ''}${f.tag} (${secSpanM.toFixed(2)}×${d.toFixed(2)}ม.)</text>
    </g>
    ${crossSecSvg}
    <g transform="translate(${specX}, 20)" font-size="8.1" font-family="monospace" fill="#0f172a">
      <text x="0" y="10" font-weight="bold" fill="#1e3a8a">ดีเทลเหล็ก ${f.tag}:</text>
      ${specLines.map((ln, idx) => `<text x="0" y="${25 + idx * 13}">${ln}</text>`).join('')}
      <text x="0" y="${25 + specLines.length * 13 + 3}" font-weight="bold" fill="#b45309">• นน.เหล็ก: ${det.totalWeightKg.toFixed(1)} กก.</text>
    </g>
  </svg>`;
}

// --- 1D REBAR CUTTING STOCK CALCULATOR (10m Standard Bars, Best-Fit Decreasing) ---
let csState = {
  stockLenM: 10.0,
  kerfMm: 3,
  selectedDia: 'DB16',
  pieces: [], // [{ id, label, dia, lenM, qty }]
  nextId: 1
};

function csExtractPiecesFromModel() {
  const list = [];
  let id = 1;
  const pushPiece = (label, dia, lenM, qty, geoM = null, anchM = 0, lapM = 0) => {
    if (!dia || !BAR_UNIT_WEIGHT[dia] || lenM <= 0.05 || qty <= 0) return;
    const cleanLen = Math.min(csState.stockLenM - 0.05, Math.round(lenM * 100) / 100);
    const gVal = geoM !== null ? Math.round(geoM * 100) / 100 : cleanLen;
    list.push({
      id: id++, label, dia, lenM: cleanLen, qty: Math.round(qty),
      geoM: gVal, anchM: Math.round(anchM * 100) / 100, lapM: Math.round(lapM * 100) / 100
    });
  };

  // Footings (F1_CAGE basket-cage vs standard mesh)
  footings.forEach(f => {
    const det = computeFootingRebarDetail(f);
    if (det.f1Basket) {
      const fb = det.f1Basket;
      pushPiece(`${f.tag} ตะกร้อ-งอขึ้น X`, fb.barDia, fb.cutLenUpX, fb.nUpX, fb.cutLenUpX - 2 * fb.tipHook, 2 * fb.tipHook, 0);
      pushPiece(`${f.tag} ตะกร้อ-งอลง X`, fb.barDia, fb.cutLenDownX, fb.nDownX, fb.cutLenDownX - 2 * fb.tipHook, 2 * fb.tipHook, 0);
      pushPiece(`${f.tag} ตะกร้อ-งอขึ้น Y`, fb.barDia, fb.cutLenUpY, fb.nUpY, fb.cutLenUpY - 2 * fb.tipHook, 2 * fb.tipHook, 0);
      pushPiece(`${f.tag} ตะกร้อ-งอลง Y`, fb.barDia, fb.cutLenDownY, fb.nDownY, fb.cutLenDownY - 2 * fb.tipHook, 2 * fb.tipHook, 0);
      if (fb.ringCount > 0) {
        pushPiece(`${f.tag} รัดรอบตะกร้อ`, fb.ringDia, fb.ringPerim, fb.ringCount, fb.ringPerim - 0.20, 0.20, 0);
      }
    } else {
      pushPiece(`${f.tag} ล่าง-X`, det.botBarX, det.cutLenBotX, det.countBotX, det.cutLenBotX - 2 * det.hook, 2 * det.hook, 0);
      pushPiece(`${f.tag} ล่าง-Y`, det.botBarY, det.cutLenBotY, det.countBotY, det.cutLenBotY - 2 * det.hook, 2 * det.hook, 0);
    }
  });

  // Columns (Geo = H, Anch = footEmbed, Lap = 1.3ld)
  columns.forEach(c => {
    const det = computeColumnRebarDetail(c);
    const { h } = getColDims(c);
    const flLbl = c.floor === 0 ? 'ตอม่อ' : `ช.${c.floor}`;
    pushPiece(`${c.tag} (${flLbl}) เหล็กแกน`, det.mDia, Math.min(csState.stockLenM, det.cutLenMain), det.mCount, h, det.footEmbed || 0, det.lapLen13Ld || 0);
    pushPiece(`${c.tag} (${flLbl}) ปลอก`, det.tDia, det.cutLenTie, det.tieCount, det.cutLenTie - 0.15, 0.15, 0);
  });

  // Beams (Geo = L, Anch = 2*Ldh hook, Lap = 0 or 48db if > 9m)
  beams.forEach(b => {
    const det = computeBeamRebarDetail(b);
    const len = b.length || 0;
    const ldhTop = Math.max(0.25, (12 * (BAR_DIA_MM[det.top.dia] || 16)) / 1000);
    const ldhBot = Math.max(0.25, (12 * (BAR_DIA_MM[det.bot.dia] || 16)) / 1000);
    const lapTop = len > 8.5 ? (48 * (BAR_DIA_MM[det.top.dia] || 16)) / 1000 : 0;
    const lapBot = len > 8.5 ? (48 * (BAR_DIA_MM[det.bot.dia] || 16)) / 1000 : 0;
    pushPiece(`${b.tag} ช.${b.floor} บน`, det.top.dia, len + 2 * ldhTop + lapTop, det.top.n, len, 2 * ldhTop, lapTop);
    pushPiece(`${b.tag} ช.${b.floor} ล่าง`, det.bot.dia, len + 2 * ldhBot + lapBot, det.bot.n, len, 2 * ldhBot, lapBot);
    const stirGeo = 2 * (Math.max(0.08, b.w - 0.06) + Math.max(0.10, b.d - 0.06));
    pushPiece(`${b.tag} ช.${b.floor} ปลอก`, det.sDia, stirGeo + 0.15, det.stirrupCount, stirGeo, 0.15, 0);
  });

  // Slabs
  slabs.forEach(s => {
    if (s.mode === 'roof' || s.tag === 'RF') return;
    const det = computeSlabRebarDetail(s);
    const { effectiveMode, shortAxis } = analyzeSlabBehavior(s);
    const mainSpan = shortAxis === 'x' ? s.w : s.h;
    const distSpan = shortAxis === 'x' ? s.h : s.w;
    const cntMain = Math.floor(distSpan / det.main.sp) + 1;
    const cntTemp = Math.floor(mainSpan / det.temp.sp) + 1;
    pushPiece(`${s.tag} ช.${s.floor} หลัก`, det.main.dia, mainSpan + 0.30, cntMain);
    if (effectiveMode !== '2way') {
      pushPiece(`${s.tag} ช.${s.floor} กันร้าว`, det.temp.dia, distSpan + 0.25, cntTemp);
    }
  });

  // Hanger Bar stirrups at real Secondary Beam – Primary Beam intersections (Phase 3 - v10.69)
  if (typeof calculateHangerBarBOQ === 'function') {
    const hb = calculateHangerBarBOQ();
    if (hb && Array.isArray(hb.details) && hb.details.length > 0) {
      hb.details.forEach(d => {
        pushPiece(`ปลอกแขวน ${d.sbTag}@${d.pbTag} ช.${d.floor}`, d.dia, d.cutLenM, d.nTotal, d.geoM, 0.15, 0);
      });
    }
  }

  if (list.length === 0) {
    // Sample fallback if model is empty
    list.push(
      { id: id++, label: 'B1 เหล็กบน', dia: 'DB16', lenM: 4.50, qty: 4 },
      { id: id++, label: 'B1 เหล็กล่าง', dia: 'DB16', lenM: 4.50, qty: 6 },
      { id: id++, label: 'B1 เสริมพิเศษ L/4', dia: 'DB16', lenM: 2.35, qty: 6 },
      { id: id++, label: 'C1 เสาชั้น 1', dia: 'DB16', lenM: 3.95, qty: 8 },
      { id: id++, label: 'C1 ตอม่อ', dia: 'DB16', lenM: 2.85, qty: 8 },
      { id: id++, label: 'B1 ปลอก', dia: 'RB6', lenM: 1.05, qty: 48 },
      { id: id++, label: 'C1 ปลอก', dia: 'RB6', lenM: 0.90, qty: 64 }
    );
  }

  csState.pieces = list;
  csState.nextId = id;
  const dias = [...new Set(list.map(p => p.dia))];
  if (dias.length > 0 && !dias.includes(csState.selectedDia)) {
    csState.selectedDia = dias.includes('DB16') ? 'DB16' : dias[0];
  }
}

function solve1DCuttingStock(dia, stockLenM, kerfMm) {
  const kerfM = (kerfMm || 0) / 1000;
  const items = [];
  csState.pieces
    .filter(p => p.dia === dia && p.qty > 0 && p.lenM > 0)
    .forEach(p => {
      for (let k = 0; k < p.qty; k++) {
        items.push({ label: p.label, lenM: Math.min(stockLenM, p.lenM) });
      }
    });

  // Best-Fit Decreasing (BFD): sort descending by length
  items.sort((a, b) => b.lenM - a.lenM);

  const bins = []; // [{ cuts: [{label, lenM}], usedM, remM }]
  items.forEach(it => {
    let bestIdx = -1;
    let bestRemAfter = Infinity;
    for (let i = 0; i < bins.length; i++) {
      const extraKerf = bins[i].cuts.length > 0 ? kerfM : 0;
      const needed = it.lenM + extraKerf;
      if (bins[i].remM >= needed - 1e-6) {
        const remAfter = bins[i].remM - needed;
        if (remAfter < bestRemAfter) {
          bestRemAfter = remAfter;
          bestIdx = i;
        }
      }
    }
    if (bestIdx >= 0) {
      const b = bins[bestIdx];
      const extraKerf = b.cuts.length > 0 ? kerfM : 0;
      b.cuts.push(it);
      b.usedM += it.lenM + extraKerf;
      b.remM = Math.max(0, stockLenM - b.usedM);
    } else {
      bins.push({
        cuts: [it],
        usedM: it.lenM,
        remM: Math.max(0, stockLenM - it.lenM)
      });
    }
  });

  const totalStockM = bins.length * stockLenM;
  const totalCutM = items.reduce((s, it) => s + it.lenM, 0);
  const totalWasteM = Math.max(0, totalStockM - totalCutM);
  const wastePct = totalStockM > 0 ? (totalWasteM / totalStockM) * 100 : 0;
  const unitWt = BAR_UNIT_WEIGHT[dia] || 1.578;

  // Group identical cutting patterns
  const patternMap = new Map();
  bins.forEach(b => {
    const key = b.cuts.map(c => c.lenM.toFixed(2)).sort((a, z) => parseFloat(z) - parseFloat(a)).join(' + ');
    if (!patternMap.has(key)) {
      patternMap.set(key, { key, count: 0, cuts: b.cuts, remM: b.remM, usedM: b.usedM });
    }
    patternMap.get(key).count++;
  });

  return {
    dia, stockLenM, kerfMm, totalPieces: items.length,
    totalBars: bins.length, totalStockM, totalCutM, totalWasteM, wastePct,
    wasteKg: totalWasteM * unitWt,
    totalStockKg: totalStockM * unitWt,
    patterns: Array.from(patternMap.values()).sort((a, b) => b.count - a.count)
  };
}

function openCuttingStockModal() {
  if (csState.pieces.length === 0) csExtractPiecesFromModel();
  document.getElementById('report-modal').classList.remove('hidden');
  renderCuttingStockModal();
}

function csReloadFromModel() {
  csExtractPiecesFromModel();
  renderCuttingStockModal();
}

function csSetDia(dia) {
  csState.selectedDia = dia;
  renderCuttingStockModal();
}

function csUpdateStockLen(val) {
  csState.stockLenM = Math.max(6, Math.min(15, parseFloat(val) || 10));
  renderCuttingStockModal();
}

function csUpdateKerf(val) {
  csState.kerfMm = Math.max(0, Math.min(15, parseFloat(val) || 0));
  renderCuttingStockModal();
}

function csAddPiece() {
  const label = (document.getElementById('cs-new-label')?.value || 'ชิ้นส่วนใหม่').trim();
  const dia = document.getElementById('cs-new-dia')?.value || csState.selectedDia;
  const lenM = Math.max(0.1, Math.min(csState.stockLenM, parseFloat(document.getElementById('cs-new-len')?.value) || 2.0));
  const qty = Math.max(1, parseInt(document.getElementById('cs-new-qty')?.value, 10) || 1);
  csState.pieces.push({ id: csState.nextId++, label, dia, lenM, qty });
  csState.selectedDia = dia;
  renderCuttingStockModal();
}

function csDeletePiece(id) {
  csState.pieces = csState.pieces.filter(p => p.id !== id);
  renderCuttingStockModal();
}

function csExportCSV() {
  const dias = [...new Set(csState.pieces.map(p => p.dia))];
  const rows = [['ขนาดเหล็ก', 'รูปแบบการตัด (ม.)', 'จำนวนเส้นที่ใช้', 'ความยาวรวม (ม.)', 'เศษเหลือ/เส้น (ม.)', 'ความยาวสต็อก (ม.)']];
  dias.forEach(d => {
    const res = solve1DCuttingStock(d, csState.stockLenM, csState.kerfMm);
    res.patterns.forEach(pt => {
      rows.push([d, `"${pt.key}"`, pt.count, (pt.usedM * pt.count).toFixed(2), pt.remM.toFixed(2), csState.stockLenM.toFixed(1)]);
    });
  });
  const csv = '\uFEFF' + rows.map(r => r.join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Rebar_Cutting_Stock_${csState.stockLenM}m_${sheetNo}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function renderCuttingStockModal() {
  const dias = ['RB6', 'RB9', 'DB10', 'DB12', 'DB16', 'DB20', 'DB25'];
  const usedDias = [...new Set(csState.pieces.map(p => p.dia))];
  if (usedDias.length > 0 && !usedDias.includes(csState.selectedDia)) {
    csState.selectedDia = usedDias[0];
  }

  const res = solve1DCuttingStock(csState.selectedDia, csState.stockLenM, csState.kerfMm);
  const filteredPieces = csState.pieces.filter(p => p.dia === csState.selectedDia);

  const diaTabs = (usedDias.length > 0 ? usedDias : ['DB16']).map(d => {
    const r = solve1DCuttingStock(d, csState.stockLenM, csState.kerfMm);
    const active = d === csState.selectedDia;
    return `<button onclick="csSetDia('${d}')" class="px-3 py-1.5 rounded-lg border text-xs font-mono font-bold transition ${active ? 'bg-emerald-500 border-emerald-400 text-slate-950' : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'}">${d} <span class="opacity-80">(${r.totalBars} เส้น · ${r.wastePct.toFixed(1)}%)</span></button>`;
  }).join('');

  const barColors = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4', '#ec4899'];
  const patternsHtml = res.patterns.length === 0
    ? `<div class="text-center text-slate-400 py-6 text-xs">ไม่มีรายการตัดสำหรับเหล็ก ${csState.selectedDia}</div>`
    : res.patterns.map((pt, pIdx) => {
        const segs = pt.cuts.map((c, cIdx) => {
          const pct = Math.max(2, (c.lenM / csState.stockLenM) * 100);
          const col = barColors[cIdx % barColors.length];
          return `<div title="${c.label}: ${c.lenM.toFixed(2)} ม." style="width:${pct.toFixed(2)}%; background:${col};" class="h-7 flex items-center justify-center text-[10px] font-mono font-bold text-white border-r border-slate-950 truncate px-1">${c.lenM.toFixed(2)}</div>`;
        }).join('');
        const wastePctBar = Math.max(0, (pt.remM / csState.stockLenM) * 100);
        const wasteSeg = wastePctBar > 0.5
          ? `<div title="เศษเหลือ: ${pt.remM.toFixed(2)} ม." style="width:${wastePctBar.toFixed(2)}%;" class="h-7 bg-rose-900/70 flex items-center justify-center text-[9.5px] font-mono text-rose-200 border-l border-dashed border-rose-400 truncate">${pt.remM >= 0.3 ? pt.remM.toFixed(2) : ''}</div>`
          : '';
        return `<div class="bg-slate-900 border border-slate-800 rounded-xl p-2.5 space-y-1.5">
          <div class="flex items-center justify-between text-[11px] font-mono">
            <span class="text-emerald-300 font-bold">รูปแบบ #${pIdx + 1} — ใช้ <b>${pt.count}</b> เส้น</span>
            <span class="text-slate-300">ตัด: [${pt.key}] ม. | เศษเหลือ: <b class="${pt.remM > 0.5 ? 'text-rose-400' : 'text-emerald-400'}">${pt.remM.toFixed(2)} ม./เส้น</b></span>
          </div>
          <div class="w-full flex rounded-md overflow-hidden border border-slate-700 bg-slate-950">${segs}${wasteSeg}</div>
        </div>`;
      }).join('');

  const pieceRows = filteredPieces.map(p => `
    <tr class="border-b border-slate-800 text-[11px] font-mono">
      <td class="py-1.5 px-2 text-slate-200 font-sans"><div>${p.label}</div><div class="text-[9px] text-slate-400 font-mono">Geo:${(p.geoM ?? p.lenM).toFixed(2)} + Ld/Hook:${(p.anchM || 0).toFixed(2)} + Lap:${(p.lapM || 0).toFixed(2)}</div></td>
      <td class="py-1.5 px-2 text-center">${p.lenM.toFixed(2)} ม.</td>
      <td class="py-1.5 px-2 text-center text-amber-300 font-bold">${p.qty}</td>
      <td class="py-1.5 px-2 text-right"><button onclick="csDeletePiece(${p.id})" class="text-rose-400 hover:text-rose-300">✕</button></td>
    </tr>`).join('') || `<tr><td colspan="4" class="py-3 text-center text-slate-500 text-xs">ไม่มีชิ้นส่วน</td></tr>`;

  document.getElementById('report-content-body').innerHTML = `
    <div class="bg-slate-950 text-slate-100 rounded-2xl shadow-2xl border border-slate-800 p-5 space-y-4">
      <div class="flex items-center justify-between border-b border-slate-800 pb-3 flex-wrap gap-2">
        <div>
          <div class="flex items-center gap-2">
            <span class="bg-emerald-500 text-slate-950 px-2.5 py-0.5 rounded font-black text-xs">1D CUTTING STOCK</span>
            <span class="font-bold text-base">คำนวณจัดท่อนตัดเหล็กเส้นมาตรฐาน (${csState.stockLenM.toFixed(0)} ม.) เพื่อลดเศษเหลือ</span>
          </div>
          <p class="text-xs text-slate-400 mt-1">ใช้อัลกอริทึม Best-Fit Decreasing (BFD) ดึงรายการตัดจากโมเดลปัจจุบันอัตโนมัติ หรือเพิ่มรายการเองได้</p>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <button onclick="csReloadFromModel()" class="bg-sky-600 hover:bg-sky-500 text-white px-3 py-1.5 rounded-lg text-xs font-bold">🔄 ดึงจากโมเดล</button>
          <button onclick="csExportCSV()" class="bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 rounded-lg text-xs font-bold">📥 Export CSV</button>
        </div>
      </div>

      <!-- Controls & KPIs -->
      <div class="grid grid-cols-2 md:grid-cols-5 gap-2.5 text-xs">
        <div class="bg-slate-900 border border-slate-800 rounded-xl p-2.5">
          <label class="text-[10px] text-slate-400 block">ความยาวเหล็กมาตรฐาน</label>
          <select onchange="csUpdateStockLen(this.value)" class="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 mt-0.5 font-mono font-bold text-white">
            <option value="10" ${csState.stockLenM === 10 ? 'selected' : ''}>10.0 ม. (มาตรฐานไทย)</option>
            <option value="12" ${csState.stockLenM === 12 ? 'selected' : ''}>12.0 ม.</option>
          </select>
        </div>
        <div class="bg-slate-900 border border-slate-800 rounded-xl p-2.5">
          <label class="text-[10px] text-slate-400 block">เผื่อรอยตัด Kerf (มม.)</label>
          <input type="number" min="0" max="15" step="1" value="${csState.kerfMm}" onchange="csUpdateKerf(this.value)" class="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 mt-0.5 font-mono font-bold text-white" />
        </div>
        <div class="bg-slate-900 border border-emerald-500/40 rounded-xl p-2.5 text-center">
          <div class="text-[10px] text-slate-400">จำนวนเหล็กที่ต้องสั่ง (${res.dia})</div>
          <div class="text-lg font-black font-mono text-emerald-400">${res.totalBars} เส้น</div>
        </div>
        <div class="bg-slate-900 border border-sky-500/40 rounded-xl p-2.5 text-center">
          <div class="text-[10px] text-slate-400">ตัดใช้งานจริง / สต็อกรวม</div>
          <div class="text-sm font-bold font-mono text-sky-300 mt-1">${res.totalCutM.toFixed(1)} / ${res.totalStockM.toFixed(1)} ม.</div>
        </div>
        <div class="bg-slate-900 border border-rose-500/40 rounded-xl p-2.5 text-center">
          <div class="text-[10px] text-slate-400">เศษเหล็กทิ้ง (Waste)</div>
          <div class="text-lg font-black font-mono ${res.wastePct <= 5 ? 'text-emerald-400' : 'text-rose-400'}">${res.wastePct.toFixed(1)}%</div>
          <div class="text-[10px] text-slate-400 font-mono">${res.totalWasteM.toFixed(1)} ม. (${res.wasteKg.toFixed(1)} กก.)</div>
        </div>
      </div>

      <!-- Diameter Tabs -->
      <div class="flex items-center gap-1.5 flex-wrap">${diaTabs}</div>

      <!-- Split View: Cutting Patterns & Piece List -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div class="lg:col-span-8 space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
          ${patternsHtml}
        </div>
        <div class="lg:col-span-4 bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-3">
          <div class="font-bold text-xs text-sky-300">เพิ่มรายการตัดเอง</div>
          <div class="space-y-1.5 text-xs">
            <input id="cs-new-label" type="text" placeholder="ชื่อชิ้นส่วน เช่น B1-Extra" class="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-white" />
            <div class="grid grid-cols-3 gap-1.5">
              <select id="cs-new-dia" class="bg-slate-950 border border-slate-700 rounded px-1 py-1 font-mono text-white">
                ${dias.map(d => `<option value="${d}" ${d === csState.selectedDia ? 'selected' : ''}>${d}</option>`).join('')}
              </select>
              <input id="cs-new-len" type="number" step="0.05" min="0.1" max="15" value="2.50" placeholder="ยาว (ม.)" class="bg-slate-950 border border-slate-700 rounded px-1.5 py-1 font-mono text-white" />
              <input id="cs-new-qty" type="number" step="1" min="1" value="4" placeholder="จำนวน" class="bg-slate-950 border border-slate-700 rounded px-1.5 py-1 font-mono text-white" />
            </div>
            <button onclick="csAddPiece()" class="w-full bg-emerald-600 hover:bg-emerald-500 text-white py-1.5 rounded-lg font-bold text-xs">+ เพิ่มรายการตัด</button>
          </div>
          <div class="border-t border-slate-800 pt-2">
            <div class="font-bold text-xs text-slate-300 mb-1">รายการตัด ${csState.selectedDia} (${res.totalPieces} ท่อน)</div>
            <div class="max-h-56 overflow-y-auto">
              <table class="w-full text-left border-collapse">
                <thead><tr class="text-[10px] text-slate-400 border-b border-slate-700"><th class="py-1 px-2">รายการ</th><th class="py-1 px-2 text-center">ยาว</th><th class="py-1 px-2 text-center">จำนวน</th><th></th></tr></thead>
                <tbody>${pieceRows}</tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>`;
}

// =========================================================================
// RC SHEET LAYOUT STUDIO (Pure SVG Library + Beam Mu/Vu + A3L Composer)
// =========================================================================
const SL_PAPERS = {
  A3L: { w: 420, h: 297, label: 'A3L' },
  A4L: { w: 297, h: 210, label: 'A4L' },
  A2L: { w: 594, h: 420, label: 'A2L' }
};

let slState = {
  paper: 'A3L',
  showGrid: true,
  snapMm: 10,
  zoom: 0.90,
  libTab: 'builtin',
  activeSheetIdx: 0,
  selectedItemId: null,
  importedAssets: [], // { id, name, kind: 'svg'|'img', content, rawW, rawH }
  sheets: [
    { id: 'S-01', title: 'แบบขยายหน้าตัดคานและรายละเอียดโครงสร้าง', items: [] }
  ]
};

let slDragInfo = null;

function slCalcBeamSecMuVu(props) {
  const b = Math.max(10, parseFloat(props.b) || 20);
  const h = Math.max(15, parseFloat(props.h) || 40);
  const d = Math.max(10, parseFloat(props.d) || (h - 5));
  const dPrime = Math.max(3, parseFloat(props.dPrime) || 5);
  const fc = getActiveFcKsc();
  const fy = 4000;
  const fyt = 2400;

  const topN = parseInt(props.topN, 10) || 2;
  const topDia = props.topDia || 'DB16';
  const midN = parseInt(props.midN, 10) || 0;
  const midDia = props.midDia || 'DB16';
  const botN = parseInt(props.botN, 10) || 3;
  const botDia = props.botDia || 'DB16';
  const stirDia = props.stirDia || 'RB6';
  const stirSp = Math.max(5, parseFloat(props.stirSp) || 15);

  const As = botN * (BAR_AREA_CM2[botDia] || 2.011) + (midN > 0 ? midN * (BAR_AREA_CM2[midDia] || 1.131) * 0.25 : 0);
  const AsPrime = topN * (BAR_AREA_CM2[topDia] || 2.011);
  const Av = 2 * (BAR_AREA_CM2[stirDia] || 0.283);

  const beta1 = fc <= 280 ? 0.85 : Math.max(0.65, 0.85 - 0.05 * ((fc - 280) / 70));
  const rhoBal = ((0.85 * fc) / fy) * beta1 * (6120 / (6120 + fy));
  const asEff = Math.min(As, 0.75 * rhoBal * b * d);
  const a = (asEff * fy) / (0.85 * fc * b);
  const phiMnKgM = Math.round((0.90 * asEff * fy * Math.max(0.55 * d, d - a / 2)) / 100);

  const Vc = 0.53 * Math.sqrt(fc) * b * d;
  const Vs = Math.min(2.12 * Math.sqrt(fc) * b * d, (Av * fyt * d) / stirSp);
  const phiVnKg = Math.round(0.85 * (Vc + Vs));

  return { b, h, d, dPrime, As, AsPrime, Av, stirSp, phiMnKgM, phiVnKg };
}

function slFormatBarThai(n, dia) {
  const mm = BAR_DIA_MM[dia] || 16;
  const prefix = dia.startsWith('RB') ? 'Ø' : 'DB';
  return `${n}-${prefix}${mm}มม.`;
}

function slBuildBeamSectionInnerSVG(props, showMuVu = true) {
  const calc = slCalcBeamSecMuVu(props);
  const b = calc.b, h = calc.h;
  const sc = 0.55; // mm on paper per cm of beam (~1:18-1:20 look)
  const bw = b * sc;
  const bh = h * sc;
  const ox = 16, oy = 12;
  const cov = 2.2;
  const sx = ox + cov, sy = oy + cov, sw = bw - cov * 2, sh = bh - cov * 2;

  const drawDots = (count, yPos) => {
    if (count <= 0) return '';
    if (count === 1) return `<circle cx="${(ox + bw / 2).toFixed(2)}" cy="${yPos.toFixed(2)}" r="1.25" fill="#0f172a"/>`;
    let s = '';
    for (let i = 0; i < count; i++) {
      const cx = (sx + 1.6) + (i / (count - 1)) * Math.max(1, sw - 3.2);
      s += `<circle cx="${cx.toFixed(2)}" cy="${yPos.toFixed(2)}" r="1.25" fill="#0f172a"/>`;
    }
    return s;
  };

  const topN = parseInt(props.topN, 10) || 2;
  const midN = parseInt(props.midN, 10) || 0;
  const botN = parseInt(props.botN, 10) || 3;
  const topLbl = slFormatBarThai(topN, props.topDia || 'DB16');
  const midLbl = midN > 0 ? slFormatBarThai(midN, props.midDia || 'DB16') : '';
  const botLbl = slFormatBarThai(botN, props.botDia || 'DB16');
  const stirMm = BAR_DIA_MM[props.stirDia || 'RB6'] || 6;
  const stirLbl = `ป.Ø${stirMm}มม.@${(calc.stirSp / 100).toFixed(2)}ม.`;

  const rx = ox + bw;
  const callX = rx + 6;

  return `
    <g>
      <!-- Dimension Top (b) -->
      <line x1="${ox}" y1="${oy - 4}" x2="${rx}" y2="${oy - 4}" stroke="#334155" stroke-width="0.25"/>
      <line x1="${ox}" y1="${oy - 5.5}" x2="${ox}" y2="${oy - 2.5}" stroke="#334155" stroke-width="0.25"/>
      <line x1="${rx}" y1="${oy - 5.5}" x2="${rx}" y2="${oy - 2.5}" stroke="#334155" stroke-width="0.25"/>
      <text x="${(ox + bw / 2).toFixed(2)}" y="${oy - 5.2}" text-anchor="middle" font-size="3.4" font-family="monospace" fill="#0f172a">${(b / 100).toFixed(2)}</text>

      <!-- Dimension Left (h) -->
      <line x1="${ox - 4.5}" y1="${oy}" x2="${ox - 4.5}" y2="${oy + bh}" stroke="#334155" stroke-width="0.25"/>
      <line x1="${ox - 6}" y1="${oy}" x2="${ox - 3}" y2="${oy}" stroke="#334155" stroke-width="0.25"/>
      <line x1="${ox - 6}" y1="${oy + bh}" x2="${ox - 3}" y2="${oy + bh}" stroke="#334155" stroke-width="0.25"/>
      <text x="${ox - 6.2}" y="${(oy + bh / 2).toFixed(2)}" text-anchor="middle" font-size="3.4" font-family="monospace" fill="#0f172a" transform="rotate(-90 ${ox - 6.2} ${(oy + bh / 2).toFixed(2)})">${(h / 100).toFixed(2)}</text>

      <!-- Concrete Outline & Stirrup -->
      <rect x="${ox}" y="${oy}" width="${bw}" height="${bh}" fill="#ffffff" stroke="#0f172a" stroke-width="0.6"/>
      <rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" fill="none" stroke="#1e293b" stroke-width="0.45" rx="0.8"/>
      <line x1="${sx + 0.5}" y1="${sy + 0.5}" x2="${sx + 2.5}" y2="${sy + 2.5}" stroke="#1e293b" stroke-width="0.45"/>

      <!-- Rebar Dots -->
      ${drawDots(topN, sy + 1.6)}
      ${midN > 0 ? drawDots(midN, sy + sh / 2) : ''}
      ${drawDots(botN, sy + sh - 1.6)}

      <!-- Callout Leader Lines & Text -->
      <line x1="${rx - 2}" y1="${sy + 1.6}" x2="${callX - 1}" y2="${oy + 2}" stroke="#475569" stroke-width="0.25"/>
      <text x="${callX}" y="${oy + 3.1}" font-size="3.6" font-weight="bold" font-family="sans-serif" fill="#0f172a">${topLbl}</text>

      <line x1="${rx - 0.5}" y1="${oy + bh * 0.42}" x2="${callX - 1}" y2="${oy + bh * 0.42}" stroke="#475569" stroke-width="0.25"/>
      <text x="${callX}" y="${oy + bh * 0.42 + 1.2}" font-size="3.3" font-family="sans-serif" fill="#1e293b">${stirLbl}</text>

      ${midN > 0 ? `
      <line x1="${rx - 2}" y1="${oy + bh * 0.60}" x2="${callX - 1}" y2="${oy + bh * 0.62}" stroke="#475569" stroke-width="0.25"/>
      <text x="${callX}" y="${oy + bh * 0.62 + 1.2}" font-size="3.4" font-weight="bold" font-family="sans-serif" fill="#0f172a">${midLbl}</text>` : ''}

      <line x1="${rx - 2}" y1="${sy + sh - 1.6}" x2="${callX - 1}" y2="${oy + bh - 1.2}" stroke="#475569" stroke-width="0.25"/>
      <text x="${callX}" y="${oy + bh}" font-size="3.6" font-weight="bold" font-family="sans-serif" fill="#0f172a">${botLbl}</text>

      <!-- Tag Header -->
      <text x="${(ox + bw / 2).toFixed(2)}" y="${oy + bh + 5.2}" text-anchor="middle" font-size="3.8" font-weight="bold" font-family="sans-serif" fill="#0f172a">${props.tag || 'B1'} (${b}×${h})</text>

      ${showMuVu ? `
      <text x="${(ox + bw / 2 + 8).toFixed(2)}" y="${oy + bh + 10.2}" text-anchor="middle" font-size="4.0" font-weight="bold" font-family="sans-serif" fill="#b91c1c">Mu = ${calc.phiMnKgM.toLocaleString()} kg-m</text>
      <text x="${(ox + bw / 2 + 8).toFixed(2)}" y="${oy + bh + 14.8}" text-anchor="middle" font-size="4.0" font-weight="bold" font-family="sans-serif" fill="#b91c1c">Vu = ${calc.phiVnKg.toLocaleString()} kg</text>
      ` : ''}
    </g>
  `;
}

function slBuildColumnTableInnerSVG() {
  const uniqueCols = [];
  const seen = new Set();
  columns.forEach(c => {
    const k = `${c.tag}|${c.size}|${c.mainBar}|${c.tieBar}`;
    if (!seen.has(k)) { seen.add(k); uniqueCols.push(c); }
  });
  const rows = uniqueCols.length > 0 ? uniqueCols.slice(0, 6) : [
    { tag: 'PC1', size: '0.25x0.25', mainBar: '4-DB16', tieBar: 'RB6@0.15' },
    { tag: 'C1', size: '0.20x0.20', mainBar: '4-DB16', tieBar: 'RB6@0.15' },
    { tag: 'C2', size: '0.25x0.25', mainBar: '6-DB16', tieBar: 'RB6@0.15' }
  ];
  const rowH = 12;
  const totalH = 14 + rows.length * rowH;
  let rowsSvg = '';
  rows.forEach((c, idx) => {
    const y = 14 + idx * rowH;
    rowsSvg += `
      <line x1="0" y1="${y}" x2="96" y2="${y}" stroke="#334155" stroke-width="0.3"/>
      <text x="8" y="${y + 7.5}" text-anchor="middle" font-size="3.6" font-weight="bold" fill="#0f172a">${c.tag}</text>
      <text x="27" y="${y + 7.5}" text-anchor="middle" font-size="3.3" font-family="monospace" fill="#1e293b">${c.size}</text>
      <rect x="42" y="${y + 2.2}" width="7.6" height="7.6" fill="#f8fafc" stroke="#0f172a" stroke-width="0.45"/>
      <circle cx="43.8" cy="${y + 4.0}" r="0.7" fill="#0f172a"/><circle cx="47.8" cy="${y + 4.0}" r="0.7" fill="#0f172a"/>
      <circle cx="43.8" cy="${y + 8.0}" r="0.7" fill="#0f172a"/><circle cx="47.8" cy="${y + 8.0}" r="0.7" fill="#0f172a"/>
      <text x="73" y="${y + 5.5}" text-anchor="middle" font-size="3.2" font-weight="bold" fill="#0f172a">${c.mainBar}</text>
      <text x="73" y="${y + 9.8}" text-anchor="middle" font-size="3.0" fill="#334155">ป.${c.tieBar}</text>`;
  });
  return `
    <g>
      <rect x="0" y="0" width="96" height="${totalH}" fill="#ffffff" stroke="#0f172a" stroke-width="0.6"/>
      <rect x="0" y="0" width="96" height="14" fill="#f1f5f9" stroke="#0f172a" stroke-width="0.5"/>
      <text x="48" y="5.5" text-anchor="middle" font-size="3.8" font-weight="bold" fill="#0f172a">ตารางรายละเอียดเสา คสล. (COLUMN SCHEDULE)</text>
      <line x1="0" y1="8" x2="96" y2="8" stroke="#334155" stroke-width="0.3"/>
      <text x="8" y="12.2" text-anchor="middle" font-size="3.1" font-weight="bold">เบอร์</text>
      <text x="27" y="12.2" text-anchor="middle" font-size="3.1" font-weight="bold">ขนาด (ม.)</text>
      <text x="46" y="12.2" text-anchor="middle" font-size="3.1" font-weight="bold">รูปตัด</text>
      <text x="73" y="12.2" text-anchor="middle" font-size="3.1" font-weight="bold">เหล็กเสริมแกน &amp; ปลอก</text>
      <line x1="16" y1="8" x2="16" y2="${totalH}" stroke="#334155" stroke-width="0.25"/>
      <line x1="38" y1="8" x2="38" y2="${totalH}" stroke="#334155" stroke-width="0.25"/>
      <line x1="54" y1="8" x2="54" y2="${totalH}" stroke="#334155" stroke-width="0.25"/>
      ${rowsSvg}
    </g>`;
}

function slBuildFootingDetailInnerSVG(f) {
  const fObj = f || footings[0] || { tag: 'F1', w: 1.30, l: 1.30, d: 0.30, pileCount: 0, botBar: 'DB12', botSpace: 0.15 };
  const { w, l, d } = getFootingDims(fObj);
  const isPile = (fObj.pileCount || 0) > 0;
  return `
    <g>
      <rect x="0" y="0" width="92" height="58" fill="#ffffff" stroke="#cbd5e1" stroke-width="0.3" stroke-dasharray="1.5,1.5"/>
      <text x="46" y="5.5" text-anchor="middle" font-size="3.8" font-weight="bold" fill="#0f172a">แบบขยายฐานราก ${fObj.tag} (${w.toFixed(2)}×${l.toFixed(2)}×${d.toFixed(2)} ม.)</text>
      <!-- Plan View -->
      <rect x="10" y="12" width="30" height="30" fill="#f8fafc" stroke="#0f172a" stroke-width="0.55"/>
      <line x1="12" y1="17" x2="38" y2="17" stroke="#dc2626" stroke-width="0.3"/>
      <line x1="12" y1="22" x2="38" y2="22" stroke="#dc2626" stroke-width="0.3"/>
      <line x1="12" y1="27" x2="38" y2="27" stroke="#dc2626" stroke-width="0.3"/>
      <line x1="12" y1="32" x2="38" y2="32" stroke="#dc2626" stroke-width="0.3"/>
      <line x1="12" y1="37" x2="38" y2="37" stroke="#dc2626" stroke-width="0.3"/>
      <line x1="15" y1="14" x2="15" y2="40" stroke="#2563eb" stroke-width="0.3"/>
      <line x1="20" y1="14" x2="20" y2="40" stroke="#2563eb" stroke-width="0.3"/>
      <line x1="25" y1="14" x2="25" y2="40" stroke="#2563eb" stroke-width="0.3"/>
      <line x1="30" y1="14" x2="30" y2="40" stroke="#2563eb" stroke-width="0.3"/>
      <line x1="35" y1="14" x2="35" y2="40" stroke="#2563eb" stroke-width="0.3"/>
      <rect x="21.5" y="23.5" width="7" height="7" fill="#cbd5e1" stroke="#0f172a" stroke-width="0.45"/>
      <text x="25" y="47" text-anchor="middle" font-size="3.2" font-weight="bold">PLAN 1:25</text>

      <!-- Section View -->
      <rect x="61" y="11" width="8" height="16" fill="#e2e8f0" stroke="#0f172a" stroke-width="0.45"/>
      <rect x="50" y="27" width="30" height="10" fill="#f8fafc" stroke="#0f172a" stroke-width="0.55"/>
      <rect x="48" y="37" width="34" height="2.5" fill="#cbd5e1" stroke="#475569" stroke-width="0.3"/>
      <line x1="52" y1="34.5" x2="78" y2="34.5" stroke="#dc2626" stroke-width="0.6"/>
      <line x1="52" y1="34.5" x2="52" y2="29.5" stroke="#dc2626" stroke-width="0.6"/>
      <line x1="78" y1="34.5" x2="78" y2="29.5" stroke="#dc2626" stroke-width="0.6"/>
      ${isPile ? `<rect x="62" y="34.5" width="6" height="10" fill="#94a3b8" stroke="#0f172a" stroke-width="0.4"/>` : ''}
      <text x="65" y="47" text-anchor="middle" font-size="3.2" font-weight="bold">SECTION 1:25</text>
      <text x="46" y="54" text-anchor="middle" font-size="3.3" font-weight="bold" fill="#1e3a8a">ตะแกรงล่าง ${fObj.botBar || 'DB12'}@${(fObj.botSpace || 0.15).toFixed(2)} ม. (2 ทิศ) | ${isPile ? `เสาเข็ม ${fObj.pileCount} ต้น (${fObj.pileSize || 'I-0.22'})` : `ฐานแผ่ คสล. (ทรายหยาบ+ลีน 5 ซม.)`}</text>
    </g>`;
}

function slGetBuiltInLibraryItems() {
  const list = [];
  const seenBeams = new Set();
  beams.forEach(b => {
    const [bw, bd] = b.size.split('x').map(Number);
    const det = computeBeamRebarDetail(b);
    const key = `${b.tag}_${Math.round(bw*100)}x${Math.round(bd*100)}_${b.topBar}_${b.botBar}_${b.stirrup}`;
    if (!seenBeams.has(key)) {
      seenBeams.add(key);
      list.push({
        libId: 'mdl_' + key,
        name: `${b.tag} (${Math.round(bw*100)}×${Math.round(bd*100)})`,
        sub: `จากผังจริง | บน ${b.topBar} / ล่าง ${b.botBar}`,
        type: 'beam_sec',
        badge: 'Calc Mu/Vu',
        wMm: 62, hMm: 46,
        props: {
          tag: b.tag, b: Math.round(bw * 100), h: Math.round(bd * 100),
          d: Math.round(bd * 100) - 5, dPrime: 5,
          topN: det.top.n, topDia: det.top.dia, midN: 0, midDia: 'DB12',
          botN: det.bot.n, botDia: det.bot.dia,
          stirDia: det.sDia, stirSp: Math.round(det.sSpace * 100),
          showMuVu: true
        }
      });
    }
  });

  const stdPresets = [
    { name: 'B15x30_01', tag: 'B15×30', b: 15, h: 30, topN: 2, topDia: 'DB12', midN: 0, midDia: 'DB12', botN: 2, botDia: 'DB12', stirDia: 'RB6', stirSp: 15 },
    { name: 'B20x40_02', tag: 'B20×40', b: 20, h: 40, topN: 2, topDia: 'DB12', midN: 1, midDia: 'DB12', botN: 2, botDia: 'DB12', stirDia: 'RB6', stirSp: 15 },
    { name: 'B20x40_03', tag: 'B20×40', b: 20, h: 40, topN: 2, topDia: 'DB16', midN: 1, midDia: 'DB16', botN: 2, botDia: 'DB16', stirDia: 'RB6', stirSp: 15 },
    { name: 'B20x40_04', tag: 'B20×40', b: 20, h: 40, topN: 2, topDia: 'DB16', midN: 2, midDia: 'DB16', botN: 2, botDia: 'DB16', stirDia: 'RB6', stirSp: 15 },
    { name: 'B20x40_05', tag: 'B20×40', b: 20, h: 40, topN: 2, topDia: 'DB16', midN: 0, midDia: 'DB16', botN: 3, botDia: 'DB16', stirDia: 'RB9', stirSp: 15 }
  ];
  stdPresets.forEach(p => {
    list.push({
      libId: 'std_' + p.name,
      name: p.name,
      sub: `Src 1:20 • ${p.b}×${p.h} cm`,
      type: 'beam_sec',
      badge: 'Calc Mu/Vu',
      wMm: 62, hMm: 46,
      props: { ...p, d: p.h - 5, dPrime: 5, showMuVu: true }
    });
  });

  list.push({
    libId: 'col_tbl_01',
    name: 'Column_Table_01',
    sub: 'Src 1:20 • ตารางเสา คสล.',
    type: 'col_table',
    badge: 'Schedule',
    wMm: 96, hMm: 52,
    props: {}
  });

  const fSample = footings[0] || { tag: 'F1', w: 1.30, l: 1.30, d: 0.30, pileCount: 0, botBar: 'DB12', botSpace: 0.15 };
  list.push({
    libId: 'ftg_det_01',
    name: `${fSample.tag} (${(fSample.w||1.3).toFixed(2)}×${(fSample.l||1.3).toFixed(2)}×${(fSample.d||0.3).toFixed(2)})`,
    sub: 'Src 1:25 • แปลน+รูปตัดฐานราก',
    type: 'footing_det',
    badge: 'Footing',
    wMm: 92, hMm: 58,
    props: { footingTag: fSample.tag }
  });

  return list;
}

function openSheetLayoutStudioModal() {
  const modal = document.getElementById('sheet-layout-modal');
  if (!modal) return;
  modal.classList.remove('hidden');
  document.getElementById('sl-meta-project').value = projectName || 'อาคารพักอาศัย คสล. 2 ชั้น';
  const activeSh = slState.sheets[slState.activeSheetIdx] || slState.sheets[0];
  if (activeSh.items.length === 0) slAutoPopulateFromModel(true);
  slSyncMetaInputs();
  slRenderAll();
  slZoomFit();
}

function closeSheetLayoutStudioModal() {
  const modal = document.getElementById('sheet-layout-modal');
  if (modal) modal.classList.add('hidden');
}

function slAutoPopulateFromModel(silent = false) {
  const sh = slState.sheets[slState.activeSheetIdx];
  if (!sh) return;
  sh.items = [];
  const builtIn = slGetBuiltInLibraryItems();
  const beamItems = builtIn.filter(x => x.type === 'beam_sec').slice(0, 6);
  beamItems.forEach((bItem, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    sh.items.push({
      id: 'it_' + Date.now() + '_' + idx,
      name: bItem.name,
      type: bItem.type,
      x: 20 + col * 85,
      y: 20 + row * 68,
      sourceScale: 20,
      scaleFactor: 1.0,
      originPreset: 'Top-Left',
      wMm: bItem.wMm,
      hMm: bItem.hMm,
      props: JSON.parse(JSON.stringify(bItem.props))
    });
  });

  const colTbl = builtIn.find(x => x.type === 'col_table');
  if (colTbl) {
    sh.items.push({
      id: 'it_col_' + Date.now(),
      name: colTbl.name,
      type: 'col_table',
      x: 280, y: 20,
      sourceScale: 20, scaleFactor: 1.0, originPreset: 'Top-Left',
      wMm: colTbl.wMm, hMm: colTbl.hMm, props: {}
    });
  }

  const ftgDet = builtIn.find(x => x.type === 'footing_det');
  if (ftgDet) {
    sh.items.push({
      id: 'it_ftg_' + Date.now(),
      name: ftgDet.name,
      type: 'footing_det',
      x: 20, y: 165,
      sourceScale: 25, scaleFactor: 1.0, originPreset: 'Top-Left',
      wMm: ftgDet.wMm, hMm: ftgDet.hMm, props: JSON.parse(JSON.stringify(ftgDet.props))
    });
  }

  slState.selectedItemId = sh.items[0] ? sh.items[0].id : null;
  if (!silent) slRenderAll();
}

function slSetLibTab(tab) {
  slState.libTab = tab;
  document.getElementById('sl-lib-tab-builtin').className = tab === 'builtin'
    ? 'py-1 rounded bg-blue-600 text-white transition'
    : 'py-1 rounded text-slate-400 hover:text-white transition';
  document.getElementById('sl-lib-tab-imported').className = tab === 'imported'
    ? 'py-1 rounded bg-blue-600 text-white transition'
    : 'py-1 rounded text-slate-400 hover:text-white transition';
  slRenderLibrary();
}

function slPlaceFromLibrary(libId) {
  const sh = slState.sheets[slState.activeSheetIdx];
  if (!sh) return;
  let srcItem = slGetBuiltInLibraryItems().find(x => x.libId === libId);
  let isImp = false;
  if (!srcItem) {
    srcItem = slState.importedAssets.find(x => x.id === libId);
    isImp = true;
  }
  if (!srcItem) return;

  const offset = (sh.items.length % 5) * 12;
  const newItem = isImp ? {
    id: 'it_' + Date.now() + '_' + Math.floor(Math.random() * 999),
    name: srcItem.name,
    type: srcItem.kind === 'svg' ? 'imported_svg' : 'imported_img',
    assetId: srcItem.id,
    x: 30 + offset, y: 30 + offset,
    sourceScale: 20, scaleFactor: 1.0, originPreset: 'Top-Left',
    wMm: srcItem.wMm || 80, hMm: srcItem.hMm || 60,
    props: {}
  } : {
    id: 'it_' + Date.now() + '_' + Math.floor(Math.random() * 999),
    name: srcItem.name,
    type: srcItem.type,
    x: 30 + offset, y: 30 + offset,
    sourceScale: 20, scaleFactor: 1.0, originPreset: 'Top-Left',
    wMm: srcItem.wMm, hMm: srcItem.hMm,
    props: JSON.parse(JSON.stringify(srcItem.props))
  };

  sh.items.push(newItem);
  slState.selectedItemId = newItem.id;
  slRenderAll();
}

function slHandleImportAssets(ev) {
  const files = Array.from(ev.target.files || []);
  if (files.length === 0) return;
  files.forEach(file => {
    const reader = new FileReader();
    const isSvg = file.name.toLowerCase().endsWith('.svg') || file.type === 'image/svg+xml';
    reader.onload = (e) => {
      const content = e.target.result;
      const id = 'imp_' + Date.now() + '_' + Math.floor(Math.random() * 9999);
      slState.importedAssets.push({
        id, name: file.name, kind: isSvg ? 'svg' : 'img',
        content, wMm: 85, hMm: 60
      });
      document.getElementById('sl-imp-count').innerText = slState.importedAssets.length;
      slSetLibTab('imported');
    };
    if (isSvg) reader.readAsText(file, 'utf-8');
    else reader.readAsDataURL(file);
  });
  ev.target.value = '';
}

function slRenderLibrary() {
  const box = document.getElementById('sl-library-list');
  if (!box) return;
  document.getElementById('sl-imp-count').innerText = slState.importedAssets.length;

  if (slState.libTab === 'builtin') {
    const items = slGetBuiltInLibraryItems();
    box.innerHTML = items.map(it => `
      <div onclick="slPlaceFromLibrary('${it.libId}')" class="bg-slate-800/80 hover:bg-slate-700/90 border border-slate-700 hover:border-sky-500 rounded-xl p-2 cursor-pointer transition flex items-center gap-2.5">
        <div class="w-11 h-11 rounded-lg bg-white border border-slate-300 flex items-center justify-center shrink-0 overflow-hidden">
          <span class="text-lg">${it.type === 'beam_sec' ? '📐' : (it.type === 'col_table' ? '🏛️' : '🧱')}</span>
        </div>
        <div class="min-w-0 flex-1">
          <div class="font-bold text-slate-100 text-[11px] truncate">${it.name}</div>
          <div class="text-[9.5px] text-slate-400 truncate">${it.sub}</div>
          <span class="inline-block mt-1 px-1.5 py-0.5 rounded bg-emerald-900/70 border border-emerald-600/50 text-emerald-300 font-mono text-[9px] font-bold">${it.badge}</span>
        </div>
      </div>
    `).join('');
  } else {
    if (slState.importedAssets.length === 0) {
      box.innerHTML = `<div class="text-center text-slate-500 text-[11px] py-8 px-3">ยังไม่มีไฟล์ที่นำเข้า<br/>กดปุ่ม <b>เลือกไฟล์ .svg / .png</b> ด้านล่างเพื่อเพิ่มเข้าไลบรารี</div>`;
    } else {
      box.innerHTML = slState.importedAssets.map(a => `
        <div onclick="slPlaceFromLibrary('${a.id}')" class="bg-slate-800/80 hover:bg-slate-700/90 border border-slate-700 hover:border-sky-500 rounded-xl p-2 cursor-pointer transition flex items-center gap-2.5">
          <div class="w-11 h-11 rounded-lg bg-white border border-slate-300 flex items-center justify-center shrink-0 overflow-hidden text-slate-800 font-mono text-[9px] font-bold">
            ${a.kind === 'svg' ? 'SVG' : 'IMG'}
          </div>
          <div class="min-w-0 flex-1">
            <div class="font-bold text-slate-100 text-[11px] truncate">${a.name}</div>
            <div class="text-[9.5px] text-slate-400">Embedded • ${a.wMm}×${a.hMm} mm</div>
            <span class="inline-block mt-1 px-1.5 py-0.5 rounded bg-sky-900/70 border border-sky-600/50 text-sky-300 font-mono text-[9px] font-bold">วางลงแผ่น</span>
          </div>
        </div>
      `).join('');
    }
  }
}

function slRenderSheetSVG(forPrint = false) {
  const paper = SL_PAPERS[slState.paper] || SL_PAPERS.A3L;
  const sh = slState.sheets[slState.activeSheetIdx] || slState.sheets[0];
  const W = paper.w, H = paper.h;

  // Grid Pattern (hidden on print)
  let gridSvg = '';
  if (!forPrint && slState.showGrid) {
    gridSvg = `
      <defs>
        <pattern id="slGrid10" width="10" height="10" patternUnits="userSpaceOnUse">
          <path d="M 10 0 L 0 0 0 10" fill="none" stroke="#e2e8f0" stroke-width="0.25"/>
        </pattern>
      </defs>
      <rect x="0" y="0" width="${W}" height="${H}" fill="url(#slGrid10)"/>`;
  }

  // Outer & Inner Architectural Border + Title Block
  const m = 8;
  const tbW = 115, tbH = 34;
  const tbX = W - m - tbW, tbY = H - m - tbH;
  const gInfo = DPT_1101_GRADES[concreteGradeDPT] || DPT_1101_GRADES['ค4'];
  const frameSvg = `
    <rect x="${m}" y="${m}" width="${W - 2*m}" height="${H - 2*m}" fill="none" stroke="#0f172a" stroke-width="0.7"/>
    <rect x="${m + 1.5}" y="${m + 1.5}" width="${W - 2*m - 3}" height="${H - 2*m - 3}" fill="none" stroke="#0f172a" stroke-width="0.25"/>
    <!-- Master Title Block -->
    <g>
      <rect x="${tbX}" y="${tbY}" width="${tbW}" height="${tbH}" fill="#ffffff" stroke="#0f172a" stroke-width="0.6"/>
      <line x1="${tbX}" y1="${tbY + 11}" x2="${tbX + tbW}" y2="${tbY + 11}" stroke="#0f172a" stroke-width="0.35"/>
      <line x1="${tbX}" y1="${tbY + 22}" x2="${tbX + tbW}" y2="${tbY + 22}" stroke="#0f172a" stroke-width="0.35"/>
      <line x1="${tbX + 82}" y1="${tbY + 11}" x2="${tbX + 82}" y2="${tbY + tbH}" stroke="#0f172a" stroke-width="0.35"/>
      <text x="${tbX + 3}" y="${tbY + 4.5}" font-size="2.6" fill="#64748b">PROJECT NAME / ชื่อโครงการ:</text>
      <text x="${tbX + 3}" y="${tbY + 9.2}" font-size="4.2" font-weight="bold" fill="#0f172a">${(projectName || '').slice(0, 42)}</text>
      <text x="${tbX + 3}" y="${tbY + 15.2}" font-size="2.6" fill="#64748b">DRAWING TITLE / รายละเอียดแผ่นแบบ:</text>
      <text x="${tbX + 3}" y="${tbY + 19.8}" font-size="3.4" font-weight="bold" fill="#1e293b">${(sh.title || '').slice(0, 38)}</text>
      <text x="${tbX + 3}" y="${tbY + 26.2}" font-size="2.6" fill="#64748b">ENGINEER / SPEC:</text>
      <text x="${tbX + 3}" y="${tbY + 31.0}" font-size="3.0" font-family="monospace" fill="#0f172a">${projectEngineer || 'วิศวกรผู้ออกแบบ'} | ${gInfo.label} (fc'=${gInfo.cylKsc})</text>
      <text x="${tbX + 98.5}" y="${tbY + 15.2}" text-anchor="middle" font-size="2.6" fill="#64748b">SHEET NO.</text>
      <text x="${tbX + 98.5}" y="${tbY + 28.5}" text-anchor="middle" font-size="7.5" font-weight="bold" font-family="monospace" fill="#0f172a">${sh.id}</text>
    </g>`;

  // Placed Items
  let itemsSvg = '';
  sh.items.forEach(it => {
    const sc = Math.max(0.2, parseFloat(it.scaleFactor) || 1.0);
    let inner = '';
    if (it.type === 'beam_sec') {
      inner = slBuildBeamSectionInnerSVG(it.props, it.props.showMuVu !== false);
    } else if (it.type === 'col_table') {
      inner = slBuildColumnTableInnerSVG();
    } else if (it.type === 'footing_det') {
      const matchF = footings.find(f => f.tag === it.props.footingTag) || footings[0];
      inner = slBuildFootingDetailInnerSVG(matchF);
    } else if (it.type === 'imported_svg') {
      const asset = slState.importedAssets.find(a => a.id === it.assetId);
      if (asset) {
        const b64 = btoa(unescape(encodeURIComponent(asset.content)));
        inner = `<image href="data:image/svg+xml;base64,${b64}" x="0" y="0" width="${it.wMm}" height="${it.hMm}" preserveAspectRatio="xMidYMid meet"/>`;
      } else {
        inner = `<rect x="0" y="0" width="${it.wMm}" height="${it.hMm}" fill="#fee2e2" stroke="#dc2626" stroke-width="0.5"/><text x="${it.wMm/2}" y="${it.hMm/2}" text-anchor="middle" font-size="3.5" fill="#991b1b">Missing SVG</text>`;
      }
    } else if (it.type === 'imported_img') {
      const asset = slState.importedAssets.find(a => a.id === it.assetId);
      if (asset) {
        inner = `<image href="${asset.content}" x="0" y="0" width="${it.wMm}" height="${it.hMm}" preserveAspectRatio="xMidYMid meet"/>`;
      }
    }

    const isSel = !forPrint && slState.selectedItemId === it.id;
    const selBox = isSel
      ? `<rect x="-2" y="-2" width="${it.wMm + 4}" height="${it.hMm + 4}" fill="rgba(59,130,246,0.06)" stroke="#2563eb" stroke-width="0.7" stroke-dasharray="2,1.2"/>
         <circle cx="-2" cy="-2" r="1.4" fill="#2563eb"/><circle cx="${it.wMm + 2}" cy="-2" r="1.4" fill="#2563eb"/>
         <circle cx="-2" cy="${it.hMm + 2}" r="1.4" fill="#2563eb"/><circle cx="${it.wMm + 2}" cy="${it.hMm + 2}" r="1.4" fill="#2563eb"/>`
      : (!forPrint ? `<rect x="-1" y="-1" width="${it.wMm + 2}" height="${it.hMm + 2}" fill="transparent" stroke="transparent"/>` : '');

    itemsSvg += `
      <g data-sl-id="${it.id}" transform="translate(${it.x.toFixed(1)}, ${it.y.toFixed(1)}) scale(${sc.toFixed(3)})" style="${forPrint ? '' : 'cursor:move;'}">
        ${selBox}
        ${inner}
      </g>`;
  });

  const showDraft = !(typeof window !== 'undefined' && window.rcHideDraftStamp);
  const draftStampSvg = showDraft
    ? `<g pointer-events="none">
        <rect x="${m + 3}" y="${H - m - 9.5}" width="118" height="6.8" rx="1.2" fill="#fff1f2" stroke="#dc2626" stroke-width="0.45"/>
        <text x="${m + 5.5}" y="${H - m - 5.0}" font-size="2.7" font-weight="bold" fill="#b91c1c" font-family="system-ui, sans-serif">NOT FOR ISSUE — แบบช่วยออกแบบ ห้ามใช้ก่อสร้างจนกว่าวิศวกรจะลงนาม</text>
      </g>`
    : '';
  const fullInner = gridSvg + frameSvg + itemsSvg + draftStampSvg;
  if (forPrint) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}mm" height="${H}mm" style="display:block;background:#fff;">${fullInner}</svg>`;
  }

  const svgEl = document.getElementById('sl-svg-canvas');
  if (svgEl) {
    svgEl.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svgEl.style.width = `${Math.round(W * 2.35 * slState.zoom)}px`;
    svgEl.style.height = `${Math.round(H * 2.35 * slState.zoom)}px`;
    svgEl.innerHTML = fullInner;
  }
  document.getElementById('sl-zoom-label').innerText = `${Math.round(slState.zoom * 100)}%`;
  const cpSheetNoEl = document.getElementById('cp-btn-sheet-no');
  if (cpSheetNoEl && sh && sh.id) cpSheetNoEl.innerText = sh.id;
}

function slRenderInspector() {
  const box = document.getElementById('sl-inspector-body');
  const badge = document.getElementById('sl-sel-badge');
  const sh = slState.sheets[slState.activeSheetIdx];
  const it = sh ? sh.items.find(x => x.id === slState.selectedItemId) : null;

  if (!it) {
    badge.innerText = 'ไม่ได้เลือก';
    box.innerHTML = `<div class="bg-slate-950/70 border border-slate-800 rounded-xl p-4 text-center text-slate-400 text-[11px]">คลิกที่วัตถุบนแผ่นแบบเพื่อปรับตำแหน่ง มาตราส่วน หรือแก้ไขเหล็กเสริมคาน</div>`;
    return;
  }

  badge.innerText = it.name;
  let beamPanelHtml = '';
  if (it.type === 'beam_sec') {
    const calc = slCalcBeamSecMuVu(it.props);
    const diaOpts = ['DB12', 'DB16', 'DB20', 'DB25'];
    const stirOpts = ['RB6', 'RB9'];
    beamPanelHtml = `
      <div class="bg-slate-950 border border-slate-700/80 rounded-xl p-2.5 space-y-2">
        <div class="flex items-center justify-between">
          <span class="text-[10.5px] font-black text-emerald-400 uppercase">BEAM PROPERTIES (CM)</span>
          <span class="text-[9.5px] font-mono bg-emerald-950 text-emerald-300 border border-emerald-700 px-1.5 py-0.5 rounded">คำนวณอัตโนมัติ</span>
        </div>
        <div class="grid grid-cols-4 gap-1 font-mono text-[10.5px]">
          <div><label class="text-slate-400 text-[9px] block">b</label><input type="number" step="5" value="${it.props.b}" oninput="slUpdateBeamProp('b', this.value)" class="w-full bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-white"/></div>
          <div><label class="text-slate-400 text-[9px] block">h</label><input type="number" step="5" value="${it.props.h}" oninput="slUpdateBeamProp('h', this.value)" class="w-full bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-white"/></div>
          <div><label class="text-slate-400 text-[9px] block">d</label><input type="number" step="1" value="${it.props.d}" oninput="slUpdateBeamProp('d', this.value)" class="w-full bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-white"/></div>
          <div><label class="text-slate-400 text-[9px] block">d'</label><input type="number" step="1" value="${it.props.dPrime}" oninput="slUpdateBeamProp('dPrime', this.value)" class="w-full bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-white"/></div>
        </div>
        <div class="grid grid-cols-2 gap-1.5 font-mono text-[10.5px]">
          <div>
            <label class="text-slate-400 text-[9px] block">เหล็กบน (Top)</label>
            <div class="flex gap-1">
              <input type="number" min="2" max="8" value="${it.props.topN}" oninput="slUpdateBeamProp('topN', this.value)" class="w-10 bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-white"/>
              <select onchange="slUpdateBeamProp('topDia', this.value, false)" class="flex-1 bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-white">${diaOpts.map(d=>`<option value="${d}" ${it.props.topDia===d?'selected':''}>${d}</option>`).join('')}</select>
            </div>
          </div>
          <div>
            <label class="text-slate-400 text-[9px] block">เหล็กล่าง (Bot)</label>
            <div class="flex gap-1">
              <input type="number" min="2" max="8" value="${it.props.botN}" oninput="slUpdateBeamProp('botN', this.value)" class="w-10 bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-white"/>
              <select onchange="slUpdateBeamProp('botDia', this.value, false)" class="flex-1 bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-white">${diaOpts.map(d=>`<option value="${d}" ${it.props.botDia===d?'selected':''}>${d}</option>`).join('')}</select>
            </div>
          </div>
          <div>
            <label class="text-slate-400 text-[9px] block">เสริมกลาง (Mid)</label>
            <div class="flex gap-1">
              <input type="number" min="0" max="4" value="${it.props.midN || 0}" oninput="slUpdateBeamProp('midN', this.value)" class="w-10 bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-white"/>
              <select onchange="slUpdateBeamProp('midDia', this.value, false)" class="flex-1 bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-white">${diaOpts.map(d=>`<option value="${d}" ${(it.props.midDia||'DB16')===d?'selected':''}>${d}</option>`).join('')}</select>
            </div>
          </div>
          <div>
            <label class="text-slate-400 text-[9px] block">ปลอก @ (cm)</label>
            <div class="flex gap-1">
              <select onchange="slUpdateBeamProp('stirDia', this.value, false)" class="w-14 bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-white">${stirOpts.map(d=>`<option value="${d}" ${it.props.stirDia===d?'selected':''}>${d}</option>`).join('')}</select>
              <input type="number" min="5" max="30" step="2.5" value="${it.props.stirSp}" oninput="slUpdateBeamProp('stirSp', this.value)" class="flex-1 bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-white"/>
            </div>
          </div>
        </div>
        <div class="grid grid-cols-3 gap-1 bg-slate-900/90 border border-slate-800 rounded-lg p-1.5 font-mono text-[10px] text-center">
          <div><span class="text-slate-400 block">As</span><b class="text-sky-300">${calc.As.toFixed(2)}</b></div>
          <div><span class="text-slate-400 block">A's</span><b class="text-amber-300">${calc.AsPrime.toFixed(2)}</b></div>
          <div><span class="text-slate-400 block">Av</span><b class="text-emerald-300">${calc.Av.toFixed(2)}</b></div>
        </div>
        <div class="bg-rose-950/50 border border-rose-700/60 rounded-lg px-2 py-1.5 font-mono text-[11px] flex justify-between">
          <span class="text-rose-200 font-bold">Mu = ${calc.phiMnKgM.toLocaleString()}</span>
          <span class="text-rose-200 font-bold">Vu = ${calc.phiVnKg.toLocaleString()}</span>
        </div>
        <label class="flex items-center gap-1.5 text-[11px] text-emerald-300 cursor-pointer font-bold">
          <input type="checkbox" ${it.props.showMuVu !== false ? 'checked' : ''} onchange="slUpdateBeamProp('showMuVu', this.checked, false)" class="rounded text-emerald-500"/>
          <span>แสดงค่า Mu, Vu ใต้หน้าตัดคาน</span>
        </label>
      </div>`;
  }

  box.innerHTML = `
    <div class="bg-slate-950 border border-slate-800 rounded-xl p-2.5 space-y-2">
      <div>
        <label class="text-[10px] text-slate-400 block">ชื่อวัตถุ (LABEL)</label>
        <input type="text" value="${it.name}" oninput="slUpdateSelectedField('name', this.value, false)" class="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs font-bold text-white"/>
      </div>
      <div class="grid grid-cols-2 gap-1.5 font-mono">
        <div><label class="text-[10px] text-slate-400 block">X (mm)</label><input type="number" step="5" value="${Math.round(it.x)}" oninput="slUpdateSelectedField('x', this.value)" class="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-white"/></div>
        <div><label class="text-[10px] text-slate-400 block">Y (mm)</label><input type="number" step="5" value="${Math.round(it.y)}" oninput="slUpdateSelectedField('y', this.value)" class="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-white"/></div>
      </div>
      <div class="grid grid-cols-2 gap-1.5 font-mono">
        <div><label class="text-[10px] text-slate-400 block">Source Scale (1:N)</label><input type="number" step="5" min="5" value="${it.sourceScale || 20}" oninput="slUpdateSelectedField('sourceScale', this.value)" class="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-white"/></div>
        <div><label class="text-[10px] text-slate-400 block">Scale Factor (×)</label><input type="number" step="0.1" min="0.2" max="4" value="${it.scaleFactor || 1.0}" oninput="slUpdateSelectedField('scaleFactor', this.value)" class="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-amber-300 font-bold"/></div>
      </div>
    </div>
    ${beamPanelHtml}
    <div class="grid grid-cols-4 gap-1">
      <button onclick="slReorderSelected(1)" class="bg-slate-800 hover:bg-slate-700 border border-slate-700 py-1 rounded text-[10.5px] font-bold">↑ Front</button>
      <button onclick="slReorderSelected(-1)" class="bg-slate-800 hover:bg-slate-700 border border-slate-700 py-1 rounded text-[10.5px] font-bold">↓ Back</button>
      <button onclick="slDupSelected()" class="bg-slate-800 hover:bg-slate-700 border border-slate-700 py-1 rounded text-[10.5px] font-bold text-sky-300">📋 Dup</button>
      <button onclick="slDeleteSelected()" class="bg-rose-900/80 hover:bg-rose-700 border border-rose-700 py-1 rounded text-[10.5px] font-bold text-rose-100">🗑️ Del</button>
    </div>
  `;
}

function slRenderSheetTabs() {
  const box = document.getElementById('sl-sheet-tabs');
  if (!box) return;
  box.innerHTML = slState.sheets.map((sh, idx) => `
    <button onclick="slSelectSheet(${idx})" class="px-2.5 py-1 rounded-md font-mono font-bold transition ${idx === slState.activeSheetIdx ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-white'}">
      ${sh.id} (${slState.paper})
    </button>
  `).join('');
}

function slSyncMetaInputs() {
  const sh = slState.sheets[slState.activeSheetIdx];
  if (!sh) return;
  document.getElementById('sl-meta-project').value = projectName || '';
  document.getElementById('sl-meta-sheetno').value = sh.id || 'S-01';
  document.getElementById('sl-meta-title').value = sh.title || '';
}

function slUpdateMeta() {
  const sh = slState.sheets[slState.activeSheetIdx];
  if (!sh) return;
  projectName = document.getElementById('sl-meta-project').value || projectName;
  if (document.getElementById('project-name')) document.getElementById('project-name').value = projectName;
  sh.id = document.getElementById('sl-meta-sheetno').value || sh.id;
  sh.title = document.getElementById('sl-meta-title').value || '';
  slRenderSheetTabs();
  slRenderSheetSVG();
}

function slRenderAll() {
  slRenderLibrary();
  slRenderSheetTabs();
  slRenderSheetSVG();
  slRenderInspector();
}

function slUpdateSelectedField(key, val, isNum = true) {
  const sh = slState.sheets[slState.activeSheetIdx];
  const it = sh ? sh.items.find(x => x.id === slState.selectedItemId) : null;
  if (!it) return;
  it[key] = isNum ? (parseFloat(val) || 0) : val;
  if (key === 'name' && it.type === 'beam_sec') it.props.tag = val;
  slRenderSheetSVG();
}

function slUpdateBeamProp(key, val, isNum = true) {
  const sh = slState.sheets[slState.activeSheetIdx];
  const it = sh ? sh.items.find(x => x.id === slState.selectedItemId) : null;
  if (!it || !it.props) return;
  it.props[key] = isNum ? (parseFloat(val) || 0) : val;
  if (key === 'h' && (!it.props.d || it.props.d >= it.props.h)) it.props.d = Math.max(10, it.props.h - 5);
  slRenderSheetSVG();
  slRenderInspector();
}

function slReorderSelected(dir) {
  const sh = slState.sheets[slState.activeSheetIdx];
  if (!sh) return;
  const idx = sh.items.findIndex(x => x.id === slState.selectedItemId);
  if (idx === -1) return;
  const next = idx + dir;
  if (next < 0 || next >= sh.items.length) return;
  const [mv] = sh.items.splice(idx, 1);
  sh.items.splice(next, 0, mv);
  slRenderSheetSVG();
}

function slDupSelected() {
  const sh = slState.sheets[slState.activeSheetIdx];
  const it = sh ? sh.items.find(x => x.id === slState.selectedItemId) : null;
  if (!it) return;
  const copy = JSON.parse(JSON.stringify(it));
  copy.id = 'it_' + Date.now() + '_' + Math.floor(Math.random() * 999);
  copy.x += 15; copy.y += 15;
  sh.items.push(copy);
  slState.selectedItemId = copy.id;
  slRenderAll();
}

function slDeleteSelected() {
  const sh = slState.sheets[slState.activeSheetIdx];
  if (!sh) return;
  sh.items = sh.items.filter(x => x.id !== slState.selectedItemId);
  slState.selectedItemId = null;
  slRenderAll();
}

function slSelectSheet(idx) {
  slState.activeSheetIdx = idx;
  slState.selectedItemId = null;
  slSyncMetaInputs();
  slRenderAll();
}

function slAddSheet() {
  const num = slState.sheets.length + 1;
  const id = `S-${String(num).padStart(2, '0')}`;
  slState.sheets.push({ id, title: 'แบบขยายรายละเอียดโครงสร้าง', items: [] });
  slSelectSheet(slState.sheets.length - 1);
}

function slDupSheet() {
  const cur = slState.sheets[slState.activeSheetIdx];
  if (!cur) return;
  const copy = JSON.parse(JSON.stringify(cur));
  copy.id = `S-${String(slState.sheets.length + 1).padStart(2, '0')}`;
  slState.sheets.push(copy);
  slSelectSheet(slState.sheets.length - 1);
}

function slDelSheet() {
  if (slState.sheets.length <= 1) return;
  slState.sheets.splice(slState.activeSheetIdx, 1);
  slSelectSheet(Math.max(0, slState.activeSheetIdx - 1));
}

function slChangePaperSize(val) { slState.paper = val; slRenderAll(); slZoomFit(); }
function slToggleGrid(chk) { slState.showGrid = chk; slRenderSheetSVG(); }
function slChangeSnap(val) { slState.snapMm = parseInt(val, 10) || 0; }
function slZoom(delta) { slState.zoom = Math.max(0.35, Math.min(2.2, slState.zoom + delta)); slRenderSheetSVG(); }
function slZoomFit() {
  const vp = document.getElementById('sl-viewport');
  const paper = SL_PAPERS[slState.paper] || SL_PAPERS.A3L;
  if (!vp) return;
  const zW = (vp.clientWidth - 48) / (paper.w * 2.35);
  const zH = (vp.clientHeight - 48) / (paper.h * 2.35);
  slState.zoom = Math.max(0.35, Math.min(1.3, Math.min(zW, zH)));
  slRenderSheetSVG();
}
function slHandleWheel(e) {
  if (e.ctrlKey || e.metaKey) {
    e.preventDefault();
    slZoom(e.deltaY < 0 ? 0.08 : -0.08);
  }
}

function slSaveLayoutJSON() {
  const blob = new Blob([JSON.stringify(slState, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `RC_Sheet_Layout_${slState.sheets[slState.activeSheetIdx]?.id || 'S01'}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function slLoadLayoutJSON(ev) {
  const file = ev.target.files && ev.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      if (parsed && Array.isArray(parsed.sheets) && parsed.sheets.length > 0) {
        slState = { ...slState, ...parsed };
        document.getElementById('sl-paper-size').value = slState.paper || 'A3L';
        document.getElementById('sl-show-grid').checked = slState.showGrid !== false;
        slSyncMetaInputs();
        slRenderAll();
      }
    } catch (err) {
      alert('ไม่สามารถอ่านไฟล์ JSON แผ่นแบบได้: ' + err.message);
    }
  };
  reader.readAsText(file, 'utf-8');
  ev.target.value = '';
}

function slExportPDF() {
  const paper = SL_PAPERS[slState.paper] || SL_PAPERS.A3L;
  const svgMarkup = slRenderSheetSVG(true);
  const w = window.open('', '_blank');
  if (!w) { alert('กรุณาอนุญาต Pop-up เพื่อพิมพ์แผ่นแบบ PDF ครับ'); return; }
  w.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>RC Sheet ${slState.sheets[slState.activeSheetIdx]?.id || 'S-01'}</title>
    <style>@page { size: ${paper.w}mm ${paper.h}mm; margin: 0; } body { margin: 0; padding: 0; background: #fff; }</style>
    </head><body>${svgMarkup}<script>window.onload=function(){setTimeout(function(){window.print();},200);};<\/script></body></html>`);
  w.document.close();
}

// Interactive Drag & Drop inside #sl-svg-canvas
(function initSheetLayoutPointerEvents() {
  const svgEl = document.getElementById('sl-svg-canvas');
  if (!svgEl) return;

  const clientToSvgMm = (clientX, clientY) => {
    const rect = svgEl.getBoundingClientRect();
    const paper = SL_PAPERS[slState.paper] || SL_PAPERS.A3L;
    return {
      x: ((clientX - rect.left) / Math.max(1, rect.width)) * paper.w,
      y: ((clientY - rect.top) / Math.max(1, rect.height)) * paper.h
    };
  };

  svgEl.addEventListener('pointerdown', (e) => {
    const g = e.target.closest('g[data-sl-id]');
    if (!g) {
      slState.selectedItemId = null;
      slRenderSheetSVG();
      slRenderInspector();
      return;
    }
    const id = g.getAttribute('data-sl-id');
    const sh = slState.sheets[slState.activeSheetIdx];
    const it = sh ? sh.items.find(x => x.id === id) : null;
    if (!it) return;
    slState.selectedItemId = id;
    const pt = clientToSvgMm(e.clientX, e.clientY);
    slDragInfo = { id, startSvgX: pt.x, startSvgY: pt.y, origX: it.x, origY: it.y };
    svgEl.setPointerCapture(e.pointerId);
    slRenderSheetSVG();
    slRenderInspector();
  });

  svgEl.addEventListener('pointermove', (e) => {
    if (!slDragInfo) return;
    const sh = slState.sheets[slState.activeSheetIdx];
    const it = sh ? sh.items.find(x => x.id === slDragInfo.id) : null;
    if (!it) return;
    const pt = clientToSvgMm(e.clientX, e.clientY);
    let nx = slDragInfo.origX + (pt.x - slDragInfo.startSvgX);
    let ny = slDragInfo.origY + (pt.y - slDragInfo.startSvgY);
    if (slState.snapMm > 0) {
      nx = Math.round(nx / slState.snapMm) * slState.snapMm;
      ny = Math.round(ny / slState.snapMm) * slState.snapMm;
    }
    it.x = nx; it.y = ny;
    slRenderSheetSVG();
  });

  const endDrag = () => {
    if (!slDragInfo) return;
    slDragInfo = null;
    slRenderInspector();
  };
  svgEl.addEventListener('pointerup', endDrag);
  svgEl.addEventListener('pointercancel', endDrag);
})();

// =========================================================================
// UNIT PRICE & ปร.4 / ปร.5 COST ESTIMATION ENGINE (v10.58)
// =========================================================================
// PR_CATEGORIES moved to top-level state declarations (fixes TDZ on startup)

function fmtNum(v, dec = 2) {
  const n = Number(v);
  if (!isFinite(n)) return '0.00';
  return n.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

function escapeHtmlPr(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function thaiBahtText(amount) {
  const num = Math.round((Number(amount) || 0) * 100) / 100;
  if (num <= 0) return 'ศูนย์บาทถ้วน';
  const txtNum = ['', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า'];
  const txtDigit = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน', 'ล้าน'];
  const readInt = (s) => {
    if (s.length > 6) {
      const head = s.slice(0, s.length - 6);
      const tail = s.slice(s.length - 6);
      return readInt(head) + 'ล้าน' + (Number(tail) > 0 ? readInt(String(Number(tail))) : '');
    }
    let out = '';
    const len = s.length;
    for (let i = 0; i < len; i++) {
      const d = parseInt(s[i], 10);
      const pos = len - i - 1;
      if (d === 0) continue;
      if (pos === 0 && d === 1 && len > 1) out += 'เอ็ด';
      else if (pos === 1 && d === 2) out += 'ยี่';
      else if (pos === 1 && d === 1) out += '';
      else out += txtNum[d];
      out += txtDigit[pos];
    }
    return out;
  };
  const [intPart, decPart] = num.toFixed(2).split('.');
  let res = Number(intPart) > 0 ? readInt(intPart) + 'บาท' : '';
  if (Number(decPart) === 0) res += 'ถ้วน';
  else res += readInt(String(Number(decPart))) + 'สตางค์';
  return res;
}

function calculatePrCostEstimate(boqInput = null) {
  const b = boqInput || calculateBOQ();
  const cfg = pr5Config || DEFAULT_PR5_CONFIG;
  const concMult = 1 + Math.max(0, Number(cfg.concWastePct) || 0) / 100;
  const rebarMult = 1 + Math.max(0, Number(cfg.rebarWastePct) || 0) / 100;

  // คำนวณงานดินและไม้แบบจากเรขาคณิตจริงในโมเดล
  const baseDepth = Math.max(0.8, Math.abs(LEVEL_Z[0] ?? -1.20));
  let excFootVol = 0, excBeamVol = 0, sandArea = 0, leanArea = 0, buriedConc = 0;
  let fwFooting = 0, fwCol = 0, fwBeam = 0, fwSlab = 0, fwStair = 0;
  let precastArea = 0, roofArea = 0, usableArea = 0;

  footings.forEach(f => {
    const { w, l, d } = getFootingDims(f);
    excFootVol += (w + 0.40) * (l + 0.40) * baseDepth;
    sandArea += (w + 0.20) * (l + 0.20);
    leanArea += (w + 0.20) * (l + 0.20);
    buriedConc += w * l * d;
    fwFooting += 2 * (w + l) * d;
  });

  columns.forEach(c => {
    const { w, l, h } = getColDims(c);
    fwCol += 2 * (w + l) * h;
    if (c.floor === 0) buriedConc += w * l * h;
  });

  secondaryBeams.forEach(sb => {
    const bw = sb.w || 0.15, bd = sb.d || 0.35, len = sb.length || 0;
    fwBeam += (bw + 2 * bd) * len;
    if (sb.floor === 1) {
      excBeamVol += (bw + 0.30) * (bd + 0.15) * len;
      sandArea += (bw + 0.20) * len;
      leanArea += (bw + 0.20) * len;
      buriedConc += bw * bd * len;
    }
  });

  beams.forEach(bm => {
    const [bw, bd] = (bm.size || '0.20x0.40').split('x').map(Number);
    const len = bm.length || 0;
    fwBeam += (bw + 2 * bd) * len;
    if (bm.floor === 1) {
      excBeamVol += (bw + 0.30) * (bd + 0.15) * len;
      sandArea += (bw + 0.20) * len;
      leanArea += (bw + 0.20) * len;
      buriedConc += bw * bd * len;
    }
  });

  slabs.forEach(s => {
    const area = (s.w || 0) * (s.h || 0);
    if (s.mode === 'roof' || s.tag === 'RF') {
      roofArea += area;
    } else {
      usableArea += area;
      if (s.mode === 'precast' || s.tag === 'SP') {
        precastArea += area;
      } else if (s.mode === 'sog' || s.tag === 'GS') {
        sandArea += area;
      } else {
        fwSlab += area;
      }
    }
  });

  stairs.forEach(st => {
    const m = getStairMetrics(st);
    const slopeLen = Math.hypot(m.reqRunLen, m.floorH / 2 - m.stepH);
    fwBeam += (m.lbW + 2 * m.lbD) * m.bayWidth;
    fwStair += (2 * m.flightWidth * slopeLen) + (m.bayWidth * m.landingW) + (2 * m.numSteps * m.flightWidth * (m.actualRiserCm / 100));
    if (m.hasSC1) fwCol += 2 * 2 * (m.scW + m.scL) * m.floorH;
  });

  const excTotal = excFootVol + excBeamVol;
  const backfillTotal = Math.max(0, excTotal - buriedConc);
  const sandVol = sandArea * 0.05;
  const leanVol = leanArea * 0.05;

  const gradeInfo = DPT_1101_GRADES[concreteGradeDPT] || DPT_1101_GRADES['ค4'];
  const gradeTag = `${gradeInfo.label} (${gradeInfo.cylKsc}/${gradeInfo.cubeKsc} ksc)`;

  const qtyMap = {
    excavate:     cfg.includeEarthwork ? excTotal : 0,
    backfill:     cfg.includeEarthwork ? backfillTotal : 0,
    sand:         cfg.includeEarthwork ? sandVol : 0,
    lean:         cfg.includeEarthwork ? leanVol : 0,
    pile:         b.totalPiles || 0,
    conc_footing: (b.concFooting || 0) * concMult,
    conc_col:     (b.concColumn || 0) * concMult,
    conc_beam:    (b.concBeam || 0) * concMult,
    conc_slab:    (b.concSlab || 0) * concMult,
    conc_stair:   (b.concStair || 0) * concMult,
    fw_footing:   cfg.includeFormwork ? fwFooting : 0,
    fw_col:       cfg.includeFormwork ? fwCol : 0,
    fw_beam:      cfg.includeFormwork ? fwBeam : 0,
    fw_slab:      cfg.includeFormwork ? fwSlab : 0,
    fw_stair:     cfg.includeFormwork ? fwStair : 0,
    precast_slab: precastArea,
    roof_area:    roofArea
  };

  const barOrder = ['RB6', 'RB9', 'DB10', 'DB12', 'DB16', 'DB20', 'DB25'];
  let totalRebarWithWaste = 0;
  barOrder.forEach(dia => {
    const wKg = ((b.totalRebarBySize && b.totalRebarBySize[dia]?.weightKg) || 0) * rebarMult;
    qtyMap['rebar_' + dia] = wKg;
    totalRebarWithWaste += wKg;
  });
  qtyMap.wire = totalRebarWithWaste * 0.03;

  const items = [];
  Object.keys(DEFAULT_UNIT_PRICES).forEach(key => {
    const meta = DEFAULT_UNIT_PRICES[key];
    const up = costUnitPrices[key] || { mat: meta.mat, lab: meta.lab };
    const qty = Math.max(0, qtyMap[key] || 0);
    const matUnit = Math.max(0, Number(up.mat) || 0);
    const labUnit = Math.max(0, Number(up.lab) || 0);
    const matTotal = qty * matUnit;
    const labTotal = qty * labUnit;
    let label = meta.label;
    let note = '';
    if (meta.cat === 'conc') {
      label = `${meta.label} ${gradeTag}`;
      if ((Number(cfg.concWastePct) || 0) > 0) note = `เผื่อ ${cfg.concWastePct}%`;
    } else if (meta.cat === 'rebar' && key !== 'wire') {
      if ((Number(cfg.rebarWastePct) || 0) > 0) note = `เผื่อตัด ${cfg.rebarWastePct}%`;
      const diaKey = key.replace(/^rebar_/, '');
      const hDiaKg = (b.hangerBoq && b.hangerBoq.bySize && b.hangerBoq.bySize[diaKey]?.weightKg) || 0;
      if (hDiaKg > 0.01) {
        note = (note ? `${note} • ` : '') + `รวมปลอกแขวน ${(hDiaKg * rebarMult).toFixed(1)} กก.`;
      }
    } else if (key === 'excavate' || key === 'backfill') {
      note = 'ประมาณการ';
    }
    items.push({
      key, isCustom: false, cat: meta.cat, label, unit: meta.unit,
      qty, matUnit, labUnit, matTotal, labTotal, total: matTotal + labTotal, note
    });
  });

  (customCostItems || []).forEach(ci => {
    const qty = Math.max(0, Number(ci.qty) || 0);
    const matUnit = Math.max(0, Number(ci.mat) || 0);
    const labUnit = Math.max(0, Number(ci.lab) || 0);
    const matTotal = qty * matUnit;
    const labTotal = qty * labUnit;
    items.push({
      key: ci.id, isCustom: true, cat: ci.cat || 'custom',
      label: ci.label || 'รายการเพิ่มเติม', unit: ci.unit || 'เหมา',
      qty, matUnit, labUnit, matTotal, labTotal, total: matTotal + labTotal,
      note: ci.note || ''
    });
  });

  const categories = PR_CATEGORIES.map(c => {
    const catItems = items.filter(it => it.cat === c.id && it.qty > 0.0001);
    const matSum = catItems.reduce((s, it) => s + it.matTotal, 0);
    const labSum = catItems.reduce((s, it) => s + it.labTotal, 0);
    return { ...c, items: catItems, matSum, labSum, totalSum: matSum + labSum };
  });

  const directMat = categories.reduce((s, c) => s + c.matSum, 0);
  const directLab = categories.reduce((s, c) => s + c.labSum, 0);
  const directCost = directMat + directLab;

  let overheadAmt = 0, profitAmt = 0, beforeVat = directCost, vatAmt = 0, grandTotal = directCost;
  const factorF = Math.max(1.0, Number(cfg.factorF) || 1.3074);
  if (cfg.mode === 'gov') {
    grandTotal = directCost * factorF;
  } else {
    overheadAmt = directCost * ((Number(cfg.overheadPct) || 0) / 100);
    profitAmt = directCost * ((Number(cfg.profitPct) || 0) / 100);
    beforeVat = directCost + overheadAmt + profitAmt;
    vatAmt = beforeVat * ((Number(cfg.vatPct) || 0) / 100);
    grandTotal = beforeVat + vatAmt;
  }

  const fallbackArea = (gridX.reduce((a, x) => a + x, 0) * gridY.reduce((a, y) => a + y, 0)) * Math.max(1, getRoofFloor() - 1);
  const areaRef = usableArea > 1 ? usableArea : Math.max(1, fallbackArea);
  const costPerSqm = grandTotal / areaRef;

  return {
    items, categories, directMat, directLab, directCost,
    overheadAmt, profitAmt, beforeVat, vatAmt, factorF, grandTotal,
    usableArea, areaRef, costPerSqm, cfg, gradeTag,
    hangerBoq: b.hangerBoq || { totalNodes: 0, totalStirrups: 0, totalLenM: 0, totalWeightKg: 0, bySize: {}, details: [] }
  };
}

function openPrCostModal(tab = 'prices') {
  const modal = document.getElementById('pr-cost-modal');
  if (!modal) return;
  modal.classList.remove('hidden');
  setPrActiveTab(tab);
}

function closePrCostModal() {
  const modal = document.getElementById('pr-cost-modal');
  if (modal) modal.classList.add('hidden');
}

function setPrActiveTab(tab) {
  prActiveTab = tab;
  ['prices', 'pr4', 'pr5'].forEach(t => {
    const btn = document.getElementById('pr-tab-' + t);
    if (!btn) return;
    btn.className = t === tab
      ? 'px-3 py-1 rounded-lg bg-slate-900 text-white font-bold transition'
      : 'px-3 py-1 rounded-lg text-slate-700 hover:bg-white font-bold transition';
  });
  renderPrModalBody();
}

function updatePrUnitPrice(key, field, val) {
  if (!costUnitPrices[key]) costUnitPrices[key] = { mat: 0, lab: 0 };
  costUnitPrices[key][field] = Math.max(0, parseFloat(val) || 0);
  saveState();
  refreshPrTotalsLive();
}

function updatePr5ConfigField(field, val, isBool = false, isNum = false) {
  pr5Config[field] = isBool ? !!val : (isNum ? (parseFloat(val) || 0) : String(val ?? ''));
  saveState();
  renderPrModalBody();
  updateAll();
}

function resetDefaultUnitPrices() {
  if (!confirm('รีเซ็ตราคาต่อหน่วยทั้งหมดกลับเป็นค่ามาตรฐานเริ่มต้นใช่หรือไม่?')) return;
  costUnitPrices = cloneDefaultUnitPrices();
  pr5Config = { ...DEFAULT_PR5_CONFIG };
  saveState();
  renderPrModalBody();
  updateAll();
}

function addCustomCostItem() {
  customCostItems.push({
    id: 'c_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    cat: 'custom',
    label: 'รายการเพิ่มเติม (เช่น กำจัดปลวก / วางผัง)',
    qty: 1,
    unit: 'เหมา',
    mat: 0,
    lab: 0,
    note: ''
  });
  saveState();
  renderPrModalBody();
  updateAll();
}

function updateCustomCostItem(id, field, val, isNum = false) {
  const it = customCostItems.find(x => x.id === id);
  if (!it) return;
  it[field] = isNum ? Math.max(0, parseFloat(val) || 0) : String(val ?? '');
  saveState();
  refreshPrTotalsLive();
}

function deleteCustomCostItem(id) {
  customCostItems = customCostItems.filter(x => x.id !== id);
  saveState();
  renderPrModalBody();
  updateAll();
}

function refreshPrTotalsLive() {
  const est = calculatePrCostEstimate();
  const hdr = document.getElementById('pr-header-summary');
  if (hdr) {
    hdr.innerHTML = `ต้นทุน: <span class="text-slate-900">${fmtNum(est.directCost)}</span> | สุทธิ: <span class="text-emerald-700">${fmtNum(est.grandTotal)} บาท</span> (${Math.round(est.costPerSqm).toLocaleString()} บ./ตร.ม.)`;
  }
  const sideEl = document.getElementById('stat-cost-total');
  if (sideEl) sideEl.innerText = `${Math.round(est.grandTotal).toLocaleString()} บาท`;

  est.items.forEach(it => {
    const uEl = document.getElementById(`pr-u-${it.key}`);
    const tEl = document.getElementById(`pr-t-${it.key}`);
    if (uEl) uEl.innerText = fmtNum(it.matUnit + it.labUnit);
    if (tEl) tEl.innerText = fmtNum(it.total);
  });
  const subM = document.getElementById('pr-live-mat');
  const subL = document.getElementById('pr-live-lab');
  const subT = document.getElementById('pr-live-tot');
  if (subM) subM.innerText = fmtNum(est.directMat);
  if (subL) subL.innerText = fmtNum(est.directLab);
  if (subT) subT.innerText = fmtNum(est.directCost);
}

function renderPrPricesTab(est) {
  const cfg = est.cfg;
  const rows = est.items.filter(it => !it.isCustom).map(it => {
    const zeroCls = it.qty <= 0.0001 ? 'opacity-45 bg-slate-50/70' : 'bg-white';
    return `<tr class="border-b border-slate-200 ${zeroCls}">
      <td class="py-1.5 px-2 text-left text-[11px] font-medium text-slate-800">${escapeHtmlPr(it.label)}</td>
      <td class="py-1.5 px-2 text-right font-mono text-[11px] font-bold">${fmtNum(it.qty)}</td>
      <td class="py-1.5 px-2 text-center text-[10.5px] text-slate-600">${escapeHtmlPr(it.unit)}</td>
      <td class="py-1 px-1.5"><input type="number" step="0.5" min="0" value="${it.matUnit}" oninput="updatePrUnitPrice('${it.key}','mat',this.value)" class="w-24 text-right font-mono text-[11px] border border-slate-300 rounded px-1.5 py-0.5 bg-white focus:outline-none focus:border-emerald-500" /></td>
      <td class="py-1 px-1.5"><input type="number" step="0.5" min="0" value="${it.labUnit}" oninput="updatePrUnitPrice('${it.key}','lab',this.value)" class="w-24 text-right font-mono text-[11px] border border-slate-300 rounded px-1.5 py-0.5 bg-white focus:outline-none focus:border-emerald-500" /></td>
      <td id="pr-u-${it.key}" class="py-1.5 px-2 text-right font-mono text-[11px] text-slate-700">${fmtNum(it.matUnit + it.labUnit)}</td>
      <td id="pr-t-${it.key}" class="py-1.5 px-2 text-right font-mono text-[11px] font-bold text-slate-900">${fmtNum(it.total)}</td>
    </tr>`;
  }).join('');

  const customRows = customCostItems.map(ci => {
    const tot = (Number(ci.qty) || 0) * ((Number(ci.mat) || 0) + (Number(ci.lab) || 0));
    return `<tr class="border-b border-slate-200 bg-amber-50/30">
      <td class="py-1 px-1.5"><input type="text" value="${escapeHtmlPr(ci.label)}" onchange="updateCustomCostItem('${ci.id}','label',this.value)" class="w-full text-[11px] border border-slate-300 rounded px-1.5 py-0.5 bg-white" /></td>
      <td class="py-1 px-1"><input type="number" step="0.1" min="0" value="${ci.qty}" onchange="updateCustomCostItem('${ci.id}','qty',this.value,true)" class="w-20 text-right font-mono text-[11px] border border-slate-300 rounded px-1 py-0.5 bg-white" /></td>
      <td class="py-1 px-1"><input type="text" value="${escapeHtmlPr(ci.unit)}" onchange="updateCustomCostItem('${ci.id}','unit',this.value)" class="w-16 text-center text-[11px] border border-slate-300 rounded px-1 py-0.5 bg-white" /></td>
      <td class="py-1 px-1"><input type="number" step="10" min="0" value="${ci.mat}" onchange="updateCustomCostItem('${ci.id}','mat',this.value,true)" class="w-24 text-right font-mono text-[11px] border border-slate-300 rounded px-1.5 py-0.5 bg-white" /></td>
      <td class="py-1 px-1"><input type="number" step="10" min="0" value="${ci.lab}" onchange="updateCustomCostItem('${ci.id}','lab',this.value,true)" class="w-24 text-right font-mono text-[11px] border border-slate-300 rounded px-1.5 py-0.5 bg-white" /></td>
      <td id="pr-u-${ci.id}" class="py-1.5 px-2 text-right font-mono text-[11px]">${fmtNum((Number(ci.mat)||0)+(Number(ci.lab)||0))}</td>
      <td class="py-1 px-1.5 text-right font-mono text-[11px] font-bold flex items-center justify-end gap-1.5">
        <span id="pr-t-${ci.id}">${fmtNum(tot)}</span>
        <button type="button" onclick="deleteCustomCostItem('${ci.id}')" class="text-rose-600 hover:bg-rose-100 rounded px-1 font-bold" title="ลบรายการ">✕</button>
      </td>
    </tr>`;
  }).join('');

  return `
    <div class="max-w-5xl mx-auto space-y-4">
      <div class="bg-white border border-slate-300 rounded-xl p-3.5 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div class="space-y-1.5">
          <div class="font-bold text-slate-800">รูปแบบคิดค่าก่อสร้าง (ปร.5)</div>
          <select onchange="updatePr5ConfigField('mode', this.value)" class="w-full border border-slate-300 rounded-lg px-2 py-1 font-bold bg-slate-50">
            <option value="private" ${cfg.mode === 'private' ? 'selected' : ''}>เอกชน (ดำเนินการ + กำไร + VAT)</option>
            <option value="gov" ${cfg.mode === 'gov' ? 'selected' : ''}>ราชการ (คูณค่า Factor F)</option>
          </select>
          <div class="flex items-center gap-3 pt-0.5">
            <label class="flex items-center gap-1 cursor-pointer"><input type="checkbox" ${cfg.includeEarthwork ? 'checked' : ''} onchange="updatePr5ConfigField('includeEarthwork', this.checked, true)" /> <span>คิดงานดิน/ทราย</span></label>
            <label class="flex items-center gap-1 cursor-pointer"><input type="checkbox" ${cfg.includeFormwork ? 'checked' : ''} onchange="updatePr5ConfigField('includeFormwork', this.checked, true)" /> <span>คิดไม้แบบ</span></label>
          </div>
        </div>
        <div class="grid grid-cols-2 gap-2">
          ${cfg.mode === 'gov' ? `
            <div class="col-span-2">
              <label class="text-[10.5px] font-semibold text-slate-600 block">ค่า Factor F (งานอาคาร)</label>
              <input type="number" step="0.0001" min="1" value="${cfg.factorF}" onchange="updatePr5ConfigField('factorF', this.value, false, true)" class="w-full border border-slate-300 rounded-lg px-2 py-1 font-mono font-bold text-emerald-800" />
            </div>
          ` : `
            <div>
              <label class="text-[10.5px] text-slate-600 block">ดำเนินการ (%)</label>
              <input type="number" step="0.5" min="0" value="${cfg.overheadPct}" onchange="updatePr5ConfigField('overheadPct', this.value, false, true)" class="w-full border border-slate-300 rounded px-2 py-1 font-mono font-bold" />
            </div>
            <div>
              <label class="text-[10.5px] text-slate-600 block">กำไร (%)</label>
              <input type="number" step="0.5" min="0" value="${cfg.profitPct}" onchange="updatePr5ConfigField('profitPct', this.value, false, true)" class="w-full border border-slate-300 rounded px-2 py-1 font-mono font-bold" />
            </div>
            <div>
              <label class="text-[10.5px] text-slate-600 block">VAT (%)</label>
              <input type="number" step="0.5" min="0" value="${cfg.vatPct}" onchange="updatePr5ConfigField('vatPct', this.value, false, true)" class="w-full border border-slate-300 rounded px-2 py-1 font-mono font-bold" />
            </div>
          `}
          <div>
            <label class="text-[10.5px] text-slate-600 block">เผื่อคอนกรีต / เหล็ก (%)</label>
            <div class="flex gap-1">
              <input type="number" step="1" min="0" value="${cfg.concWastePct}" onchange="updatePr5ConfigField('concWastePct', this.value, false, true)" class="w-1/2 border border-slate-300 rounded px-1.5 py-1 font-mono text-center" title="เผื่อคอนกรีต %" />
              <input type="number" step="1" min="0" value="${cfg.rebarWastePct}" onchange="updatePr5ConfigField('rebarWastePct', this.value, false, true)" class="w-1/2 border border-slate-300 rounded px-1.5 py-1 font-mono text-center" title="เผื่อตัดเหล็ก %" />
            </div>
          </div>
        </div>
        <div class="flex flex-col justify-between space-y-1.5">
          <div class="grid grid-cols-1 gap-1">
            <input type="text" placeholder="ชื่อผู้ประมาณราคา (แสดงท้าย ปร.4/ปร.5)" value="${escapeHtmlPr(cfg.estimatorName)}" onchange="updatePr5ConfigField('estimatorName', this.value)" class="border border-slate-300 rounded px-2 py-1 text-[11px]" />
            <input type="text" placeholder="ชื่อผู้ตรวจสอบ" value="${escapeHtmlPr(cfg.checkerName)}" onchange="updatePr5ConfigField('checkerName', this.value)" class="border border-slate-300 rounded px-2 py-1 text-[11px]" />
          </div>
          <div class="flex gap-1.5">
            <button type="button" onclick="addCustomCostItem()" class="flex-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold py-1 px-2 rounded-lg text-[11px]">+ เพิ่มรายการเอง</button>
            <button type="button" onclick="resetDefaultUnitPrices()" class="bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold py-1 px-2 rounded-lg text-[11px]">↺ รีเซ็ตราคา</button>
          </div>
        </div>
      </div>

      <div class="bg-white border border-slate-300 rounded-xl shadow-sm overflow-x-auto">
        <table class="w-full border-collapse text-slate-800">
          <thead>
            <tr class="bg-slate-800 text-white text-[11px]">
              <th class="py-2 px-2 text-left">รายการงาน (สีจาง = ปริมาณเป็น 0)</th>
              <th class="py-2 px-2 text-right">ปริมาณ</th>
              <th class="py-2 px-2 text-center">หน่วย</th>
              <th class="py-2 px-2 text-right">ค่าวัสดุ/หน่วย</th>
              <th class="py-2 px-2 text-right">ค่าแรง/หน่วย</th>
              <th class="py-2 px-2 text-right">รวม/หน่วย</th>
              <th class="py-2 px-2 text-right">รวมเงิน (บาท)</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
            ${customRows ? `<tr class="bg-amber-100/70"><td colspan="7" class="py-1 px-2 text-[11px] font-bold text-amber-950">รายการเพิ่มเติม (กำหนดเอง)</td></tr>${customRows}` : ''}
          </tbody>
          <tfoot>
            <tr class="bg-slate-100 border-t-2 border-slate-400 font-mono text-xs font-black">
              <td colspan="3" class="py-2 px-2 text-right">รวมค่างานต้นทุน (Direct Cost):</td>
              <td id="pr-live-mat" class="py-2 px-2 text-right text-blue-900">${fmtNum(est.directMat)}</td>
              <td id="pr-live-lab" class="py-2 px-2 text-right text-indigo-900">${fmtNum(est.directLab)}</td>
              <td class="py-2 px-2 text-center text-slate-500">—</td>
              <td id="pr-live-tot" class="py-2 px-2 text-right text-emerald-800">${fmtNum(est.directCost)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div class="text-[10.5px] text-slate-500 text-center">💡 ราคาต่อหน่วยเริ่มต้นเป็นค่าประมาณการเบื้องต้น (บาท) สามารถแก้ไขได้ทันทีและจะถูกบันทึกอัตโนมัติพร้อมไฟล์โปรเจกต์ .JSON</div>
    </div>`;
}

function renderPr4SheetHtml(est) {
  const todayStr = new Date().toLocaleDateString('th-TH', { year: 'numeric', month: 'long', day: 'numeric' });
  const activeCats = est.categories.filter(c => c.items.length > 0);
  let bodyHtml = '';
  if (activeCats.length === 0) {
    bodyHtml = `<tr><td colspan="10" class="py-8 text-center text-slate-500">ยังไม่มีโครงสร้างในแบบจำลอง — กดวางโครงสร้างหรือโหลด "🏢 ตัวอย่างตำรา" ก่อน</td></tr>`;
  } else {
    activeCats.forEach(cat => {
      bodyHtml += `<tr class="bg-slate-100 font-bold text-[11px]">
        <td class="border border-slate-400 py-1 px-1.5 text-center">${cat.no}</td>
        <td colspan="9" class="border border-slate-400 py-1 px-2">${escapeHtmlPr(cat.title)}</td>
      </tr>`;
      cat.items.forEach((it, idx) => {
        bodyHtml += `<tr class="text-[10.5px]">
          <td class="border border-slate-400 py-1 px-1.5 text-center font-mono">${cat.no}.${idx + 1}</td>
          <td class="border border-slate-400 py-1 px-2">${escapeHtmlPr(it.label)}</td>
          <td class="border border-slate-400 py-1 px-1.5 text-right font-mono">${fmtNum(it.qty)}</td>
          <td class="border border-slate-400 py-1 px-1 text-center">${escapeHtmlPr(it.unit)}</td>
          <td class="border border-slate-400 py-1 px-1.5 text-right font-mono">${fmtNum(it.matUnit)}</td>
          <td class="border border-slate-400 py-1 px-1.5 text-right font-mono">${fmtNum(it.matTotal)}</td>
          <td class="border border-slate-400 py-1 px-1.5 text-right font-mono">${fmtNum(it.labUnit)}</td>
          <td class="border border-slate-400 py-1 px-1.5 text-right font-mono">${fmtNum(it.labTotal)}</td>
          <td class="border border-slate-400 py-1 px-1.5 text-right font-mono font-bold">${fmtNum(it.total)}</td>
          <td class="border border-slate-400 py-1 px-1.5 text-[9.5px] text-slate-600">${escapeHtmlPr(it.note)}</td>
        </tr>`;
      });
      bodyHtml += `<tr class="bg-slate-50 font-bold text-[10.5px]">
        <td colspan="5" class="border border-slate-400 py-1 px-2 text-right">รวม${escapeHtmlPr(cat.title)}</td>
        <td class="border border-slate-400 py-1 px-1.5 text-right font-mono">${fmtNum(cat.matSum)}</td>
        <td class="border border-slate-400 py-1 px-1.5"></td>
        <td class="border border-slate-400 py-1 px-1.5 text-right font-mono">${fmtNum(cat.labSum)}</td>
        <td class="border border-slate-400 py-1 px-1.5 text-right font-mono">${fmtNum(cat.totalSum)}</td>
        <td class="border border-slate-400 py-1 px-1.5"></td>
      </tr>`;
    });
  }

  return `
    <div class="pr-sheet bg-white border border-slate-400 shadow rounded-xl p-6 max-w-5xl mx-auto text-slate-900">
      <div class="flex items-start justify-between border-b-2 border-slate-900 pb-2 mb-3">
        <div>
          <div class="text-base font-black">แบบแสดงรายการปริมาณงานและราคา</div>
          <div class="text-xs text-slate-600">ส่วนงานโครงสร้างคอนกรีตเสริมเหล็ก (RC Plan Pro v11.03)</div>
        </div>
        <div class="text-right">
          <div class="text-sm font-black border-2 border-slate-900 px-3 py-0.5 inline-block">แบบ ปร. 4</div>
          <div class="text-[10px] text-slate-600 mt-0.5">วันที่: ${todayStr}</div>
        </div>
      </div>
      <div class="grid grid-cols-2 gap-x-6 gap-y-1 text-[11px] mb-3">
        <div><b>ชื่อโครงการ:</b> ${escapeHtmlPr(projectName)}</div>
        <div><b>เลขที่แบบอ้างอิง:</b> ${escapeHtmlPr(sheetNo)}</div>
        <div><b>เจ้าของอาคาร:</b> ${escapeHtmlPr(projectOwner || '................................................')}</div>
        <div><b>สถานที่ก่อสร้าง:</b> ${escapeHtmlPr(projectLocation || '................................................')}</div>
      </div>
      <table class="w-full border-collapse">
        <thead>
          <tr class="bg-slate-200 text-[10px] font-bold text-center">
            <th rowspan="2" class="border border-slate-500 py-1.5 px-1 w-10">ลำดับ</th>
            <th rowspan="2" class="border border-slate-500 py-1.5 px-2">รายการ</th>
            <th rowspan="2" class="border border-slate-500 py-1.5 px-1 w-16">จำนวน</th>
            <th rowspan="2" class="border border-slate-500 py-1.5 px-1 w-12">หน่วย</th>
            <th colspan="2" class="border border-slate-500 py-1">ค่าวัสดุ (บาท)</th>
            <th colspan="2" class="border border-slate-500 py-1">ค่าแรงงาน (บาท)</th>
            <th rowspan="2" class="border border-slate-500 py-1.5 px-1 w-24">รวมค่าวัสดุ<br>และค่าแรง (บาท)</th>
            <th rowspan="2" class="border border-slate-500 py-1.5 px-1 w-20">หมายเหตุ</th>
          </tr>
          <tr class="bg-slate-100 text-[9.5px] font-bold text-center">
            <th class="border border-slate-500 py-1 px-1 w-18">ราคา/หน่วย</th>
            <th class="border border-slate-500 py-1 px-1 w-22">จำนวนเงิน</th>
            <th class="border border-slate-500 py-1 px-1 w-18">ราคา/หน่วย</th>
            <th class="border border-slate-500 py-1 px-1 w-22">จำนวนเงิน</th>
          </tr>
        </thead>
        <tbody>${bodyHtml}</tbody>
        <tfoot>
          <tr class="bg-slate-200 font-black text-[11px]">
            <td colspan="5" class="border border-slate-500 py-1.5 px-2 text-right">รวมค่างานต้นทุน (ยกไปแบบ ปร. 5)</td>
            <td class="border border-slate-500 py-1.5 px-1.5 text-right font-mono">${fmtNum(est.directMat)}</td>
            <td class="border border-slate-500 py-1.5"></td>
            <td class="border border-slate-500 py-1.5 px-1.5 text-right font-mono">${fmtNum(est.directLab)}</td>
            <td class="border border-slate-500 py-1.5 px-1.5 text-right font-mono">${fmtNum(est.directCost)}</td>
            <td class="border border-slate-500 py-1.5"></td>
          </tr>
        </tfoot>
      </table>
      ${est.hangerBoq && est.hangerBoq.totalWeightKg > 0 ? `<div class="mt-2 px-3 py-1.5 rounded bg-fuchsia-50 border border-fuchsia-300 text-[10.5px] text-fuchsia-950 font-medium">หมายเหตุเหล็กปลอกแขวน (Hanger Bar — เสริมเพิ่มเติม): รวมในปริมาณเหล็กเสริมด้านบนแล้วจำนวน <b>${est.hangerBoq.totalWeightKg.toFixed(1)} กก.</b> design (${est.hangerBoq.totalNodes} จุดตัดจริง, ${est.hangerBoq.totalStirrups} วง — ไม่คิดซ้ำ)</div>` : ''}
      <div class="grid grid-cols-3 gap-6 mt-6 text-center text-[10.5px]">
        <div>
          <div class="mb-5">ลงชื่อ .......................................... ผู้ประมาณราคา</div>
          <div>( ${escapeHtmlPr(est.cfg.estimatorName || projectEngineer || '....................................')} )</div>
        </div>
        <div>
          <div class="mb-5">ลงชื่อ .......................................... ผู้ตรวจสอบ</div>
          <div>( ${escapeHtmlPr(est.cfg.checkerName || '....................................')} )</div>
        </div>
        <div>
          <div class="mb-5">ลงชื่อ .......................................... ผู้อนุมัติ</div>
          <div>( ${escapeHtmlPr(est.cfg.approverName || '....................................')} )</div>
        </div>
      </div>
    </div>`;
}

function renderPr5SheetHtml(est) {
  const todayStr = new Date().toLocaleDateString('th-TH', { year: 'numeric', month: 'long', day: 'numeric' });
  const cfg = est.cfg;
  const activeCats = est.categories.filter(c => c.items.length > 0);
  const catRows = activeCats.map(cat => `
    <tr class="text-[11px]">
      <td class="border border-slate-400 py-1.5 px-2 text-center font-mono">${cat.no}</td>
      <td class="border border-slate-400 py-1.5 px-3">${escapeHtmlPr(cat.title)}</td>
      <td class="border border-slate-400 py-1.5 px-3 text-right font-mono">${fmtNum(cat.matSum)}</td>
      <td class="border border-slate-400 py-1.5 px-3 text-right font-mono">${fmtNum(cat.labSum)}</td>
      <td class="border border-slate-400 py-1.5 px-3 text-right font-mono font-bold">${fmtNum(cat.totalSum)}</td>
    </tr>`).join('') || `<tr><td colspan="5" class="border border-slate-400 py-6 text-center text-slate-500">ยังไม่มีรายการงาน</td></tr>`;

  const summaryRows = cfg.mode === 'gov' ? `
    <tr class="text-[11px]">
      <td colspan="4" class="border border-slate-400 py-1.5 px-3 text-right font-bold">ค่า Factor F (งานอาคาร)</td>
      <td class="border border-slate-400 py-1.5 px-3 text-right font-mono font-bold">${est.factorF.toFixed(4)}</td>
    </tr>
    <tr class="bg-emerald-50 text-xs font-black">
      <td colspan="4" class="border-2 border-slate-700 py-2 px-3 text-right">รวมค่าก่อสร้างทั้งสิ้น (ค่างานต้นทุน × Factor F)</td>
      <td class="border-2 border-slate-700 py-2 px-3 text-right font-mono text-emerald-900">${fmtNum(est.grandTotal)}</td>
    </tr>` : `
    <tr class="text-[11px]">
      <td colspan="4" class="border border-slate-400 py-1.5 px-3 text-right">ค่าดำเนินการ (Overhead ${cfg.overheadPct}%)</td>
      <td class="border border-slate-400 py-1.5 px-3 text-right font-mono">${fmtNum(est.overheadAmt)}</td>
    </tr>
    <tr class="text-[11px]">
      <td colspan="4" class="border border-slate-400 py-1.5 px-3 text-right">กำไร (Profit ${cfg.profitPct}%)</td>
      <td class="border border-slate-400 py-1.5 px-3 text-right font-mono">${fmtNum(est.profitAmt)}</td>
    </tr>
    <tr class="text-[11px] bg-slate-50 font-bold">
      <td colspan="4" class="border border-slate-400 py-1.5 px-3 text-right">รวมเป็นเงินก่อนภาษีมูลค่าเพิ่ม</td>
      <td class="border border-slate-400 py-1.5 px-3 text-right font-mono">${fmtNum(est.beforeVat)}</td>
    </tr>
    <tr class="text-[11px]">
      <td colspan="4" class="border border-slate-400 py-1.5 px-3 text-right">ภาษีมูลค่าเพิ่ม (VAT ${cfg.vatPct}%)</td>
      <td class="border border-slate-400 py-1.5 px-3 text-right font-mono">${fmtNum(est.vatAmt)}</td>
    </tr>
    <tr class="bg-emerald-50 text-xs font-black">
      <td colspan="4" class="border-2 border-slate-700 py-2 px-3 text-right">ยอดรวมค่าก่อสร้างสุทธิทั้งสิ้น (บาท)</td>
      <td class="border-2 border-slate-700 py-2 px-3 text-right font-mono text-emerald-900">${fmtNum(est.grandTotal)}</td>
    </tr>`;

  const totalW = gridX.reduce((a, x) => a + x, 0);
  const totalL = gridY.reduce((a, y) => a + y, 0);

  return `
    <div class="pr-sheet bg-white border border-slate-400 shadow rounded-xl p-7 max-w-4xl mx-auto text-slate-900">
      <div class="flex items-start justify-between border-b-2 border-slate-900 pb-3 mb-4">
        <div>
          <div class="text-lg font-black">แบบสรุปผลการประมาณราคาค่าก่อสร้าง</div>
          <div class="text-xs text-slate-600">ประเภทงาน: งานโครงสร้างคอนกรีตเสริมเหล็ก (${cfg.mode === 'gov' ? 'ระบบ Factor F' : 'ระบบเอกชน'})</div>
        </div>
        <div class="text-right">
          <div class="text-sm font-black border-2 border-slate-900 px-3 py-0.5 inline-block">แบบ ปร. 5</div>
          <div class="text-[10.5px] text-slate-600 mt-1">วันที่: ${todayStr}</div>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs mb-4 bg-slate-50 border border-slate-300 rounded-lg p-3">
        <div><b>ชื่อโครงการ:</b> ${escapeHtmlPr(projectName)}</div>
        <div><b>เลขที่แบบ:</b> ${escapeHtmlPr(sheetNo)}</div>
        <div><b>เจ้าของอาคาร:</b> ${escapeHtmlPr(projectOwner || '................................................')}</div>
        <div><b>สถานที่ก่อสร้าง:</b> ${escapeHtmlPr(projectLocation || '................................................')}</div>
        <div><b>ขนาดผังอาคาร:</b> ${totalW.toFixed(2)} × ${totalL.toFixed(2)} ม. (${Math.max(1, getRoofFloor() - 1)} ชั้น)</div>
        <div><b>พื้นที่อ้างอิง:</b> ${est.areaRef.toFixed(2)} ตร.ม. ${est.usableArea <= 1 ? '(ประมาณจากกริด)' : ''}</div>
      </div>

      <table class="w-full border-collapse">
        <thead>
          <tr class="bg-slate-200 text-xs font-bold text-center">
            <th class="border border-slate-500 py-2 px-2 w-12">ลำดับ</th>
            <th class="border border-slate-500 py-2 px-3 text-left">หมวดงาน</th>
            <th class="border border-slate-500 py-2 px-3 text-right w-32">ค่าวัสดุ (บาท)</th>
            <th class="border border-slate-500 py-2 px-3 text-right w-32">ค่าแรง (บาท)</th>
            <th class="border border-slate-500 py-2 px-3 text-right w-36">รวมเงิน (บาท)</th>
          </tr>
        </thead>
        <tbody>
          ${catRows}
          <tr class="bg-slate-100 font-black text-xs">
            <td colspan="2" class="border border-slate-500 py-2 px-3 text-right">รวมค่างานต้นทุน (Direct Cost)</td>
            <td class="border border-slate-500 py-2 px-3 text-right font-mono">${fmtNum(est.directMat)}</td>
            <td class="border border-slate-500 py-2 px-3 text-right font-mono">${fmtNum(est.directLab)}</td>
            <td class="border border-slate-500 py-2 px-3 text-right font-mono">${fmtNum(est.directCost)}</td>
          </tr>
          ${summaryRows}
        </tbody>
      </table>

      <div class="mt-3 bg-slate-100 border border-slate-400 rounded-lg px-4 py-2 text-xs text-center font-bold">
        ตัวอักษร: ( ${thaiBahtText(est.grandTotal)} )
      </div>
      <div class="mt-2 text-xs font-mono text-center text-slate-700">
        คิดเป็นราคาเฉลี่ยต่อตารางเมตร ≈ <b>${fmtNum(est.costPerSqm)} บาท/ตร.ม.</b> (เฉพาะงานโครงสร้างและรายการที่ระบุ)
      </div>

      <div class="grid grid-cols-3 gap-6 mt-10 text-center text-xs">
        <div>
          <div class="mb-7">ลงชื่อ ..........................................</div>
          <div class="font-bold">( ${escapeHtmlPr(cfg.estimatorName || projectEngineer || '....................................')} )</div>
          <div class="text-slate-600">ผู้ประมาณราคา</div>
        </div>
        <div>
          <div class="mb-7">ลงชื่อ ..........................................</div>
          <div class="font-bold">( ${escapeHtmlPr(cfg.checkerName || '....................................')} )</div>
          <div class="text-slate-600">ผู้ตรวจสอบ</div>
        </div>
        <div>
          <div class="mb-7">ลงชื่อ ..........................................</div>
          <div class="font-bold">( ${escapeHtmlPr(cfg.approverName || '....................................')} )</div>
          <div class="text-slate-600">ผู้อนุมัติ</div>
        </div>
      </div>
    </div>`;
}

function renderPrModalBody(modeOverride = null) {
  const body = document.getElementById('pr-modal-body');
  if (!body) return;
  const est = calculatePrCostEstimate();
  const hdr = document.getElementById('pr-header-summary');
  if (hdr) {
    hdr.innerHTML = `ต้นทุน: <span class="text-slate-900">${fmtNum(est.directCost)}</span> | สุทธิ: <span class="text-emerald-700">${fmtNum(est.grandTotal)} บาท</span> (${Math.round(est.costPerSqm).toLocaleString()} บ./ตร.ม.)`;
  }
  const tab = modeOverride || prActiveTab;
  if (tab === 'prices') body.innerHTML = renderPrPricesTab(est);
  else if (tab === 'pr4') body.innerHTML = renderPr4SheetHtml(est);
  else if (tab === 'pr5') body.innerHTML = renderPr5SheetHtml(est);
  else if (tab === 'all') body.innerHTML = renderPr4SheetHtml(est) + `<div class="pr-page-break mt-6"></div>` + renderPr5SheetHtml(est);
}

function printPrReport(which = 'all') {
  const modal = document.getElementById('pr-cost-modal');
  if (!modal) return;
  const prevTab = prActiveTab;
  modal.classList.remove('hidden');
  renderPrModalBody(which);

  let dynStyle = document.getElementById('dynamic-pr-print-style');
  if (!dynStyle) {
    dynStyle = document.createElement('style');
    dynStyle.id = 'dynamic-pr-print-style';
    document.head.appendChild(dynStyle);
  }
  const orient = which === 'pr5' ? 'portrait' : 'landscape';
  dynStyle.textContent = `@media print { @page { size: A4 ${orient}; margin: 8mm; } body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }`;

  document.body.classList.add('printing-pr');
  const cleanup = () => {
    document.body.classList.remove('printing-pr');
    if (dynStyle) dynStyle.textContent = '';
    renderPrModalBody(prevTab);
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  setTimeout(() => {
    window.print();
    setTimeout(cleanup, 1500);
  }, 150);
}

function exportPrCSV() {
  const est = calculatePrCostEstimate();
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [
    [q('แบบ ปร. 4 - รายการปริมาณงานและราคา'), q(projectName), q(sheetNo)].join(','),
    ['ลำดับ', 'รายการ', 'จำนวน', 'หน่วย', 'ค่าวัสดุ/หน่วย', 'ค่าวัสดุรวม', 'ค่าแรง/หน่วย', 'ค่าแรงรวม', 'รวมเงิน', 'หมายเหตุ'].map(q).join(',')
  ];
  est.categories.filter(c => c.items.length > 0).forEach(cat => {
    lines.push([q(cat.no), q(cat.title), '', '', '', '', '', '', '', ''].join(','));
    cat.items.forEach((it, idx) => {
      lines.push([
        q(`${cat.no}.${idx + 1}`), q(it.label), it.qty.toFixed(2), q(it.unit),
        it.matUnit.toFixed(2), it.matTotal.toFixed(2), it.labUnit.toFixed(2), it.labTotal.toFixed(2),
        it.total.toFixed(2), q(it.note)
      ].join(','));
    });
    lines.push(['', q(`รวม${cat.title}`), '', '', '', cat.matSum.toFixed(2), '', cat.labSum.toFixed(2), cat.totalSum.toFixed(2), ''].join(','));
  });
  lines.push(['', q('รวมค่างานต้นทุน (Direct Cost)'), '', '', '', est.directMat.toFixed(2), '', est.directLab.toFixed(2), est.directCost.toFixed(2), ''].join(','));
  if (est.hangerBoq && est.hangerBoq.totalWeightKg > 0) {
    const hb = est.hangerBoq;
    lines.push([q('หมายเหตุ'), q(`เหล็กปลอกแขวนจุดต่อคานซอย (Hanger Bar — เสริมเพิ่มเติม): ${hb.totalWeightKg.toFixed(1)} กก. design (${hb.totalNodes} จุดตัดจริง, ${hb.totalStirrups} วง) รวมอยู่ในปริมาณเหล็กเสริมด้านบนแล้ว (ไม่คิดซ้ำ)`), '', '', '', '', '', '', '', ''].join(','));
  }
  lines.push('');
  lines.push([q('แบบ ปร. 5 - สรุปผลการประมาณราคาค่าก่อสร้าง')].join(','));
  if (est.cfg.mode === 'gov') {
    lines.push([q('ค่า Factor F'), est.factorF.toFixed(4)].join(','));
  } else {
    lines.push([q(`ค่าดำเนินการ (${est.cfg.overheadPct}%)`), est.overheadAmt.toFixed(2)].join(','));
    lines.push([q(`กำไร (${est.cfg.profitPct}%)`), est.profitAmt.toFixed(2)].join(','));
    lines.push([q('รวมก่อน VAT'), est.beforeVat.toFixed(2)].join(','));
    lines.push([q(`VAT (${est.cfg.vatPct}%)`), est.vatAmt.toFixed(2)].join(','));
  }
  lines.push([q('ยอดรวมค่าก่อสร้างสุทธิ (บาท)'), est.grandTotal.toFixed(2)].join(','));
  lines.push([q('ตัวอักษร'), q(thaiBahtText(est.grandTotal))].join(','));

  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const safeName = (projectName || 'RC_Plan').replace(/[\\/:*?"<>|]+/g, '_').trim();
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}_PR4_PR5_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
