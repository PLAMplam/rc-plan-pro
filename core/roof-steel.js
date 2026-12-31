// =============================================================================
// core/roof-steel.js — BIM Phase 1: Parametric Steel Roof Framing & QTO (v10.84)
// Classic global script (NO ES modules, file:// & GitHub Pages compatible)
// ZERO mutation to global calculateBOQ() / ปร.4 / ปร.5 totals.
// =============================================================================
(function (global) {
  'use strict';

  const ROOF_STEEL_CATALOG = {
    'C100x50x20x2.3':  { code: 'C100x50x20x2.3',  label: 'C100×50×20×2.3 (4.06 kg/m)',  shape: 'C',   hMm: 100, bMm: 50,  tMm: 2.3, kgPerM: 4.06 },
    'C100x50x20x3.2':  { code: 'C100x50x20x3.2',  label: 'C100×50×20×3.2 (5.50 kg/m)',  shape: 'C',   hMm: 100, bMm: 50,  tMm: 3.2, kgPerM: 5.50 },
    'C125x50x20x2.3':  { code: 'C125x50x20x2.3',  label: 'C125×50×20×2.3 (4.51 kg/m)',  shape: 'C',   hMm: 125, bMm: 50,  tMm: 2.3, kgPerM: 4.51 },
    'C125x50x20x3.2':  { code: 'C125x50x20x3.2',  label: 'C125×50×20×3.2 (6.13 kg/m)',  shape: 'C',   hMm: 125, bMm: 50,  tMm: 3.2, kgPerM: 6.13 },
    'C150x50x20x2.3':  { code: 'C150x50x20x2.3',  label: 'C150×50×20×2.3 (4.96 kg/m)',  shape: 'C',   hMm: 150, bMm: 50,  tMm: 2.3, kgPerM: 4.96 },
    'C150x50x20x3.2':  { code: 'C150x50x20x3.2',  label: 'C150×50×20×3.2 (6.76 kg/m)',  shape: 'C',   hMm: 150, bMm: 50,  tMm: 3.2, kgPerM: 6.76 },
    'C150x75x20x3.2':  { code: 'C150x75x20x3.2',  label: 'C150×75×20×3.2 (7.98 kg/m)',  shape: 'C',   hMm: 150, bMm: 75,  tMm: 3.2, kgPerM: 7.98 },
    'C200x75x20x3.2':  { code: 'C200x75x20x3.2',  label: 'C200×75×20×3.2 (9.27 kg/m)',  shape: 'C',   hMm: 200, bMm: 75,  tMm: 3.2, kgPerM: 9.27 },
    'BOX50x25x1.6':    { code: 'BOX50x25x1.6',    label: 'BOX50×25×1.6 (1.78 kg/m)',    shape: 'BOX', hMm: 50,  bMm: 25,  tMm: 1.6, kgPerM: 1.78 },
    'BOX50x50x2.0':    { code: 'BOX50x50x2.0',    label: 'BOX50×50×2.0 (2.96 kg/m)',    shape: 'BOX', hMm: 50,  bMm: 50,  tMm: 2.0, kgPerM: 2.96 },
    'BOX75x38x2.0':    { code: 'BOX75x38x2.0',    label: 'BOX75×38×2.0 (3.34 kg/m)',    shape: 'BOX', hMm: 75,  bMm: 38,  tMm: 2.0, kgPerM: 3.34 },
    'BOX75x75x2.3':    { code: 'BOX75x75x2.3',    label: 'BOX75×75×2.3 (5.19 kg/m)',    shape: 'BOX', hMm: 75,  bMm: 75,  tMm: 2.3, kgPerM: 5.19 },
    'BOX100x50x2.3':   { code: 'BOX100x50x2.3',   label: 'BOX100×50×2.3 (5.19 kg/m)',   shape: 'BOX', hMm: 100, bMm: 50,  tMm: 2.3, kgPerM: 5.19 },
    'BOX100x100x3.2':  { code: 'BOX100x100x3.2',  label: 'BOX100×100×3.2 (9.62 kg/m)',  shape: 'BOX', hMm: 100, bMm: 100, tMm: 3.2, kgPerM: 9.62 }
  };

  // Populate standard gross thin-walled section properties (cm, cm², cm³, cm⁴) on every catalog entry
  Object.keys(ROOF_STEEL_CATALOG).forEach((code) => {
    const it = ROOF_STEEL_CATALOG[code];
    const H = it.hMm / 10, B = it.bMm / 10, t = it.tMm / 10;
    let A = 0, Ix = 0, Iy = 0, Sx = 0, Sy = 0, Zx = 0, Zy = 0, Aw = 0, xc = B * 0.5;
    if (it.shape === 'BOX') {
      const Hi = Math.max(0.2, H - 2 * t), Bi = Math.max(0.2, B - 2 * t);
      A = H * B - Hi * Bi;
      Ix = (B * Math.pow(H, 3) - Bi * Math.pow(Hi, 3)) / 12;
      Iy = (H * Math.pow(B, 3) - Hi * Math.pow(Bi, 3)) / 12;
      Sx = Ix / (H * 0.5);
      Sy = Iy / (B * 0.5);
      Zx = (B * H * H - Bi * Hi * Hi) / 4;
      Zy = (H * B * B - Hi * Bi * Bi) / 4;
      Aw = 2 * H * t;
    } else {
      const lip = 2.0, hw = Math.max(0.5, H - t), bf = Math.max(0.5, B - t), cl = Math.max(0, lip - t * 0.5);
      const AwWeb = hw * t, Af = bf * t, Al = cl * t;
      A = AwWeb + 2 * Af + 2 * Al;
      const yLip = Math.max(0, hw * 0.5 - cl * 0.5);
      Ix = (t * Math.pow(hw, 3)) / 12 + 2 * (bf * Math.pow(t, 3) / 12 + Af * Math.pow(hw * 0.5, 2)) + 2 * (t * Math.pow(cl, 3) / 12 + Al * Math.pow(yLip, 2));
      Sx = Ix / (H * 0.5);
      Zx = AwWeb * (hw * 0.25) + 2 * Af * (hw * 0.5) + 2 * Al * yLip;
      const xW = t * 0.5, xF = B * 0.5, xL = B - t * 0.5;
      xc = (AwWeb * xW + 2 * Af * xF + 2 * Al * xL) / Math.max(0.01, A);
      Iy = (hw * Math.pow(t, 3)) / 12 + AwWeb * Math.pow(xW - xc, 2) + 2 * (t * Math.pow(bf, 3) / 12 + Af * Math.pow(xF - xc, 2)) + 2 * (cl * Math.pow(t, 3) / 12 + Al * Math.pow(xL - xc, 2));
      Sy = Iy / Math.max(xc, B - xc);
      Zy = Sy * 1.15;
      Aw = H * t;
    }
    it.A = Number(A.toFixed(3));
    it.Ix = Number(Ix.toFixed(2));
    it.Iy = Number(Iy.toFixed(2));
    it.Sx = Number(Sx.toFixed(2));
    it.Sy = Number(Sy.toFixed(2));
    it.Zx = Number(Zx.toFixed(2));
    it.Zy = Number(Zy.toFixed(2));
    it.rx = Number(Math.sqrt(Math.max(0.01, Ix / Math.max(0.01, A))).toFixed(2));
    it.ry = Number(Math.sqrt(Math.max(0.01, Iy / Math.max(0.01, A))).toFixed(2));
    it.Aw = Number(Aw.toFixed(2));
    it.xc = Number(xc.toFixed(2));
  });

  const ROOF_COVERING_PRESETS = {
    RF1: { code: 'RF1', label: 'RF1 — เมทัลชีทบุฉนวน PU โฟม 0.35 มม.', weightKgM2: 6,  recPitch: '10–25°' },
    RF2: { code: 'RF2', label: 'RF2 — กระเบื้องคอนกรีต ซีแพคโมเนีย',    weightKgM2: 45, recPitch: '25–35°' },
    RF3: { code: 'RF3', label: 'RF3 — กระเบื้องลอนคู่ ไฟเบอร์ซีเมนต์',  weightKgM2: 16, recPitch: '15–25°' }
  };

  const ROOF_ROLE_META = {
    ringBeam: { label: 'คานอะเสเหล็ก (Ring Beam)', order: 1 },
    ridge:    { label: 'เหล็กอกไก่ (Ridge)',       order: 2 },
    hip:      { label: 'เหล็กตะเข้สัน (Hip Rafter)', order: 3 },
    rafter:   { label: 'เหล็กจันทัน (Rafter)',     order: 4 },
    purlin:   { label: 'เหล็กแป (Purlin)',         order: 5 },
    kingPost: { label: 'เหล็กดั้ง & ขื่อ (King Post & Tie)', order: 6 }
  };

  const roofSteelState = {
    visible3D: true,
    roofType: 'gable', // 'gable' | 'hip' | 'monopitch'
    covering: 'RF1',
    pitchDeg: 25,
    overhangM: 1.00,
    ringBeamType: 'rc', // 'rc' | 'steel_2c' | 'steel_box'
    ringBeamSec: 'C150x50x20x3.2',
    ridgeSec: 'C150x50x20x3.2',
    ridgeDoubleC: true,
    hipSec: 'C150x50x20x3.2',
    rafterSec: 'C100x50x20x2.3',
    rafterSpacingM: 1.20,
    purlinSec: 'BOX50x25x1.6',
    purlinSpacingM: 1.00,
    kingPostSec: 'BOX75x75x2.3',
    createKingPostTie: true,
    plateSizeMode: 'inset', // 'inset' (col - 50 mm, min 100 mm, with 25 mm Non-Shrink Grout) | 'full' (col.b x col.h)
    plateThickMm: 9,        // 6 | 9 | 12 mm
    wastePct: 7,
    lastModel: null
  };

  function computeBasePlateDims(colWM, colDM, mode) {
    const w = Math.max(0.10, Number(colWM) || 0.20);
    const d = Math.max(0.10, Number(colDM) || w);
    if (mode === 'full') {
      return { plateWM: w, plateDM: d, isInset: false };
    }
    return {
      plateWM: Math.max(0.10, Number((w - 0.05).toFixed(4))),
      plateDM: Math.max(0.10, Number((d - 0.05).toFixed(4))),
      isInset: true
    };
  }

  function _rsNum(val, fallback, min, max) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    let out = n;
    if (typeof min === 'number') out = Math.max(min, out);
    if (typeof max === 'number') out = Math.min(max, out);
    return out;
  }

  function _rsGetSec(code, fallbackCode) {
    return ROOF_STEEL_CATALOG[code] || ROOF_STEEL_CATALOG[fallbackCode] || ROOF_STEEL_CATALOG['C150x50x20x3.2'];
  }

  function _rsFormatElev(v) {
    const n = Number(v) || 0;
    const sign = n > 0.0005 ? '+' : (n < -0.0005 ? '' : '±');
    return `${sign}${n.toFixed(2)} ม.`;
  }

  /**
   * Read building outer footprint (X, Z in meters) and top ring-beam elevation (Y in meters)
   * matching render/rebar-3d.js right-handed Three.js coordinates: X = gridX, Y = elevation Z, Z = gridY.
   */
  function getRoofSteelFootprint() {
    const gx = [0];
    if (typeof gridX !== 'undefined' && Array.isArray(gridX) && gridX.length > 0) {
      let acc = 0;
      for (let i = 0; i < gridX.length; i++) {
        acc += Math.max(0.5, Number(gridX[i]) || 0);
        gx.push(acc);
      }
    } else {
      gx.push(4.0, 8.0);
    }

    const gy = [0];
    if (typeof gridY !== 'undefined' && Array.isArray(gridY) && gridY.length > 0) {
      let acc = 0;
      for (let j = 0; j < gridY.length; j++) {
        acc += Math.max(0.5, Number(gridY[j]) || 0);
        gy.push(acc);
      }
    } else {
      gy.push(4.0, 8.0);
    }

    const roofFl = (typeof getRoofFloor === 'function')
      ? getRoofFloor()
      : ((typeof LEVEL_Z !== 'undefined' && Array.isArray(LEVEL_Z)) ? LEVEL_Z.length - 1 : 3);

    let ringBeamEl = 6.40;
    if (typeof LEVEL_Z !== 'undefined' && Array.isArray(LEVEL_Z) && LEVEL_Z.length > 0) {
      const idx = Math.max(0, Math.min(roofFl, LEVEL_Z.length - 1));
      const zVal = Number(LEVEL_Z[idx]);
      if (Number.isFinite(zVal)) ringBeamEl = zVal;
    }

    const minX = gx[0];
    const maxX = gx[gx.length - 1];
    const minZ = gy[0];
    const maxZ = gy[gy.length - 1];

    return {
      minX,
      maxX,
      minZ,
      maxZ,
      widthX: Math.max(1.0, maxX - minX),
      lengthZ: Math.max(1.0, maxZ - minZ),
      gridXPos: gx,
      gridZPos: gy,
      roofFloor: roofFl,
      ringBeamEl
    };
  }

  /**
   * Pure parametric roof framing geometry & standalone QTO calculation.
   * All spacing-based counts strictly follow ceil(span / spacing) + 1 (RULES.md §2).
   */
  function calculateRoofSteelModel(overrides) {
    const cfg = Object.assign({}, roofSteelState, overrides || {});
    const fp = getRoofSteelFootprint();

    const roofType = (cfg.roofType === 'hip' || cfg.roofType === 'monopitch') ? cfg.roofType : 'gable';
    const pitchDeg = _rsNum(cfg.pitchDeg, 25, 5, 60);
    const pitchRad = pitchDeg * Math.PI / 180;
    const tanP = Math.tan(pitchRad);
    const cosP = Math.cos(pitchRad);
    const ov = _rsNum(cfg.overhangM, 1.00, 0.0, 3.0);
    const rafterSp = _rsNum(cfg.rafterSpacingM, 1.20, 0.4, 3.0);
    const purlinSp = _rsNum(cfg.purlinSpacingM, 1.00, 0.3, 2.5);
    const wastePct = _rsNum(cfg.wastePct, 7, 0, 25);

    const ringSec = _rsGetSec(cfg.ringBeamSec, 'C150x50x20x3.2');
    const ridgeSec = _rsGetSec(cfg.ridgeSec, 'C150x50x20x3.2');
    const hipSec = _rsGetSec(cfg.hipSec, 'C150x50x20x3.2');
    const rafterSec = _rsGetSec(cfg.rafterSec, 'C100x50x20x2.3');
    const purlinSec = _rsGetSec(cfg.purlinSec, 'BOX50x25x1.6');
    const kingSec = _rsGetSec(cfg.kingPostSec, 'BOX75x75x2.3');

    const rafterHM = rafterSec.hMm / 1000;
    const purlinHM = purlinSec.hMm / 1000;
    const ridgeHM = ridgeSec.hMm / 1000;
    const kingHM = kingSec.hMm / 1000;
    // Vertical offset so purlins sit cleanly ON TOP of rafters
    const purlinLiftY = (rafterHM * 0.5 + purlinHM * 0.5) / Math.max(0.25, cosP);

    // Ridge runs along the longer axis (X if widthX >= lengthZ, else Z)
    const ridgeAlongX = fp.widthX >= fp.lengthZ;
    const longMin = ridgeAlongX ? fp.minX : fp.minZ;
    const longMax = ridgeAlongX ? fp.maxX : fp.maxZ;
    const shortMin = ridgeAlongX ? fp.minZ : fp.minX;
    const shortMax = ridgeAlongX ? fp.maxZ : fp.maxX;
    const longLen = longMax - longMin;
    const shortLen = shortMax - shortMin;
    const shortMid = (shortMin + shortMax) * 0.5;
    const longGrid = ridgeAlongX ? fp.gridXPos : fp.gridZPos;

    // Helper mapping local (u = along ridge, v = across ridge, y = elevation) -> world (x, y, z)
    const toWorld = (u, y, v) => ridgeAlongX
      ? { x: u, y: y, z: v }
      : { x: v, y: y, z: u };

    const ringEl = fp.ringBeamEl;
    const halfSpan = shortLen * 0.5;
    const rise = (roofType === 'monopitch') ? (shortLen * tanP) : (halfSpan * tanP);
    const ridgeEl = ringEl + rise;
    const eaveY = ringEl - ov * tanP;

    const members = [];
    let memberSeq = 1;

    function pushMember(role, sec, p1, p2, isDouble) {
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const dz = p2.z - p1.z;
      const len = Math.hypot(dx, dy, dz);
      if (!Number.isFinite(len) || len < 0.03) return;
      members.push({
        id: `RS-${memberSeq++}`,
        role,
        roleLabel: (ROOF_ROLE_META[role] && ROOF_ROLE_META[role].label) || role,
        secCode: sec.code,
        secLabel: sec.label,
        isDouble: !!isDouble,
        bM: sec.bMm / 1000,
        hM: sec.hMm / 1000,
        kgPerM: sec.kgPerM,
        x1: p1.x, y1: p1.y, z1: p1.z,
        x2: p2.x, y2: p2.y, z2: p2.z,
        lengthM: len
      });
    }

    // 1. Optional Steel Ring Beam (คานอะเส) along building perimeter at ringEl
    if (cfg.ringBeamType === 'steel_2c' || cfg.ringBeamType === 'steel_box') {
      const isDbl = cfg.ringBeamType === 'steel_2c';
      const rbSec = isDbl ? ringSec : _rsGetSec(cfg.ringBeamSec, 'BOX100x100x3.2');
      const rbY = ringEl - rbSec.hMm / 2000;
      const c1 = { x: fp.minX, y: rbY, z: fp.minZ };
      const c2 = { x: fp.maxX, y: rbY, z: fp.minZ };
      const c3 = { x: fp.maxX, y: rbY, z: fp.maxZ };
      const c4 = { x: fp.minX, y: rbY, z: fp.maxZ };
      pushMember('ringBeam', rbSec, c1, c2, isDbl);
      pushMember('ringBeam', rbSec, c2, c3, isDbl);
      pushMember('ringBeam', rbSec, c3, c4, isDbl);
      pushMember('ringBeam', rbSec, c4, c1, isDbl);
    }

    const uOutMin = longMin - ov;
    const uOutMax = longMax + ov;
    const vOutMin = shortMin - ov;
    const vOutMax = shortMax + ov;
    const outLongLen = uOutMax - uOutMin;
    const outShortLen = vOutMax - vOutMin;

    let slopedAreaM2 = 0;
    const planAreaM2 = outLongLen * outShortLen;

    if (roofType === 'gable') {
      // Ridge beam (อกไก่)
      pushMember(
        'ridge',
        ridgeSec,
        toWorld(uOutMin, ridgeEl, shortMid),
        toWorld(uOutMax, ridgeEl, shortMid),
        !!cfg.ridgeDoubleC
      );

      // Rafters (จันทัน) on both slopes: count = ceil(span / spacing) + 1
      const nRafters = Math.ceil(outLongLen / rafterSp) + 1;
      for (let i = 0; i < nRafters; i++) {
        const u = uOutMin + (outLongLen * i) / Math.max(1, nRafters - 1);
        // Side A (shortMin - ov -> shortMid)
        pushMember('rafter', rafterSec, toWorld(u, eaveY, vOutMin), toWorld(u, ridgeEl, shortMid), false);
        // Side B (shortMax + ov -> shortMid)
        pushMember('rafter', rafterSec, toWorld(u, eaveY, vOutMax), toWorld(u, ridgeEl, shortMid), false);
      }

      // Purlins (แป) sitting ON TOP of rafters on both slopes
      const horizRun = halfSpan + ov;
      const slopeRun = horizRun / Math.max(0.25, cosP);
      const nPurlinsSide = Math.ceil(slopeRun / purlinSp) + 1;
      for (let i = 0; i < nPurlinsSide; i++) {
        const frac = i / Math.max(1, nPurlinsSide - 1);
        // Avoid colliding right on ridge center (keep 0.08m offset near peak)
        const fClamped = Math.min(0.97, frac);
        const yP = eaveY + (ridgeEl - eaveY) * fClamped + purlinLiftY;
        const vA = vOutMin + (shortMid - vOutMin) * fClamped;
        const vB = vOutMax - (vOutMax - shortMid) * fClamped;
        pushMember('purlin', purlinSec, toWorld(uOutMin, yP, vA), toWorld(uOutMax, yP, vA), false);
        pushMember('purlin', purlinSec, toWorld(uOutMin, yP, vB), toWorld(uOutMax, yP, vB), false);
      }

      // King Posts & Tie Beams (ดั้ง & ขื่อ)
      if (cfg.createKingPostTie) {
        const trussUs = _rsGetTrussPositions(longGrid, longMin, longMax);
        for (let i = 0; i < trussUs.length; i++) {
          const u = trussUs[i];
          // Tie beam across short span at ringEl
          pushMember('kingPost', kingSec, toWorld(u, ringEl + kingHM * 0.5, shortMin), toWorld(u, ringEl + kingHM * 0.5, shortMax), false);
          // King post up to ridge underside
          pushMember('kingPost', kingSec, toWorld(u, ringEl + kingHM, shortMid), toWorld(u, ridgeEl - ridgeHM * 0.5, shortMid), false);
        }
      }

      slopedAreaM2 = 2 * outLongLen * slopeRun;
    } else if (roofType === 'hip') {
      const rU1 = longMin + halfSpan;
      const rU2 = longMax - halfSpan;
      const ridgeLen = Math.max(0, rU2 - rU1);
      const uMid = (longMin + longMax) * 0.5;
      const pRidge1 = toWorld(ridgeLen > 0.05 ? rU1 : uMid, ridgeEl, shortMid);
      const pRidge2 = toWorld(ridgeLen > 0.05 ? rU2 : uMid, ridgeEl, shortMid);

      // Ridge (อกไก่) if rectangular footprint
      if (ridgeLen > 0.05) {
        pushMember('ridge', ridgeSec, pRidge1, pRidge2, !!cfg.ridgeDoubleC);
      }

      // 4 Hip Rafters (ตะเข้สัน) from 4 outer eave corners to ridge endpoints
      const cSW = toWorld(uOutMin, eaveY, vOutMin);
      const cNW = toWorld(uOutMin, eaveY, vOutMax);
      const cSE = toWorld(uOutMax, eaveY, vOutMin);
      const cNE = toWorld(uOutMax, eaveY, vOutMax);
      pushMember('hip', hipSec, cSW, pRidge1, false);
      pushMember('hip', hipSec, cNW, pRidge1, false);
      pushMember('hip', hipSec, cSE, pRidge2, false);
      pushMember('hip', hipSec, cNE, pRidge2, false);

      // Side rafters along u (common rafters in middle + jack rafters under hips)
      const nRaftersU = Math.ceil(outLongLen / rafterSp) + 1;
      for (let i = 1; i < nRaftersU - 1; i++) {
        const u = uOutMin + (outLongLen * i) / Math.max(1, nRaftersU - 1);
        let topDistFromEave;
        if (u < (ridgeLen > 0.05 ? rU1 : uMid)) {
          topDistFromEave = u - uOutMin;
        } else if (u > (ridgeLen > 0.05 ? rU2 : uMid)) {
          topDistFromEave = uOutMax - u;
        } else {
          topDistFromEave = halfSpan + ov;
        }
        topDistFromEave = Math.min(halfSpan + ov, Math.max(0.15, topDistFromEave));
        const topY = eaveY + topDistFromEave * tanP;
        const vTopA = vOutMin + topDistFromEave;
        const vTopB = vOutMax - topDistFromEave;
        pushMember('rafter', rafterSec, toWorld(u, eaveY, vOutMin), toWorld(u, topY, vTopA), false);
        pushMember('rafter', rafterSec, toWorld(u, eaveY, vOutMax), toWorld(u, topY, vTopB), false);
      }

      // Hip-end rafters along v (front & back triangular hip faces)
      const nRaftersV = Math.ceil(outShortLen / rafterSp) + 1;
      for (let j = 1; j < nRaftersV - 1; j++) {
        const v = vOutMin + (outShortLen * j) / Math.max(1, nRaftersV - 1);
        const topDistFromEave = Math.min(v - vOutMin, vOutMax - v);
        if (topDistFromEave < 0.15) continue;
        const topY = eaveY + topDistFromEave * tanP;
        // West hip end (uOutMin -> inward)
        pushMember('rafter', rafterSec, toWorld(uOutMin, eaveY, v), toWorld(uOutMin + topDistFromEave, topY, v), false);
        // East hip end (uOutMax -> inward)
        pushMember('rafter', rafterSec, toWorld(uOutMax, eaveY, v), toWorld(uOutMax - topDistFromEave, topY, v), false);
      }

      // Concentric perimeter purlin rings (แป 4 ด้าน) sitting ON TOP of rafters
      const horizRun = halfSpan + ov;
      const slopeRun = horizRun / Math.max(0.25, cosP);
      const nRings = Math.ceil(slopeRun / purlinSp) + 1;
      for (let i = 0; i < nRings; i++) {
        const frac = Math.min(0.95, i / Math.max(1, nRings - 1));
        const inset = horizRun * frac;
        const yP = eaveY + inset * tanP + purlinLiftY;
        const u1 = uOutMin + inset;
        const u2 = uOutMax - inset;
        const v1 = vOutMin + inset;
        const v2 = vOutMax - inset;
        if (u2 - u1 > 0.12 && v2 - v1 > 0.12) {
          pushMember('purlin', purlinSec, toWorld(u1, yP, v1), toWorld(u2, yP, v1), false);
          pushMember('purlin', purlinSec, toWorld(u2, yP, v1), toWorld(u2, yP, v2), false);
          pushMember('purlin', purlinSec, toWorld(u2, yP, v2), toWorld(u1, yP, v2), false);
          pushMember('purlin', purlinSec, toWorld(u1, yP, v2), toWorld(u1, yP, v1), false);
        }
      }

      // King Posts & Tie Beams at ridge endpoints + interior grid lines
      if (cfg.createKingPostTie) {
        const trussUs = [];
        if (ridgeLen > 0.05) {
          trussUs.push(rU1, rU2);
          for (let i = 0; i < longGrid.length; i++) {
            const g = longGrid[i];
            if (g > rU1 + 0.6 && g < rU2 - 0.6) trussUs.push(g);
          }
        } else {
          trussUs.push(uMid);
        }
        trussUs.sort((a, b) => a - b);
        for (let i = 0; i < trussUs.length; i++) {
          const u = trussUs[i];
          pushMember('kingPost', kingSec, toWorld(u, ringEl + kingHM * 0.5, shortMin), toWorld(u, ringEl + kingHM * 0.5, shortMax), false);
          pushMember('kingPost', kingSec, toWorld(u, ringEl + kingHM, shortMid), toWorld(u, ridgeEl - ridgeHM * 0.5, shortMid), false);
        }
      }

      // Exact hip roof sloped area = planArea / cos(pitch) (all 4 faces share identical pitch)
      slopedAreaM2 = planAreaM2 / Math.max(0.25, cosP);
    } else {
      // MONOPITCH (ทรงหมาแหงน): low eave at shortMin - ov, high edge at shortMax + ov
      const yLowEave = ringEl - ov * tanP;
      const yHighWall = ringEl + rise;
      const yHighEave = yHighWall + ov * tanP;

      // Top ridge/wall plate beam along high edge (shortMax)
      pushMember(
        'ridge',
        ridgeSec,
        toWorld(uOutMin, yHighWall, shortMax),
        toWorld(uOutMax, yHighWall, shortMax),
        !!cfg.ridgeDoubleC
      );

      // Rafters sloping from low eave to high eave
      const nRafters = Math.ceil(outLongLen / rafterSp) + 1;
      for (let i = 0; i < nRafters; i++) {
        const u = uOutMin + (outLongLen * i) / Math.max(1, nRafters - 1);
        pushMember('rafter', rafterSec, toWorld(u, yLowEave, vOutMin), toWorld(u, yHighEave, vOutMax), false);
      }

      // Purlins sitting ON TOP of rafters
      const fullSlopeLen = outShortLen / Math.max(0.25, cosP);
      const nPurlins = Math.ceil(fullSlopeLen / purlinSp) + 1;
      for (let i = 0; i < nPurlins; i++) {
        const frac = i / Math.max(1, nPurlins - 1);
        const v = vOutMin + outShortLen * frac;
        const yP = yLowEave + (yHighEave - yLowEave) * frac + purlinLiftY;
        pushMember('purlin', purlinSec, toWorld(uOutMin, yP, v), toWorld(uOutMax, yP, v), false);
      }

      // Struts / King posts along high wall + tie beams
      if (cfg.createKingPostTie) {
        const trussUs = _rsGetTrussPositions(longGrid, longMin, longMax);
        for (let i = 0; i < trussUs.length; i++) {
          const u = trussUs[i];
          pushMember('kingPost', kingSec, toWorld(u, ringEl + kingHM * 0.5, shortMin), toWorld(u, ringEl + kingHM * 0.5, shortMax), false);
          pushMember('kingPost', kingSec, toWorld(u, ringEl + kingHM, shortMax), toWorld(u, yHighWall - ridgeHM * 0.5, shortMax), false);
        }
      }

      slopedAreaM2 = outLongLen * fullSlopeLen;
    }

    // Aggregate Standalone QTO (grouped by role + section)
    const rowMap = new Map();
    for (let i = 0; i < members.length; i++) {
      const m = members[i];
      const mult = m.isDouble ? 2 : 1;
      const key = `${m.role}__${m.secCode}__${m.isDouble ? '2x' : '1x'}`;
      if (!rowMap.has(key)) {
        rowMap.set(key, {
          role: m.role,
          order: (ROOF_ROLE_META[m.role] && ROOF_ROLE_META[m.role].order) || 99,
          roleLabel: m.roleLabel,
          secCode: m.isDouble ? `2×${m.secCode}` : m.secCode,
          kgPerM: m.kgPerM,
          isHardware: false,
          pieces: 0,
          piecesLabel: '',
          totalLenM: 0,
          totalWeightKg: 0,
          stockBars6m: 0,
          stockDisplay: ''
        });
      }
      const row = rowMap.get(key);
      row.pieces += mult;
      row.totalLenM += m.lengthM * mult;
      row.totalWeightKg += m.lengthM * mult * m.kgPerM;
    }

    const qtoRows = Array.from(rowMap.values()).sort((a, b) => a.order - b.order);
    let grandLenM = 0;
    let framingWeightKg = 0;
    let grandStockBars6m = 0;
    for (let i = 0; i < qtoRows.length; i++) {
      const r = qtoRows[i];
      r.stockBars6m = Math.ceil((r.totalLenM * (1 + wastePct / 100)) / 6.0);
      r.piecesLabel = String(r.pieces);
      r.stockDisplay = `${r.stockBars6m} เส้น`;
      grandLenM += r.totalLenM;
      framingWeightKg += r.totalWeightKg;
      grandStockBars6m += r.stockBars6m;
    }

    // Column-Head Steel Base Plates (inset or full, 6/9/12 mm x 7,850 kg/m³) & J-Bolts (4 pcs / 1 set per col, Ø12 x 0.30 m)
    const plateSizeMode = (cfg.plateSizeMode === 'full') ? 'full' : 'inset';
    const plateThickMm = [6, 9, 12].includes(Number(cfg.plateThickMm)) ? Number(cfg.plateThickMm) : 9;
    const plateThickM = plateThickMm / 1000;
    const connections = [];
    let connectionsWeightKg = 0;
    const plateGroups = new Map();
    const seenCols = new Set();
    let totalPlates = 0;
    const roofFl = Number.isFinite(fp.roofFloor) ? fp.roofFloor : 3;
    const _getLvlZ = (fl) => {
      if (typeof LEVEL_Z !== 'undefined' && Array.isArray(LEVEL_Z) && LEVEL_Z[fl] != null) return Number(LEVEL_Z[fl]);
      return fl <= 0 ? -1.20 : (fl - 1) * 3.20;
    };
    if (typeof columns !== 'undefined' && Array.isArray(columns)) {
      for (let i = 0; i < columns.length; i++) {
        const c = columns[i];
        const fl = Number(c.floor);
        if (!Number.isFinite(fl) || fl < 0) continue;
        const colTopY = _getLvlZ(fl + 1);
        if (Math.abs(colTopY - ringEl) > 0.06 && fl !== roofFl - 1) continue;
        const cKey = `${c.i}:${c.j}`;
        if (seenCols.has(cKey)) continue;
        seenCols.add(cKey);

        let colW = Number(c.w) || 0;
        let colD = Number(c.d) || 0;
        if ((!colW || !colD) && typeof c.size === 'string' && c.size.includes('x')) {
          const pts = c.size.split('x').map(Number);
          colW = pts[0] || 0.20;
          colD = pts[1] || colW;
        }
        if (colW > 5) colW /= 100; // cm -> m safety guard
        if (colD > 5) colD /= 100;
        if (!colW) colW = 0.20;
        if (!colD) colD = colW;

        const dims = computeBasePlateDims(colW, colD, plateSizeMode);
        const bMm = Math.round(dims.plateWM * 1000);
        const hMm = Math.round(dims.plateDM * 1000);
        const szKey = `${bMm}x${hMm}`;
        if (!plateGroups.has(szKey)) {
          plateGroups.set(szKey, { bMm, hMm, plateWM: dims.plateWM, plateDM: dims.plateDM, count: 0 });
        }
        plateGroups.get(szKey).count += 1;
        totalPlates += 1;
      }
    }

    const plateList = Array.from(plateGroups.values()).sort((a, b) => (a.bMm * a.hMm) - (b.bMm * b.hMm) || a.bMm - b.bMm);
    for (let i = 0; i < plateList.length; i++) {
      const pg = plateList[i];
      const unitWeightKg = pg.plateWM * pg.plateDM * plateThickM * 7850; // b_m * h_m * t_m * 7,850 kg/m³
      const totalWeightKg = unitWeightKg * pg.count;
      connections.push({
        role: 'basePlate',
        roleLabel: 'เพลทหัวเสา',
        secCode: `PL ${pg.bMm}×${pg.hMm}×${plateThickMm} มม.`,
        unit: 'แผ่น',
        qty: pg.count,
        piecesLabel: `${pg.count} แผ่น`,
        unitWeightKg,
        totalWeightKg,
        lengthM: null,
        stockBars6m: null,
        stockDisplay: `${pg.count} แผ่น`
      });
      connectionsWeightKg += totalWeightKg;
    }

    const totalBolts = totalPlates * 4;
    if (totalBolts > 0) {
      const boltUnitKg = 0.888 * 0.30; // Ø12 mm x 0.30 m = 0.2664 kg/ตัว (~1.066 kg/ชุด)
      const totalWeightKg = totalBolts * boltUnitKg;
      connections.push({
        role: 'anchorBolt',
        roleLabel: 'ขาเหล็กยึดเพลท (4 ตัว/ต้น)',
        secCode: 'J-Bolt Ø12×300 มม.',
        unit: 'ชุด',
        qty: totalPlates,
        boltCount: totalBolts,
        piecesLabel: `${totalPlates} ชุด (${totalBolts} ตัว)`,
        unitWeightKg: boltUnitKg * 4,
        boltUnitWeightKg: boltUnitKg,
        totalWeightKg,
        lengthM: null,
        stockBars6m: null,
        stockDisplay: `${totalBolts} ตัว`
      });
      connectionsWeightKg += totalWeightKg;
    }

    const grandWeightKg = framingWeightKg + connectionsWeightKg;
    const coveringMeta = ROOF_COVERING_PRESETS[cfg.covering] || ROOF_COVERING_PRESETS.RF1;

    const result = {
      config: {
        roofType,
        covering: coveringMeta.code,
        coveringLabel: coveringMeta.label,
        pitchDeg,
        overhangM: ov,
        ringBeamType: cfg.ringBeamType,
        ridgeSec: ridgeSec.code,
        ridgeDoubleC: !!cfg.ridgeDoubleC,
        hipSec: hipSec.code,
        rafterSec: rafterSec.code,
        rafterSpacingM: rafterSp,
        purlinSec: purlinSec.code,
        purlinSpacingM: purlinSp,
        kingPostSec: kingSec.code,
        createKingPostTie: !!cfg.createKingPostTie,
        plateSizeMode,
        plateThickMm,
        wastePct
      },
      footprint: fp,
      elevations: {
        ringBeamEl: ringEl,
        ridgeEl: ridgeEl,
        eaveEl: eaveY,
        riseM: rise
      },
      areas: {
        planAreaM2,
        slopedAreaM2
      },
      members,
      qto: {
        rows: qtoRows,
        connections,
        grandLenM,
        framingWeightKg,
        connectionsWeightKg,
        grandWeightKg,
        grandStockBars6m,
        totalPlates,
        totalBolts,
        wastePct
      }
    };

    roofSteelState.lastModel = result;
    return result;
  }

  function _rsGetTrussPositions(longGrid, longMin, longMax) {
    if (Array.isArray(longGrid) && longGrid.length >= 2) {
      return longGrid.slice();
    }
    const span = Math.max(1.0, longMax - longMin);
    const n = Math.max(2, Math.ceil(span / 4.0) + 1);
    const out = [];
    for (let i = 0; i < n; i++) {
      out.push(longMin + (span * i) / (n - 1));
    }
    return out;
  }

  // ===========================================================================
  // THREE.JS 3D ROOF RENDERER (Dedicated THREE.Group named 'roofSteelGroup')
  // ===========================================================================
  function disposeRoofSteelThreeGroup(group) {
    if (!group) return;
    group.traverse((obj) => {
      if (obj.geometry && typeof obj.geometry.dispose === 'function') {
        obj.geometry.dispose();
      }
      if (obj.material) {
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m && typeof m.dispose === 'function' && m.dispose());
        } else if (typeof obj.material.dispose === 'function') {
          obj.material.dispose();
        }
      }
    });
    if (group.parent) group.parent.remove(group);
  }

  function buildRoofSteelThreeGroup(THREE, model) {
    const group = new THREE.Group();
    group.name = 'roofSteelGroup';
    const bounds = new THREE.Box3();

    if (!model || !Array.isArray(model.members) || model.members.length === 0) {
      return { group, bounds };
    }

    const matMain = new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      metalness: 0.28,
      roughness: 0.42
    });
    const matPurlin = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      metalness: 0.22,
      roughness: 0.45
    });
    const matEdge = new THREE.LineBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.50
    });

    const worldUp = new THREE.Vector3(0, 1, 0);
    const altUp = new THREE.Vector3(1, 0, 0);
    const p1 = new THREE.Vector3();
    const p2 = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const mid = new THREE.Vector3();
    const side = new THREE.Vector3();
    const normalUp = new THREE.Vector3();
    const basisMat = new THREE.Matrix4();
    const quat = new THREE.Quaternion();

    for (let i = 0; i < model.members.length; i++) {
      const m = model.members[i];
      p1.set(m.x1, m.y1, m.z1);
      p2.set(m.x2, m.y2, m.z2);
      dir.subVectors(p2, p1);
      const len = dir.length();
      if (!Number.isFinite(len) || len < 0.02) continue;
      dir.normalize();
      mid.addVectors(p1, p2).multiplyScalar(0.5);

      const isVert = Math.abs(dir.y) > 0.92;
      const ref = isVert ? altUp : worldUp;
      side.crossVectors(dir, ref).normalize();
      normalUp.crossVectors(side, dir).normalize();
      if (!isVert && normalUp.y < 0) {
        side.negate();
        normalUp.negate();
      }
      basisMat.makeBasis(side, dir, normalUp);
      quat.setFromRotationMatrix(basisMat);

      const b = Math.max(0.025, m.bM || 0.05);
      const h = Math.max(0.035, m.hM || 0.10);
      const mat = (m.role === 'purlin') ? matPurlin : matMain;

      const offsets = m.isDouble ? [-b * 0.56, b * 0.56] : [0];

      for (let k = 0; k < offsets.length; k++) {
        const geom = new THREE.BoxGeometry(b, len, h);
        const mesh = new THREE.Mesh(geom, mat);
        mesh.position.copy(mid);
        if (m.isDouble) {
          mesh.position.addScaledVector(side, offsets[k]);
        }
        mesh.quaternion.copy(quat);
        mesh.userData = {
          roofRole: m.role,
          secCode: m.secCode,
          bM: b,
          hM: h,
          lenM: len,
          isVertical: isVert
        };

        const edges = new THREE.EdgesGeometry(geom, 20);
        const line = new THREE.LineSegments(edges, matEdge);
        mesh.add(line);

        group.add(mesh);
      }

      bounds.expandByPoint(p1);
      bounds.expandByPoint(p2);
    }

    group.visible = !!roofSteelState.visible3D;
    return { group, bounds };
  }

  // ===========================================================================
  // UI MODAL CONTROLLER (#rs-modal — "หลังคาเหล็ก")
  // ===========================================================================
  function _rsPopulateSectionSelect(elId, selectedCode, filterShape) {
    const sel = document.getElementById(elId);
    if (!sel) return;
    const keys = Object.keys(ROOF_STEEL_CATALOG).filter((k) => {
      if (!filterShape) return true;
      return ROOF_STEEL_CATALOG[k].shape === filterShape;
    });
    sel.innerHTML = keys.map((k) => {
      const it = ROOF_STEEL_CATALOG[k];
      const s = k === selectedCode ? ' selected' : '';
      return `<option value="${it.code}"${s}>${it.label}</option>`;
    }).join('');
  }

  function _rsSyncInputsFromState() {
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = !!v; };

    ['gable', 'hip', 'monopitch'].forEach((t) => {
      const b = document.getElementById(`rs-type-${t}`);
      if (!b) return;
      const active = roofSteelState.roofType === t;
      b.className = active
        ? 'flex-1 py-1.5 px-2 rounded-lg bg-blue-600 text-white font-black text-xs shadow transition'
        : 'flex-1 py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs border border-slate-700 transition';
    });

    setVal('rs-covering', roofSteelState.covering);
    setVal('rs-pitch', roofSteelState.pitchDeg);
    setVal('rs-overhang', roofSteelState.overhangM.toFixed(2));
    setVal('rs-ring-type', roofSteelState.ringBeamType);

    _rsPopulateSectionSelect('rs-ridge-sec', roofSteelState.ridgeSec, null);
    _rsPopulateSectionSelect('rs-hip-sec', roofSteelState.hipSec, null);
    _rsPopulateSectionSelect('rs-rafter-sec', roofSteelState.rafterSec, null);
    _rsPopulateSectionSelect('rs-purlin-sec', roofSteelState.purlinSec, null);
    _rsPopulateSectionSelect('rs-king-sec', roofSteelState.kingPostSec, null);

    setChk('rs-ridge-double', roofSteelState.ridgeDoubleC);
    setVal('rs-rafter-sp', roofSteelState.rafterSpacingM.toFixed(2));
    setVal('rs-purlin-sp', roofSteelState.purlinSpacingM.toFixed(2));
    setChk('rs-king-enable', roofSteelState.createKingPostTie);
    setVal('rs-plate-mode', roofSteelState.plateSizeMode || 'inset');
    setVal('rs-plate-thick', String(roofSteelState.plateThickMm || 9));

    const hipWrap = document.getElementById('rs-hip-wrap');
    if (hipWrap) {
      hipWrap.style.opacity = roofSteelState.roofType === 'hip' ? '1' : '0.45';
    }
  }

  function _rsReadInputsToState() {
    const getVal = (id, fb) => { const el = document.getElementById(id); return el ? el.value : fb; };
    const getChk = (id, fb) => { const el = document.getElementById(id); return el ? !!el.checked : fb; };

    roofSteelState.covering = getVal('rs-covering', roofSteelState.covering);
    roofSteelState.pitchDeg = _rsNum(getVal('rs-pitch', 25), 25, 5, 60);
    roofSteelState.overhangM = _rsNum(getVal('rs-overhang', 1.0), 1.0, 0, 3.0);
    roofSteelState.ringBeamType = getVal('rs-ring-type', 'rc');
    roofSteelState.ridgeSec = getVal('rs-ridge-sec', 'C150x50x20x3.2');
    roofSteelState.ridgeDoubleC = getChk('rs-ridge-double', true);
    roofSteelState.hipSec = getVal('rs-hip-sec', 'C150x50x20x3.2');
    roofSteelState.rafterSec = getVal('rs-rafter-sec', 'C100x50x20x2.3');
    roofSteelState.rafterSpacingM = _rsNum(getVal('rs-rafter-sp', 1.2), 1.2, 0.4, 3.0);
    roofSteelState.purlinSec = getVal('rs-purlin-sec', 'BOX50x25x1.6');
    roofSteelState.purlinSpacingM = _rsNum(getVal('rs-purlin-sp', 1.0), 1.0, 0.3, 2.5);
    roofSteelState.kingPostSec = getVal('rs-king-sec', 'BOX75x75x2.3');
    roofSteelState.createKingPostTie = getChk('rs-king-enable', true);
    roofSteelState.plateSizeMode = (getVal('rs-plate-mode', roofSteelState.plateSizeMode || 'inset') === 'full') ? 'full' : 'inset';
    const pt = Number(getVal('rs-plate-thick', roofSteelState.plateThickMm || 9));
    roofSteelState.plateThickMm = [6, 9, 12].includes(pt) ? pt : 9;
  }

  function rsSetRoofType(type) {
    if (type !== 'gable' && type !== 'hip' && type !== 'monopitch') return;
    roofSteelState.roofType = type;
    _rsSyncInputsFromState();
    rsRecalcAndRender();
  }

  function rsRecalcAndRender() {
    _rsReadInputsToState();
    const model = calculateRoofSteelModel();

    // Update live elevation & footprint summary
    const setTxt = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
    setTxt('rs-el-ring', _rsFormatElev(model.elevations.ringBeamEl));
    setTxt('rs-el-ridge', _rsFormatElev(model.elevations.ridgeEl));
    setTxt('rs-el-rise', `${model.elevations.riseM.toFixed(2)} ม.`);
    setTxt('rs-fp-size', `${model.footprint.widthX.toFixed(2)} × ${model.footprint.lengthZ.toFixed(2)} ม.`);
    setTxt('rs-slope-area', `${model.areas.slopedAreaM2.toFixed(2)} ตร.ม.`);
    setTxt('rs-total-kg', `${model.qto.grandWeightKg.toFixed(1)} กก.`);
    setTxt('rs-total-bars', `${model.qto.grandStockBars6m} เส้น`);

    // Render QTO table (Framing + Connections divider + Subtotals + Grand Total + Density Note)
    const tbody = document.getElementById('rs-qto-tbody');
    if (tbody) {
      const framingHtml = model.qto.rows.map((r) => `
        <tr class="border-b border-slate-800/80 hover:bg-slate-800/40">
          <td class="py-1.5 px-2 font-semibold text-slate-200">${r.roleLabel}</td>
          <td class="py-1.5 px-2 font-mono text-sky-300 whitespace-nowrap">${r.secCode}</td>
          <td class="py-1.5 px-2 font-mono text-right text-slate-200 whitespace-nowrap">${r.pieces}</td>
          <td class="py-1.5 px-2 font-mono text-right text-slate-200">${r.totalLenM.toFixed(2)}</td>
          <td class="py-1.5 px-2 font-mono text-right font-bold text-amber-300">${r.totalWeightKg.toFixed(1)}</td>
          <td class="py-1.5 px-2 font-mono text-right text-emerald-300 whitespace-nowrap">${r.stockBars6m}</td>
        </tr>`).join('');

      const ringNoteRow = (model.config.ringBeamType === 'rc')
        ? `<tr class="border-b border-slate-800/80 bg-slate-900/40">
            <td class="py-1 px-2 text-slate-400">คานอะเส คสล. (RB1)</td>
            <td class="py-1 px-2 font-mono text-slate-400" colspan="5">ใช้คานอะเส คสล. จากโมเดลหลัก (ไม่รวมในน้ำหนักโครงเหล็ก)</td>
          </tr>`
        : '';

      const conns = Array.isArray(model.qto.connections) ? model.qto.connections : [];
      const framingSubtotalHtml = conns.length > 0
        ? `<tr class="border-b border-slate-700/80 bg-slate-800/40 font-bold">
            <td class="py-1.5 px-2 text-slate-300" colspan="3">รวมโครงเหล็ก (Framing)</td>
            <td class="py-1.5 px-2 font-mono text-right text-slate-200">${model.qto.grandLenM.toFixed(2)} ม.</td>
            <td class="py-1.5 px-2 font-mono text-right text-amber-300">${model.qto.framingWeightKg.toFixed(1)}</td>
            <td class="py-1.5 px-2 font-mono text-right text-emerald-300">${model.qto.grandStockBars6m} เส้น</td>
          </tr>`
        : '';

      const connSectionHtml = conns.length > 0
        ? `<tr class="border-b border-sky-500/30 bg-sky-500/15">
            <td class="py-1.5 px-2 font-black text-sky-400 text-[11px] uppercase tracking-wide" colspan="6">🔩 อุปกรณ์ยึดเหนี่ยว (เพลทหัวเสา &amp; J-Bolt)</td>
          </tr>` + conns.map((c) => `
          <tr class="border-b border-slate-800/80 bg-sky-500/10 hover:bg-sky-500/15">
            <td class="py-1.5 px-2 font-semibold text-slate-200">${c.roleLabel}</td>
            <td class="py-1.5 px-2 font-mono text-sky-300 whitespace-nowrap">${c.secCode}</td>
            <td class="py-1.5 px-2 font-mono text-right text-slate-200 whitespace-nowrap">${c.piecesLabel}</td>
            <td class="py-1.5 px-2 font-mono text-right text-slate-400">—</td>
            <td class="py-1.5 px-2 font-mono text-right font-bold text-amber-300">${c.totalWeightKg.toFixed(1)}</td>
            <td class="py-1.5 px-2 font-mono text-right text-slate-400">—</td>
          </tr>`).join('') + `
          <tr class="border-b border-slate-700/80 bg-slate-800/40 font-bold">
            <td class="py-1.5 px-2 text-slate-300" colspan="3">รวมเพลทและ J-Bolt (Connections)</td>
            <td class="py-1.5 px-2 font-mono text-right text-slate-400">—</td>
            <td class="py-1.5 px-2 font-mono text-right text-amber-300">${model.qto.connectionsWeightKg.toFixed(1)}</td>
            <td class="py-1.5 px-2 font-mono text-right text-sky-400 whitespace-nowrap">${model.qto.totalPlates} ชุด</td>
          </tr>`
        : '';

      tbody.innerHTML = ringNoteRow + framingHtml + framingSubtotalHtml + connSectionHtml;
    }

    const tfoot = document.getElementById('rs-qto-tfoot');
    if (tfoot) {
      tfoot.innerHTML = `
        <tr class="bg-slate-800/90 font-black text-white">
          <td class="py-2 px-2" colspan="3">รวมน้ำหนักสุทธิ (Grand Total — Standalone QTO)</td>
          <td class="py-2 px-2 font-mono text-right">${model.qto.grandLenM.toFixed(2)} ม.</td>
          <td class="py-2 px-2 font-mono text-right text-amber-300">${model.qto.grandWeightKg.toFixed(1)} กก.</td>
          <td class="py-2 px-2 font-mono text-right text-emerald-300">${model.qto.grandStockBars6m} เส้น</td>
        </tr>
        <tr class="bg-amber-500/10">
          <td class="py-1.5 px-2 text-[10.5px] font-medium text-slate-500" colspan="6">
            <div>หมายเหตุ: น้ำหนักเพลทคำนวณที่ความหนาแน่นเหล็ก 7,850 กก./ลบ.ม. (ไม่รวมค่าเผื่อตัด/ลวดเชื่อม/แหวนรอง)</div>
            <div class="text-sky-600 font-semibold mt-0.5">แนะนำใช้ปูน Non-Shrink Grout เทอุดใต้เพลทหนา 25 มม. เพื่อป้องกันโพรง (กรณีใช้เพลทเล็กกว่าหน้าเสา)</div>
          </td>
        </tr>`;
    }

    // Sync live 3D roofSteelGroup if 3D Rebar Studio is active
    if (typeof global.r3dRefreshRoofSteel === 'function') {
      global.r3dRefreshRoofSteel();
    }
  }

  function openRoofSteelModal() {
    const modal = document.getElementById('rs-modal');
    if (!modal) return;
    modal.classList.remove('hidden');
    _rsSyncInputsFromState();
    rsRecalcAndRender();
  }

  function closeRoofSteelModal() {
    const modal = document.getElementById('rs-modal');
    if (modal) modal.classList.add('hidden');
  }

  function rsOpenIn3DView() {
    roofSteelState.visible3D = true;
    rsRecalcAndRender();
    closeRoofSteelModal();
    if (typeof setViewMode === 'function') setViewMode('3d');
    if (typeof toggleMain3DRebarStudio === 'function') {
      if (!global.r3dState || !global.r3dState.mainActive) {
        toggleMain3DRebarStudio(true);
      } else if (typeof global.r3dRefreshRoofSteel === 'function') {
        global.r3dRefreshRoofSteel();
      }
    }
    if (typeof r3dSyncRoofToggleUI === 'function') r3dSyncRoofToggleUI();
  }

  function r3dToggleRoofSteel(forceState) {
    roofSteelState.visible3D = (typeof forceState === 'boolean') ? forceState : !roofSteelState.visible3D;
    if (typeof global.r3dRefreshRoofSteel === 'function') {
      global.r3dRefreshRoofSteel();
    }
    r3dSyncRoofToggleUI();
  }

  function r3dSyncRoofToggleUI() {
    const on = !!roofSteelState.visible3D;
    const btn1 = document.getElementById('r3d-btn-roof-toggle');
    if (btn1) {
      btn1.className = on
        ? 'px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-500 text-white font-bold text-[10px] transition'
        : 'px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600 font-semibold text-[10px] transition';
      btn1.textContent = on ? '🏠 หลังคา: เปิด' : '🏠 หลังคา: ปิด';
    }
    const btn2 = document.getElementById('r3d-dc-roof-toggle');
    if (btn2) {
      btn2.className = on
        ? 'py-1 px-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white font-bold text-[10px] transition'
        : 'py-1 px-1.5 rounded bg-slate-700 hover:bg-slate-600 text-slate-200 font-semibold text-[10px] transition';
      btn2.textContent = on ? '🏠 หลังคา (ON)' : '🏠 หลังคา (OFF)';
    }
  }

  function _rsCsvCell(val) {
    const s = String(val == null ? '' : val);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function _rsCsvRow(arr) {
    return arr.map(_rsCsvCell).join(',');
  }

  function exportRoofSteelQtoCSV() {
    const model = roofSteelState.lastModel || calculateRoofSteelModel();
    const typeLabels = { gable: 'ทรงจั่ว (Gable)', hip: 'ทรงปั้นหยา (Hip)', monopitch: 'ทรงหมาแหงน (Monopitch)' };
    const lines = [
      _rsCsvRow(['RC Plan Pro — ตารางถอดปริมาณโครงหลังคาเหล็ก (Standalone Roof QTO)']),
      _rsCsvRow(['ทรงหลังคา', typeLabels[model.config.roofType] || model.config.roofType, 'ความชัน', `${model.config.pitchDeg} องศา`, 'ชายคายื่น', `${model.config.overhangM.toFixed(2)} ม.`]),
      _rsCsvRow(['วัสดุมุง', model.config.coveringLabel, 'พื้นที่ลาดเอียง', `${model.areas.slopedAreaM2.toFixed(2)} ตร.ม.`, 'ระดับอะเส', `${model.elevations.ringBeamEl.toFixed(2)} ม.`, 'ระดับอกไก่', `${model.elevations.ridgeEl.toFixed(2)} ม.`]),
      '',
      _rsCsvRow(['ชิ้นส่วน', 'หน้าตัดเหล็ก', 'นน.มาตรฐาน', 'จำนวน', 'ความยาวรวม (ม.)', 'น้ำหนักรวม (กก.)', `ประมาณการท่อน 6 ม. (รวมเผื่อ ${model.qto.wastePct}%)`])
    ];

    model.qto.rows.forEach((r) => {
      lines.push(_rsCsvRow([
        r.roleLabel,
        r.secCode,
        `${r.kgPerM.toFixed(2)} กก./ม.`,
        r.pieces,
        r.totalLenM.toFixed(2),
        r.totalWeightKg.toFixed(2),
        r.stockBars6m
      ]));
    });

    const conns = Array.isArray(model.qto.connections) ? model.qto.connections : [];
    if (conns.length > 0) {
      lines.push(_rsCsvRow([
        'รวมโครงเหล็ก (Framing)',
        '',
        '',
        '',
        model.qto.grandLenM.toFixed(2),
        model.qto.framingWeightKg.toFixed(2),
        model.qto.grandStockBars6m
      ]));
      lines.push(_rsCsvRow(['อุปกรณ์ยึดเหนี่ยว (เพลทหัวเสา & J-Bolt)', '', '', '', '', '', '']));
      conns.forEach((c) => {
        const unitWtStr = c.role === 'basePlate'
          ? `${c.unitWeightKg.toFixed(3)} กก./แผ่น`
          : `${(c.boltUnitWeightKg || 0.2664).toFixed(4)} กก./ตัว`;
        lines.push(_rsCsvRow([
          c.roleLabel,
          c.secCode,
          unitWtStr,
          c.piecesLabel,
          '—',
          c.totalWeightKg.toFixed(2),
          '—'
        ]));
      });
      lines.push(_rsCsvRow([
        'รวมเพลทและ J-Bolt (Connections)',
        '',
        '',
        `${model.qto.totalPlates} ชุด`,
        '—',
        model.qto.connectionsWeightKg.toFixed(2),
        '—'
      ]));
    }

    lines.push(_rsCsvRow([
      'รวมน้ำหนักสุทธิ (Grand Total — ไม่รวมใน BOQ คสล.)',
      '',
      '',
      '',
      model.qto.grandLenM.toFixed(2),
      model.qto.grandWeightKg.toFixed(2),
      model.qto.grandStockBars6m
    ]));
    lines.push(_rsCsvRow(['หมายเหตุ: น้ำหนักเพลทคำนวณที่ความหนาแน่นเหล็ก 7,850 กก./ลบ.ม. (ไม่รวมค่าเผื่อตัด/ลวดเชื่อม/แหวนรอง)']));
    lines.push(_rsCsvRow(['แนะนำใช้ปูน Non-Shrink Grout เทอุดใต้เพลทหนา 25 มม. เพื่อป้องกันโพรง (กรณีใช้เพลทเล็กกว่าหน้าเสา)']));

    const csvText = '\uFEFF' + lines.join('\n');
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rc_plan_pro_roof_steel_qto_${model.config.roofType}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { ok: true, filename: a.download, rows: model.qto.rows.length + conns.length, grandWeightKg: model.qto.grandWeightKg, csvText };
  }

  // Expose classic globals
  global.ROOF_STEEL_CATALOG = ROOF_STEEL_CATALOG;
  global.ROOF_COVERING_PRESETS = ROOF_COVERING_PRESETS;
  global.roofSteelState = roofSteelState;
  global.computeBasePlateDims = computeBasePlateDims;
  global.getRoofSteelFootprint = getRoofSteelFootprint;
  global.calculateRoofSteelModel = calculateRoofSteelModel;
  global.buildRoofSteelThreeGroup = buildRoofSteelThreeGroup;
  global.disposeRoofSteelThreeGroup = disposeRoofSteelThreeGroup;
  global.openRoofSteelModal = openRoofSteelModal;
  global.closeRoofSteelModal = closeRoofSteelModal;
  global.rsSetRoofType = rsSetRoofType;
  global.rsRecalcAndRender = rsRecalcAndRender;
  global.rsOpenIn3DView = rsOpenIn3DView;
  global.r3dToggleRoofSteel = r3dToggleRoofSteel;
  global.r3dSyncRoofToggleUI = r3dSyncRoofToggleUI;
  global.exportRoofSteelQtoCSV = exportRoofSteelQtoCSV;
})(window);
