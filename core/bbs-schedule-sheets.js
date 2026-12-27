// =============================================================================
// core/bbs-schedule-sheets.js — Phase 10 (v10.83)
// A3 BBS Multi-Column Schedule (S-301..S-308) & Stair Schedule (S-201 / ST117)
// Classic global script (NO ES modules). Compatible with file:// & GitHub Pages.
// NEVER mutates calculateBOQ() / ปร.4 / ปร.5 totals (0.00 diff).
// Default stirrup/tie hook angle: 135° ("ขอ 135°").
// Bar/stirrup counts use Math.ceil(span / spacing) + 1.
// Total length summary explicitly marked "ยังไม่เผื่อเศษ".
// =============================================================================
(function initBbsScheduleSheets() {
  'use strict';

  const UNIT_WT_KG_M = {
    RB6: 0.222, RB9: 0.499,
    DB10: 0.617, DB12: 0.888, DB16: 1.578, DB20: 2.466, DB25: 3.853, DB28: 4.834
  };

  function _p10Esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function _p10CeilCount(spanM, spaceM) {
    const s = Math.max(0.05, Number(spaceM) || 0.15);
    return Math.max(1, Math.ceil(Math.max(0, Number(spanM) || 0) / s) + 1);
  }

  function _p10ParseBar(str, defN = 4, defDia = 'DB16') {
    const m = String(str || '').match(/(\d+)\s*[-x×]\s*((?:RB|DB)\d+)/i);
    if (m) return { n: Math.max(1, Number(m[1])), dia: m[2].toUpperCase() };
    const m2 = String(str || '').match(/((?:RB|DB)\d+)/i);
    return { n: defN, dia: m2 ? m2[1].toUpperCase() : defDia };
  }

  function _p10ParseTie(str, defDia = 'RB9', defSpaceM = 0.15) {
    const m = String(str || '').match(/((?:RB|DB)\d+)\s*@\s*(\d+(?:\.\d+)?)/i);
    if (!m) return { dia: defDia, spaceM: defSpaceM };
    const rawS = Number(m[2]);
    return {
      dia: m[1].toUpperCase(),
      spaceM: rawS > 1 ? rawS / 100 : (rawS > 0 ? rawS : defSpaceM)
    };
  }

  function _p10UnitWt(dia) {
    return UNIT_WT_KG_M[String(dia || '').toUpperCase()] || 1.578;
  }

  // Compact inline SVG bar-bending shapes for BBS table cells
  function renderCompactBarShapeSvg(shape, x, y, w, h, stroke = '#0f172a') {
    const cx = x + w / 2, cy = y + h / 2;
    const x1 = x + 6, x2 = x + w - 6, y1 = y + 4, y2 = y + h - 4;
    if (shape === 'stirrup135') {
      return `<rect x="${x + 12}" y="${y + 3}" width="${w - 24}" height="${h - 6}" rx="2" fill="none" stroke="${stroke}" stroke-width="1.3"/>` +
             `<line x1="${x + w - 13}" y1="${y + 4}" x2="${x + w - 19}" y2="${y + 10}" stroke="${stroke}" stroke-width="1.3"/>`;
    }
    if (shape === 'ubend' || shape === 'hook90') {
      return `<polyline points="${x1},${y1} ${x1},${y2} ${x2},${y2} ${x2},${y1}" fill="none" stroke="${stroke}" stroke-width="1.4" stroke-linejoin="round"/>`;
    }
    if (shape === 'lbar') {
      return `<polyline points="${x1},${y1} ${x1},${y2} ${x2},${y2}" fill="none" stroke="${stroke}" stroke-width="1.4" stroke-linejoin="round"/>`;
    }
    if (shape === 'stair_z') {
      return `<polyline points="${x1},${y2} ${x + w * 0.34},${y2} ${x + w * 0.66},${y1} ${x2},${y1}" fill="none" stroke="${stroke}" stroke-width="1.4" stroke-linejoin="round"/>`;
    }
    return `<line x1="${x1}" y1="${cy}" x2="${x2}" y2="${cy}" stroke="${stroke}" stroke-width="1.5"/>`;
  }

  // Read-only aggregation across 7 element groups (NEVER mutates calculateBOQ())
  function buildBbsMultiColumnData() {
    const ftgs = (typeof footings !== 'undefined' && Array.isArray(footings)) ? footings : [];
    const cols = (typeof columns !== 'undefined' && Array.isArray(columns)) ? columns : [];
    const bms = (typeof beams !== 'undefined' && Array.isArray(beams)) ? beams : [];
    const slbs = (typeof slabs !== 'undefined' && Array.isArray(slabs)) ? slabs : [];

    const groups = [
      { id: 'footing',    sheetId: 'S-301', label: 'ฐานราก (Footing)',                rows: [] },
      { id: 'pedestal',   sheetId: 'S-302', label: 'ตอม่อ (Pedestal)',                rows: [] },
      { id: 'grade_beam', sheetId: 'S-303', label: 'คานคอดิน (Grade Beam)',           rows: [] },
      { id: 'column',     sheetId: 'S-304', label: 'เสาโครงสร้าง (Column)',           rows: [] },
      { id: 'slab',       sheetId: 'S-305', label: 'พื้น คสล. (Slab)',                rows: [] },
      { id: 'stair',      sheetId: 'S-306', label: 'บันได (Stair — ST117)',           rows: [] },
      { id: 'lintel',     sheetId: 'S-307', label: 'เสาเอ็น/ทับหลัง (Lintel/Tie-Col)', rows: [] }
    ];
    const gMap = new Map(groups.map(g => [g.id, g]));
    const summaryByDia = {};
    const addRow = (gid, row) => {
      const grp = gMap.get(gid);
      if (!grp) return;
      const totLen = Number((row.qty * row.cutLenM).toFixed(2));
      const wtKg = Number((totLen * _p10UnitWt(row.dia)).toFixed(2));
      const full = { ...row, totalLenM: totLen, weightKg: wtKg };
      grp.rows.push(full);
      if (!summaryByDia[row.dia]) summaryByDia[row.dia] = { dia: row.dia, totalLenM: 0, weightKg: 0 };
      summaryByDia[row.dia].totalLenM += totLen;
      summaryByDia[row.dia].weightKg += wtKg;
    };

    // 1) Footing
    ftgs.forEach((f, idx) => {
      const dims = (typeof getFootingDims === 'function') ? getFootingDims(f) : { w: Number(f.w) || 1.0, l: Number(f.l) || 1.0, d: Number(f.d) || 0.5 };
      const det = (typeof computeFootingRebarDetail === 'function') ? computeFootingRebarDetail(f) : null;
      const dia = (det && det.botBar) ? det.botBar : 'DB12';
      const spM = (det && det.botSpace) ? det.botSpace : 0.15;
      const nDir = _p10CeilCount(dims.w, spM);
      const cutM = dims.w + 2 * Math.max(0.15, dims.d - 0.10);
      addRow('footing', { mark: `F-${idx + 1}`, barType: `${f.tag || 'F1'} เหล็กตะแกรง`, shape: 'ubend', dia, qty: nDir * 2, cutLenM: Number(cutM.toFixed(2)), needsStar: false, note: 'งอฉาก 90°' });
    });
    if (gMap.get('footing').rows.length === 0) {
      addRow('footing', { mark: 'F-1', barType: 'F1 (ตัวอย่าง*)', shape: 'ubend', dia: 'DB12', qty: 14, cutLenM: 1.70, needsStar: true, note: '* ยังไม่มีฐานรากในโมเดล' });
    }

    // 2) Pedestal
    const peds = cols.filter(c => Number(c.floor) === 0);
    peds.forEach((c, idx) => {
      const mb = _p10ParseBar(c.mainBar, 4, 'DB16');
      const tb = _p10ParseTie(c.tieBar, 'RB9', 0.15);
      addRow('pedestal', { mark: `P-${idx + 1}A`, barType: `${c.tag || 'PC1'} เหล็กแกน`, shape: 'lbar', dia: mb.dia, qty: mb.n, cutLenM: 1.95, needsStar: false, note: 'งอฉากยึดฐาน' });
      addRow('pedestal', { mark: `P-${idx + 1}B`, barType: `${c.tag || 'PC1'} ปลอกขอ 135°`, shape: 'stirrup135', dia: tb.dia, qty: _p10CeilCount(1.20, tb.spaceM), cutLenM: 1.05, needsStar: false, note: 'ขอ 135°' });
    });
    if (gMap.get('pedestal').rows.length === 0 && ftgs.length > 0) {
      addRow('pedestal', { mark: 'P-1A', barType: 'PC1 เหล็กแกนตอม่อ*', shape: 'lbar', dia: 'DB16', qty: 4 * ftgs.length, cutLenM: 1.95, needsStar: true, note: '* ประมาณจากจำนวนฐานราก' });
      addRow('pedestal', { mark: 'P-1B', barType: 'PC1 ปลอกขอ 135°*', shape: 'stirrup135', dia: 'RB9', qty: _p10CeilCount(1.20, 0.15) * ftgs.length, cutLenM: 1.05, needsStar: true, note: 'ขอ 135° *' });
    } else if (gMap.get('pedestal').rows.length === 0) {
      addRow('pedestal', { mark: 'P-1', barType: 'PC1 (ตัวอย่าง*)', shape: 'stirrup135', dia: 'RB9', qty: 9, cutLenM: 1.05, needsStar: true, note: 'ขอ 135° *' });
    }

    // 3) Grade Beam (floor === 1) & 4) Column (floor >= 1)
    bms.filter(b => Number(b.floor) === 1).forEach((b, idx) => {
      const lenM = Math.max(1.0, Number(b.length) || 4.0);
      const tb = _p10ParseBar(b.topBar, 2, 'DB16');
      const bb = _p10ParseBar(b.botBar, 3, 'DB16');
      const st = _p10ParseTie(b.stirrup, 'RB9', 0.15);
      addRow('grade_beam', { mark: `GB-${idx + 1}T`, barType: `${b.tag || 'GB1'} บน`, shape: 'hook90', dia: tb.dia, qty: tb.n, cutLenM: Number((lenM + 0.50).toFixed(2)), needsStar: false, note: '12d hook' });
      addRow('grade_beam', { mark: `GB-${idx + 1}B`, barType: `${b.tag || 'GB1'} ล่าง`, shape: 'straight', dia: bb.dia, qty: bb.n, cutLenM: Number((lenM + 0.30).toFixed(2)), needsStar: false, note: 'ตรง' });
      addRow('grade_beam', { mark: `GB-${idx + 1}S`, barType: `${b.tag || 'GB1'} ปลอกขอ 135°`, shape: 'stirrup135', dia: st.dia, qty: _p10CeilCount(lenM, st.spaceM), cutLenM: 1.38, needsStar: false, note: 'ขอ 135°' });
    });
    if (gMap.get('grade_beam').rows.length === 0) {
      addRow('grade_beam', { mark: 'GB-1', barType: 'GB1 (ตัวอย่าง*)', shape: 'stirrup135', dia: 'RB9', qty: _p10CeilCount(4.0, 0.15), cutLenM: 1.38, needsStar: true, note: 'ขอ 135° *' });
    }

    cols.filter(c => Number(c.floor) >= 1).forEach((c, idx) => {
      const mb = _p10ParseBar(c.mainBar, 4, 'DB16');
      const tb = _p10ParseTie(c.tieBar, 'RB9', 0.15);
      addRow('column', { mark: `C-${idx + 1}A`, barType: `${c.tag || 'C1'} เหล็กแกน`, shape: 'straight', dia: mb.dia, qty: mb.n, cutLenM: 3.85, needsStar: false, note: 'รวมระยะทาบ' });
      addRow('column', { mark: `C-${idx + 1}B`, barType: `${c.tag || 'C1'} ปลอกขอ 135°`, shape: 'stirrup135', dia: tb.dia, qty: _p10CeilCount(3.20, tb.spaceM), cutLenM: 1.05, needsStar: false, note: 'ขอ 135°' });
    });
    if (gMap.get('column').rows.length === 0) {
      addRow('column', { mark: 'C-1', barType: 'C1 (ตัวอย่าง*)', shape: 'stirrup135', dia: 'RB9', qty: _p10CeilCount(3.20, 0.15), cutLenM: 1.05, needsStar: true, note: 'ขอ 135° *' });
    }

    // 5) Slab
    slbs.forEach((s, idx) => {
      const wM = Math.max(1.0, Number(s.w) || 4.0);
      const hM = Math.max(1.0, Number(s.h) || 4.0);
      const dia = s.mainBar ? String(s.mainBar).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) : 'DB10';
      const safeDia = UNIT_WT_KG_M[dia] ? dia : 'DB12';
      addRow('slab', { mark: `S-${idx + 1}X`, barType: `${s.tag || 'S1'} เหล็กทิศ X`, shape: 'straight', dia: safeDia, qty: _p10CeilCount(hM, 0.20), cutLenM: Number((wM + 0.20).toFixed(2)), needsStar: false, note: '@20 ซม.' });
    });
    if (gMap.get('slab').rows.length === 0) {
      addRow('slab', { mark: 'S-1X', barType: 'S1 (ตัวอย่าง*)', shape: 'straight', dia: 'DB12', qty: _p10CeilCount(4.0, 0.20), cutLenM: 4.20, needsStar: true, note: '* ยังไม่มีพื้นในโมเดล' });
    }

    // 6) Stair (live from calculateStairSpec / buildStairEp430Spec)
    const stSpec = (typeof calculateStairSpec === 'function') ? calculateStairSpec(window.stState) : null;
    const epSpec = (typeof buildStairEp430Spec === 'function')
      ? buildStairEp430Spec(stSpec ? {
          widthMm: Math.round(stSpec.W * 1000),
          spanHorizMm: Math.round((stSpec.runF1 + stSpec.Ll) * 1000),
          riseMm: Math.round(stSpec.H * 1000),
          waistMm: Math.round(stSpec.t * 1000),
          supportType: (window.stState && window.stState.supportType) || 'hinge'
        } : {})
      : null;
    if (stSpec) {
      addRow('stair', { mark: 'ST-1', barType: 'ST117 เหล็กหลักล่าง', shape: 'stair_z', dia: `DB${stSpec.mainDiaMm}`, qty: stSpec.nMainBars, cutLenM: Number((stSpec.runF1 + stSpec.Ll + 0.50).toFixed(2)), needsStar: !!stSpec.hasIssue, note: '12d hook' });
      addRow('stair', { mark: 'ST-2', barType: 'ST117 เหล็กกระจาย/ปลอก', shape: 'stirrup135', dia: `RB${stSpec.distDiaMm}`, qty: stSpec.nDistBars, cutLenM: Number((stSpec.W + 0.15).toFixed(2)), needsStar: false, note: 'ขอ 135°' });
      if (epSpec && epSpec.starterBars.top.count > 0) {
        addRow('stair', { mark: 'ST-3', barType: 'ST117 เหล็กบน L/4', shape: 'lbar', dia: `DB${epSpec.barDiaMm}`, qty: epSpec.starterBars.top.count, cutLenM: Number(((epSpec.negZoneMm + epSpec.lapLdMm) / 1000).toFixed(2)), needsStar: true, note: `${epSpec.supportType} *` });
      }
    } else {
      addRow('stair', { mark: 'ST-1', barType: 'ST117 เหล็กหลัก*', shape: 'stair_z', dia: 'DB12', qty: 9, cutLenM: 4.50, needsStar: true, note: '12d hook *' });
    }

    // 7) Lintel / Tie-Column (always flagged * for engineer confirmation)
    addRow('lintel', { mark: 'LT-1', barType: 'ทับหลัง/เสาเอ็น เหล็กแกน*', shape: 'straight', dia: 'DB12', qty: 2, cutLenM: 3.00, needsStar: true, note: '* สมมุติฐาน รอวิศวกรยืนยัน' });
    addRow('lintel', { mark: 'LT-2', barType: 'ปลอกเสาเอ็น ขอ 135°*', shape: 'stirrup135', dia: 'RB6', qty: _p10CeilCount(3.00, 0.20), cutLenM: 0.42, needsStar: true, note: 'ขอ 135° *' });

    const diaOrder = ['RB6', 'RB9', 'DB10', 'DB12', 'DB16', 'DB20', 'DB25', 'DB28'];
    const summaryList = Object.values(summaryByDia).sort((a, b) => diaOrder.indexOf(a.dia) - diaOrder.indexOf(b.dia));
    return { groups, summaryByDia: summaryList, totalNetKg: summaryList.reduce((a, r) => a + r.weightKg, 0) };
  }

  // Multi-Column Bending Schedule SVG (S-301..S-308 style)
  function buildBbsSheetSvg(pageGroups, summaryByDia, sheetId = 'S-301', pageNum = 1, totalPages = 1, styleMode = 'bw') {
    const bw = styleMode !== 'color';
    const W = 1140, H = 680;
    const ink = '#0f172a', sub = '#475569';
    const parts = [];
    parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>`);
    parts.push(`<rect x="6" y="6" width="${W - 12}" height="${H - 12}" fill="#ffffff" stroke="${ink}" stroke-width="2" rx="4"/>`);
    parts.push(`<rect x="6" y="6" width="${W - 12}" height="46" fill="${bw ? '#f8fafc' : '#0f172a'}"/>`);
    parts.push(`<text x="20" y="28" font-family="system-ui, sans-serif" font-size="14.5" font-weight="800" fill="${bw ? ink : '#ffffff'}">${sheetId} ตารางรายการดัดเหล็กแยกหมวด (BBS Multi-Column ${pageNum}/${totalPages})</text>`);
    parts.push(`<text x="20" y="44" font-family="ui-monospace, Menlo, monospace" font-size="10" fill="${bw ? sub : '#cbd5e1'}">ปลอกทั้งหมดใช้ขอ 135° • ยอดความยาวรวม "ยังไม่เผื่อเศษ" • * รอวิศวกรยืนยัน</text>`);

    // 2-column layout of element group cards
    const colW = 544, gap = 20;
    let cyArr = [66, 66];
    (Array.isArray(pageGroups) ? pageGroups : []).forEach((grp, gIdx) => {
      const col = gIdx % 2;
      const gx = 16 + col * (colW + gap);
      const gy = cyArr[col];
      const maxRows = Math.min(grp.rows.length, 6);
      const gh = 26 + 20 + maxRows * 24 + 8;
      parts.push(`<rect x="${gx}" y="${gy}" width="${colW}" height="${gh}" rx="4" fill="#ffffff" stroke="${ink}" stroke-width="1.1"/>`);
      parts.push(`<rect x="${gx}" y="${gy}" width="${colW}" height="24" fill="${bw ? '#e2e8f0' : '#1e293b'}"/>`);
      parts.push(`<text x="${gx + 10}" y="${gy + 16}" font-family="system-ui, sans-serif" font-size="10.5" font-weight="800" fill="${bw ? ink : '#ffffff'}">${_p10Esc(grp.label)} (${grp.rows.length} รายการ)</text>`);
      parts.push(`<text x="${gx + 10}" y="${gy + 39}" font-family="ui-monospace, Menlo, monospace" font-size="8.6" font-weight="700" fill="${sub}">เบอร์   | รายการ            | รูปเหล็ก   | ขนาด | จน. | ยาวตัด | รวม(ม.)</text>`);
      grp.rows.slice(0, maxRows).forEach((r, ri) => {
        const ry = gy + 46 + ri * 24;
        parts.push(`<line x1="${gx}" y1="${ry}" x2="${gx + colW}" y2="${ry}" stroke="#e2e8f0" stroke-width="0.8"/>`);
        parts.push(`<text x="${gx + 8}" y="${ry + 15}" font-family="ui-monospace, Menlo, monospace" font-size="8.4" font-weight="800" fill="${ink}">${_p10Esc(r.mark)}</text>`);
        parts.push(`<text x="${gx + 54}" y="${ry + 15}" font-family="system-ui, sans-serif" font-size="8.5" fill="${ink}">${_p10Esc(r.barType.slice(0, 18))}${r.needsStar ? ' *' : ''}</text>`);
        parts.push(renderCompactBarShapeSvg(r.shape, gx + 178, ry + 2, 62, 18, bw ? ink : '#1d4ed8'));
        parts.push(`<text x="${gx + 264}" y="${ry + 15}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="8.5" font-weight="700" fill="${ink}">${_p10Esc(r.dia)}</text>`);
        parts.push(`<text x="${gx + 312}" y="${ry + 15}" text-anchor="end" font-family="ui-monospace, Menlo, monospace" font-size="8.5" fill="${ink}">${r.qty}</text>`);
        parts.push(`<text x="${gx + 370}" y="${ry + 15}" text-anchor="end" font-family="ui-monospace, Menlo, monospace" font-size="8.5" fill="${ink}">${r.cutLenM.toFixed(2)}</text>`);
        parts.push(`<text x="${gx + 432}" y="${ry + 15}" text-anchor="end" font-family="ui-monospace, Menlo, monospace" font-size="8.5" font-weight="800" fill="${ink}">${r.totalLenM.toFixed(2)}</text>`);
        parts.push(`<text x="${gx + 442}" y="${ry + 15}" font-family="system-ui, sans-serif" font-size="7.8" fill="${sub}">${_p10Esc(r.note.slice(0, 16))}</text>`);
      });
      cyArr[col] = gy + gh + 12;
    });

    // Total-length summary bar by bar size (explicitly marked "ยังไม่เผื่อเศษ")
    const sy = H - 108;
    parts.push(`<rect x="16" y="${sy}" width="${W - 32}" height="56" rx="4" fill="${bw ? '#f8fafc' : '#eff6ff'}" stroke="${ink}" stroke-width="1.2"/>`);
    parts.push(`<text x="26" y="${sy + 18}" font-family="system-ui, sans-serif" font-size="10.2" font-weight="800" fill="${ink}">สรุปความยาวเหล็กสุทธิแยกตามขนาด — ยังไม่เผื่อเศษ (Do NOT mutate BOQ/ปร.4/ปร.5) *</text>`);
    const sumLine = (Array.isArray(summaryByDia) ? summaryByDia : []).map(d => `${d.dia}: ${d.totalLenM.toFixed(1)} ม. (${d.weightKg.toFixed(1)} กก.)`).join('   |   ');
    parts.push(`<text x="26" y="${sy + 40}" font-family="ui-monospace, Menlo, monospace" font-size="9.6" font-weight="800" fill="${ink}">${_p10Esc(sumLine || '-')}</text>`);

    if (!window.rcHideDraftStamp) {
      parts.push(`<rect x="16" y="${H - 42}" width="${W - 32}" height="24" rx="3" fill="${bw ? '#f8fafc' : '#fef2f2'}" stroke="${bw ? ink : '#b91c1c'}" stroke-width="1.2"/>`);
      parts.push(`<text x="${W / 2}" y="${H - 26}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="10.2" font-weight="800" fill="${bw ? ink : '#b91c1c'}">NOT FOR ISSUE — แบบช่วยออกแบบ ห้ามใช้ก่อสร้างจนกว่าวิศวกรจะลงนาม *</text>`);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${parts.join('\n')}</svg>`;
  }

  // Stair Detail + Schedule Sheet (ST117 / S-201 style)
  function buildStairScheduleS201Svg(styleMode = 'bw') {
    const bw = styleMode !== 'color';
    const spec = (typeof calculateStairSpec === 'function') ? calculateStairSpec(window.stState) : null;
    const ep = (typeof buildStairEp430Spec === 'function')
      ? buildStairEp430Spec(spec ? {
          widthMm: Math.round(spec.W * 1000),
          spanHorizMm: Math.round((spec.runF1 + spec.Ll) * 1000),
          riseMm: Math.round(spec.H * 1000),
          waistMm: Math.round(spec.t * 1000),
          supportType: (window.stState && window.stState.supportType) || 'hinge'
        } : {})
      : null;

    const W = 1140, H = 680;
    const ink = '#0f172a', sub = '#475569';
    const parts = [];
    parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>`);
    parts.push(`<rect x="6" y="6" width="${W - 12}" height="${H - 12}" fill="#ffffff" stroke="${ink}" stroke-width="2" rx="4"/>`);
    parts.push(`<rect x="6" y="6" width="${W - 12}" height="46" fill="${bw ? '#f8fafc' : '#0f172a'}"/>`);
    parts.push(`<text x="20" y="28" font-family="system-ui, sans-serif" font-size="14.5" font-weight="800" fill="${bw ? ink : '#ffffff'}">S-201 แบบขยายบันได คสล. &amp; ตารางเหล็ก (ST117 Detail + Schedule)</text>`);
    parts.push(`<text x="20" y="44" font-family="ui-monospace, Menlo, monospace" font-size="10" fill="${bw ? sub : '#cbd5e1'}">ปลอกขอ 135° • EP.430 (${ep ? ep.supportType : 'hinge'}) • ยอดความยาว "ยังไม่เผื่อเศษ" • * รอวิศวกรยืนยัน</text>`);

    // Left: ST117 Section SVG
    if (typeof renderStairEp430Svg === 'function' && ep) {
      const inner = renderStairEp430Svg(ep).replace(/^<svg\b[^>]*>/i, '').replace(/<\/svg>\s*$/i, '');
      parts.push(`<svg x="20" y="70" width="600" height="250" viewBox="0 0 640 260">${inner}</svg>`);
    }
    // Right: Compact Stair Schedule Table
    const tx = 640, ty = 70, tw = 480;
    parts.push(`<rect x="${tx}" y="${ty}" width="${tw}" height="248" rx="4" fill="#ffffff" stroke="${ink}" stroke-width="1.2"/>`);
    parts.push(`<rect x="${tx}" y="${ty}" width="${tw}" height="28" fill="${bw ? '#e2e8f0' : '#0f172a'}"/>`);
    parts.push(`<text x="${tx + 12}" y="${ty + 18}" font-family="system-ui, sans-serif" font-size="11" font-weight="800" fill="${bw ? ink : '#ffffff'}">ตารางสรุปบันได ST117 (S-201 Schedule)</text>`);
    const rows = [
      ['ชนิดบันได / จุดรองรับ', spec ? `${spec.type.toUpperCase()} / ${ep ? ep.supportType : 'hinge'}` : 'UTURN / hinge'],
      ['กว้าง W × สูง H', spec ? `${spec.W.toFixed(2)} × ${spec.H.toFixed(2)} ม.` : '1.20 × 3.20 ม.'],
      ['ลูกตั้ง R / ลูกนอน T', spec ? `${(spec.R * 1000).toFixed(0)} / ${(spec.T * 1000).toFixed(0)} มม. (${spec.nRisers} ขั้น)` : '178 / 280 มม.'],
      ['ความหนา waist t', spec ? `${(spec.t * 1000).toFixed(0)} มม. (h_min=${(spec.hMinM * 1000).toFixed(0)} มม.)` : '150 มม.'],
      ['เหล็กหลักล่าง', spec ? `DB${spec.mainDiaMm}@${Math.round(spec.mainSpaceM * 100)} (${spec.nMainBars} เส้น)` : 'DB12@15 (9 เส้น)'],
      ['เหล็กกระจาย/ปลอก', spec ? `RB${spec.distDiaMm}@${Math.round(spec.distSpaceM * 100)} ขอ 135° (${spec.nDistBars} เส้น)` : 'RB9@20 ขอ 135°'],
      ['เหล็กบน L/4', ep ? `${ep.starterBars.top.ends} (${ep.starterBars.top.count} เส้น, L/4=${ep.negZoneMm} มม.) *` : 'hinge (0 เส้น) *']
    ];
    rows.forEach(([k, v], i) => {
      const ry = ty + 28 + i * 31;
      parts.push(`<rect x="${tx}" y="${ry}" width="${tw}" height="31" fill="${i % 2 === 1 ? '#f8fafc' : '#ffffff'}" stroke="#cbd5e1" stroke-width="0.7"/>`);
      parts.push(`<text x="${tx + 12}" y="${ry + 19}" font-family="system-ui, sans-serif" font-size="10" font-weight="700" fill="${sub}">${_p10Esc(k)}</text>`);
      parts.push(`<text x="${tx + 190}" y="${ry + 19}" font-family="ui-monospace, Menlo, monospace" font-size="10" font-weight="800" fill="${ink}">${_p10Esc(v)}</text>`);
    });

    // Bottom note box
    parts.push(`<rect x="20" y="346" width="${W - 40}" height="52" rx="4" fill="${bw ? '#f8fafc' : '#fffbeb'}" stroke="${bw ? ink : '#d97706'}" stroke-width="1.2"/>`);
    parts.push(`<text x="32" y="368" font-family="system-ui, sans-serif" font-size="10.2" font-weight="800" fill="${ink}">หมายเหตุ: ยอดความยาวเหล็กบันไดทั้งหมด "ยังไม่เผื่อเศษ" • ไม่ปรับแก้ยอด calculateBOQ() / ปร.4 / ปร.5</text>`);
    parts.push(`<text x="32" y="386" font-family="ui-monospace, Menlo, monospace" font-size="9.5" fill="${sub}">ปลอก/เหล็กยึดชานพักใช้ขอ 135° มาตรฐาน • * รอวิศวกรยืนยันระยะฝังและจุดต่อก่อนก่อสร้าง</text>`);

    if (!window.rcHideDraftStamp) {
      parts.push(`<rect x="20" y="${H - 42}" width="${W - 40}" height="24" rx="3" fill="${bw ? '#f8fafc' : '#fef2f2'}" stroke="${bw ? ink : '#b91c1c'}" stroke-width="1.2"/>`);
      parts.push(`<text x="${W / 2}" y="${H - 26}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="10.2" font-weight="800" fill="${bw ? ink : '#b91c1c'}">NOT FOR ISSUE — แบบช่วยออกแบบ ห้ามใช้ก่อสร้างจนกว่าวิศวกรจะลงนาม *</text>`);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${parts.join('\n')}</svg>`;
  }

  function p10SendAllBbsAndStairToA3L(styleMode = 'bw') {
    if (typeof slState === 'undefined' || !Array.isArray(slState.sheets) || !Array.isArray(slState.importedAssets)) {
      return [];
    }
    const bbsData = buildBbsMultiColumnData();
    slState.paper = 'A3L';
    slState.sheets = slState.sheets.filter(sh => !/^(S-201|S-30[1-8])$/i.test(sh.id || ''));

    const createdIds = [];
    const pushSheet = (sheetId, title, svgContent) => {
      const assetId = `p10_${sheetId}`;
      const ex = slState.importedAssets.find(a => a.id === assetId);
      if (ex) { ex.content = svgContent; ex.name = title; }
      else { slState.importedAssets.push({ id: assetId, name: title, kind: 'svg', content: svgContent, wMm: 396, hMm: 238 }); }
      slState.sheets.push({
        id: sheetId,
        title,
        items: [{
          id: `it_${sheetId}_${Date.now().toString(36)}`,
          name: title,
          type: 'imported_svg',
          assetId,
          x: 12, y: 12,
          sourceScale: 25,
          scaleFactor: 1.0,
          originPreset: 'Top-Left',
          wMm: 396, hMm: 238,
          props: { phase10Sheet: sheetId }
        }]
      });
      createdIds.push(sheetId);
    };

    // 1) Stair Schedule S-201
    pushSheet('S-201', 'S-201 แบบขยายบันได & ตารางเหล็ก (ST117)', buildStairScheduleS201Svg(styleMode));

    // 2) Multi-Column BBS Sheets S-301..S-308 (1 sheet per group or paired)
    const gs = bbsData.groups;
    gs.forEach((grp, idx) => {
      const sheetId = `S-${301 + idx}`; // S-301..S-307
      pushSheet(
        sheetId,
        `${sheetId} ตารางเหล็ก ${grp.label}`,
        buildBbsSheetSvg([grp], bbsData.summaryByDia, sheetId, idx + 1, gs.length + 1, styleMode)
      );
    });
    // 3) Combined summary sheet S-308
    pushSheet(
      'S-308',
      'S-308 สรุปตารางเหล็กรวมทุกหมวด (ยังไม่เผื่อเศษ)',
      buildBbsSheetSvg(gs.slice(0, 4), bbsData.summaryByDia, 'S-308', gs.length + 1, gs.length + 1, styleMode)
    );

    if (typeof sdShowToast === 'function') {
      sdShowToast(`ส่งตาราง BBS (S-301..S-308) และบันได (S-201) ลง A3L แล้ว`);
    }
    return createdIds;
  }

  // Expose classic global API
  window.buildBbsMultiColumnData = buildBbsMultiColumnData;
  window.renderCompactBarShapeSvg = renderCompactBarShapeSvg;
  window.buildBbsSheetSvg = buildBbsSheetSvg;
  window.buildStairScheduleS201Svg = buildStairScheduleS201Svg;
  window.p10SendAllBbsAndStairToA3L = p10SendAllBbsAndStairToA3L;
})();
