// =============================================================================
// === REBAR SHOP DRAWING (PHASE B - T3 & 4-LEG) ===
// =============================================================================
// Classic global-scope script (NO ES modules) so file:// & GitHub Pages PWA work.
// Provides:
//   - computeStirrupLegs(bwMm, nBarsLayer1, covMm, tieDiaMm, mainDiaMm)
//   - calculateColumnHeadPlanSpec(joint, opts)
//   - renderColumnHeadPlanSVG(planSpec, styleMode)       [T-3 Top-Down 1:10]
//   - buildColumnHeadT3SheetSvg(planSpecs, styleMode, sheetTitle)
//   - jdChSendAllT3ToA3L()                               [Batch S-T3-1, S-T3-2...]
//   - jdChSetViewMode / jdChSetLayer / jdChCycleOuterAxis / jdChBuildInspectorCardHtml
//
// Strict Guardrails:
//   - Pure SVG only (no Canvas / Three.js).
//   - Does NOT mutate global calculateBOQ() totals.
//   - All stirrups default to 135-deg seismic hooks ("ขอ 135").
//   - Excludes sample joints (isSample: true) from batch S-T3 A3L exports.
// =============================================================================

(function initColumnHeadPlanModule() {
  'use strict';

  function _chEsc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function _chParseBar(specStr, defN, defDia) {
    if (!specStr || specStr === 'none') {
      const mm = (typeof BAR_DIA_MM !== 'undefined' && BAR_DIA_MM[defDia]) || 16;
      return { n: defN, dia: defDia, mm };
    }
    const m = String(specStr).trim().match(/^(\d+)\s*-\s*([A-Z]{2}\d+)$/i);
    if (!m) {
      const mm = (typeof BAR_DIA_MM !== 'undefined' && BAR_DIA_MM[defDia]) || 16;
      return { n: defN, dia: defDia, mm };
    }
    const n = Math.max(1, parseInt(m[1], 10) || defN);
    const dia = m[2].toUpperCase();
    const mm = (typeof BAR_DIA_MM !== 'undefined' && BAR_DIA_MM[dia]) || parseInt(dia.replace(/\D/g, ''), 10) || 16;
    return { n, dia, mm };
  }

  function _chParseExtraBar(specStr) {
    if (!specStr || specStr === 'none' || !String(specStr).includes('-')) return null;
    const m = String(specStr).trim().match(/^(\d+)\s*-\s*([A-Z]{2}\d+)$/i);
    if (!m) return null;
    const n = parseInt(m[1], 10) || 0;
    if (n <= 0) return null;
    const dia = m[2].toUpperCase();
    const mm = (typeof BAR_DIA_MM !== 'undefined' && BAR_DIA_MM[dia]) || parseInt(dia.replace(/\D/g, ''), 10) || 16;
    return { n, dia, mm };
  }

  function _chParseTie(specStr, defDia, defMm) {
    const parts = String(specStr || `${defDia}@0.15`).split('@');
    const dia = (parts[0] || defDia).trim().toUpperCase();
    const mm = (typeof BAR_DIA_MM !== 'undefined' && BAR_DIA_MM[dia]) || parseInt(dia.replace(/\D/g, ''), 10) || defMm;
    const spaceM = parseFloat(parts[1]) || 0.15;
    return { dia, mm, spaceMm: Math.max(50, Math.round(spaceM * 1000)) };
  }

  function _chBarAreaCm2(dia, mm) {
    if (typeof BAR_AREA_CM2 !== 'undefined' && BAR_AREA_CM2[dia]) return BAR_AREA_CM2[dia];
    return Math.PI * Math.pow((mm || 16) / 10, 2) / 4;
  }

  function _chPalette(styleMode) {
    const bw = styleMode === 'bw';
    return {
      bw,
      bg: '#ffffff',
      concFill: bw ? '#f8fafc' : '#f1f5f9',
      concStroke: '#0f172a',
      concHatch: bw ? '#cbd5e1' : '#cbd5e1',
      outerBar: bw ? '#0f172a' : '#ea580c',     // orange/amber for outer (อยู่บนสุด)
      innerBar: bw ? '#1e293b' : '#dc2626',     // crimson/red for inner (สอดใต้)
      colBar: bw ? '#0f172a' : '#16a34a',       // emerald green for column vertical bars
      stirrup: bw ? '#475569' : '#64748b',      // slate/gray for ties
      clashRing: bw ? '#0f172a' : '#dc2626',
      jogStroke: bw ? '#0f172a' : '#d97706',
      dim: bw ? '#1e293b' : '#475569',
      text: '#0f172a',
      subText: '#475569',
      ok: bw ? '#0f172a' : '#059669',
      warn: bw ? '#0f172a' : '#b45309',
      fail: bw ? '#0f172a' : '#b91c1c',
      warnBg: bw ? '#f8fafc' : '#fffbeb',
      stampBg: bw ? '#f8fafc' : '#fff1f2',
      halo: '#ffffff'
    };
  }

  // ===========================================================================
  // 1) 4-LEGGED STIRRUP HELPER (ACI 318 Sec. 25.7.2.3 — 150 mm lateral support)
  // ===========================================================================
  function computeStirrupLegs(bwMm, nBarsLayer1, covMm = 30, tieDiaMm = 9, mainDiaMm = 16) {
    const bw = Math.max(150, Number(bwMm) || 200);
    const n = Math.max(2, parseInt(nBarsLayer1, 10) || 2);
    const cov = Math.max(20, Number(covMm) || 30);
    const tDia = Math.max(6, Number(tieDiaMm) || 9);
    const mDia = Math.max(10, Number(mainDiaMm) || 16);

    const outerW = Math.max(80, Math.round(bw - 2 * cov));
    const coreClearW = Math.max(60, bw - 2 * cov - 2 * tDia);
    const sBarCC = n > 1 ? (coreClearW - mDia) / (n - 1) : coreClearW;
    const sClear = Math.max(0, sBarCC - mDia);

    const needs4Legs = (n >= 4 && (sClear > 150 || bw >= 300));
    if (!needs4Legs) {
      return {
        legs: 2,
        hasInner: false,
        outerW,
        innerW: 0,
        barClearMm: Math.round(sClear),
        reason: n >= 4
          ? `ปลอก 2 ขาเพียงพอ (ระยะช่องว่างเหล็ก ${Math.round(sClear)} มม. ≤ 150 มม.)`
          : 'ปลอก 2 ขาเพียงพอ (เหล็กแกน ≤ 3 เส้น)'
      };
    }

    // Wrap the middle pair of bars symmetrically inside outer stirrup
    const innerSpanCC = (n === 4) ? sBarCC : sBarCC * Math.max(1, n - 3);
    const rawInnerW = Math.round(innerSpanCC + mDia + tDia);
    const innerW = Math.max(80, Math.min(outerW - 40, rawInnerW));

    const reason = sClear > 150
      ? `ระยะห่างเหล็ก ${Math.round(sClear)} มม. เกินเกณฑ์ยึดรั้ง 150 มม. (แนะนำปลอก 4 ขา วงนอก+วงใน ขอ 135°)`
      : `หน้าตัดกว้าง ${Math.round(bw)} มม. และมีเหล็ก ${n} เส้น (แนะนำปลอก 4 ขา วงนอก+วงใน ขอ 135°)`;

    return {
      legs: 4,
      hasInner: innerW >= 80 && innerW < outerW - 24,
      outerW,
      innerW,
      barClearMm: Math.round(sClear),
      reason
    };
  }

  // Distribute N bars symmetrically across [-halfSpan, +halfSpan] (returns integer-ish coords)
  function _chDistributeBars(n, halfSpan) {
    if (n <= 1) return [0];
    const pts = [];
    for (let k = 0; k < n; k++) {
      pts.push(-halfSpan + (2 * halfSpan * k) / (n - 1));
    }
    return pts;
  }

  // Build integer mm chain dimensions summing EXACTLY to totalMm
  function _chBuildChainDims(totalMm, barCoordsMm) {
    const sorted = [...barCoordsMm].sort((a, b) => a - b);
    const half = totalMm / 2;
    const raw = [];
    let prev = -half;
    sorted.forEach(c => {
      raw.push(c - prev);
      prev = c;
    });
    raw.push(half - prev);
    const rounded = raw.map(v => Math.max(0, Math.round(v)));
    const diff = Math.round(totalMm) - rounded.reduce((s, v) => s + v, 0);
    if (diff !== 0 && rounded.length > 0) {
      // Absorb rounding residue into the middle gap (keeps symmetric edges exact)
      const midIdx = Math.floor(rounded.length / 2);
      rounded[midIdx] = Math.max(0, rounded[midIdx] + diff);
    }
    return rounded;
  }

  // Build column vertical bar coordinates (corners + symmetric intermediate face bars)
  function _chBuildColBars(colCount, cxMm, cyMm, covColMm, tieColMm, dbColMm) {
    const hx = Math.max(30, cxMm / 2 - covColMm - tieColMm - dbColMm / 2);
    const hy = Math.max(30, cyMm / 2 - covColMm - tieColMm - dbColMm / 2);
    const bars = [
      { x: -hx, y: -hy, role: 'corner' },
      { x: hx, y: -hy, role: 'corner' },
      { x: hx, y: hy, role: 'corner' },
      { x: -hx, y: hy, role: 'corner' }
    ];
    let rem = Math.max(0, (parseInt(colCount, 10) || 4) - 4);
    if (rem >= 2) {
      // First pair on X-faces (top/bottom if cx >= cy, else left/right)
      if (cxMm >= cyMm) {
        bars.push({ x: 0, y: -hy, role: 'mid' });
        bars.push({ x: 0, y: hy, role: 'mid' });
      } else {
        bars.push({ x: -hx, y: 0, role: 'mid' });
        bars.push({ x: hx, y: 0, role: 'mid' });
      }
      rem -= 2;
    }
    if (rem >= 2) {
      if (cxMm >= cyMm) {
        bars.push({ x: -hx, y: 0, role: 'mid' });
        bars.push({ x: hx, y: 0, role: 'mid' });
      } else {
        bars.push({ x: 0, y: -hy, role: 'mid' });
        bars.push({ x: 0, y: hy, role: 'mid' });
      }
      rem -= 2;
    }
    // Distribute any extra bars (e.g., 10, 12) evenly along the 4 edges
    let ringStep = 1;
    while (rem >= 4 && ringStep <= 3) {
      const f = ringStep / (ringStep + 2);
      bars.push({ x: -hx * f, y: -hy, role: 'mid' });
      bars.push({ x: hx * f, y: -hy, role: 'mid' });
      bars.push({ x: -hx * f, y: hy, role: 'mid' });
      bars.push({ x: hx * f, y: hy, role: 'mid' });
      rem -= 4;
      ringStep++;
    }
    return bars;
  }

  // ===========================================================================
  // 2) COLUMN-HEAD BAR-CLASH & SPACING ENGINE — calculateColumnHeadPlanSpec
  // ===========================================================================
  function calculateColumnHeadPlanSpec(joint, opts = {}) {
    const layer = opts.layer === 'bot' ? 'bot' : 'top';
    const outerAxisPref = (opts.outerAxis === 'X' || opts.outerAxis === 'Y') ? opts.outerAxis : 'auto';
    const dAggMm = Math.max(10, Number(opts.dAggMm) || 19);
    const coverColMm = Math.max(20, Number(opts.coverColMm) || 30);
    const coverBeamMm = Math.max(20, Number(opts.coverBeamMm) || 30);

    const ref = (joint && joint.nodeRef) ? joint.nodeRef : {};
    const specDims = (joint && joint.spec && joint.spec.dims) ? joint.spec.dims : {};
    const code = (joint && joint.code) || (joint && joint.spec && joint.spec.type) || 'BC-EXT';

    // Column dimensions & bars
    const cxMm = Math.max(150, Math.round(specDims.colWcm ? specDims.colWcm * 10 : 250));
    const cyMm = Math.max(150, Math.round(specDims.colLcm ? specDims.colLcm * 10 : 250));
    const colTag = specDims.colTag || (ref.colBelow && ref.colBelow.tag) || 'C1';
    const colMainInfo = _chParseBar(specDims.colMainSpec || (ref.colBelow && ref.colBelow.mainBar) || '4-DB16', 4, 'DB16');
    const colTieInfo = _chParseTie(specDims.colTieSpec || (ref.colBelow && ref.colBelow.tieBar) || 'RB6@0.15', 'RB6', 6);

    const isColumnTerminating = (code === 'BC-ROOF') || (ref.colAbove === null && ref.colBelow != null);
    const gridLabel = ref.gridLabel || (joint && joint.sampleLocations ? String(joint.sampleLocations).split(',')[0].trim() : `${colTag}`);

    // Determine incoming directions (-X, +X, -Y, +Y)
    const dirsSet = new Set();
    if (Array.isArray(ref.dirs) && ref.dirs.length > 0) {
      ref.dirs.forEach(d => dirsSet.add(d));
    } else if (code === 'BC-INT') {
      dirsSet.add('-X'); dirsSet.add('+X'); dirsSet.add('-Y'); dirsSet.add('+Y');
    } else if (code === 'BC-CORNER') {
      dirsSet.add('+X'); dirsSet.add('+Y');
    } else {
      dirsSet.add('-X'); dirsSet.add('+X'); dirsSet.add('+Y');
    }

    // Group incoming beams by axis (X vs Y)
    const rawBeams = Array.isArray(ref.beams) ? ref.beams : [];
    const xBeams = [];
    const yBeams = [];
    rawBeams.forEach(b => {
      if (b.start && b.end) {
        if (Math.abs(b.end.i - b.start.i) >= Math.abs(b.end.j - b.start.j)) xBeams.push(b);
        else yBeams.push(b);
      } else {
        xBeams.push(b);
      }
    });

    const hasX = dirsSet.has('-X') || dirsSet.has('+X');
    const hasY = dirsSet.has('-Y') || dirsSet.has('+Y');

    const summarizeAxisBeams = (axis, arr, present) => {
      if (!present) return null;
      const fallback = {
        tag: specDims.beamTag || 'B1',
        size: `${((specDims.beamWcm || 20) / 100).toFixed(2)}x${((specDims.beamHcm || 40) / 100).toFixed(2)}`,
        length: 4.0,
        topBar: specDims.beamTopSpec || '2-DB16',
        botBar: specDims.beamBotSpec || '3-DB16',
        extraBar: specDims.beamExtraSpec || 'none',
        stirrup: specDims.beamStirSpec || 'RB6@0.15'
      };
      const list = arr.length > 0 ? arr : [fallback];
      let rep = list[0];
      let maxScore = -1;
      let maxSpanM = 0;
      let maxHcm = 0;
      let maxAsCm2 = 0;

      list.forEach(b => {
        const [bwM, bhM] = String(b.size || '0.20x0.40').split('x').map(Number);
        const hCm = (bhM || 0.40) * 100;
        const barStr = layer === 'top' ? b.topBar : b.botBar;
        const pb = _chParseBar(barStr, layer === 'top' ? 2 : 3, 'DB16');
        const ex = layer === 'top' ? _chParseExtraBar(b.extraBar) : null;
        const asCm2 = pb.n * _chBarAreaCm2(pb.dia, pb.mm) + (ex ? ex.n * _chBarAreaCm2(ex.dia, ex.mm) : 0);
        const lenM = Number(b.length) || 4.0;
        const score = asCm2 * 10 + hCm * 0.5 + lenM;
        if (score > maxScore) { maxScore = score; rep = b; }
        maxSpanM = Math.max(maxSpanM, lenM);
        maxHcm = Math.max(maxHcm, hCm);
        maxAsCm2 = Math.max(maxAsCm2, asCm2);
      });

      const [bwM, bhM] = String(rep.size || '0.20x0.40').split('x').map(Number);
      const bMm = Math.max(150, Math.round((bwM || 0.20) * 1000));
      const hMm = Math.max(250, Math.round((bhM || 0.40) * 1000));
      const barInfo = _chParseBar(layer === 'top' ? rep.topBar : rep.botBar, layer === 'top' ? 2 : 3, 'DB16');
      const extraInfo = layer === 'top' ? _chParseExtraBar(rep.extraBar) : null;
      const stirInfo = _chParseTie(rep.stirrup || 'RB6@0.15', 'RB6', 6);
      const halfSpan = Math.max(20, bMm / 2 - coverBeamMm - stirInfo.mm - barInfo.mm / 2);
      const origCoords = _chDistributeBars(barInfo.n, halfSpan);
      const chainMm = _chBuildChainDims(bMm, origCoords);

      // Clear spacing between adjacent beam bars
      let minGapCC = bMm;
      for (let k = 1; k < origCoords.length; k++) {
        minGapCC = Math.min(minGapCC, origCoords[k] - origCoords[k - 1]);
      }
      const sClearMinMm = barInfo.n > 1 ? Math.max(0, Math.round(minGapCC - barInfo.mm)) : Math.round(bMm - 2 * coverBeamMm);
      const sClearReqMm = Math.max(25, barInfo.mm, Math.ceil((4 / 3) * dAggMm));
      const spacingStatus = barInfo.n <= 1 ? 'OK' : (sClearMinMm < sClearReqMm ? 'FAIL' : (sClearMinMm < sClearReqMm + 10 ? 'WARN' : 'OK'));

      // 4-legged stirrup check
      const stirLegs = computeStirrupLegs(bMm, barInfo.n, coverBeamMm, stirInfo.mm, barInfo.mm);

      return {
        axis,
        tag: rep.tag || (axis === 'X' ? 'B1' : 'B2'),
        bMm,
        hMm,
        spanM: Number(maxSpanM.toFixed(2)),
        asCm2: Number(maxAsCm2.toFixed(2)),
        bar: barInfo,
        extraBar: extraInfo,
        stir: stirInfo,
        stirLegs,
        origCoords,
        chainMm,
        sClearMinMm,
        sClearReqMm,
        spacingStatus,
        isContinuous: axis === 'X' ? (dirsSet.has('-X') && dirsSet.has('+X')) : (dirsSet.has('-Y') && dirsSet.has('+Y')),
        hasNeg: dirsSet.has(axis === 'X' ? '-X' : '-Y'),
        hasPos: dirsSet.has(axis === 'X' ? '+X' : '+Y'),
        colPerpDimMm: axis === 'X' ? cyMm : cxMm,
        colParaDimMm: axis === 'X' ? cxMm : cyMm,
        barsDetail: []
      };
    };

    const axisX = summarizeAxisBeams('X', xBeams, hasX);
    const axisY = summarizeAxisBeams('Y', yBeams, hasY);

    // Axis Layer Priority (outer = อยู่บนสุด for top / อยู่ล่างสุด for bottom)
    let outerAxis = 'X';
    if (outerAxisPref === 'X' && axisX) outerAxis = 'X';
    else if (outerAxisPref === 'Y' && axisY) outerAxis = 'Y';
    else if (axisX && axisY) {
      if (axisY.asCm2 > axisX.asCm2 + 0.05) outerAxis = 'Y';
      else if (Math.abs(axisY.asCm2 - axisX.asCm2) <= 0.05 && axisY.hMm > axisX.hMm) outerAxis = 'Y';
      else if (Math.abs(axisY.asCm2 - axisX.asCm2) <= 0.05 && axisY.hMm === axisX.hMm && axisY.spanM > axisX.spanM + 0.1) outerAxis = 'Y';
      else outerAxis = 'X';
    } else if (axisY && !axisX) {
      outerAxis = 'Y';
    }

    const outerBeam = outerAxis === 'X' ? axisX : axisY;
    const innerBeam = outerAxis === 'X' ? axisY : axisX;
    const innerAxis = innerBeam ? innerBeam.axis : null;

    const dEffDropMm = (outerBeam && innerBeam) ? outerBeam.bar.mm : 0;
    const dEffDropWithSpacerMm = dEffDropMm > 0 ? dEffDropMm + 25 : 0;

    // Column vertical bars
    const colBars = _chBuildColBars(colMainInfo.n, cxMm, cyMm, coverColMm, colTieInfo.mm, colMainInfo.mm);
    const coreHalfX = Math.max(25, cxMm / 2 - coverColMm - colTieInfo.mm - colMainInfo.mm / 2);
    const coreHalfY = Math.max(25, cyMm / 2 - coverColMm - colTieInfo.mm - colMainInfo.mm / 2);

    // Clash detection & crank geometry (1:6 slope max) per active axis
    let anyJogged = false;
    let anyClash = false;
    let anyOutsideCore = false;
    let maxJogMm = 0;
    let minClearInCoreMm = Infinity;

    const analyzeAxisClashes = (ax) => {
      if (!ax) return;
      const coreHalfPerp = ax.axis === 'X' ? coreHalfY : coreHalfX;
      const bWiderThanCol = ax.bMm > ax.colPerpDimMm + 1;
      const details = [];

      // Collect column bars relevant along perpendicular axis
      const colPerpCoords = [...new Set(colBars.map(cb => Math.round(ax.axis === 'X' ? cb.y : cb.x)))].sort((a, b) => a - b);
      const minClearContact = (ax.bar.mm + colMainInfo.mm) / 2;

      ax.origCoords.forEach((origPos, idx) => {
        const outsideCore = Math.abs(origPos) > (coreHalfPerp + colMainInfo.mm * 0.25);
        if (outsideCore && bWiderThanCol) anyOutsideCore = true;

        let corePos = origPos;
        let jogMm = 0;
        let status = 'OK';
        let clashWithCol = null;

        // Check physical overlap against column vertical bars
        for (const cCoord of colPerpCoords) {
          const dist = Math.abs(origPos - cCoord);
          if (dist < minClearContact + 1) {
            clashWithCol = cCoord;
            break;
          }
        }

        if (clashWithCol !== null) {
          // Shift inward toward 0 so the beam bar clears the column bar cleanly inside core
          const targetOffset = minClearContact + 12; // ~12 mm breathing room
          const sign = origPos >= 0 ? -1 : 1;
          let cand = clashWithCol + sign * targetOffset;
          // Ensure shifted bar doesn't cross past center unnecessarily for outer bars
          if (Math.abs(cand) > coreHalfPerp - ax.bar.mm * 0.2) {
            cand = (origPos >= 0 ? 1 : -1) * Math.max(10, coreHalfPerp - targetOffset);
          }
          jogMm = Math.round(Math.abs(cand - origPos));
          if (jogMm >= 4 && jogMm <= 75) {
            corePos = cand;
            status = 'JOGGED';
            anyJogged = true;
            maxJogMm = Math.max(maxJogMm, jogMm);
          } else {
            status = 'CLASH';
            anyClash = true;
          }
        }

        const jogLenMm = jogMm > 0 ? Math.max(150, Math.round(6 * jogMm)) : 0;
        details.push({
          idx,
          origPos: Math.round(origPos * 10) / 10,
          corePos: Math.round(corePos * 10) / 10,
          jogMm,
          jogLenMm,
          outsideCore,
          status
        });
      });

      // Re-check minimum clear spacing inside core after jogging
      const coreSorted = details.map(d => d.corePos).sort((a, b) => a - b);
      let sClearInCore = ax.sClearMinMm;
      if (coreSorted.length > 1) {
        let mGap = Infinity;
        for (let k = 1; k < coreSorted.length; k++) {
          mGap = Math.min(mGap, coreSorted[k] - coreSorted[k - 1]);
        }
        sClearInCore = Math.round(mGap - ax.bar.mm);
        if (sClearInCore < ax.sClearReqMm) {
          anyClash = true;
        }
      }
      minClearInCoreMm = Math.min(minClearInCoreMm, sClearInCore);
      ax.sClearInCoreMm = sClearInCore;
      ax.barsDetail = details;
    };

    analyzeAxisClashes(axisX);
    analyzeAxisClashes(axisY);

    // Overall spacing & worst status
    const activeAxes = [axisX, axisY].filter(Boolean);
    const minClearOverallMm = activeAxes.reduce((m, ax) => Math.min(m, ax.sClearMinMm), 999);
    const maxReqOverallMm = activeAxes.reduce((m, ax) => Math.max(m, ax.sClearReqMm), 25);

    let status = 'OK';
    if (anyClash || activeAxes.some(ax => ax.spacingStatus === 'FAIL')) {
      status = 'FAIL';
    } else if (anyJogged || anyOutsideCore || activeAxes.some(ax => ax.spacingStatus === 'WARN') || activeAxes.some(ax => ax.stirLegs.legs === 4) || dEffDropMm >= 20) {
      status = 'WARN';
    }

    // Build concise Thai site notes
    const layerWordOuter = layer === 'top' ? 'อยู่บนสุด' : 'อยู่ล่างสุด';
    const layerWordInner = layer === 'top' ? 'สอดใต้' : 'วางซ้อนบน';
    const barWord = layer === 'top' ? 'เหล็กบน' : 'เหล็กล่าง';
    const notes = [];
    if (outerBeam && innerBeam) {
      notes.push(`${barWord} ${outerBeam.tag} (${outerBeam.axis}) ${layerWordOuter} · ${barWord} ${innerBeam.tag} (${innerBeam.axis}) ${layerWordInner} *`);
    } else if (outerBeam) {
      notes.push(`${barWord} ${outerBeam.tag} (${outerBeam.axis}) แนวเดียว (ไม่มีจุดตัดตั้งฉาก)`);
    }
    const hasExtraBars = activeAxes.some(ax => !!ax.extraBar);
    if (hasExtraBars && layer === 'top') {
      notes.push('เหล็กเสริมบนอยู่ตรงใต้เหล็กบนทุกเส้น');
    }
    if (isColumnTerminating) {
      notes.push('เสาจบที่ชั้นนี้ — ปลายเหล็กยืนงอฉากเข้าคาน *');
    }
    if (anyJogged) {
      notes.push(`ดัดหลบเหล็กยืนเสา (ความชัน ≤ 1:6) ระยะสูงสุด ${maxJogMm} มม. *`);
    }
    if (anyOutsideCore) {
      notes.push('คานกว้างกว่าเสา — เหล็กร้อยนอกแกนเสา ต้องตรวจระยะยึดเหนี่ยว/งอฉาก *');
    }

    const legSummary = activeAxes.map(ax => `${ax.tag}: ${ax.stirLegs.legs} ขา${ax.stirLegs.hasInner ? ' (วงนอก+วงใน)' : ''}`).join(' | ');

    return {
      jointId: (joint && joint.id) || 'J?',
      code,
      gridLabel,
      colTag,
      cxMm,
      cyMm,
      colMain: colMainInfo,
      colTie: colTieInfo,
      colBars,
      coverColMm,
      coverBeamMm,
      dAggMm,
      layer,
      layerLabel: layer === 'top' ? 'เหล็กบน (Top Layer)' : 'เหล็กล่าง (Bottom Layer)',
      outerAxis,
      innerAxis,
      outerAxisPref,
      axisX,
      axisY,
      outerBeam,
      innerBeam,
      dirs: [...dirsSet],
      isColumnTerminating,
      hasExtraBars,
      dEffDropMm,
      dEffDropWithSpacerMm,
      minClearOverallMm: minClearOverallMm === 999 ? 0 : minClearOverallMm,
      maxReqOverallMm,
      minClearInCoreMm: Number.isFinite(minClearInCoreMm) ? minClearInCoreMm : 0,
      anyJogged,
      anyClash,
      anyOutsideCore,
      maxJogMm,
      legSummary,
      notes,
      status,
      isSample: !!(joint && joint.isSample)
    };
  }

  // ===========================================================================
  // 3) PURE SVG RENDERER — renderColumnHeadPlanSVG(planSpec, styleMode) [T-3]
  // ===========================================================================
  function _chDrawZigZagCut(x1, y1, x2, y2, stroke) {
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const ux = dx / len, uy = dy / len;
    const z = 5;
    const pts = [
      [x1, y1],
      [mx - ux * 6, my - uy * 6],
      [mx - ux * 2 + nx * z, my - uy * 2 + ny * z],
      [mx + ux * 2 - nx * z, my + uy * 2 - ny * z],
      [mx + ux * 6, my + uy * 6],
      [x2, y2]
    ].map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
    return `<polyline points="${pts}" fill="none" stroke="${stroke}" stroke-width="1.2" stroke-linejoin="round"/>`;
  }

  function renderColumnHeadPlanSVG(planSpec, styleMode = 'color', opts = {}) {
    const pal = _chPalette(styleMode);
    const compact = !!opts.compact;
    const W = compact ? 540 : 780;
    const H = compact ? 540 : 620;
    const cx = W / 2;
    const cy = compact ? 248 : 275;

    const maxCol = Math.max(planSpec.cxMm, planSpec.cyMm, planSpec.axisX?.bMm || 0, planSpec.axisY?.bMm || 0, 250);
    const armLenMm = Math.round(Math.max(260, Math.min(380, maxCol * 1.08)));
    const maxTotalMm = maxCol + 2 * armLenMm;
    const pxPerMm = (compact ? 310 : 380) / Math.max(600, maxTotalMm);

    const colWpx = planSpec.cxMm * pxPerMm;
    const colHpx = planSpec.cyMm * pxPerMm;
    const armPx = armLenMm * pxPerMm;

    const out = [];
    if (!compact) {
      out.push(`<defs>
        <pattern id="ch-conc-hatch-${_chEsc(planSpec.jointId)}" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="9" stroke="${pal.concHatch}" stroke-width="1"/>
        </pattern>
      </defs>`);
    }
    out.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="${pal.bg}"/>`);
    out.push(`<rect x="6" y="6" width="${W - 12}" height="${H - 12}" fill="none" stroke="${pal.concStroke}" stroke-width="${compact ? 1.4 : 1.6}" rx="4"/>`);

    // 1) Header
    const stCol = planSpec.status === 'FAIL' ? pal.fail : (planSpec.status === 'WARN' ? pal.warn : pal.ok);
    const stBg = pal.bw ? '#f1f5f9' : (planSpec.status === 'FAIL' ? '#fee2e2' : (planSpec.status === 'WARN' ? '#fef3c7' : '#dcfce7'));
    out.push(`<text x="18" y="${compact ? 28 : 30}" font-family="system-ui, sans-serif" font-size="${compact ? 14 : 15}" font-weight="900" fill="${pal.text}">หัวเสา ${_chEsc(planSpec.gridLabel)}</text>`);
    out.push(`<text x="18" y="${compact ? 45 : 48}" font-family="ui-monospace, Menlo, monospace" font-size="${compact ? 9.5 : 10.5}" fill="${pal.subText}">เสา ${_chEsc(planSpec.colTag)} ${(planSpec.cxMm / 1000).toFixed(2)}×${(planSpec.cyMm / 1000).toFixed(2)} ม. (${_chEsc(planSpec.colMain.n + '-' + planSpec.colMain.dia)}) • ${_chEsc(planSpec.layerLabel)}</text>`);
    out.push(`<rect x="${W - 96}" y="14" width="78" height="24" rx="5" fill="${stBg}" stroke="${stCol}" stroke-width="1.2"/>`);
    out.push(`<text x="${W - 57}" y="30" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="11" font-weight="800" fill="${stCol}">${_chEsc(planSpec.status)}</text>`);

    // 2) Beam concrete arms (ONLY existing arms!)
    const drawArmRect = (ax, dir) => {
      if (!ax) return;
      const bPx = ax.bMm * pxPerMm;
      if (dir === '-X') {
        out.push(`<rect x="${(cx - colWpx / 2 - armPx).toFixed(1)}" y="${(cy - bPx / 2).toFixed(1)}" width="${armPx.toFixed(1)}" height="${bPx.toFixed(1)}" fill="${pal.concFill}" stroke="${pal.concStroke}" stroke-width="1.4"/>`);
        out.push(_chDrawZigZagCut(cx - colWpx / 2 - armPx, cy - bPx / 2 - 4, cx - colWpx / 2 - armPx, cy + bPx / 2 + 4, pal.concStroke));
      } else if (dir === '+X') {
        out.push(`<rect x="${(cx + colWpx / 2).toFixed(1)}" y="${(cy - bPx / 2).toFixed(1)}" width="${armPx.toFixed(1)}" height="${bPx.toFixed(1)}" fill="${pal.concFill}" stroke="${pal.concStroke}" stroke-width="1.4"/>`);
        out.push(_chDrawZigZagCut(cx + colWpx / 2 + armPx, cy - bPx / 2 - 4, cx + colWpx / 2 + armPx, cy + bPx / 2 + 4, pal.concStroke));
      } else if (dir === '-Y') {
        out.push(`<rect x="${(cx - bPx / 2).toFixed(1)}" y="${(cy - colHpx / 2 - armPx).toFixed(1)}" width="${bPx.toFixed(1)}" height="${armPx.toFixed(1)}" fill="${pal.concFill}" stroke="${pal.concStroke}" stroke-width="1.4"/>`);
        out.push(_chDrawZigZagCut(cx - bPx / 2 - 4, cy - colHpx / 2 - armPx, cx + bPx / 2 + 4, cy - colHpx / 2 - armPx, pal.concStroke));
      } else if (dir === '+Y') {
        out.push(`<rect x="${(cx - bPx / 2).toFixed(1)}" y="${(cy + colHpx / 2).toFixed(1)}" width="${bPx.toFixed(1)}" height="${armPx.toFixed(1)}" fill="${pal.concFill}" stroke="${pal.concStroke}" stroke-width="1.4"/>`);
        out.push(_chDrawZigZagCut(cx - bPx / 2 - 4, cy + colHpx / 2 + armPx, cx + bPx / 2 + 4, cy + colHpx / 2 + armPx, pal.concStroke));
      }
    };
    if (planSpec.axisX) {
      if (planSpec.axisX.hasNeg) drawArmRect(planSpec.axisX, '-X');
      if (planSpec.axisX.hasPos) drawArmRect(planSpec.axisX, '+X');
    }
    if (planSpec.axisY) {
      if (planSpec.axisY.hasNeg) drawArmRect(planSpec.axisY, '-Y');
      if (planSpec.axisY.hasPos) drawArmRect(planSpec.axisY, '+Y');
    }

    // 3) Column rectangle & closed tie with 135-deg seismic hook tick
    out.push(`<rect x="${(cx - colWpx / 2).toFixed(1)}" y="${(cy - colHpx / 2).toFixed(1)}" width="${colWpx.toFixed(1)}" height="${colHpx.toFixed(1)}" fill="${compact ? '#f1f5f9' : `url(#ch-conc-hatch-${_chEsc(planSpec.jointId)})`}" stroke="${pal.concStroke}" stroke-width="2.1"/>`);
    const tieOffPx = Math.max(7, planSpec.coverColMm * pxPerMm);
    const tX = cx - colWpx / 2 + tieOffPx;
    const tY = cy - colHpx / 2 + tieOffPx;
    const tW = Math.max(18, colWpx - 2 * tieOffPx);
    const tH = Math.max(18, colHpx - 2 * tieOffPx);
    out.push(`<rect x="${tX.toFixed(1)}" y="${tY.toFixed(1)}" width="${tW.toFixed(1)}" height="${tH.toFixed(1)}" rx="5" fill="none" stroke="${pal.stirrup}" stroke-width="1.8" stroke-dasharray="6,3"/>`);
    // 135-deg hook ticks at top-right corner of column tie
    out.push(`<line x1="${(tX + tW - 2).toFixed(1)}" y1="${(tY + 2).toFixed(1)}" x2="${(tX + tW - 11).toFixed(1)}" y2="${(tY + 11).toFixed(1)}" stroke="${pal.stirrup}" stroke-width="2" stroke-linecap="round"/>`);
    out.push(`<line x1="${(tX + tW - 5).toFixed(1)}" y1="${(tY - 1).toFixed(1)}" x2="${(tX + tW - 14).toFixed(1)}" y2="${(tY + 8).toFixed(1)}" stroke="${pal.stirrup}" stroke-width="2" stroke-linecap="round"/>`);

    // 4) Beam bars helper — draws INNER axis first, then OUTER axis with white halo mask
    const drawBeamBarsForAxis = (ax, isOuter) => {
      if (!ax) return;
      const barCol = isOuter ? pal.outerBar : pal.innerBar;
      const barSw = Math.max(3.2, Math.min(5.2, ax.bar.mm * pxPerMm * 0.65));
      const haloSw = barSw + 3.2;

      ax.barsDetail.forEach(bd => {
        const yOrig = bd.origPos * pxPerMm;
        const yCore = bd.corePos * pxPerMm;
        const pts = [];

        if (ax.axis === 'X') {
          const xNeg = ax.hasNeg ? (cx - colWpx / 2 - armPx + 4) : (cx - colWpx / 2 + tieOffPx + 6);
          const xPos = ax.hasPos ? (cx + colWpx / 2 + armPx - 4) : (cx + colWpx / 2 - tieOffPx - 6);
          const cFaceL = cx - colWpx / 2;
          const cFaceR = cx + colWpx / 2;
          if (bd.jogMm > 0) {
            const jPx = Math.min(armPx * 0.65, bd.jogLenMm * pxPerMm);
            if (ax.hasNeg) {
              pts.push([xNeg, cy + yOrig], [cFaceL - jPx, cy + yOrig], [cFaceL, cy + yCore]);
            } else {
              pts.push([xNeg, cy + yCore]);
            }
            if (ax.hasPos) {
              pts.push([cFaceR, cy + yCore], [cFaceR + jPx, cy + yOrig], [xPos, cy + yOrig]);
            } else {
              pts.push([xPos, cy + yCore]);
            }
          } else {
            pts.push([xNeg, cy + yOrig], [xPos, cy + yOrig]);
          }
          const ptStr = pts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
          if (isOuter) {
            out.push(`<polyline points="${ptStr}" fill="none" stroke="${pal.halo}" stroke-width="${haloSw.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/>`);
          }
          out.push(`<polyline points="${ptStr}" fill="none" stroke="${barCol}" stroke-width="${barSw.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"${(!isOuter && pal.bw) ? ' stroke-dasharray="9,3"' : ''}/>`);
          // Terminating 90° hook-down tick/dot
          if (!ax.hasNeg) {
            out.push(`<circle cx="${xNeg.toFixed(1)}" cy="${(cy + (bd.jogMm > 0 ? yCore : yOrig)).toFixed(1)}" r="${(barSw * 0.72).toFixed(1)}" fill="${barCol}" stroke="#ffffff" stroke-width="1"/>`);
          }
          if (!ax.hasPos) {
            out.push(`<circle cx="${xPos.toFixed(1)}" cy="${(cy + (bd.jogMm > 0 ? yCore : yOrig)).toFixed(1)}" r="${(barSw * 0.72).toFixed(1)}" fill="${barCol}" stroke="#ffffff" stroke-width="1"/>`);
          }
        } else {
          const yNeg = ax.hasNeg ? (cy - colHpx / 2 - armPx + 4) : (cy - colHpx / 2 + tieOffPx + 6);
          const yPos = ax.hasPos ? (cy + colHpx / 2 + armPx - 4) : (cy + colHpx / 2 - tieOffPx - 6);
          const cFaceT = cy - colHpx / 2;
          const cFaceB = cy + colHpx / 2;
          if (bd.jogMm > 0) {
            const jPx = Math.min(armPx * 0.65, bd.jogLenMm * pxPerMm);
            if (ax.hasNeg) {
              pts.push([cx + yOrig, yNeg], [cx + yOrig, cFaceT - jPx], [cx + yCore, cFaceT]);
            } else {
              pts.push([cx + yCore, yNeg]);
            }
            if (ax.hasPos) {
              pts.push([cx + yCore, cFaceB], [cx + yOrig, cFaceB + jPx], [cx + yOrig, yPos]);
            } else {
              pts.push([cx + yCore, yPos]);
            }
          } else {
            pts.push([cx + yOrig, yNeg], [cx + yOrig, yPos]);
          }
          const ptStr = pts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
          if (isOuter) {
            out.push(`<polyline points="${ptStr}" fill="none" stroke="${pal.halo}" stroke-width="${haloSw.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/>`);
          }
          out.push(`<polyline points="${ptStr}" fill="none" stroke="${barCol}" stroke-width="${barSw.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"${(!isOuter && pal.bw) ? ' stroke-dasharray="9,3"' : ''}/>`);
          if (!ax.hasNeg) {
            out.push(`<circle cx="${(cx + (bd.jogMm > 0 ? yCore : yOrig)).toFixed(1)}" cy="${yNeg.toFixed(1)}" r="${(barSw * 0.72).toFixed(1)}" fill="${barCol}" stroke="#ffffff" stroke-width="1"/>`);
          }
          if (!ax.hasPos) {
            out.push(`<circle cx="${(cx + (bd.jogMm > 0 ? yCore : yOrig)).toFixed(1)}" cy="${yPos.toFixed(1)}" r="${(barSw * 0.72).toFixed(1)}" fill="${barCol}" stroke="#ffffff" stroke-width="1"/>`);
          }
        }
      });
    };

    // Inner first, then Outer with halo mask
    if (planSpec.innerBeam) drawBeamBarsForAxis(planSpec.innerBeam, false);
    if (planSpec.outerBeam) drawBeamBarsForAxis(planSpec.outerBeam, true);

    // 5) Column vertical bar circles (with inward hook tick if terminating!)
    const colR = Math.max(4.4, Math.min(7.5, planSpec.colMain.mm * pxPerMm * 0.62));
    planSpec.colBars.forEach(cb => {
      const bx = cx + cb.x * pxPerMm;
      const by = cy + cb.y * pxPerMm;
      if (planSpec.isColumnTerminating) {
        // Short inward-pointing 90-deg hook tick
        const dxIn = cb.x === 0 ? 0 : (cb.x > 0 ? -1 : 1);
        const dyIn = cb.y === 0 ? 0 : (cb.y > 0 ? -1 : 1);
        const hl = 12;
        out.push(`<line x1="${bx.toFixed(1)}" y1="${by.toFixed(1)}" x2="${(bx + dxIn * hl).toFixed(1)}" y2="${(by + dyIn * hl).toFixed(1)}" stroke="${pal.colBar}" stroke-width="2.2" stroke-linecap="round"/>`);
      }
      out.push(`<circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="${(colR + 1.8).toFixed(1)}" fill="#ffffff"/>`);
      out.push(`<circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="${colR.toFixed(1)}" fill="${pal.colBar}" stroke="#0f172a" stroke-width="0.9"/>`);
    });

    // Highlight any unresolved CLASH bars with subtle dashed ring
    [planSpec.axisX, planSpec.axisY].filter(Boolean).forEach(ax => {
      ax.barsDetail.filter(b => b.status === 'CLASH').forEach(bd => {
        const rx = ax.axis === 'X' ? cx : (cx + bd.corePos * pxPerMm);
        const ry = ax.axis === 'X' ? (cy + bd.corePos * pxPerMm) : cy;
        out.push(`<circle cx="${rx.toFixed(1)}" cy="${ry.toFixed(1)}" r="10" fill="none" stroke="${pal.clashRing}" stroke-width="1.5" stroke-dasharray="3,2"/>`);
      });
    });

    // 6) Dimension Chains (integer mm, summing EXACTLY to beam width!)
    const drawChainX = (ax, xLine) => {
      if (!ax) return;
      const bPx = ax.bMm * pxPerMm;
      const yTop = cy - bPx / 2;
      const yCoords = [yTop, ...ax.origCoords.map(v => cy + v * pxPerMm), cy + bPx / 2];
      out.push(`<line x1="${xLine.toFixed(1)}" y1="${yTop.toFixed(1)}" x2="${xLine.toFixed(1)}" y2="${(cy + bPx / 2).toFixed(1)}" stroke="${pal.dim}" stroke-width="1"/>`);
      yCoords.forEach(yc => {
        out.push(`<line x1="${(xLine - 4).toFixed(1)}" y1="${yc.toFixed(1)}" x2="${(xLine + 4).toFixed(1)}" y2="${yc.toFixed(1)}" stroke="${pal.dim}" stroke-width="1"/>`);
      });
      const isLeft = xLine < cx;
      ax.chainMm.forEach((val, idx) => {
        const ym = (yCoords[idx] + yCoords[idx + 1]) / 2;
        out.push(`<text x="${(isLeft ? xLine - 6 : xLine + 6).toFixed(1)}" y="${(ym + 3).toFixed(1)}" text-anchor="${isLeft ? 'end' : 'start'}" font-family="ui-monospace, Menlo, monospace" font-size="${compact ? 8 : 8.8}" font-weight="700" fill="${pal.dim}">${val}</text>`);
      });
      // Beam label near chain (tucked safely inside card frame on compact S-T3 sheets)
      const lblX = compact ? (isLeft ? xLine - 18 : xLine + 18) : (isLeft ? xLine - 28 : xLine + 28);
      const layerTag = planSpec.outerAxis === 'X' ? (planSpec.layer === 'top' ? 'บนสุด' : 'ล่างสุด') : (planSpec.layer === 'top' ? 'สอดใต้' : 'ซ้อนบน');
      const lblCol = planSpec.outerAxis === 'X' ? pal.outerBar : pal.innerBar;
      if (compact) {
        const anchor = isLeft ? 'start' : 'end';
        const txCompact = isLeft ? 16 : (W - 16);
        out.push(`<text x="${txCompact}" y="${(yTop - 12).toFixed(1)}" text-anchor="${anchor}" font-family="system-ui, sans-serif" font-size="8.6" font-weight="800" fill="${lblCol}">${_chEsc(ax.tag)} ${ax.bar.n}-${ax.bar.dia} (${layerTag})</text>`);
        out.push(`<text x="${txCompact}" y="${(yTop + bPx + 18).toFixed(1)}" text-anchor="${anchor}" font-family="ui-monospace, Menlo, monospace" font-size="7.8" fill="${pal.subText}">b=${ax.bMm} | ช่อง ${ax.sClearMinMm} มม.</text>`);
      } else {
        out.push(`<text x="${lblX.toFixed(1)}" y="${(yTop - 10).toFixed(1)}" text-anchor="${isLeft ? 'end' : 'start'}" font-family="system-ui, sans-serif" font-size="9.8" font-weight="800" fill="${lblCol}">${_chEsc(ax.tag)} ${ax.bar.n}-${ax.bar.dia} (${layerTag})</text>`);
        out.push(`<text x="${lblX.toFixed(1)}" y="${(yTop + bPx + 16).toFixed(1)}" text-anchor="${isLeft ? 'end' : 'start'}" font-family="ui-monospace, Menlo, monospace" font-size="8.6" fill="${pal.subText}">b=${ax.bMm} | ช่อง ${ax.sClearMinMm} มม.</text>`);
      }
    };

    const drawChainY = (ax, yLine) => {
      if (!ax) return;
      const bPx = ax.bMm * pxPerMm;
      const xLeft = cx - bPx / 2;
      const xCoords = [xLeft, ...ax.origCoords.map(v => cx + v * pxPerMm), cx + bPx / 2];
      out.push(`<line x1="${xLeft.toFixed(1)}" y1="${yLine.toFixed(1)}" x2="${(cx + bPx / 2).toFixed(1)}" y2="${yLine.toFixed(1)}" stroke="${pal.dim}" stroke-width="1"/>`);
      xCoords.forEach(xc => {
        out.push(`<line x1="${xc.toFixed(1)}" y1="${(yLine - 4).toFixed(1)}" x2="${xc.toFixed(1)}" y2="${(yLine + 4).toFixed(1)}" stroke="${pal.dim}" stroke-width="1"/>`);
      });
      const isTop = yLine < cy;
      ax.chainMm.forEach((val, idx) => {
        const xm = (xCoords[idx] + xCoords[idx + 1]) / 2;
        out.push(`<text x="${xm.toFixed(1)}" y="${(isTop ? yLine - 6 : yLine + 12).toFixed(1)}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="${compact ? 8 : 8.8}" font-weight="700" fill="${pal.dim}">${val}</text>`);
      });
      const layerTag = planSpec.outerAxis === 'Y' ? (planSpec.layer === 'top' ? 'บนสุด' : 'ล่างสุด') : (planSpec.layer === 'top' ? 'สอดใต้' : 'ซ้อนบน');
      const lblCol = planSpec.outerAxis === 'Y' ? pal.outerBar : pal.innerBar;
      const lblY = isTop ? (yLine - 20) : (yLine + 26);
      out.push(`<text x="${cx.toFixed(1)}" y="${lblY.toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="${compact ? 8.8 : 9.8}" font-weight="800" fill="${lblCol}">${_chEsc(ax.tag)} ${ax.bar.n}-${ax.bar.dia} (${layerTag}) • ช่องสุทธิ ${ax.sClearMinMm} มม.</text>`);
    };

    if (planSpec.axisX) {
      const xDimLine = planSpec.axisX.hasPos
        ? (cx + colWpx / 2 + armPx + 14)
        : (cx - colWpx / 2 - armPx - 14);
      drawChainX(planSpec.axisX, xDimLine);
    }
    if (planSpec.axisY) {
      const yDimLine = planSpec.axisY.hasPos
        ? (cy + colHpx / 2 + armPx + 14)
        : (cy - colHpx / 2 - armPx - 14);
      drawChainY(planSpec.axisY, yDimLine);
    }

    // 7) Bottom Notes Block + Draft Stamp
    const noteY = H - (compact ? 94 : 104);
    const noteH = compact ? 64 : 72;
    out.push(`<rect x="14" y="${noteY}" width="${W - 28}" height="${noteH}" rx="5" fill="${pal.warnBg}" stroke="${pal.concStroke}" stroke-width="1"/>`);
    const lines = planSpec.notes.slice(0, 3);
    lines.forEach((ln, i) => {
      out.push(`<text x="24" y="${(noteY + 18 + i * (compact ? 16 : 18)).toFixed(1)}" font-family="system-ui, sans-serif" font-size="${compact ? 8.8 : 9.8}" font-weight="${i === 0 ? '800' : '600'}" fill="${pal.text}">${_chEsc(ln)}</text>`);
    });
    if (lines.length < 3) {
      out.push(`<text x="24" y="${(noteY + 18 + lines.length * (compact ? 16 : 18)).toFixed(1)}" font-family="ui-monospace, Menlo, monospace" font-size="${compact ? 8.2 : 9}" fill="${pal.subText}">หน่วย: มม. (c/c) • * รอวิศวกรยืนยัน • ปลอก: ${_chEsc(planSpec.legSummary)}</text>`);
    } else {
      out.push(`<text x="${W - 24}" y="${(noteY + noteH - 6).toFixed(1)}" text-anchor="end" font-family="ui-monospace, Menlo, monospace" font-size="8.2" fill="${pal.subText}">หน่วย: มม. (c/c) • * รอวิศวกรยืนยัน</text>`);
    }

    if (!window.rcHideDraftStamp && !opts.hideLocalStamp) {
      out.push(`<rect x="14" y="${H - 26}" width="${W - 28}" height="17" rx="3" fill="${pal.stampBg}" stroke="${pal.fail}" stroke-width="0.8"/>`);
      out.push(`<text x="${W / 2}" y="${H - 14.5}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="${compact ? 8.2 : 9.2}" font-weight="800" fill="${pal.fail}">NOT FOR ISSUE — แบบช่วยออกแบบ ห้ามใช้ก่อสร้างจนกว่าวิศวกรจะลงนาม</text>`);
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" style="width:100%;max-width:${W}px;height:auto;display:block;" class="block w-full h-auto">${out.join('\n')}</svg>`;
  }

  // ===========================================================================
  // 4) COMPOSITE A3L SHEET SVG (UP TO 3 COLUMN-HEAD PLANS SIDE-BY-SIDE — S-T3)
  // ===========================================================================
  function buildColumnHeadT3SheetSvg(planSpecs, styleMode = 'color', sheetTitle = '') {
    const pal = _chPalette(styleMode);
    const W = 1260, H = 760;
    const hdrH = 54;
    const title = sheetTitle || 'T-3 หัวเสามองจากด้านบน — เหล็กบน (เหล็กเสริมบนอยู่ตรงใต้เหล็กบนทุกเส้น)';
    const out = [];
    out.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>`);
    out.push(`<rect x="4" y="4" width="${W - 8}" height="${H - 8}" fill="#ffffff" stroke="#0f172a" stroke-width="2" rx="4"/>`);
    out.push(`<rect x="4" y="4" width="${W - 8}" height="${hdrH}" fill="${pal.bw ? '#f8fafc' : '#0f172a'}"/>`);
    out.push(`<text x="18" y="29" font-family="system-ui, sans-serif" font-size="16" font-weight="800" fill="${pal.bw ? '#0f172a' : '#ffffff'}">${_chEsc(title)}</text>`);
    out.push(`<text x="18" y="47" font-family="ui-monospace, Menlo, monospace" font-size="10.5" fill="${pal.bw ? '#475569' : '#cbd5e1'}">Pure SVG • Top-Down Plan View • หน่วย: มิลลิเมตร (c/c) • ปลอกเสา/คานขอ 135° • * รอวิศวกรยืนยัน</text>`);

    // Compact legend strip (when color mode)
    if (!pal.bw) {
      const lx = 780;
      const items = [
        [pal.outerBar, 'คานอยู่บนสุด'],
        [pal.innerBar, 'คานสอดใต้'],
        [pal.colBar, 'เหล็กยืนเสา'],
        [pal.stirrup, 'ปลอก 135°']
      ];
      items.forEach(([col, lbl], i) => {
        const ix = lx + i * 116;
        out.push(`<circle cx="${ix}" cy="31" r="5" fill="${col}" stroke="#ffffff" stroke-width="1"/>`);
        out.push(`<text x="${ix + 9}" y="35" font-family="system-ui, sans-serif" font-size="10.5" font-weight="700" fill="#e2e8f0">${lbl}</text>`);
      });
    }

    const slotW = (W - 32) / 3;
    const stripRoot = (s) => s.replace(/^<svg\b[^>]*>/i, '').replace(/<\/svg>\s*$/i, '');
    (planSpecs || []).slice(0, 3).forEach((ps, idx) => {
      const innerSvg = renderColumnHeadPlanSVG(ps, styleMode, { compact: true, hideLocalStamp: true });
      const sx = 16 + idx * slotW;
      out.push(`<svg x="${sx.toFixed(1)}" y="66" width="${(slotW - 8).toFixed(1)}" height="640" viewBox="0 0 540 540" preserveAspectRatio="xMidYMid meet">${stripRoot(innerSvg)}</svg>`);
    });

    if (!window.rcHideDraftStamp) {
      out.push(`<rect x="12" y="${H - 30}" width="${W - 24}" height="21" rx="3" fill="${pal.stampBg}" stroke="${pal.fail}" stroke-width="1"/>`);
      out.push(`<text x="${W / 2}" y="${H - 16}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="10.5" font-weight="800" fill="${pal.fail}">NOT FOR ISSUE — แบบช่วยออกแบบ ห้ามใช้ก่อสร้างจนกว่าวิศวกรจะลงนาม</text>`);
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${out.join('\n')}</svg>`;
  }

  // ===========================================================================
  // 5) #jd-modal UI STATE & CONTROLLER FOR T-3 PLAN VIEW
  // ===========================================================================
  const jdChState = {
    viewMode: 'section',  // 'section' | 'plan'
    layer: 'top',         // 'top' | 'bot'
    outerAxis: 'auto'     // 'auto' | 'X' | 'Y'
  };

  function jdChIsBCJoint(joint) {
    return !!(joint && String(joint.code || '').startsWith('BC-'));
  }

  function jdChSetViewMode(mode) {
    jdChState.viewMode = mode === 'plan' ? 'plan' : 'section';
    if (typeof jdZoomFit === 'function') jdZoomFit();
    if (typeof jdRenderAll === 'function') jdRenderAll();
  }

  function jdChSetLayer(layer) {
    jdChState.layer = layer === 'bot' ? 'bot' : 'top';
    if (typeof jdRenderAll === 'function') jdRenderAll();
  }

  function jdChCycleOuterAxis() {
    const order = ['auto', 'X', 'Y'];
    const nextIdx = (order.indexOf(jdChState.outerAxis) + 1) % order.length;
    jdChState.outerAxis = order[nextIdx];
    if (typeof jdRenderAll === 'function') jdRenderAll();
  }

  function jdChRenderSwitcherBar(joint) {
    const bar = document.getElementById('jd-ch-switcher');
    if (!bar) return;
    if (!jdChIsBCJoint(joint)) {
      bar.classList.add('hidden');
      bar.innerHTML = '';
      return;
    }
    bar.classList.remove('hidden');
    const isPlan = jdChState.viewMode === 'plan';
    const isTop = jdChState.layer === 'top';
    const axisLbl = jdChState.outerAxis === 'auto' ? 'Auto' : `แกน ${jdChState.outerAxis} นอกสุด`;

    bar.innerHTML = `
      <div class="flex items-center justify-between gap-2 flex-wrap w-full">
        <div class="flex items-center gap-1">
          <button id="jd-ch-btn-section" type="button" onclick="jdChSetViewMode('section')" class="px-2.5 py-1 rounded-md text-[11px] font-bold transition ${!isPlan ? 'bg-blue-600 text-white shadow' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}">📐 รูปตัด (Section)</button>
          <button id="jd-ch-btn-plan" type="button" onclick="jdChSetViewMode('plan')" class="px-2.5 py-1 rounded-md text-[11px] font-bold transition ${isPlan ? 'bg-amber-500 text-slate-950 shadow' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}">⬇️ แปลนหัวเสา (Plan T-3)</button>
        </div>
        ${isPlan ? `
        <div class="flex items-center gap-1 flex-wrap">
          <div class="flex items-center bg-slate-800 border border-slate-700 rounded-md p-0.5">
            <button id="jd-ch-layer-top" type="button" onclick="jdChSetLayer('top')" class="px-2 py-0.5 rounded text-[10.5px] font-bold ${isTop ? 'bg-rose-500 text-white' : 'text-slate-300'}">เหล็กบน</button>
            <button id="jd-ch-layer-bot" type="button" onclick="jdChSetLayer('bot')" class="px-2 py-0.5 rounded text-[10.5px] font-bold ${!isTop ? 'bg-sky-500 text-white' : 'text-slate-300'}">เหล็กล่าง</button>
          </div>
          <button id="jd-ch-btn-swap" type="button" onclick="jdChCycleOuterAxis()" class="px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 text-amber-300 text-[10.5px] font-bold transition">⇄ สลับชั้น X/Y (${axisLbl})</button>
        </div>` : ''}
      </div>`;
  }

  function jdChBuildInspectorCardHtml(joint) {
    if (!jdChIsBCJoint(joint) || jdChState.viewMode !== 'plan') return '';
    const ps = calculateColumnHeadPlanSpec(joint, {
      layer: jdChState.layer,
      outerAxis: jdChState.outerAxis
    });
    const outerTxt = ps.outerBeam ? `${ps.outerBeam.tag} (${ps.outerBeam.axis}: ${ps.outerBeam.bar.n}-${ps.outerBeam.bar.dia})` : '-';
    const innerTxt = ps.innerBeam ? `${ps.innerBeam.tag} (${ps.innerBeam.axis}: ${ps.innerBeam.bar.n}-${ps.innerBeam.bar.dia})` : 'ไม่มี';
    const dDropTxt = ps.innerBeam ? `d_eff ลด ~${ps.dEffDropMm} มม. (เผื่อลูกปูน ~${ps.dEffDropWithSpacerMm} มม.)` : '-';
    const clashTxt = ps.anyClash
      ? `❌ พบเหล็กชน/ช่องว่างไม่พอ`
      : (ps.anyJogged ? `⚠ ดัดหลบเหล็กยืนเสา ${ps.maxJogMm} มม. (≤1:6)` : '✓ ไม่ชนเหล็กยืนเสา');

    return `
      <div class="p-2.5 rounded-xl border border-amber-500/60 bg-amber-950/25 text-amber-100 jd-chk-warn">
        <div class="flex items-center justify-between gap-2 mb-1">
          <span class="text-[11px] font-black">⬇️ สรุปเช็กเหล็กชนในหัวเสา (T-3)</span>
          <span class="font-mono text-[10px] px-1.5 py-0.5 rounded bg-amber-500/25 font-bold">${ps.status}</span>
        </div>
        <div class="space-y-1 text-[10.5px] font-mono">
          <div class="bg-black/20 px-1.5 py-1 rounded jd-chk-cell">${ps.layer === 'top' ? 'อยู่บนสุด' : 'อยู่ล่างสุด'}: <b>${_chEsc(outerTxt)}</b></div>
          <div class="bg-black/20 px-1.5 py-1 rounded jd-chk-cell">${ps.layer === 'top' ? 'สอดใต้' : 'ซ้อนบน'}: <b>${_chEsc(innerTxt)}</b></div>
          <div class="bg-black/20 px-1.5 py-1 rounded jd-chk-cell">ผลต่อ d_eff: <b>${_chEsc(dDropTxt)}</b></div>
          <div class="bg-black/20 px-1.5 py-1 rounded jd-chk-cell">ช่องว่างต่ำสุด: <b>${ps.minClearOverallMm} มม.</b> (เกณฑ์ ≥ ${ps.maxReqOverallMm} มม.)</div>
          <div class="bg-black/20 px-1.5 py-1 rounded jd-chk-cell">เหล็กเสา: <b>${_chEsc(clashTxt)}</b></div>
          <div class="bg-black/20 px-1.5 py-1 rounded jd-chk-cell">ปลอกคาน: <b>${_chEsc(ps.legSummary)}</b></div>
        </div>
      </div>`;
  }

  // ===========================================================================
  // 6) BATCH A3L EXPORT — S-T3-1, S-T3-2, ... (3 PLANS PER SHEET, EXCL. isSample)
  // ===========================================================================
  function jdChSendAllT3ToA3L() {
    if (typeof slState === 'undefined' || !Array.isArray(slState.sheets) || !Array.isArray(slState.importedAssets)) {
      if (typeof jdShowToast === 'function') jdShowToast('ไม่พบ Sheet Layout Studio ในหน้านี้');
      return;
    }
    const joints = (typeof jdState !== 'undefined' && Array.isArray(jdState.joints)) ? jdState.joints : [];
    const realBC = joints.filter(j => !j.isSample && jdChIsBCJoint(j));
    if (realBC.length === 0) {
      if (typeof jdShowToast === 'function') jdShowToast('ยังไม่มีจุดต่อคาน–เสา (BC-*) จริงในผัง (ไม่ส่งจุดต่อตัวอย่างลงแผ่นแบบ)');
      return;
    }

    const useStyle = (typeof jdState !== 'undefined' && jdState.styleMode) ? jdState.styleMode : 'color';
    const planSpecs = realBC.map(j => calculateColumnHeadPlanSpec(j, {
      layer: jdChState.layer,
      outerAxis: jdChState.outerAxis
    }));

    slState.paper = 'A3L';
    slState.sheets = slState.sheets.filter(sh => !/^S-T3-\d+$/i.test(sh.id || ''));
    if (slState.sheets.length === 0) {
      slState.sheets.push({ id: 'S-01', title: 'แบบขยายหน้าตัดคานและฐานราก คสล.', items: [] });
    }

    const firstNewIdx = slState.sheets.length;
    const layerTitle = jdChState.layer === 'top'
      ? 'หัวเสามองจากด้านบน — เหล็กบน (เหล็กเสริมบนอยู่ตรงใต้เหล็กบนทุกเส้น)'
      : 'หัวเสามองจากด้านบน — เหล็กล่าง';

    for (let p = 0; p < planSpecs.length; p += 3) {
      const pageNum = Math.floor(p / 3) + 1;
      const sheetId = `S-T3-${pageNum}`;
      const chunk = planSpecs.slice(p, p + 3);
      const svgContent = buildColumnHeadT3SheetSvg(chunk, useStyle, `T-3 แผ่นที่ ${pageNum}: ${layerTitle}`);
      const assetId = `t3_sheet_${sheetId}_${jdChState.layer}`;
      const assetName = `${sheetId} แปลนหัวเสา (${chunk.map(c => c.gridLabel).join(', ')})`;

      const existing = slState.importedAssets.find(a => a.id === assetId);
      if (existing) {
        existing.name = assetName;
        existing.kind = 'svg';
        existing.content = svgContent;
        existing.wMm = 396;
        existing.hMm = 236;
      } else {
        slState.importedAssets.push({ id: assetId, name: assetName, kind: 'svg', content: svgContent, wMm: 396, hMm: 236 });
      }

      // Safe A3L bounds: x=12, y=12, wMm=396, hMm=236 -> y+h = 248 mm <= 248 mm (clear of Title Block)
      slState.sheets.push({
        id: sheetId,
        title: `T-3 แปลนหัวเสา (Plan View) — ${chunk.map(c => c.gridLabel).join(', ')}`,
        items: [{
          id: `it_t3_${pageNum}_${Date.now().toString(36)}`,
          name: assetName,
          type: 'imported_svg',
          assetId,
          x: 12,
          y: 12,
          sourceScale: 10,
          scaleFactor: 1.0,
          originPreset: 'Top-Left',
          wMm: 396,
          hMm: 236,
          props: { t3Page: pageNum, layer: jdChState.layer, count: chunk.length }
        }]
      });
    }

    slState.activeSheetIdx = firstNewIdx;
    slState.selectedItemId = slState.sheets[firstNewIdx].items[0].id;
    if (typeof slRenderAll === 'function' && !document.getElementById('sheet-layout-modal')?.classList.contains('hidden')) {
      slRenderAll();
    }
    const pageCount = Math.ceil(planSpecs.length / 3);
    if (typeof jdShowToast === 'function') {
      jdShowToast(`ส่งแปลนหัวเสา (T-3) จำนวน ${planSpecs.length} หัวเสา ลง ${pageCount} แผ่น A3L (S-T3-1…) แล้ว`, firstNewIdx);
    }
  }

  // Expose classic global API
  window.computeStirrupLegs = computeStirrupLegs;
  window.calculateColumnHeadPlanSpec = calculateColumnHeadPlanSpec;
  window.renderColumnHeadPlanSVG = renderColumnHeadPlanSVG;
  window.buildColumnHeadT3SheetSvg = buildColumnHeadT3SheetSvg;
  window.jdChState = jdChState;
  window.jdChIsBCJoint = jdChIsBCJoint;
  window.jdChSetViewMode = jdChSetViewMode;
  window.jdChSetLayer = jdChSetLayer;
  window.jdChCycleOuterAxis = jdChCycleOuterAxis;
  window.jdChRenderSwitcherBar = jdChRenderSwitcherBar;
  window.jdChBuildInspectorCardHtml = jdChBuildInspectorCardHtml;
  window.jdChSendAllT3ToA3L = jdChSendAllT3ToA3L;
})();
