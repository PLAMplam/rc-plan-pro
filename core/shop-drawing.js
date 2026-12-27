// =============================================================================
// === REBAR SHOP DRAWING (PHASE A - v10.73) ===
// =============================================================================
// Classic global-scope script (NO ES modules) so file:// & GitHub Pages PWA work.
// Provides:
//   - listContinuousBeamLines(floor)
//   - generateBeamShopDrawing(floor, lineKey, opts)
//   - renderBeamElevationSVG(shopData, styleMode)       [T-1 Top]
//   - renderBeamExplodedBarsSVG(shopData, styleMode)    [T-1 Bottom]
//   - renderBeamSectionsSVG(shopData, styleMode)        [T-2 Top: 1-1, 2-2, 3-3]
//   - buildShopDrawingT1Svg(shopData, styleMode)        [Composite T-1 Sheet SVG]
//   - buildShopDrawingT2Svg(shopData, styleMode)        [Composite T-2 Sheet SVG + BBS]
//   - openBeamShopDrawingModal / closeBeamShopDrawingModal / sdSendToA3L / sdCopyImage / sdExportSVG
//
// Strict Engineering Guardrails:
//   - All stirrups default to 135-deg seismic hooks ("ขอ 135"); never auto-switch to 90-deg.
//   - Staggered lap splices when nBars >= 4 (คู่ริม vs คู่ใน, <=50% spliced at one section).
//   - Every bar cut length strictly satisfies 0 < cutLenM <= stockLenM (zero NaN).
//   - Does NOT mutate global calculateBOQ() totals (net BBS weight labeled "ไม่รวมเผื่อเศษ").
// =============================================================================

