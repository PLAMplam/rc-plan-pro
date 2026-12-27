// =============================================================================
// core/column-detail-sheet.js — Phase 9 (v10.82): Column & Pedestal Detail Sheets (S-028..S-037)
// Classic global script (NO ES modules). Compatible with file:// & GitHub Pages.
// NEVER mutates calculateBOQ() / ปร.4 / ปร.5 totals (0.00 diff).
// Default stirrup/tie hook angle: 135° ("ขอ 135°").
// Bar/tie counts use Math.ceil(span / spacing) + 1.
// Omits unresolved grid labels instead of rendering "???" placeholders.
// Automatic fallback for columns without footings (S-037 style).
// =============================================================================
(function initColumnDetailSheets() {
  'use strict';

  function _cdEsc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function _cdCeilCount(spanMm, spacingMm) {
    const s = Math.max(1, Number(spacingMm) || 150);
    return Math.max(1, Math.ceil(Math.max(0, Number(spanMm) || 0) / s) + 1);
  }

  function _cdSafeGridLabel(axis, idx) {
    if (!Number.isInteger(idx) || idx < 0) return '';
    if (axis === 'X' && typeof gridX !== 'undefined' && Array.isArray(gridX) && idx > gridX.length) return '';
    if (axis === 'Y' && typeof gridY !== 'undefined' && Array.isArray(gridY) && idx > gridY.length) return '';
    try {
      const val = (axis === 'X')
        ? (typeof getGridLabelX === 'function' ? getGridLabelX(idx) : '')
        : (typeof getGridLabelY === 'function' ? getGridLabelY(idx) : '');
      const txt = String(val == null ? '' : val).trim();
      if (!txt || txt === 'undefined' || txt === 'null' || txt.includes('?')) return '';
      return txt;
    } catch (_) {
      return '';
    }
  }

  function _cdFormatGridCoord(i, j) {
    const lx = _cdSafeGridLabel('X', i);
    const ly = _cdSafeGridLabel('Y', j);
    if (lx && ly) return `${lx}-${ly}`;
    if (lx) return lx;
    if (ly) return ly;
    return '';
  }

  function _cdParseSizeMm(sizeStr, defW = 250, defL = 250) {
    const parts = String(sizeStr || '').toLowerCase().split('x').map(Number);
    const w = Number.isFinite(parts[0]) && parts[0] > 0 ? Math.round(parts[0] * (parts[0] <= 5 ? 1000 : 1)) : defW;
    const l = Number.isFinite(parts[1]) && parts[1] > 0 ? Math.round(parts[1] * (parts[1] <= 5 ? 1000 : 1)) : defL;
    return { wMm: w, lMm: l };
  }

  function _cdParseTieSpaceMm(tieStr, defSpaceMm = 150) {
    const m = String(tieStr || '').match(/@\s*(\d+(?:\.\d+)?)/);
    if (!m) return defSpaceMm;
    const v = Number(m[1]);
    if (!Number.isFinite(v) || v <= 0) return defSpaceMm;
    return v <= 1 ? Math.round(v * 1000) : Math.round(v);
  }

  function buildColumnSheetSpecs() {
    const cols = (typeof columns !== 'undefined' && Array.isArray(columns)) ? columns : [];
    const ftgs = (typeof footings !== 'undefined' && Array.isArray(footings)) ? footings : [];
    const ftgMap = new Map();
    ftgs.forEach(f => {
      if (Number.isInteger(f.i) && Number.isInteger(f.j)) ftgMap.set(`${f.i}_${f.j}`, f);
    });

    const groups = new Map();
    cols.forEach(c => {
      const tag = String(c.tag || 'C1').trim() || 'C1';
      const sz = _cdParseSizeMm(c.size, 250, 250);
      const gridTxt = _cdFormatGridCoord(c.i, c.j);
      const ftg = ftgMap.get(`${c.i}_${c.j}`) || null;
      const fl = Math.max(0, Number(c.floor) || 1);
      const key = `${tag}|${sz.wMm}x${sz.lMm}|${ftg ? (ftg.tag || 'F1') : 'NO_FTG'}`;
      if (!groups.has(key)) {
        const zBot = (typeof LEVEL_Z !== 'undefined' && Number.isFinite(LEVEL_Z[fl - 1])) ? LEVEL_Z[fl - 1] : (fl <= 1 ? -1.20 : (fl - 1) * 3.2);
        const zTop = (typeof LEVEL_Z !== 'undefined' && Number.isFinite(LEVEL_Z[fl])) ? LEVEL_Z[fl] : (zBot + 3.20);
        const heightMm = Math.max(1000, Math.round((zTop - zBot) * 1000));
        const tieSpaceMm = _cdParseTieSpaceMm(c.tieBar, 150);
        const tieCount = _cdCeilCount(heightMm, tieSpaceMm);
        const ftgSz = ftg ? _cdParseSizeMm(ftg.size || `${ftg.w || 1.0}x${ftg.l || 1.0}`, 1000, 1000) : null;
        const ftgDepthMm = ftg ? Math.round((Number(ftg.d || ftg.depth) || 0.50) * 1000) : 0;
        const hasFooting = !!ftg;
        const mainBar = String(c.mainBar || '4-DB16').trim();
        const tieBar = String(c.tieBar || 'RB9@0.15').trim();
        const needsReview = !hasFooting || tieSpaceMm > 200 || Math.min(sz.wMm, sz.lMm) < 200;

        groups.set(key, {
          tag,
          floor: fl,
          wMm: sz.wMm,
          lMm: sz.lMm,
          heightMm,
          zBotM: zBot,
          zTopM: zTop,
          mainBar,
          tieBar,
          tieSpaceMm,
          tieCount,
          hookDefault: '135°',
          hasFooting,
          footingTag: ftg ? (ftg.tag || 'F1') : '',
          footingWMm: ftgSz ? ftgSz.wMm : 0,
          footingLMm: ftgSz ? ftgSz.lMm : 0,
          footingDepthMm: ftgDepthMm,
          ftgTopM: hasFooting ? ((typeof LEVEL_Z !== 'undefined' && Number.isFinite(LEVEL_Z[0])) ? LEVEL_Z[0] : -1.20) : null,
          gridLabels: gridTxt ? [gridTxt] : [],
          count: 1,
          needsReview,
          reviewReason: !hasFooting
            ? 'ไม่มีฐานรากที่ตำแหน่งนี้ — รองรับบนคาน/พื้น (S-037 fallback) *'
            : (tieSpaceMm > 200 ? 'ระยะปลอก > 200 มม. — รอวิศวกรยืนยัน *' : (Math.min(sz.wMm, sz.lMm) < 200 ? 'หน้าตัดเสาแคบ < 200 มม. *' : ''))
        });
      } else {
        const g = groups.get(key);
        g.count += 1;
        if (gridTxt && !g.gridLabels.includes(gridTxt) && g.gridLabels.length < 6) {
          g.gridLabels.push(gridTxt);
        }
      }
    });

    const list = Array.from(groups.values());
    if (list.length === 0) {
      // Safe sample preview spec (S-028 style) when model has no columns yet
      list.push({
        tag: 'C1',
        floor: 1,
        wMm: 250,
        lMm: 250,
        heightMm: 3200,
        zBotM: 0.0,
        zTopM: 3.20,
        mainBar: '4-DB16',
        tieBar: 'RB9@0.15',
        tieSpaceMm: 150,
        tieCount: _cdCeilCount(3200, 150),
        hookDefault: '135°',
        hasFooting: true,
        footingTag: 'F1',
        footingWMm: 1000,
        footingLMm: 1000,
        footingDepthMm: 500,
        ftgTopM: -1.20,
        gridLabels: [],
        count: 1,
        isSample: true,
        needsReview: false,
        reviewReason: ''
      });
    }
    return list;
  }

  function buildColumnDetailSheetSvg(spec, sheetId = 'S-028', styleMode = 'bw') {
    const s = spec || buildColumnSheetSpecs()[0];
    const bw = styleMode !== 'color';
    const W = 1140, H = 680;
    const ink = '#0f172a';
    const sub = '#475569';
    const concFill = bw ? '#f1f5f9' : '#e2e8f0';
    const rebarCol = bw ? '#0f172a' : '#dc2626';
    const tieCol = bw ? '#334155' : '#0284c7';
    const stampCol = bw ? '#0f172a' : '#b91c1c';
    const gridText = (Array.isArray(s.gridLabels) && s.gridLabels.length > 0)
      ? ` · กริด ${s.gridLabels.join(', ')}`
      : '';
    const sheetTitle = `${sheetId} แบบขยายเสา / ตอม่อ${s.hasFooting ? ' & ฐานราก' : ' (ไม่มีฐานราก — Fallback)'} — ${s.tag} (${s.wMm}×${s.lMm} มม.)${gridText}`;

    const parts = [];
    parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>`);
    parts.push(`<rect x="6" y="6" width="${W - 12}" height="${H - 12}" fill="#ffffff" stroke="${ink}" stroke-width="2" rx="4"/>`);
    parts.push(`<rect x="6" y="6" width="${W - 12}" height="46" fill="${bw ? '#f8fafc' : '#0f172a'}"/>`);
    parts.push(`<text x="20" y="28" font-family="system-ui, sans-serif" font-size="14.5" font-weight="800" fill="${bw ? ink : '#ffffff'}">${_cdEsc(sheetTitle)}</text>`);
    parts.push(`<text x="20" y="44" font-family="ui-monospace, Menlo, monospace" font-size="10" fill="${bw ? sub : '#cbd5e1'}">ปลอกขอ ${s.hookDefault} มาตรฐาน • จำนวนปลอก ${s.tieCount} วง (ceil(H/s)+1) • จำนวน ${s.count} ต้น${s.needsReview ? ' • * รอวิศวกรยืนยัน' : ''}</text>`);

    // 1) LEFT PANEL: ELEVATION VIEW (Footing -> Pedestal -> Column -> Upper Level, or S-037 No-Footing Fallback)
    parts.push(`<rect x="20" y="68" width="330" height="500" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>`);
    parts.push(`<text x="32" y="88" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="${ink}">1) รูปด้านเสา / ตอม่อ (ELEVATION)</text>`);
    const colCx = 185, colWpx = 64, colTopY = 128, colBotY = 415;
    // Column shaft
    parts.push(`<rect x="${colCx - colWpx / 2}" y="${colTopY}" width="${colWpx}" height="${colBotY - colTopY}" fill="${concFill}" stroke="${ink}" stroke-width="1.6"/>`);
    // Vertical main bars
    parts.push(`<line x1="${colCx - 22}" y1="${colTopY - 18}" x2="${colCx - 22}" y2="${colBotY + (s.hasFooting ? 85 : 18)}" stroke="${rebarCol}" stroke-width="2.2"/>`);
    parts.push(`<line x1="${colCx + 22}" y1="${colTopY - 18}" x2="${colCx + 22}" y2="${colBotY + (s.hasFooting ? 85 : 18)}" stroke="${rebarCol}" stroke-width="2.2"/>`);
    // Ties with 135-deg representation
    for (let y = colTopY + 14; y < colBotY; y += 22) {
      parts.push(`<line x1="${colCx - 26}" y1="${y}" x2="${colCx + 26}" y2="${y}" stroke="${tieCol}" stroke-width="1.2"/>`);
    }
    // Level callouts
    parts.push(`<line x1="56" y1="${colTopY}" x2="310" y2="${colTopY}" stroke="#94a3b8" stroke-width="0.9" stroke-dasharray="4,3"/>`);
    parts.push(`<text x="310" y="${colTopY - 5}" text-anchor="end" font-family="ui-monospace, Menlo, monospace" font-size="9" font-weight="700" fill="${ink}">EL. ${s.zTopM >= 0 ? '+' : ''}${s.zTopM.toFixed(2)} ม.</text>`);
    parts.push(`<line x1="56" y1="${colBotY}" x2="310" y2="${colBotY}" stroke="#94a3b8" stroke-width="0.9" stroke-dasharray="4,3"/>`);
    parts.push(`<text x="310" y="${colBotY - 5}" text-anchor="end" font-family="ui-monospace, Menlo, monospace" font-size="9" font-weight="700" fill="${ink}">EL. ${s.zBotM >= 0 ? '+' : ''}${s.zBotM.toFixed(2)} ม.</text>`);

    if (s.hasFooting) {
      // Pedestal + Footing block
      parts.push(`<rect x="${colCx - colWpx / 2}" y="${colBotY}" width="${colWpx}" height="46" fill="${concFill}" stroke="${ink}" stroke-width="1.4"/>`);
      parts.push(`<rect x="${colCx - 95}" y="${colBotY + 46}" width="190" height="58" fill="${bw ? '#e2e8f0' : '#dbeafe'}" stroke="${ink}" stroke-width="1.8"/>`);
      parts.push(`<text x="${colCx}" y="${colBotY + 80}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="10.5" font-weight="800" fill="${ink}">${_cdEsc(s.footingTag)} (${s.footingWMm}×${s.footingLMm})</text>`);
      const botFtgEl = (s.ftgTopM != null ? s.ftgTopM : -1.20) - (s.footingDepthMm / 1000);
      parts.push(`<text x="${colCx}" y="${colBotY + 122}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="9" fill="${sub}">Top ${(s.ftgTopM != null ? s.ftgTopM : -1.20).toFixed(2)} | Bot ${botFtgEl.toFixed(2)} | PC ${(botFtgEl - 0.05).toFixed(2)} ม.</text>`);
    } else {
      // S-037 style fallback: column without footing (seated on beam/slab)
      parts.push(`<rect x="75" y="${colBotY}" width="220" height="44" fill="${bw ? '#f8fafc' : '#fef3c7'}" stroke="${ink}" stroke-width="1.6" stroke-dasharray="6,3"/>`);
      parts.push(`<text x="${colCx}" y="${colBotY + 20}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10" font-weight="800" fill="${bw ? ink : '#92400e'}">ไม่มีฐานรากที่ตำแหน่งนี้ (S-037 Fallback) *</text>`);
      parts.push(`<text x="${colCx}" y="${colBotY + 35}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="9" fill="${sub}">ถ่ายแรงลงคาน/พื้น — รอวิศวกรยืนยัน</text>`);
    }

    // 2) CENTER PANEL: MAGNIFIED JOINT VIEW (1:20)
    parts.push(`<rect x="366" y="68" width="380" height="295" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>`);
    parts.push(`<text x="380" y="88" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="${ink}">2) แบบขยายรอยต่อเสา–คาน / ระยะทาบ (1:20)</text>`);
    const jx = 556, jy = 212;
    // Magnified beam cross & column
    parts.push(`<rect x="${jx - 135}" y="${jy - 38}" width="270" height="76" fill="${bw ? '#f8fafc' : '#eff6ff'}" stroke="${ink}" stroke-width="1.4"/>`);
    parts.push(`<rect x="${jx - 56}" y="${jy - 102}" width="112" height="204" fill="${concFill}" stroke="${ink}" stroke-width="1.8"/>`);
    // Lap / starter bars inside magnified joint
    parts.push(`<line x1="${jx - 40}" y1="${jy - 94}" x2="${jx - 40}" y2="${jy + 94}" stroke="${rebarCol}" stroke-width="3"/>`);
    parts.push(`<line x1="${jx + 40}" y1="${jy - 94}" x2="${jx + 40}" y2="${jy + 94}" stroke="${rebarCol}" stroke-width="3"/>`);
    // Tight confinement ties inside joint (135° default)
    for (let ty = jy - 82; ty <= jy + 82; ty += 20) {
      parts.push(`<line x1="${jx - 46}" y1="${ty}" x2="${jx + 46}" y2="${ty}" stroke="${tieCol}" stroke-width="1.6"/>`);
    }
    parts.push(`<text x="${jx}" y="${jy + 124}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="9.5" font-weight="700" fill="${tieCol}">ปลอกรัดหัวเสา ขอ ${s.hookDefault} • ระยะ s = ${s.tieSpaceMm} มม.</text>`);

    // 3) TOP SECTION CUTS PANEL
    parts.push(`<rect x="762" y="68" width="358" height="295" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>`);
    parts.push(`<text x="776" y="88" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="${ink}">3) รูปตัดขวางเสา (TOP SECTION CUT)</text>`);
    const scx = 941, scy = 205, sb = 128;
    parts.push(`<rect x="${scx - sb / 2}" y="${scy - sb / 2}" width="${sb}" height="${sb}" fill="${concFill}" stroke="${ink}" stroke-width="2"/>`);
    // Closed tie + 135-deg hook tick at top-right corner
    parts.push(`<rect x="${scx - sb / 2 + 16}" y="${scy - sb / 2 + 16}" width="${sb - 32}" height="${sb - 32}" rx="6" fill="none" stroke="${tieCol}" stroke-width="2.2"/>`);
    parts.push(`<line x1="${scx + sb / 2 - 18}" y1="${scy - sb / 2 + 18}" x2="${scx + sb / 2 - 34}" y2="${scy - sb / 2 + 34}" stroke="${tieCol}" stroke-width="2.2"/>`);
    // Corner main bar circles
    [[1,1],[1,-1],[-1,1],[-1,-1]].forEach(([sx, sy]) => {
      parts.push(`<circle cx="${scx + sx * (sb / 2 - 22)}" cy="${scy + sy * (sb / 2 - 22)}" r="6" fill="${rebarCol}"/>`);
    });
    parts.push(`<text x="${scx}" y="${scy + sb / 2 + 22}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="10" font-weight="800" fill="${ink}">${s.wMm} × ${s.lMm} มม. (${_cdEsc(s.mainBar)})</text>`);
    parts.push(`<text x="${scx}" y="${scy + sb / 2 + 38}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="9.2" fill="${tieCol}">ปลอก ${_cdEsc(s.tieBar)} ขอ ${s.hookDefault}</text>`);

    // 4) COMPACT SPEC TABLE (Bottom-Right)
    const tx = 366, ty = 378, tw = 754, th = 190;
    parts.push(`<rect x="${tx}" y="${ty}" width="${tw}" height="${th}" rx="4" fill="#ffffff" stroke="${ink}" stroke-width="1.2"/>`);
    parts.push(`<rect x="${tx}" y="${ty}" width="${tw}" height="28" fill="${bw ? '#e2e8f0' : '#0f172a'}"/>`);
    parts.push(`<text x="${tx + 12}" y="${ty + 18}" font-family="system-ui, sans-serif" font-size="11" font-weight="800" fill="${bw ? ink : '#ffffff'}">4) ตารางรายละเอียดเสา / ตอม่อ (COMPACT SPEC TABLE)</text>`);
    const rows = [
      ['รหัสเสา / ชั้น', `${s.tag} (ชั้น F${s.floor}) · จำนวน ${s.count} ต้น`],
      ['ขนาดหน้าตัด (มม.)', `${s.wMm} × ${s.lMm} มม. (สูง ${s.heightMm} มม.)`],
      ['เหล็กแกนหลัก', s.mainBar],
      ['เหล็กปลอก / มุมขอ', `${s.tieBar} · ขอ ${s.hookDefault} · จำนวน ${s.tieCount} วง (ceil(H/s)+1)`],
      ['ฐานราก / การรองรับ', s.hasFooting ? `${s.footingTag} (${s.footingWMm}×${s.footingLMm}×${s.footingDepthMm} มม.)` : 'ไม่มีฐานราก (S-037 Fallback — รองรับบนคาน/พื้น) *'],
      ['หมายเหตุตรวจสอบ', s.needsReview ? s.reviewReason : 'ผ่านเกณฑ์เบื้องต้น (รอวิศวกรลงนาม) *']
    ];
    rows.forEach(([k, v], idx) => {
      const ry = ty + 28 + idx * 27;
      parts.push(`<rect x="${tx}" y="${ry}" width="${tw}" height="27" fill="${idx % 2 === 1 ? '#f8fafc' : '#ffffff'}" stroke="#cbd5e1" stroke-width="0.7"/>`);
      parts.push(`<text x="${tx + 12}" y="${ry + 17.5}" font-family="system-ui, sans-serif" font-size="10" font-weight="700" fill="${sub}">${_cdEsc(k)}</text>`);
      parts.push(`<text x="${tx + 210}" y="${ry + 17.5}" font-family="ui-monospace, Menlo, monospace" font-size="10" font-weight="800" fill="${ink}">${_cdEsc(v)}</text>`);
    });

    // Draft Stamp Banner
    if (!window.rcHideDraftStamp) {
      parts.push(`<rect x="20" y="${H - 42}" width="${W - 40}" height="24" rx="3" fill="${bw ? '#f8fafc' : '#fef2f2'}" stroke="${stampCol}" stroke-width="1.2"/>`);
      parts.push(`<text x="${W / 2}" y="${H - 26}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="10.2" font-weight="800" fill="${stampCol}">NOT FOR ISSUE — แบบช่วยออกแบบ ห้ามใช้ก่อสร้างจนกว่าวิศวกรจะลงนาม *</text>`);
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${parts.join('\n')}</svg>`;
  }

  function cdSendAllColumnSheetsToA3L(styleMode = 'bw') {
    if (typeof slState === 'undefined' || !Array.isArray(slState.sheets) || !Array.isArray(slState.importedAssets)) {
      return [];
    }
    const specs = buildColumnSheetSpecs();
    slState.paper = 'A3L';
    slState.sheets = slState.sheets.filter(sh => !/^S-0(2[89]|3[0-9])$/i.test(sh.id || ''));
    const createdIds = [];
    const baseNum = 28;
    specs.slice(0, 10).forEach((sp, idx) => {
      const sheetNum = baseNum + idx; // S-028 .. S-037
      const sheetId = `S-${String(sheetNum).padStart(3, '0')}`;
      const svg = buildColumnDetailSheetSvg(sp, sheetId, styleMode);
      const assetId = `cd_col_${sheetId}_${sp.tag}`;
      const ex = slState.importedAssets.find(a => a.id === assetId);
      if (ex) {
        ex.content = svg;
        ex.name = `${sheetId} ${sp.tag}`;
      } else {
        slState.importedAssets.push({ id: assetId, name: `${sheetId} ${sp.tag}`, kind: 'svg', content: svg, wMm: 396, hMm: 238 });
      }
      slState.sheets.push({
        id: sheetId,
        title: `${sheetId} แบบขยายเสา/ตอม่อ ${sp.tag}${sp.hasFooting ? '' : ' (No Footing Fallback)'}`,
        items: [{
          id: `it_${sheetId}_${Date.now().toString(36)}_${idx}`,
          name: `${sheetId} ${sp.tag}`,
          type: 'imported_svg',
          assetId,
          x: 12,
          y: 12,
          sourceScale: 20,
          scaleFactor: 1.0,
          originPreset: 'Top-Left',
          wMm: 396,
          hMm: 238,
          props: { columnDetailSheet: sheetId, tag: sp.tag }
        }]
      });
      createdIds.push(sheetId);
    });
    if (typeof jdShowToast === 'function') {
      jdShowToast(`ส่งแบบขยายเสา/ตอม่อลง A3L แล้ว (${createdIds.join(', ')})`);
    }
    return createdIds;
  }

  // Expose classic global API
  window.buildColumnSheetSpecs = buildColumnSheetSpecs;
  window.buildColumnDetailSheetSvg = buildColumnDetailSheetSvg;
  window.cdSendAllColumnSheetsToA3L = cdSendAllColumnSheetsToA3L;
})();
