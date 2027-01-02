// ============================================================================
// RC PLAN PRO — Dedicated Footing Rebar 3D & 2D Spec Engine (window.RCPlanFootingRebar)
// Zero ES modules (classic global script, compatible with sw.js precache & file://)
// ============================================================================
(function () {
  'use strict';

  const _cylGeoCache = new Map();
  const _elbowGeoCache = new Map();
  const _matCache = new Map();

  const COLORS = {
    botMesh: '#1d4ed8',  // Blue — Bottom Mesh / Full Cage (F1a+b)
    topMesh: '#ea580c',  // Orange — Top Mesh / Perimeter Ties (F1d)
    starter: '#16a34a',  // Green — Column Starter Bars (L-hook)
    colTie: '#64748b',   // Slate — Column Ties (column shaft only)
    dowel: '#9333ea'     // Purple — Visual-only Pile Dowels (12D)
  };

  function _getSharedCylGeo(radialSegs) {
    const segs = Math.max(5, Math.min(12, Math.round(Number(radialSegs) || 8)));
    if (!_cylGeoCache.has(segs)) {
      _cylGeoCache.set(segs, new THREE.CylinderGeometry(1, 1, 1, segs, 1, false));
    }
    return _cylGeoCache.get(segs);
  }

  function _getSharedElbowGeo(radialSegs) {
    const segs = Math.max(5, Math.min(12, Math.round(Number(radialSegs) || 8)));
    if (!_elbowGeoCache.has(segs)) {
      _elbowGeoCache.set(segs, new THREE.SphereGeometry(1, segs, 6));
    }
    return _elbowGeoCache.get(segs);
  }

  function _getSharedRebarMat(colorHex) {
    const key = String(colorHex || '#64748b').toLowerCase();
    if (!_matCache.has(key)) {
      _matCache.set(key, new THREE.MeshStandardMaterial({
        color: key,
        roughness: 0.40,
        metalness: 0.36
      }));
    }
    return _matCache.get(key);
  }

  /**
   * Parse rebar spec string like "16-DB16", "8+8-DB16", "DB16@0.15", or "DB12".
   */
  function _parseBarSpecStr(str, fallbackDiaMm) {
    const s = String(str || '').trim();
    const diaMatch = s.match(/(?:DB|RB)\s*(\d+)/i);
    const diaMm = diaMatch ? Math.max(6, parseInt(diaMatch[1], 10)) : (Number(fallbackDiaMm) || 12);
    const isRB = /RB\s*\d+/i.test(s);
    const prefix = isRB ? 'RB' : 'DB';

    // Explicit split: "8+8-DB16" or "6+6 DB12"
    const splitMatch = s.match(/(\d+)\s*\+\s*(\d+)/);
    if (splitMatch) {
      const nX = Math.max(2, parseInt(splitMatch[1], 10));
      const nZ = Math.max(2, parseInt(splitMatch[2], 10));
      return { nX, nZ, total: nX + nZ, diaMm, prefix, explicit: true };
    }
    // Total count: "16-DB16" -> 8+8
    const totalMatch = s.match(/^(\d+)\s*[-x×\s]/i);
    if (totalMatch) {
      const total = Math.max(4, parseInt(totalMatch[1], 10));
      const nX = Math.ceil(total / 2);
      const nZ = Math.floor(total / 2);
      return { nX, nZ, total: nX + nZ, diaMm, prefix, explicit: true };
    }
    // Spacing embedded: "DB16@0.15"
    const spMatch = s.match(/@\s*(\d+(?:\.\d+)?)/);
    const spaceM = spMatch ? Math.max(0.08, parseFloat(spMatch[1])) : null;
    return { nX: null, nZ: null, total: null, diaMm, prefix, spaceM, explicit: false };
  }

  /**
   * Single source of truth for BOTH 3D and 2D Section A-A F1 rebar specification.
   * Ensures e.g. "16-DB16" resolves to 8+8 DB16 (never hardcoded 6+6-DB12).
   */
  function resolveF1RebarSpec(calc, det) {
    const src = calc || {};
    const dObj = det || src.det || null;
    const tag = String(src.tag || 'F1');
    const pCount = Number(src.pileCount != null ? src.pileCount : (src.pCount != null ? src.pCount : 0)) || 0;
    const w = Number(src.w) || 0.80;
    const l = Number(src.l) || w;
    const d = Number(src.d) || (pCount === 1 ? 0.60 : 0.40);
    const covSide = Number(src.covSide) || 0.075;
    const leanH = Number(src.leanH) || 0.05;
    const sandH = Number(src.sandH) || 0.10;
    const rawEmbed = (src.pileEmbedM != null)
      ? Number(src.pileEmbedM)
      : ((dObj && dObj.pileEmbedM != null) ? Number(dObj.pileEmbedM) : (pCount === 1 ? (d >= 0.55 ? 0.25 : 0.15) : 0));
    const pileEmbedM = (pCount === 1) ? Math.max(0.15, rawEmbed || 0.15) : rawEmbed;
    const pileSize = String(src.pileSize || 'I-0.22');
    const pDia = parseFloat(pileSize.replace(/[^\d.]/g, '')) || 0.22;

    // Resolve bottom mesh spec from calc (supports "16-DB16", "8+8-DB16", or botBar + botSpace)
    const rawBot = src.botSpec || src.botBar || (dObj && dObj.f1Basket && dObj.f1Basket.barDia) || 'DB12';
    const botParsed = _parseBarSpecStr(rawBot, 12);
    const bSp = Math.max(0.08, Number(src.botSpace) || botParsed.spaceM || 0.15);
    const spanX = Math.max(0.20, w - 2 * covSide);
    const spanL = Math.max(0.20, l - 2 * covSide);

    let botNX, botNZ;
    if (src.botNX && src.botNZ) {
      botNX = Math.max(2, Math.round(Number(src.botNX)));
      botNZ = Math.max(2, Math.round(Number(src.botNZ)));
    } else if (src.totalBars || src.botTotal) {
      const tot = Math.max(4, Math.round(Number(src.totalBars || src.botTotal)));
      botNX = Math.ceil(tot / 2);
      botNZ = Math.floor(tot / 2);
    } else if (botParsed.explicit) {
      botNX = botParsed.nX;
      botNZ = botParsed.nZ;
    } else {
      // RULES.md: Math.ceil(span / spacing) + 1
      botNX = Math.max(4, Math.ceil(spanL / bSp) + 1);
      botNZ = Math.max(4, Math.ceil(spanX / bSp) + 1);
    }
    const botDiaMm = Number(src.botDiaMm) || botParsed.diaMm || 12;
    const botPrefix = botParsed.prefix || 'DB';
    const botLabel = `${botNX}+${botNZ}-${botPrefix}${botDiaMm}`;
    const botTotalLabel = `${botNX + botNZ}-${botPrefix}${botDiaMm}`;

    // Resolve top mesh spec (respects explicit topBar: 'none'; otherwise mirrors bottom mesh when footing depth allows)
    const dBarM = botDiaMm / 1000;
    const rawTop = String(src.topSpec || src.topBar || '').trim();
    const topExplicitNone = /^(none|0|false|-)$/i.test(rawTop);
    const hasTopMesh = (src.hasTopMesh !== undefined)
      ? !!src.hasTopMesh
      : (!topExplicitNone && pCount === 0 && (d - 2 * covSide - 4 * dBarM >= 0.06));
    const topParsed = (rawTop && !topExplicitNone) ? _parseBarSpecStr(rawTop, botDiaMm) : null;
    let topNX = botNX, topNZ = botNZ, topDiaMm = botDiaMm, topPrefix = botPrefix;
    if (topParsed) {
      topDiaMm = topParsed.diaMm || botDiaMm;
      topPrefix = topParsed.prefix || botPrefix;
      if (topParsed.explicit) {
        topNX = topParsed.nX;
        topNZ = topParsed.nZ;
      } else if (topParsed.spaceM) {
        topNX = Math.max(4, Math.ceil(spanL / topParsed.spaceM) + 1);
        topNZ = Math.max(4, Math.ceil(spanX / topParsed.spaceM) + 1);
      }
    }
    const topLabel = `${topNX}+${topNZ}-${topPrefix}${topDiaMm}`;
    const topTotalLabel = `${topNX + topNZ}-${topPrefix}${topDiaMm}`;

    // Resolve 1-pile Option (ค) perimeter tie spec (F1d)
    const tieDiaMm = Number(src.tieDiaMm) || 12;
    const rCnt = Math.max(3, Math.min(6, Number(src.ringCount) || 5));
    const f1dLabel = `${rCnt}-DB${tieDiaMm}`;

    // Resolve column / pedestal geometry & starter spec (compact proportion matching 2D Section A-A)
    const colW = Number(src.colW) || 0.20;
    const colL = Number(src.colL) || 0.20;
    const colH = Number(src.colH) || Math.max(0.35, Math.min(0.45, Number((d * 0.95).toFixed(2))));
    const colMainN = Math.max(4, Number(src.colMainN) || 4);
    const colMainDiaMm = Math.max(12, Number(src.colMainDiaMm) || 16);
    const colTieDiaMm = Math.max(6, Number(src.colTieDiaMm) || 6);
    const colTieSpace = Math.max(0.08, Number(src.colTieSpace) || 0.15);

    return {
      tag, pCount, w, l, d, covSide, leanH, sandH,
      pileEmbedM, pileSize, pDia,
      botNX, botNZ, botDiaMm, botPrefix, botLabel, botTotalLabel, bSp,
      hasTopMesh, topNX, topNZ, topDiaMm, topPrefix, topLabel, topTotalLabel,
      tieDiaMm, rCnt, f1dLabel,
      colW, colL, colH, colMainN, colMainDiaMm, colTieDiaMm, colTieSpace
    };
  }

  /**
   * Create a single straight rebar segment between Vector3 p1 and p2 using shared CylinderGeometry cache.
   * Zero CatmullRomCurve3, zero TubeGeometry!
   */
  const _upVec = new THREE.Vector3(0, 1, 0);
  function createBarSegment(p1, p2, diaMm, material, radialSegs) {
    const v1 = (p1 instanceof THREE.Vector3) ? p1 : new THREE.Vector3(p1[0], p1[1], p1[2]);
    const v2 = (p2 instanceof THREE.Vector3) ? p2 : new THREE.Vector3(p2[0], p2[1], p2[2]);
    const dir = new THREE.Vector3().subVectors(v2, v1);
    const len = dir.length();
    if (!Number.isFinite(len) || len < 0.002) return null;
    const rM = Math.max(0.003, (Number(diaMm) || 12) / 2000);
    const geo = _getSharedCylGeo(radialSegs || 8);
    const mat = (typeof material === 'string') ? _getSharedRebarMat(material) : material;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.addVectors(v1, v2).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(_upVec, dir.multiplyScalar(1 / len));
    mesh.scale.set(rM, len, rM);
    mesh.userData = { sharedGeo: true, sharedMat: typeof material === 'string' };
    return mesh;
  }

  /**
   * Build a multi-segment bent bar (e.g., 90-deg L-hook or U-cage) strictly from createBarSegment
   * + shared elbow spheres (zero CatmullRomCurve3 / TubeGeometry).
   */
  function createBentSegments(pts, diaMm, material, radialSegs) {
    const group = new THREE.Group();
    if (!Array.isArray(pts) || pts.length < 2) return group;
    const segs = radialSegs || 8;
    const rM = Math.max(0.003, (Number(diaMm) || 12) / 2000);
    const mat = (typeof material === 'string') ? _getSharedRebarMat(material) : material;
    const elbowGeo = _getSharedElbowGeo(segs);
    for (let i = 0; i < pts.length - 1; i++) {
      const seg = createBarSegment(pts[i], pts[i + 1], diaMm, mat, segs);
      if (seg) group.add(seg);
      if (i > 0) {
        const p = pts[i];
        const elbow = new THREE.Mesh(elbowGeo, mat);
        elbow.position.set(p[0], p[1], p[2]);
        elbow.scale.set(rM, rM, rM);
        elbow.userData = { sharedGeo: true, sharedMat: typeof material === 'string' };
        group.add(elbow);
      }
    }
    return group;
  }

  /**
   * Build clean translucent footing concrete, sub-base (lean + sand), pedestal, and optional pile stub
   * with subtle crisp EdgesGeometry outlines (replacing heavy wireframes).
   */
  function buildFootingConcrete(spec, opts) {
    const o = opts || {};
    const light = o.light !== false;
    const fx = Number(o.fx) || 0;
    const fz = Number(o.fz) || 0;
    const yFootTop = (o.yFootTop != null) ? Number(o.yFootTop) : -1.20;
    const yFootBot = yFootTop - spec.d;
    const showConcrete = o.showConcrete !== false;

    const group = new THREE.Group();
    group.name = 'r3d_f1_concrete';
    group.userData.f1Role = 'concrete';
    const bounds = new THREE.Box3();

    const addCleanBox = (cx, cy, cz, sx, sy, sz, colorHex, opacity, edgeHex, edgeOpacity) => {
      const geo = new THREE.BoxGeometry(sx, sy, sz);
      const mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        transparent: true,
        opacity,
        roughness: 0.72,
        metalness: 0.04,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(cx, cy, cz);
      mesh.renderOrder = 1;
      group.add(mesh);

      const edges = new THREE.EdgesGeometry(geo);
      const lineMat = new THREE.LineBasicMaterial({
        color: edgeHex,
        transparent: true,
        opacity: edgeOpacity
      });
      const outline = new THREE.LineSegments(edges, lineMat);
      outline.position.set(cx, cy, cz);
      group.add(outline);

      bounds.expandByPoint(new THREE.Vector3(cx - sx * 0.5, cy - sy * 0.5, cz - sz * 0.5));
      bounds.expandByPoint(new THREE.Vector3(cx + sx * 0.5, cy + sy * 0.5, cz + sz * 0.5));
    };

    if (showConcrete) {
      // 1) Footing body (clean translucent concrete + crisp thin edge)
      addCleanBox(
        fx, yFootBot + spec.d * 0.5, fz, spec.w, spec.d, spec.l,
        light ? 0xe2e8f0 : 0x334155,
        light ? 0.16 : 0.14,
        light ? 0x64748b : 0x94a3b8,
        light ? 0.36 : 0.32
      );
      // 2) Pedestal / Column shaft above footing
      addCleanBox(
        fx, yFootTop + spec.colH * 0.5, fz, spec.colW, spec.colH, spec.colL,
        light ? 0xe2e8f0 : 0x334155,
        light ? 0.15 : 0.13,
        light ? 0x64748b : 0x94a3b8,
        light ? 0.34 : 0.30
      );
      // 3) Lean concrete 0.05 m + Compacted sand bed 0.10 m
      const subPad = 0.10;
      addCleanBox(
        fx, yFootBot - spec.leanH * 0.5, fz, spec.w + subPad, spec.leanH, spec.l + subPad,
        light ? 0x94a3b8 : 0x475569,
        0.38,
        light ? 0x475569 : 0x94a3b8,
        0.35
      );
      addCleanBox(
        fx, yFootBot - spec.leanH - spec.sandH * 0.5, fz, spec.w + subPad, spec.sandH, spec.l + subPad,
        light ? 0xd6c39b : 0x6b5b3e,
        0.42,
        light ? 0x927d52 : 0xa38e63,
        0.35
      );
    }

    // 4) Embedded Pile Head (for 1-pile footing) — always rendered clearly so embedment >= 15cm is verifiable
    if (spec.pCount === 1) {
      const stubBelow = 0.55;
      const pTopY = yFootBot + spec.pileEmbedM;
      const pBotY = yFootBot - stubBelow;
      addCleanBox(
        fx, (pTopY + pBotY) * 0.5, fz, spec.pDia, pTopY - pBotY, spec.pDia,
        light ? 0x64748b : 0x94a3b8,
        0.50,
        light ? 0x334155 : 0xcbd5e1,
        0.55
      );
    }

    return { group, bounds };
  }

  /**
   * Build complete F1 3D rebar assembly strictly via createBarSegment + shared CylinderGeometry cache.
   * Supports both pCount === 0 (2D X/Z Bottom+Top Mesh) and pCount === 1 (Option ค Full Cage).
   */
  function buildFootingRebar3D(spec, opts) {
    const o = opts || {};
    const fx = Number(o.fx) || 0;
    const fz = Number(o.fz) || 0;
    const yFootTop = (o.yFootTop != null) ? Number(o.yFootTop) : -1.20;
    const yFootBot = yFootTop - spec.d;
    const showMainBars = o.showMainBars !== false;
    const showStirrups = o.showStirrups !== false;
    const showPileDowels = o.showPileDowels !== false;
    const radialSegs = o.radialSegs || (window.innerWidth < 768 ? 6 : 8);

    const group = new THREE.Group();
    group.name = 'r3d_f1_rebar';
    const bounds = new THREE.Box3();
    let barCount = 0;

    const _roleForColor = (hex) => {
      if (hex === COLORS.botMesh) return 'cage';
      if (hex === COLORS.topMesh) return 'ties';
      if (hex === COLORS.dowel) return 'dowel';
      return 'starter';
    };
    const addBar = (p1, p2, diaMm, colorHex) => {
      const m = createBarSegment(p1, p2, diaMm, colorHex, radialSegs);
      if (!m) return;
      m.userData.f1Role = _roleForColor(colorHex);
      group.add(m);
      bounds.expandByPoint(new THREE.Vector3(p1[0], p1[1], p1[2]));
      bounds.expandByPoint(new THREE.Vector3(p2[0], p2[1], p2[2]));
      barCount++;
    };
    const addBent = (pts, diaMm, colorHex) => {
      const g = createBentSegments(pts, diaMm, colorHex, radialSegs);
      if (!g.children.length) return;
      g.userData.f1Role = _roleForColor(colorHex);
      group.add(g);
      pts.forEach(p => bounds.expandByPoint(new THREE.Vector3(p[0], p[1], p[2])));
      barCount++;
    };

    const dBarM = spec.botDiaMm / 1000;
    const dTopM = spec.topDiaMm / 1000;
    const dRingM = spec.tieDiaMm / 1000;
    const halfClearW = Math.max(0.10, (spec.w - 2 * spec.covSide) / 2);
    const halfClearL = Math.max(0.10, (spec.l - 2 * spec.covSide) / 2);

    let yStarterSeat;
    const tiers = [];
    let specType = '';

    if (spec.pCount === 0) {
      // Spread Footing: Clean 2D X/Z Bottom + Top Mesh (ZERO footing-sized hoops!)
      const yBotX = yFootBot + spec.covSide + dBarM * 0.5;
      const yBotZ = yBotX + dBarM;
      const yTopX = Math.max(yBotZ + 2 * dBarM + 0.04, yFootTop - spec.covSide - dTopM * 0.5);
      const yTopZ = yTopX - dTopM;

      if (showMainBars) {
        for (let k = 0; k < spec.botNX; k++) {
          const zOff = spec.botNX > 1 ? (-halfClearL + (2 * halfClearL * k) / (spec.botNX - 1)) : 0;
          addBar([fx - halfClearW, yBotX, fz + zOff], [fx + halfClearW, yBotX, fz + zOff], spec.botDiaMm, COLORS.botMesh);
        }
        for (let k = 0; k < spec.botNZ; k++) {
          const xOff = spec.botNZ > 1 ? (-halfClearW + (2 * halfClearW * k) / (spec.botNZ - 1)) : 0;
          addBar([fx + xOff, yBotZ, fz - halfClearL], [fx + xOff, yBotZ, fz + halfClearL], spec.botDiaMm, COLORS.botMesh);
        }
        if (spec.hasTopMesh) {
          for (let k = 0; k < spec.topNX; k++) {
            const zOff = spec.topNX > 1 ? (-halfClearL + (2 * halfClearL * k) / (spec.topNX - 1)) : 0;
            addBar([fx - halfClearW, yTopX, fz + zOff], [fx + halfClearW, yTopX, fz + zOff], spec.topDiaMm, COLORS.topMesh);
          }
          for (let k = 0; k < spec.topNZ; k++) {
            const xOff = spec.topNZ > 1 ? (-halfClearW + (2 * halfClearW * k) / (spec.topNZ - 1)) : 0;
            addBar([fx + xOff, yTopZ, fz - halfClearL], [fx + xOff, yTopZ, fz + halfClearL], spec.topDiaMm, COLORS.topMesh);
          }
        }
      }
      yStarterSeat = yBotZ + dBarM * 0.5 + (spec.colMainDiaMm / 2000) + 0.002;
      specType = 'ตะแกรง 2 มิติ (บน–ล่าง, ไม่มีปลอกรอบฐาน)';
      tiers.push({ code: `${spec.tag} Bot`, group: 'footCage', color: COLORS.botMesh, spec: spec.botLabel, role: 'ตะแกรงล่าง 2 มิติ (X/Z)' });
      if (spec.hasTopMesh) {
        tiers.push({ code: `${spec.tag} Top`, group: 'footTieF1', color: COLORS.topMesh, spec: spec.topLabel, role: 'ตะแกรงบน 2 มิติ (X/Z)' });
      }
    } else {
      // 1-Pile Footing (Option ค) — EXACT 1:1 3D extrusion of user's Section A-A (F1) photo:
      // 1) Full-height Blue outer perimeter vertical legs from T-cover down to B+cover (stopping cleanly outside pile faces)
      // 2) Raised Blue horizontal bottom mat (X + Z straight grid) cleanly ABOVE the 25 cm embedded pile head
      // 3) 5 snug Orange F1d perimeter rings distributed evenly from T-cover to B+cover (wrapping outside full-height blue legs)
      // 4) Green column starters descending to rest cleanly ABOVE the raised blue mat with 90-deg outward L-hooks
      // 5) Purple visual-only 12D pile dowels emerging from inside pile core into upper-mid cage
      const hoopGap = dBarM * 0.5 + dRingM * 0.5 + 0.001;
      const cw = Math.max(0.10, halfClearW - dBarM * 0.5 - hoopGap);
      const cl = Math.max(0.10, halfClearL - dBarM * 0.5 - hoopGap);
      const yTop = yFootTop - spec.covSide - dBarM * 0.5;
      const yBotFull = yFootBot + spec.covSide + dBarM * 0.5;
      const pTopY = yFootBot + spec.pileEmbedM;
      // Raised bottom mat strictly above the 25 cm embedded pile head
      const yMatX = Math.min(yTop - 0.14, Math.max(yBotFull + 0.04, pTopY + 0.015 + dBarM * 0.5));
      const yMatZ = yMatX + dBarM;
      const yTopZ = yTop - dBarM;
      const rInBar = (dBarM <= 0.016 ? 3.0 : 4.0) * dBarM;
      const rCLBar = rInBar + dBarM * 0.5; // Standard ACI/EIT centerline bend radius (rIn + d/2)
      const straightExt12d = 12 * dBarM;   // >= 12d straight extension AFTER the 90-deg bend radius
      const hookReach12d = rCLBar + straightExt12d;
      const pileClearHalf = spec.pDia * 0.5 + 0.025; // bottom inward hook stops cleanly OUTSIDE solid pile face
      // Clamped strictly inside concrete cover (no opposite-hook overlap) & clear of embedded pile head
      const tipX = Math.min(hookReach12d, Math.max(rCLBar + 0.06, cw - 0.015));
      const tipZ = Math.min(hookReach12d, Math.max(rCLBar + 0.06, cl - 0.015));
      const botInX = Math.min(hookReach12d, Math.max(rCLBar + 0.03, cw - pileClearHalf));
      const botInZ = Math.min(hookReach12d, Math.max(rCLBar + 0.03, cl - pileClearHalf));

      // Pure straight-chord 90-deg arc fillet (uses createBarSegment + shared CylinderGeometry, zero TubeGeometry)
      const filletBlueCage = (pts, rCL) => {
        if (!Array.isArray(pts) || pts.length < 3 || rCL <= 0.002) return pts;
        const out = [pts[0]];
        const arcSegs = 4;
        for (let i = 1; i < pts.length - 1; i++) {
          const p0 = new THREE.Vector3(pts[i - 1][0], pts[i - 1][1], pts[i - 1][2]);
          const p1 = new THREE.Vector3(pts[i][0], pts[i][1], pts[i][2]);
          const p2 = new THREE.Vector3(pts[i + 1][0], pts[i + 1][1], pts[i + 1][2]);
          const v1 = new THREE.Vector3().subVectors(p0, p1);
          const v2 = new THREE.Vector3().subVectors(p2, p1);
          const l1 = v1.length(), l2 = v2.length();
          if (l1 < 0.004 || l2 < 0.004) { out.push(pts[i]); continue; }
          const rEff = Math.min(rCL, l1 * 0.48, l2 * 0.48);
          v1.multiplyScalar(1 / l1);
          v2.multiplyScalar(1 / l2);
          const t1 = p1.clone().addScaledVector(v1, rEff);
          const t2 = p1.clone().addScaledVector(v2, rEff);
          const center = t1.clone().addScaledVector(v2, rEff);
          const u1 = new THREE.Vector3().subVectors(t1, center);
          const u2 = new THREE.Vector3().subVectors(t2, center);
          for (let s = 0; s <= arcSegs; s++) {
            const ang = (Math.PI * 0.5) * (s / arcSegs);
            const pt = center.clone().addScaledVector(u1, Math.cos(ang)).addScaledVector(u2, Math.sin(ang));
            out.push([pt.x, pt.y, pt.z]);
          }
        }
        out.push(pts[pts.length - 1]);
        return out;
      };

      if (showMainBars) {
        // A) Full-height Blue outer side legs (X-faces at ±cw, distributed along Z)
        for (let k = 0; k < spec.botNX; k++) {
          const zOff = spec.botNX > 1 ? (-cl + (2 * cl * k) / (spec.botNX - 1)) : 0;
          // Left full-height leg: >=12d top inward hook + rCL bend -> down to B+cover -> rCL bend + bottom inward hook clear of pile
          addBent(filletBlueCage([
            [fx - cw + tipX, yTop, fz + zOff],
            [fx - cw, yTop, fz + zOff],
            [fx - cw, yBotFull, fz + zOff],
            [fx - cw + botInX, yBotFull, fz + zOff]
          ], rCLBar), spec.botDiaMm, COLORS.botMesh);
          // Right full-height leg
          addBent(filletBlueCage([
            [fx + cw - tipX, yTop, fz + zOff],
            [fx + cw, yTop, fz + zOff],
            [fx + cw, yBotFull, fz + zOff],
            [fx + cw - botInX, yBotFull, fz + zOff]
          ], rCLBar), spec.botDiaMm, COLORS.botMesh);
          // Raised horizontal X-mat bar cleanly ABOVE pile cut-off
          addBar([fx - cw, yMatX, fz + zOff], [fx + cw, yMatX, fz + zOff], spec.botDiaMm, COLORS.botMesh);
        }

        // B) Full-height Blue outer side legs (Z-faces at ±cl, distributed along X)
        for (let k = 0; k < spec.botNZ; k++) {
          const xOff = spec.botNZ > 1 ? (-cw + (2 * cw * k) / (spec.botNZ - 1)) : 0;
          // Front full-height leg (-cl)
          addBent(filletBlueCage([
            [fx + xOff, yTopZ, fz - cl + tipZ],
            [fx + xOff, yTopZ, fz - cl],
            [fx + xOff, yBotFull + dBarM, fz - cl],
            [fx + xOff, yBotFull + dBarM, fz - cl + botInZ]
          ], rCLBar), spec.botDiaMm, COLORS.botMesh);
          // Back full-height leg (+cl)
          addBent(filletBlueCage([
            [fx + xOff, yTopZ, fz + cl - tipZ],
            [fx + xOff, yTopZ, fz + cl],
            [fx + xOff, yBotFull + dBarM, fz + cl],
            [fx + xOff, yBotFull + dBarM, fz + cl - botInZ]
          ], rCLBar), spec.botDiaMm, COLORS.botMesh);
          // Raised horizontal Z-mat bar cleanly ABOVE pile cut-off
          addBar([fx + xOff, yMatZ, fz - cl], [fx + xOff, yMatZ, fz + cl], spec.botDiaMm, COLORS.botMesh);
        }
      }

      // C) 5 snug Orange F1d perimeter confining ties distributed evenly along FULL footing height (B+cover -> T-cover)
      if (showStirrups) {
        const hw = cw + hoopGap, hl = cl + hoopGap;
        const yTieMin = yBotFull + 0.025;
        const yTieMax = yTop - 0.025;
        for (let r = 0; r < spec.rCnt; r++) {
          const yr = yTieMin + ((yTieMax - yTieMin) * r) / Math.max(1, spec.rCnt - 1);
          addBent([
            [fx - hw, yr, fz - hl],
            [fx + hw, yr, fz - hl],
            [fx + hw, yr, fz + hl],
            [fx - hw, yr, fz + hl],
            [fx - hw, yr, fz - hl]
          ], spec.tieDiaMm, COLORS.topMesh);
        }
      }

      // D) Visual-only Pile Dowels (12D) emerging from inside grey pile core into upper-mid cage
      if (showPileDowels) {
        const dowelMm = 12;
        const dowelOff = Math.max(0.024, spec.pDia * 0.165);
        const dowelBotY = pTopY - 0.30;
        const dowelTopY = Math.max(yMatZ + 0.08, Math.min(yTop - 0.065, yMatZ + (yTop - yMatZ) * 0.65));
        const hookOut = Math.min(Math.max(0.12, 12 * dowelMm / 1000), Math.min(cw, cl) * 0.55);
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz]) => {
          const bx = fx + sx * dowelOff, bz = fz + sz * dowelOff;
          const rx = sx * Math.SQRT1_2, rz = sz * Math.SQRT1_2;
          addBent([
            [bx, dowelBotY, bz],
            [bx, dowelTopY, bz],
            [bx + rx * hookOut, dowelTopY, bz + rz * hookOut]
          ], dowelMm, COLORS.dowel);
        });
      }

      yStarterSeat = yMatZ + dBarM * 0.5 + (spec.colMainDiaMm / 2000) + 0.004;
      specType = 'แบบ (ค) ตะกร้อเต็มลูก';
      tiers.push({ code: `${spec.tag}a+b`, group: 'footCage', color: COLORS.botMesh, spec: spec.botLabel, role: 'ตะกร้อเต็มลูก (ล่าง–ตั้ง–บน)' });
      tiers.push({ code: `${spec.tag}d`, group: 'footTieF1', color: COLORS.topMesh, spec: spec.f1dLabel, role: 'ปลอกรัดรอบนอก 5 ชั้น' });
    }

    // Green Column Starter Bars (terminate cleanly inside column stub, rest on bottom mat + 90-deg outward L-hook)
    const pCov = 0.035;
    const pHX = Math.max(0.04, spec.colW * 0.5 - pCov - spec.colTieDiaMm / 1000 - spec.colMainDiaMm / 2000);
    const pHZ = Math.max(0.04, spec.colL * 0.5 - pCov - spec.colTieDiaMm / 1000 - spec.colMainDiaMm / 2000);
    const colTopY = yFootTop + spec.colH - 0.02;
    if (showMainBars) {
      const availOut = Math.max(0.10, Math.min(halfClearW - pHX, halfClearL - pHZ) - 0.015);
      const hookLen = Math.min(Math.max(0.15, 12 * spec.colMainDiaMm / 1000), availOut);
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz]) => {
        const ox = sx * pHX, oz = sz * pHZ;
        addBent([
          [fx + ox + sx * hookLen, yStarterSeat, fz + oz],
          [fx + ox, yStarterSeat, fz + oz],
          [fx + ox, colTopY, fz + oz]
        ], spec.colMainDiaMm, COLORS.starter);
      });
    }

    // Column Ties — STRICTLY inside column shaft above footing (3 clean ties matching Section A-A)
    if (showStirrups) {
      const thw = pHX + 0.006, thl = pHZ + 0.006;
      const yStart = yFootTop + 0.06;
      const yEnd = yFootTop + spec.colH - 0.06;
      const nColTies = Math.max(2, Math.min(4, Math.floor((yEnd - yStart) / spec.colTieSpace) + 1));
      for (let ci = 0; ci < nColTies; ci++) {
        const yt = nColTies > 1 ? (yStart + ((yEnd - yStart) * ci) / (nColTies - 1)) : ((yStart + yEnd) * 0.5);
        addBent([
          [fx - thw, yt, fz - thl],
          [fx + thw, yt, fz - thl],
          [fx + thw, yt, fz + thl],
          [fx - thw, yt, fz + thl],
          [fx - thw, yt, fz - thl]
        ], spec.colTieDiaMm, COLORS.colTie);
      }
    }

    const meta = {
      tag: spec.tag,
      size: `${spec.w.toFixed(2)}×${spec.l.toFixed(2)}×${spec.d.toFixed(2)}`,
      pCount: spec.pCount,
      pileEmbedM: spec.pCount > 0 ? spec.pileEmbedM : null,
      pileSize: spec.pileSize,
      specType,
      spec,
      cx: fx, cy: yFootBot + spec.d * 0.5, cz: fz,
      yTop: yFootTop, yBot: yFootBot,
      w: spec.w, l: spec.l, d: spec.d,
      tiers
    };

    return { group, bounds, barCount, meta };
  }

  /**
   * Frame the 3D camera cleanly onto the footing bounding box / object.
   */
  function fitCameraToFooting(camera, controls, targetOrBounds, preset) {
    if (!camera || !targetOrBounds || typeof THREE === 'undefined') return;
    let box;
    if (targetOrBounds instanceof THREE.Box3) {
      box = targetOrBounds.clone();
    } else if (typeof targetOrBounds.isObject3D === 'boolean' || targetOrBounds.isObject3D) {
      box = new THREE.Box3().setFromObject(targetOrBounds);
    } else {
      return;
    }
    if (box.isEmpty()) return;

    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);
    // Keep footing body prominently centered above bottom overlay panels
    center.y = box.min.y + size.y * 0.38;
    const radius = Math.max(0.35, size.length() * 0.5);
    const fovRad = (camera.fov || 42) * Math.PI / 180;
    const dist = (radius / Math.sin(fovRad * 0.5)) * 1.04;

    const mode = String(preset || 'iso').toLowerCase();
    const dir = new THREE.Vector3(1.0, 0.45, 1.0);
    if (mode === 'top') dir.set(0.01, 1.0, 0.01);
    else if (mode === 'front') dir.set(0, 0.08, 1.0);
    else if (mode === 'side') dir.set(1.0, 0.08, 0);
    dir.normalize();

    camera.position.copy(center).addScaledVector(dir, dist);
    camera.near = Math.max(0.02, dist * 0.02);
    camera.far = Math.max(50, dist * 12);
    camera.updateProjectionMatrix();
    if (controls && controls.target) {
      controls.target.copy(center);
      if (typeof controls.update === 'function') controls.update();
    } else {
      camera.lookAt(center);
    }
  }

  /**
   * Build standalone 3-pile chamfered-hex footing F3 (E.K. DESIGN style):
   * - Chamfered equilateral-triangle plan (2.586 x 2.239 m), depth 0.90 m
   * - Lean concrete 0.05 m + Compacted sand 0.10 m + 3 I-Piles 0.40x0.40 m (S = 1.20 m)
   * - 3-way fan reinforcement: 6-DB25 per direction across 3 stacked layers:
   *     Layer 1 (Red #DC2626, 0 deg), Layer 2 (Green #16A34A, +120 deg), Layer 3 (Blue #2563EB, -120 deg)
   * - Perimeter tie 1-DB16 (#EA580C) around hex top rim
   * - Pile dowels 4-DB16 per pile (#9333EA, visual-only, zero BOQ impact)
   * Uses createBarSegment + shared CylinderGeometry/SphereGeometry/Material cache (zero TubeGeometry).
   */
  function buildF3Footing3D(opts) {
    const o = opts || {};
    const fx = Number.isFinite(o.cx) ? o.cx : 0;
    const fz = Number.isFinite(o.cz) ? o.cz : 0;
    const yFootBot = Number.isFinite(o.yFootBot) ? o.yFootBot : -0.90;
    const h = Number.isFinite(o.d) ? o.d : 0.90;
    const yFootTop = yFootBot + h;
    const cover = Number.isFinite(o.cover) ? o.cover : 0.075;
    const leanH = 0.05;
    const sandH = 0.10;
    const pileEmbed = 0.10;
    const pileStubBelow = 0.85;
    const light = !!o.light;

    const F3_COLORS = {
      layer1: '#DC2626',   // Layer 1: Red (0 deg fan)
      layer2: '#16A34A',   // Layer 2: Green (+120 deg fan)
      layer3: '#2563EB',   // Layer 3: Blue (-120 deg fan)
      ties: '#EA580C',     // Perimeter tie 1-DB16: Orange
      dowel: '#9333EA',    // Dowel 4-DB16 per pile: Purple (visual-only)
      concrete: '#64748b'
    };

    const group = new THREE.Group();
    group.name = 'rc_f3_footing_root';
    const bounds = new THREE.Box3();
    let barCount = 0;

    // Exact chamfered-equilateral-triangle hex vertices (centroid at 0,0; width 2.586m, height 2.239m)
    const hexPts = [
      [-0.3465, -1.2930], // V0: top-left
      [ 0.3465, -1.2930], // V1: top-right
      [ 1.2930,  0.3465], // V2: right-mid
      [ 0.9465,  0.9465], // V3: bot-right
      [-0.9465,  0.9465], // V4: bot-left
      [-1.2930,  0.3465]  // V5: left-mid
    ];
    // 3 Pile centers (equilateral triangle, spacing S = 1.200 m)
    const pileCenters = [
      [ 0.000, -0.693],
      [-0.600,  0.346],
      [ 0.600,  0.346]
    ];

    const makeHexShape = (scaleOrInset) => {
      const sh = new THREE.Shape();
      // Compute inset by moving each vertex toward centroid by inset distance
      const pts = hexPts.map(([x, z]) => {
        if (!scaleOrInset) return [x, -z];
        const r = Math.hypot(x, z) || 1;
        const factor = Math.max(0.1, (r - scaleOrInset) / r);
        return [x * factor, -z * factor];
      });
      sh.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]);
      sh.closePath();
      return sh;
    };

    const addExtrudedHex = (parent, yMin, height, colorHex, opacity, edgeHex, edgeOp) => {
      const shape = makeHexShape(0);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
      geo.rotateX(-Math.PI / 2); // Extrude +Z -> +Y (Shape Y -> -Z, matching -z above)
      const mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        transparent: opacity < 0.99,
        opacity,
        roughness: 0.85,
        metalness: 0.05,
        depthWrite: opacity >= 0.99
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(fx, yMin, fz);
      parent.add(mesh);
      bounds.expandByObject(mesh);
      if (edgeHex != null) {
        const eGeo = new THREE.EdgesGeometry(geo);
        const eMat = new THREE.LineBasicMaterial({
          color: edgeHex,
          transparent: true,
          opacity: edgeOp
        });
        const wire = new THREE.LineSegments(eGeo, eMat);
        wire.position.set(fx, yMin, fz);
        parent.add(wire);
      }
    };

    // 1) Concrete / Lean / Sand / 3 I-Piles group (tagged f1Role = 'concrete')
    const concGroup = new THREE.Group();
    concGroup.name = 'rc_f3_concrete';
    concGroup.userData.f1Role = 'concrete';

    // Translucent 0.90m cap concrete
    addExtrudedHex(
      concGroup, yFootBot, h,
      light ? 0xcbd5e1 : 0x94a3b8,
      light ? 0.16 : 0.14,
      light ? 0x475569 : 0x94a3b8,
      light ? 0.35 : 0.30
    );
    // Lean concrete 0.05m
    addExtrudedHex(concGroup, yFootBot - leanH, leanH, 0x94a3b8, 0.55, 0x475569, 0.45);
    // Compacted sand 0.10m
    addExtrudedHex(concGroup, yFootBot - leanH - sandH, sandH, 0xd6b888, 0.65, 0x92400e, 0.40);

    // 3 I-Piles (0.40 x 0.40 m) with I-section profile
    const makeIPileShape = () => {
      const s = 0.20; // half of 0.40m
      const flT = 0.095;
      const webH = 0.065;
      const sh = new THREE.Shape();
      sh.moveTo(-s, -s);
      sh.lineTo( s, -s);
      sh.lineTo( s, -s + flT);
      sh.lineTo( webH, -s + flT);
      sh.lineTo( webH,  s - flT);
      sh.lineTo( s,  s - flT);
      sh.lineTo( s,  s);
      sh.lineTo(-s,  s);
      sh.lineTo(-s,  s - flT);
      sh.lineTo(-webH,  s - flT);
      sh.lineTo(-webH, -s + flT);
      sh.lineTo(-s, -s + flT);
      sh.closePath();
      return sh;
    };
    const pileShape = makeIPileShape();
    const pileTotalH = pileStubBelow + sandH + leanH + pileEmbed;
    const pileGeo = new THREE.ExtrudeGeometry(pileShape, { depth: pileTotalH, bevelEnabled: false });
    pileGeo.rotateX(-Math.PI / 2);
    const pileMat = new THREE.MeshStandardMaterial({
      color: light ? 0x94a3b8 : 0x64748b,
      transparent: true,
      opacity: 0.72,
      roughness: 0.85,
      metalness: 0.05
    });
    const pileEdgeGeo = new THREE.EdgesGeometry(pileGeo);
    const pileEdgeMat = new THREE.LineBasicMaterial({
      color: light ? 0x334155 : 0xcbd5e1,
      transparent: true,
      opacity: 0.50
    });
    const yPileBot = yFootBot - leanH - sandH - pileStubBelow;
    pileCenters.forEach(([px, pz]) => {
      const pm = new THREE.Mesh(pileGeo, pileMat);
      pm.position.set(fx + px, yPileBot, fz + pz);
      concGroup.add(pm);
      bounds.expandByObject(pm);
      const pw = new THREE.LineSegments(pileEdgeGeo, pileEdgeMat);
      pw.position.set(fx + px, yPileBot, fz + pz);
      concGroup.add(pw);
    });

    // Translucent column stub (0.40 x 0.60 m) at centroid
    const colStubH = 0.42;
    const colGeo = new THREE.BoxGeometry(0.40, colStubH, 0.60);
    const colMat = new THREE.MeshStandardMaterial({
      color: light ? 0xcbd5e1 : 0x94a3b8,
      transparent: true,
      opacity: 0.16,
      roughness: 0.85,
      depthWrite: false
    });
    const colMesh = new THREE.Mesh(colGeo, colMat);
    colMesh.position.set(fx, yFootTop + colStubH * 0.5, fz);
    concGroup.add(colMesh);
    const colWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(colGeo),
      new THREE.LineBasicMaterial({ color: light ? 0x475569 : 0x94a3b8, transparent: true, opacity: 0.35 })
    );
    colWire.position.copy(colMesh.position);
    concGroup.add(colWire);
    bounds.expandByObject(colMesh);

    group.add(concGroup);

    // Helper: add bent bar tagged with role using shared CylinderGeometry/SphereGeometry cache
    const rebarGroup = new THREE.Group();
    rebarGroup.name = 'rc_f3_rebar';

    const _filletF3Pts = (pts, rCL, segs) => {
      if (!Array.isArray(pts) || pts.length < 3 || rCL <= 0.002) return pts;
      const nSeg = Math.max(2, segs || 3);
      const out = [pts[0]];
      for (let i = 1; i < pts.length - 1; i++) {
        const prev = pts[i - 1], curr = pts[i], next = pts[i + 1];
        const v1 = [prev[0] - curr[0], prev[1] - curr[1], prev[2] - curr[2]];
        const v2 = [next[0] - curr[0], next[1] - curr[1], next[2] - curr[2]];
        const l1 = Math.hypot(v1[0], v1[1], v1[2]);
        const l2 = Math.hypot(v2[0], v2[1], v2[2]);
        if (l1 < 0.005 || l2 < 0.005) { out.push(curr); continue; }
        const u1 = [v1[0] / l1, v1[1] / l1, v1[2] / l1];
        const u2 = [v2[0] / l2, v2[1] / l2, v2[2] / l2];
        const dot = Math.max(-0.999, Math.min(0.999, u1[0] * u2[0] + u1[1] * u2[1] + u1[2] * u2[2]));
        const halfAng = Math.acos(dot) * 0.5;
        const tanHalf = Math.tan(halfAng);
        if (!Number.isFinite(tanHalf) || tanHalf < 0.05) { out.push(curr); continue; }
        const tMax = Math.min(l1 * 0.42, l2 * 0.42);
        const tDist = Math.min(rCL / tanHalf, tMax);
        const pStart = [curr[0] + u1[0] * tDist, curr[1] + u1[1] * tDist, curr[2] + u1[2] * tDist];
        const pEnd = [curr[0] + u2[0] * tDist, curr[1] + u2[1] * tDist, curr[2] + u2[2] * tDist];
        for (let k = 0; k <= nSeg; k++) {
          const s = k / nSeg;
          const om = 1 - s;
          out.push([
            om * om * pStart[0] + 2 * om * s * curr[0] + s * s * pEnd[0],
            om * om * pStart[1] + 2 * om * s * curr[1] + s * s * pEnd[1],
            om * om * pStart[2] + 2 * om * s * curr[2] + s * s * pEnd[2]
          ]);
        }
      }
      out.push(pts[pts.length - 1]);
      return out;
    };

    const addRoleBent = (pts, diaMm, colorHex, role) => {
      const dM = Math.max(0.010, (Number(diaMm) || 16) / 1000);
      const rIn = dM * 3.0; // ACI/EIT standard bend radius for DB16-DB25
      const rCL = rIn + dM * 0.5;
      const filleted = _filletF3Pts(pts, rCL, 3);
      const b = createBentSegments(filleted, dM * 0.5, colorHex, 10);
      if (b) {
        b.userData.f1Role = role;
        rebarGroup.add(b);
        barCount++;
        for (let i = 0; i < filleted.length; i++) {
          bounds.expandByPoint(new THREE.Vector3(filleted[i][0], filleted[i][1], filleted[i][2]));
        }
      }
    };

    const rotXZ = (x, z, angRad) => {
      const c = Math.cos(angRad), s = Math.sin(angRad);
      return [x * c - z * s, x * s + z * c];
    };

    // 2) 3-Way Fan Reinforcement: 6-DB25 per direction across 3 stacked layers
    // Base orientation (0 deg, Layer 1 Red): fans from Top chamfer edge (z = -1.293 + cov)
    // outward to Bottom edge (z = +0.9465 - cov) + bottom chamfer corners, bent up 90° to yTop - cov with inward top hook.
    const dMainM = 0.025;
    const yBase = yFootBot + pileEmbed + 0.025; // sits cleanly above 10cm pile head cut-off
    const yTopHook = yFootTop - cover - dMainM * 0.5;
    const topZ = -1.2930 + cover + dMainM * 0.5;
    const botZ =  0.9465 - cover - dMainM * 0.5;
    const topSpan = 0.3465 - cover * 0.85; // ~0.283m half-width along top chamfer
    const botSpan = 0.88;                   // fan half-width along bottom side
    const hookIn = 0.16;                    // inward 90° top hook extension

    const fanLayers = [
      { role: 'layer1', angDeg: 0,    color: F3_COLORS.layer1, yOff: 0 },
      { role: 'layer2', angDeg: 120,  color: F3_COLORS.layer2, yOff: dMainM + 0.005 },
      { role: 'layer3', angDeg: -120, color: F3_COLORS.layer3, yOff: (dMainM + 0.005) * 2 }
    ];

    fanLayers.forEach(lay => {
      const ang = (lay.angDeg * Math.PI) / 180;
      const yBar = yBase + lay.yOff;
      for (let i = 0; i < 6; i++) {
        const t = i / 5; // 0..1
        const s = (t - 0.5) * 2; // -1..+1
        const x1 = s * topSpan;
        const z1 = topZ;
        // Outermost bars stop slightly inward in Z so they stay strictly inside the 60° chamfer corners
        const edgePull = (i === 0 || i === 5) ? 0.10 : 0.0;
        const x2 = s * botSpan;
        const z2 = botZ - edgePull;

        // Unit direction along bar from start -> end for inward top hooks
        const dx = x2 - x1, dz = z2 - z1;
        const len = Math.hypot(dx, dz) || 1;
        const ux = dx / len, uz = dz / len;

        // Local 3D path: top-hook1 -> top-bend1 -> bot-run1 -> bot-run2 -> top-bend2 -> top-hook2
        const localPts = [
          [x1 + ux * hookIn, yTopHook, z1 + uz * hookIn],
          [x1,               yTopHook, z1],
          [x1,               yBar,     z1],
          [x2,               yBar,     z2],
          [x2,               yTopHook, z2],
          [x2 - ux * hookIn, yTopHook, z2 - uz * hookIn]
        ];
        const worldPts = localPts.map(([lx, ly, lz]) => {
          const [rx, rz] = rotXZ(lx, lz, ang);
          return [fx + rx, ly, fz + rz];
        });
        addRoleBent(worldPts, 25, lay.color, lay.role);
      }
    });

    // 3) Perimeter Confining Tie: 1-DB16 (#EA580C) closed hex ring around top of vertical legs
    const tieInset = cover + 0.012;
    const yTie = yTopHook - 0.018;
    const tiePts = hexPts.map(([x, z]) => {
      const r = Math.hypot(x, z) || 1;
      const factor = Math.max(0.2, (r - tieInset) / r);
      return [fx + x * factor, yTie, fz + z * factor];
    });
    tiePts.push(tiePts[0]);
    addRoleBent(tiePts, 16, F3_COLORS.ties, 'ties');

    // 4) Pile Dowels: 4-DB16 per pile (#9333EA, visual-only overlay, zero BOQ impact)
    const dowelSpread = 0.11;
    const dowelYBot = yFootBot - 0.14;
    const dowelYTop = yFootBot + 0.48;
    const dowelHook = 0.18;
    const dCorners = [
      [-1, -1], [1, -1], [1, 1], [-1, 1]
    ];
    pileCenters.forEach(([px, pz]) => {
      dCorners.forEach(([sx, sz]) => {
        const bx = fx + px + sx * dowelSpread;
        const bz = fz + pz + sz * dowelSpread;
        const inv = 1 / Math.SQRT2;
        addRoleBent([
          [bx, dowelYBot, bz],
          [bx, dowelYTop, bz],
          [bx + sx * inv * dowelHook, dowelYTop, bz + sz * inv * dowelHook]
        ], 16, F3_COLORS.dowel, 'dowel');
      });
    });

    group.add(rebarGroup);

    const meta = {
      tag: 'F3',
      isF3Preset: true,
      size: '2.59×2.24×0.90',
      pCount: 3,
      pileEmbedM: pileEmbed,
      pileSize: '3-I 0.40×0.40',
      specType: 'F3 ฐานเข็มกลุ่ม 3 ต้น (แผ่รูปพัด 3 ทาง — E.K. DESIGN)',
      cx: fx, cy: yFootBot + h * 0.5, cz: fz,
      yTop: yFootTop, yBot: yFootBot,
      w: 2.586, l: 2.239, d: h,
      tiers: [
        { code: 'ชั้น 1', spec: '6-DB25', role: 'แผ่รูปพัด (0°)', color: F3_COLORS.layer1, group: 'f3Layer1' },
        { code: 'ชั้น 2', spec: '6-DB25', role: 'แผ่รูปพัด (+120°)', color: F3_COLORS.layer2, group: 'f3Layer2' },
        { code: 'ชั้น 3', spec: '6-DB25', role: 'แผ่รูปพัด (-120°)', color: F3_COLORS.layer3, group: 'f3Layer3' },
        { code: 'รัดรอบ', spec: '1-DB16', role: 'เหล็กรัดรอบขอบฐาน', color: F3_COLORS.ties, group: 'footTieF1' }
      ]
    };

    return { group, bounds, barCount, meta };
  }

  /**
   * Dispose all cached shared CylinderGeometry, SphereGeometry, and materials on 3D exit.
   */
  function dispose() {
    _cylGeoCache.forEach(g => { try { g.dispose(); } catch (_) {} });
    _cylGeoCache.clear();
    _elbowGeoCache.forEach(g => { try { g.dispose(); } catch (_) {} });
    _elbowGeoCache.clear();
    _matCache.forEach(m => { try { m.dispose(); } catch (_) {} });
    _matCache.clear();
  }

  window.RCPlanFootingRebar = {
    COLORS,
    resolveF1RebarSpec,
    createBarSegment,
    createBentSegments,
    buildFootingConcrete,
    buildFootingRebar3D,
    buildF3Footing3D,
    fitCameraToFooting,
    dispose,
    _getCacheStats: function () {
      return {
        cylGeos: _cylGeoCache.size,
        elbowGeos: _elbowGeoCache.size,
        mats: _matCache.size
      };
    }
  };
})();