(function initBeamShopDrawingModule() {
  'use strict';

  const SD_CIRCLED_NUMS = [
    '', '①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩',
    '⑪', '⑫', '⑬', '⑭', '⑮', '⑯', '⑰', '⑱', '⑲', '⑳'
  ];

  function _sdCircle(idx) {
    return (idx >= 1 && idx < SD_CIRCLED_NUMS.length) ? SD_CIRCLED_NUMS[idx] : `(${idx})`;
  }

  function _sdEsc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function _sdParseBar(specStr, defN, defDia) {
    if (!specStr || specStr === 'none') return { n: defN, dia: defDia, mm: (typeof BAR_DIA_MM !== 'undefined' && BAR_DIA_MM[defDia]) || 16 };
    const m = String(specStr).trim().match(/^(\d+)\s*-\s*([A-Z]{2}\d+)$/i);
    if (!m) return { n: defN, dia: defDia, mm: (typeof BAR_DIA_MM !== 'undefined' && BAR_DIA_MM[defDia]) || 16 };
    const n = Math.max(1, parseInt(m[1], 10) || defN);
    const dia = m[2].toUpperCase();
    const mm = (typeof BAR_DIA_MM !== 'undefined' && BAR_DIA_MM[dia]) || parseInt(dia.replace(/\D/g, ''), 10) || 16;
    return { n, dia, mm };
  }

  function _sdParseExtraBar(specStr) {
    if (!specStr || specStr === 'none' || !String(specStr).includes('-')) return null;
    const m = String(specStr).trim().match(/^(\d+)\s*-\s*([A-Z]{2}\d+)$/i);
    if (!m) return null;
    const n = parseInt(m[1], 10) || 0;
    if (n <= 0) return null;
    const dia = m[2].toUpperCase();
    const mm = (typeof BAR_DIA_MM !== 'undefined' && BAR_DIA_MM[dia]) || parseInt(dia.replace(/\D/g, ''), 10) || 16;
    return { n, dia, mm };
  }

  function _sdParseStirrup(specStr) {
    const parts = String(specStr || 'RB6@0.15').split('@');
    const dia = (parts[0] || 'RB6').trim().toUpperCase();
    const spaceM = parseFloat(parts[1]) || 0.15;
    const mm = (typeof BAR_DIA_MM !== 'undefined' && BAR_DIA_MM[dia]) || parseInt(dia.replace(/\D/g, ''), 10) || 6;
    return { dia, mm, spaceM, spaceMm: Math.max(50, Math.round(spaceM * 1000)) };
  }

  function _sdUnitWeight(dia) {
    if (typeof BAR_UNIT_WEIGHT !== 'undefined' && BAR_UNIT_WEIGHT[dia]) return BAR_UNIT_WEIGHT[dia];
    const mm = parseInt(String(dia || 'DB16').replace(/\D/g, ''), 10) || 16;
    return (mm * mm) / 162;
  }

  function _sdRoundUp10(mm) {
    return Math.ceil(Math.max(0, mm) / 10) * 10;
  }

  function _sdRound10(mm) {
    return Math.round(mm / 10) * 10;
  }

  function _sdCalcLdhMm(diaMm, fcKsc, fyKsc) {
    // ACI 318 standard 90-deg tension hook development length (ksc units)
    const rawCm = (0.075 * fyKsc / Math.sqrt(Math.max(150, fcKsc))) * (diaMm / 10);
    const ldhCm = Math.max(rawCm, 8 * (diaMm / 10), 15);
    return _sdRoundUp10(ldhCm * 10);
  }

  function _sdCalcLapMm(diaMm, fcKsc, fyKsc, spliceCls) {
    if (typeof calcTensionDevAndLapM === 'function') {
      const r = calcTensionDevAndLapM(diaMm, fcKsc, fyKsc, spliceCls || 'B');
      if (r && Number.isFinite(r.lapCm) && r.lapCm > 0) {
        return _sdRoundUp10(r.lapCm * 10);
      }
    }
    const ldMm = Math.max(300, Math.round(40 * diaMm));
    return _sdRoundUp10(ldMm * ((spliceCls === 'A') ? 1.0 : 1.3));
  }

  function _sdBuildLapRefRows(fcKsc, fyKsc) {
    const fc = Math.max(100, Number(fcKsc) || 240);
    const fy = Math.max(2400, Number(fyKsc) || 4000);
    return [12, 16, 20, 25].map(diaMm => {
      const aciClassBMm = _sdCalcLapMm(diaMm, fc, fy, 'B');
      const dpt40Mm = _sdRoundUp10(Math.max(300, 40 * diaMm));
      const dpt50Mm = _sdRoundUp10(Math.max(300, 50 * diaMm));
      return { dia: `DB${diaMm}`, diaMm, aciClassBMm, dpt40Mm, dpt50Mm };
    });
  }

  function _sdPalette(styleMode) {
    const bw = styleMode !== 'color';
    return {
      bw,
      bg: '#ffffff',
      concFill: bw ? '#f8fafc' : '#f1f5f9',
      concStroke: '#0f172a',
      concHatch: bw ? '#cbd5e1' : '#94a3b8',
      colFill: bw ? '#e2e8f0' : '#e2e8f0',
      topBar: bw ? '#0f172a' : '#dc2626',       // red for top bars
      extraTop: bw ? '#334155' : '#9333ea',     // purple for extra top bars
      botBar: bw ? '#0f172a' : '#2563eb',       // blue for bottom bars
      extraBot: bw ? '#334155' : '#0891b2',     // cyan for extra bottom bars
      stirrup: bw ? '#334155' : '#059669',      // green for stirrups
      dim: bw ? '#1e293b' : '#475569',
      lapFill: bw ? 'rgba(15,23,42,0.08)' : 'rgba(245,158,11,0.18)',
      lapStroke: bw ? '#0f172a' : '#d97706',
      warn: bw ? '#0f172a' : '#b45309',
      warnBg: bw ? '#f8fafc' : '#fffbeb',
      stamp: bw ? '#0f172a' : '#b91c1c',
      stampBg: bw ? '#f8fafc' : '#fff1f2',
      gridStroke: '#94a3b8',
      text: '#0f172a',
      subText: '#475569',
      sbFill: bw ? '#e2e8f0' : 'rgba(13,148,136,0.16)',
      sbStroke: bw ? '#334155' : '#0f766e'
    };
  }

  function _sdGetColWidthMm(floor, i, j, axis) {
    if (typeof columns === 'undefined' || !Array.isArray(columns)) {
      return { wMm: 250, tag: 'C1' };
    }
    // Prefer column supporting this floor (floor - 1 or same floor for GB)
    const match =
      columns.find(c => c.floor === Math.max(0, floor - 1) && c.i === i && c.j === j) ||
      columns.find(c => c.floor === floor && c.i === i && c.j === j) ||
      columns.find(c => c.i === i && c.j === j);
    if (!match) return { wMm: 250, tag: 'C?' };
    const dims = (typeof getColDims === 'function') ? getColDims(match) : { w: 0.25, l: 0.25 };
    const mVal = axis === 'Y' ? (dims.l || dims.w || 0.25) : (dims.w || dims.l || 0.25);
    return { wMm: Math.max(150, Math.round(mVal * 1000)), tag: match.tag || 'C1' };
  }

  function _sdGridCoordX(i) {
    return (typeof gridX !== 'undefined' && Array.isArray(gridX) && gridX[i] != null) ? gridX[i] : i * 4.0;
  }

  function _sdGridCoordY(j) {
    return (typeof gridY !== 'undefined' && Array.isArray(gridY) && gridY[j] != null) ? gridY[j] : j * 4.0;
  }

  function _sdLabelX(i) {
    return (typeof getGridLabelX === 'function') ? getGridLabelX(i) : String(i + 1);
  }

  function _sdLabelY(j) {
    return (typeof getGridLabelY === 'function') ? getGridLabelY(j) : String.fromCharCode(65 + j);
  }

  function _sdFloorName(fl) {
    if (fl === 0) return 'ชั้นคานคอดิน (GB / F0)';
    if (typeof getRoofFloor === 'function' && fl === getRoofFloor()) return `ชั้นหลังคา (F${fl})`;
    return `ชั้น ${fl + 1} (F${fl})`;
  }

  // ===========================================================================
  // 1) CONTINUOUS BEAM LINE DISCOVERY
  // ===========================================================================
  function listContinuousBeamLines(floor) {
    const fl = Number(floor);
    const list = [];
    const floorBeams = (typeof beams !== 'undefined' && Array.isArray(beams))
      ? beams.map((b, idx) => ({ b, idx })).filter(x => Number(x.b.floor) === fl)
      : [];

    if (floorBeams.length === 0) {
      // Sample 3-span continuous beam (12.0 m total) so user can inspect T-1/T-2 even on empty floor
      return [{
        key: `sample:${fl}`,
        floor: fl,
        axis: 'X',
        axisLabel: 'แกน A',
        spanRangeLabel: '1–4',
        tagsSummary: 'B1/B2',
        spanCount: 3,
        totalCcM: 12.0,
        isSample: true,
        label: 'ตัวอย่าง (ยังไม่มีคานในชั้นนี้): คานแกน A ช่วง 1–4 (B1/B2 · 3 ช่วง · 12.00 ม.)',
        segments: [
          {
            beam: { floor: fl, tag: 'B1', size: '0.25x0.50', length: 4.0, topBar: '4-DB16', botBar: '4-DB16', extraBar: '2-DB20', stirrup: 'RB9@0.15', start: { i: 0, j: 0 }, end: { i: 1, j: 0 } },
            startNode: { i: 0, j: 0, label: '1' },
            endNode: { i: 1, j: 0, label: '2' },
            ccLenM: 4.0
          },
          {
            beam: { floor: fl, tag: 'B2', size: '0.25x0.50', length: 4.0, topBar: '4-DB16', botBar: '4-DB16', extraBar: '2-DB20', stirrup: 'RB9@0.15', start: { i: 1, j: 0 }, end: { i: 2, j: 0 } },
            startNode: { i: 1, j: 0, label: '2' },
            endNode: { i: 2, j: 0, label: '3' },
            ccLenM: 4.0
          },
          {
            beam: { floor: fl, tag: 'B1', size: '0.25x0.50', length: 4.0, topBar: '4-DB16', botBar: '4-DB16', extraBar: '2-DB20', stirrup: 'RB9@0.15', start: { i: 2, j: 0 }, end: { i: 3, j: 0 } },
            startNode: { i: 2, j: 0, label: '3' },
            endNode: { i: 3, j: 0, label: '4' },
            ccLenM: 4.0
          }
        ]
      }];
    }

    const xGroups = new Map(); // j -> segments
    const yGroups = new Map(); // i -> segments
    const diagList = [];

    floorBeams.forEach(({ b, idx }) => {
      if (!b.start || !b.end) return;
      const si = b.start.i, sj = b.start.j, ei = b.end.i, ej = b.end.j;
      if (sj === ej && si !== ei) {
        const i1 = Math.min(si, ei), i2 = Math.max(si, ei);
        const ccLenM = Math.abs(_sdGridCoordX(i2) - _sdGridCoordX(i1)) || b.length || 4.0;
        if (!xGroups.has(sj)) xGroups.set(sj, []);
        xGroups.get(sj).push({
          beam: b, beamIdx: idx, axis: 'X',
          c1: i1, c2: i2,
          startNode: { i: i1, j: sj, label: _sdLabelX(i1) },
          endNode: { i: i2, j: sj, label: _sdLabelX(i2) },
          ccLenM
        });
      } else if (si === ei && sj !== ej) {
        const j1 = Math.min(sj, ej), j2 = Math.max(sj, ej);
        const ccLenM = Math.abs(_sdGridCoordY(j2) - _sdGridCoordY(j1)) || b.length || 4.0;
        if (!yGroups.has(si)) yGroups.set(si, []);
        yGroups.get(si).push({
          beam: b, beamIdx: idx, axis: 'Y',
          c1: j1, c2: j2,
          startNode: { i: si, j: j1, label: _sdLabelY(j1) },
          endNode: { i: si, j: j2, label: _sdLabelY(j2) },
          ccLenM
        });
      } else {
        const dx = _sdGridCoordX(ei) - _sdGridCoordX(si);
        const dy = _sdGridCoordY(ej) - _sdGridCoordY(sj);
        const ccLenM = Math.hypot(dx, dy) || b.length || 4.0;
        diagList.push({
          beam: b, beamIdx: idx, axis: 'D',
          startNode: { i: si, j: sj, label: `${_sdLabelY(sj)}-${_sdLabelX(si)}` },
          endNode: { i: ei, j: ej, label: `${_sdLabelY(ej)}-${_sdLabelX(ei)}` },
          ccLenM
        });
      }
    });

    const splitIntoChains = (segs, axis, gridIndex) => {
      segs.sort((a, b) => a.c1 - b.c1 || a.c2 - b.c2);
      const chains = [];
      let cur = [];
      segs.forEach(seg => {
        if (cur.length === 0) {
          cur = [seg];
        } else {
          const prev = cur[cur.length - 1];
          if (seg.c1 === prev.c2) {
            cur.push(seg);
          } else {
            chains.push(cur);
            cur = [seg];
          }
        }
      });
      if (cur.length > 0) chains.push(cur);

      const axisName = axis === 'X' ? `แกน ${_sdLabelY(gridIndex)}` : `แกน ${_sdLabelX(gridIndex)}`;
      chains.forEach((ch, cIdx) => {
        const firstLbl = ch[0].startNode.label;
        const lastLbl = ch[ch.length - 1].endNode.label;
        const uniqTags = [...new Set(ch.map(s => s.beam.tag || 'B1'))];
        const totalCcM = ch.reduce((s, x) => s + x.ccLenM, 0);
        const key = `chain:${fl}:${axis}:${gridIndex}:${cIdx}`;
        list.push({
          key,
          floor: fl,
          axis,
          axisLabel: axisName,
          spanRangeLabel: `${firstLbl}–${lastLbl}`,
          tagsSummary: uniqTags.join('/'),
          spanCount: ch.length,
          totalCcM: Number(totalCcM.toFixed(2)),
          isSample: false,
          label: `คาน${axisName} ช่วง ${firstLbl}–${lastLbl} (${uniqTags.join('/')} · ${ch.length} ช่วง · ${totalCcM.toFixed(2)} ม.)`,
          segments: ch
        });
      });
    };

    [...xGroups.keys()].sort((a, b) => a - b).forEach(j => splitIntoChains(xGroups.get(j), 'X', j));
    [...yGroups.keys()].sort((a, b) => a - b).forEach(i => splitIntoChains(yGroups.get(i), 'Y', i));

    diagList.forEach((seg, k) => {
      const tag = seg.beam.tag || 'B1';
      list.push({
        key: `diag:${fl}:${k}`,
        floor: fl,
        axis: 'D',
        axisLabel: 'แนวเฉียง',
        spanRangeLabel: `${seg.startNode.label}–${seg.endNode.label}`,
        tagsSummary: tag,
        spanCount: 1,
        totalCcM: Number(seg.ccLenM.toFixed(2)),
        isSample: false,
        label: `คานเดี่ยว ${tag} (${seg.startNode.label}–${seg.endNode.label} · ${seg.ccLenM.toFixed(2)} ม.)`,
        segments: [seg]
      });
    });

    // Also allow picking any single standalone beam inside multi-span lines
    floorBeams.forEach(({ b, idx }) => {
      if (!b.start || !b.end) return;
      const si = b.start.i, sj = b.start.j, ei = b.end.i, ej = b.end.j;
      const isX = sj === ej;
      const isY = si === ei;
      const i1 = isX ? Math.min(si, ei) : si;
      const i2 = isX ? Math.max(si, ei) : ei;
      const j1 = isY ? Math.min(sj, ej) : sj;
      const j2 = isY ? Math.max(sj, ej) : ej;
      const dx = _sdGridCoordX(i2) - _sdGridCoordX(i1);
      const dy = _sdGridCoordY(j2) - _sdGridCoordY(j1);
      const ccLenM = Math.hypot(dx, dy) || b.length || 4.0;
      const startLbl = isX ? _sdLabelX(i1) : (isY ? _sdLabelY(j1) : `${_sdLabelY(sj)}-${_sdLabelX(si)}`);
      const endLbl = isX ? _sdLabelX(i2) : (isY ? _sdLabelY(j2) : `${_sdLabelY(ej)}-${_sdLabelX(ei)}`);
      const axisName = isX ? `แกน ${_sdLabelY(sj)}` : (isY ? `แกน ${_sdLabelX(si)}` : 'แนวเฉียง');
      list.push({
        key: `single:${fl}:${idx}`,
        floor: fl,
        axis: isX ? 'X' : (isY ? 'Y' : 'D'),
        axisLabel: axisName,
        spanRangeLabel: `${startLbl}–${endLbl}`,
        tagsSummary: b.tag || 'B1',
        spanCount: 1,
        totalCcM: Number(ccLenM.toFixed(2)),
        isSample: false,
        isSingleOption: true,
        label: `[คานเดี่ยว] ${b.tag || 'B1'} ${axisName} ช่วง ${startLbl}–${endLbl} (${ccLenM.toFixed(2)} ม.)`,
        segments: [{
          beam: b,
          beamIdx: idx,
          axis: isX ? 'X' : (isY ? 'Y' : 'D'),
          startNode: { i: i1, j: j1, label: startLbl },
          endNode: { i: i2, j: j2, label: endLbl },
          ccLenM
        }]
      });
    });

    // Prefer continuous chains (especially multi-span lines) at top of dropdown
    list.sort((a, b) => {
      const aSingle = a.isSingleOption ? 1 : 0;
      const bSingle = b.isSingleOption ? 1 : 0;
      if (aSingle !== bSingle) return aSingle - bSingle;
      if (b.spanCount !== a.spanCount) return b.spanCount - a.spanCount;
      return b.totalCcM - a.totalCcM;
    });

    return list;
  }

  // ===========================================================================
  // 2) SMART STAGGERED LAP SPLITTER (GUARANTEED 0 < cutLenMm <= stockMm)
  // ===========================================================================
  function _sdSplitBarRun(x0, x1, hookLeftMm, hookRightMm, stockMm, lapMm, preferredCentersMm, shiftMm) {
    const runMm = Math.max(200, Math.round(x1 - x0));
    const singleTotal = runMm + hookLeftMm + hookRightMm;
    if (singleTotal <= stockMm) {
      return [{
        xStartMm: Math.round(x0),
        xEndMm: Math.round(x1),
        hookLeftMm,
        hookRightMm,
        cutLenMm: _sdRound10(singleTotal),
        lapLeftMm: 0,
        lapRightMm: 0,
        spliceCenterMm: null
      }];
    }

    const pieces = [];
    let curStart = Math.round(x0);
    let curHookL = hookLeftMm;
    let guard = 0;

    while (guard < 40) {
      guard++;
      const remTotal = Math.round(x1 - curStart) + curHookL + hookRightMm;
      if (remTotal <= stockMm) {
        const finalCut = Math.min(stockMm, _sdRound10(Math.max(200, remTotal)));
        pieces.push({
          xStartMm: curStart,
          xEndMm: Math.round(x1),
          hookLeftMm: curHookL,
          hookRightMm,
          cutLenMm: finalCut,
          lapLeftMm: pieces.length > 0 ? lapMm : 0,
          lapRightMm: 0,
          spliceCenterMm: null
        });
        break;
      }

      // Maximum reachable end X of this piece without exceeding stockMm
      const maxEndX = curStart + (stockMm - curHookL);
      const minEndX = curStart + Math.max(1200, lapMm + 450);

      // Apply stagger shift on first cut (or all cuts) so คู่ใน doesn't splice in the same plane as คู่ริม
      let bestEndX = null;
      const shiftedCandidates = (preferredCentersMm || []).map(c => Math.round(c + (shiftMm || 0)));

      // Pick the furthest valid preferred splice zone within [minEndX, maxEndX - 100]
      let validCandidates = shiftedCandidates
        .map(c => Math.round((c + lapMm / 2) / 10) * 10)
        .filter(endX => endX >= minEndX && endX <= maxEndX && (endX - lapMm) > curStart + 250 && (x1 - (endX - lapMm)) > 400);

      if (validCandidates.length > 0) {
        // Choose furthest candidate (or slightly pulled back by shiftMm for staggered group)
        validCandidates.sort((a, b) => b - a);
        bestEndX = validCandidates[0];
      } else {
        // Fallback: safe cut pulled back by shiftMm (if first piece) inside maxEndX
        const pullBack = (pieces.length === 0 && shiftMm) ? Math.abs(shiftMm) : 0;
        const target = Math.min(maxEndX - 200, maxEndX - pullBack);
        bestEndX = Math.floor(Math.max(minEndX, target) / 50) * 50;
      }

      // Hard clamp to guarantee cutLen <= stockMm and strictly forward progress
      bestEndX = Math.min(maxEndX, bestEndX);
      if (bestEndX - lapMm <= curStart + 200) {
        bestEndX = Math.min(maxEndX, curStart + Math.max(lapMm + 300, Math.round((stockMm - curHookL) * 0.75)));
      }
      const cutLenMm = Math.min(stockMm, _sdRound10((bestEndX - curStart) + curHookL));
      const spliceCenterMm = Math.round(bestEndX - lapMm / 2);

      pieces.push({
        xStartMm: curStart,
        xEndMm: bestEndX,
        hookLeftMm: curHookL,
        hookRightMm: 0,
        cutLenMm,
        lapLeftMm: pieces.length > 0 ? lapMm : 0,
        lapRightMm: lapMm,
        spliceCenterMm
      });

      curStart = bestEndX - lapMm;
      curHookL = 0;
    }

    return pieces;
  }

  function _sdMinSpliceSeparation(piecesA, piecesB) {
    const cA = piecesA.map(p => p.spliceCenterMm).filter(v => v != null);
    const cB = piecesB.map(p => p.spliceCenterMm).filter(v => v != null);
    if (cA.length === 0 || cB.length === 0) return Infinity;
    let minD = Infinity;
    cA.forEach(a => cB.forEach(b => {
      minD = Math.min(minD, Math.abs(a - b));
    }));
    return minD;
  }

  // ===========================================================================
  // 3) BEAM SHOP DRAWING ENGINE — generateBeamShopDrawing(floor, lineKey, opts)
  // ===========================================================================
  function generateBeamShopDrawing(floor, lineKey, opts = {}) {
    const fl = Number(floor);
    const lines = listContinuousBeamLines(fl);
    const line = lines.find(l => l.key === lineKey) || lines[0];

    const stockLenM = Math.max(4.0, Number(opts.stockLenM) || 10.0);
    const stockMm = Math.round(stockLenM * 1000);
    const coverMm = Math.max(20, Number(opts.coverMm) || 30);
    const hookExtraMm = Math.max(100, Number(opts.hookExtraMm) || 150); // 135-deg seismic hook allowance
    const fcKsc = (typeof getActiveFcKsc === 'function') ? getActiveFcKsc() : 240;
    const fyKsc = 4000;
    const spliceCls = (typeof colSpliceClass !== 'undefined' && colSpliceClass) ? colSpliceClass : 'B';

    const segs = line.segments || [];
    // Build support nodes along the continuous line (N+1 supports for N spans)
    const supports = [];
    let accXmm = 0;
    segs.forEach((seg, sIdx) => {
      if (sIdx === 0) {
        const colInfo = _sdGetColWidthMm(fl, seg.startNode.i, seg.startNode.j, line.axis);
        supports.push({
          idx: 0,
          xMm: 0,
          i: seg.startNode.i,
          j: seg.startNode.j,
          gridLabel: seg.startNode.label,
          colTag: colInfo.tag,
          wMm: colInfo.wMm,
          isExterior: true
        });
      }
      accXmm += Math.round(seg.ccLenM * 1000);
      const colInfoEnd = _sdGetColWidthMm(fl, seg.endNode.i, seg.endNode.j, line.axis);
      supports.push({
        idx: sIdx + 1,
        xMm: accXmm,
        i: seg.endNode.i,
        j: seg.endNode.j,
        gridLabel: seg.endNode.label,
        colTag: colInfoEnd.tag,
        wMm: colInfoEnd.wMm,
        isExterior: (sIdx === segs.length - 1)
      });
    });

    const totalCcMm = accXmm;
    const spans = [];
    let maxBwMm = 200, maxBhMm = 400;
    let govTop = null, govBot = null;

    segs.forEach((seg, sIdx) => {
      const b = seg.beam;
      const [bwM, bhM] = String(b.size || '0.20x0.40').split('x').map(Number);
      const bwMm = Math.max(150, Math.round((bwM || 0.20) * 1000));
      const bhMm = Math.max(250, Math.round((bhM || 0.40) * 1000));
      maxBwMm = Math.max(maxBwMm, bwMm);
      maxBhMm = Math.max(maxBhMm, bhMm);

      const supL = supports[sIdx];
      const supR = supports[sIdx + 1];
      const ccLenMm = supR.xMm - supL.xMm;
      const faceLeftMm = supL.xMm + Math.round(supL.wMm / 2);
      const faceRightMm = supR.xMm - Math.round(supR.wMm / 2);
      const clearLenMm = Math.max(300, faceRightMm - faceLeftMm);

      const topBar = _sdParseBar(b.topBar, 2, 'DB16');
      const botBar = _sdParseBar(b.botBar, 3, 'DB16');
      const extraBar = _sdParseExtraBar(b.extraBar);
      const stir = _sdParseStirrup(b.stirrup);

      if (!govTop || topBar.mm > govTop.mm || (topBar.mm === govTop.mm && topBar.n > govTop.n)) govTop = { ...topBar };
      if (!govBot || botBar.mm > govBot.mm || (botBar.mm === govBot.mm && botBar.n > govBot.n)) govBot = { ...botBar };

      // Stirrup zones (T-1 convention): first at 50 mm from column face, end zone @sEnd, mid zone @sMid
      const firstDistMm = 50;
      const endZoneRaw = Math.min(Math.round(clearLenMm * 0.25), Math.max(2 * bhMm, 600));
      const sEndMm = Math.max(75, Math.min(stir.spaceMm, Math.round((Math.min(bhMm / 4, 100)) / 5) * 5));
      const sMidMm = Math.max(sEndMm, Math.min(Math.max(stir.spaceMm, 150), Math.round((Math.min(bhMm / 2, 200)) / 10) * 10));

      const maxOneEndZone = Math.max(firstDistMm + sEndMm, Math.floor((clearLenMm - 200) / 2));
      const effEndZoneMm = Math.min(endZoneRaw, maxOneEndZone);
      const nEndSpaces = Math.max(1, Math.ceil(Math.max(0, effEndZoneMm - firstDistMm) / sEndMm));
      const actualEndReachMm = Math.min(maxOneEndZone, firstDistMm + nEndSpaces * sEndMm);

      const midClearMm = Math.max(0, clearLenMm - 2 * actualEndReachMm);
      const nMidSpaces = midClearMm > 20 ? Math.max(1, Math.ceil(midClearMm / sMidMm)) : 0;
      const sMidActualMm = nMidSpaces > 0 ? Math.round(midClearMm / nMidSpaces) : sMidMm;
      const totalStirrupsRaw = (nEndSpaces + 1) + (nEndSpaces + 1) + Math.max(0, nMidSpaces - 1);
      const totalStirrupsGuard = Math.ceil(Math.max(0, clearLenMm) / Math.max(1, sMidMm)) + 1;
      const totalStirrups = Math.max(totalStirrupsRaw, totalStirrupsGuard);

      const stirOutW = Math.max(80, bwMm - 2 * coverMm);
      const stirOutH = Math.max(100, bhMm - 2 * coverMm);
      const stirCutLenMm = _sdRound10(2 * (stirOutW + stirOutH) + hookExtraMm);

      // Intersecting secondary beams along this span
      const secHits = [];
      if (!line.isSample && typeof secondaryBeams !== 'undefined' && Array.isArray(secondaryBeams)) {
        const ax1 = _sdGridCoordX(seg.startNode.i), ay1 = _sdGridCoordY(seg.startNode.j);
        const ax2 = _sdGridCoordX(seg.endNode.i), ay2 = _sdGridCoordY(seg.endNode.j);
        const segL = Math.hypot(ax2 - ax1, ay2 - ay1) || 1;
        secondaryBeams.filter(sb => Number(sb.floor) === fl).forEach(sb => {
          [[sb.x1, sb.y1], [sb.x2, sb.y2]].forEach(([px, py]) => {
            if (!Number.isFinite(px) || !Number.isFinite(py)) return;
            const t = ((px - ax1) * (ax2 - ax1) + (py - ay1) * (ay2 - ay1)) / (segL * segL);
            if (t <= 0.04 || t >= 0.96) return;
            const projX = ax1 + t * (ax2 - ax1);
            const projY = ay1 + t * (ay2 - ay1);
            if (Math.hypot(px - projX, py - projY) <= 0.16) {
              const distFromLeftMm = Math.round(t * ccLenMm);
              if (!secHits.some(h => Math.abs(h.distFromLeftMm - distFromLeftMm) < 120 && h.tag === (sb.tag || 'SB1'))) {
                const [sbW, sbH] = String(sb.size || '0.15x0.35').split('x').map(Number);
                secHits.push({
                  tag: sb.tag || 'SB1',
                  xGlobalMm: supL.xMm + distFromLeftMm,
                  distFromLeftMm,
                  bwMm: Math.round((sbW || sb.w || 0.15) * 1000),
                  bhMm: Math.round((sbH || sb.d || 0.35) * 1000)
                });
              }
            }
          });
        });
      }

      spans.push({
        idx: sIdx,
        tag: b.tag || 'B1',
        bwMm, bhMm,
        elevOffsetM: Number(b.elevOffset) || 0,
        supLeft: supL,
        supRight: supR,
        ccLenMm,
        faceLeftMm,
        faceRightMm,
        clearLenMm,
        midXmm: Math.round((faceLeftMm + faceRightMm) / 2),
        topBar, botBar, extraBar,
        stirrup: {
          dia: stir.dia,
          mm: stir.mm,
          baseSpaceMm: stir.spaceMm,
          firstDistMm,
          nLeftSpaces: nEndSpaces,
          nRightSpaces: nEndSpaces,
          sEndMm,
          endReachMm: actualEndReachMm,
          midClearMm,
          nMidSpaces,
          sMidMm,
          sMidActualMm,
          totalCount: totalStirrups,
          outWMm: stirOutW,
          outHMm: stirOutH,
          cutLenMm: stirCutLenMm,
          ...(() => {
            const nMax = Math.max(topBar.n, botBar.n);
            const diaMax = topBar.n >= botBar.n ? topBar.mm : botBar.mm;
            const legInfo = (typeof computeStirrupLegs === 'function')
              ? computeStirrupLegs(bwMm, nMax, coverMm, stir.mm, diaMax)
              : { legs: (nMax >= 4 && bwMm >= 300) ? 4 : 2, hasInner: (nMax >= 4 && bwMm >= 300), outerW: stirOutW, innerW: Math.round(stirOutW * 0.45), reason: '' };
            const innerW = legInfo.hasInner ? legInfo.innerW : 0;
            return {
              legs: legInfo.legs,
              needsInnerTie: !!legInfo.hasInner,
              innerWMm: innerW,
              legReason: legInfo.reason || '',
              innerTieCutLenMm: legInfo.hasInner ? _sdRound10(2 * (innerW + stirOutH) + hookExtraMm) : 0
            };
          })()
        },
        secHits
      });
    });

    const mainTag = spans[0] ? spans[0].tag : 'B1';
    const baseTop = govTop || { n: 2, dia: 'DB16', mm: 16 };
    const baseBot = govBot || { n: 3, dia: 'DB16', mm: 16 };
    // Minimum continuous bottom bar count across spans (excess bottom bars in heavier spans become mid-span extra bot bars)
    const minBotN = Math.min(...spans.map(sp => sp.botBar.n));
    const contBotN = Math.max(2, minBotN);
    const minTopN = Math.min(...spans.map(sp => sp.topBar.n));
    const contTopN = Math.max(2, minTopN);

    const runX0 = -Math.round(supports[0].wMm / 2) + coverMm;
    const runX1 = totalCcMm + Math.round(supports[supports.length - 1].wMm / 2) - coverMm;

    const ldhTopMm = _sdCalcLdhMm(baseTop.mm, fcKsc, fyKsc);
    const ldhBotMm = _sdCalcLdhMm(baseBot.mm, fcKsc, fyKsc);
    const hookTopMm = _sdRoundUp10(Math.max(150, 12 * baseTop.mm, ldhTopMm));
    const hookBotMm = _sdRoundUp10(Math.max(150, 12 * baseBot.mm));
    const lapTopMm = _sdCalcLapMm(baseTop.mm, fcKsc, fyKsc, spliceCls);
    const lapBotMm = _sdCalcLapMm(baseBot.mm, fcKsc, fyKsc, spliceCls);

    // Preferred splice centers:
    //   Top bars -> mid-span (low negative moment zone)
    //   Bottom bars -> near supports / ~0.18L from support (low positive moment zone)
    const topPrefZones = spans.map(sp => sp.midXmm);
    const botPrefZones = [];
    supports.forEach((sup, idx) => {
      if (idx > 0 && idx < supports.length - 1) {
        botPrefZones.push(sup.xMm);
      }
    });
    spans.forEach(sp => {
      botPrefZones.push(Math.round(sp.faceLeftMm + 0.18 * sp.clearLenMm));
      botPrefZones.push(Math.round(sp.faceRightMm - 0.18 * sp.clearLenMm));
    });
    botPrefZones.sort((a, b) => a - b);

    // Build Exploded Bar Rows
    const explodedRows = [];
    const buildMainLayerRows = (layerRole, isTop, nBars, dia, diaMm, hookMm, lapMm, prefZones) => {
      const singleLen = Math.round(runX1 - runX0) + 2 * hookMm;
      const needsSplit = singleLen > stockMm;
      const staggerMinMm = Math.max(600, _sdRoundUp10(1.3 * lapMm));

      if (!needsSplit) {
        const pieces = _sdSplitBarRun(runX0, runX1, hookMm, hookMm, stockMm, lapMm, prefZones, 0);
        explodedRows.push({
          id: `${isTop ? 'top' : 'bot'}_all`,
          role: layerRole,
          subLabel: `${nBars}-${dia} (ยาวตลอด)`,
          isTop,
          isExtra: false,
          dia,
          diaMm,
          qty: nBars,
          hookDir: isTop ? 'down' : 'up',
          lapMm,
          needsConfirm: false,
          spliceNote: '',
          pieces
        });
        return;
      }

      if (nBars >= 4) {
        // Stagger into คู่ริม (outer pair) and คู่ใน (inner pair) so <=50% splice at any cross-section
        const nOuter = Math.ceil(nBars / 2);
        const nInner = nBars - nOuter;
        const piecesOuter = _sdSplitBarRun(runX0, runX1, hookMm, hookMm, stockMm, lapMm, prefZones, 0);
        let piecesInner = _sdSplitBarRun(runX0, runX1, hookMm, hookMm, stockMm, lapMm, prefZones, -staggerMinMm);

        // Enforce strict separation >= max(600, 1.3 * lapMm)
        if (_sdMinSpliceSeparation(piecesOuter, piecesInner) < staggerMinMm) {
          piecesInner = _sdSplitBarRun(runX0, runX1, hookMm, hookMm, stockMm, lapMm, [], staggerMinMm + 150);
          if (_sdMinSpliceSeparation(piecesOuter, piecesInner) < staggerMinMm) {
            // Pull first cut of inner pair further back within stock limit
            const forcedFirstShift = Math.min(Math.round(stockMm * 0.35), staggerMinMm + 300);
            piecesInner = _sdSplitBarRun(runX0, runX1, hookMm, hookMm, stockMm, lapMm, [], forcedFirstShift);
          }
        }
        const sepMm = _sdMinSpliceSeparation(piecesOuter, piecesInner);
        const sepOk = sepMm >= staggerMinMm - 10;

        explodedRows.push({
          id: `${isTop ? 'top' : 'bot'}_outer`,
          role: layerRole,
          subLabel: `คู่ริม ${nOuter}-${dia}`,
          isTop,
          isExtra: false,
          dia,
          diaMm,
          qty: nOuter,
          hookDir: isTop ? 'down' : 'up',
          lapMm,
          needsConfirm: !sepOk,
          spliceNote: sepOk ? `ทาบเยื้อง ≤50% (ระยะเยื้อง ${Math.round(sepMm)} มม.)` : `* ระยะเยื้องทาบ ${Math.round(sepMm)} มม. — รอวิศวกรยืนยัน`,
          pieces: piecesOuter
        });
        explodedRows.push({
          id: `${isTop ? 'top' : 'bot'}_inner`,
          role: layerRole,
          subLabel: `คู่ใน ${nInner}-${dia}`,
          isTop,
          isExtra: false,
          dia,
          diaMm,
          qty: nInner,
          hookDir: isTop ? 'down' : 'up',
          lapMm,
          needsConfirm: !sepOk,
          spliceNote: sepOk ? `ทาบเยื้องคู่ริม (ทาบ ${lapMm} มม.)` : `* รอวิศวกรยืนยัน`,
          pieces: piecesInner
        });
      } else {
        // nBars === 2 or 3: single row, flag >50% splice confirmation note
        const pieces = _sdSplitBarRun(runX0, runX1, hookMm, hookMm, stockMm, lapMm, prefZones, 0);
        explodedRows.push({
          id: `${isTop ? 'top' : 'bot'}_all`,
          role: layerRole,
          subLabel: `${nBars}-${dia}`,
          isTop,
          isExtra: false,
          dia,
          diaMm,
          qty: nBars,
          hookDir: isTop ? 'down' : 'up',
          lapMm,
          needsConfirm: true,
          spliceNote: `* ทาบเกิน 50% (ใช้ระยะทาบ Class B = ${lapMm} มม. — รอวิศวกรยืนยัน)`,
          pieces
        });
      }
    };

    // 1) Top main bars
    buildMainLayerRows('เหล็กบน (หลัก)', true, contTopN, baseTop.dia, baseTop.mm, hookTopMm, lapTopMm, topPrefZones);

    // 2) Extra top bars at supports (from b.extraBar OR extra topBar count above contTopN)
    const extraTopPieces = [];
    supports.forEach((sup, sIdx) => {
      const leftSpan = sIdx > 0 ? spans[sIdx - 1] : null;
      const rightSpan = sIdx < spans.length ? spans[sIdx] : null;
      const exL = leftSpan && leftSpan.extraBar ? leftSpan.extraBar : null;
      const exR = rightSpan && rightSpan.extraBar ? rightSpan.extraBar : null;
      let exSpec = null;
      if (exL && exR) {
        exSpec = (exL.mm > exR.mm || (exL.mm === exR.mm && exL.n >= exR.n)) ? exL : exR;
      } else {
        exSpec = exL || exR;
      }
      if (!exSpec) return;

      const ldhExMm = _sdCalcLdhMm(exSpec.mm, fcKsc, fyKsc);
      let hookExMm = _sdRoundUp10(Math.max(150, 12 * exSpec.mm, ldhExMm));
      if (exSpec.mm === baseTop.mm) hookExMm = hookTopMm + 80; // stagger extra top hook leg clearly
      const lapExMm = _sdCalcLapMm(exSpec.mm, fcKsc, fyKsc, spliceCls);

      const xStart = leftSpan
        ? Math.round(leftSpan.faceRightMm - Math.max(Math.round(leftSpan.clearLenMm * 0.30), lapExMm))
        : (sup.xMm - Math.round(sup.wMm / 2) + coverMm);
      const xEnd = rightSpan
        ? Math.round(rightSpan.faceLeftMm + Math.max(Math.round(rightSpan.clearLenMm * 0.30), lapExMm))
        : (sup.xMm + Math.round(sup.wMm / 2) - coverMm);
      const hL = leftSpan ? 0 : hookExMm;
      const hR = rightSpan ? 0 : hookExMm;

      const subPieces = _sdSplitBarRun(xStart, xEnd, hL, hR, stockMm, lapExMm, [sup.xMm], 0);
      extraTopPieces.push({
        supportLabel: sup.gridLabel,
        dia: exSpec.dia,
        diaMm: exSpec.mm,
        qty: exSpec.n,
        pieces: subPieces,
        lapMm: lapExMm
      });
    });

    if (extraTopPieces.length > 0) {
      // Group extra top pieces onto a clean visual row (or separate rows if diameters differ)
      const byDia = new Map();
      extraTopPieces.forEach(ep => {
        const k = `${ep.qty}-${ep.dia}`;
        if (!byDia.has(k)) byDia.set(k, { dia: ep.dia, diaMm: ep.diaMm, qty: ep.qty, lapMm: ep.lapMm, pieces: [] });
        ep.pieces.forEach(p => byDia.get(k).pieces.push({ ...p, supportLabel: ep.supportLabel }));
      });
      byDia.forEach((grp, key) => {
        explodedRows.push({
          id: `extra_top_${key}`,
          role: 'เหล็กเสริมบน',
          subLabel: `${grp.qty}-${grp.dia} (หัวเสา)`,
          isTop: true,
          isExtra: true,
          dia: grp.dia,
          diaMm: grp.diaMm,
          qty: grp.qty,
          hookDir: 'down',
          lapMm: grp.lapMm,
          needsConfirm: false,
          spliceNote: 'ยื่น L/4–L/3 จากหน้าเสา',
          pieces: grp.pieces
        });
      });
    }

    // 3) Bottom main bars
    buildMainLayerRows('เหล็กล่าง (หลัก)', false, contBotN, baseBot.dia, baseBot.mm, hookBotMm, lapBotMm, botPrefZones);

    // 4) Mid-span Extra Bottom bars (if any span has botBar.n > contBotN)
    const extraBotByKey = new Map();
    spans.forEach(sp => {
      const diffN = sp.botBar.n - contBotN;
      if (diffN <= 0) return;
      const xStart = Math.round(sp.faceLeftMm + 0.15 * sp.clearLenMm);
      const xEnd = Math.round(sp.faceRightMm - 0.15 * sp.clearLenMm);
      const lapExB = _sdCalcLapMm(sp.botBar.mm, fcKsc, fyKsc, spliceCls);
      const pcs = _sdSplitBarRun(xStart, xEnd, 0, 0, stockMm, lapExB, [sp.midXmm], 0);
      const k = `${diffN}-${sp.botBar.dia}`;
      if (!extraBotByKey.has(k)) extraBotByKey.set(k, { dia: sp.botBar.dia, diaMm: sp.botBar.mm, qty: diffN, lapMm: lapExB, pieces: [] });
      pcs.forEach(p => extraBotByKey.get(k).pieces.push(p));
    });
    extraBotByKey.forEach((grp, key) => {
      explodedRows.push({
        id: `extra_bot_${key}`,
        role: 'เหล็กเสริมล่าง',
        subLabel: `${grp.qty}-${grp.dia} (กลางช่วง)`,
        isTop: false,
        isExtra: true,
        dia: grp.dia,
        diaMm: grp.diaMm,
        qty: grp.qty,
        hookDir: 'up',
        lapMm: grp.lapMm,
        needsConfirm: false,
        spliceNote: 'หยุดที่ ~0.15L จากหน้าเสา',
        pieces: grp.pieces
      });
    });

    // =========================================================================
    // 4) BUILD BAR BENDING SCHEDULE (BBS) — DEDUPLICATED & AUDITED
    // =========================================================================
    const bbsMap = new Map();
    const bbs = [];

    const registerBbsItem = (role, dia, qty, cutLenMmRaw, shapeText, needsConfirm) => {
      const cutLenMm = Math.min(stockMm, Math.max(100, _sdRound10(cutLenMmRaw)));
      const key = `${role}|${dia}|${cutLenMm}|${shapeText}`;
      if (bbsMap.has(key)) {
        const ex = bbsMap.get(key);
        ex.qty += qty;
        ex.needsConfirm = ex.needsConfirm || !!needsConfirm;
        return ex;
      }
      const idx = bbs.length + 1;
      const item = {
        idx,
        circleMark: _sdCircle(idx),
        mark: `${mainTag}-${idx}`,
        role,
        dia,
        qty,
        cutLenMm,
        cutLenM: Number((cutLenMm / 1000).toFixed(2)),
        totalLenM: 0,
        weightKg: 0,
        shapeText,
        needsConfirm: !!needsConfirm
      };
      bbs.push(item);
      bbsMap.set(key, item);
      return item;
    };

    const formatLongShape = (p) => {
      const straightMm = Math.max(0, Math.round(p.cutLenMm - (p.hookLeftMm || 0) - (p.hookRightMm || 0)));
      if (p.hookLeftMm > 0 && p.hookRightMm > 0) {
        return `ฉาก 2 ข้าง ขา ${p.hookLeftMm} + ตรง ${straightMm} + ขา ${p.hookRightMm}`;
      }
      if (p.hookLeftMm > 0) {
        return `ฉาก ขา ${p.hookLeftMm} + ตรง ${straightMm}`;
      }
      if (p.hookRightMm > 0) {
        return `ตรง ${straightMm} + ฉาก ขา ${p.hookRightMm}`;
      }
      return `ตรง ${straightMm}`;
    };

    explodedRows.forEach(row => {
      row.pieces.forEach(p => {
        const shapeText = formatLongShape(p);
        const item = registerBbsItem(row.role, row.dia, row.qty, p.cutLenMm, shapeText, row.needsConfirm);
        p.bbsIdx = item.idx;
        p.circleMark = item.circleMark;
        p.mark = item.mark;
      });
    });

    // Register closed stirrups (135-deg seismic hooks ALWAYS) & inner closed stirrup when 4-legged
    spans.forEach(sp => {
      const st = sp.stirrup;
      const shapeTxt = `วงนอก ${st.outWMm} × ${st.outHMm} ขอ 135`;
      const outerRole = st.needsInnerTie ? 'เหล็กปลอก (วงนอก)' : 'เหล็กปลอก';
      const item = registerBbsItem(outerRole, st.dia, st.totalCount, st.cutLenMm, shapeTxt, false);
      st.bbsIdx = item.idx;
      st.circleMark = item.circleMark;
      st.mark = item.mark;

      if (st.needsInnerTie) {
        const inW = st.innerWMm || Math.round(st.outWMm * 0.45);
        const inShape = `วงใน ${inW} × ${st.outHMm} ขอ 135`;
        const inItem = registerBbsItem('เหล็กปลอก (วงใน)', st.dia, st.totalCount, st.innerTieCutLenMm, inShape, true);
        st.innerTieMark = inItem.mark;
        st.innerTieCircle = inItem.circleMark;
      }
    });

    // Finalize exact totals (round each row cleanly, then sum exact row weights)
    let totalWeightKg = 0;
    let totalLenAllM = 0;
    bbs.forEach(item => {
      item.cutLenM = Number((item.cutLenMm / 1000).toFixed(2));
      item.totalLenM = Number((item.qty * item.cutLenM).toFixed(2));
      item.weightKg = Number((item.totalLenM * _sdUnitWeight(item.dia)).toFixed(2));
      totalWeightKg += item.weightKg;
      totalLenAllM += item.totalLenM;
    });
    totalWeightKg = Number(totalWeightKg.toFixed(2));
    totalLenAllM = Number(totalLenAllM.toFixed(2));

    // Check cross-section representative specs (1-1 Left Support, 2-2 Mid-span, 3-3 Right Support)
    const firstSpan = spans[0];
    const midSpan = spans[Math.floor(spans.length / 2)] || firstSpan;
    const lastSpan = spans[spans.length - 1] || firstSpan;
    const sections = [
      {
        code: '1-1',
        title: `รูปตัด 1-1 (หัวเสา ${supports[0].gridLabel})`,
        bwMm: firstSpan.bwMm,
        bhMm: firstSpan.bhMm,
        topBar: { n: contTopN, dia: baseTop.dia, mm: baseTop.mm },
        extraTopBar: firstSpan.extraBar,
        botBar: { n: contBotN, dia: baseBot.dia, mm: baseBot.mm },
        extraBotBar: null,
        stirrup: firstSpan.stirrup,
        stirLabel: `${firstSpan.stirrup.dia}@${firstSpan.stirrup.sEndMm}`
      },
      {
        code: '2-2',
        title: `รูปตัด 2-2 (กลางช่วง ${midSpan.supLeft.gridLabel}–${midSpan.supRight.gridLabel})`,
        bwMm: midSpan.bwMm,
        bhMm: midSpan.bhMm,
        topBar: { n: contTopN, dia: baseTop.dia, mm: baseTop.mm },
        extraTopBar: null,
        botBar: { n: contBotN, dia: baseBot.dia, mm: baseBot.mm },
        extraBotBar: (midSpan.botBar.n > contBotN) ? { n: midSpan.botBar.n - contBotN, dia: midSpan.botBar.dia, mm: midSpan.botBar.mm } : null,
        stirrup: midSpan.stirrup,
        stirLabel: `${midSpan.stirrup.dia}@${midSpan.stirrup.sMidMm}`
      },
      {
        code: '3-3',
        title: `รูปตัด 3-3 (หัวเสา ${supports[supports.length - 1].gridLabel})`,
        bwMm: lastSpan.bwMm,
        bhMm: lastSpan.bhMm,
        topBar: { n: contTopN, dia: baseTop.dia, mm: baseTop.mm },
        extraTopBar: lastSpan.extraBar,
        botBar: { n: contBotN, dia: baseBot.dia, mm: baseBot.mm },
        extraBotBar: null,
        stirrup: lastSpan.stirrup,
        stirLabel: `${lastSpan.stirrup.dia}@${lastSpan.stirrup.sEndMm}`
      }
    ];

    const anyNeedsConfirm = bbs.some(r => r.needsConfirm);

    return {
      floor: fl,
      floorLabel: _sdFloorName(fl),
      lineKey: line.key,
      lineTitle: `คาน${line.axisLabel} ช่วง ${line.spanRangeLabel} (${line.tagsSummary})`,
      axisLabel: line.axisLabel,
      spanRangeLabel: line.spanRangeLabel,
      tagsSummary: line.tagsSummary,
      mainTag,
      isSample: !!line.isSample,
      stockLenM,
      stockMm,
      coverMm,
      hookExtraMm,
      fcKsc,
      fyKsc,
      spliceClass: spliceCls,
      totalCcMm,
      runX0,
      runX1,
      maxBwMm,
      maxBhMm,
      supports,
      spans,
      explodedRows,
      sections,
      bbs,
      totalLenAllM,
      totalWeightKg,
      anyNeedsConfirm
    };
  }

  // ===========================================================================
  // 4) PURE SVG RENDERERS — T-1 ELEVATION, T-1 EXPLODED BARS, T-2 SECTIONS
  // ===========================================================================
  function _sdDimH(x1, x2, y, label, col, above = true, fontSize = 9.5) {
    const ty = above ? y - 4.5 : y + 11.5;
    const mid = (x1 + x2) / 2;
    return `
      <line x1="${x1.toFixed(1)}" y1="${(y - 4).toFixed(1)}" x2="${x1.toFixed(1)}" y2="${(y + 4).toFixed(1)}" stroke="${col}" stroke-width="1"/>
      <line x1="${x2.toFixed(1)}" y1="${(y - 4).toFixed(1)}" x2="${x2.toFixed(1)}" y2="${(y + 4).toFixed(1)}" stroke="${col}" stroke-width="1"/>
      <line x1="${x1.toFixed(1)}" y1="${y.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${col}" stroke-width="1"/>
      <line x1="${(x1 - 3).toFixed(1)}" y1="${(y + 3).toFixed(1)}" x2="${(x1 + 3).toFixed(1)}" y2="${(y - 3).toFixed(1)}" stroke="${col}" stroke-width="1.3"/>
      <line x1="${(x2 - 3).toFixed(1)}" y1="${(y + 3).toFixed(1)}" x2="${(x2 + 3).toFixed(1)}" y2="${(y - 3).toFixed(1)}" stroke="${col}" stroke-width="1.3"/>
      <text x="${mid.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle" font-family="ui-monospace, Menlo, sans-serif" font-size="${fontSize}" font-weight="700" fill="${col}">${_sdEsc(label)}</text>`;
  }

  function renderBeamElevationSVG(shopData, styleMode = 'bw') {
    const pal = _sdPalette(styleMode);
    const W = 1120, H = 330;
    const padL = 74, padR = 54;
    const drawW = W - padL - padR;
    const totalMm = Math.max(1000, shopData.totalCcMm + (shopData.supports[0]?.wMm || 250) + (shopData.supports[shopData.supports.length - 1]?.wMm || 250));
    const minXmm = -(shopData.supports[0]?.wMm || 250) / 2 - 150;
    const scX = drawW / (totalMm + 300);
    const mapX = (xMm) => padL + (xMm - minXmm) * scX;

    const beamTopY = 104;
    const beamHpx = Math.max(66, Math.min(88, Math.round(shopData.maxBhMm * 0.165)));
    const beamBotY = beamTopY + beamHpx;
    const colTopY = 62;
    const colBotY = beamBotY + 46;

    const out = [];
    out.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="${pal.bg}"/>`);
    out.push(`<text x="16" y="20" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="${pal.text}">1) รูปด้านคานต่อเนื่อง &amp; เขตจัดเหล็กปลอก (BEAM ELEVATION — หน่วย: มม.)</text>`);
    out.push(`<text x="${W - 16}" y="20" text-anchor="end" font-family="ui-monospace, Menlo, monospace" font-size="10" fill="${pal.subText}">${_sdEsc(shopData.floorLabel)} | ${shopData.spans.length} ช่วง | ยาวศูนย์รวม ${(shopData.totalCcMm / 1000).toFixed(2)} ม.</text>`);

    // 1) Gridlines & Grid Bubbles
    shopData.supports.forEach(sup => {
      const gx = mapX(sup.xMm);
      out.push(`<line x1="${gx.toFixed(1)}" y1="48" x2="${gx.toFixed(1)}" y2="${(colBotY + 12).toFixed(1)}" stroke="${pal.gridStroke}" stroke-width="0.9" stroke-dasharray="5,4"/>`);
      out.push(`<circle cx="${gx.toFixed(1)}" cy="38" r="11" fill="#ffffff" stroke="${pal.concStroke}" stroke-width="1.4"/>`);
      out.push(`<text x="${gx.toFixed(1)}" y="42" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="11" font-weight="800" fill="${pal.text}">${_sdEsc(sup.gridLabel)}</text>`);
    });

    // 2) Columns at supports (stagger label slightly if adjacent support is very close < 56 px)
    shopData.supports.forEach((sup, idx) => {
      const cwPx = Math.max(18, sup.wMm * scX);
      const cxMid = mapX(sup.xMm);
      const cx = cxMid - cwPx / 2;
      const prevMid = idx > 0 ? mapX(shopData.supports[idx - 1].xMm) : -999;
      const tightPair = (cxMid - prevMid) < 56;
      out.push(`<rect x="${cx.toFixed(1)}" y="${colTopY}" width="${cwPx.toFixed(1)}" height="${colBotY - colTopY}" fill="${pal.colFill}" stroke="${pal.concStroke}" stroke-width="1.3"/>`);
      const lblY = tightPair ? (colBotY + 20) : (colBotY + 11);
      const colLbl = tightPair ? sup.colTag : `${sup.colTag} (${sup.wMm})`;
      out.push(`<text x="${cxMid.toFixed(1)}" y="${lblY.toFixed(1)}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="8.2" font-weight="700" fill="${pal.subText}">${_sdEsc(colLbl)}</text>`);
    });

    // 3) Beam Spans + Intersecting Secondary Beams + Schematic Rebar + Stirrup Zones
    shopData.spans.forEach((sp, sIdx) => {
      const xL = mapX(sp.faceLeftMm);
      const xR = mapX(sp.faceRightMm);
      const spanPx = Math.max(4, xR - xL);
      const hPx = Math.max(54, Math.min(88, Math.round(sp.bhMm * 0.165)));
      const yB = beamTopY + hPx;

      // Beam concrete body
      out.push(`<rect x="${xL.toFixed(1)}" y="${beamTopY}" width="${spanPx.toFixed(1)}" height="${hPx}" fill="${pal.concFill}" stroke="${pal.concStroke}" stroke-width="1.6"/>`);

      // Intersecting secondary beams (dashed cross-section box inside span)
      sp.secHits.forEach(sh => {
        const sx = mapX(sh.xGlobalMm);
        const sbWpx = Math.max(10, sh.bwMm * scX);
        const sbHpx = Math.min(hPx - 4, Math.max(28, sh.bhMm * 0.15));
        out.push(`<rect x="${(sx - sbWpx / 2).toFixed(1)}" y="${beamTopY}" width="${sbWpx.toFixed(1)}" height="${sbHpx.toFixed(1)}" fill="${pal.sbFill}" stroke="${pal.sbStroke}" stroke-width="1.3" stroke-dasharray="4,2"/>`);
        out.push(`<text x="${sx.toFixed(1)}" y="${(beamTopY - 6).toFixed(1)}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="8.5" font-weight="800" fill="${pal.sbStroke}">▼ ${_sdEsc(sh.tag)}</text>`);
      });

      // Stirrup ticks (dense in left/right end zones, wider in mid-span)
      const st = sp.stirrup;
      const xEndL = mapX(sp.faceLeftMm + st.endReachMm);
      const xEndR = mapX(sp.faceRightMm - st.endReachMm);
      const drawTicks = (xa, xb, stepPx, sw) => {
        if (xb - xa < 4) return;
        const count = Math.max(1, Math.min(14, Math.floor((xb - xa) / Math.max(6, stepPx))));
        for (let k = 0; k <= count; k++) {
          const tx = xa + (k * (xb - xa)) / Math.max(1, count);
          out.push(`<line x1="${tx.toFixed(1)}" y1="${(beamTopY + 7).toFixed(1)}" x2="${tx.toFixed(1)}" y2="${(yB - 7).toFixed(1)}" stroke="${pal.stirrup}" stroke-width="${sw}" opacity="0.72"/>`);
        }
      };
      if (spanPx < 24) {
        drawTicks(xL + 2, xR - 2, 7, 1.15);
      } else {
        drawTicks(xL + 4, Math.max(xL + 10, xEndL), 7, 1.15);
        drawTicks(Math.min(xR - 10, xEndR), xR - 4, 7, 1.15);
        if (xEndR - xEndL > 14) {
          drawTicks(xEndL + 8, xEndR - 8, 15, 0.9);
        }
      }

      // Beam Tag & Section Label centered inside span (only draw wide pill when spanPx >= 116)
      const midPx = (xL + xR) / 2;
      if (spanPx >= 116) {
        out.push(`<rect x="${(midPx - 56).toFixed(1)}" y="${(beamTopY + hPx / 2 - 11).toFixed(1)}" width="112" height="22" rx="4" fill="#ffffff" fill-opacity="0.92" stroke="${pal.concStroke}" stroke-width="0.9"/>`);
        out.push(`<text x="${midPx.toFixed(1)}" y="${(beamTopY + hPx / 2 + 3.5).toFixed(1)}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="10" font-weight="800" fill="${pal.text}">${_sdEsc(sp.tag)} (${sp.bwMm}×${sp.bhMm})</text>`);
      } else if (spanPx >= 44) {
        out.push(`<rect x="${(midPx - 20).toFixed(1)}" y="${(beamTopY + hPx / 2 - 9).toFixed(1)}" width="40" height="18" rx="3" fill="#ffffff" fill-opacity="0.92" stroke="${pal.concStroke}" stroke-width="0.8"/>`);
        out.push(`<text x="${midPx.toFixed(1)}" y="${(beamTopY + hPx / 2 + 3).toFixed(1)}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="8.8" font-weight="800" fill="${pal.text}">${_sdEsc(sp.tag)}</text>`);
      }
      // Phase 8: per-span depth & elevation offset note below C/C dim (clear of section cut markers)
      if (spanPx >= 95) {
        const elTxt = sp.elevOffsetM ? `${sp.elevOffsetM > 0 ? '+' : ''}${sp.elevOffsetM.toFixed(2)} ม.` : '±0.00 ม.';
        out.push(`<text x="${midPx.toFixed(1)}" y="${(yB + 16).toFixed(1)}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="7.8" font-weight="700" fill="${pal.subText}">${sp.bwMm}×${sp.bhMm} · ระดับ ${elTxt}</text>`);
      }

      // Section Cut Markers (1-1 on first span left, 2-2 on widest mid-span center, 3-3 on last span right)
      if (sIdx === 0) {
        const sx1 = xL + Math.min(26, spanPx * 0.16);
        out.push(`<line x1="${sx1.toFixed(1)}" y1="${beamTopY - 12}" x2="${sx1.toFixed(1)}" y2="${yB + 12}" stroke="${pal.text}" stroke-width="1.2" stroke-dasharray="3,2"/>`);
        out.push(`<text x="${sx1.toFixed(1)}" y="${beamTopY - 15}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="9" font-weight="800" fill="${pal.text}">1</text>`);
        out.push(`<text x="${sx1.toFixed(1)}" y="${yB + 21}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="9" font-weight="800" fill="${pal.text}">1</text>`);
      }
      if (sIdx === Math.floor(shopData.spans.length / 2) && spanPx >= 36) {
        out.push(`<line x1="${midPx.toFixed(1)}" y1="${beamTopY - 12}" x2="${midPx.toFixed(1)}" y2="${yB + 12}" stroke="${pal.text}" stroke-width="1.2" stroke-dasharray="3,2"/>`);
        out.push(`<text x="${midPx.toFixed(1)}" y="${beamTopY - 15}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="9" font-weight="800" fill="${pal.text}">2</text>`);
        out.push(`<text x="${midPx.toFixed(1)}" y="${yB + 21}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="9" font-weight="800" fill="${pal.text}">2</text>`);
      }
      if (sIdx === shopData.spans.length - 1) {
        const sx3 = xR - Math.min(26, spanPx * 0.16);
        out.push(`<line x1="${sx3.toFixed(1)}" y1="${beamTopY - 12}" x2="${sx3.toFixed(1)}" y2="${yB + 12}" stroke="${pal.text}" stroke-width="1.2" stroke-dasharray="3,2"/>`);
        out.push(`<text x="${sx3.toFixed(1)}" y="${beamTopY - 15}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="9" font-weight="800" fill="${pal.text}">3</text>`);
        out.push(`<text x="${sx3.toFixed(1)}" y="${yB + 21}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="9" font-weight="800" fill="${pal.text}">3</text>`);
      }

      // Top dimensions: C/C span & Clear span (compact on narrow spans so numbers never collide)
      const ccLbl = spanPx < 80 ? `${sp.ccLenMm}` : `C/C = ${sp.ccLenMm}`;
      const lnLbl = spanPx < 80 ? `Ln=${sp.clearLenMm}` : `ช่วงสุทธิ Ln = ${sp.clearLenMm}`;
      out.push(_sdDimH(mapX(sp.supLeft.xMm), mapX(sp.supRight.xMm), 64, ccLbl, pal.dim, true, spanPx < 80 ? 8.2 : 9.5));
      if (spanPx >= 38) {
        out.push(_sdDimH(xL, xR, 82, lnLbl, pal.text, true, spanPx < 80 ? 8 : 9));
      }

      // Stirrup zone summary bar beneath beam (stagger short spans onto lower row to prevent collision)
      const stY = colBotY + 30;
      out.push(`<line x1="${xL.toFixed(1)}" y1="${stY}" x2="${xR.toFixed(1)}" y2="${stY}" stroke="${pal.stirrup}" stroke-width="1.2"/>`);
      out.push(`<line x1="${xL.toFixed(1)}" y1="${stY - 4}" x2="${xL.toFixed(1)}" y2="${stY + 4}" stroke="${pal.stirrup}" stroke-width="1.2"/>`);
      out.push(`<line x1="${xR.toFixed(1)}" y1="${stY - 4}" x2="${xR.toFixed(1)}" y2="${stY + 4}" stroke="${pal.stirrup}" stroke-width="1.2"/>`);
      if (spanPx < 130) {
        // Stagger narrow-span stirrup label neatly downward onto line 2 with a tiny leader tick
        out.push(`<line x1="${midPx.toFixed(1)}" y1="${stY}" x2="${midPx.toFixed(1)}" y2="${stY + 19}" stroke="${pal.stirrup}" stroke-width="0.9" stroke-dasharray="2,2"/>`);
        const legTagS = st.needsInnerTie ? ' (4 ขา)' : '';
        out.push(`<text x="${midPx.toFixed(1)}" y="${stY + 29}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="8.6" font-weight="800" fill="${pal.stirrup}">${_sdEsc(`${st.circleMark || ''}${st.dia}@${st.sEndMm}${legTagS} (${st.totalCount} วง)`)}</text>`);
      } else {
        const legTag = st.needsInnerTie ? ' (4 ขา — วงนอก+วงใน)' : '';
        const stZoneTxt = `ปลอก ${st.circleMark || ''} ${st.dia} ขอ 135${legTag}: เส้นแรกห่างหน้าเสา ${st.firstDistMm} | หัวเสาฝั่งละ ${st.nLeftSpaces} ช่อง @${st.sEndMm} | กลางช่วงห่างไม่เกิน @${st.sMidMm} (${st.nMidSpaces} ช่อง) • รวม ${st.totalCount} วง`;
        const compactZone = (spanPx < 420)
          ? `${st.circleMark || ''}${st.dia}${st.needsInnerTie ? ' (4 ขา)' : ''}: แรก ${st.firstDistMm} | ${st.nLeftSpaces}@${st.sEndMm} | กลาง ≤@${st.sMidMm} (${st.totalCount} วง)`
          : stZoneTxt;
        out.push(`<text x="${midPx.toFixed(1)}" y="${stY + 14}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="9" font-weight="700" fill="${pal.stirrup}">${_sdEsc(compactZone)}</text>`);
      }
    });

    // Continuous schematic longitudinal top & bottom lines inside beam
    const bx0 = mapX(shopData.runX0);
    const bx1 = mapX(shopData.runX1);
    out.push(`<polyline points="${bx0.toFixed(1)},${(beamTopY + 34).toFixed(1)} ${bx0.toFixed(1)},${(beamTopY + 11).toFixed(1)} ${bx1.toFixed(1)},${(beamTopY + 11).toFixed(1)} ${bx1.toFixed(1)},${(beamTopY + 34).toFixed(1)}" fill="none" stroke="${pal.topBar}" stroke-width="2.4" stroke-linejoin="round"/>`);
    out.push(`<polyline points="${bx0.toFixed(1)},${(beamBotY - 30).toFixed(1)} ${bx0.toFixed(1)},${(beamBotY - 11).toFixed(1)} ${bx1.toFixed(1)},${(beamBotY - 11).toFixed(1)} ${bx1.toFixed(1)},${(beamBotY - 30).toFixed(1)}" fill="none" stroke="${pal.botBar}" stroke-width="2.4" stroke-linejoin="round"/>`);

    // Left depth dimension
    const firstH = Math.max(54, Math.min(88, Math.round((shopData.spans[0]?.bhMm || 400) * 0.165)));
    out.push(`<line x1="40" y1="${beamTopY}" x2="40" y2="${beamTopY + firstH}" stroke="${pal.dim}" stroke-width="1.1"/>`);
    out.push(`<line x1="36" y1="${beamTopY}" x2="44" y2="${beamTopY}" stroke="${pal.dim}" stroke-width="1.1"/>`);
    out.push(`<line x1="36" y1="${beamTopY + firstH}" x2="44" y2="${beamTopY + firstH}" stroke="${pal.dim}" stroke-width="1.1"/>`);
    out.push(`<text x="34" y="${(beamTopY + firstH / 2 + 3).toFixed(1)}" text-anchor="end" font-family="ui-monospace, Menlo, monospace" font-size="9.5" font-weight="700" fill="${pal.dim}">${shopData.spans[0]?.bhMm || 400}</text>`);

    // Footer stirrup note
    out.push(`<text x="16" y="${H - 10}" font-family="system-ui, sans-serif" font-size="9.5" fill="${pal.subText}">หมายเหตุปลอก: ปลอกเส้นแรกห่างหน้าเสา 50 มม. ทุกฝั่ง • ปิดปลอกด้วยขอ 135° (มยผ. 1302 / ACI 318) • ระยะหุ้มคอนกรีต ${shopData.coverMm} มม.</text>`);

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" style="width:100%;max-width:${W}px;height:auto;display:block;" class="block w-full h-auto">${out.join('\n')}</svg>`;
  }

  function renderBeamExplodedBarsSVG(shopData, styleMode = 'bw') {
    const pal = _sdPalette(styleMode);
    const rows = shopData.explodedRows || [];
    const rowH = 66;
    const headerH = 54;
    const footerH = 38;
    const W = 1120;
    const H = Math.max(220, headerH + rows.length * rowH + footerH);

    const padL = 178, padR = 46;
    const drawW = W - padL - padR;
    const minXmm = -(shopData.supports[0]?.wMm || 250) / 2 - 150;
    const totalMm = Math.max(1000, shopData.totalCcMm + (shopData.supports[0]?.wMm || 250) + (shopData.supports[shopData.supports.length - 1]?.wMm || 250) + 300);
    const scX = drawW / totalMm;
    const mapX = (xMm) => padL + (xMm - minXmm) * scX;

    const out = [];
    out.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="${pal.bg}"/>`);
    out.push(`<text x="16" y="21" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="${pal.text}">2) แผนภาพคลี่เหล็กตามยาวทีละเส้น (EXPLODED SINGLE-BAR SCHEMATIC — สต็อกเหล็ก ${shopData.stockLenM.toFixed(0)} ม.)</text>`);
    out.push(`<rect x="16" y="29" width="${W - 32}" height="18" rx="4" fill="${pal.warnBg}" stroke="${pal.lapStroke}" stroke-width="0.9"/>`);
    out.push(`<text x="24" y="41" font-family="system-ui, sans-serif" font-size="9.5" font-weight="700" fill="${pal.warn}">ℹ หมายเหตุ: ใช้ดูลำดับการทาบและระยะตัดเหล็กแต่ละเส้น (ตำแหน่งในแผนภาพคลี่เหล็กไม่ตรงแนวสเกลกับรูปด้านข้างบน) • ทาบมาตรฐาน Class ${shopData.spliceClass}</text>`);

    // Subtle vertical support guide lines across exploded area
    shopData.supports.forEach(sup => {
      const gx = mapX(sup.xMm);
      out.push(`<line x1="${gx.toFixed(1)}" y1="${headerH}" x2="${gx.toFixed(1)}" y2="${H - footerH + 4}" stroke="${pal.gridStroke}" stroke-width="0.8" stroke-dasharray="3,4"/>`);
      out.push(`<text x="${gx.toFixed(1)}" y="${headerH - 2}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="8.5" font-weight="700" fill="${pal.subText}">${_sdEsc(sup.gridLabel)}</text>`);
    });

    rows.forEach((row, rIdx) => {
      const yTop = headerH + rIdx * rowH;
      const yBase = yTop + 33;
      const barCol = row.isTop
        ? (row.isExtra ? pal.extraTop : pal.topBar)
        : (row.isExtra ? pal.extraBot : pal.botBar);

      // Alternating row band
      if (rIdx % 2 === 1) {
        out.push(`<rect x="12" y="${yTop + 2}" width="${W - 24}" height="${rowH - 4}" rx="4" fill="${pal.bw ? '#f8fafc' : '#f8fafc'}" opacity="0.75"/>`);
      }
      out.push(`<line x1="12" y1="${yTop + rowH}" x2="${W - 12}" y2="${yTop + rowH}" stroke="#e2e8f0" stroke-width="0.8"/>`);

      // Left row label block
      out.push(`<text x="18" y="${yTop + 24}" font-family="system-ui, sans-serif" font-size="10.5" font-weight="800" fill="${barCol}">${_sdEsc(row.role)}</text>`);
      out.push(`<text x="18" y="${yTop + 39}" font-family="ui-monospace, Menlo, monospace" font-size="10" font-weight="700" fill="${pal.text}">${_sdEsc(row.subLabel)}</text>`);
      if (row.spliceNote) {
        out.push(`<text x="18" y="${yTop + 53}" font-family="system-ui, sans-serif" font-size="8.5" font-weight="${row.needsConfirm ? '800' : '600'}" fill="${row.needsConfirm ? pal.warn : pal.subText}">${_sdEsc(row.spliceNote.slice(0, 34))}</text>`);
      }

      // Draw each bar piece in this row (slight vertical stagger for overlapping spliced pieces)
      row.pieces.forEach((p, pIdx) => {
        const yOff = (pIdx % 2 === 0) ? -4 : 6;
        const py = yBase + yOff;
        const xA = mapX(p.xStartMm);
        const xB = mapX(p.xEndMm);
        const hookPx = 15;
        const hookSign = row.hookDir === 'up' ? -1 : 1;

        // Highlight lap splice zone if overlapping with next piece
        if (p.lapRightMm > 0 && pIdx < row.pieces.length - 1) {
          const lapStartPx = mapX(p.xEndMm - p.lapRightMm);
          const lapEndPx = xB;
          out.push(`<rect x="${lapStartPx.toFixed(1)}" y="${(yBase - 12).toFixed(1)}" width="${Math.max(8, lapEndPx - lapStartPx).toFixed(1)}" height="24" rx="3" fill="${pal.lapFill}" stroke="${pal.lapStroke}" stroke-width="1" stroke-dasharray="3,2"/>`);
          out.push(`<text x="${((lapStartPx + lapEndPx) / 2).toFixed(1)}" y="${(yBase + 24).toFixed(1)}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="8.5" font-weight="800" fill="${pal.lapStroke}">ทาบ ${p.lapRightMm}${row.needsConfirm ? ' *' : ''}</text>`);
        }

        // Build bar polyline with 90-deg hooks if present
        const pts = [];
        if (p.hookLeftMm > 0) pts.push(`${xA.toFixed(1)},${(py + hookSign * hookPx).toFixed(1)}`);
        pts.push(`${xA.toFixed(1)},${py.toFixed(1)}`);
        pts.push(`${xB.toFixed(1)},${py.toFixed(1)}`);
        if (p.hookRightMm > 0) pts.push(`${xB.toFixed(1)},${(py + hookSign * hookPx).toFixed(1)}`);

        out.push(`<polyline points="${pts.join(' ')}" fill="none" stroke="${barCol}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"${row.isExtra && pal.bw ? ' stroke-dasharray="6,3"' : ''}/>`);

        // Hook length callouts (explicit 12d hook note)
        if (p.hookLeftMm > 0) {
          out.push(`<text x="${(xA - 4).toFixed(1)}" y="${(py + hookSign * 10 + 3).toFixed(1)}" text-anchor="end" font-family="ui-monospace, Menlo, monospace" font-size="8.2" font-weight="700" fill="${barCol}">12d=${p.hookLeftMm}</text>`);
        }
        if (p.hookRightMm > 0) {
          out.push(`<text x="${(xB + 4).toFixed(1)}" y="${(py + hookSign * 10 + 3).toFixed(1)}" text-anchor="start" font-family="ui-monospace, Menlo, monospace" font-size="8.2" font-weight="700" fill="${barCol}">12d=${p.hookRightMm}</text>`);
        }

        // Piece label pill (circled mark + qty-dia + cut length)
        const midX = (xA + xB) / 2;
        const lbl = `${p.circleMark || ''} ${row.qty}-${row.dia} ตัด ${(p.cutLenMm / 1000).toFixed(2)} ม.${row.needsConfirm ? ' *' : ''}`;
        const pillW = Math.min(Math.max(106, lbl.length * 5.8), Math.max(96, (xB - xA) + 28));
        const pillY = (pIdx % 2 === 0) ? (py - 19) : (py + 5);
        out.push(`<rect x="${(midX - pillW / 2).toFixed(1)}" y="${pillY.toFixed(1)}" width="${pillW.toFixed(1)}" height="14" rx="3" fill="#ffffff" stroke="${barCol}" stroke-width="0.9"/>`);
        out.push(`<text x="${midX.toFixed(1)}" y="${(pillY + 10.2).toFixed(1)}" text-anchor="middle" font-family="ui-monospace, Menlo, sans-serif" font-size="8.8" font-weight="800" fill="${barCol}">${_sdEsc(lbl)}</text>`);
      });
    });

    // Footer legend
    const footY = H - 14;
    const confirmNote = shopData.anyNeedsConfirm ? '  |  * รอวิศวกรยืนยัน (กรณีทาบเกิน 50% หรือปลอกเสริม)' : '';
    out.push(`<text x="16" y="${footY}" font-family="system-ui, sans-serif" font-size="9.5" font-weight="700" fill="${pal.subText}">ความยาวตัดสูงสุดทุกท่อน ≤ ${shopData.stockLenM.toFixed(2)} ม. (สต็อกมาตรฐาน) • น้ำหนักสุทธิชุดคานนี้ = ${shopData.totalWeightKg.toFixed(2)} กก. (ไม่รวมเผื่อเศษ)${confirmNote}</text>`);

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" style="width:100%;max-width:${W}px;height:auto;display:block;" class="block w-full h-auto">${out.join('\n')}</svg>`;
  }

  function renderBeamSectionsSVG(shopData, styleMode = 'bw') {
    const pal = _sdPalette(styleMode);
    const W = 1120, H = 310;
    const out = [];
    out.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="${pal.bg}"/>`);
    out.push(`<text x="16" y="21" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="${pal.text}">1) รูปตัดหน้าตัดคาน 3 ตำแหน่ง (BEAM CROSS-SECTIONS 1-1, 2-2, 3-3 — ปลอกขอ 135°)</text>`);
    out.push(`<text x="${W - 16}" y="21" text-anchor="end" font-family="ui-monospace, Menlo, monospace" font-size="10" fill="${pal.subText}">f'c = ${shopData.fcKsc} ksc • fy = ${shopData.fyKsc} ksc • Cov = ${shopData.coverMm} มม.</text>`);

    const cols = shopData.sections || [];
    const slotW = W / Math.max(1, cols.length);

    cols.forEach((sec, idx) => {
      const cx = slotW * (idx + 0.5);
      // Scale section proportionally inside 175×165 px box
      const sc = Math.min(130 / Math.max(180, sec.bwMm), 162 / Math.max(300, sec.bhMm));
      const bwPx = Math.max(66, Math.round(sec.bwMm * sc));
      const bhPx = Math.max(108, Math.round(sec.bhMm * sc));
      const bx = cx - bwPx / 2;
      const by = 64;

      // Section card divider
      if (idx > 0) {
        out.push(`<line x1="${(slotW * idx).toFixed(1)}" y1="34" x2="${(slotW * idx).toFixed(1)}" y2="${H - 14}" stroke="#e2e8f0" stroke-width="1" stroke-dasharray="4,4"/>`);
      }

      // Section title
      out.push(`<text x="${cx.toFixed(1)}" y="44" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="${pal.text}">${_sdEsc(sec.title)}</text>`);

      // Concrete outline
      out.push(`<rect x="${bx.toFixed(1)}" y="${by}" width="${bwPx}" height="${bhPx}" fill="${pal.concFill}" stroke="${pal.concStroke}" stroke-width="2"/>`);

      // Closed outer stirrup with 135-deg seismic hook at top-right corner
      const covPx = Math.max(9, Math.round(shopData.coverMm * sc));
      const stX = bx + covPx;
      const stY = by + covPx;
      const stW = Math.max(24, bwPx - 2 * covPx);
      const stH = Math.max(40, bhPx - 2 * covPx);
      out.push(`<rect x="${stX.toFixed(1)}" y="${stY.toFixed(1)}" width="${stW.toFixed(1)}" height="${stH.toFixed(1)}" rx="4" fill="none" stroke="${pal.stirrup}" stroke-width="2"/>`);
      // 135-deg seismic hook ticks pointing inward at top-right corner
      const hx = stX + stW - 2, hy = stY + 2;
      out.push(`<line x1="${hx.toFixed(1)}" y1="${hy.toFixed(1)}" x2="${(hx - 10).toFixed(1)}" y2="${(hy + 10).toFixed(1)}" stroke="${pal.stirrup}" stroke-width="2.1" stroke-linecap="round"/>`);
      out.push(`<line x1="${(hx - 3).toFixed(1)}" y1="${(hy - 1).toFixed(1)}" x2="${(hx - 13).toFixed(1)}" y2="${(hy + 9).toFixed(1)}" stroke="${pal.stirrup}" stroke-width="2.1" stroke-linecap="round"/>`);

      // 4-Legged closed inner stirrup (with 135-deg seismic hook) when ACI 318 lateral support rule triggers
      if (sec.stirrup && sec.stirrup.needsInnerTie) {
        const ratioW = (sec.stirrup.innerWMm && sec.stirrup.outWMm)
          ? Math.max(0.34, Math.min(0.68, sec.stirrup.innerWMm / sec.stirrup.outWMm))
          : 0.44;
        const inW = stW * ratioW;
        const inX = cx - inW / 2;
        const inY = stY + 2;
        const inH = stH - 4;
        out.push(`<rect x="${inX.toFixed(1)}" y="${inY.toFixed(1)}" width="${inW.toFixed(1)}" height="${inH.toFixed(1)}" rx="3" fill="none" stroke="${pal.stirrup}" stroke-width="1.8"/>`);
        // 135-deg seismic hook ticks at top-left corner of inner stirrup
        const ihx = inX + 2, ihy = inY + 2;
        out.push(`<line x1="${ihx.toFixed(1)}" y1="${ihy.toFixed(1)}" x2="${(ihx + 8).toFixed(1)}" y2="${(ihy + 8).toFixed(1)}" stroke="${pal.stirrup}" stroke-width="1.9" stroke-linecap="round"/>`);
        out.push(`<line x1="${(ihx + 3).toFixed(1)}" y1="${(ihy - 1).toFixed(1)}" x2="${(ihx + 11).toFixed(1)}" y2="${(ihy + 7).toFixed(1)}" stroke="${pal.stirrup}" stroke-width="1.9" stroke-linecap="round"/>`);
      }

      // Helper to distribute N bar dots evenly across core width
      const drawBarRow = (n, yPos, rPx, fillCol) => {
        if (n <= 0) return;
        const xMin = stX + 7;
        const xMax = stX + stW - 7;
        for (let k = 0; k < n; k++) {
          const px = n === 1 ? cx : xMin + (k * (xMax - xMin)) / (n - 1);
          out.push(`<circle cx="${px.toFixed(1)}" cy="${yPos.toFixed(1)}" r="${rPx}" fill="${fillCol}" stroke="#ffffff" stroke-width="1"/>`);
        }
      };

      const topY = stY + 7;
      const botY = stY + stH - 7;
      drawBarRow(sec.topBar.n, topY, 4.4, pal.topBar);
      if (sec.extraTopBar) {
        drawBarRow(sec.extraTopBar.n, topY + 16, 4.6, pal.extraTop);
      }
      drawBarRow(sec.botBar.n, botY, 4.4, pal.botBar);
      if (sec.extraBotBar) {
        drawBarRow(sec.extraBotBar.n, botY - 16, 4.4, pal.extraBot);
      }

      // Width & Height dimensions
      out.push(_sdDimH(bx, bx + bwPx, by + bhPx + 18, `b = ${sec.bwMm}`, pal.dim, false, 9.5));
      out.push(`<line x1="${(bx - 16).toFixed(1)}" y1="${by}" x2="${(bx - 16).toFixed(1)}" y2="${by + bhPx}" stroke="${pal.dim}" stroke-width="1"/>`);
      out.push(`<line x1="${(bx - 20).toFixed(1)}" y1="${by}" x2="${(bx - 12).toFixed(1)}" y2="${by}" stroke="${pal.dim}" stroke-width="1"/>`);
      out.push(`<line x1="${(bx - 20).toFixed(1)}" y1="${by + bhPx}" x2="${(bx - 12).toFixed(1)}" y2="${by + bhPx}" stroke="${pal.dim}" stroke-width="1"/>`);
      out.push(`<text x="${(bx - 22).toFixed(1)}" y="${(by + bhPx / 2 + 3).toFixed(1)}" text-anchor="end" font-family="ui-monospace, Menlo, monospace" font-size="9.5" font-weight="700" fill="${pal.dim}">h=${sec.bhMm}</text>`);

      // Right-side callout text for this section
      const tx = bx + bwPx + 14;
      out.push(`<text x="${tx.toFixed(1)}" y="${(by + 16).toFixed(1)}" font-family="system-ui, sans-serif" font-size="9.5" font-weight="800" fill="${pal.topBar}">บน: ${sec.topBar.n}-${sec.topBar.dia}</text>`);
      if (sec.extraTopBar) {
        out.push(`<text x="${tx.toFixed(1)}" y="${(by + 33).toFixed(1)}" font-family="system-ui, sans-serif" font-size="9.5" font-weight="800" fill="${pal.extraTop}">เสริมบน: ${sec.extraTopBar.n}-${sec.extraTopBar.dia}</text>`);
      }
      out.push(`<text x="${tx.toFixed(1)}" y="${(by + bhPx / 2 + 4).toFixed(1)}" font-family="system-ui, sans-serif" font-size="9.5" font-weight="700" fill="${pal.stirrup}">ปลอก: ${_sdEsc(sec.stirLabel)}</text>`);
      out.push(`<text x="${tx.toFixed(1)}" y="${(by + bhPx / 2 + 18).toFixed(1)}" font-family="system-ui, sans-serif" font-size="8.8" font-weight="700" fill="${pal.stirrup}">ขอ 135°${sec.stirrup.needsInnerTie ? ' + ปลอกใน *' : ''}</text>`);
      if (sec.extraBotBar) {
        out.push(`<text x="${tx.toFixed(1)}" y="${(by + bhPx - 20).toFixed(1)}" font-family="system-ui, sans-serif" font-size="9.5" font-weight="800" fill="${pal.extraBot}">เสริมล่าง: ${sec.extraBotBar.n}-${sec.extraBotBar.dia}</text>`);
      }
      out.push(`<text x="${tx.toFixed(1)}" y="${(by + bhPx - 4).toFixed(1)}" font-family="system-ui, sans-serif" font-size="9.5" font-weight="800" fill="${pal.botBar}">ล่าง: ${sec.botBar.n}-${sec.botBar.dia}</text>`);
    });

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" style="width:100%;max-width:${W}px;height:auto;display:block;" class="block w-full h-auto">${out.join('\n')}</svg>`;
  }

  // ===========================================================================
  // 5) COMPOSITE SHEET SVGs FOR EXPORT / COPY / A3L (T-1 & T-2)
  // ===========================================================================
  function _sdDraftStampBanner(W, y, pal) {
    if (window.rcHideDraftStamp) return '';
    return `<rect x="10" y="${y}" width="${W - 20}" height="20" fill="${pal.stampBg}" stroke="${pal.stamp}" stroke-width="1"/>
      <text x="${W / 2}" y="${y + 13.5}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="10.2" font-weight="800" fill="${pal.stamp}">NOT FOR ISSUE — แบบช่วยออกแบบ ห้ามใช้ก่อสร้างจนกว่าวิศวกรจะลงนาม</text>`;
  }

  function buildShopDrawingT1Svg(shopData, styleMode = 'bw') {
    const pal = _sdPalette(styleMode);
    const elevSvg = renderBeamElevationSVG(shopData, styleMode);
    const expSvg = renderBeamExplodedBarsSVG(shopData, styleMode);
    const getVbH = (s, defH) => {
      const m = s.match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/i);
      return m ? Number(m[2]) : defH;
    };
    const stripRoot = (s) => s.replace(/^<svg\b[^>]*>/i, '').replace(/<\/svg>\s*$/i, '');
    const elevH = getVbH(elevSvg, 315);
    const expH = getVbH(expSvg, 280);
    const W = 1140;
    const hdrH = 44;
    const stampH = window.rcHideDraftStamp ? 0 : 24;
    const H = hdrH + elevH + expH + 22 + stampH;

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>
      <rect x="4" y="4" width="${W - 8}" height="${H - 8}" fill="#ffffff" stroke="#0f172a" stroke-width="2" rx="4"/>
      <rect x="4" y="4" width="${W - 8}" height="${hdrH}" fill="${pal.bw ? '#f8fafc' : '#0f172a'}"/>
      <text x="18" y="25" font-family="system-ui, sans-serif" font-size="15" font-weight="800" fill="${pal.bw ? '#0f172a' : '#ffffff'}">T-1 แบบผูกเหล็กคานต่อเนื่อง &amp; คลี่เหล็กทีละเส้น — ${_sdEsc(shopData.lineTitle)}</text>
      <text x="18" y="41" font-family="ui-monospace, Menlo, monospace" font-size="10.5" fill="${pal.bw ? '#475569' : '#cbd5e1'}">${_sdEsc(shopData.floorLabel)} | สต็อกเหล็ก ${shopData.stockLenM.toFixed(0)} ม. | f'c=${shopData.fcKsc} ksc, fy=${shopData.fyKsc} ksc | น้ำหนักสุทธิ ${shopData.totalWeightKg.toFixed(2)} กก. (ไม่รวมเผื่อเศษ)</text>
      <svg x="10" y="${hdrH + 8}" width="1120" height="${elevH}" viewBox="0 0 1120 ${elevH}">${stripRoot(elevSvg)}</svg>
      <line x1="16" y1="${hdrH + elevH + 10}" x2="${W - 16}" y2="${hdrH + elevH + 10}" stroke="#94a3b8" stroke-width="1.2"/>
      <svg x="10" y="${hdrH + elevH + 14}" width="1120" height="${expH}" viewBox="0 0 1120 ${expH}">${stripRoot(expSvg)}</svg>
      ${_sdDraftStampBanner(W, H - 26, pal)}
    </svg>`;
  }

  // Phase 8: Model-driven "ต้องตรวจ" anchorage / embedment check helper
  function _sdComputeEmbedmentChecks(shopData) {
    const items = [];
    const spans = (shopData && Array.isArray(shopData.spans)) ? shopData.spans : [];
    const covMm = Number(shopData && shopData.coverMm) || 30;
    const fc = Number(shopData && shopData.fcKsc) || 240;
    const fy = Number(shopData && shopData.fyKsc) || 4000;

    if (spans.length > 0) {
      const first = spans[0];
      const last = spans[spans.length - 1];
      const reqLdhL = _sdCalcLdhMm(first.topBar ? first.topBar.mm : 16, fc, fy);
      const availL = Math.max(80, Math.round((first.supLeft && first.supLeft.wMm ? first.supLeft.wMm : 250) - covMm - 20));
      items.push({
        code: 'EMB-L',
        severity: availL >= reqLdhL ? 'OK' : 'FAIL',
        title: `ระยะฝังหัวคานซ้าย (${first.supLeft ? first.supLeft.label : 'Start'})`,
        detail: `มี ${availL} มม. เทียบเกณฑ์ l_dh = ${reqLdhL} มม.${availL < reqLdhL ? ' — ต้องตรวจ / เพิ่มขนาดเสาหรือลดขนาดเหล็ก *' : ''}`,
        availMm: availL,
        requiredMm: reqLdhL,
        needsStar: availL < reqLdhL
      });
      const reqLdhR = _sdCalcLdhMm(last.topBar ? last.topBar.mm : 16, fc, fy);
      const availR = Math.max(80, Math.round((last.supRight && last.supRight.wMm ? last.supRight.wMm : 250) - covMm - 20));
      items.push({
        code: 'EMB-R',
        severity: availR >= reqLdhR ? 'OK' : 'FAIL',
        title: `ระยะฝังหัวคานขวา (${last.supRight ? last.supRight.label : 'End'})`,
        detail: `มี ${availR} มม. เทียบเกณฑ์ l_dh = ${reqLdhR} มม.${availR < reqLdhR ? ' — ต้องตรวจ / เพิ่มขนาดเสาหรือลดขนาดเหล็ก *' : ''}`,
        availMm: availR,
        requiredMm: reqLdhR,
        needsStar: availR < reqLdhR
      });
    }

    for (let i = 0; i < spans.length - 1; i++) {
      const a = spans[i], b = spans[i + 1];
      const dH = Math.abs((a.bhMm || 0) - (b.bhMm || 0));
      const dEl = Math.abs((a.elevOffsetM || 0) - (b.elevOffsetM || 0));
      if (dH >= 20 || dEl >= 0.02) {
        items.push({
          code: `STEP-${i + 1}`,
          severity: 'WARN',
          title: `เปลี่ยนระดับ/ความลึก (${a.tag} → ${b.tag})`,
          detail: `Δh = ${dH} มม., ΔElev = ${(dEl * 1000).toFixed(0)} มม. — ต้องตรวจจุดบาก/ทาบเหล็ก *`,
          availMm: dH,
          requiredMm: 0,
          needsStar: true
        });
      }
    }

    if (shopData && shopData.anyNeedsConfirm) {
      items.push({
        code: 'SPL-CHK',
        severity: 'WARN',
        title: 'จุดทาบเหล็ก/ปลอกใน (*)',
        detail: 'มีรายการเหล็กทาบเกิน 50% หรือปลอก 4 ขา — รอวิศวกรยืนยันก่อนก่อสร้าง *',
        availMm: 0,
        requiredMm: 0,
        needsStar: true
      });
    }

    const mustCheckCount = items.filter(it => it.severity !== 'OK').length;
    return { items, hasIssue: mustCheckCount > 0, mustCheckCount };
  }

  // Phase 8: Compact ISO 3D wireframe beam reference for overflow (-T01) schedule sheets
  function _sdRenderCompactIsoRefSvg(shopData, x, y, w, h, pal) {
    const spans = (shopData && Array.isArray(shopData.spans) && shopData.spans.length > 0) ? shopData.spans : [];
    if (spans.length === 0) return '';
    const totMm = Math.max(1000, spans.reduce((a, s) => a + (s.ccLenMm || 4000), 0));
    const maxBh = Math.max(300, ...spans.map(s => s.bhMm || 500));
    const scaleX = (w - 58) / totMm;
    const scaleZ = Math.min(28, h * 0.36) / maxBh;
    const baseY = y + h * 0.56;
    const parts = [
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="#f8fafc" stroke="#0f172a" stroke-width="1"/>`,
      `<text x="${x + 8}" y="${y + 13}" font-family="ui-monospace, Menlo, monospace" font-size="8.2" font-weight="800" fill="${pal.text}">ISO 3D REF (${spans.length} ช่วง)</text>`
    ];
    let accMm = 0;
    const dxIso = 14, dyIso = -9;
    spans.forEach(sp => {
      const sx = x + 18 + accMm * scaleX;
      const sw = Math.max(18, (sp.ccLenMm || 4000) * scaleX);
      const sh = Math.max(10, (sp.bhMm || 500) * scaleZ);
      const elOff = -Math.round((sp.elevOffsetM || 0) * 18);
      const yT = baseY - sh * 0.5 + elOff;
      parts.push(`<rect x="${sx.toFixed(1)}" y="${yT.toFixed(1)}" width="${sw.toFixed(1)}" height="${sh.toFixed(1)}" fill="${pal.bw ? '#e2e8f0' : '#dbeafe'}" stroke="#0f172a" stroke-width="0.9"/>`);
      parts.push(`<polygon points="${sx.toFixed(1)},${yT.toFixed(1)} ${(sx + dxIso).toFixed(1)},${(yT + dyIso).toFixed(1)} ${(sx + sw + dxIso).toFixed(1)},${(yT + dyIso).toFixed(1)} ${(sx + sw).toFixed(1)},${yT.toFixed(1)}" fill="${pal.bw ? '#f1f5f9' : '#bfdbfe'}" stroke="#0f172a" stroke-width="0.8"/>`);
      parts.push(`<text x="${(sx + sw / 2).toFixed(1)}" y="${(yT + sh + 10).toFixed(1)}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="7.2" font-weight="700" fill="${pal.subText}">${_sdEsc(sp.tag)}</text>`);
      accMm += (sp.ccLenMm || 4000);
    });
    return parts.join('\n');
  }

  // Phase 8: Overflow Schedule Page (-T01 style) with compact ISO 3D reference + "ต้องตรวจ" box
  function buildShopDrawingOverflowSvg(shopData, pageItems, pageNum = 1, totalPages = 1, styleMode = 'bw') {
    const pal = _sdPalette(styleMode);
    const items = Array.isArray(pageItems) ? pageItems : [];
    const emb = _sdComputeEmbedmentChecks(shopData);
    const W = 1140;
    const rowH = 24;
    const tblTop = 148;
    const tblH = 28 + Math.max(1, items.length) * rowH;
    const chkH = 26 + Math.max(1, emb.items.length) * 16 + 8;
    const stampH = window.rcHideDraftStamp ? 0 : 26;
    const H = tblTop + tblH + 14 + chkH + 16 + stampH;

    const cols = [
      { x: 16,  w: 66,  align: 'middle', label: 'เบอร์' },
      { x: 82,  w: 128, align: 'start',  label: 'ชนิด' },
      { x: 210, w: 68,  align: 'middle', label: 'ขนาด' },
      { x: 278, w: 66,  align: 'end',    label: 'จำนวน' },
      { x: 344, w: 84,  align: 'end',    label: 'ยาวตัด (ม.)' },
      { x: 428, w: 88,  align: 'end',    label: 'รวม (ม.)' },
      { x: 516, w: 94,  align: 'end',    label: 'น้ำหนัก (กก.)' },
      { x: 610, w: 514, align: 'start',  label: 'รูปเหล็ก / รายละเอียด (หน่วย: มม.)' }
    ];
    const parts = [];
    parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>`);
    parts.push(`<rect x="4" y="4" width="${W - 8}" height="${H - 8}" fill="#ffffff" stroke="#0f172a" stroke-width="2" rx="4"/>`);
    parts.push(`<rect x="4" y="4" width="${W - 8}" height="44" fill="${pal.bw ? '#f8fafc' : '#0f172a'}"/>`);
    parts.push(`<text x="18" y="25" font-family="system-ui, sans-serif" font-size="14.5" font-weight="800" fill="${pal.bw ? '#0f172a' : '#ffffff'}">T-2-T${String(pageNum).padStart(2, '0')} ตารางรายการเหล็กต่อเนื่อง (Overflow ${pageNum}/${totalPages}) — ${_sdEsc(shopData.lineTitle)}</text>`);
    parts.push(`<text x="18" y="41" font-family="ui-monospace, Menlo, monospace" font-size="10.2" fill="${pal.bw ? '#475569' : '#cbd5e1'}">${_sdEsc(shopData.floorLabel)} | สต็อก ${shopData.stockLenM.toFixed(0)} ม. | ปลอกขอ 135° | f'c=${shopData.fcKsc}, fy=${shopData.fyKsc} ksc</text>`);

    // Compact ISO 3D reference card
    parts.push(_sdRenderCompactIsoRefSvg(shopData, 796, 56, 328, 76, pal));
    parts.push(`<text x="18" y="76" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="${pal.text}">หน้าต่อเนื่องสำหรับตารางเหล็กหนาแน่น (ป้องกันการทับเส้นบอกระยะ/กรอบแบบ)</text>`);
    parts.push(`<text x="18" y="96" font-family="ui-monospace, Menlo, monospace" font-size="10" fill="${pal.subText}">จำนวนรายการในหน้านี้: ${items.length} รายการ | รวมทั้งแนว: ${(shopData.bbs || []).length} รายการ (${shopData.totalWeightKg.toFixed(2)} กก. สุทธิ)</text>`);

    // Table Header
    parts.push(`<rect x="16" y="${tblTop}" width="1108" height="26" fill="${pal.bw ? '#e2e8f0' : '#0f172a'}" stroke="#0f172a" stroke-width="1.2"/>`);
    cols.forEach(c => {
      const tx = c.align === 'middle' ? (c.x + c.w / 2) : (c.align === 'end' ? (c.x + c.w - 8) : (c.x + 8));
      parts.push(`<text x="${tx.toFixed(1)}" y="${tblTop + 17}" text-anchor="${c.align}" font-family="system-ui, sans-serif" font-size="10.5" font-weight="800" fill="${pal.bw ? '#0f172a' : '#ffffff'}">${_sdEsc(c.label)}</text>`);
    });
    items.forEach((it, idx) => {
      const ry = tblTop + 26 + idx * rowH;
      parts.push(`<rect x="16" y="${ry}" width="1108" height="${rowH}" fill="${idx % 2 === 1 ? '#f8fafc' : '#ffffff'}" stroke="#cbd5e1" stroke-width="0.8"/>`);
      const vals = [`${it.circleMark} ${it.mark}`, it.role, it.dia, String(it.qty), it.cutLenM.toFixed(2), it.totalLenM.toFixed(2), it.weightKg.toFixed(2), it.shapeText + (it.needsConfirm ? '  *' : '')];
      vals.forEach((v, ci) => {
        const c = cols[ci];
        const tx = c.align === 'middle' ? (c.x + c.w / 2) : (c.align === 'end' ? (c.x + c.w - 8) : (c.x + 8));
        parts.push(`<text x="${tx.toFixed(1)}" y="${ry + 16}" text-anchor="${c.align}" font-family="${(ci === 0 || (ci >= 2 && ci <= 6)) ? 'ui-monospace, Menlo, monospace' : 'system-ui, sans-serif'}" font-size="10" font-weight="${ci === 0 || ci === 6 ? '800' : '600'}" fill="${pal.text}">${_sdEsc(v)}</text>`);
      });
    });

    // "ต้องตรวจ" Embedment / Anchorage Callout Box
    const chkY = tblTop + tblH + 10;
    const chkFill = emb.hasIssue ? (pal.bw ? '#f1f5f9' : '#fffbeb') : (pal.bw ? '#f8fafc' : '#ecfdf5');
    const chkStroke = emb.hasIssue ? (pal.bw ? '#0f172a' : '#d97706') : (pal.bw ? '#0f172a' : '#059669');
    parts.push(`<rect x="16" y="${chkY}" width="1108" height="${chkH}" rx="4" fill="${chkFill}" stroke="${chkStroke}" stroke-width="1.2"/>`);
    parts.push(`<text x="26" y="${chkY + 17}" font-family="system-ui, sans-serif" font-size="10.5" font-weight="800" fill="${chkStroke}">${emb.hasIssue ? '⚠ ต้องตรวจ (Anchorage / Embedment Check) *' : '✓ ตรวจสอบระยะฝัง/ยึดรั้ง (ผ่านเกณฑ์เบื้องต้น)'}</text>`);
    emb.items.forEach((ci, idx) => {
      parts.push(`<text x="30" y="${chkY + 34 + idx * 16}" font-family="ui-monospace, Menlo, monospace" font-size="9.2" font-weight="${ci.needsStar ? '800' : '600'}" fill="${pal.text}">[${ci.severity}] ${ci.code} — ${_sdEsc(ci.title)}: ${_sdEsc(ci.detail)}</text>`);
    });

    parts.push(_sdDraftStampBanner(W, H - 28, pal));
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${parts.join('\n')}</svg>`;
  }

  function buildShopDrawingT2Svg(shopData, styleMode = 'bw') {
    const pal = _sdPalette(styleMode);
    const secSvg = renderBeamSectionsSVG(shopData, styleMode);
    const stripRoot = (s) => s.replace(/^<svg\b[^>]*>/i, '').replace(/<\/svg>\s*$/i, '');
    const secH = 310;
    const bbs = shopData.bbs || [];
    const rowH = 24;
    const tblTop = 44 + secH + 28;
    const tblH = 28 + (bbs.length + 1) * rowH + 16;
    const lapRows = _sdBuildLapRefRows(shopData.fcKsc, shopData.fyKsc);
    const lapBoxH = 66;
    const stampH = window.rcHideDraftStamp ? 0 : 26;
    const W = 1140;
    const H = tblTop + tblH + 14 + lapBoxH + 14 + stampH;

    // Build crisp SVG vector BBS table
    const cols = [
      { x: 16,  w: 66,  align: 'middle', label: 'เบอร์' },
      { x: 82,  w: 128, align: 'start',  label: 'ชนิด' },
      { x: 210, w: 68,  align: 'middle', label: 'ขนาด' },
      { x: 278, w: 66,  align: 'end',    label: 'จำนวน' },
      { x: 344, w: 84,  align: 'end',    label: 'ยาวตัด (ม.)' },
      { x: 428, w: 88,  align: 'end',    label: 'รวม (ม.)' },
      { x: 516, w: 94,  align: 'end',    label: 'น้ำหนัก (กก.)' },
      { x: 610, w: 514, align: 'start',  label: 'รูปเหล็ก / รายละเอียด (หน่วย: มม.)' }
    ];
    const tblParts = [];
    tblParts.push(`<text x="16" y="${tblTop - 8}" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="${pal.text}">2) ตารางรายการดัดเหล็ก (BAR BENDING SCHEDULE — BBS) • รวมสุทธิ ${shopData.totalWeightKg.toFixed(2)} กก. (ไม่รวมเผื่อเศษ)</text>`);
    tblParts.push(`<rect x="16" y="${tblTop}" width="1108" height="26" fill="${pal.bw ? '#e2e8f0' : '#0f172a'}" stroke="#0f172a" stroke-width="1.2"/>`);
    cols.forEach(c => {
      const tx = c.align === 'middle' ? (c.x + c.w / 2) : (c.align === 'end' ? (c.x + c.w - 8) : (c.x + 8));
      tblParts.push(`<text x="${tx.toFixed(1)}" y="${tblTop + 17}" text-anchor="${c.align}" font-family="system-ui, sans-serif" font-size="10.5" font-weight="800" fill="${pal.bw ? '#0f172a' : '#ffffff'}">${_sdEsc(c.label)}</text>`);
    });

    bbs.forEach((it, idx) => {
      const ry = tblTop + 26 + idx * rowH;
      const bg = idx % 2 === 1 ? '#f8fafc' : '#ffffff';
      tblParts.push(`<rect x="16" y="${ry}" width="1108" height="${rowH}" fill="${bg}" stroke="#cbd5e1" stroke-width="0.8"/>`);
      const vals = [
        `${it.circleMark} ${it.mark}`,
        it.role,
        it.dia,
        String(it.qty),
        it.cutLenM.toFixed(2),
        it.totalLenM.toFixed(2),
        it.weightKg.toFixed(2),
        it.shapeText + (it.needsConfirm ? '  *' : '')
      ];
      vals.forEach((v, ci) => {
        const c = cols[ci];
        const tx = c.align === 'middle' ? (c.x + c.w / 2) : (c.align === 'end' ? (c.x + c.w - 8) : (c.x + 8));
        const font = (ci === 0 || ci >= 2 && ci <= 6) ? 'ui-monospace, Menlo, monospace' : 'system-ui, sans-serif';
        tblParts.push(`<text x="${tx.toFixed(1)}" y="${ry + 16}" text-anchor="${c.align}" font-family="${font}" font-size="10.2" font-weight="${ci === 0 || ci === 6 ? '800' : '600'}" fill="${pal.text}">${_sdEsc(v)}</text>`);
      });
    });

    // Total Row
    const totY = tblTop + 26 + bbs.length * rowH;
    tblParts.push(`<rect x="16" y="${totY}" width="1108" height="${rowH + 2}" fill="${pal.bw ? '#e2e8f0' : '#eff6ff'}" stroke="#0f172a" stroke-width="1.3"/>`);
    tblParts.push(`<text x="24" y="${totY + 17}" font-family="system-ui, sans-serif" font-size="11" font-weight="800" fill="${pal.text}">รวมน้ำหนักเหล็กสุทธิ (ไม่รวมเผื่อเศษ)</text>`);
    tblParts.push(`<text x="${(428 + 88 - 8).toFixed(1)}" y="${totY + 17}" text-anchor="end" font-family="ui-monospace, Menlo, monospace" font-size="11" font-weight="800" fill="${pal.text}">${shopData.totalLenAllM.toFixed(2)} ม.</text>`);
    tblParts.push(`<text x="${(516 + 94 - 8).toFixed(1)}" y="${totY + 17}" text-anchor="end" font-family="ui-monospace, Menlo, monospace" font-size="11.5" font-weight="900" fill="${pal.bw ? '#0f172a' : '#1d4ed8'}">${shopData.totalWeightKg.toFixed(2)} กก.</text>`);
    tblParts.push(`<text x="618" y="${totY + 17}" font-family="system-ui, sans-serif" font-size="9.5" font-weight="700" fill="${pal.subText}">ปลอกทั้งหมดใช้ขอ 135°${shopData.anyNeedsConfirm ? ' • * รอวิศวกรยืนยัน' : ''}</text>`);

    // Compact Lap-Length Reference Box (มยผ. vs ACI 318 Class B) + Model-Driven "ต้องตรวจ" Box
    const emb = _sdComputeEmbedmentChecks(shopData);
    const embBoxH = 24 + Math.max(1, emb.items.length) * 15 + 8;
    const lapY = tblTop + tblH + 8;
    const lapParts = [];
    lapParts.push(`<rect x="16" y="${lapY}" width="1108" height="${lapBoxH}" rx="4" fill="${pal.bw ? '#f8fafc' : '#f1f5f9'}" stroke="#0f172a" stroke-width="1"/>`);
    lapParts.push(`<text x="26" y="${lapY + 17}" font-family="system-ui, sans-serif" font-size="10.2" font-weight="800" fill="${pal.text}">3) อ้างอิงระยะทาบเหล็กข้ออ้อย (มยผ. vs ACI 318 Class B — f'c=${shopData.fcKsc}, fy=${shopData.fyKsc} ksc) * รอวิศวกรยืนยัน</text>`);
    lapParts.push(`<text x="26" y="${lapY + 34}" font-family="ui-monospace, Menlo, monospace" font-size="9.4" font-weight="700" fill="${pal.subText}">ขนาด | ACI Class B (1.3·ld) | มยผ. 40db (ทั่วไป) | มยผ. 50db (เหล็กบน/ทาบ&gt;50%)</text>`);
    const lapSummary = lapRows.map(r => `${r.dia}: ${r.aciClassBMm} / ${r.dpt40Mm} / ${r.dpt50Mm} มม.`).join('   |   ');
    lapParts.push(`<text x="26" y="${lapY + 52}" font-family="ui-monospace, Menlo, monospace" font-size="9.6" font-weight="800" fill="${pal.text}">${_sdEsc(lapSummary)}</text>`);

    const embY = lapY + lapBoxH + 8;
    const embFill = emb.hasIssue ? (pal.bw ? '#f1f5f9' : '#fffbeb') : (pal.bw ? '#f8fafc' : '#ecfdf5');
    const embStroke = emb.hasIssue ? (pal.bw ? '#0f172a' : '#d97706') : (pal.bw ? '#0f172a' : '#059669');
    lapParts.push(`<rect x="16" y="${embY}" width="1108" height="${embBoxH}" rx="4" fill="${embFill}" stroke="${embStroke}" stroke-width="1.2"/>`);
    lapParts.push(`<text x="26" y="${embY + 16}" font-family="system-ui, sans-serif" font-size="10.2" font-weight="800" fill="${embStroke}">${emb.hasIssue ? '4) ⚠ ต้องตรวจ (ระยะฝัง / Anchorage Check) *' : '4) ✓ ตรวจสอบระยะฝัง/ยึดรั้ง (ผ่านเกณฑ์เบื้องต้น)'}</text>`);
    emb.items.forEach((ci, idx) => {
      lapParts.push(`<text x="30" y="${embY + 32 + idx * 15}" font-family="ui-monospace, Menlo, monospace" font-size="9.1" font-weight="${ci.needsStar ? '800' : '600'}" fill="${pal.text}">[${ci.severity}] ${ci.code} — ${_sdEsc(ci.title)}: ${_sdEsc(ci.detail)}</text>`);
    });
    const H2 = embY + embBoxH + 14 + stampH;

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H2}" width="${W}" height="${H2}">
      <rect x="0" y="0" width="${W}" height="${H2}" fill="#ffffff"/>
      <rect x="4" y="4" width="${W - 8}" height="${H2 - 8}" fill="#ffffff" stroke="#0f172a" stroke-width="2" rx="4"/>
      <rect x="4" y="4" width="${W - 8}" height="44" fill="${pal.bw ? '#f8fafc' : '#0f172a'}"/>
      <text x="18" y="25" font-family="system-ui, sans-serif" font-size="15" font-weight="800" fill="${pal.bw ? '#0f172a' : '#ffffff'}">T-2 รูปตัดหน้าตัดคาน &amp; ตารางรายการเหล็ก (BBS) — ${_sdEsc(shopData.lineTitle)}</text>
      <text x="18" y="41" font-family="ui-monospace, Menlo, monospace" font-size="10.5" fill="${pal.bw ? '#475569' : '#cbd5e1'}">${_sdEsc(shopData.floorLabel)} | สต็อก ${shopData.stockLenM.toFixed(0)} ม. | f'c=${shopData.fcKsc} ksc, fy=${shopData.fyKsc} ksc</text>
      <svg x="10" y="54" width="1120" height="${secH}" viewBox="0 0 1120 ${secH}">${stripRoot(secSvg)}</svg>
      ${tblParts.join('\n')}
      ${lapParts.join('\n')}
      ${_sdDraftStampBanner(W, H2 - 28, pal)}
    </svg>`;
  }

  // ===========================================================================
  // 6) MODAL CONTROLLER (#sd-modal) & SHEET LAYOUT / COPY / EXPORT ACTIONS
  // ===========================================================================
  const sdState = {
    floor: 1,
    lineKey: '',
    stockLenM: 10.0,
    styleMode: 'bw',
    activeTab: 't1',
    shopData: null,
    toastTimer: null
  };

  function _sdPopulateFloorSelect() {
    const sel = document.getElementById('sd-floor-select');
    if (!sel) return;
    const floorsSet = new Set([0, 1]);
    if (typeof LEVEL_Z !== 'undefined' && Array.isArray(LEVEL_Z)) {
      LEVEL_Z.forEach((_, idx) => floorsSet.add(idx));
    }
    if (typeof beams !== 'undefined' && Array.isArray(beams)) {
      beams.forEach(b => floorsSet.add(Number(b.floor)));
    }
    const floors = [...floorsSet].sort((a, b) => a - b);
    // Default to active currentFloor if it has beams, else first floor that has beams
    if (typeof beams !== 'undefined' && Array.isArray(beams) && !beams.some(b => Number(b.floor) === sdState.floor)) {
      const curFl = (typeof currentFloor !== 'undefined') ? Number(currentFloor) : 0;
      if (beams.some(b => Number(b.floor) === curFl)) {
        sdState.floor = curFl;
      } else {
        const withBeams = floors.find(f => beams.some(b => Number(b.floor) === f));
        if (withBeams !== undefined) sdState.floor = withBeams;
      }
    }
    sel.innerHTML = floors.map(f => {
      const cnt = (typeof beams !== 'undefined' && Array.isArray(beams)) ? beams.filter(b => Number(b.floor) === f).length : 0;
      return `<option value="${f}" ${f === sdState.floor ? 'selected' : ''}>${_sdEsc(_sdFloorName(f))} (${cnt} คาน)</option>`;
    }).join('');
  }

  function _sdPopulateLineSelect() {
    const sel = document.getElementById('sd-line-select');
    if (!sel) return;
    const lines = listContinuousBeamLines(sdState.floor);
    if (!lines.some(l => l.key === sdState.lineKey)) {
      sdState.lineKey = lines[0] ? lines[0].key : '';
    }
    sel.innerHTML = lines.map(l =>
      `<option value="${_sdEsc(l.key)}" ${l.key === sdState.lineKey ? 'selected' : ''}>${_sdEsc(l.label)}</option>`
    ).join('');
  }

  function sdRenderModal() {
    const modal = document.getElementById('sd-modal');
    if (!modal) return;
    _sdPopulateFloorSelect();
    _sdPopulateLineSelect();

    const stockSel = document.getElementById('sd-stock-select');
    if (stockSel) stockSel.value = String(sdState.stockLenM);
    const hideCb = document.getElementById('sd-hide-draft-stamp');
    if (hideCb) hideCb.checked = !!window.rcHideDraftStamp;

    // Style mode toggle buttons
    const btnBw = document.getElementById('sd-btn-bw');
    const btnCol = document.getElementById('sd-btn-color');
    if (btnBw && btnCol) {
      const isBw = sdState.styleMode === 'bw';
      btnBw.className = isBw
        ? 'px-2.5 py-1 rounded-md text-xs font-bold bg-white text-slate-950 shadow-sm'
        : 'px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-800 text-slate-300 hover:text-white';
      btnCol.className = !isBw
        ? 'px-2.5 py-1 rounded-md text-xs font-bold bg-sky-500 text-slate-950 shadow-sm'
        : 'px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-800 text-slate-300 hover:text-white';
    }

    // Tab buttons
    const tabT1 = document.getElementById('sd-tab-t1');
    const tabT2 = document.getElementById('sd-tab-t2');
    const paneT1 = document.getElementById('sd-pane-t1');
    const paneT2 = document.getElementById('sd-pane-t2');
    if (tabT1 && tabT2 && paneT1 && paneT2) {
      const isT1 = sdState.activeTab === 't1';
      tabT1.className = isT1
        ? 'px-3 py-1.5 rounded-lg text-xs font-black bg-blue-600 text-white shadow'
        : 'px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-800 text-slate-300 hover:text-white';
      tabT2.className = !isT1
        ? 'px-3 py-1.5 rounded-lg text-xs font-black bg-blue-600 text-white shadow'
        : 'px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-800 text-slate-300 hover:text-white';
      paneT1.classList.toggle('hidden', !isT1);
      paneT2.classList.toggle('hidden', isT1);
    }

    const shopData = generateBeamShopDrawing(sdState.floor, sdState.lineKey, {
      stockLenM: sdState.stockLenM,
      coverMm: 30,
      hookExtraMm: 150
    });
    sdState.shopData = shopData;

    // Summary KPI strip
    const kpiBar = document.getElementById('sd-kpi-bar');
    if (kpiBar) {
      const sampleBadge = shopData.isSample
        ? `<span class="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold text-[10px]">ตัวอย่าง (ชั้นนี้ยังไม่มีคาน)</span>`
        : '';
      const stampBadge = !window.rcHideDraftStamp
        ? `<span class="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 font-mono font-bold text-[10px]">NOT FOR ISSUE</span>`
        : '';
      kpiBar.innerHTML = `
        <div class="flex items-center justify-between gap-2 flex-wrap text-xs">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="font-black text-white sd-kpi-title">${_sdEsc(shopData.lineTitle)}</span>
            <span class="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-sky-300 sd-kpi-chip">${shopData.spans.length} ช่วง • ${(shopData.totalCcMm / 1000).toFixed(2)} ม.</span>
            <span class="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-emerald-300 sd-kpi-chip">สต็อก ${shopData.stockLenM.toFixed(0)} ม. • ปลอกขอ 135°</span>
            ${sampleBadge}${stampBadge}
          </div>
          <div class="font-mono text-xs font-black text-amber-300 sd-kpi-weight">
            น้ำหนักสุทธิ: ${shopData.totalWeightKg.toFixed(2)} กก. <span class="font-normal text-[10.5px] opacity-80">(ไม่รวมเผื่อเศษ)</span>
          </div>
        </div>`;
    }

    // Render T-1 Elevation + Exploded Bars
    const elevWrap = document.getElementById('sd-elev-wrap');
    if (elevWrap) elevWrap.innerHTML = renderBeamElevationSVG(shopData, sdState.styleMode);
    const expWrap = document.getElementById('sd-exploded-wrap');
    if (expWrap) expWrap.innerHTML = renderBeamExplodedBarsSVG(shopData, sdState.styleMode);

    // Render T-2 Sections + Interactive HTML BBS Table
    const secWrap = document.getElementById('sd-sections-wrap');
    if (secWrap) secWrap.innerHTML = renderBeamSectionsSVG(shopData, sdState.styleMode);

    const bbsWrap = document.getElementById('sd-bbs-wrap');
    if (bbsWrap) {
      const rowsHtml = shopData.bbs.map(it => `
        <tr class="border-b border-slate-700/60 hover:bg-slate-800/40 sd-bbs-row">
          <td class="px-2.5 py-1.5 font-mono font-black text-sky-300 text-center whitespace-nowrap sd-bbs-mark">${_sdEsc(it.circleMark)} ${_sdEsc(it.mark)}</td>
          <td class="px-2.5 py-1.5 font-semibold whitespace-nowrap">${_sdEsc(it.role)}</td>
          <td class="px-2.5 py-1.5 font-mono font-bold text-center whitespace-nowrap">${_sdEsc(it.dia)}</td>
          <td class="px-2.5 py-1.5 font-mono text-right">${it.qty}</td>
          <td class="px-2.5 py-1.5 font-mono text-right font-bold">${it.cutLenM.toFixed(2)}</td>
          <td class="px-2.5 py-1.5 font-mono text-right">${it.totalLenM.toFixed(2)}</td>
          <td class="px-2.5 py-1.5 font-mono text-right font-bold text-amber-300 sd-bbs-wt">${it.weightKg.toFixed(2)}</td>
          <td class="px-2.5 py-1.5 font-mono text-[11px] whitespace-nowrap">${_sdEsc(it.shapeText)}${it.needsConfirm ? ' <span class="text-amber-400 font-black" title="รอวิศวกรยืนยัน">*</span>' : ''}</td>
        </tr>`).join('');

      bbsWrap.innerHTML = `
        <div class="flex items-center justify-between gap-2 flex-wrap mb-2">
          <div class="text-xs font-black text-slate-200 sd-bbs-heading">📋 ตารางรายการดัดเหล็ก (Bar Bending Schedule — BBS)</div>
          <div class="text-[11px] font-mono text-slate-400 sd-bbs-sub">หน่วยความยาวตัด: เมตร (ม.) • หน่วยรูปเหล็ก: มิลลิเมตร (มม.) • ปลอกขอ 135°</div>
        </div>
        <div class="overflow-x-auto rounded-xl border border-slate-700 sd-bbs-card">
          <table class="w-full text-xs text-left border-collapse">
            <thead class="bg-slate-800 text-slate-200 font-bold text-[11px] sd-bbs-thead">
              <tr>
                <th class="px-2.5 py-2 text-center">เบอร์</th>
                <th class="px-2.5 py-2">ชนิด</th>
                <th class="px-2.5 py-2 text-center">ขนาด</th>
                <th class="px-2.5 py-2 text-right">จำนวน</th>
                <th class="px-2.5 py-2 text-right">ยาวตัด (ม.)</th>
                <th class="px-2.5 py-2 text-right">รวม (ม.)</th>
                <th class="px-2.5 py-2 text-right">หนัก (กก.)</th>
                <th class="px-2.5 py-2">รูปเหล็ก (มม.)</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
            <tfoot class="bg-slate-800/90 font-black text-white sd-bbs-tfoot">
              <tr>
                <td colspan="5" class="px-2.5 py-2">รวมน้ำหนักเหล็กสุทธิ (ไม่รวมเผื่อเศษ)</td>
                <td class="px-2.5 py-2 font-mono text-right">${shopData.totalLenAllM.toFixed(2)} ม.</td>
                <td class="px-2.5 py-2 font-mono text-right text-amber-300 sd-bbs-wt">${shopData.totalWeightKg.toFixed(2)} กก.</td>
                <td class="px-2.5 py-2 text-[10.5px] font-normal text-slate-300 sd-bbs-sub">ไม่รวมเผื่อตัด/เผื่อเศษ${shopData.anyNeedsConfirm ? ' • * รอวิศวกรยืนยัน' : ''}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <div class="mt-3 rounded-xl border border-slate-700 bg-slate-900/80 p-2.5 overflow-x-auto">
          <div class="flex items-center justify-between gap-2 flex-wrap mb-1.5">
            <span class="text-[11px] font-black text-slate-200">📏 อ้างอิงระยะทาบเหล็กข้ออ้อย (มยผ. vs ACI 318 Class B)</span>
            <span class="text-[10px] font-mono text-amber-300 font-bold">f'c=${shopData.fcKsc}, fy=${shopData.fyKsc} ksc • * รอวิศวกรยืนยัน</span>
          </div>
          <table class="w-full text-[11px] font-mono border-collapse text-center">
            <thead class="bg-slate-800 text-slate-300">
              <tr>
                <th class="px-2 py-1 text-left">ขนาด</th>
                <th class="px-2 py-1">ACI Class B (1.3·ld)</th>
                <th class="px-2 py-1">มยผ. 40db (ทั่วไป)</th>
                <th class="px-2 py-1">มยผ. 50db (เหล็กบน/ทาบ&gt;50%)</th>
              </tr>
            </thead>
            <tbody>
              ${_sdBuildLapRefRows(shopData.fcKsc, shopData.fyKsc).map(r => `
                <tr class="border-t border-slate-800 text-slate-200">
                  <td class="px-2 py-1 text-left font-bold text-sky-300">${_sdEsc(r.dia)}</td>
                  <td class="px-2 py-1 font-bold text-emerald-300">${r.aciClassBMm} มม.</td>
                  <td class="px-2 py-1">${r.dpt40Mm} มม.</td>
                  <td class="px-2 py-1">${r.dpt50Mm} มม.</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
        ${(() => {
          const emb = _sdComputeEmbedmentChecks(shopData);
          const boxCls = emb.hasIssue
            ? 'border-amber-500/60 bg-amber-950/35 text-amber-100'
            : 'border-emerald-500/60 bg-emerald-950/30 text-emerald-100';
          return `<div id="sd-emb-check-box" class="mt-3 rounded-xl border p-2.5 text-[11px] space-y-1 ${boxCls}">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <span class="font-black">${emb.hasIssue ? '⚠ ต้องตรวจ (Anchorage / Embedment Check) *' : '✓ ตรวจสอบระยะฝัง/ยึดรั้ง (ผ่านเกณฑ์เบื้องต้น)'}</span>
              <span class="font-mono text-[9.5px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 font-bold">NOT FOR ISSUE</span>
            </div>
            ${emb.items.map(ci => `<div class="font-mono text-[10px]"><b>[${ci.severity}] ${ci.code}</b> — ${_sdEsc(ci.title)}: ${_sdEsc(ci.detail)}</div>`).join('')}
          </div>`;
        })()}`;
    }
  }

  function sdShowToast(message, targetSheetIdx = null) {
    const box = document.getElementById('sd-toast');
    if (!box) return;
    const openBtn = targetSheetIdx !== null
      ? `<button type="button" onclick="sdOpenSheetLayoutAt(${targetSheetIdx})" class="ml-2 px-2.5 py-1 rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-[11px] shrink-0 transition">📐 เปิด Sheet Layout Studio</button>`
      : '';
    box.innerHTML = `
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <span class="text-xs font-bold text-emerald-200 sd-toast-msg">✓ ${_sdEsc(message)}</span>
        <div class="flex items-center gap-1.5">
          ${openBtn}
          <button type="button" onclick="document.getElementById('sd-toast').classList.add('hidden')" class="px-1.5 py-0.5 rounded text-slate-300 hover:text-white text-xs font-bold">✕</button>
        </div>
      </div>`;
    box.classList.remove('hidden');
    if (sdState.toastTimer) clearTimeout(sdState.toastTimer);
    sdState.toastTimer = setTimeout(() => {
      if (box) box.classList.add('hidden');
    }, 9000);
  }

  function sdOpenSheetLayoutAt(sheetIdx) {
    if (typeof slState !== 'undefined' && Array.isArray(slState.sheets) && slState.sheets[sheetIdx]) {
      slState.activeSheetIdx = sheetIdx;
    }
    closeBeamShopDrawingModal();
    if (typeof openSheetLayoutStudioModal === 'function') {
      openSheetLayoutStudioModal();
    }
  }

  function openBeamShopDrawingModal() {
    const modal = document.getElementById('sd-modal');
    if (!modal) return;
    if (typeof currentFloor !== 'undefined') sdState.floor = Number(currentFloor);
    modal.classList.remove('hidden');
    sdRenderModal();
  }

  function closeBeamShopDrawingModal() {
    const modal = document.getElementById('sd-modal');
    if (modal) modal.classList.add('hidden');
  }

  function sdOnFloorChange(val) {
    sdState.floor = Number(val) || 0;
    sdState.lineKey = '';
    sdRenderModal();
  }

  function sdOnLineChange(val) {
    sdState.lineKey = String(val || '');
    sdRenderModal();
  }

  function sdOnStockChange(val) {
    sdState.stockLenM = Math.max(4.0, Number(val) || 10.0);
    sdRenderModal();
  }

  function sdSetTab(tab) {
    sdState.activeTab = (tab === 't2') ? 't2' : 't1';
    sdRenderModal();
  }

  function sdSetStyleMode(mode) {
    sdState.styleMode = (mode === 'color') ? 'color' : 'bw';
    sdRenderModal();
  }

  function sdGetActiveSheetSvg() {
    const data = sdState.shopData || generateBeamShopDrawing(sdState.floor, sdState.lineKey, { stockLenM: sdState.stockLenM });
    return sdState.activeTab === 't2'
      ? buildShopDrawingT2Svg(data, sdState.styleMode)
      : buildShopDrawingT1Svg(data, sdState.styleMode);
  }

  function sdExportSVG() {
    const data = sdState.shopData;
    const svgMarkup = sdGetActiveSheetSvg();
    if (!svgMarkup || !data) return;
    const tabCode = sdState.activeTab === 't2' ? 'T2_BBS' : 'T1_Exploded';
    const safeTag = String(data.mainTag || 'B1').replace(/[^A-Za-z0-9_-]/g, '_');
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `RC_ShopDrawing_${tabCode}_${safeTag}_${sdState.styleMode}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    sdShowToast(`ส่งออกไฟล์ SVG (${tabCode}) เรียบร้อยแล้ว`);
  }

  async function sdCopyImage() {
    const data = sdState.shopData;
    const svgMarkup = sdGetActiveSheetSvg();
    if (!svgMarkup || !data) return;
    const tabCode = sdState.activeTab === 't2' ? 'T2_BBS' : 'T1_Exploded';
    const safeTag = String(data.mainTag || 'B1').replace(/[^A-Za-z0-9_-]/g, '_');
    const filename = `RC_ShopDrawing_${tabCode}_${safeTag}.png`;

    if (typeof svgMarkupToPngBlob === 'function' && typeof copyImageToClipboard === 'function') {
      try {
        const vbMatch = svgMarkup.match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/i);
        const wPx = vbMatch ? Math.round(Number(vbMatch[1]) * 1.5) : 1710;
        const hPx = vbMatch ? Math.round(Number(vbMatch[2]) * 1.5) : 1020;
        const blob = await svgMarkupToPngBlob(svgMarkup, wPx, hPx, '#ffffff');
        await copyImageToClipboard(blob, filename, `คัดลอกภาพแบบผูกเหล็ก (${tabCode}) ลงคลิปบอร์ดแล้ว`);
        sdShowToast(`คัดลอกภาพ ${tabCode} เป็น PNG แล้ว`);
        return;
      } catch (err) {
        console.warn('sdCopyImage fallback:', err);
      }
    }
    sdExportSVG();
  }

  function sdSendToA3L() {
    if (typeof slState === 'undefined' || !Array.isArray(slState.sheets) || !Array.isArray(slState.importedAssets)) {
      sdShowToast('ไม่พบ Sheet Layout Studio ในหน้านี้');
      return;
    }
    const data = sdState.shopData || generateBeamShopDrawing(sdState.floor, sdState.lineKey, { stockLenM: sdState.stockLenM });
    const t1Svg = buildShopDrawingT1Svg(data, sdState.styleMode);
    const t2Svg = buildShopDrawingT2Svg(data, sdState.styleMode);
    const safeKey = String(data.mainTag || 'B1').replace(/[^A-Za-z0-9_-]/g, '_');

    const upsertAsset = (id, name, content) => {
      const ex = slState.importedAssets.find(a => a.id === id);
      if (ex) {
        ex.name = name;
        ex.kind = 'svg';
        ex.content = content;
        ex.wMm = 396;
        ex.hMm = 238;
        return ex;
      }
      const asset = { id, name, kind: 'svg', content, wMm: 396, hMm: 238 };
      slState.importedAssets.push(asset);
      return asset;
    };

    const aT1 = upsertAsset(`sd_t1_${safeKey}_f${data.floor}`, `T-1 ${data.lineTitle}`, t1Svg);
    const aT2 = upsertAsset(`sd_t2_${safeKey}_f${data.floor}`, `T-2 ${data.lineTitle}`, t2Svg);

    slState.paper = 'A3L';
    // Replace previous auto-generated S-SD* / S-014* / S-015* sheets cleanly so re-sending doesn't clutter
    slState.sheets = slState.sheets.filter(sh => !/^(S-SD[12]|S-014|S-015(-T\d+)?)$/i.test(sh.id || ''));
    if (slState.sheets.length === 0) {
      slState.sheets.push({ id: 'S-01', title: 'แบบขยายหน้าตัดคานและฐานราก คสล.', items: [] });
    }

    const firstIdx = slState.sheets.length;
    // Safe A3L placement: x=12, y=12, wMm=396, hMm=238 -> y+h = 250 mm < 255 mm (clear of A3L Title Block)
    slState.sheets.push({
      id: 'S-014',
      title: `S-014 (T-1) แบบผูกเหล็กคานต่อเนื่อง & คลี่เหล็ก — ${data.lineTitle}`,
      items: [{
        id: `it_sd_t1_${Date.now().toString(36)}`,
        name: aT1.name,
        type: 'imported_svg',
        assetId: aT1.id,
        x: 12,
        y: 12,
        sourceScale: 25,
        scaleFactor: 1.0,
        originPreset: 'Top-Left',
        wMm: 396,
        hMm: 238,
        props: { shopDrawingSheet: 'T-1', lineKey: data.lineKey }
      }]
    });
    slState.sheets.push({
      id: 'S-015',
      title: `S-015 (T-2) รูปตัดคาน & รายการเหล็ก BBS — ${data.lineTitle}`,
      items: [{
        id: `it_sd_t2_${(Date.now() + 1).toString(36)}`,
        name: aT2.name,
        type: 'imported_svg',
        assetId: aT2.id,
        x: 12,
        y: 12,
        sourceScale: 25,
        scaleFactor: 1.0,
        originPreset: 'Top-Left',
        wMm: 396,
        hMm: 238,
        props: { shopDrawingSheet: 'T-2', lineKey: data.lineKey }
      }]
    });

    // Phase 8: Automatic overflow schedule pages (-T01, -T02, ...) when BBS > 10 rows
    const ROWS_PER_PAGE = 10;
    const allBbs = Array.isArray(data.bbs) ? data.bbs : [];
    const overflowCount = Math.max(0, Math.ceil((allBbs.length - ROWS_PER_PAGE) / ROWS_PER_PAGE));
    for (let p = 0; p < overflowCount; p++) {
      const slice = allBbs.slice((p + 1) * ROWS_PER_PAGE, (p + 2) * ROWS_PER_PAGE);
      const ovId = `S-015-T${String(p + 1).padStart(2, '0')}`;
      const ovSvg = buildShopDrawingOverflowSvg(data, slice, p + 1, overflowCount, sdState.styleMode);
      const aOv = upsertAsset(`sd_ov_${safeKey}_f${data.floor}_p${p + 1}`, `${ovId} ${data.lineTitle}`, ovSvg);
      slState.sheets.push({
        id: ovId,
        title: `${ovId} ตารางรายการเหล็กต่อเนื่อง (Overflow ${p + 1}/${overflowCount}) — ${data.lineTitle}`,
        items: [{
          id: `it_sd_ov_${p}_${Date.now().toString(36)}`,
          name: aOv.name,
          type: 'imported_svg',
          assetId: aOv.id,
          x: 12,
          y: 12,
          sourceScale: 25,
          scaleFactor: 1.0,
          originPreset: 'Top-Left',
          wMm: 396,
          hMm: 238,
          props: { shopDrawingSheet: ovId, lineKey: data.lineKey }
        }]
      });
    }

    slState.activeSheetIdx = firstIdx;
    slState.selectedItemId = slState.sheets[firstIdx].items[0].id;
    if (typeof slRenderAll === 'function' && !document.getElementById('sheet-layout-modal')?.classList.contains('hidden')) {
      slRenderAll();
    }
    const ovNote = overflowCount > 0 ? ` + แผ่นต่อ ${overflowCount} แผ่น (S-015-T01…)` : '';
    sdShowToast(`ส่งแบบผูกเหล็กคานลงแผ่น A3L (S-014, S-015${ovNote}) แล้ว`, firstIdx);
  }

  // Close #sd-modal cleanly on Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const modal = document.getElementById('sd-modal');
      if (modal && !modal.classList.contains('hidden')) {
        closeBeamShopDrawingModal();
      }
    }
  });

  // Expose classic global API
  window.listContinuousBeamLines = listContinuousBeamLines;
  window.generateBeamShopDrawing = generateBeamShopDrawing;
  window.renderBeamElevationSVG = renderBeamElevationSVG;
  window.renderBeamExplodedBarsSVG = renderBeamExplodedBarsSVG;
  window.renderBeamSectionsSVG = renderBeamSectionsSVG;
  window.buildShopDrawingT1Svg = buildShopDrawingT1Svg;
  window.buildShopDrawingT2Svg = buildShopDrawingT2Svg;
  window.computeBeamEmbedmentChecks = _sdComputeEmbedmentChecks;
  window.buildShopDrawingOverflowSvg = buildShopDrawingOverflowSvg;
  window.openBeamShopDrawingModal = openBeamShopDrawingModal;
  window.closeBeamShopDrawingModal = closeBeamShopDrawingModal;
  window.sdRenderModal = sdRenderModal;
  window.sdOnFloorChange = sdOnFloorChange;
  window.sdOnLineChange = sdOnLineChange;
  window.sdOnStockChange = sdOnStockChange;
  window.sdSetTab = sdSetTab;
  window.sdSetStyleMode = sdSetStyleMode;
  window.sdExportSVG = sdExportSVG;
  window.sdCopyImage = sdCopyImage;
  window.sdSendToA3L = sdSendToA3L;
  window.sdOpenSheetLayoutAt = sdOpenSheetLayoutAt;
  window.sdState = sdState;
})();
