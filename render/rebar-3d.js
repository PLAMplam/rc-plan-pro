// =============================================================================
// === 3D REBAR STUDIO (PHASE C - v10.75) ===
// =============================================================================
// Classic global-scope script (NO ES modules) so file:// & GitHub Pages PWA work.
// Provides:
//   - R3D_COLORS
//   - collectModelRebarData3D(opts)
//   - toggleMain3DRebarStudio(active)
//   - r3dSetCameraPreset('iso' | 'top' | 'front' | 'side' | 'fit')
//   - r3dApplyLayerFilter()
//   - r3dSetJoint3DMode(active) / r3dDisposeJoint3D() / r3dCaptureJoint3DSnapshotSvg()
//   - r3dSendJointSnapshotToA3L() / r3dCopyJointSnapshotPng()
//   - exportSketchUpRubyScript(opts)
//   - exportModelGLB(opts)
//
// Strict Guardrails:
//   - Lazy-build only when 3D Rebar mode or #jd-modal 3D tab is active.
//   - InstancedMesh: 1 InstancedMesh per color group (<= 7 rebar draw calls).
//   - Always .dispose() temporary geometries, materials & InstancedMesh objects.
//   - Does NOT mutate global calculateBOQ() or ปร.4/ปร.5 totals.
//   - Offline-safe: SketchUp .rb works 100% offline; .glb degrades gracefully.
// =============================================================================

(function initRebar3DStudio() {
  'use strict';

  const R3D_COLORS = {
    beamX: '#dc2626',    // แดง — เหล็กคานแกน X
    beamY: '#d97706',    // เหลือง/ส้ม — เหล็กคานแกน Y
    secBeam: '#2563eb',  // น้ำเงิน — เหล็กคานซอย
    column: '#16a34a',   // เขียว — เหล็กยืนเสา/ตอม่อ
    stirrup: '#64748b',  // เทา — เหล็กปลอก & ปลอกแขวน
    footing: '#0d9488',   // เขียวอมฟ้า — เหล็กฐานราก (ทั่วไป/สำรอง)
    footCage: '#1d4ed8',  // น้ำเงิน — โครงตะกร้อเต็มลูก F1 แบบ (ค)
    footTieF1: '#ea580c', // ส้ม — ปลอกรัดรอบแนวนอน F1d แบบ (ค)
    footMatA: '#ea580c',  // ส้มเข้ม — ตะแกรงฐานชั้นล่าง (a)
    footMatB: '#2563eb',  // น้ำเงิน — ตะแกรงฐานชั้นกลาง (b)
    footMatC: '#9333ea',  // ม่วง — ตะแกรงฐานชั้นบน / แนวที่ 3 (c)
    footHoop: '#e11d48',  // ชมพูแดง — ปลอกรัดรอบฐาน (d)
    pileDowel: '#9333ea', // ม่วง — Dowel เข็ม (visual overlay only)
    slab: '#475569'       // เทาเข้ม — ตะแกรงเหล็กพื้น
  };

  const R3D_GROUP_LABELS = [
    ['beamX', 'คาน X'],
    ['beamY', 'คาน Y'],
    ['secBeam', 'คานซอย'],
    ['column', 'เสา/ตอม่อ'],
    ['stirrup', 'เหล็กปลอก'],
    ['footing', 'ฐานราก'],
    ['footCage', 'ตะกร้อเต็มลูก F1 (ค)'],
    ['footTieF1', 'ปลอกรัด F1d'],
    ['footMatA', 'ฐาน ชั้น a (ล่าง)'],
    ['footMatB', 'ฐาน ชั้น b (กลาง)'],
    ['footMatC', 'ฐาน ชั้น c (บน)'],
    ['footHoop', 'ปลอกรัดฐาน d'],
    ['pileDowel', 'Dowel เข็ม (Visual)'],
    ['slab', 'พื้น']
  ];

  const r3dState = {
    mainActive: false,
    scope: 'all',          // 'all' | 'floor'
    showConcrete: true,
    showMainBars: true,
    showStirrups: true,
    showSlabMesh: true,
    showPileDowels: true,
    showHookInspect: false,
    isolateFootingTag: '', // '' = show all, or 'F1'..'F5' to isolate one footing
    showFootingTags: false,
    showFootingSection: null, // null = auto (open on desktop >=768px when F1 isolated), true/false = user override
    f1RoleFilter: { cage: true, ties: true, starter: true, dowel: true, concrete: true }, // v11.26: per-group F1 rebar filter (non-destructive)
    slabDefaultApplied: false,
    camPreset: 'iso',
    // Three.js handles (Main 3D Studio)
    mainRenderer: null,
    mainScene: null,
    mainCamera: null,
    mainControls: null,
    mainContentGroup: null,
    roofSteelGroup: null,
    mainRafId: null,
    mainResizeBound: null,
    mainLastStats: null,
    // Three.js handles (Isolated #jd-modal 3D Joint Viewer)
    jdActive: false,
    jdRenderer: null,
    jdScene: null,
    jdCamera: null,
    jdControls: null,
    jdContentGroup: null,
    jdRafId: null,
    jdLastStats: null,
    toastTimer: null
  };

  function _r3dEscXml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function _r3dParseBar(specStr, defN, defDia) {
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

  function _r3dParseExtraBar(specStr) {
    if (!specStr || specStr === 'none' || !String(specStr).includes('-')) return null;
    const m = String(specStr).trim().match(/^(\d+)\s*-\s*([A-Z]{2}\d+)$/i);
    if (!m) return null;
    const n = parseInt(m[1], 10) || 0;
    if (n <= 0) return null;
    const dia = m[2].toUpperCase();
    const mm = (typeof BAR_DIA_MM !== 'undefined' && BAR_DIA_MM[dia]) || parseInt(dia.replace(/\D/g, ''), 10) || 16;
    return { n, dia, mm };
  }

  function _r3dParseTie(specStr, defDia, defSpaceM) {
    const parts = String(specStr || `${defDia}@${defSpaceM}`).split('@');
    const dia = (parts[0] || defDia).trim().toUpperCase();
    const mm = (typeof BAR_DIA_MM !== 'undefined' && BAR_DIA_MM[dia]) || parseInt(dia.replace(/\D/g, ''), 10) || 6;
    const spaceM = parseFloat(parts[1]) || defSpaceM;
    return { dia, mm, spaceM: Math.max(0.06, Math.min(0.35, spaceM)) };
  }

  function _r3dGridXPos() {
    const pts = [0];
    if (typeof gridX !== 'undefined' && Array.isArray(gridX)) {
      for (let i = 0; i < gridX.length; i++) pts.push(pts[i] + (Number(gridX[i]) || 4));
    }
    return pts;
  }

  function _r3dGridYPos() {
    const pts = [0];
    if (typeof gridY !== 'undefined' && Array.isArray(gridY)) {
      for (let j = 0; j < gridY.length; j++) pts.push(pts[j] + (Number(gridY[j]) || 4));
    }
    return pts;
  }

  function _r3dGetLevelZ(fl) {
    if (typeof LEVEL_Z !== 'undefined' && Array.isArray(LEVEL_Z) && LEVEL_Z[fl] != null) {
      return Number(LEVEL_Z[fl]);
    }
    if (fl <= 0) return -1.20;
    return (fl - 1) * 3.20;
  }

  function _r3dShowToast(msg, isWarn = false) {
    let box = document.getElementById('cp-toast');
    if (!box) return;
    box.textContent = msg;
    box.className = `fixed bottom-4 left-1/2 -translate-x-1/2 z-[10060] px-3.5 py-2 rounded-xl shadow-2xl border text-xs font-bold max-w-[92vw] text-center ${
      isWarn
        ? 'bg-amber-950/95 border-amber-500/70 text-amber-100'
        : 'bg-slate-900/95 border-emerald-500/60 text-emerald-200'
    }`;
    box.classList.remove('hidden');
    if (r3dState.toastTimer) clearTimeout(r3dState.toastTimer);
    r3dState.toastTimer = setTimeout(() => {
      if (box) box.classList.add('hidden');
    }, 4200);
  }

  function _r3dGetVersionString() {
    try {
      if (typeof getSerializableProjectData === 'function') {
        return getSerializableProjectData().version || '10.75';
      }
    } catch (_) {}
    return '10.75';
  }

  function _r3dIsLightTheme() {
    return !!(document.body && document.body.classList.contains('theme-light'));
  }

  // ===========================================================================
  // 0B) TRUE 3D FILLETED PATH (CircularArcCurve3 + buildFilletedPath) & TUBE BUILDERS
  // ===========================================================================
  function _r3dGetCircularArcClass() {
    if (typeof THREE === 'undefined' || !THREE.Curve) return null;
    if (window.CircularArcCurve3) return window.CircularArcCurve3;
    class CircularArcCurve3 extends THREE.Curve {
      constructor(center, startPt, endPt) {
        super();
        this.center = center.clone();
        this.r = startPt.distanceTo(center);
        this.u = startPt.clone().sub(center);
        const uLen = this.u.length();
        if (uLen > 1e-8) this.u.multiplyScalar(1 / uLen);
        else this.u.set(1, 0, 0);
        const vRaw = endPt.clone().sub(center);
        const vLen = vRaw.length();
        if (vLen > 1e-8) vRaw.multiplyScalar(1 / vLen);
        else vRaw.set(0, 1, 0);
        this.sweep = Math.acos(THREE.MathUtils.clamp(this.u.dot(vRaw), -1, 1));
        const normal = new THREE.Vector3().crossVectors(this.u, vRaw);
        if (normal.lengthSq() < 1e-10) {
          normal.set(0, 0, 1);
          if (Math.abs(this.u.dot(normal)) > 0.99) normal.set(0, 1, 0);
        }
        normal.normalize();
        this.v = new THREE.Vector3().crossVectors(normal, this.u).normalize();
      }
      getPoint(t, target = new THREE.Vector3()) {
        const a = t * this.sweep;
        return target
          .copy(this.center)
          .addScaledVector(this.u, Math.cos(a) * this.r)
          .addScaledVector(this.v, Math.sin(a) * this.r);
      }
    }
    window.CircularArcCurve3 = CircularArcCurve3;
    return CircularArcCurve3;
  }

  function buildFilletedPath(rawPoints, bendRadius) {
    const path = new THREE.CurvePath();
    if (!rawPoints || rawPoints.length < 2) return path;
    const ArcClass = _r3dGetCircularArcClass();
    const pts = rawPoints.map(p => (p && typeof p.clone === 'function')
      ? p.clone()
      : new THREE.Vector3(Number(p[0]) || 0, Number(p[1]) || 0, Number(p[2]) || 0));

    let cursor = pts[0].clone();
    const rReq = Math.max(0.004, Number(bendRadius) || 0.025);

    for (let i = 1; i < pts.length - 1; i++) {
      const pPrev = pts[i - 1];
      const pCurr = pts[i];
      const pNext = pts[i + 1];

      const v1 = new THREE.Vector3().subVectors(pPrev, pCurr);
      const v2 = new THREE.Vector3().subVectors(pNext, pCurr);
      const len1 = v1.length();
      const len2 = v2.length();
      if (len1 < 1e-4 || len2 < 1e-4) continue;

      v1.multiplyScalar(1 / len1);
      v2.multiplyScalar(1 / len2);
      const angle = Math.acos(THREE.MathUtils.clamp(v1.dot(v2), -1, 1));
      if (angle > Math.PI - 1e-3 || angle < 1e-3) continue; // collinear

      const halfTan = Math.tan(angle / 2);
      const halfSin = Math.sin(angle / 2);
      if (halfTan < 1e-5 || halfSin < 1e-5) continue;

      const tanDist = Math.min(rReq / halfTan, len1 * 0.45, len2 * 0.45);
      const actualR = tanDist * halfTan;
      if (tanDist < 1e-4 || actualR < 1e-4) continue;

      const t1 = pCurr.clone().addScaledVector(v1, tanDist);
      const t2 = pCurr.clone().addScaledVector(v2, tanDist);
      const bisector = new THREE.Vector3().addVectors(v1, v2);
      if (bisector.lengthSq() < 1e-10) continue;
      bisector.normalize();
      const center = pCurr.clone().addScaledVector(bisector, actualR / halfSin);

      if (cursor.distanceTo(t1) > 1e-4) path.add(new THREE.LineCurve3(cursor, t1)); // addLine
      if (ArcClass) path.add(new ArcClass(center, t1, t2));                         // addArcCurve3
      else path.add(new THREE.LineCurve3(t1, t2));
      cursor = t2;
    }

    const pLast = pts[pts.length - 1];
    if (cursor.distanceTo(pLast) > 1e-4) path.add(new THREE.LineCurve3(cursor, pLast));
    return path;
  }

  // Adaptive Tube BufferGeometry along a CurvePath:
  // Packs exact smooth segments into every CircularArcCurve3 while using 1 segment per straight LineCurve3
  // -> razor-sharp 90-deg & 135-deg circular bends with zero chord cutting AND fewer triangles on mobile!
  function _r3dBuildAdaptiveTubeGeo(path, radius, radialSegs = 8, arcSegs = 6) {
    if (!path || !path.curves || path.curves.length === 0) return null;
    const pts = [];
    const pushPt = (v) => {
      if (pts.length === 0 || pts[pts.length - 1].distanceToSquared(v) > 1e-10) {
        pts.push(v.clone());
      }
    };
    for (let cIdx = 0; cIdx < path.curves.length; cIdx++) {
      const c = path.curves[cIdx];
      const isLine = (c instanceof THREE.LineCurve3);
      const steps = isLine ? 1 : Math.max(4, arcSegs);
      if (cIdx === 0) pushPt(c.getPoint(0));
      for (let s = 1; s <= steps; s++) {
        pushPt(c.getPoint(s / steps));
      }
    }
    const nPts = pts.length;
    if (nPts < 2) return null;

    // Smooth unit tangents + parallel-transport (Bishop) frames
    const tangents = new Array(nPts);
    const segDirs = new Array(nPts - 1);
    for (let i = 0; i < nPts - 1; i++) {
      segDirs[i] = new THREE.Vector3().subVectors(pts[i + 1], pts[i]).normalize();
    }
    tangents[0] = segDirs[0].clone();
    tangents[nPts - 1] = segDirs[nPts - 2].clone();
    for (let i = 1; i < nPts - 1; i++) {
      const t = new THREE.Vector3().addVectors(segDirs[i - 1], segDirs[i]);
      if (t.lengthSq() < 1e-10) tangents[i] = segDirs[i].clone();
      else tangents[i] = t.normalize();
    }

    const normals = new Array(nPts);
    const binormals = new Array(nPts);
    const refAxis = (Math.abs(tangents[0].y) < 0.9) ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    normals[0] = new THREE.Vector3().crossVectors(tangents[0], refAxis).normalize();
    binormals[0] = new THREE.Vector3().crossVectors(tangents[0], normals[0]).normalize();
    const rotQ = new THREE.Quaternion();
    for (let i = 1; i < nPts; i++) {
      rotQ.setFromUnitVectors(tangents[i - 1], tangents[i]);
      const n = normals[i - 1].clone().applyQuaternion(rotQ);
      n.addScaledVector(tangents[i], -n.dot(tangents[i]));
      if (n.lengthSq() < 1e-10) n.copy(normals[i - 1]);
      else n.normalize();
      normals[i] = n;
      binormals[i] = new THREE.Vector3().crossVectors(tangents[i], n).normalize();
    }

    const rSegs = Math.max(5, radialSegs);
    const ringStride = rSegs + 1;
    const positions = new Float32Array(nPts * ringStride * 3);
    const normArr = new Float32Array(nPts * ringStride * 3);
    const indices = [];
    const tmpN = new THREE.Vector3();

    for (let i = 0; i < nPts; i++) {
      const p = pts[i];
      const N = normals[i];
      const B = binormals[i];
      for (let j = 0; j <= rSegs; j++) {
        const theta = (j / rSegs) * Math.PI * 2;
        const cs = Math.cos(theta), sn = Math.sin(theta);
        tmpN.set(
          cs * N.x + sn * B.x,
          cs * N.y + sn * B.y,
          cs * N.z + sn * B.z
        ).normalize();
        const idx3 = (i * ringStride + j) * 3;
        normArr[idx3] = tmpN.x;
        normArr[idx3 + 1] = tmpN.y;
        normArr[idx3 + 2] = tmpN.z;
        positions[idx3] = p.x + tmpN.x * radius;
        positions[idx3 + 1] = p.y + tmpN.y * radius;
        positions[idx3 + 2] = p.z + tmpN.z * radius;
      }
    }
    for (let i = 0; i < nPts - 1; i++) {
      for (let j = 0; j < rSegs; j++) {
        const a = i * ringStride + j;
        const b = (i + 1) * ringStride + j;
        const c = (i + 1) * ringStride + (j + 1);
        const d = i * ringStride + (j + 1);
        indices.push(a, b, d, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
    geo.setIndex(indices);
    geo.userData = { isFilletedTube: true, curveCount: path.curves.length, ringCount: nPts };
    return geo;
  }

  function _r3dBuildStirrupTubeGeo(wM, hM, dStirM, radialSegs) {
    const hw = Math.max(0.02, wM * 0.5);
    const hh = Math.max(0.02, hM * 0.5);
    const dM = Math.max(0.006, dStirM);
    // Standard ACI/EIT RB/SR24 tie/stirrup inside bend radius rIn = 2d -> centerline rCL = rIn + d/2
    const rIn = 2.0 * dM;
    const rCL = Math.min(rIn + dM * 0.5, Math.min(hw, hh) * 0.65);
    // Straight tail extension >= max(6d, 75 mm), compensating for 135-deg arc corner setback
    const hookLen = Math.max(6 * dM, 0.075);
    const tail = Math.min(hookLen + rCL * 0.65, Math.min(hw, hh) * 0.92);
    const s45 = Math.SQRT1_2;
    const dz = Math.max(dM * 0.85, 0.006); // clear longitudinal offset so 135-deg legs never Z-fight

    // Closed rectangular stirrup in local XY plane, 135-deg seismic hook at top-right (+hw, +hh)
    const rawPts = [
      new THREE.Vector3(hw - tail * s45, hh - tail * s45, -dz),
      new THREE.Vector3(hw, hh, -dz),
      new THREE.Vector3(hw, -hh, -dz * 0.35),
      new THREE.Vector3(-hw, -hh, 0),
      new THREE.Vector3(-hw, hh, dz * 0.35),
      new THREE.Vector3(hw, hh, dz),
      new THREE.Vector3(hw - tail * s45, hh - tail * s45, dz)
    ];
    const path = buildFilletedPath(rawPts, rCL);
    const stRadSegs = Math.min(radialSegs, 6);
    const geo = _r3dBuildAdaptiveTubeGeo(path, dM * 0.5, stRadSegs, 4);
    if (geo && geo.userData) {
      geo.userData.rInM = rIn;
      geo.userData.rCL = rCL;
      geo.userData.hookLen = hookLen;
      geo.userData.angleDeg = 135;
    }
    return geo;
  }

  function _r3dBuildBentBarTubeGeo(relPts, dM, bendR, radialSegs) {
    const vecs = relPts.map(p => new THREE.Vector3(p[0], p[1], p[2]));
    const path = buildFilletedPath(vecs, bendR);
    if (!path.curves.length) return null;
    return _r3dBuildAdaptiveTubeGeo(path, Math.max(0.004, dM * 0.5), radialSegs, 6);
  }

  // ===========================================================================
  // 1) UNIFIED 3D REBAR GEOMETRY COLLECTOR — collectModelRebarData3D(opts)
  // ===========================================================================
  // Right-handed Three.js coordinates (meters):
  //   X = gridX, Y = elevation Z, Z = gridY
  function collectModelRebarData3D(opts = {}) {
    const floorFilter = (opts.floorFilter === 'all' || opts.floorFilter === undefined || opts.floorFilter === null)
      ? 'all'
      : Number(opts.floorFilter);
    const includeSlabMesh = (opts.includeSlabMesh !== undefined)
      ? !!opts.includeSlabMesh
      : (typeof slabs !== 'undefined' && Array.isArray(slabs) ? slabs.length <= 25 : true);
    const includeStirrups = opts.includeStirrups !== false;
    const cropBox = opts.cropBox || null;
    const isolateFootingTag = (opts.isolateFootingTag || '').trim();

    const gx = _r3dGridXPos();
    const gy = _r3dGridYPos();
    const roofFl = (typeof getRoofFloor === 'function') ? getRoofFloor() : 3;

    const segments = [];
    const bentBars = [];
    const stirrups = [];
    const concreteBoxes = [];
    const hookInspect = { hooks: [], coreBoxes: [] };
    const hookCoreSeen = new Set();
    const footingMeta = [];
    let isolatedOnce = false;

    const inCropPt = (x, y, z, pad = 0) => {
      if (!cropBox) return true;
      return (
        x >= cropBox.min.x - pad && x <= cropBox.max.x + pad &&
        y >= cropBox.min.y - pad && y <= cropBox.max.y + pad &&
        z >= cropBox.min.z - pad && z <= cropBox.max.z + pad
      );
    };

    const segIntersectsCrop = (x1, y1, z1, x2, y2, z2) => {
      if (!cropBox) return true;
      const mnX = Math.min(x1, x2), mxX = Math.max(x1, x2);
      const mnY = Math.min(y1, y2), mxY = Math.max(y1, y2);
      const mnZ = Math.min(z1, z2), mxZ = Math.max(z1, z2);
      return !(
        mxX < cropBox.min.x || mnX > cropBox.max.x ||
        mxY < cropBox.min.y || mnY > cropBox.max.y ||
        mxZ < cropBox.min.z || mnZ > cropBox.max.z
      );
    };

    const pushSeg = (x1, y1, z1, x2, y2, z2, diaMm, group) => {
      if (!Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(z1) ||
          !Number.isFinite(x2) || !Number.isFinite(y2) || !Number.isFinite(z2)) return;
      const len = Math.hypot(x2 - x1, y2 - y1, z2 - z1);
      if (len < 0.006) return;
      if (!segIntersectsCrop(x1, y1, z1, x2, y2, z2)) return;
      // Clip mildly to cropBox if specified so cropped joint previews stay super tidy
      let ax = x1, ay = y1, az = z1, bx = x2, by = y2, bz = z2;
      if (cropBox) {
        const cl = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
        // Only clip axis-aligned segments cleanly
        if (Math.abs(y2 - y1) < 1e-4 && Math.abs(z2 - z1) < 1e-4) {
          ax = cl(ax, cropBox.min.x, cropBox.max.x);
          bx = cl(bx, cropBox.min.x, cropBox.max.x);
        } else if (Math.abs(x2 - x1) < 1e-4 && Math.abs(z2 - z1) < 1e-4) {
          ay = cl(ay, cropBox.min.y, cropBox.max.y);
          by = cl(by, cropBox.min.y, cropBox.max.y);
        } else if (Math.abs(x2 - x1) < 1e-4 && Math.abs(y2 - y1) < 1e-4) {
          az = cl(az, cropBox.min.z, cropBox.max.z);
          bz = cl(bz, cropBox.min.z, cropBox.max.z);
        }
        if (Math.hypot(bx - ax, by - ay, bz - az) < 0.006) return;
      }
      const rM = Math.max(0.005, (Number(diaMm) || 12) / 2000);
      segments.push({ x1: ax, y1: ay, z1: az, x2: bx, y2: by, z2: bz, rM, group });
    };

    // Push a continuous 3D bent bar (routed via buildFilletedPath -> cached TubeGeometry InstancedMesh)
    const pushBentBar = (rawPts, diaMm, group, bendRadiusOverride) => {
      if (!Array.isArray(rawPts) || rawPts.length < 2) return;
      const clean = [];
      let mnX = Infinity, mxX = -Infinity, mnY = Infinity, mxY = -Infinity, mnZ = Infinity, mxZ = -Infinity;
      for (let i = 0; i < rawPts.length; i++) {
        const p = rawPts[i];
        const x = Number(p[0]), y = Number(p[1]), z = Number(p[2]);
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
        if (clean.length > 0) {
          const prev = clean[clean.length - 1];
          if (Math.hypot(x - prev[0], y - prev[1], z - prev[2]) < 0.004) continue;
        }
        clean.push([x, y, z]);
        if (x < mnX) mnX = x; if (x > mxX) mxX = x;
        if (y < mnY) mnY = y; if (y > mxY) mxY = y;
        if (z < mnZ) mnZ = z; if (z > mxZ) mxZ = z;
      }
      if (clean.length < 2) return;
      if (cropBox && (mxX < cropBox.min.x || mnX > cropBox.max.x ||
          mxY < cropBox.min.y || mnY > cropBox.max.y ||
          mxZ < cropBox.min.z || mnZ > cropBox.max.z)) return;
      if (clean.length === 2) {
        pushSeg(clean[0][0], clean[0][1], clean[0][2], clean[1][0], clean[1][1], clean[1][2], diaMm, group);
        return;
      }
      const dM = Math.max(0.006, (Number(diaMm) || 12) / 1000);
      // Standard EIT/ACI centerline bend radius: 3.5d for <= DB16, 4.5d for > DB16
      const bendR = Number.isFinite(bendRadiusOverride) ? bendRadiusOverride : ((dM <= 0.016 ? 3.5 : 4.5) * dM);
      const o = clean[0];
      const relPts = clean.map(p => [p[0] - o[0], p[1] - o[1], p[2] - o[2]]);
      const key = `${group}|${Math.round(dM * 1000)}|${Math.round(bendR * 1000)}|` +
        relPts.map(p => `${Math.round(p[0] * 1000)},${Math.round(p[1] * 1000)},${Math.round(p[2] * 1000)}`).join(';');
      bentBars.push({
        ox: o[0], oy: o[1], oz: o[2],
        pts: clean,
        relPts,
        dM,
        bendR,
        group,
        key
      });
    };

    // Push a closed rounded 135-deg stirrup (cached TubeGeometry per (w, h, d) -> InstancedMesh)
    const pushStirrupLoop = (cx, cy, cz, ax, ay, az, bx, by, bz, wM, hM, diaMm, group = 'stirrup') => {
      if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(cz)) return;
      if (!Number.isFinite(wM) || !Number.isFinite(hM) || wM < 0.04 || hM < 0.04) return;
      const rad = Math.hypot(wM, hM) * 0.5;
      if (cropBox && (
        cx + rad < cropBox.min.x || cx - rad > cropBox.max.x ||
        cy + rad < cropBox.min.y || cy - rad > cropBox.max.y ||
        cz + rad < cropBox.min.z || cz - rad > cropBox.max.z
      )) return;
      const dM = Math.max(0.006, (Number(diaMm) || 6) / 1000);
      const key = `${group}|${Math.round(wM * 1000)}x${Math.round(hM * 1000)}x${Math.round(dM * 1000)}`;
      stirrups.push({
        cx, cy, cz,
        ax, ay, az,
        bx, by, bz,
        wM, hM, dM,
        group,
        key
      });
    };

    const pushBox = (cx, cy, cz, sx, sy, sz, kind, label = '') => {
      if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(cz) ||
          sx <= 0.01 || sy <= 0.01 || sz <= 0.01) return;
      if (cropBox) {
        const mnX = Math.max(cx - sx / 2, cropBox.min.x);
        const mxX = Math.min(cx + sx / 2, cropBox.max.x);
        const mnY = Math.max(cy - sy / 2, cropBox.min.y);
        const mxY = Math.min(cy + sy / 2, cropBox.max.y);
        const mnZ = Math.max(cz - sz / 2, cropBox.min.z);
        const mxZ = Math.min(cz + sz / 2, cropBox.max.z);
        if (mxX - mnX <= 0.01 || mxY - mnY <= 0.01 || mxZ - mnZ <= 0.01) return;
        concreteBoxes.push({
          cx: (mnX + mxX) / 2,
          cy: (mnY + mxY) / 2,
          cz: (mnZ + mxZ) / 2,
          sx: mxX - mnX,
          sy: mxY - mnY,
          sz: mxZ - mnZ,
          kind,
          label
        });
        return;
      }
      concreteBoxes.push({ cx, cy, cz, sx, sy, sz, kind, label });
    };

    let _hTieFlip = 0;
    const pushClosedRectH = (cx, y, cz, wx, wz, diaMm, group) => {
      // Horizontal closed stirrup/tie with rounded corners & 135-deg hooks (alternating corners)
      const flip = ((_hTieFlip++) % 2 === 0) ? 1 : -1;
      pushStirrupLoop(cx, y, cz, flip, 0, 0, 0, 0, flip, wx, wz, diaMm, group);
    };

    const zFloor0 = _r3dGetLevelZ(0); // footing bottom/reference (-1.20)
    const zFloor1 = _r3dGetLevelZ(1); // grade beam level (0.00)

    const colMap = new Map();
    if (typeof columns !== 'undefined' && Array.isArray(columns)) {
      columns.forEach(c => colMap.set(`${c.floor}_${c.i}_${c.j}`, c));
    }

    const nodeDirsMap = new Map();
    if (typeof beams !== 'undefined' && Array.isArray(beams)) {
      beams.forEach(b => {
        if (!b.start || !b.end) return;
        const di = b.end.i - b.start.i;
        const dj = b.end.j - b.start.j;
        const add = (fl, i, j, d) => {
          const k = `${fl}_${i}_${j}`;
          if (!nodeDirsMap.has(k)) nodeDirsMap.set(k, new Set());
          nodeDirsMap.get(k).add(d);
        };
        if (Math.abs(di) >= Math.abs(dj)) {
          add(b.floor, b.start.i, b.start.j, di >= 0 ? '+X' : '-X');
          add(b.floor, b.end.i, b.end.j, di >= 0 ? '-X' : '+X');
        } else {
          add(b.floor, b.start.i, b.start.j, dj >= 0 ? '+Z' : '-Z');
          add(b.floor, b.end.i, b.end.j, dj >= 0 ? '-Z' : '+Z');
        }
      });
    }

    // Track footings with explicit pedestals already generated to ensure 100% coverage
    const pedestalGeneratedAt = new Set();

    // -------------------------------------------------------------------------
    // A) FOOTINGS, PILES & GUARANTEED PEDESTALS (floorFilter === 'all' || 0)
    // -------------------------------------------------------------------------
    if ((floorFilter === 'all' || floorFilter === 0) && typeof footings !== 'undefined' && Array.isArray(footings)) {
      footings.forEach(f => {
        if (isolateFootingTag) {
          if (String(f.tag || 'F1') !== isolateFootingTag || isolatedOnce) return;
          isolatedOnce = true;
        }
        const fTagUp = String(f.tag || 'F1').toUpperCase();
        const pCount = f.pileCount || 0;
        if (opts && opts.skipF3Footings && (fTagUp === 'F3' || pCount === 3)) return;
        const fx = gx[f.i] ?? 0;
        const fz = gy[f.j] ?? 0;
        const dims = (typeof getFootingDims === 'function') ? getFootingDims(f) : { w: f.w || 1, l: f.l || 1, d: f.d || 0.4 };
        const { w, l, d } = dims;
        const det = (typeof computeFootingRebarDetail === 'function') ? computeFootingRebarDetail(f) : null;
        const covSide = 0.075;

        const yFootTop = zFloor0;
        const yFootBot = yFootTop - d;
        const yFootMid = (yFootTop + yFootBot) / 2;

        // Footing concrete shell
        pushBox(fx, yFootMid, fz, w, d, l, 'footing', f.tag || 'F1');

        // Sub-base layers directly beneath footing: lean concrete (50 mm) -> compacted sand bed (100 mm)
        const leanH = 0.05;
        const sandH = 0.10;
        const subPad = 0.10; // 50 mm projection each side
        pushBox(fx, yFootBot - leanH * 0.5, fz, w + subPad, leanH, l + subPad, 'lean', 'Lean 0.05m');
        pushBox(fx, yFootBot - leanH - sandH * 0.5, fz, w + subPad, sandH, l + subPad, 'sand', 'Sand 0.10m');

        // Pile stubs (if piled) + per-pile Dowel Bars (visual-only overlay)
        // v11.15: Lock 1-Pile F1 (Type ค full basket) embedment >= 0.15 m per Ministerial Reg. B.E. 2566
        const rawPileEmbedM = (det && det.pileEmbedM != null)
          ? det.pileEmbedM
          : (pCount === 1 ? (d >= 0.55 ? 0.25 : 0.15) : (pCount >= 2 ? 0.10 : 0));
        const pileEmbedM = (pCount === 1) ? Math.max(0.15, rawPileEmbedM) : rawPileEmbedM;
        if (pCount > 0) {
          const pSizeStr = String(f.pileSize || 'I-0.22');
          const pDia = parseFloat(pSizeStr.replace(/[^\d.]/g, '')) || 0.22;
          // Fix v11.11: getPileOffsets takes footing object (f), NOT (w, l, pCount, pDia)!
          const pOffsets = (typeof getPileOffsets === 'function') ? getPileOffsets(f) : [[0, 0]];
          const stubBelow = 0.65;
          const pTopY = yFootBot + pileEmbedM;
          const pBotY = yFootBot - stubBelow;
          const isF5 = pCount >= 5 || /F5/i.test(String(f.tag || ''));
          const dowelMm = isF5 ? 16 : 12;
          const dDowelM = dowelMm / 1000;
          const dowelRCL = (dDowelM <= 0.016 ? 3.0 : 4.0) * dDowelM + dDowelM * 0.5;
          const dowelHook12d = Math.max(0.12, 12 * dDowelM);
          const dowelOff = (pCount === 1) ? Math.max(0.024, pDia * 0.165) : Math.max(0.032, pDia * 0.28);
          const dowelEmbedIntoPile = 0.30;
          const yF1CageBase = yFootBot + pileEmbedM + 0.015;
          const yF1CageTop = yFootTop - covSide - dDowelM * 0.5;
          const dowelTopY = (pCount === 1)
            ? Math.max(pTopY + 0.12, Math.min(yF1CageTop - 0.068, yF1CageBase + Math.max(0.12, (yF1CageTop - yF1CageBase) * 0.66)))
            : Math.min(yFootTop - covSide - dDowelM * 0.5, pTopY + Math.max(0.18, d - pileEmbedM - covSide - 0.02));
          const dowelBotY = Math.max(pBotY + 0.06, pTopY - dowelEmbedIntoPile);
          const dowelHookLen = Math.min(dowelHook12d, Math.max(0.08, Math.min(w, l) * 0.26));

          pOffsets.forEach(([ox, oz]) => {
            const px = fx + ox;
            const pz = fz + oz;
            pushBox(px, (pTopY + pBotY) / 2, pz, pDia, pTopY - pBotY, pDia, 'pile', pSizeStr);
            // 4 dowel bars per pile emerging from pile head into footing body with 12D bent hooks (rotated/offset clear of column starters)
            const corners = [
              [-dowelOff, -dowelOff], [dowelOff, -dowelOff],
              [dowelOff, dowelOff], [-dowelOff, dowelOff]
            ];
            corners.forEach(([dxD, dzD]) => {
              const bx = px + dxD;
              const bz = pz + dzD;
              // Radial outward bend direction inside footing (away from pile center)
              const dirLen = Math.hypot(dxD, dzD) || 1;
              const rx = dxD / dirLen;
              const rz = dzD / dirLen;
              // Clamp horizontal hook tip safely inside footing side cover
              const maxOutX = rx > 0 ? Math.max(0.04, (fx + w * 0.5 - covSide) - bx) : Math.max(0.04, bx - (fx - w * 0.5 + covSide));
              const maxOutZ = rz > 0 ? Math.max(0.04, (fz + l * 0.5 - covSide) - bz) : Math.max(0.04, bz - (fz - l * 0.5 + covSide));
              const effOut = Math.min(dowelHookLen, maxOutX / Math.max(0.2, Math.abs(rx)), maxOutZ / Math.max(0.2, Math.abs(rz)));
              const botFoot = (pCount === 1) ? 0.25 : 0.65;
              pushBentBar([
                [bx + rx * effOut * botFoot, dowelBotY, bz + rz * effOut * botFoot],
                [bx, dowelBotY, bz],
                [bx, dowelTopY, bz],
                [bx + rx * effOut, dowelTopY, bz + rz * effOut]
              ], dowelMm, 'pileDowel', dowelRCL);
            });
          });
        }

        // Footing Rebar (v11.22):
        // - pCount === 0 (Spread Footing): clean 2D X/Z straight Bottom + Top Mesh (ZERO footing-sized hoops!)
        // - pCount === 1 (1-Pile Footing Option ค): raised Blue Full Cage above 25 cm pile head + 5 snug Orange F1d ties
        const fTagCur = String(f.tag || 'F1');
        if (pCount === 0) {
          const botInfo = _r3dParseBar(f.botBar ? `1-${f.botBar}` : '1-DB12', 1, 'DB12');
          const barDiaMm = botInfo.mm;
          const dBarM = barDiaMm / 1000;
          const bSp = Math.max(0.10, parseFloat(f.botSpace) || 0.15);
          const halfClearW = Math.max(0.10, (w - 2 * covSide) / 2);
          const halfClearL = Math.max(0.10, (l - 2 * covSide) / 2);
          const yBotX = yFootBot + covSide + dBarM * 0.5;
          const yBotZ = yBotX + dBarM;
          const yTopX = Math.max(yBotZ + 2 * dBarM + 0.04, yFootTop - covSide - dBarM * 0.5);
          const yTopZ = yTopX - dBarM;
          const hasTopMesh = (yTopZ - yBotZ >= 0.06);
          const nX = Math.max(4, Math.min(8, Math.ceil((2 * halfClearL) / bSp) + 1));
          const nZ = Math.max(4, Math.min(8, Math.ceil((2 * halfClearW) / bSp) + 1));

          for (let k = 0; k < nX; k++) {
            const zOff = nX > 1 ? (-halfClearL + (2 * halfClearL * k) / (nX - 1)) : 0;
            pushSeg(fx - halfClearW, yBotX, fz + zOff, fx + halfClearW, yBotX, fz + zOff, barDiaMm, 'footCage');
          }
          for (let k = 0; k < nZ; k++) {
            const xOff = nZ > 1 ? (-halfClearW + (2 * halfClearW * k) / (nZ - 1)) : 0;
            pushSeg(fx + xOff, yBotZ, fz - halfClearL, fx + xOff, yBotZ, fz + halfClearL, barDiaMm, 'footCage');
          }
          if (hasTopMesh) {
            for (let k = 0; k < nX; k++) {
              const zOff = nX > 1 ? (-halfClearL + (2 * halfClearL * k) / (nX - 1)) : 0;
              pushSeg(fx - halfClearW, yTopX, fz + zOff, fx + halfClearW, yTopX, fz + zOff, barDiaMm, 'footTieF1');
            }
            for (let k = 0; k < nZ; k++) {
              const xOff = nZ > 1 ? (-halfClearW + (2 * halfClearW * k) / (nZ - 1)) : 0;
              pushSeg(fx + xOff, yTopZ, fz - halfClearL, fx + xOff, yTopZ, fz + halfClearL, barDiaMm, 'footTieF1');
            }
          }

          const f1Tiers = [
            { code: `${fTagCur} Bot`, group: 'footCage', color: R3D_COLORS.footCage, spec: `${nX}+${nZ}-DB${barDiaMm}`, role: 'ตะแกรงล่าง 2 มิติ (X/Z)' }
          ];
          if (hasTopMesh) {
            f1Tiers.push({ code: `${fTagCur} Top`, group: 'footTieF1', color: R3D_COLORS.footTieF1, spec: `${nX}+${nZ}-DB${barDiaMm}`, role: 'ตะแกรงบน 2 มิติ (X/Z)' });
          }
          footingMeta.push({
            tag: fTagCur, size: `${w.toFixed(2)}×${l.toFixed(2)}×${d.toFixed(2)}`, pCount,
            pileEmbedM: null,
            specType: 'ตะแกรง 2 มิติ (บน–ล่าง, ไม่มีปลอกรอบฐาน)',
            cx: fx, cy: yFootMid, cz: fz, yTop: yFootTop, yBot: yFootBot, w, l, d,
            tiers: f1Tiers
          });
        } else if (pCount === 1) {
          const bk = (det && det.f1Basket) ? det.f1Basket : { barDia: f.botBar || 'DB12', ringDia: 'DB12' };
          const barDiaMm = (typeof BAR_DIA_MM !== 'undefined' && BAR_DIA_MM[bk.barDia]) || 12;
          const ringDiaMm = (typeof BAR_DIA_MM !== 'undefined' && BAR_DIA_MM[bk.ringDia]) || 12;
          const dBarM = barDiaMm / 1000;
          const dRingM = ringDiaMm / 1000;
          const rCLBar = ((dBarM <= 0.016 ? 2.5 : 3.5) * dBarM) + dBarM * 0.5;
          const hoopGap = dBarM * 0.5 + dRingM * 0.5 + 0.001; // snug wrap, zero corner flare
          const halfClearW = Math.max(0.10, (w - 2 * covSide) / 2 - dBarM * 0.5 - hoopGap);
          const halfClearL = Math.max(0.10, (l - 2 * covSide) / 2 - dBarM * 0.5 - hoopGap);
          // Bottom mat raised cleanly ABOVE 25 cm embedded pile head (matching Section A-A Option ค)
          const yTopClamp = yFootTop - covSide - dBarM * 0.5;
          const yBotClamp = Math.min(
            yTopClamp - 0.14,
            Math.max(yFootBot + covSide + dBarM * 0.5, yFootBot + pileEmbedM + 0.015 + dBarM * 0.5)
          );
          const nVisX = Math.max(4, Math.min(6, Math.round((2 * halfClearL) / 0.13) + 1));
          const nVisZ = Math.max(4, Math.min(6, Math.round((2 * halfClearW) / 0.13) + 1));
          const tipX = Math.min(Math.max(0.10, 10 * dBarM), halfClearW * 0.45);
          const tipZ = Math.min(Math.max(0.10, 10 * dBarM), halfClearL * 0.45);

          for (let k = 0; k < nVisX; k++) {
            const zOff = nVisX > 1 ? (-halfClearL + (2 * halfClearL * k) / (nVisX - 1)) : 0;
            pushBentBar([
              [fx - halfClearW + tipX, yTopClamp, fz + zOff],
              [fx - halfClearW, yTopClamp, fz + zOff],
              [fx - halfClearW, yBotClamp, fz + zOff],
              [fx + halfClearW, yBotClamp, fz + zOff],
              [fx + halfClearW, yTopClamp, fz + zOff],
              [fx + halfClearW - tipX, yTopClamp, fz + zOff]
            ], barDiaMm, 'footCage', rCLBar);
          }
          const yBotZ = yBotClamp + dBarM;
          const yTopZ = yTopClamp - dBarM;
          for (let k = 0; k < nVisZ; k++) {
            const xOff = nVisZ > 1 ? (-halfClearW + (2 * halfClearW * k) / (nVisZ - 1)) : 0;
            pushBentBar([
              [fx + xOff, yTopZ, fz - halfClearL + tipZ],
              [fx + xOff, yTopZ, fz - halfClearL],
              [fx + xOff, yBotZ, fz - halfClearL],
              [fx + xOff, yBotZ, fz + halfClearL],
              [fx + xOff, yTopZ, fz + halfClearL],
              [fx + xOff, yTopZ, fz + halfClearL - tipZ]
            ], barDiaMm, 'footCage', rCLBar);
          }
          // 5 snug horizontal perimeter confining ties (F1d) strictly along straight vertical legs
          const rCnt = 5;
          const yTieInset = Math.min(0.024, Math.max(0.018, rCLBar * 0.58));
          const yTieMin = yBotZ + yTieInset;
          const yTieMax = yTopZ - yTieInset;
          for (let r = 0; r < rCnt; r++) {
            const yr = yTieMin + ((yTieMax - yTieMin) * r) / Math.max(1, rCnt - 1);
            pushClosedRectH(fx, yr, fz, 2 * (halfClearW + hoopGap), 2 * (halfClearL + hoopGap), ringDiaMm, 'footTieF1');
          }
          footingMeta.push({
            tag: fTagCur, size: `${w.toFixed(2)}×${l.toFixed(2)}×${d.toFixed(2)}`, pCount,
            pileEmbedM,
            specType: 'แบบ (ค) ตะกร้อเต็มลูก',
            cx: fx, cy: yFootMid, cz: fz, yTop: yFootTop, yBot: yFootBot, w, l, d,
            tiers: [
              { code: `${fTagCur}a+b`, group: 'footCage', color: R3D_COLORS.footCage, spec: `${nVisX}+${nVisZ}-DB${barDiaMm}`, role: 'ตะกร้อเต็มลูก (เหนือหัวเข็ม)' },
              { code: `${fTagCur}d`, group: 'footTieF1', color: R3D_COLORS.footTieF1, spec: `${rCnt}-DB${ringDiaMm}`, role: 'ปลอกรัดรอบนอกช่วงตะกร้อ' }
            ]
          });
        } else {
          // Spread or Multi-pile footing (2, 3-tri, 4, 5 piles): color-separated rCL-filleted tiers inside h - 2*cover
          const botInfo = _r3dParseBar(f.botBar ? `1-${f.botBar}` : '1-DB12', 1, 'DB12');
          const dBarM = botInfo.mm / 1000;
          const rCLBar = ((dBarM <= 0.016 ? 3.0 : 4.0) * dBarM) + dBarM * 0.5;
          const bSp = Math.max(0.10, parseFloat(f.botSpace) || 0.15);
          const isTriCap = (det && det.isThreePileCap) || pCount === 3;
          const hoopDiaMm = (f.tieBar && /DB12/i.test(f.tieBar)) ? 12 : 9;
          const dHoopM = hoopDiaMm / 1000;
          const hoopGap = dBarM * 0.5 + dHoopM * 0.5 + 0.002;
          const halfCW = Math.max(0.12, (w - 2 * covSide) / 2 - dBarM * 0.5 - hoopGap);
          const halfCL = Math.max(0.12, (l - 2 * covSide) / 2 - dBarM * 0.5 - hoopGap);

          // Strict vertical cover clamping so zero bars pierce B or T
          const yBotMin = yFootBot + covSide + dBarM * 0.5;
          const yTopMax = yFootTop - covSide - dBarM * 0.5;
          const yMatA = Math.max(yBotMin, Math.min(yTopMax - 2 * dBarM, pCount > 0 ? (yFootBot + pileEmbedM + covSide * 0.5 + dBarM * 0.5) : yBotMin));
          const yMatB = Math.min(yTopMax - dBarM, yMatA + dBarM);
          const yMatC = Math.min(yTopMax, yMatB + dBarM);
          const legHA = Math.max(0.06, Math.min(yTopMax - yMatA, Math.max(0.12, 12 * dBarM)));
          const legHB = Math.max(0.06, Math.min(yTopMax - yMatB, legHA));
          const legHC = Math.max(0.06, Math.min(yTopMax - yMatC, Math.max(0.10, 10 * dBarM)));

          // Widened apex taper (0.38) for F3 3-pile caps so apex pile dowels stay cleanly inside triangular hoop d
          const triTaper = 0.38;
          const triHalfXAtZ = (zo) => {
            const frac = (zo + halfCL) / Math.max(0.01, 2 * halfCL);
            return Math.max(0.09, halfCW * (triTaper + (1 - triTaper) * frac));
          };
          const triMinZAtX = (xo) => {
            const absNorm = Math.min(1, Math.abs(xo) / Math.max(0.01, halfCW));
            const frac = Math.max(0, (absNorm - triTaper) / (1 - triTaper));
            return -halfCL + frac * (2 * halfCL);
          };

          const nX = Math.max(3, Math.min(13, Math.ceil((2 * halfCL) / bSp) + 1));
          const nZ = Math.max(3, Math.min(13, Math.ceil((2 * halfCW) / bSp) + 1));
          let countA = 0, countB = 0, countC = 0;

          // Tier a (bottom, orange)
          for (let k = 0; k < nX; k++) {
            const zo = -halfCL + (2 * halfCL * k) / Math.max(1, nX - 1);
            const hX = isTriCap ? triHalfXAtZ(zo) : halfCW;
            pushBentBar([
              [fx - hX, yMatA + legHA, fz + zo],
              [fx - hX, yMatA, fz + zo],
              [fx + hX, yMatA, fz + zo],
              [fx + hX, yMatA + legHA, fz + zo]
            ], botInfo.mm, 'footMatA', rCLBar);
            countA++;
          }
          // Tier b (middle, blue)
          for (let k = 0; k < nZ; k++) {
            const xo = -halfCW + (2 * halfCW * k) / Math.max(1, nZ - 1);
            const zStart = isTriCap ? triMinZAtX(xo) : -halfCL;
            const zEnd = halfCL;
            const z0 = isTriCap ? zStart : (zStart + 0.004);
            const z1 = isTriCap ? zEnd : (zEnd - 0.004);
            if (z1 - z0 < 0.08) continue;
            pushBentBar([
              [fx + xo, yMatB + legHB, fz + z0],
              [fx + xo, yMatB, fz + z0],
              [fx + xo, yMatB, fz + z1],
              [fx + xo, yMatB + legHB, fz + z1]
            ], botInfo.mm, 'footMatB', rCLBar);
            countB++;
          }
          // Tier c (upper diagonal strut bands, purple) specifically for 3-pile triangular F3 caps!
          if (isTriCap) {
            const nDiag = Math.max(3, Math.min(5, (det && det.f3Tri && det.f3Tri.barsPerLayer) ? Math.min(5, det.f3Tri.barsPerLayer) : 4));
            const apexX = triHalfXAtZ(-halfCL);
            for (let k = 0; k < nDiag; k++) {
              const t = (k + 0.5) / nDiag;
              const off = (t - 0.5) * 0.24;
              // Left diagonal tie (apex -> left-base corner)
              pushBentBar([
                [fx - apexX * 0.7 + off * 0.5, yMatC + legHC, fz - halfCL * 0.90],
                [fx - apexX * 0.7 + off * 0.5, yMatC, fz - halfCL * 0.90],
                [fx - halfCW * 0.88 + off * 0.5, yMatC, fz + halfCL * 0.90],
                [fx - halfCW * 0.88 + off * 0.5, yMatC + legHC, fz + halfCL * 0.90]
              ], botInfo.mm, 'footMatC', rCLBar);
              // Right diagonal tie (apex -> right-base corner)
              pushBentBar([
                [fx + apexX * 0.7 - off * 0.5, yMatC + legHC, fz - halfCL * 0.90],
                [fx + apexX * 0.7 - off * 0.5, yMatC, fz - halfCL * 0.90],
                [fx + halfCW * 0.88 - off * 0.5, yMatC, fz + halfCL * 0.90],
                [fx + halfCW * 0.88 - off * 0.5, yMatC + legHC, fz + halfCL * 0.90]
              ], botInfo.mm, 'footMatC', rCLBar);
              countC += 2;
            }
          }
          // Tier d: Perimeter confining hoops (rose) outside bent-up legs, clamped inside h - 2*cover
          const nHoops = d >= 0.45 ? 2 : 1;
          for (let hIdx = 0; hIdx < nHoops; hIdx++) {
            const frac = nHoops === 1 ? 0.78 : (0.42 + 0.44 * hIdx);
            const yh = Math.min(yTopMax - dHoopM, yMatB + legHB * frac);
            if (isTriCap) {
              const hxA = triHalfXAtZ(-halfCL) + hoopGap;
              const hxB = halfCW + hoopGap;
              const zA = -halfCL - hoopGap;
              const zB = halfCL + hoopGap;
              pushBentBar([
                [fx - hxA, yh, fz + zA],
                [fx + hxA, yh, fz + zA],
                [fx + hxB, yh, fz + zB],
                [fx - hxB, yh, fz + zB],
                [fx - hxA, yh, fz + zA]
              ], hoopDiaMm, 'footHoop', Math.max(0.015, 2.5 * dHoopM));
            } else {
              pushClosedRectH(fx, yh, fz, 2 * (halfCW + hoopGap), 2 * (halfCL + hoopGap), hoopDiaMm, 'footHoop');
            }
          }
          const tiers = [
            { code: `${fTagCur}a`, group: 'footMatA', color: R3D_COLORS.footMatA, spec: `${countA}-DB${botInfo.mm}@${bSp.toFixed(2)}`, role: 'ชั้นล่าง (a)' },
            { code: `${fTagCur}b`, group: 'footMatB', color: R3D_COLORS.footMatB, spec: `${countB}-DB${botInfo.mm}@${bSp.toFixed(2)}`, role: 'ชั้นกลาง (b)' }
          ];
          if (isTriCap && countC > 0) {
            tiers.push({ code: `${fTagCur}c`, group: 'footMatC', color: R3D_COLORS.footMatC, spec: `${countC}-DB${botInfo.mm}`, role: 'ชั้นบนแนวทแยง (c)' });
          }
          tiers.push({ code: `${fTagCur}d`, group: 'footHoop', color: R3D_COLORS.footHoop, spec: `${nHoops}-${hoopDiaMm === 12 ? 'DB12' : 'RB9'}`, role: 'ปลอกรัดรอบฐาน (d)' });
          footingMeta.push({
            tag: fTagCur, size: `${w.toFixed(2)}×${l.toFixed(2)}×${d.toFixed(2)}`, pCount,
            cx: fx, cy: yFootMid, cz: fz, yTop: yFootTop, yBot: yFootBot, w, l, d, tiers
          });
        }

        // GUARANTEED TRANSLUCENT PEDESTAL SHELL connecting footing top -> floor 1 grade beam base
        const ped = colMap.get(`0_${f.i}_${f.j}`) || { floor: 0, tag: 'PC1', size: '0.25x0.25', mainBar: '4-DB16', tieBar: 'RB6@0.15' };
        const pDims = (typeof getColDims === 'function') ? getColDims(ped) : { w: 0.25, l: 0.25 };
        const pedTopY = Math.max(yFootTop + 0.30, zFloor1);
        const pedH = pedTopY - yFootTop;
        pushBox(fx, yFootTop + pedH / 2, fz, pDims.w, pedH, pDims.l, 'pedestal', ped.tag || 'PC1');
        pedestalGeneratedAt.add(`${f.i}_${f.j}`);

        // Pedestal starter/main bars resting precisely ON TOP OF footing mat with 90-deg outward/inward hooks
        const pMain = _r3dParseBar(ped.mainBar || '4-DB16', 4, 'DB16');
        const pTie = _r3dParseTie(ped.tieBar || 'RB6@0.15', 'RB6', 0.15);
        const pCov = 0.035;
        const pHX = Math.max(0.04, pDims.w / 2 - pCov - pTie.mm / 1000 - pMain.mm / 2000);
        const pHZ = Math.max(0.04, pDims.l / 2 - pCov - pTie.mm / 1000 - pMain.mm / 2000);
        const pedBarOffsets = [
          [-pHX, -pHZ], [pHX, -pHZ], [pHX, pHZ], [-pHX, pHZ]
        ];
        if (pMain.n >= 6) pedBarOffsets.push([0, -pHZ], [0, pHZ]);
        if (pMain.n >= 8) pedBarOffsets.push([-pHX, 0], [pHX, 0]);

        const matBarDiaM = ((typeof BAR_DIA_MM !== 'undefined' && BAR_DIA_MM[f.botBar]) || 12) / 1000;
        const pMainDiaM = (Number(pMain.mm) || 16) / 1000;
        const isF1FlatMesh = (pCount <= 1);
        const yMatTopSurface = (pCount === 0)
          ? (yFootBot + covSide + 2 * matBarDiaM)
          : (pCount === 1
              ? (yFootBot + pileEmbedM + 0.015 + 2 * matBarDiaM + 0.004)
              : (yFootBot + pileEmbedM + covSide + 0.012 + matBarDiaM * 0.5));
        // Column starter 90-deg L-hook centerline rests cleanly ON TOP OF the bottom mesh (never piercing cover or pile head)
        const yMatSeat = yMatTopSurface + pMainDiaM * 0.5 + 0.002;
        const hookLenReq = Math.max(0.15, 12 * pMain.mm / 1000);
        const availOutX = (w / 2 - covSide) - pHX;
        const availOutZ = (l / 2 - covSide) - pHZ;
        const bendInward = isF1FlatMesh ? false : (hookLenReq > Math.min(availOutX, availOutZ) - 0.005);
        const effHookX = bendInward ? Math.min(hookLenReq, Math.max(0.07, pHX * 1.45)) : Math.min(hookLenReq, Math.max(0.15, availOutX - 0.01));
        const effHookZ = bendInward ? Math.min(hookLenReq, Math.max(0.07, pHZ * 1.45)) : Math.min(hookLenReq, Math.max(0.15, availOutZ - 0.01));
        const pedLapM = Math.max(0.50, (40 * pMain.mm) / 1000);
        const colF1Above = colMap.get(`1_${f.i}_${f.j}`) || null;
        const pedDbM = pMainDiaM;
        const pedBaseOff = Math.max(0.016, Math.min(0.025, pedDbM + 0.004));
        let pedOffX = pedBaseOff, pedOffZ = pedBaseOff;
        if (colF1Above && typeof getColDims === 'function') {
          const upD = getColDims(colF1Above);
          if (upD.w < pDims.w - 0.005) pedOffX = Math.max(pedOffX, (pDims.w - upD.w) * 0.5 + pedBaseOff);
          if (upD.l < pDims.l - 0.005) pedOffZ = Math.max(pedOffZ, (pDims.l - upD.l) * 0.5 + pedBaseOff);
        }

        pedBarOffsets.forEach(([ox, oz], idx) => {
          const oxIn = ox === 0 ? 0 : (ox > 0 ? ox - Math.min(pedOffX, Math.max(0, Math.abs(ox) - 0.018)) : ox + Math.min(pedOffX, Math.max(0, Math.abs(ox) - 0.018)));
          const ozIn = oz === 0 ? 0 : (oz > 0 ? oz - Math.min(pedOffZ, Math.max(0, Math.abs(oz) - 0.018)) : oz + Math.min(pedOffZ, Math.max(0, Math.abs(oz) - 0.018)));
          const crankHoriz = Math.hypot(oxIn - ox, ozIn - oz);
          const crankH = Math.max(0.14, crankHoriz * 6.0, 0.35);
          const yCrankStart = Math.max(yMatSeat + 0.08, pedTopY - crankH);
          // 90-deg bottom L-hook (>= 15 cm) resting on bottom mesh
          const dirX = bendInward ? (ox >= 0 ? -1 : 1) : (ox >= 0 ? 1 : -1);
          const dirZ = bendInward ? (oz >= 0 ? -1 : 1) : (oz >= 0 ? 1 : -1);
          const yHk = yMatSeat + (bendInward ? (idx % 2) * 0.016 : 0);
          const hkTip = isF1FlatMesh
            ? (() => {
                const radLen = Math.min(effHookX, effHookZ, Math.max(0.15, Math.min(availOutX, availOutZ) - 0.01)) * Math.SQRT1_2;
                return [fx + ox + dirX * radLen, yHk, fz + oz + dirZ * radLen];
              })()
            : ((Math.abs(ox) >= Math.abs(oz))
                ? [fx + ox + dirX * effHookX, yHk, fz + oz]
                : [fx + ox, yHk, fz + oz + dirZ * effHookZ]);
          // Continuous filleted pedestal starter bar: 90-deg bottom hook -> vertical -> 1:6 diagonal crank -> 40d lap
          pushBentBar([
            hkTip,
            [fx + ox, yHk, fz + oz],
            [fx + ox, yCrankStart, fz + oz],
            [fx + oxIn, pedTopY, fz + ozIn],
            [fx + oxIn, pedTopY + pedLapM, fz + ozIn]
          ], pMain.mm, 'column');
        });

        // Column ties (ปลอกเสา): v11.21 — on F1 (pCount <= 1), ONLY inside column shaft above footing (yFootTop -> pedTopY)
        if (includeStirrups) {
          const tieW = 2 * pHX + 0.012, tieL = 2 * pHZ + 0.012;
          if (!isF1FlatMesh) {
            const yHoldTop = Math.max(yMatSeat + 0.06, yFootTop - 0.06);
            const yHoldBot = Math.min(yHoldTop - 0.06, yMatSeat + 0.07);
            const nHold = (yHoldTop - yHoldBot >= 0.22) ? 3 : 2;
            for (let hi = 0; hi < nHold; hi++) {
              const yh = yHoldBot + ((yHoldTop - yHoldBot) * hi) / Math.max(1, nHold - 1);
              pushClosedRectH(fx, yh, fz, tieW, tieL, pTie.mm, 'stirrup');
            }
          }
          const sPed = Math.max(0.10, pTie.spaceM);
          const sGBJoint = Math.min(sPed, 0.10);
          let yt = yFootTop + 0.06;
          while (yt <= pedTopY - 0.04) {
            pushClosedRectH(fx, yt, fz, tieW, tieL, pTie.mm, 'stirrup');
            yt += (yt >= pedTopY - 0.40) ? sGBJoint : sPed;
          }
        }
      });
    }

    // Helper: max beam depth (m) at node (fl, ci, cj) including beams passing mid-span (transfer beams)
    const getMaxBeamDepthAt = (fl, ci, cj) => {
      if (typeof beams === 'undefined' || !Array.isArray(beams)) return 0;
      const px = gx[ci], pz = gy[cj];
      if (px == null || pz == null) return 0;
      let maxH = 0;
      for (let idx = 0; idx < beams.length; idx++) {
        const b = beams[idx];
        if (!b || Number(b.floor) !== fl || !b.start || !b.end) continue;
        const bx1 = gx[b.start.i], bz1 = gy[b.start.j];
        const bx2 = gx[b.end.i], bz2 = gy[b.end.j];
        if (bx1 == null || bz1 == null || bx2 == null || bz2 == null) continue;
        const dx = bx2 - bx1, dz = bz2 - bz1;
        const l2 = dx * dx + dz * dz;
        let dist = 999;
        if (l2 > 1e-6) {
          const t = Math.max(0, Math.min(1, ((px - bx1) * dx + (pz - bz1) * dz) / l2));
          dist = Math.hypot(px - (bx1 + t * dx), pz - (bz1 + t * dz));
        }
        if (dist <= 0.25) {
          const parts = String(b.size || '0.20x0.40').split('x').map(Number);
          const bh = parts[1] || 0.40;
          if (bh > maxH) maxH = bh;
        }
      }
      return maxH;
    };

    if (isolateFootingTag) {
      return {
        segments,
        bentBars,
        stirrups,
        concreteBoxes,
        hangerStirrupLoops: [],
        slabBeamHooks: [],
        slabContinuousEdges: [],
        psDowelCount: 0,
        stairRebarSegments: 0,
        stairScissorPairs: 0,
        stairStarterCount: 0,
        hookInspect,
        footingMeta
      };
    }

    // -------------------------------------------------------------------------
    // B) COLUMNS (floors >= 1, plus any standalone floor-0 pedestal without footing)
    //    Includes Transfer-Column 90-deg base anchorage & single-floor joint continuity
    // -------------------------------------------------------------------------
    if (typeof columns !== 'undefined' && Array.isArray(columns)) {
      columns.forEach(c => {
        if (floorFilter !== 'all' && Number(c.floor) !== floorFilter) return;
        if (c.floor === 0 && pedestalGeneratedAt.has(`${c.i}_${c.j}`)) return;
        const cx = gx[c.i] ?? 0;
        const cz = gy[c.j] ?? 0;
        const cDims = (typeof getColDims === 'function') ? getColDims(c) : { w: 0.25, l: 0.25, h: 3.2 };
        const yBot = _r3dGetLevelZ(c.floor);
        const yTop = _r3dGetLevelZ(c.floor + 1);
        const h = Math.max(0.30, yTop - yBot);

        pushBox(cx, yBot + h / 2, cz, cDims.w, h, cDims.l, c.floor === 0 ? 'pedestal' : 'column', c.tag || 'C1');

        const mInfo = _r3dParseBar(c.mainBar || '4-DB16', 4, 'DB16');
        const tInfo = _r3dParseTie(c.tieBar || 'RB6@0.15', 'RB6', 0.15);
        const cov = 0.035;
        const hx = Math.max(0.04, cDims.w / 2 - cov - tInfo.mm / 1000 - mInfo.mm / 2000);
        const hz = Math.max(0.04, cDims.l / 2 - cov - tInfo.mm / 1000 - mInfo.mm / 2000);
        const pts = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]];
        if (mInfo.n >= 6) {
          if (cDims.w >= cDims.l) pts.push([0, -hz], [0, hz]);
          else pts.push([-hx, 0], [hx, 0]);
        }
        if (mInfo.n >= 8) {
          if (cDims.w >= cDims.l) pts.push([-hx, 0], [hx, 0]);
          else pts.push([0, -hz], [0, hz]);
        }

        const hasColBelow = colMap.has(`${c.floor - 1}_${c.i}_${c.j}`) || (c.floor === 1 && pedestalGeneratedAt.has(`${c.i}_${c.j}`));
        const colAboveObj = colMap.get(`${c.floor + 1}_${c.i}_${c.j}`) || null;
        const hasColAbove = !!colAboveObj;
        const isRoofTerm = !hasColAbove || (c.floor + 1 >= roofFl);
        const beamHAtBase = c.floor >= 1 ? getMaxBeamDepthAt(c.floor, c.i, c.j) : 0;
        const beamHAtTop = getMaxBeamDepthAt(c.floor + 1, c.i, c.j);

        // Prevent floating columns:
        // - Transfer column (!hasColBelow on floor >= 1): descend into supporting beam + 90-deg hooks
        // - Single-floor view (floorFilter !== 'all'): extend down through beam joint core
        const isTransferCol = (c.floor >= 1) && !hasColBelow && beamHAtBase > 0;
        const barBotY = isTransferCol
          ? (yBot - beamHAtBase + 0.055)
          : ((c.floor >= 1 && floorFilter !== 'all' && beamHAtBase > 0) ? (yBot - beamHAtBase + 0.04) : yBot);
        const lapLenM = Math.max(0.50, (40 * mInfo.mm) / 1000);
        const barTopY = isRoofTerm ? (yTop - 0.06) : (yTop + lapLenM);

        // 3-segment 1:6 crank offsets for intermediate floor joints (clear beam bars & lap inside upper column)
        const dbM = (Number(mInfo.mm) || 16) / 1000;
        const baseCrankOff = Math.max(0.016, Math.min(0.025, dbM + 0.004));
        let colOffX = baseCrankOff, colOffZ = baseCrankOff;
        if (colAboveObj && typeof getColDims === 'function') {
          const upD = getColDims(colAboveObj);
          if (upD.w < cDims.w - 0.005) colOffX = Math.max(colOffX, (cDims.w - upD.w) * 0.5 + baseCrankOff);
          if (upD.l < cDims.l - 0.005) colOffZ = Math.max(colOffZ, (cDims.l - upD.l) * 0.5 + baseCrankOff);
        }

        pts.forEach(([ox, oz]) => {
          const barPts = [];
          if (isTransferCol) {
            const dxIn = ox === 0 ? 0 : (ox > 0 ? -1 : 1);
            const dzIn = oz === 0 ? 0 : (oz > 0 ? -1 : 1);
            const hkBase = Math.min(0.22, Math.max(0.14, 12 * mInfo.mm / 1000));
            barPts.push([cx + ox + dxIn * hkBase * 0.72, barBotY, cz + oz + dzIn * hkBase * 0.72]);
          }
          barPts.push([cx + ox, barBotY, cz + oz]);
          if (!isRoofTerm) {
            const oxIn = ox === 0 ? 0 : (ox > 0 ? ox - Math.min(colOffX, Math.max(0, Math.abs(ox) - 0.018)) : ox + Math.min(colOffX, Math.max(0, Math.abs(ox) - 0.018)));
            const ozIn = oz === 0 ? 0 : (oz > 0 ? oz - Math.min(colOffZ, Math.max(0, Math.abs(oz) - 0.018)) : oz + Math.min(colOffZ, Math.max(0, Math.abs(oz) - 0.018)));
            const crankHoriz = Math.hypot(oxIn - ox, ozIn - oz);
            const minCrankH = Math.max(0.12, crankHoriz * 6.0); // ACI 318 / วสท. slope <= 1:6
            const crankH = Math.max(minCrankH, Math.min(Math.max(beamHAtTop || 0.40, minCrankH), 0.55));
            const yCrankStart = Math.max(barBotY + 0.10, yTop - crankH);
            // Continuous filleted 3-segment 1:6 cranked column bar
            barPts.push([cx + ox, yCrankStart, cz + oz]);
            barPts.push([cx + oxIn, yTop, cz + ozIn]);
            barPts.push([cx + oxIn, barTopY, cz + ozIn]);
          } else {
            barPts.push([cx + ox, barTopY, cz + oz]);
            // 90-deg inward 12d bend into terminating roof beam joint
            const dxIn = ox === 0 ? 0 : (ox > 0 ? -1 : 1);
            const dzIn = oz === 0 ? 0 : (oz > 0 ? -1 : 1);
            const hk = Math.min(Math.max(0.10, Math.min(cDims.w, cDims.l) * 0.70), Math.max(0.12, 12 * mInfo.mm / 1000));
            barPts.push([cx + ox + dxIn * hk * 0.7, barTopY, cz + oz + dzIn * hk * 0.7]);
          }
          pushBentBar(barPts, mInfo.mm, 'column');
        });

        if (includeStirrups) {
          const tieW = 2 * hx + 0.012, tieL = 2 * hz + 0.012;
          const lo = Math.min(h * 0.30, Math.max(0.45, h / 6));
          const sEnd = Math.max(0.08, Math.min(tInfo.spaceM, 0.12));
          const sJoint = Math.max(0.075, Math.min(sEnd, 0.10));
          const sMid = Math.max(sEnd, tInfo.spaceM);
          let y = barBotY + 0.05;
          while (y < yTop - 0.04) {
            pushClosedRectH(cx, y, cz, tieW, tieL, tInfo.mm, 'stirrup');
            const inJoint = (beamHAtTop > 0 && y >= yTop - beamHAtTop) || (y < yBot);
            const inEnd = (y - yBot <= lo) || (yTop - y <= lo);
            y += inJoint ? sJoint : (inEnd ? sEnd : sMid);
          }
        }
      });
    }

    // -------------------------------------------------------------------------
    // C) PRIMARY BEAMS (X = red #dc2626, Y = orange #d97706, 4-leg stirrups)
    // -------------------------------------------------------------------------
    const pbRecords = [];
    if (typeof beams !== 'undefined' && Array.isArray(beams)) {
      beams.forEach(b => {
        if (!b.start || !b.end) return;
        const fl = Number(b.floor);
        if (floorFilter !== 'all' && fl !== floorFilter) return;

        const x1 = gx[b.start.i] ?? 0, z1 = gy[b.start.j] ?? 0;
        const x2 = gx[b.end.i] ?? 0, z2 = gy[b.end.j] ?? 0;
        const dx = x2 - x1, dz = z2 - z1;
        const len = Math.hypot(dx, dz);
        if (len < 0.05) return;

        const isX = Math.abs(dx) >= Math.abs(dz);
        const group = isX ? 'beamX' : 'beamY';
        const [bwRaw, bhRaw] = String(b.size || '0.20x0.40').split('x').map(Number);
        const bw = bwRaw || 0.20, bh = bhRaw || 0.40;
        const elevOff = Number(b.elevOffset) || 0;
        const yTop = _r3dGetLevelZ(fl) + elevOff;
        const yBot = yTop - bh;
        const yMid = (yTop + yBot) / 2;

        pushBox((x1 + x2) / 2, yMid, (z1 + z2) / 2, isX ? len : bw, bh, isX ? bw : len, 'beam', b.tag || 'B1');

        const top = _r3dParseBar(b.topBar || '2-DB16', 2, 'DB16');
        const bot = _r3dParseBar(b.botBar || '3-DB16', 3, 'DB16');
        const ex = _r3dParseExtraBar(b.extraBar);
        const stir = _r3dParseTie(b.stirrup || 'RB6@0.15', 'RB6', 0.15);

        const cov = 0.03;
        const ux = dx / len, uz = dz / len;
        const nx = -uz, nz = ux; // perpendicular horizontal normal

        // Shared parametric 3D rebar centerline & hook helper (c, d_s, d_b, r_in -> rCL, hookLen, innerOffset, stackedOffset)
        const computeSpecialRebar3DParams = ({ coverM, stirrupDiaM, specDiaM, mainDiaM = 0, rInM, hookMult = 12, gapM = 0.004 }) => {
          const rCL = rInM + specDiaM * 0.5;
          const hookLen = Math.max(hookMult * specDiaM, 0.12);
          const innerOffset = coverM + stirrupDiaM + specDiaM * 0.5 + gapM;
          const stackedOffset = coverM + stirrupDiaM + mainDiaM + specDiaM * 0.5 + gapM;
          return { rCL, hookLen, innerOffset, stackedOffset };
        };

        // Helper: actual column dimensions & green vertical bar inner-face clearance at grid node (ci, cj)
        const getColClearInfo = (ci, cj) => {
          const cObj = colMap.get(`${fl}_${ci}_${cj}`) || colMap.get(`${fl - 1}_${ci}_${cj}`);
          const cd = (cObj && typeof getColDims === 'function') ? getColDims(cObj) : { w: 0.20, l: 0.20 };
          const halfAlong = (isX ? cd.w : cd.l) * 0.5;
          const halfPerp = (isX ? cd.l : cd.w) * 0.5;
          // Column cover (35mm) + col tie (6mm) + col main bar full dia (16mm) = 57mm to inner face of green col bars
          return {
            halfAlong,
            halfPerp,
            innerAlong: Math.max(0.025, halfAlong - 0.057),
            innerPerp: Math.max(0.025, halfPerp - 0.057)
          };
        };
        const col1 = getColClearInfo(b.start.i, b.start.j);
        const col2 = getColClearInfo(b.end.i, b.end.j);
        const colHalf1 = col1.halfAlong;
        const colHalf2 = col2.halfAlong;

        const dTopM = top.mm / 1000;
        const dBotM = bot.mm / 1000;
        const dStirM = stir.mm / 1000;
        const maxBarD = Math.max(dTopM, dBotM);
        const topP = computeSpecialRebar3DParams({
          coverM: cov, stirrupDiaM: dStirM, specDiaM: dTopM, mainDiaM: 0,
          rInM: (dTopM <= 0.016 ? 3.0 : 4.0) * dTopM, hookMult: 12, gapM: 0.004
        });
        const botP = computeSpecialRebar3DParams({
          coverM: cov, stirrupDiaM: dStirM, specDiaM: dBotM, mainDiaM: 0,
          rInM: (dBotM <= 0.016 ? 3.0 : 4.0) * dBotM, hookMult: 12, gapM: 0.004
        });

        // Layer orthogonal beamY (orange) cleanly 1 full bar + 10mm clear gap inside beamX (red)
        const layerDropY = isX ? 0 : Math.max(0.024, maxBarD + 0.010);
        const yTopBar = yTop - cov - dStirM - dTopM * 0.5 - layerDropY;
        const yBotBar = yBot + cov + dStirM + dBotM * 0.5 + layerDropY;

        // Clamp beam lateral bar plane inside BOTH beam stirrup cage AND column green vertical bars (zero green bar collision!)
        const beamHalfW = Math.max(0.022, bw / 2 - cov - dStirM - maxBarD * 0.5);
        const colPerpClear = Math.min(col1.innerPerp, col2.innerPerp) - maxBarD * 0.5 - 0.004;
        const halfCoreW = Math.max(0.020, Math.min(beamHalfW, colPerpClear));

        pbRecords.push({
          fl, x1, z1, x2, z2, dx, dz, len, ux, uz, nx, nz, isX,
          bw, bh, yTop, yBot, yTopBar, yBotBar,
          topMm: top.mm, botMm: bot.mm, stirMm: stir.mm, cov
        });

        const spread = (n, halfW = halfCoreW) => {
          if (n <= 1) return [0];
          const arr = [];
          for (let k = 0; k < n; k++) arr.push(-halfW + (2 * halfW * k) / (n - 1));
          return arr;
        };

        const end1Dirs = nodeDirsMap.get(`${fl}_${b.start.i}_${b.start.j}`);
        const end2Dirs = nodeDirsMap.get(`${fl}_${b.end.i}_${b.end.j}`);
        const isTerm1 = end1Dirs ? (isX ? !(end1Dirs.has('+X') && end1Dirs.has('-X')) : !(end1Dirs.has('+Z') && end1Dirs.has('-Z'))) : true;
        const isTerm2 = end2Dirs ? (isX ? !(end2Dirs.has('+X') && end2Dirs.has('-X')) : !(end2Dirs.has('+Z') && end2Dirs.has('-Z'))) : true;

        // Full 12d + rCL anchorage hooks clamped strictly inside opposite concrete cover + stirrup + opposite bar (NO awkward mid-column gap!)
        const hkTop = Math.min(topP.hookLen + topP.rCL, Math.max(0.10, yTopBar - (yBot + cov + dStirM + dBotM + 0.006)));
        const hkBot = Math.min(botP.hookLen + botP.rCL, Math.max(0.10, (yTop - cov - dStirM - dTopM - 0.006) - yBotBar));

        // Extend top hooks strictly inside far-side green column bars; separate beamY (orange) hooks inward from beamX (red)
        // AND stagger bottom UP-hooks inward from top DOWN-hooks so full 12d hooks pass side-by-side with ZERO collision!
        const extX1 = Math.max(0.015, col1.innerAlong - dTopM * 0.5 - 0.004);
        const extX2 = Math.max(0.015, col2.innerAlong - dTopM * 0.5 - 0.004);
        const ext1 = isTerm1 ? (isX ? extX1 : Math.max(0.004, extX1 - (dTopM + 0.008))) : 0;
        const ext2 = isTerm2 ? (isX ? extX2 : Math.max(0.004, extX2 - (dTopM + 0.008))) : 0;
        const tx1 = x1 - ux * ext1, tz1 = z1 - uz * ext1;
        const tx2 = x2 + ux * ext2, tz2 = z2 + uz * ext2;
        const botStagger = maxBarD + 0.006; // ~22mm parallel plane offset between top DOWN-hook and bottom UP-hook
        const bx1 = isTerm1 ? (tx1 + ux * botStagger) : x1;
        const bz1 = isTerm1 ? (tz1 + uz * botStagger) : z1;
        const bx2 = isTerm2 ? (tx2 - ux * botStagger) : x2;
        const bz2 = isTerm2 ? (tz2 - uz * botStagger) : z2;

        // Helper to register confined column core box once per terminating beam-column node
        const recordJointCore = (ci, cj, cx, cz, cInfo) => {
          const key = `${fl}_${ci}_${cj}`;
          if (hookCoreSeen.has(key)) return;
          hookCoreSeen.add(key);
          const cw = Math.max(0.05, cInfo.innerAlong * 2);
          const cl = Math.max(0.05, cInfo.innerPerp * 2);
          const coreH = Math.max(0.20, bh - 2 * (cov + dStirM));
          hookInspect.coreBoxes.push({
            cx,
            cy: (yTop + yBot) * 0.5,
            cz,
            sx: isX ? cw : cl,
            sy: coreH,
            sz: isX ? cl : cw
          });
        };
        if (isTerm1) recordJointCore(b.start.i, b.start.j, x1, z1, col1);
        if (isTerm2) recordJointCore(b.end.i, b.end.j, x2, z2, col2);

        // Top main bars (+ smoothly filleted 90-deg DOWN hooks with explicit rCL & full 12d extension)
        spread(top.n).forEach((off, oi) => {
          const sx = tx1 + nx * off, sz = tz1 + nz * off;
          const exP = tx2 + nx * off, ezP = tz2 + nz * off;
          if (isTerm1 || isTerm2) {
            const pts = [];
            if (isTerm1) pts.push([sx, yTopBar - hkTop, sz]);
            pts.push([sx, yTopBar, sz], [exP, yTopBar, ezP]);
            if (isTerm2) pts.push([exP, yTopBar - hkTop, ezP]);
            pushBentBar(pts, top.mm, group, topP.rCL);
            if (oi === 0) {
              if (isTerm1) hookInspect.hooks.push({ pts: [[sx, yTopBar - hkTop, sz], [sx, yTopBar, sz], [sx + ux * Math.min(0.18, topP.rCL + 0.08), yTopBar, sz + uz * Math.min(0.18, topP.rCL + 0.08)]], rCL: topP.rCL, hookLen: topP.hookLen, kind: 'top' });
              if (isTerm2) hookInspect.hooks.push({ pts: [[exP - ux * Math.min(0.18, topP.rCL + 0.08), yTopBar, ezP - uz * Math.min(0.18, topP.rCL + 0.08)], [exP, yTopBar, ezP], [exP, yTopBar - hkTop, ezP]], rCL: topP.rCL, hookLen: topP.hookLen, kind: 'top' });
            }
          } else {
            pushSeg(sx, yTopBar, sz, exP, yTopBar, ezP, top.mm, group);
          }
        });

        // Special / Extra top bars near supports (~L/4):
        // - Uses computeSpecialRebar3DParams (rCL, hookLen, stackedOffset)
        // - Offset cleanly below both X & Y main top layers and laterally inside main bars
        // - Full 12d filleted 90-deg DOWN hook staggered in a DISTINCT 3rd plane beyond botStagger (+0.004m clear)
        if (ex) {
          const dExM = ex.mm / 1000;
          const exP = computeSpecialRebar3DParams({
            coverM: cov, stirrupDiaM: dStirM, specDiaM: dExM, mainDiaM: dTopM,
            rInM: (dExM <= 0.016 ? 3.0 : 4.0) * dExM, hookMult: 12, gapM: 0.004
          });
          const exLen = Math.min(len * 0.30, Math.max(0.60, len * 0.25));
          const yExTop = yTop - exP.stackedOffset - (isX ? (maxBarD + 0.014) : (layerDropY + 0.004));
          const exHalfW = Math.max(0.012, halfCoreW - dExM - 0.004);
          // Fix v11.10: stagger beyond botStagger so Top Main, Bottom Main & Special Top NEVER share one hook plane
          const exStagger = botStagger + Math.max(dTopM, dExM) + 0.004;
          const exTx1 = isTerm1 ? (tx1 + ux * exStagger) : x1;
          const exTz1 = isTerm1 ? (tz1 + uz * exStagger) : z1;
          const exTx2 = isTerm2 ? (tx2 - ux * exStagger) : x2;
          const exTz2 = isTerm2 ? (tz2 - uz * exStagger) : z2;
          const hkEx = Math.min(exP.hookLen + exP.rCL, Math.max(0.09, yExTop - (yBot + cov + dStirM + dBotM + 0.006)));

          spread(ex.n, exHalfW).forEach((off, oi) => {
            const p1x = exTx1 + nx * off, p1z = exTz1 + nz * off;
            const p2x = x1 + nx * off + ux * exLen, p2z = z1 + nz * off + uz * exLen;
            if (isTerm1) {
              pushBentBar([
                [p1x, yExTop - hkEx, p1z],
                [p1x, yExTop, p1z],
                [p2x, yExTop, p2z]
              ], ex.mm, group, exP.rCL);
              if (oi === 0) hookInspect.hooks.push({ pts: [[p1x, yExTop - hkEx, p1z], [p1x, yExTop, p1z], [p1x + ux * Math.min(0.18, exP.rCL + 0.08), yExTop, p1z + uz * Math.min(0.18, exP.rCL + 0.08)]], rCL: exP.rCL, hookLen: exP.hookLen, kind: 'special' });
            } else {
              pushSeg(p1x, yExTop, p1z, p2x, yExTop, p2z, ex.mm, group);
            }
            const q1x = exTx2 + nx * off, q1z = exTz2 + nz * off;
            const q2x = x2 + nx * off - ux * exLen, q2z = z2 + nz * off - uz * exLen;
            if (isTerm2) {
              pushBentBar([
                [q1x, yExTop - hkEx, q1z],
                [q1x, yExTop, q1z],
                [q2x, yExTop, q2z]
              ], ex.mm, group, exP.rCL);
              if (oi === 0) hookInspect.hooks.push({ pts: [[q1x - ux * Math.min(0.18, exP.rCL + 0.08), yExTop, q1z - uz * Math.min(0.18, exP.rCL + 0.08)], [q1x, yExTop, q1z], [q1x, yExTop - hkEx, q1z]], rCL: exP.rCL, hookLen: exP.hookLen, kind: 'special' });
            } else {
              pushSeg(q1x, yExTop, q1z, q2x, yExTop, q2z, ex.mm, group);
            }
          });
        }

        // Bottom main bars (+ smoothly filleted 90-deg UP hooks staggered cleanly beside top DOWN-hooks)
        spread(bot.n).forEach((off, oi) => {
          const sx = bx1 + nx * off, sz = bz1 + nz * off;
          const exP = bx2 + nx * off, ezP = bz2 + nz * off;
          if (isTerm1 || isTerm2) {
            const pts = [];
            if (isTerm1) pts.push([sx, yBotBar + hkBot, sz]);
            pts.push([sx, yBotBar, sz], [exP, yBotBar, ezP]);
            if (isTerm2) pts.push([exP, yBotBar + hkBot, ezP]);
            pushBentBar(pts, bot.mm, group, botP.rCL);
            if (oi === 0) {
              if (isTerm1) hookInspect.hooks.push({ pts: [[sx, yBotBar + hkBot, sz], [sx, yBotBar, sz], [sx + ux * Math.min(0.18, botP.rCL + 0.08), yBotBar, sz + uz * Math.min(0.18, botP.rCL + 0.08)]], rCL: botP.rCL, hookLen: botP.hookLen, kind: 'bot' });
              if (isTerm2) hookInspect.hooks.push({ pts: [[exP - ux * Math.min(0.18, botP.rCL + 0.08), yBotBar, ezP - uz * Math.min(0.18, botP.rCL + 0.08)], [exP, yBotBar, ezP], [exP, yBotBar + hkBot, ezP]], rCL: botP.rCL, hookLen: botP.hookLen, kind: 'bot' });
            }
          } else {
            pushSeg(sx, yBotBar, sz, exP, yBotBar, ezP, bot.mm, group);
          }
        });

        // Closed Rounded 135-deg Stirrups: stop cleanly 50 mm OUTSIDE column faces (ZERO beam stirrups inside column core!)
        if (includeStirrups) {
          const stHW = Math.max(0.035, bw / 2 - cov - dStirM * 0.5);
          const stYT = yTop - cov - dStirM * 0.5;
          const stYB = yBot + cov + dStirM * 0.5;
          const stW = 2 * stHW;
          const stH = Math.max(0.08, stYT - stYB);
          const stYC = (stYT + stYB) * 0.5;
          const legInfo = (typeof computeStirrupLegs === 'function')
            ? computeStirrupLegs(bw * 1000, Math.max(top.n, bot.n), cov * 1000, stir.mm, Math.max(top.mm, bot.mm))
            : { legs: 2, hasInner: false };
          const inHW = legInfo.hasInner ? (legInfo.innerW / 2000) : 0;
          const sStep = Math.max(0.10, stir.spaceM);
          const stStart = colHalf1 + 0.05;
          const stEnd = len - (colHalf2 + 0.05);
          const clearLen = Math.max(0, stEnd - stStart);
          if (clearLen > 0.04) {
            const count = Math.min(64, Math.max(2, Math.ceil(clearLen / sStep) + 1));
            for (let k = 0; k < count; k++) {
              const distAlong = stStart + (clearLen * k) / Math.max(1, count - 1);
              const px = x1 + ux * distAlong, pz = z1 + uz * distAlong;
              const flip = (k % 2 === 0) ? 1 : -1; // alternate 135-deg hook top corner
              // Outer closed rounded 135-deg stirrup
              pushStirrupLoop(px, stYC, pz, nx * flip, 0, nz * flip, 0, 1, 0, stW, stH, stir.mm, 'stirrup');
              // Inner closed 4-leg stirrup
              if (legInfo.hasInner && inHW > 0.03) {
                pushStirrupLoop(px, stYC, pz, -nx * flip, 0, -nz * flip, 0, 1, 0, 2 * inHW, stH, stir.mm, 'stirrup');
              }
            }
          }
        }
      });
    }

    // -------------------------------------------------------------------------
    // D) SECONDARY BEAMS (#2563eb) — STRICT ACI 318 LAYERING + HANGER STIRRUPS
    //    - SB top bars pass strictly UNDER PB top bars (90-deg DOWN hooks)
    //    - SB bottom bars rest strictly ON TOP OF PB bottom bars (90-deg UP hooks)
    //    - Hanger stirrups (3 loops/side @ 6cm) wrap supporting PB on BOTH faces
    // -------------------------------------------------------------------------
    let hangerStirrupLoops = 0;
    const findSupportingPB = (fl, px, pz, sbIsX) => {
      let best = null, bestD = 999;
      for (let i = 0; i < pbRecords.length; i++) {
        const pb = pbRecords[i];
        if (pb.fl !== fl || pb.isX === sbIsX) continue;
        const t = Math.max(0, Math.min(1, ((px - pb.x1) * pb.dx + (pz - pb.z1) * pb.dz) / (pb.len * pb.len)));
        const projX = pb.x1 + pb.dx * t;
        const projZ = pb.z1 + pb.dz * t;
        const d = Math.hypot(px - projX, pz - projZ);
        if (d <= pb.bw * 0.5 + 0.18 && d < bestD) {
          bestD = d;
          best = { pb, tAlong: t * pb.len, projX, projZ };
        }
      }
      return best;
    };

    if (typeof secondaryBeams !== 'undefined' && Array.isArray(secondaryBeams)) {
      secondaryBeams.forEach(sb => {
        const fl = Number(sb.floor);
        if (floorFilter !== 'all' && fl !== floorFilter) return;
        const x1 = Number(sb.x1), z1 = Number(sb.y1), x2 = Number(sb.x2), z2 = Number(sb.y2);
        const dx = x2 - x1, dz = z2 - z1;
        const len = Math.hypot(dx, dz);
        if (!Number.isFinite(len) || len < 0.05) return;

        const [bwRaw, bhRaw] = String(sb.size || `${sb.w || 0.15}x${sb.d || 0.35}`).split('x').map(Number);
        const bw = bwRaw || sb.w || 0.15;
        const bh = bhRaw || sb.d || 0.35;
        const elevOff = Number(sb.elevOffset) || 0;
        const yTop = _r3dGetLevelZ(fl) + elevOff;
        const yBot = yTop - bh;
        const isX = Math.abs(dx) >= Math.abs(dz);
        pushBox((x1 + x2) / 2, (yTop + yBot) / 2, (z1 + z2) / 2, isX ? len : bw, bh, isX ? bw : len, 'secBeam', sb.tag || 'SB1');

        const top = _r3dParseBar(sb.topBar || '2-DB12', 2, 'DB12');
        const bot = _r3dParseBar(sb.botBar || '2-DB16', 2, 'DB16');
        const stir = _r3dParseTie(sb.stirrup || 'RB6@0.15', 'RB6', 0.15);
        const cov = 0.03;
        const ux = dx / len, uz = dz / len;
        const nx = -uz, nz = ux;
        const halfCW = Math.max(0.025, bw / 2 - cov - stir.mm / 1000 - Math.max(top.mm, bot.mm) / 2000);
        const spreadSB = (n) => {
          if (n <= 1) return [0];
          const arr = [];
          for (let k = 0; k < n; k++) arr.push(-halfCW + (2 * halfCW * k) / (n - 1));
          return arr;
        };

        // Detect supporting primary beams at both ends
        const sup1 = findSupportingPB(fl, x1, z1, isX);
        const sup2 = findSupportingPB(fl, x2, z2, isX);

        // Enforce exact bar-layering geometry against supporting primary beams:
        // SB top bar strictly UNDER PB top bar; SB bottom bar strictly ON TOP OF PB bottom bar
        let yTopBar = yTop - cov - stir.mm / 1000 - top.mm / 2000;
        let yBotBar = yBot + cov + stir.mm / 1000 + bot.mm / 2000;
        [sup1, sup2].forEach(sup => {
          if (!sup) return;
          const pb = sup.pb;
          const maxTopUnderPB = pb.yTopBar - pb.topMm / 2000 - top.mm / 2000 - 0.005;
          const minBotOverPB = pb.yBotBar + pb.botMm / 2000 + bot.mm / 2000 + 0.005;
          if (maxTopUnderPB < yTopBar) yTopBar = maxTopUnderPB;
          if (minBotOverPB > yBotBar) yBotBar = minBotOverPB;
        });
        if (yTopBar < yBotBar + 0.04) {
          yTopBar = yBotBar + 0.04;
        }

        // Extend ends slightly into far side of PB core (respecting PB side cover)
        const ext1 = sup1 ? Math.max(0, sup1.pb.bw * 0.5 - cov - sup1.pb.stirMm / 1000 - 0.012) : 0;
        const ext2 = sup2 ? Math.max(0, sup2.pb.bw * 0.5 - cov - sup2.pb.stirMm / 1000 - 0.012) : 0;
        const ax1 = x1 - ux * ext1, az1 = z1 - uz * ext1;
        const ax2 = x2 + ux * ext2, az2 = z2 + uz * ext2;
        const bx1 = ax1, bz1 = az1;
        const bx2 = ax2, bz2 = az2;

        const dTopM = top.mm / 1000;
        const dBotM = bot.mm / 1000;
        const dStirM = stir.mm / 1000;
        const rInTop = (dTopM <= 0.016 ? 3.0 : 4.0) * dTopM;
        const rInBot = (dBotM <= 0.016 ? 3.0 : 4.0) * dBotM;
        const bendRTop = rInTop + dTopM * 0.5; // rCL = rIn + d/2
        const bendRBot = rInBot + dBotM * 0.5;
        const innerH = Math.max(0.14, yTopBar - yBotBar);
        const maxHkGap = Math.max(0.06, innerH * 0.5 - 0.015);
        const hkTop = Math.min(Math.max(12 * dTopM, 0.12) + bendRTop, maxHkGap, Math.max(0.06, yTopBar - (yBot + cov + dStirM)));
        const hkBot = Math.min(Math.max(12 * dBotM, 0.12) + bendRBot, maxHkGap, Math.max(0.06, (yTop - cov - dStirM) - yBotBar));

        // Top bars + smoothly filleted 90-deg DOWN hooks
        spreadSB(top.n).forEach(off => {
          const sx = ax1 + nx * off, sz = az1 + nz * off;
          const exP = ax2 + nx * off, ezP = az2 + nz * off;
          pushBentBar([
            [sx, yTopBar - hkTop, sz],
            [sx, yTopBar, sz],
            [exP, yTopBar, ezP],
            [exP, yTopBar - hkTop, ezP]
          ], top.mm, 'secBeam', bendRTop);
        });

        // Bottom bars (resting ON TOP OF PB bottom bars) + smoothly filleted 90-deg UP hooks
        spreadSB(bot.n).forEach(off => {
          const sx = bx1 + nx * off, sz = bz1 + nz * off;
          const exP = bx2 + nx * off, ezP = bz2 + nz * off;
          pushBentBar([
            [sx, yBotBar + hkBot, sz],
            [sx, yBotBar, sz],
            [exP, yBotBar, ezP],
            [exP, yBotBar + hkBot, ezP]
          ], bot.mm, 'secBeam', bendRBot);
        });

        if (includeStirrups) {
          // Regular SB stirrups: stop cleanly 50 mm outside supporting PB side faces (never inside PB core)
          const stHW = Math.max(0.03, bw / 2 - cov - dStirM * 0.5);
          const stYT = yTop - cov - dStirM * 0.5;
          const stYB = yBot + cov + dStirM * 0.5;
          const stW = 2 * stHW, stH = Math.max(0.08, stYT - stYB), stYC = (stYT + stYB) * 0.5;
          const sStart = sup1 ? (sup1.pb.bw * 0.5 + 0.05) : 0.05;
          const sEnd = len - (sup2 ? (sup2.pb.bw * 0.5 + 0.05) : 0.05);
          const clearSpan = Math.max(0, sEnd - sStart);
          if (clearSpan > 0.04) {
            const cnt = Math.min(48, Math.max(2, Math.ceil(clearSpan / Math.max(0.10, stir.spaceM)) + 1));
            for (let k = 0; k < cnt; k++) {
              const distAlong = sStart + (clearSpan * k) / Math.max(1, cnt - 1);
              const px = x1 + ux * distAlong, pz = z1 + uz * distAlong;
              const flip = (k % 2 === 0) ? 1 : -1;
              pushStirrupLoop(px, stYC, pz, nx * flip, 0, nz * flip, 0, 1, 0, stW, stH, stir.mm, 'stirrup');
            }
          }

          // Hanger Stirrups (ปลอกแขวน / ปลอกถี่ขนาบข้างจุดฝาก) on BOTH faces of supporting PB
          [sup1, sup2].forEach(sup => {
            if (!sup) return;
            const pb = sup.pb;
            const hDia = Math.max(9, pb.stirMm); // min RB9 closed hanger stirrup
            const hDiaM = hDia / 1000;
            const pbHW = Math.max(0.035, pb.bw / 2 - pb.cov - hDiaM * 0.5);
            const pbYT = pb.yTop - pb.cov - hDiaM * 0.5, pbYB = pb.yBot + pb.cov + hDiaM * 0.5;
            const pbW = 2 * pbHW, pbH = Math.max(0.08, pbYT - pbYB), pbYC = (pbYT + pbYB) * 0.5;
            const nEach = 3;
            const stepM = 0.06; // 6 cm tight hanger spacing within hs/2
            for (let sideSign of [-1, 1]) {
              for (let hIdx = 0; hIdx < nEach; hIdx++) {
                const distAlong = sup.tAlong + sideSign * (bw * 0.5 + 0.05 + hIdx * stepM);
                if (distAlong < 0.04 || distAlong > pb.len - 0.04) continue;
                const hxP = pb.x1 + pb.ux * distAlong;
                const hzP = pb.z1 + pb.uz * distAlong;
                const flip = (hIdx % 2 === 0) ? 1 : -1;
                pushStirrupLoop(hxP, pbYC, hzP, pb.nx * flip, 0, pb.nz * flip, 0, 1, 0, pbW, pbH, hDia, 'stirrup');
                hangerStirrupLoops++;
              }
            }
          });
        }
      });
    }

    // -------------------------------------------------------------------------
    // E) SLABS (non-roof) — Round 4: Cast-in-Place 1W/2W (short/long layer offset,
    //    exterior 12d hooks vs interior continuity) & Precast PS (500mm dowels + topping wiremesh)
    // -------------------------------------------------------------------------
    let slabBeamHooks = 0;
    let slabContinuousEdges = 0;
    let psDowelCount = 0;
    const slabGridSet = new Set();
    if (typeof slabs !== 'undefined' && Array.isArray(slabs)) {
      slabs.forEach(s => {
        if (s.mode === 'roof' || s.tag === 'RF') return;
        slabGridSet.add(`${Number(s.floor)}:${Number(s.i)}:${Number(s.j)}`);
      });
      slabs.forEach(s => {
        if (s.mode === 'roof' || s.tag === 'RF') return;
        const fl = Number(s.floor);
        if (floorFilter !== 'all' && fl !== floorFilter) return;
        const x1 = gx[s.i] ?? 0, z1 = gy[s.j] ?? 0;
        const w = Number(s.w) || (gx[s.i + 1] != null ? gx[s.i + 1] - x1 : 4);
        const l = Number(s.h) || (gy[s.j + 1] != null ? gy[s.j + 1] - z1 : 4);
        const t = Number(s.thick) || 0.12;
        const yTop = _r3dGetLevelZ(fl) + (Number(s.elevOffset) || 0);
        const yMid = yTop - t / 2;

        pushBox(x1 + w / 2, yMid, z1 + l / 2, w, t, l, 'slab', s.tag || 'S1');

        if (includeSlabMesh) {
          const isPrecast = (s.mode === 'precast' || String(s.tag || '').toUpperCase() === 'SP' || String(s.tag || '').toUpperCase() === 'PS');
          const mBar = _r3dParseBar(s.mainBar ? `1-${String(s.mainBar).split('@')[0]}` : '1-DB10', 1, 'DB10');
          const tBar = _r3dParseBar(s.tempBar ? `1-${String(s.tempBar).split('@')[0]}` : '1-RB9', 1, 'RB9');
          const covSlab = Math.max(0.020, Math.min(0.025, Number(s.coverM) || 0.022));

          // Detect continuous (interior) vs discontinuous (exterior) edges on same floor
          const contLeft = slabGridSet.has(`${fl}:${Number(s.i) - 1}:${Number(s.j)}`);
          const contRight = slabGridSet.has(`${fl}:${Number(s.i) + 1}:${Number(s.j)}`);
          const contBack = slabGridSet.has(`${fl}:${Number(s.i)}:${Number(s.j) - 1}`);
          const contFront = slabGridSet.has(`${fl}:${Number(s.i)}:${Number(s.j) + 1}`);
          if (contLeft) slabContinuousEdges++;
          if (contRight) slabContinuousEdges++;
          if (contBack) slabContinuousEdges++;
          if (contFront) slabContinuousEdges++;

          if (isPrecast) {
            // Precast Plank (PS/SP): Lightweight topping wiremesh (~@200-250mm capped for mobile) + RB9@0.45m dowels (500mm into 50mm topping)
            const yToppingMeshX = yTop - 0.024;
            const yToppingMeshZ = yToppingMeshX - 0.006;
            const meshSp = 0.25;
            const nMeshZ = Math.max(3, Math.min(14, Math.ceil(l / meshSp) + 1));
            const nMeshX = Math.max(3, Math.min(14, Math.ceil(w / meshSp) + 1));
            for (let k = 1; k < nMeshZ - 1; k++) {
              const zp = z1 + (l * k) / (nMeshZ - 1);
              pushSeg(x1 + 0.03, yToppingMeshX, zp, x1 + w - 0.03, yToppingMeshX, zp, 6, 'slab');
            }
            for (let k = 1; k < nMeshX - 1; k++) {
              const xp = x1 + (w * k) / (nMeshX - 1);
              pushSeg(xp, yToppingMeshZ, z1 + 0.03, xp, yToppingMeshZ, z1 + l - 0.03, 6, 'slab');
            }
            // Anti-crack starter dowels (เหล็กเสียบ/หนวดกุ้ง RB9@0.45m): anchored inside beam top & bent 90° extending 500mm into topping
            const dowelSp = 0.45;
            const nDowZ = Math.max(2, Math.min(10, Math.ceil(l / dowelSp) + 1));
            const dowelExt = Math.min(w * 0.30, 0.50);
            const dowelHook = Math.max(0.11, (12 * 9) / 1000);
            const yDowel = yTop - 0.020;
            for (let k = 1; k < nDowZ - 1; k++) {
              const zp = z1 + (l * k) / (nDowZ - 1);
              // Left beam dowel
              pushSeg(x1 - 0.03, yDowel, zp, x1 - 0.03, yDowel - dowelHook, zp, 9, 'slab');
              pushSeg(x1 - 0.03, yDowel, zp, x1 + dowelExt, yDowel, zp, 9, 'slab');
              // Right beam dowel
              pushSeg(x1 + w + 0.03, yDowel, zp, x1 + w + 0.03, yDowel - dowelHook, zp, 9, 'slab');
              pushSeg(x1 + w + 0.03, yDowel, zp, x1 + w - dowelExt, yDowel, zp, 9, 'slab');
              psDowelCount += 2;
              slabBeamHooks += 2;
            }
          } else {
            // Cast-in-place 1W/2W Slab:
            // Short-span sits on bottom (for bottom mesh) & on top (for top mesh); long-span sits directly inside by ~barDia
            const shortIsX = (w <= l);
            const dShort = (shortIsX ? mBar.mm : tBar.mm) / 1000;
            const dLong = (shortIsX ? tBar.mm : mBar.mm) / 1000;
            const barMmX = shortIsX ? mBar.mm : tBar.mm;
            const barMmZ = shortIsX ? tBar.mm : mBar.mm;

            const yBotShort = yTop - t + covSlab + dShort * 0.5;
            const yBotLong = yBotShort + (dShort + dLong) * 0.5;
            const yBotX = shortIsX ? yBotShort : yBotLong;
            const yBotZ = shortIsX ? yBotLong : yBotShort;

            // Top bars: sit strictly inside slab top cover (above PB top longitudinal bar ~yTop - 0.046)
            const yTopShort = yTop - covSlab - dShort * 0.5;
            const yTopLong = yTopShort - (dShort + dLong) * 0.5;
            const yTopX = shortIsX ? yTopShort : yTopLong;
            const yTopZ = shortIsX ? yTopLong : yTopShort;

            const sp = 0.40; // visual 3D mesh spacing (fast mobile FPS)
            const nZ = Math.max(2, Math.min(10, Math.ceil(l / sp) + 1));
            const nX = Math.max(2, Math.min(10, Math.ceil(w / sp) + 1));
            const hookDownX = Math.max(0.12, Math.min(0.20, (12 * barMmX) / 1000));
            const hookDownZ = Math.max(0.12, Math.min(0.20, (12 * barMmZ) / 1000));
            const hookUpX = Math.max(0.08, Math.min(0.14, (12 * barMmX) / 1000));
            const hookUpZ = Math.max(0.08, Math.min(0.14, (12 * barMmZ) / 1000));
            const negLenX = Math.min(w * 0.30, Math.max(0.55, w * 0.25));
            const negLenZ = Math.min(l * 0.30, Math.max(0.55, l * 0.25));
            // Embed >= 150 mm from beam inner face (beam half-width ~0.10m, far cover 0.03m => +0.06m past centerline)
            const beamEmbExt = 0.06;
            const contLapExt = 0.12;

            // X-direction bars
            for (let k = 1; k < nZ - 1; k++) {
              const zp = z1 + (l * k) / (nZ - 1);
              const bx1 = x1 - (contLeft ? contLapExt : beamEmbExt);
              const bx2 = x1 + w + (contRight ? contLapExt : beamEmbExt);
              pushSeg(bx1, yBotX, zp, bx2, yBotX, zp, barMmX, 'slab');
              // Exterior/discontinuous edges: 90-deg upward hook (12d) inside beam far-side cover
              if (!contLeft) {
                pushSeg(bx1, yBotX, zp, bx1, yBotX + hookUpX, zp, barMmX, 'slab');
                slabBeamHooks++;
              }
              if (!contRight) {
                pushSeg(bx2, yBotX, zp, bx2, yBotX + hookUpX, zp, barMmX, 'slab');
                slabBeamHooks++;
              }
              // Top negative X-bars (L/4): continuous passes straight over beam; exterior bends 90° downward (12d)
              const tx1 = x1 - (contLeft ? 0.02 : beamEmbExt);
              const tx2 = x1 + w + (contRight ? 0.02 : beamEmbExt);
              pushSeg(tx1, yTopX, zp, x1 + negLenX, yTopX, zp, barMmX, 'slab');
              if (!contLeft) {
                pushSeg(tx1, yTopX, zp, tx1, yTopX - hookDownX, zp, barMmX, 'slab');
                slabBeamHooks++;
              }
              pushSeg(tx2, yTopX, zp, x1 + w - negLenX, yTopX, zp, barMmX, 'slab');
              if (!contRight) {
                pushSeg(tx2, yTopX, zp, tx2, yTopX - hookDownX, zp, barMmX, 'slab');
                slabBeamHooks++;
              }
            }

            // Z-direction bars
            for (let k = 1; k < nX - 1; k++) {
              const xp = x1 + (w * k) / (nX - 1);
              const bz1 = z1 - (contBack ? contLapExt : beamEmbExt);
              const bz2 = z1 + l + (contFront ? contLapExt : beamEmbExt);
              pushSeg(xp, yBotZ, bz1, xp, yBotZ, bz2, barMmZ, 'slab');
              if (!contBack) {
                pushSeg(xp, yBotZ, bz1, xp, yBotZ + hookUpZ, bz1, barMmZ, 'slab');
                slabBeamHooks++;
              }
              if (!contFront) {
                pushSeg(xp, yBotZ, bz2, xp, yBotZ + hookUpZ, bz2, barMmZ, 'slab');
                slabBeamHooks++;
              }
              const tz1 = z1 - (contBack ? 0.02 : beamEmbExt);
              const tz2 = z1 + l + (contFront ? 0.02 : beamEmbExt);
              pushSeg(xp, yTopZ, tz1, xp, yTopZ, z1 + negLenZ, barMmZ, 'slab');
              if (!contBack) {
                pushSeg(xp, yTopZ, tz1, xp, yTopZ - hookDownZ, tz1, barMmZ, 'slab');
                slabBeamHooks++;
              }
              pushSeg(xp, yTopZ, tz2, xp, yTopZ, z1 + l - negLenZ, barMmZ, 'slab');
              if (!contFront) {
                pushSeg(xp, yTopZ, tz2, xp, yTopZ - hookDownZ, tz2, barMmZ, 'slab');
                slabBeamHooks++;
              }
            }
          }
        }
      });
    }

    // -------------------------------------------------------------------------
    // F) STAIRS 3D REBAR (ST-01: Section A-A Blueprint — 20mm cover, lower/upper 12d hooks,
    //    mid-landing crossed scissor bars, >=500mm slope starter bars, RB9@0.15 distribution bars)
    // -------------------------------------------------------------------------
    let stairRebarSegments = 0;
    let stairScissorPairs = 0;
    let stairStarterCount = 0;
    if (typeof stairs !== 'undefined' && Array.isArray(stairs) && stairs.length > 0) {
      stairs.forEach(st => {
        const fl = Number(st.floor) || 1;
        if (floorFilter !== 'all' && fl !== floorFilter) return;
        const x0 = gx[st.i] ?? 0;
        const z0 = gy[st.j] ?? 0;
        const bayW = (gx[st.i + 1] != null) ? (gx[st.i + 1] - x0) : 3.5;
        const bayL = (gy[st.j + 1] != null) ? (gy[st.j + 1] - z0) : 4.0;
        const yBase = _r3dGetLevelZ(fl);
        const floorH = Math.max(2.40, _r3dGetLevelZ(fl + 1) - yBase);
        const yTop = yBase + floorH;
        const yMid = yBase + floorH * 0.5;
        const waist = Number(st.waist) || 0.16;
        const covStair = 0.020; // 20 mm cover strictly inside concrete
        const landW = Math.min(bayL * 0.42, Math.max(0.90, Number(st.landingW) || 1.10));
        const landD = Number(st.landingD) || waist;
        const zLandStart = z0 + bayL - landW;
        const zLandEnd = z0 + bayL;

        // Translucent concrete boxes for mid-landing slab & outer Landing Beam LB (0.20x0.35)
        pushBox(x0 + bayW * 0.5, yMid - landD * 0.5, (zLandStart + zLandEnd) * 0.5, bayW, landD, landW, 'slab', 'ST-01 Landing');
        const [lbW, lbH] = String(st.lbSize || '0.20x0.35').split('x').map(Number);
        const lbBw = lbW || 0.20, lbBh = lbH || 0.35;
        pushBox(x0 + bayW * 0.5, yMid - lbBh * 0.5, zLandEnd, bayW, lbBh, lbBw, 'beam', 'LB');

        // Outer Landing Beam (LB) main bars + stirrups
        const lbYTop = yMid - 0.04;
        const lbYBot = yMid - lbBh + 0.04;
        [-lbBw * 0.30, lbBw * 0.30].forEach(zo => {
          pushSeg(x0, lbYTop, zLandEnd + zo, x0 + bayW, lbYTop, zLandEnd + zo, 16, 'beamX');
          pushSeg(x0, lbYBot, zLandEnd + zo, x0 + bayW, lbYBot, zLandEnd + zo, 16, 'beamX');
          stairRebarSegments += 2;
        });
        if (includeStirrups) {
          const nLbSt = Math.min(32, Math.max(3, Math.ceil(bayW / 0.15) + 1));
          const lbHW = Math.max(0.035, lbBw / 2 - 0.03 - 0.0045);
          const lbStW = 2 * lbHW;
          const lbStH = Math.max(0.08, (lbYTop + 0.01) - (lbYBot - 0.01));
          const lbStYC = ((lbYTop + 0.01) + (lbYBot - 0.01)) * 0.5;
          for (let k = 1; k < nLbSt - 1; k++) {
            const xp = x0 + (bayW * k) / (nLbSt - 1);
            const flip = (k % 2 === 0) ? 1 : -1;
            pushStirrupLoop(xp, lbStYC, zLandEnd, 0, 0, flip, 0, 1, 0, lbStW, lbStH, 9, 'stirrup');
            stairRebarSegments += 4;
          }
        }

        // U-Stair 2 Flights: Flight 1 (left half: z0 -> zLandStart, yBase -> yMid), Flight 2 (right half: zLandStart -> z0, yMid -> yTop)
        const flightW = Math.max(0.80, (bayW - 0.15) * 0.5);
        const f1XMin = x0 + 0.08, f1XMax = x0 + flightW;
        const f2XMin = x0 + bayW - flightW, f2XMax = x0 + bayW - 0.08;
        const nBarsFlight = Math.max(4, Math.min(8, Math.ceil((f1XMax - f1XMin) / 0.20) + 1));
        const mainDiaMm = 12;
        const hook12d = Math.max(0.144, (12 * mainDiaMm) / 1000); // 12d = 144 mm
        const yOffBot = waist - covStair - mainDiaMm / 2000;
        const yOffTop = covStair + mainDiaMm / 2000;
        const yLandTop = yMid - covStair - mainDiaMm / 2000;
        const yLandBot = yMid - landD + covStair + mainDiaMm / 2000;

        const runZ = Math.max(0.80, zLandStart - z0);
        const riseY = floorH * 0.5;
        const slopeLen = Math.hypot(runZ, riseY);
        const uSlopeZ = runZ / slopeLen;
        const uSlopeY = riseY / slopeLen;
        const scisExt = 0.55; // >= 0.50 m scissor bar extension into lower flight waist
        const starterLap = 0.58; // >= 500 mm slope overlap at upper +3.20 m beam
        const beamCoreZ = z0 - 0.05; // inside lower/upper beam core (within far-side cover)
        const lbCoreZ = zLandEnd + 0.04; // inside outer landing beam core (within far-side cover)

        // Flight 1 (yBase @ z0 -> yMid @ zLandStart) + Lower Beam 12d Hooks + Mid-Landing Crossed Scissor Bars
        for (let k = 0; k < nBarsFlight; k++) {
          const xp = f1XMin + ((f1XMax - f1XMin) * k) / Math.max(1, nBarsFlight - 1);
          // Bar (1): Lower flight bottom bar -> 90° UP hook (12d) in lower beam -> continues straight UP into landing TOP face -> 90° DOWN hook (12d) in outer LB
          pushBentBar([
            [xp, yBase - yOffBot + hook12d, beamCoreZ],
            [xp, yBase - yOffBot, beamCoreZ],
            [xp, yLandTop, zLandStart + 0.05],
            [xp, yLandTop, lbCoreZ],
            [xp, yLandTop - hook12d, lbCoreZ]
          ], mainDiaMm, 'secBeam');

          // Bar (4): Lower flight top bar -> 90° DOWN hook (12d) in lower beam -> runs up to re-entrant corner
          pushBentBar([
            [xp, yBase - yOffTop - hook12d, beamCoreZ],
            [xp, yBase - yOffTop, beamCoreZ],
            [xp, yLandTop - 0.014, zLandStart - 0.04]
          ], mainDiaMm, 'secBeam');

          // Bar (2): Mid-landing bottom bar -> 90° UP hook (12d) in outer LB -> extends straight across into Flight 1 waist slab (true X-scissor!)
          pushBentBar([
            [xp, yLandBot + hook12d, lbCoreZ],
            [xp, yLandBot, lbCoreZ],
            [xp, yLandBot, zLandStart - 0.04],
            [xp, yLandBot - uSlopeY * scisExt, zLandStart - 0.04 - uSlopeZ * scisExt]
          ], mainDiaMm, 'secBeam');
          stairRebarSegments += 9;
          stairScissorPairs++;
        }

        // Flight 2 (yMid @ zLandStart -> yTop @ z0) + Outer LB 12d Hooks + Upper Beam (+3.20m) Starter Bars (>= 500mm lap)
        for (let k = 0; k < nBarsFlight; k++) {
          const xp = f2XMin + ((f2XMax - f2XMin) * k) / Math.max(1, nBarsFlight - 1);
          // Bar (1): Upper flight bottom bar -> 90° UP hook (12d) in outer LB -> runs smoothly through landing & up Flight 2 slope to upper beam
          pushBentBar([
            [xp, yLandBot + hook12d, lbCoreZ],
            [xp, yLandBot, lbCoreZ],
            [xp, yLandBot, zLandStart],
            [xp, yTop - yOffBot, beamCoreZ]
          ], mainDiaMm, 'secBeam');

          // Upper flight top bar -> 90° DOWN hook (12d) in outer LB -> runs across landing top & up Flight 2 slope
          pushBentBar([
            [xp, yLandTop - hook12d, lbCoreZ],
            [xp, yLandTop, lbCoreZ],
            [xp, yLandTop, zLandStart - 0.04],
            [xp, yTop - yOffTop, beamCoreZ]
          ], mainDiaMm, 'secBeam');

          // Upper Beam (+3.20m) Top Starter Bar (4): 90° DOWN hook (12d) inside upper beam + >= 500 mm slope lap tucked cleanly inside Flight 2 top bar
          const stTopY = yTop - yOffTop - 0.014;
          pushBentBar([
            [xp, stTopY - hook12d, beamCoreZ - 0.015],
            [xp, stTopY, beamCoreZ - 0.015],
            [xp, stTopY - uSlopeY * starterLap, z0 + uSlopeZ * starterLap]
          ], mainDiaMm, 'secBeam');

          // Upper Beam (+3.20m) Bottom Starter Bar (1): 90° UP hook (12d) inside upper beam + >= 500 mm slope lap tucked cleanly inside Flight 2 bottom bar
          const stBotY = yTop - yOffBot + 0.014;
          pushBentBar([
            [xp, stBotY + hook12d, beamCoreZ - 0.015],
            [xp, stBotY, beamCoreZ - 0.015],
            [xp, stBotY - uSlopeY * starterLap, z0 + uSlopeZ * starterLap]
          ], mainDiaMm, 'secBeam');
          stairRebarSegments += 10;
          stairStarterCount += 2;
        }

        // Transverse distribution bars (RB9 @ 0.15 m, capped cleanly for mobile performance) resting directly against main bars
        const nDist = Math.max(6, Math.min(18, Math.ceil(slopeLen / 0.15) + 1));
        for (let dIdx = 0; dIdx < nDist; dIdx++) {
          const frac = dIdx / Math.max(1, nDist - 1);
          const zp = z0 + (zLandStart - z0) * frac;
          const y1 = yBase + riseY * frac - yOffBot + 0.011;
          const y2 = yTop - riseY * frac - yOffBot + 0.011;
          pushSeg(f1XMin, y1, zp, f1XMax, y1, zp, 9, 'stirrup');
          pushSeg(f2XMin, y2, zp, f2XMax, y2, zp, 9, 'stirrup');
          stairRebarSegments += 2;
        }
        const nLandDist = Math.max(4, Math.min(10, Math.ceil(landW / 0.15) + 1));
        for (let lIdx = 0; lIdx < nLandDist; lIdx++) {
          const zp = zLandStart + (landW * lIdx) / Math.max(1, nLandDist - 1);
          pushSeg(x0 + 0.06, yLandBot + 0.011, zp, x0 + bayW - 0.06, yLandBot + 0.011, zp, 9, 'stirrup');
          pushSeg(x0 + 0.06, yLandTop - 0.011, zp, x0 + bayW - 0.06, yLandTop - 0.011, zp, 9, 'stirrup');
          stairRebarSegments += 2;
        }
      });
    }

    return {
      segments,
      bentBars,
      stirrups,
      concreteBoxes,
      hangerStirrupLoops,
      slabBeamHooks,
      slabContinuousEdges,
      psDowelCount,
      stairRebarSegments,
      stairScissorPairs,
      stairStarterCount,
      hookInspect,
      footingMeta
    };
  }

  // ===========================================================================
  // 2) SHARED THREE.JS INSTANCEDMESH BUILDER (<= 7 DRAW CALLS) & CLEAN DISPOSAL
  // ===========================================================================
  function _r3dDisposeGroup(group) {
    if (!group) return;
    const geos = new Set();
    const mats = new Set();
    group.traverse(obj => {
      const ud = obj.userData || {};
      if (obj.geometry && !ud.sharedGeo) geos.add(obj.geometry);
      if (obj.material && !ud.sharedMat) {
        if (Array.isArray(obj.material)) obj.material.forEach(m => mats.add(m));
        else mats.add(obj.material);
      }
    });
    geos.forEach(g => { try { g.dispose(); } catch (_) {} });
    mats.forEach(m => { try { m.dispose(); } catch (_) {} });
    if (group.parent) group.parent.remove(group);
  }

  function _r3dBuildThreeGroup(data, opts = {}) {
    const showConcrete = opts.showConcrete !== false;
    const showMainBars = opts.showMainBars !== false;
    const showStirrups = opts.showStirrups !== false;
    const showSlabMesh = opts.showSlabMesh !== false;
    const showPileDowels = opts.showPileDowels !== false;
    const light = opts.light !== undefined ? opts.light : _r3dIsLightTheme();
    const radialSegs = opts.radialSegs || (window.innerWidth < 768 ? 6 : 8);

    const root = new THREE.Group();
    const bounds = new THREE.Box3();
    let instancedRebarMeshes = 0;
    let totalInstances = 0;

    // 1) Translucent concrete shells + faint EdgesGeometry
    if (showConcrete && data.concreteBoxes.length > 0) {
      const boxGeo = new THREE.BoxGeometry(1, 1, 1);
      const edgeGeo = new THREE.EdgesGeometry(boxGeo);
      const concCol = light ? 0xcbd5e1 : 0x64748b;
      const edgeCol = light ? 0x475569 : 0x94a3b8;
      const matCache = new Map();
      const getConcMat = (kind) => {
        if (matCache.has(kind)) return matCache.get(kind);
        const op = kind === 'pile' ? 0.48
          : (kind === 'lean' ? 0.30
          : (kind === 'sand' ? 0.28
          : (kind === 'slab' ? 0.12
          : (kind === 'pedestal' ? 0.24 : 0.18))));
        const col = kind === 'pile' ? (light ? 0x475569 : 0x94a3b8)
          : (kind === 'lean' ? (light ? 0x94a3b8 : 0x64748b)
          : (kind === 'sand' ? (light ? 0xd6b77b : 0xb4975a)
          : concCol));
        const m = new THREE.MeshStandardMaterial({
          color: col,
          transparent: true,
          opacity: op,
          roughness: 0.85,
          metalness: 0.05,
          depthWrite: false
        });
        matCache.set(kind, m);
        return m;
      };
      const lineMat = new THREE.LineBasicMaterial({ color: edgeCol, transparent: true, opacity: 0.35 });

      data.concreteBoxes.forEach(b => {
        const mesh = new THREE.Mesh(boxGeo, getConcMat(b.kind));
        mesh.position.set(b.cx, b.cy, b.cz);
        mesh.scale.set(b.sx, b.sy, b.sz);
        mesh.userData.kind = b.kind;
        root.add(mesh);
        const edges = new THREE.LineSegments(edgeGeo, lineMat);
        edges.position.copy(mesh.position);
        edges.scale.copy(mesh.scale);
        root.add(edges);
        bounds.expandByPoint(new THREE.Vector3(b.cx - b.sx / 2, b.cy - b.sy / 2, b.cz - b.sz / 2));
        bounds.expandByPoint(new THREE.Vector3(b.cx + b.sx / 2, b.cy + b.sy / 2, b.cz + b.sz / 2));
      });
    }

    // 2) Group rebar segments by color group -> ONE InstancedMesh per group (max 7!)
    const byGroup = {};
    data.segments.forEach(s => {
      if (s.group === 'stirrup' && !showStirrups) return;
      if (s.group === 'slab' && !showSlabMesh) return;
      if (s.group !== 'stirrup' && s.group !== 'slab' && !showMainBars) return;
      if (!byGroup[s.group]) byGroup[s.group] = [];
      byGroup[s.group].push(s);
    });

    const groupKeys = Object.keys(byGroup);
    if (groupKeys.length > 0) {
      const unitCyl = new THREE.CylinderGeometry(1, 1, 1, radialSegs, 1, false);
      const upVec = new THREE.Vector3(0, 1, 0);
      const p1 = new THREE.Vector3();
      const p2 = new THREE.Vector3();
      const dir = new THREE.Vector3();
      const mid = new THREE.Vector3();
      const quat = new THREE.Quaternion();
      const scale = new THREE.Vector3();
      const mat4 = new THREE.Matrix4();

      groupKeys.forEach(gKey => {
        const list = byGroup[gKey];
        if (!list || list.length === 0) return;
        const mat = new THREE.MeshStandardMaterial({
          color: R3D_COLORS[gKey] || '#64748b',
          roughness: 0.42,
          metalness: 0.35
        });
        const im = new THREE.InstancedMesh(unitCyl, mat, list.length);
        im.name = `r3d_${gKey}`;
        let validIdx = 0;
        for (let i = 0; i < list.length; i++) {
          const s = list[i];
          p1.set(s.x1, s.y1, s.z1);
          p2.set(s.x2, s.y2, s.z2);
          dir.subVectors(p2, p1);
          const len = dir.length();
          if (!Number.isFinite(len) || len < 0.005) continue;
          dir.multiplyScalar(1 / len);
          mid.addVectors(p1, p2).multiplyScalar(0.5);
          quat.setFromUnitVectors(upVec, dir);
          scale.set(s.rM, len, s.rM);
          mat4.compose(mid, quat, scale);
          im.setMatrixAt(validIdx++, mat4);
          bounds.expandByPoint(p1);
          bounds.expandByPoint(p2);
        }
        im.count = validIdx;
        im.instanceMatrix.needsUpdate = true;
        if (typeof im.computeBoundingSphere === 'function') im.computeBoundingSphere();
        root.add(im);
        instancedRebarMeshes++;
        totalInstances += validIdx;
      });
    }

    // Shared material cache per rebar color group (disposed automatically by _r3dDisposeGroup)
    const rebarMatCache = new Map();
    const getRebarMat = (gKey) => {
      if (rebarMatCache.has(gKey)) return rebarMatCache.get(gKey);
      const m = new THREE.MeshStandardMaterial({
        color: R3D_COLORS[gKey] || '#64748b',
        roughness: 0.42,
        metalness: 0.35
      });
      rebarMatCache.set(gKey, m);
      return m;
    };

    // 3) Rounded 135-deg Stirrups -> 1 cached TubeGeometry + 1 InstancedMesh per unique (w, h, d)
    if (showStirrups && Array.isArray(data.stirrups) && data.stirrups.length > 0) {
      const stirrupBuckets = new Map();
      for (let i = 0; i < data.stirrups.length; i++) {
        const st = data.stirrups[i];
        if (!stirrupBuckets.has(st.key)) stirrupBuckets.set(st.key, []);
        stirrupBuckets.get(st.key).push(st);
      }
      const axV = new THREE.Vector3();
      const bxV = new THREE.Vector3();
      const nxV = new THREE.Vector3();
      const basisM = new THREE.Matrix4();
      const posV = new THREE.Vector3();

      stirrupBuckets.forEach((list, key) => {
        const proto = list[0];
        const geo = _r3dBuildStirrupTubeGeo(proto.wM, proto.hM, proto.dM, radialSegs);
        if (!geo) return;
        const mat = getRebarMat(proto.group || 'stirrup');
        const im = new THREE.InstancedMesh(geo, mat, list.length);
        im.name = `r3d_stirrup_tube_${key}`;
        let validIdx = 0;
        for (let i = 0; i < list.length; i++) {
          const st = list[i];
          axV.set(st.ax, st.ay, st.az).normalize();
          bxV.set(st.bx, st.by, st.bz).normalize();
          nxV.crossVectors(axV, bxV);
          if (nxV.lengthSq() < 1e-8) continue;
          nxV.normalize();
          bxV.crossVectors(nxV, axV).normalize();
          basisM.makeBasis(axV, bxV, nxV);
          basisM.setPosition(st.cx, st.cy, st.cz);
          im.setMatrixAt(validIdx++, basisM);
          posV.set(st.cx, st.cy, st.cz);
          bounds.expandByPoint(posV);
        }
        im.count = validIdx;
        im.instanceMatrix.needsUpdate = true;
        if (typeof im.computeBoundingSphere === 'function') im.computeBoundingSphere();
        root.add(im);
        instancedRebarMeshes++;
        totalInstances += validIdx;
      });
    }

    // 4) Filleted Bent Rebars -> 1 cached TubeGeometry + 1 InstancedMesh per unique canonical shape
    if (showMainBars && Array.isArray(data.bentBars) && data.bentBars.length > 0) {
      const bentBuckets = new Map();
      for (let i = 0; i < data.bentBars.length; i++) {
        const bb = data.bentBars[i];
        if (bb.group === 'stirrup' && !showStirrups) continue;
        if (bb.group === 'slab' && !showSlabMesh) continue;
        if (bb.group === 'pileDowel' && !showPileDowels) continue;
        if (!bentBuckets.has(bb.key)) bentBuckets.set(bb.key, []);
        bentBuckets.get(bb.key).push(bb);
      }
      const transM = new THREE.Matrix4();
      const ptV = new THREE.Vector3();

      bentBuckets.forEach((list) => {
        const proto = list[0];
        const geo = _r3dBuildBentBarTubeGeo(proto.relPts, proto.dM, proto.bendR, radialSegs);
        if (!geo) return;
        const mat = getRebarMat(proto.group || 'beamX');
        const im = new THREE.InstancedMesh(geo, mat, list.length);
        im.name = `r3d_bent_${proto.group}`;
        let validIdx = 0;
        for (let i = 0; i < list.length; i++) {
          const bb = list[i];
          transM.makeTranslation(bb.ox, bb.oy, bb.oz);
          im.setMatrixAt(validIdx++, transM);
          for (let j = 0; j < bb.pts.length; j++) {
            ptV.set(bb.pts[j][0], bb.pts[j][1], bb.pts[j][2]);
            bounds.expandByPoint(ptV);
          }
        }
        im.count = validIdx;
        im.instanceMatrix.needsUpdate = true;
        if (typeof im.computeBoundingSphere === 'function') im.computeBoundingSphere();
        root.add(im);
        instancedRebarMeshes++;
        totalInstances += validIdx;
      });
    }

    if (bounds.isEmpty()) {
      bounds.setFromCenterAndSize(new THREE.Vector3(2, 1, 2), new THREE.Vector3(4, 3, 4));
    }
    return { root, bounds, instancedRebarMeshes, totalInstances, concreteCount: data.concreteBoxes.length };
  }

  function _r3dFitCameraToBounds(camera, controls, bounds, preset = 'iso') {
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    bounds.getCenter(center);
    bounds.getSize(size);
    const radius = Math.max(1.2, size.length() * 0.5);
    const fovRad = (camera.fov || 45) * (Math.PI / 180);
    const dist = (radius / Math.sin(fovRad / 2)) * 1.15;

    let offset;
    if (preset === 'top') {
      offset = new THREE.Vector3(0.01, dist * 1.05, 0.01);
    } else if (preset === 'front') {
      offset = new THREE.Vector3(0, radius * 0.12, dist);
    } else if (preset === 'side') {
      offset = new THREE.Vector3(dist, radius * 0.12, 0);
    } else {
      offset = new THREE.Vector3(dist * 0.72, dist * 0.52, dist * 0.72);
    }

    camera.position.copy(center).add(offset);
    camera.near = Math.max(0.02, dist / 200);
    camera.far = Math.max(120, dist * 12);
    camera.updateProjectionMatrix();
    if (controls) {
      controls.target.copy(center);
      controls.update();
    } else {
      camera.lookAt(center);
    }
  }

  function _r3dSetupBasicScene(light) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(light ? 0xf8fafc : 0x0f172a);
    const hemi = new THREE.HemisphereLight(0xffffff, light ? 0xcbd5e1 : 0x334155, 0.95);
    hemi.position.set(0, 25, 0);
    scene.add(hemi);
    const dir = new THREE.DirectionalLight(0xffffff, 0.85);
    dir.position.set(14, 24, 16);
    scene.add(dir);
    const fill = new THREE.DirectionalLight(0xdbeafe, 0.35);
    fill.position.set(-14, 10, -12);
    scene.add(fill);
    return scene;
  }

  // ===========================================================================
  // 3) MAIN 3D REBAR STUDIO CONTROLLER (#r3d-stage, #r3d-layers, #r3d-cam-bar)
  // ===========================================================================
  function _r3dUpdateMainButtons() {
    const btn = document.getElementById('r3d-toggle-rebar');
    if (btn) {
      btn.className = r3dState.mainActive
        ? 'w-full py-1.5 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[11px] shadow transition'
        : 'w-full py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-black text-[11px] transition';
      btn.textContent = r3dState.mainActive ? '✓ ปิดโหมดเหล็กเสริม 3D (WebGL)' : '🔩 เหล็กเสริม 3D (InstancedMesh)';
    }
    ['iso', 'top', 'front', 'side', 'fit'].forEach(p => {
      const b = document.getElementById(`r3d-cam-${p}`);
      if (!b) return;
      b.className = (p === r3dState.camPreset)
        ? 'px-2.5 py-1 rounded-md bg-blue-600 text-white font-black text-[11px] shadow transition'
        : 'px-2.5 py-1 rounded-md text-slate-200 hover:bg-slate-700 font-bold text-[11px] transition r3d-cam-idle';
    });
  }

  // ===========================================================================
  // 3B) COLUMN-HEAD STEEL BASE PLATES, NON-SHRINK GROUT & J-BOLTS (v10.96 — InstancedMesh)
  // ===========================================================================
  function collectRoofBasePlates3D(model) {
    const gx = _r3dGridXPos();
    const gy = _r3dGridYPos();
    const roofFl = (model && model.footprint && Number.isFinite(model.footprint.roofFloor))
      ? model.footprint.roofFloor
      : ((typeof getRoofFloor === 'function') ? getRoofFloor() : 3);
    const ringBeamEl = (model && model.elevations && Number.isFinite(model.elevations.ringBeamEl))
      ? model.elevations.ringBeamEl
      : _r3dGetLevelZ(roofFl);

    const cfg = (model && model.config) || (typeof roofSteelState !== 'undefined' ? roofSteelState : {});
    const plateSizeMode = (cfg.plateSizeMode === 'full') ? 'full' : 'inset';
    const plateThickMm = [6, 9, 12].includes(Number(cfg.plateThickMm)) ? Number(cfg.plateThickMm) : 9;
    const plateThickM = plateThickMm / 1000;
    const groutThickM = (plateSizeMode === 'inset') ? 0.025 : 0; // 25 mm Non-Shrink Grout bed in inset mode
    const totalLiftM = groutThickM + plateThickM;
    const legLenM = 0.22;      // 220 mm embedded anchor leg inside RC column core
    const hookLenM = 0.045;    // 45 mm inward 90° J-hook strictly inside stirrup cage
    const plates = [];
    const seenKeys = new Set();

    if (typeof columns !== 'undefined' && Array.isArray(columns)) {
      columns.forEach(c => {
        const fl = Number(c.floor);
        if (!Number.isFinite(fl) || fl < 0) return;
        const colTopY = _r3dGetLevelZ(fl + 1);
        if (Math.abs(colTopY - ringBeamEl) > 0.06 && fl !== roofFl - 1) return;
        const cx = gx[c.i];
        const cz = gy[c.j];
        if (!Number.isFinite(cx) || !Number.isFinite(cz)) return;
        const key = `${c.i}:${c.j}`;
        if (seenKeys.has(key)) return;
        seenKeys.add(key);

        let colW = Number(c.w) || 0;
        let colD = Number(c.d) || 0;
        if ((!colW || !colD) && typeof c.size === 'string' && c.size.includes('x')) {
          const parts = c.size.split('x').map(Number);
          colW = parts[0] || 0.20;
          colD = parts[1] || colW;
        }
        if (colW > 5) colW /= 100;
        if (colD > 5) colD /= 100;
        if (!colW) colW = 0.20;
        if (!colD) colD = colW;

        const dims = (typeof computeBasePlateDims === 'function')
          ? computeBasePlateDims(colW, colD, plateSizeMode)
          : {
              plateWM: plateSizeMode === 'full' ? colW : Math.max(0.10, Number((colW - 0.05).toFixed(4))),
              plateDM: plateSizeMode === 'full' ? colD : Math.max(0.10, Number((colD - 0.05).toFixed(4))),
              isInset: plateSizeMode !== 'full'
            };

        const plateW = dims.plateWM;
        const plateD = dims.plateDM;

        // 4 anchor legs inset 25-30 mm from plate edges (cleanly inside smaller inset plate & column stirrup cage)
        const insetX = Math.max(0.025, Math.min(0.035, plateW * 0.20));
        const insetZ = Math.max(0.025, Math.min(0.035, plateD * 0.20));
        const offX = Math.max(0.022, plateW * 0.5 - insetX);
        const offZ = Math.max(0.022, plateD * 0.5 - insetZ);
        const bolts = [
          { x: cx - offX, z: cz - offZ, sx: 1, sz: 1 },
          { x: cx + offX, z: cz - offZ, sx: -1, sz: 1 },
          { x: cx + offX, z: cz + offZ, sx: -1, sz: -1 },
          { x: cx - offX, z: cz + offZ, sx: 1, sz: -1 }
        ];

        plates.push({
          cx,
          cz,
          colW,
          colD,
          w: plateW,
          d: plateD,
          thick: plateThickM,
          groutThick: groutThickM,
          yGroutBottom: ringBeamEl,
          yGroutTop: ringBeamEl + groutThickM,
          yBottom: ringBeamEl + groutThickM,
          yTop: ringBeamEl + groutThickM + plateThickM,
          legLen: legLenM,
          hookLen: hookLenM,
          bolts
        });
      });
    }
    return {
      plates,
      plateCount: plates.length,
      boltCount: plates.length * 4,
      plateSizeMode,
      plateThickMm,
      plateThickM,
      groutThickM,
      totalLiftM,
      ringBeamEl
    };
  }

  function _r3dBuildRoofConnectionsGroup(THREE, model) {
    const info = collectRoofBasePlates3D(model);
    const group = new THREE.Group();
    group.name = 'roofConnectionsGroup';
    group.userData = {
      plateCount: info.plateCount,
      boltCount: info.boltCount,
      plateSizeMode: info.plateSizeMode,
      plateThickMm: info.plateThickMm,
      groutThickM: info.groutThickM
    };
    if (!info.plates.length) return { group, info };

    const dummy = new THREE.Object3D();
    const upVec = new THREE.Vector3(0, 1, 0);
    const p1 = new THREE.Vector3();
    const p2 = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const mid = new THREE.Vector3();
    const quat = new THREE.Quaternion();

    // Helper to build a single batched LineSegments outline for all boxes (1 draw call)
    function _buildBatchedBoxEdges(boxes, colorHex, opacity) {
      const verts = [];
      for (let i = 0; i < boxes.length; i++) {
        const b = boxes[i];
        const x0 = b.cx - b.w * 0.5, x1 = b.cx + b.w * 0.5;
        const y0 = b.y0, y1 = b.y1;
        const z0 = b.cz - b.d * 0.5, z1 = b.cz + b.d * 0.5;
        // Bottom rect
        verts.push(x0,y0,z0, x1,y0,z0,  x1,y0,z0, x1,y0,z1,  x1,y0,z1, x0,y0,z1,  x0,y0,z1, x0,y0,z0);
        // Top rect
        verts.push(x0,y1,z0, x1,y1,z0,  x1,y1,z0, x1,y1,z1,  x1,y1,z1, x0,y1,z1,  x0,y1,z1, x0,y1,z0);
        // 4 verticals
        verts.push(x0,y0,z0, x0,y1,z0,  x1,y0,z0, x1,y1,z0,  x1,y0,z1, x1,y1,z1,  x0,y0,z1, x0,y1,z1);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: opacity < 1, opacity });
      return new THREE.LineSegments(geo, mat);
    }

    // 0) Optional 25 mm Non-Shrink Grout Pad (InstancedMesh: full col.b x col.h in inset mode)
    if (info.groutThickM > 0.001) {
      const groutGeo = new THREE.BoxGeometry(1, 1, 1);
      const groutMat = new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        roughness: 0.85,
        metalness: 0.05
      });
      const groutInst = new THREE.InstancedMesh(groutGeo, groutMat, info.plates.length);
      groutInst.name = 'r3d_roofGroutPads';
      const groutEdgeBoxes = [];
      for (let i = 0; i < info.plates.length; i++) {
        const pl = info.plates[i];
        dummy.position.set(pl.cx, pl.yGroutBottom + pl.groutThick * 0.5, pl.cz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(pl.colW, pl.groutThick, pl.colD);
        dummy.updateMatrix();
        groutInst.setMatrixAt(i, dummy.matrix);
        groutEdgeBoxes.push({ cx: pl.cx, cz: pl.cz, w: pl.colW, d: pl.colD, y0: pl.yGroutBottom, y1: pl.yGroutTop });
      }
      groutInst.instanceMatrix.needsUpdate = true;
      group.add(groutInst);
      const groutEdges = _buildBatchedBoxEdges(groutEdgeBoxes, 0x475569, 0.78);
      groutEdges.name = 'r3d_roofGroutEdges';
      group.add(groutEdges);
    }

    // 1) Steel Base Plates (InstancedMesh: inset or full b x h x t)
    const plateGeo = new THREE.BoxGeometry(1, 1, 1);
    const plateMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.42,
      metalness: 0.65
    });
    const plateInst = new THREE.InstancedMesh(plateGeo, plateMat, info.plates.length);
    plateInst.name = 'r3d_roofBasePlates';

    // 2) Embedded J-Bolt Anchor Legs + 90° Inward Bottom Hooks (InstancedMesh: Ø12 mm)
    const boltSegs = [];
    const nutCenters = [];
    const plateEdgeBoxes = [];
    for (let i = 0; i < info.plates.length; i++) {
      const pl = info.plates[i];
      dummy.position.set(pl.cx, pl.yBottom + pl.thick * 0.5, pl.cz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(pl.w, pl.thick, pl.d);
      dummy.updateMatrix();
      plateInst.setMatrixAt(i, dummy.matrix);
      plateEdgeBoxes.push({ cx: pl.cx, cz: pl.cz, w: pl.w, d: pl.d, y0: pl.yBottom, y1: pl.yTop });

      for (let b = 0; b < pl.bolts.length; b++) {
        const bt = pl.bolts[b];
        const yTopBolt = pl.yTop + 0.010; // slight thread protrusion into nut
        const yBotBolt = pl.yGroutBottom - pl.legLen;
        // Vertical anchor leg passing through grout pad into RC column core
        boltSegs.push({ x1: bt.x, y1: yTopBolt, z1: bt.z, x2: bt.x, y2: yBotBolt, z2: bt.z });
        // 90° inward J-hook toward column center (strictly inside stirrup cage)
        const hdx = bt.sx * pl.hookLen * 0.707;
        const hdz = bt.sz * pl.hookLen * 0.707;
        boltSegs.push({ x1: bt.x, y1: yBotBolt, z1: bt.z, x2: bt.x + hdx, y2: yBotBolt, z2: bt.z + hdz });
        nutCenters.push({ x: bt.x, y: pl.yTop + 0.004, z: bt.z });
      }
    }
    plateInst.instanceMatrix.needsUpdate = true;
    group.add(plateInst);
    const plateEdges = _buildBatchedBoxEdges(plateEdgeBoxes, 0x0f172a, 0.90);
    plateEdges.name = 'r3d_roofPlateEdges';
    group.add(plateEdges);

    const boltGeo = new THREE.CylinderGeometry(0.006, 0.006, 1, 8);
    const boltMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.38,
      metalness: 0.72
    });
    const boltInst = new THREE.InstancedMesh(boltGeo, boltMat, boltSegs.length);
    boltInst.name = 'r3d_roofAnchorBolts';
    for (let i = 0; i < boltSegs.length; i++) {
      const s = boltSegs[i];
      p1.set(s.x1, s.y1, s.z1);
      p2.set(s.x2, s.y2, s.z2);
      dir.subVectors(p2, p1);
      const len = dir.length();
      if (!Number.isFinite(len) || len < 0.005) continue;
      mid.addVectors(p1, p2).multiplyScalar(0.5);
      quat.setFromUnitVectors(upVec, dir.normalize());
      dummy.position.copy(mid);
      dummy.quaternion.copy(quat);
      dummy.scale.set(1, len, 1);
      dummy.updateMatrix();
      boltInst.setMatrixAt(i, dummy.matrix);
    }
    boltInst.instanceMatrix.needsUpdate = true;
    group.add(boltInst);

    // 3) Subtle Bolt Nuts on top of plate (InstancedMesh)
    const nutGeo = new THREE.BoxGeometry(0.018, 0.008, 0.018);
    const nutMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.35,
      metalness: 0.75
    });
    const nutInst = new THREE.InstancedMesh(nutGeo, nutMat, nutCenters.length);
    nutInst.name = 'r3d_roofAnchorNuts';
    for (let i = 0; i < nutCenters.length; i++) {
      const nc = nutCenters[i];
      dummy.position.set(nc.x, nc.y, nc.z);
      dummy.rotation.set(0, Math.PI / 4, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      nutInst.setMatrixAt(i, dummy.matrix);
    }
    nutInst.instanceMatrix.needsUpdate = true;
    group.add(nutInst);

    return { group, info };
  }

  function r3dRefreshRoofSteel(skipRender = false) {
    if (!r3dState.mainActive || !r3dState.mainScene || typeof THREE === 'undefined') return null;
    if (r3dState.roofSteelGroup) {
      if (typeof disposeRoofSteelThreeGroup === 'function') {
        disposeRoofSteelThreeGroup(r3dState.roofSteelGroup);
      } else {
        _r3dDisposeGroup(r3dState.roofSteelGroup);
      }
      r3dState.roofSteelGroup = null;
    }
    if (typeof calculateRoofSteelModel !== 'function' || typeof buildRoofSteelThreeGroup !== 'function') {
      return null;
    }
    const model = calculateRoofSteelModel();
    const builtRoof = buildRoofSteelThreeGroup(THREE, model);
    if (builtRoof && builtRoof.group) {
      const rootGroup = new THREE.Group();
      rootGroup.name = 'roofSteelGroup';

      // Separate child group for steel roof framing so lifting framing NEVER lifts base plates or grout pads
      const framingGroup = builtRoof.group;
      framingGroup.name = 'roofFramingGroup';
      framingGroup.visible = true;

      // Build column-head Non-Shrink Grout pad (if inset) + steel base plate + 4 embedded J-bolts
      const conn = _r3dBuildRoofConnectionsGroup(THREE, model);
      const totalPlateLift = (conn && conn.info && conn.info.plateCount > 0) ? conn.info.totalLiftM : 0;

      // Compute exact soffit-to-centerline + outer-edge slope clearance
      const cfg = model.config || {};
      const theta = ((Number(cfg.pitchDeg) || 25) * Math.PI) / 180;
      const cosT = Math.max(0.35, Math.cos(theta));
      const tanT = Math.tan(theta);

      const hasSteelRing = (cfg.ringBeamType === 'steel_2c' || cfg.ringBeamType === 'steel_box');
      const ringCat = (typeof ROOF_STEEL_CATALOG !== 'undefined' && ROOF_STEEL_CATALOG[cfg.ringBeamSec || cfg.ridgeSec]) || { hMm: 150 };
      const rafterCat = (typeof ROOF_STEEL_CATALOG !== 'undefined' && ROOF_STEEL_CATALOG[cfg.rafterSec]) || { hMm: 100 };
      const hipCat = (typeof ROOF_STEEL_CATALOG !== 'undefined' && ROOF_STEEL_CATALOG[cfg.hipSec]) || rafterCat;
      const hRing = hasSteelRing ? (ringCat.hMm / 1000) : 0;
      const hRafter = rafterCat.hMm / 1000;
      const hHip = hipCat.hMm / 1000;

      // Half support width (use max column/plate width so sloped rafter clears both steel plate & grout pad outer lip)
      let maxSupportW = 0.20;
      if (conn && conn.info && conn.info.plates && conn.info.plates.length > 0) {
        for (let i = 0; i < conn.info.plates.length; i++) {
          const pl = conn.info.plates[i];
          const sw = Math.max(pl.colW || 0.20, pl.colD || 0.20, pl.w || 0.15, pl.d || 0.15);
          if (sw > maxSupportW) maxSupportW = sw;
        }
      }
      const halfSupport = maxSupportW * 0.5;
      const soffitToCenterRafter = (hRafter * 0.5) / cosT;
      const edgeClearance = halfSupport * tanT;
      // Sloped framing lift relative to ringEl so underside clears plate + grout outer edge cleanly
      const liftSloped = totalPlateLift + hRing + soffitToCenterRafter + edgeClearance;
      // Extra clearance for deeper hip rafters if hHip > hRafter
      const extraHipLift = Math.max(0, ((hHip - hRafter) * 0.5) / cosT);

      for (let i = 0; i < framingGroup.children.length; i++) {
        const mesh = framingGroup.children[i];
        const ud = mesh.userData || {};
        const role = ud.roofRole || '';
        if (role === 'ringBeam') {
          // Model placed ringBeam centerline at ringEl - hRing/2; lift by totalPlateLift + hRing so bottom = y_plate_top
          mesh.position.y += totalPlateLift + (ud.hM || hRing);
        } else if (role === 'kingPost') {
          if (ud.isVertical) {
            // Vertical king post: stretch/shift so bottom stays on tie beam top (y_plate_top + kingHM) and top meets lifted ridge
            const extraTop = Math.max(0, liftSloped - totalPlateLift);
            const origLen = Math.max(0.1, ud.lenM || 1.0);
            const newLen = origLen + extraTop;
            mesh.scale.y = newLen / origLen;
            mesh.position.y += totalPlateLift + extraTop * 0.5;
          } else {
            // Horizontal tie beam: bottom was at ringEl; lift by totalPlateLift so bottom = y_plate_top
            mesh.position.y += totalPlateLift;
          }
        } else if (role === 'hip') {
          mesh.position.y += liftSloped + extraHipLift;
        } else {
          // rafter, ridge, purlin: move rigidly together by liftSloped so purlins remain flush on top of rafters
          mesh.position.y += liftSloped;
        }
      }

      rootGroup.add(framingGroup);
      if (conn && conn.group && conn.info && conn.info.plateCount > 0) {
        rootGroup.add(conn.group);
      }
      rootGroup.userData = {
        yPlateTop: (conn && conn.info) ? (conn.info.ringBeamEl + totalPlateLift) : (model.elevations.ringBeamEl + totalPlateLift),
        liftSloped,
        totalPlateLift
      };
      rootGroup.visible = (typeof roofSteelState !== 'undefined') ? !!roofSteelState.visible3D : true;
      r3dState.mainScene.add(rootGroup);
      r3dState.roofSteelGroup = rootGroup;
      builtRoof.group = rootGroup;
    }
    if (typeof r3dSyncRoofToggleUI === 'function') r3dSyncRoofToggleUI();
    if (!skipRender && r3dState.mainRenderer && r3dState.mainCamera) {
      r3dState.mainRenderer.render(r3dState.mainScene, r3dState.mainCamera);
    }
    return builtRoof;
  }

  function _r3dRebuildMainModel() {
    if (!r3dState.mainActive || !r3dState.mainScene || typeof THREE === 'undefined') return;
    if (r3dState.mainContentGroup) {
      _r3dDisposeGroup(r3dState.mainContentGroup);
      r3dState.mainContentGroup = null;
    }

    const curFl = (typeof currentFloor !== 'undefined') ? Number(currentFloor) : 0;
    const isoTag = r3dState.isolateFootingTag || '';
    const light = _r3dIsLightTheme();
    r3dState.mainScene.background = new THREE.Color(light ? 0xf8fafc : 0x0f172a);

    // v11.23: Dedicated RCPlanFootingRebar path for isolated F1 (pCount <= 1)
    // Uses createBarSegment + shared CylinderGeometry cache (zero CatmullRomCurve3/TubeGeometry),
    // resolveF1RebarSpec(calc), buildFootingConcrete, and fitCameraToFooting()
    // Dedicated F3 3-pile chamfered-hex fan footing preset (E.K. DESIGN style, zero BOQ impact, keeps F1 v11.25 untouched)
    const isoFootingObj = (isoTag && typeof footings !== 'undefined' && Array.isArray(footings))
      ? footings.find(f => String(f.tag || 'F1') === isoTag)
      : null;
    if ((isoTag === 'F3' || (isoFootingObj && Number(isoFootingObj.pileCount) === 3)) && window.RCPlanFootingRebar && typeof window.RCPlanFootingRebar.buildF3Footing3D === 'function') {
      const f3Built = window.RCPlanFootingRebar.buildF3Footing3D({ light });
      r3dState.mainScene.add(f3Built.group);
      r3dState.mainContentGroup = f3Built.group;
      const builtRoof = r3dRefreshRoofSteel(true);
      if (builtRoof && builtRoof.group) builtRoof.group.visible = false;

      r3dState.mainLastStats = {
        segmentsRaw: f3Built.barCount,
        instances: f3Built.barCount,
        instancedMeshes: 0,
        concreteBoxes: 6,
        pedestalBoxes: 1,
        roofMembers: 0,
        hookInspectCount: 0,
        coreBoxCount: 0,
        isolatedTag: isoTag,
        usedRCPlanFootingRebar: true,
        isF3Preset: true,
        bounds: f3Built.bounds
      };
      r3dState.mainLastHookInspect = null;
      r3dState.mainLastFootingMeta = [f3Built.meta];

      const statsEl = document.getElementById('r3d-stats-badge');
      if (statsEl) statsEl.textContent = `ฐาน F3 (3 เข็ม) • ${f3Built.barCount} ชุดเหล็ก`;
      window.RCPlanFootingRebar.fitCameraToFooting(
        r3dState.mainCamera,
        r3dState.mainControls,
        f3Built.bounds,
        r3dState.camPreset === 'fit' ? 'iso' : r3dState.camPreset
      );
      _r3dRefreshHookInspectOverlay();
      _r3dRefreshFootingTagUI();
      if (typeof bimRefresh3DAnalysisOverlay === 'function') bimRefresh3DAnalysisOverlay();
      if (r3dState.mainRenderer) r3dState.mainRenderer.render(r3dState.mainScene, r3dState.mainCamera);
      return;
    }

    if (isoFootingObj && (Number(isoFootingObj.pileCount) || 0) <= 1 && window.RCPlanFootingRebar) {
      const f = isoFootingObj;
      const gx = (typeof gridX !== 'undefined' && Array.isArray(gridX)) ? gridX : [0];
      const gy = (typeof gridY !== 'undefined' && Array.isArray(gridY)) ? gridY : [0];
      const fx = gx[f.i] || 0;
      const fz = gy[f.j] || 0;
      const yFootTop = _r3dGetLevelZ(0);
      const det = (typeof getFootingDesignDetail === 'function') ? getFootingDesignDetail(f) : null;
      const ped = (typeof columns !== 'undefined' && Array.isArray(columns))
        ? columns.find(c => Number(c.floor) === 0 && c.i === f.i && c.j === f.j)
        : null;
      const pDims = (ped && typeof getColDims === 'function') ? getColDims(ped) : { w: 0.20, l: 0.20 };
      const pMain = ped ? _r3dParseBar(ped.mainBar || '4-DB16', 4, 'DB16') : { n: 4, mm: 16 };
      const pTie = ped ? _r3dParseTie(ped.tieBar || 'RB6@0.15', 'RB6', 0.15) : { mm: 6, spaceM: 0.15 };
      const calcInput = Object.assign({}, f, {
        colW: pDims.w, colL: pDims.l,
        colMainN: pMain.n, colMainDiaMm: pMain.mm,
        colTieDiaMm: pTie.mm, colTieSpace: pTie.spaceM
      });
      const spec = window.RCPlanFootingRebar.resolveF1RebarSpec(calcInput, det);
      const root = new THREE.Group();
      root.name = 'r3d_main_root_f1';
      const concBuilt = window.RCPlanFootingRebar.buildFootingConcrete(spec, {
        light, showConcrete: r3dState.showConcrete, fx, fz, yFootTop
      });
      const rebarBuilt = window.RCPlanFootingRebar.buildFootingRebar3D(spec, {
        showMainBars: r3dState.showMainBars,
        showStirrups: r3dState.showStirrups,
        showPileDowels: r3dState.showPileDowels,
        fx, fz, yFootTop
      });
      root.add(concBuilt.group);
      root.add(rebarBuilt.group);
      const bounds = new THREE.Box3();
      if (!concBuilt.bounds.isEmpty()) bounds.union(concBuilt.bounds);
      if (!rebarBuilt.bounds.isEmpty()) bounds.union(rebarBuilt.bounds);

      r3dState.mainScene.add(root);
      r3dState.mainContentGroup = root;
      const builtRoof = r3dRefreshRoofSteel(true);
      if (builtRoof && builtRoof.group) builtRoof.group.visible = false;

      r3dState.mainLastStats = {
        segmentsRaw: rebarBuilt.barCount,
        instances: rebarBuilt.barCount,
        instancedMeshes: 0,
        concreteBoxes: concBuilt.group.children.length,
        pedestalBoxes: 1,
        roofMembers: 0,
        hookInspectCount: 0,
        coreBoxCount: 0,
        isolatedTag: isoTag,
        usedRCPlanFootingRebar: true,
        bounds
      };
      r3dState.mainLastHookInspect = null;
      r3dState.mainLastFootingMeta = [rebarBuilt.meta];

      const statsEl = document.getElementById('r3d-stats-badge');
      if (statsEl) statsEl.textContent = `ฐาน ${isoTag} • ${rebarBuilt.barCount} ท่อนเหล็ก`;
      window.RCPlanFootingRebar.fitCameraToFooting(
        r3dState.mainCamera,
        r3dState.mainControls,
        bounds,
        r3dState.camPreset === 'fit' ? 'iso' : r3dState.camPreset
      );
      _r3dRefreshHookInspectOverlay();
      _r3dRefreshFootingTagUI();
      if (typeof bimRefresh3DAnalysisOverlay === 'function') bimRefresh3DAnalysisOverlay();
      if (r3dState.mainRenderer) r3dState.mainRenderer.render(r3dState.mainScene, r3dState.mainCamera);
      return;
    }

    const hasF3Builder = !!(window.RCPlanFootingRebar && typeof window.RCPlanFootingRebar.buildF3Footing3D === 'function');
    const data = collectModelRebarData3D({
      floorFilter: isoTag ? 0 : (r3dState.scope === 'floor' ? curFl : 'all'),
      includeSlabMesh: isoTag ? false : r3dState.showSlabMesh,
      includeStirrups: r3dState.showStirrups,
      isolateFootingTag: isoTag,
      skipF3Footings: hasF3Builder
    });
    const built = _r3dBuildThreeGroup(data, {
      showConcrete: r3dState.showConcrete,
      showMainBars: r3dState.showMainBars,
      showStirrups: r3dState.showStirrups,
      showSlabMesh: isoTag ? false : r3dState.showSlabMesh,
      showPileDowels: r3dState.showPileDowels,
      light
    });

    // v11.27: In whole-building mode, render any F3 / 3-pile footing with the exact E.K. DESIGN 3-way fan preset (never 1.40x1.30 box)
    let hasF3InScene = false;
    let f3MetaRef = null;
    if (hasF3Builder && !isoTag && (r3dState.scope === 'all' || curFl === 0) && typeof footings !== 'undefined' && Array.isArray(footings)) {
      const gxArr = _r3dGridXPos();
      const gyArr = _r3dGridYPos();
      const yTop0 = _r3dGetLevelZ(0);
      footings.forEach(f => {
        const fTagUp = String(f.tag || '').toUpperCase();
        const pCnt = Number(f.pileCount) || 0;
        if (fTagUp !== 'F3' && pCnt !== 3) return;
        const fx = gxArr[f.i] ?? 0;
        const fz = gyArr[f.j] ?? 0;
        const f3Built = window.RCPlanFootingRebar.buildF3Footing3D({
          cx: fx, cz: fz, yFootBot: yTop0 - 0.90, light
        });
        built.root.add(f3Built.group);
        if (f3Built.bounds && !f3Built.bounds.isEmpty()) built.bounds.union(f3Built.bounds);
        hasF3InScene = true;
        if (!f3MetaRef) f3MetaRef = f3Built.meta;
      });
    }

    r3dState.mainScene.add(built.root);
    r3dState.mainContentGroup = built.root;

    // BIM Phase 1: Attach standalone Steel Roof Framing group (hidden when isolating a footing)
    const builtRoof = r3dRefreshRoofSteel(true);
    if (builtRoof && builtRoof.group) {
      if (isoTag) {
        builtRoof.group.visible = false;
      } else if (builtRoof.group.visible && builtRoof.bounds && !builtRoof.bounds.isEmpty()) {
        built.bounds.union(builtRoof.bounds);
      }
    }

    r3dState.mainLastStats = {
      segmentsRaw: data.segments.length,
      instances: built.totalInstances,
      instancedMeshes: built.instancedRebarMeshes,
      concreteBoxes: built.concreteCount,
      pedestalBoxes: data.concreteBoxes.filter(b => b.kind === 'pedestal').length,
      roofMembers: (typeof roofSteelState !== 'undefined' && roofSteelState.lastModel) ? roofSteelState.lastModel.members.length : 0,
      hookInspectCount: (data.hookInspect && data.hookInspect.hooks) ? data.hookInspect.hooks.length : 0,
      coreBoxCount: (data.hookInspect && data.hookInspect.coreBoxes) ? data.hookInspect.coreBoxes.length : 0,
      isolatedTag: isoTag,
      hasF3InScene,
      bounds: built.bounds
    };
    r3dState.mainLastHookInspect = data.hookInspect || null;
    r3dState.mainLastFootingMeta = f3MetaRef
      ? [f3MetaRef].concat(data.footingMeta || [])
      : (data.footingMeta || []);

    const statsEl = document.getElementById('r3d-stats-badge');
    if (statsEl) {
      statsEl.textContent = isoTag
        ? `ฐาน ${isoTag} • ${built.totalInstances} ท่อนเหล็ก`
        : `${built.totalInstances} ท่อนเหล็ก • ${built.instancedRebarMeshes} InstancedMesh`;
    }
    if (isoTag && window.RCPlanFootingRebar && typeof window.RCPlanFootingRebar.fitCameraToFooting === 'function') {
      window.RCPlanFootingRebar.fitCameraToFooting(r3dState.mainCamera, r3dState.mainControls, built.bounds, r3dState.camPreset === 'fit' ? 'iso' : r3dState.camPreset);
    } else {
      _r3dFitCameraToBounds(r3dState.mainCamera, r3dState.mainControls, built.bounds, r3dState.camPreset === 'fit' ? 'iso' : r3dState.camPreset);
    }
    _r3dRefreshHookInspectOverlay();
    _r3dRefreshFootingTagUI();
    if (typeof bimRefresh3DAnalysisOverlay === 'function') bimRefresh3DAnalysisOverlay();
    if (r3dState.mainRenderer) r3dState.mainRenderer.render(r3dState.mainScene, r3dState.mainCamera);
  }

  function _r3dRefreshFootingTagUI() {
    // 1) Sync #r3d-foot-isolate dropdown options (always include standalone F3 3-pile fan preset)
    const sel = document.getElementById('r3d-foot-isolate');
    if (sel) {
      const modelTags = (typeof footings !== 'undefined' && Array.isArray(footings))
        ? [...new Set(footings.map(f => String(f.tag || 'F1')))]
        : [];
      const tags = [...new Set(modelTags.concat(['F3']))].sort();
      const prev = r3dState.isolateFootingTag || '';
      const optHtml = ['<option value="">ทั้งอาคาร</option>']
        .concat(tags.map(t => `<option value="${t}"${t === prev ? ' selected' : ''}>${t === 'F3' ? 'เฉพาะ F3 (3 เข็ม)' : `เฉพาะ ${t}`}</option>`))
        .join('');
      if (sel.innerHTML !== optHtml) sel.innerHTML = optHtml;
      sel.value = tags.includes(prev) ? prev : '';
    }

    // 1b) Sync quick F3 preset button (#r3d-btn-f3-preset)
    const btnF3 = document.getElementById('r3d-btn-f3-preset');
    if (btnF3) {
      const f3On = r3dState.isolateFootingTag === 'F3';
      btnF3.className = f3On
        ? 'px-1.5 py-0.5 rounded bg-rose-600 text-white border border-rose-400 font-black text-[9.5px] shadow transition'
        : 'px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-rose-300 border border-rose-500/60 font-bold text-[9.5px] transition';
    }

    // 2) Sync toggle button style
    const btn = document.getElementById('r3d-btn-foot-tags');
    if (btn) {
      btn.className = r3dState.showFootingTags
        ? 'px-1.5 py-0.5 rounded bg-purple-600 text-white border border-purple-400 font-black text-[9.5px] shadow transition'
        : 'px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600 font-bold text-[9.5px] transition';
    }

    // 3) Render compact tier summary table (#r3d-foot-tag-table) when tags enabled OR isolating a footing
    const tbl = document.getElementById('r3d-foot-tag-table');
    if (!tbl) return;
    const metas = r3dState.mainLastFootingMeta || [];
    const hasF3 = !!(r3dState.mainLastStats && r3dState.mainLastStats.hasF3InScene);
    const show = !!(r3dState.mainActive && (r3dState.showFootingTags || r3dState.isolateFootingTag) && metas.length > 0);
    if (!show) {
      tbl.classList.add('hidden');
      tbl.innerHTML = '';
      if (hasF3) _r3dApplyF1RebarFilter();
      else {
        const fBar = document.getElementById('r3d-f1-filter-bar');
        if (fBar) fBar.classList.add('hidden');
      }
      return;
    }
    const target = r3dState.isolateFootingTag
      ? (metas.find(m => m.tag === r3dState.isolateFootingTag) || metas[0])
      : metas[0];
    const _tierRole = (grp) => {
      if (grp === 'footCage') return 'cage';
      if (grp === 'footTieF1') return 'ties';
      if (grp === 'f3Layer1') return 'layer1';
      if (grp === 'f3Layer2') return 'layer2';
      if (grp === 'f3Layer3') return 'layer3';
      return '';
    };
    const rows = (target.tiers || []).map(tr => {
      const role = _tierRole(tr.group);
      return `<tr${role ? ` data-f1-role="${role}"` : ''} class="border-t border-slate-700/60 transition-opacity">` +
        `<td class="py-0.5 pr-1.5 font-mono font-bold whitespace-nowrap"><span class="inline-block w-2.5 h-2.5 rounded-sm mr-1 align-middle" style="background:${tr.color};"></span>${tr.code}</td>` +
        `<td class="py-0.5 pr-1.5 font-mono whitespace-nowrap">${tr.spec}</td>` +
        `<td class="py-0.5 text-[9px] opacity-85">${tr.role}</td>` +
      `</tr>`;
    }).join('');
    const dowelRow = target.pCount > 0
      ? `<tr data-f1-role="dowel" class="border-t border-slate-700/60 opacity-85 transition-opacity"><td class="py-0.5 pr-1.5 font-mono font-bold whitespace-nowrap"><span class="inline-block w-2.5 h-2.5 rounded-sm mr-1 align-middle" style="background:${R3D_COLORS.pileDowel};"></span>Dowel</td><td class="py-0.5 pr-1.5 font-mono whitespace-nowrap">${target.pCount * 4}-${(target.isF3Preset || target.pCount >= 5) ? 'DB16' : 'DB12'}</td><td class="py-0.5 text-[9px]">Visual-only (12D)</td></tr>`
      : '';
    const specNote = (target.specType)
      ? `<div class="mt-1 pt-1 border-t border-slate-700/60 text-[8.5px] font-mono text-emerald-300">✅ ${target.specType}</div>`
      : '';
    const secToggleBtn = target.pCount <= 1
      ? `<button id="r3d-btn-foot-sec" type="button" onclick="r3dToggleFootingSection()" class="text-[8.5px] font-bold px-1.5 py-0.5 rounded bg-blue-600/90 hover:bg-blue-500 text-white border border-blue-400/60 transition cursor-pointer" title="เปิด/ปิดรูปตัด A-A">📐 A-A</button>`
      : '';
    tbl.innerHTML =
      `<div class="flex items-center justify-between gap-1.5 mb-1">` +
        `<span class="font-black text-[10px] truncate">🧱 ${target.tag} <span class="font-normal opacity-75">(${target.size} ม.)</span></span>` +
        `<div class="flex items-center gap-1 shrink-0">${secToggleBtn}<span class="text-[8.5px] font-mono px-1 rounded bg-slate-800 text-sky-300 border border-slate-700">${target.pCount > 0 ? `${target.pCount} เข็ม` : 'ฐานแผ่'}</span></div>` +
      `</div>` +
      `<table class="w-full text-[9.5px] leading-tight"><tbody>${rows}${dowelRow}</tbody></table>${specNote}`;
    tbl.classList.remove('hidden');

    // 4) Render paired 2D Section A-A SVG Callout Panel (#r3d-foot-section-panel) for F1 footing (v11.21)
    _r3dRefreshFootingSectionPanel(target);
    // 5) Sync compact F1 rebar-layer selector bar (#r3d-f1-filter-bar) & group visibility (v11.26)
    _r3dApplyF1RebarFilter();
  }

  function _r3dBuildF1SectionSvg(target, light) {
    const sp = (window.RCPlanFootingRebar && typeof window.RCPlanFootingRebar.resolveF1RebarSpec === 'function')
      ? window.RCPlanFootingRebar.resolveF1RebarSpec(target.spec || target)
      : null;
    const w = (sp && sp.w) || Number(target.w) || 0.80;
    const halfWStr = (w * 0.5).toFixed(2);
    const wStr = w.toFixed(2);
    const bg = light ? '#ffffff' : '#0f172a';
    const fg = light ? '#0f172a' : '#f1f5f9';
    const muted = light ? '#475569' : '#94a3b8';
    const dimCol = light ? '#334155' : '#cbd5e1';
    const concFill = light ? '#f8fafc' : '#1e293b';
    const leanFill = light ? '#cbd5e1' : '#334155';
    const sandFill = light ? '#f5e6c4' : '#4a3d24';
    const pileFill = light ? '#cbd5e1' : '#475569';
    const pedFill = light ? '#f1f5f9' : '#1e293b';

    // Branch A: 1-Pile Footing (pCount === 1) — Approved Option (ค) + B.E. 2566 (>= 15 cm embedment)
    if (target.pCount === 1) {
      const d = (sp && sp.d) || Number(target.d) || 0.60;
      const dStr = d.toFixed(2);
      const embedM = Math.max(0.15, (sp && sp.pileEmbedM) || Number(target.pileEmbedM) || 0.15);
      const embedCm = Math.round(embedM * 100);
      const cageTier = (target.tiers || []).find(t => t.group === 'footCage');
      const tieTier = (target.tiers || []).find(t => t.group === 'footTieF1');
      const cageSpec = (sp && sp.botLabel) || (cageTier ? cageTier.spec : '8+8-DB16');
      const tieSpec = (sp && sp.f1dLabel) || (tieTier ? tieTier.spec : '5-DB12');
      const nDots = Math.max(2, Math.min(12, (sp && sp.botNX) || 6));

      const fx0 = 78, fy0 = 52, fw = 104, fh = 86;
      const fx1 = fx0 + fw, fcx = fx0 + fw * 0.5, fBotY = fy0 + fh;
      const leanH = 10, sandH = 14, pedW = 32, pedH = 20, pileW = 28;
      const pileL = fcx - pileW * 0.5, pileR = fcx + pileW * 0.5;
      const embFrac = Math.min(0.46, Math.max(0.28, embedM / Math.max(0.30, d)));
      const pileTopY = fBotY - Math.round(fh * embFrac);
      const pileBotY = fBotY + leanH + sandH + 18;

      const cx0 = fx0 + 10, cx1 = fx1 - 10;
      const cy0 = fy0 + 9, cy1 = fBotY - 9;
      const matY = pileTopY - 5; // Raised bottom mat strictly above pile cut-off
      const startHookY = matY - 5;
      const dowelTopY = Math.max(cy0 + 11, Math.min(startHookY - 12, cy0 + 13));

      const rCnt = (sp && sp.rCnt) || 5;
      let tieLines = '';
      let tieLeaderY = Math.round((cy0 + cy1) * 0.5);
      for (let i = 0; i < rCnt; i++) {
        const ty = cy0 + 6 + ((cy1 - cy0 - 12) * i) / Math.max(1, rCnt - 1);
        if (i === rCnt - 2) tieLeaderY = Math.round(ty);
        if (ty < pileTopY - 1) {
          tieLines += `<line x1="${cx0 - 4}" y1="${ty.toFixed(1)}" x2="${cx1 + 4}" y2="${ty.toFixed(1)}" stroke="#EA580C" stroke-width="1.4" stroke-dasharray="4 2"/>`;
        } else {
          tieLines += `<line x1="${cx0 - 4}" y1="${ty.toFixed(1)}" x2="${pileL - 2}" y2="${ty.toFixed(1)}" stroke="#EA580C" stroke-width="1.4" stroke-dasharray="3.5 2"/>`;
          tieLines += `<line x1="${pileR + 2}" y1="${ty.toFixed(1)}" x2="${cx1 + 4}" y2="${ty.toFixed(1)}" stroke="#EA580C" stroke-width="1.4" stroke-dasharray="3.5 2"/>`;
        }
        tieLines += `<circle cx="${cx0 - 4}" cy="${ty.toFixed(1)}" r="2.0" fill="#EA580C"/>`;
        tieLines += `<circle cx="${cx1 + 4}" cy="${ty.toFixed(1)}" r="2.0" fill="#EA580C"/>`;
      }
      let botDots = '';
      for (let i = 0; i < nDots; i++) {
        const dx = cx0 + 5 + ((cx1 - cx0 - 10) * i) / Math.max(1, nDots - 1);
        botDots += `<circle cx="${dx.toFixed(1)}" cy="${(matY - 2).toFixed(1)}" r="1.7" fill="#1D4ED8"/>`;
      }
      const callX = 210;
      const mkLeader = (x1, y1, y2, col, line1, line2) =>
        `<polyline points="${x1},${y1} ${callX - 8},${y2} ${callX},${y2}" fill="none" stroke="${col}" stroke-width="1.15"/>` +
        `<circle cx="${x1}" cy="${y1}" r="2" fill="${col}"/>` +
        `<text x="${callX + 4}" y="${y2 - 2}" fill="${col}" font-size="8.5" font-weight="700" font-family="sans-serif">${line1}</text>` +
        `<text x="${callX + 4}" y="${y2 + 8}" fill="${muted}" font-size="7.4" font-family="monospace">${line2}</text>`;

      return (
        `<svg viewBox="0 0 346 214" width="100%" xmlns="http://www.w3.org/2000/svg" style="display:block;height:auto;background:${bg};border-radius:6px;">` +
          `<line x1="${fx0}" y1="13" x2="${fx1}" y2="13" stroke="${dimCol}" stroke-width="0.9"/>` +
          `<line x1="${fx0}" y1="9" x2="${fx0}" y2="17" stroke="${dimCol}" stroke-width="0.9"/>` +
          `<line x1="${fx1}" y1="9" x2="${fx1}" y2="17" stroke="${dimCol}" stroke-width="0.9"/>` +
          `<text x="${fcx}" y="10" text-anchor="middle" fill="${fg}" font-size="8.4" font-weight="700" font-family="monospace">${wStr} m</text>` +
          `<line x1="${fx0}" y1="24" x2="${fx1}" y2="24" stroke="${dimCol}" stroke-width="0.8"/>` +
          `<line x1="${fx0}" y1="21" x2="${fx0}" y2="27" stroke="${dimCol}" stroke-width="0.8"/>` +
          `<line x1="${fcx}" y1="21" x2="${fcx}" y2="27" stroke="${dimCol}" stroke-width="0.8"/>` +
          `<line x1="${fx1}" y1="21" x2="${fx1}" y2="27" stroke="${dimCol}" stroke-width="0.8"/>` +
          `<text x="${fx0 + fw * 0.25}" y="21" text-anchor="middle" fill="${muted}" font-size="7.3" font-family="monospace">${halfWStr}</text>` +
          `<text x="${fx0 + fw * 0.75}" y="21" text-anchor="middle" fill="${muted}" font-size="7.3" font-family="monospace">${halfWStr}</text>` +
          `<g data-f1-role="concrete">` +
            `<rect x="${fcx - pedW * 0.5}" y="${fy0 - pedH}" width="${pedW}" height="${pedH}" fill="${pedFill}" stroke="${fg}" stroke-width="1.2"/>` +
            `<rect x="${fx0}" y="${fy0}" width="${fw}" height="${fh}" fill="${concFill}" stroke="${fg}" stroke-width="1.5"/>` +
            `<rect x="${fx0 - 8}" y="${fBotY}" width="${fw + 16}" height="${leanH}" fill="${leanFill}" stroke="${fg}" stroke-width="0.9"/>` +
            `<rect x="${fx0 - 8}" y="${fBotY + leanH}" width="${fw + 16}" height="${sandH}" fill="${sandFill}" stroke="${fg}" stroke-width="0.9"/>` +
            `<rect x="${pileL}" y="${pileTopY}" width="${pileW}" height="${pileBotY - pileTopY}" fill="${pileFill}" fill-opacity="0.82" stroke="${fg}" stroke-width="1.2"/>` +
            `<line x1="${fcx - 5}" y1="${pileTopY}" x2="${fcx - 5}" y2="${pileBotY}" stroke="${muted}" stroke-width="0.7"/>` +
            `<line x1="${fcx + 5}" y1="${pileTopY}" x2="${fcx + 5}" y2="${pileBotY}" stroke="${muted}" stroke-width="0.7"/>` +
            `<line x1="${pileL}" y1="${pileTopY}" x2="${pileR}" y2="${pileTopY}" stroke="${fg}" stroke-width="1.4"/>` +
          `</g>` +
          `<g data-f1-role="cage">` +
            `<path d="M ${cx0 + 16} ${cy0} L ${cx0} ${cy0} L ${cx0} ${cy1} L ${pileL - 4} ${cy1}" fill="none" stroke="#1D4ED8" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>` +
            `<path d="M ${cx1 - 16} ${cy0} L ${cx1} ${cy0} L ${cx1} ${cy1} L ${pileR + 4} ${cy1}" fill="none" stroke="#1D4ED8" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>` +
            `<line x1="${cx0}" y1="${matY}" x2="${cx1}" y2="${matY}" stroke="#1D4ED8" stroke-width="2.4" stroke-linecap="round"/>` +
            botDots +
          `</g>` +
          `<g data-f1-role="ties">${tieLines}</g>` +
          `<g data-f1-role="starter">` +
            `<path d="M ${fcx - 25} ${startHookY} L ${fcx - 11} ${startHookY} L ${fcx - 11} ${fy0 - pedH + 2}" fill="none" stroke="#16A34A" stroke-width="2.0" stroke-linejoin="round"/>` +
            `<path d="M ${fcx + 25} ${startHookY} L ${fcx + 11} ${startHookY} L ${fcx + 11} ${fy0 - pedH + 2}" fill="none" stroke="#16A34A" stroke-width="2.0" stroke-linejoin="round"/>` +
          `</g>` +
          `<g data-f1-role="dowel">` +
            `<path d="M ${fcx - 5} ${pileTopY + 18} L ${fcx - 5} ${dowelTopY} L ${fcx - 22} ${dowelTopY}" fill="none" stroke="#9333EA" stroke-width="1.7" stroke-dasharray="3 1.5" stroke-linejoin="round"/>` +
            `<path d="M ${fcx + 5} ${pileTopY + 18} L ${fcx + 5} ${dowelTopY} L ${fcx + 22} ${dowelTopY}" fill="none" stroke="#9333EA" stroke-width="1.7" stroke-dasharray="3 1.5" stroke-linejoin="round"/>` +
          `</g>` +
          `<line x1="30" y1="${fy0}" x2="30" y2="${fBotY}" stroke="${dimCol}" stroke-width="0.9"/>` +
          `<line x1="27" y1="${fy0}" x2="33" y2="${fy0}" stroke="${dimCol}" stroke-width="0.9"/>` +
          `<line x1="27" y1="${fBotY}" x2="33" y2="${fBotY}" stroke="${dimCol}" stroke-width="0.9"/>` +
          `<text x="25" y="${fy0 + 4}" text-anchor="end" fill="${muted}" font-size="7.1" font-family="monospace">T</text>` +
          `<text x="25" y="${fy0 + fh * 0.5 + 3}" text-anchor="end" fill="${fg}" font-size="8.0" font-weight="700" font-family="monospace">${dStr}</text>` +
          `<text x="25" y="${fBotY - 2}" text-anchor="end" fill="${muted}" font-size="7.1" font-family="monospace">B</text>` +
          `<line x1="30" y1="${fBotY}" x2="30" y2="${fBotY + leanH}" stroke="${dimCol}" stroke-width="0.8"/>` +
          `<text x="25" y="${fBotY + leanH - 1}" text-anchor="end" fill="${muted}" font-size="6.9" font-family="monospace">0.05</text>` +
          `<line x1="30" y1="${fBotY + leanH}" x2="30" y2="${fBotY + leanH + sandH}" stroke="${dimCol}" stroke-width="0.8"/>` +
          `<text x="25" y="${fBotY + leanH + sandH - 2}" text-anchor="end" fill="${muted}" font-size="6.9" font-family="monospace">0.10</text>` +
          `<line x1="70" y1="${pileTopY}" x2="70" y2="${fBotY}" stroke="#059669" stroke-width="1.0"/>` +
          `<line x1="67" y1="${pileTopY}" x2="73" y2="${pileTopY}" stroke="#059669" stroke-width="1.0"/>` +
          `<line x1="67" y1="${fBotY}" x2="73" y2="${fBotY}" stroke="#059669" stroke-width="1.0"/>` +
          `<line x1="73" y1="${pileTopY}" x2="${pileL - 2}" y2="${pileTopY}" stroke="#10b981" stroke-width="0.85" stroke-dasharray="3 2"/>` +
          `<text x="66" y="${Math.round((pileTopY + fBotY) * 0.5 + 3)}" text-anchor="end" fill="#059669" font-size="7.1" font-weight="700" font-family="monospace">≥${embedCm}cm</text>` +
          `<text x="${fcx}" y="${pileBotY + 11}" text-anchor="middle" fill="${muted}" font-size="7.4" font-family="monospace">${String((sp && sp.pileSize) || target.pileSize || 'I-0.22')} • ฝัง ${embedCm} ซม.</text>` +
          `<g data-f1-role="starter">${mkLeader(fcx + 11, fy0 - 11, 34, '#16A34A', 'เหล็กตอม่อ', 'Starter Bars')}</g>` +
          `<g data-f1-role="cage">${mkLeader(cx1, cy0 + 2, 63, '#1D4ED8', 'ตะกร้อเต็มลูก', cageSpec)}</g>` +
          `<g data-f1-role="dowel">${mkLeader(fcx + 22, dowelTopY, 91, '#9333EA', 'Dowel เข็ม', 'Visual-only 12D')}</g>` +
          `<g data-f1-role="ties">${mkLeader(cx1 + 4, tieLeaderY, 120, '#EA580C', 'ปลอกรัด F1d', tieSpec)}</g>` +
          `<line x1="${fx1 + 8}" y1="${fBotY + 5}" x2="${callX}" y2="${fBotY + 10}" stroke="${muted}" stroke-width="0.8"/>` +
          `<text x="${callX + 4}" y="${fBotY + 12}" fill="${muted}" font-size="7.3" font-family="sans-serif">คอนกรีตหยาบ 0.05 ม.</text>` +
          `<line x1="${fx1 + 8}" y1="${fBotY + leanH + 7}" x2="${callX}" y2="${fBotY + leanH + 15}" stroke="${muted}" stroke-width="0.8"/>` +
          `<text x="${callX + 4}" y="${fBotY + leanH + 17}" fill="${muted}" font-size="7.3" font-family="sans-serif">ทรายหยาบอัดแน่น 0.10 ม.</text>` +
          `<text x="173" y="206" text-anchor="middle" fill="${fg}" font-size="9.0" font-weight="800" font-family="sans-serif">รูปตัด A-A ฐาน ${target.tag} (${wStr}×${dStr} ม.) — แบบ (ค)</text>` +
        `</svg>`
      );
    }

    // Branch B: Spread Footing (pCount === 0) — Clean 2D X/Z Bottom+Top Mesh & Column-Only Ties
    const d = (sp && sp.d) || Number(target.d) || 0.40;
    const dStr = d.toFixed(2);
    const botTier = (target.tiers || []).find(t => t.group === 'footCage');
    const topTier = (target.tiers || []).find(t => t.group === 'footTieF1');
    const botSpec = (sp && sp.botLabel) || (botTier ? botTier.spec : '8+8-DB16');
    const topSpec = (sp && sp.topLabel) || (topTier ? topTier.spec : botSpec);
    const nBotDots = Math.max(2, Math.min(12, (sp && sp.botNX) || 6));
    const nTopDots = Math.max(2, Math.min(12, (sp && sp.topNX) || nBotDots));

    // Geometry in SVG units (viewBox 0 0 346 206)
    const fx0 = 62, fy0 = 68, fw = 114, fh = 68;
    const fx1 = fx0 + fw;
    const fcx = fx0 + fw * 0.5;
    const fBotY = fy0 + fh;
    const leanH = 10, sandH = 14;
    const pedW = 32, pedH = 36;

    // 2D Bottom & Top Mesh (straight X/Z grid bars inside cover — ZERO footing-sized hoops!)
    const mx0 = fx0 + 10, mx1 = fx1 - 10;
    const botMeshY = fBotY - 10;
    const topMeshY = fy0 + 10;
    const startHookY = botMeshY - 5;

    let botDots = '', topDots = '';
    for (let i = 0; i < nBotDots; i++) {
      const dx = mx0 + 5 + ((mx1 - mx0 - 10) * i) / Math.max(1, nBotDots - 1);
      botDots += `<circle cx="${dx.toFixed(1)}" cy="${(botMeshY - 2.2).toFixed(1)}" r="1.8" fill="#1D4ED8"/>`;
    }
    if (topTier) {
      for (let i = 0; i < nTopDots; i++) {
        const dx = mx0 + 5 + ((mx1 - mx0 - 10) * i) / Math.max(1, nTopDots - 1);
        topDots += `<circle cx="${dx.toFixed(1)}" cy="${(topMeshY + 2.2).toFixed(1)}" r="1.7" fill="#EA580C"/>`;
      }
    }

    // Column ties strictly inside column/pedestal shaft above footing (0.40 -> 1.00 m)
    let colTies = '';
    for (let i = 0; i < 3; i++) {
      const ty = (fy0 - pedH + 7) + i * 11;
      colTies += `<line x1="${fcx - 13}" y1="${ty}" x2="${fcx + 13}" y2="${ty}" stroke="#64748b" stroke-width="1.2"/>`;
    }

    const callX = 204;
    const mkLeader = (x1, y1, y2, col, line1, line2) =>
      `<polyline points="${x1},${y1} ${callX - 8},${y2} ${callX},${y2}" fill="none" stroke="${col}" stroke-width="1.15"/>` +
      `<circle cx="${x1}" cy="${y1}" r="2" fill="${col}"/>` +
      `<text x="${callX + 4}" y="${y2 - 2}" fill="${col}" font-size="8.4" font-weight="700" font-family="sans-serif">${line1}</text>` +
      `<text x="${callX + 4}" y="${y2 + 8}" fill="${muted}" font-size="7.3" font-family="monospace">${line2}</text>`;

    return (
      `<svg viewBox="0 0 346 206" width="100%" xmlns="http://www.w3.org/2000/svg" style="display:block;height:auto;background:${bg};border-radius:6px;">` +
        // Top width dimensions (total W + W/2 | W/2)
        `<line x1="${fx0}" y1="12" x2="${fx1}" y2="12" stroke="${dimCol}" stroke-width="0.9"/>` +
        `<line x1="${fx0}" y1="8" x2="${fx0}" y2="16" stroke="${dimCol}" stroke-width="0.9"/>` +
        `<line x1="${fx1}" y1="8" x2="${fx1}" y2="16" stroke="${dimCol}" stroke-width="0.9"/>` +
        `<text x="${fcx}" y="9" text-anchor="middle" fill="${fg}" font-size="8.4" font-weight="700" font-family="monospace">${wStr} m</text>` +
        `<line x1="${fx0}" y1="23" x2="${fx1}" y2="23" stroke="${dimCol}" stroke-width="0.8"/>` +
        `<line x1="${fx0}" y1="20" x2="${fx0}" y2="26" stroke="${dimCol}" stroke-width="0.8"/>` +
        `<line x1="${fcx}" y1="20" x2="${fcx}" y2="26" stroke="${dimCol}" stroke-width="0.8"/>` +
        `<line x1="${fx1}" y1="20" x2="${fx1}" y2="26" stroke="${dimCol}" stroke-width="0.8"/>` +
        `<text x="${fx0 + fw * 0.25}" y="20" text-anchor="middle" fill="${muted}" font-size="7.2" font-family="monospace">${halfWStr}</text>` +
        `<text x="${fx0 + fw * 0.75}" y="20" text-anchor="middle" fill="${muted}" font-size="7.2" font-family="monospace">${halfWStr}</text>` +

        // Column shaft & Footing concrete box + lean + sand
        `<g data-f1-role="concrete">` +
          `<rect x="${fcx - pedW * 0.5}" y="${fy0 - pedH}" width="${pedW}" height="${pedH}" fill="${pedFill}" stroke="${fg}" stroke-width="1.2"/>` +
          `<rect x="${fx0}" y="${fy0}" width="${fw}" height="${fh}" fill="${concFill}" stroke="${fg}" stroke-width="1.5"/>` +
          `<rect x="${fx0 - 8}" y="${fBotY}" width="${fw + 16}" height="${leanH}" fill="${leanFill}" stroke="${fg}" stroke-width="0.9"/>` +
          `<rect x="${fx0 - 8}" y="${fBotY + leanH}" width="${fw + 16}" height="${sandH}" fill="${sandFill}" stroke="${fg}" stroke-width="0.9"/>` +
        `</g>` +

        // Column ties (ONLY inside column shaft above footing)
        `<g data-f1-role="starter">${colTies}</g>` +
        // 1) Bottom Mesh (Blue #1D4ED8 — straight 2D X/Z bars at bottom cover)
        `<g data-f1-role="cage">` +
          `<line x1="${mx0}" y1="${botMeshY}" x2="${mx1}" y2="${botMeshY}" stroke="#1D4ED8" stroke-width="2.4" stroke-linecap="round"/>` +
          botDots +
        `</g>` +
        // 2) Top Mesh (Orange #EA580C — straight 2D X/Z bars at top cover, no hoops)
        (topTier ? `<g data-f1-role="ties"><line x1="${mx0}" y1="${topMeshY}" x2="${mx1}" y2="${topMeshY}" stroke="#EA580C" stroke-width="2.2" stroke-linecap="round"/>${topDots}</g>` : '') +
        // 3) Green column starter bars (#16A34A) extending down to Bottom Mesh with >=15cm 90° L-hook
        `<g data-f1-role="starter">` +
          `<path d="M ${fcx - 32} ${startHookY} L ${fcx - 11} ${startHookY} L ${fcx - 11} ${fy0 - pedH + 2}" fill="none" stroke="#16A34A" stroke-width="2.1" stroke-linejoin="round"/>` +
          `<path d="M ${fcx + 32} ${startHookY} L ${fcx + 11} ${startHookY} L ${fcx + 11} ${fy0 - pedH + 2}" fill="none" stroke="#16A34A" stroke-width="2.1" stroke-linejoin="round"/>` +
        `</g>` +

        // Left vertical dimensions: T, d, B, lean 0.05, sand 0.10
        `<line x1="42" y1="${fy0}" x2="42" y2="${fBotY}" stroke="${dimCol}" stroke-width="0.9"/>` +
        `<line x1="39" y1="${fy0}" x2="45" y2="${fy0}" stroke="${dimCol}" stroke-width="0.9"/>` +
        `<line x1="39" y1="${fBotY}" x2="45" y2="${fBotY}" stroke="${dimCol}" stroke-width="0.9"/>` +
        `<text x="36" y="${fy0 + 4}" text-anchor="end" fill="${muted}" font-size="7.1" font-family="monospace">T</text>` +
        `<text x="36" y="${fy0 + fh * 0.5 + 3}" text-anchor="end" fill="${fg}" font-size="8.2" font-weight="700" font-family="monospace">${dStr}</text>` +
        `<text x="36" y="${fBotY - 2}" text-anchor="end" fill="${muted}" font-size="7.1" font-family="monospace">B</text>` +
        `<line x1="42" y1="${fBotY}" x2="42" y2="${fBotY + leanH}" stroke="${dimCol}" stroke-width="0.8"/>` +
        `<text x="36" y="${fBotY + leanH - 1}" text-anchor="end" fill="${muted}" font-size="6.9" font-family="monospace">0.05</text>` +
        `<line x1="42" y1="${fBotY + leanH}" x2="42" y2="${fBotY + leanH + sandH}" stroke="${dimCol}" stroke-width="0.8"/>` +
        `<text x="36" y="${fBotY + leanH + sandH - 2}" text-anchor="end" fill="${muted}" font-size="6.9" font-family="monospace">0.10</text>` +

        // Right-side clean leader callouts
        `<g data-f1-role="starter">${mkLeader(fcx + 13, fy0 - pedH + 18, 38, '#64748b', 'ปลอกเสา', 'เฉพาะในโซนเสา')}</g>` +
        `<g data-f1-role="starter">${mkLeader(fcx + 11, fy0 - 8, 66, '#16A34A', 'เหล็กเสา (L-hook)', 'งอ 90° ≥ 15 ซม.')}</g>` +
        (topTier ? `<g data-f1-role="ties">${mkLeader(mx1, topMeshY, 96, '#EA580C', 'ตะแกรงบน 2 มิติ', topSpec)}</g>` : '') +
        `<g data-f1-role="cage">${mkLeader(mx1, botMeshY, 126, '#1D4ED8', 'ตะแกรงล่าง 2 มิติ', botSpec)}</g>` +
        `<line x1="${fx1 + 8}" y1="${fBotY + 5}" x2="${callX}" y2="${fBotY + 12}" stroke="${muted}" stroke-width="0.8"/>` +
        `<text x="${callX + 4}" y="${fBotY + 14}" fill="${muted}" font-size="7.3" font-family="sans-serif">คอนกรีตหยาบ 0.05 ม.</text>` +
        `<line x1="${fx1 + 8}" y1="${fBotY + leanH + 7}" x2="${callX}" y2="${fBotY + leanH + 17}" stroke="${muted}" stroke-width="0.8"/>` +
        `<text x="${callX + 4}" y="${fBotY + leanH + 19}" fill="${muted}" font-size="7.3" font-family="sans-serif">ทรายหยาบอัดแน่น 0.10 ม.</text>` +
        // Bottom caption
        `<text x="173" y="196" text-anchor="middle" fill="${fg}" font-size="9.0" font-weight="800" font-family="sans-serif">รูปตัด A-A ฐาน ${target.tag} (${wStr}×${dStr} ม.) — ตะแกรง 2 มิติ</text>` +
      `</svg>`
    );
  }

  function r3dToggleLayersPanel(forceCollapse = null) {
    const body = document.getElementById('r3d-layers-body');
    const btn = document.getElementById('r3d-btn-layers-fold');
    if (!body) return;
    const collapse = (forceCollapse !== null) ? !!forceCollapse : !body.classList.contains('hidden');
    body.classList.toggle('hidden', collapse);
    if (btn) btn.textContent = collapse ? '▸ เมนู' : '▾ ย่อ';
  }

  function _r3dRefreshFootingSectionPanel(target) {
    const panel = document.getElementById('r3d-foot-section-panel');
    if (!panel) return;
    const isF1 = !!(target && target.pCount <= 1);
    const shouldShow = r3dState.mainActive && isF1 && (
      r3dState.showFootingSection !== null
        ? !!r3dState.showFootingSection
        : (window.innerWidth >= 768 && !!r3dState.isolateFootingTag)
    );
    if (!shouldShow) {
      panel.classList.add('hidden');
      panel.innerHTML = '';
      if (window.innerWidth < 768 && r3dState._autoFoldedLayersForSec) {
        r3dState._autoFoldedLayersForSec = false;
        r3dToggleLayersPanel(false);
      }
      return;
    }
    if (window.innerWidth < 768) {
      const tbl = document.getElementById('r3d-foot-tag-table');
      if (tbl) tbl.classList.add('hidden');
      r3dState._autoFoldedLayersForSec = true;
      r3dToggleLayersPanel(true);
    }
    const light = _r3dIsLightTheme();
    panel.innerHTML =
      `<div class="flex items-center justify-between gap-2 mb-1">` +
        `<span class="font-black text-[10px]">📐 Section A-A (${target.tag})</span>` +
        `<button type="button" onclick="r3dToggleFootingSection(false)" class="text-[9px] px-1.5 rounded bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white border border-slate-700 transition">✕</button>` +
      `</div>` +
      _r3dBuildF1SectionSvg(target, light);
    panel.classList.remove('hidden');
  }

  function r3dToggleFootingSection(forceState = null) {
    const cur = (r3dState.showFootingSection !== null)
      ? !!r3dState.showFootingSection
      : (window.innerWidth >= 768 && !!r3dState.isolateFootingTag);
    r3dState.showFootingSection = (forceState !== null) ? !!forceState : !cur;
    _r3dRefreshFootingTagUI();
  }

  function r3dSetIsolateFooting(tag) {
    r3dState.isolateFootingTag = String(tag || '').trim();
    if (r3dState.isolateFootingTag) {
      r3dState.showFootingTags = true;
      // Ensure #r3d-f1-filter-bar is visible immediately (not hidden behind collapsed #r3d-layers-body)
      r3dToggleLayersPanel(false);
    } else {
      r3dState.showFootingSection = null;
    }
    _r3dRebuildMainModel();
  }

  function r3dToggleFootingTags(forceState = null) {
    r3dState.showFootingTags = (forceState !== null) ? !!forceState : !r3dState.showFootingTags;
    _r3dRefreshFootingTagUI();
    if (!r3dState.showFootingTags && !r3dState.isolateFootingTag) {
      const panel = document.getElementById('r3d-foot-section-panel');
      if (panel) panel.classList.add('hidden');
    }
  }

  function _r3dGetActiveFilterSpec() {
    const isF3 = !!(r3dState.mainLastStats && (r3dState.mainLastStats.isF3Preset || (!r3dState.isolateFootingTag && r3dState.mainLastStats.hasF3InScene)));
    if (isF3) {
      return {
        isF3: true,
        items: [
          { role: 'layer1',   label: 'ชั้น 1',       dot: '#DC2626', border: 'border-red-500',     title: 'ชั้น 1 (แดง) 6-DB25 แผ่ 0°' },
          { role: 'layer2',   label: 'ชั้น 2',       dot: '#16A34A', border: 'border-emerald-500', title: 'ชั้น 2 (เขียว) 6-DB25 แผ่ +120°' },
          { role: 'layer3',   label: 'ชั้น 3',       dot: '#2563EB', border: 'border-blue-500',    title: 'ชั้น 3 (น้ำเงิน) 6-DB25 แผ่ -120°' },
          { role: 'ties',     label: 'รัดรอบ',       dot: '#EA580C', border: 'border-orange-500',  title: '1-DB16 รัดรอบขอบฐาน' },
          { role: 'dowel',    label: 'Dowel',        dot: '#9333EA', border: 'border-purple-500',  title: 'DOWEL 4-DB16/เข็ม (Visual-only ไม่รวมใน BOQ)' },
          { role: 'concrete', label: 'คอนกรีต/เข็ม', dot: '#64748b', border: 'border-slate-500',   title: 'คอนกรีตฐาน + ลีน + ทราย + เสาเข็ม 3 ต้น' }
        ]
      };
    }
    return {
      isF3: false,
      items: [
        { role: 'cage',     label: 'F1a+b',        dot: '#1D4ED8', border: 'border-blue-500',    title: 'โครงตะกร้อเต็มลูก F1a+b' },
        { role: 'ties',     label: 'F1d',          dot: '#EA580C', border: 'border-orange-500',  title: 'เหล็กรัดรอบ F1d' },
        { role: 'starter',  label: 'ตอม่อ',        dot: '#16A34A', border: 'border-emerald-500', title: 'เหล็กตอม่อ Starter Bars' },
        { role: 'dowel',    label: 'Dowel',        dot: '#9333EA', border: 'border-purple-500',  title: 'Visual-only (ไม่รวมใน BOQ)' },
        { role: 'concrete', label: 'คอนกรีต/เข็ม', dot: '#64748b', border: 'border-slate-500',   title: 'คอนกรีตฐานและหัวเสาเข็ม' }
      ]
    };
  }

  function _r3dEnsureRoleFilter() {
    if (!r3dState.f1RoleFilter) r3dState.f1RoleFilter = {};
    ['cage', 'ties', 'starter', 'dowel', 'concrete', 'layer1', 'layer2', 'layer3'].forEach(k => {
      if (typeof r3dState.f1RoleFilter[k] === 'undefined') r3dState.f1RoleFilter[k] = true;
    });
    return r3dState.f1RoleFilter;
  }

  function _r3dApplyF1RebarFilter() {
    const f = _r3dEnsureRoleFilter();
    const spec = _r3dGetActiveFilterSpec();
    const bar = document.getElementById('r3d-f1-filter-bar');
    const hasF3 = !!(r3dState.mainLastStats && r3dState.mainLastStats.hasF3InScene);
    const showBar = !!(r3dState.mainActive && (r3dState.isolateFootingTag || hasF3));
    if (bar) {
      bar.classList.toggle('hidden', !showBar);
      if (showBar) {
        const allOn = spec.items.every(it => !!f[it.role]);
        const allCls = allOn
          ? 'px-1.5 py-0.5 rounded text-[9.5px] font-black border transition bg-blue-600 text-white border-blue-400'
          : 'px-1.5 py-0.5 rounded text-[9.5px] font-bold border transition bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-600';
        const chipsHtml = spec.items.map(it => {
          const on = !!f[it.role];
          const cls = on
            ? `px-1.5 py-0.5 rounded text-[9.5px] font-bold border transition inline-flex items-center gap-1 bg-slate-800 text-white ${it.border}`
            : 'px-1.5 py-0.5 rounded text-[9.5px] font-bold border transition inline-flex items-center gap-1 bg-slate-900/60 text-slate-500 border-slate-700 opacity-50 line-through';
          return `<button id="r3d-f1f-${it.role}" type="button" onclick="r3dToggleF1RebarFilter('${it.role}')" class="${cls}" title="${it.title}"><span class="inline-block w-2 h-2 rounded-full shrink-0" style="background:${it.dot}"></span>${it.label}</button>`;
        }).join('');
        bar.innerHTML =
          `<span class="text-[9.5px] font-bold text-slate-400 mr-0.5">🎯 กรองเหล็ก:</span>` +
          `<button id="r3d-f1f-all" type="button" onclick="r3dToggleF1RebarFilter('all')" class="${allCls}">ทั้งหมด</button>` +
          chipsHtml;
      }
    }

    // Toggle 3D mesh/group visibility directly (zero geometry rebuild, zero BOQ/cache impact)
    if (r3dState.mainContentGroup && typeof r3dState.mainContentGroup.traverse === 'function') {
      r3dState.mainContentGroup.traverse(obj => {
        const role = obj && obj.userData && obj.userData.f1Role;
        if (role && Object.prototype.hasOwnProperty.call(f, role)) {
          obj.visible = !!f[role];
        }
      });
    }

    // Sync Legend rows (#r3d-foot-tag-table)
    const tbl = document.getElementById('r3d-foot-tag-table');
    if (tbl) {
      tbl.querySelectorAll('tr[data-f1-role]').forEach(tr => {
        const role = tr.getAttribute('data-f1-role');
        if (!role || !Object.prototype.hasOwnProperty.call(f, role)) return;
        const on = !!f[role];
        tr.style.opacity = on ? '1' : '0.32';
        tr.style.textDecoration = on ? '' : 'line-through';
      });
    }

    // Sync Section A-A SVG groups (#r3d-foot-section-panel)
    const sec = document.getElementById('r3d-foot-section-panel');
    if (sec) {
      sec.querySelectorAll('[data-f1-role]').forEach(el => {
        const role = el.getAttribute('data-f1-role');
        if (!role || !Object.prototype.hasOwnProperty.call(f, role)) return;
        el.style.opacity = f[role] ? '1' : '0.14';
      });
    }

    if (r3dState.mainActive && r3dState.mainRenderer && r3dState.mainScene && r3dState.mainCamera) {
      r3dState.mainRenderer.render(r3dState.mainScene, r3dState.mainCamera);
    }
  }

  function r3dToggleF1RebarFilter(role, forceState = null) {
    const f = _r3dEnsureRoleFilter();
    const spec = _r3dGetActiveFilterSpec();
    if (role === 'all') {
      spec.items.forEach(it => { f[it.role] = true; });
    } else if (Object.prototype.hasOwnProperty.call(f, role)) {
      f[role] = (forceState !== null) ? !!forceState : !f[role];
    }
    _r3dApplyF1RebarFilter();
    return Object.assign({}, f);
  }

  function _r3dRefreshHookInspectOverlay() {
    const btn = document.getElementById('r3d-btn-hook-inspect');
    if (btn) {
      btn.className = r3dState.showHookInspect
        ? 'px-1.5 py-0.5 rounded bg-cyan-600 text-white border border-cyan-400 font-black text-[9.5px] shadow transition'
        : 'px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600 font-bold text-[9.5px] transition';
    }
    if (typeof THREE === 'undefined' || !r3dState.mainScene) return;
    const old = r3dState.mainScene.getObjectByName('hook_inspect_overlay');
    if (old) _r3dDisposeGroup(old);

    if (!r3dState.showHookInspect || !r3dState.mainLastHookInspect) return;
    const hi = r3dState.mainLastHookInspect;
    const grp = new THREE.Group();
    grp.name = 'hook_inspect_overlay';

    // 1) Confined column core wireframe boxes (emerald)
    const coreMat = new THREE.LineBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.72, depthTest: false });
    (hi.coreBoxes || []).forEach(cb => {
      const boxGeo = new THREE.BoxGeometry(cb.sx, cb.sy, cb.sz);
      const edges = new THREE.EdgesGeometry(boxGeo);
      boxGeo.dispose();
      const wire = new THREE.LineSegments(edges, coreMat);
      wire.position.set(cb.cx, cb.cy, cb.cz);
      wire.renderOrder = 40;
      grp.add(wire);
    });

    // 2) Hook centerline rCL curves (top=cyan, special=rose/amber, bot=sky)
    const matByKind = {
      top: new THREE.LineBasicMaterial({ color: 0x06b6d4, depthTest: false }),
      special: new THREE.LineBasicMaterial({ color: 0xf43f5e, depthTest: false }),
      bot: new THREE.LineBasicMaterial({ color: 0xf59e0b, depthTest: false })
    };
    (hi.hooks || []).forEach(hk => {
      if (!hk.pts || hk.pts.length < 3) return;
      const vecs = hk.pts.map(p => new THREE.Vector3(p[0], p[1], p[2]));
      const path = buildFilletedPath(vecs, hk.rCL);
      const sampled = path.getPoints ? path.getPoints(16) : vecs;
      const lg = new THREE.BufferGeometry().setFromPoints(sampled);
      const ln = new THREE.Line(lg, matByKind[hk.kind] || matByKind.top);
      ln.renderOrder = 50;
      grp.add(ln);
    });

    r3dState.mainScene.add(grp);
  }

  function r3dToggleHookInspect(forceState = null) {
    r3dState.showHookInspect = (forceState !== null) ? !!forceState : !r3dState.showHookInspect;
    _r3dRefreshHookInspectOverlay();
    if (r3dState.mainRenderer && r3dState.mainScene && r3dState.mainCamera) {
      r3dState.mainRenderer.render(r3dState.mainScene, r3dState.mainCamera);
    }
  }

  function _r3dMountMainStage() {
    const stage = document.getElementById('r3d-stage');
    if (!stage) return;
    if (typeof THREE === 'undefined' || typeof THREE.InstancedMesh !== 'function') {
      stage.innerHTML = `<div class="w-full h-full flex items-center justify-center p-6 text-center bg-slate-900/95 text-slate-100 rounded-xl">
        <div class="max-w-sm space-y-2">
          <div class="text-2xl">📴</div>
          <div class="text-sm font-black">ไม่พบ Three.js (โหมดออฟไลน์)</div>
          <div class="text-xs text-slate-300">เปิดอินเทอร์เน็ตครั้งแรกเพื่อโหลด WebGL 3D Rebar Studio — คุณยังสามารถกด <b>📦 SketchUp (.rb)</b> เพื่อส่งออกโมเดล 3 มิติแบบออฟไลน์ได้ 100%</div>
        </div>
      </div>`;
      return;
    }

    if (!r3dState.slabDefaultApplied) {
      r3dState.showSlabMesh = (typeof slabs !== 'undefined' && Array.isArray(slabs)) ? slabs.length <= 25 : true;
      const cbSlab = document.getElementById('r3d-chk-slab');
      if (cbSlab) cbSlab.checked = r3dState.showSlabMesh;
      r3dState.slabDefaultApplied = true;
    }

    const mount = document.getElementById('r3d-webgl-mount');
    if (!mount) return;
    const rect = stage.getBoundingClientRect();
    const w = Math.max(260, Math.round(rect.width || stage.clientWidth || 800));
    const h = Math.max(260, Math.round(rect.height || stage.clientHeight || 560));

    if (!r3dState.mainRenderer) {
      const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      mount.innerHTML = '';
      mount.appendChild(renderer.domElement);

      const camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 300);
      const controls = (typeof THREE.OrbitControls === 'function') ? new THREE.OrbitControls(camera, renderer.domElement) : null;
      if (controls) {
        controls.enableDamping = true;
        controls.dampingFactor = 0.08;
      }
      r3dState.mainRenderer = renderer;
      r3dState.mainScene = _r3dSetupBasicScene(_r3dIsLightTheme());
      r3dState.mainCamera = camera;
      r3dState.mainControls = controls;

      const onResize = () => {
        if (!r3dState.mainActive || !r3dState.mainRenderer) return;
        const rc = stage.getBoundingClientRect();
        const nw = Math.max(200, Math.round(rc.width || 600));
        const nh = Math.max(200, Math.round(rc.height || 400));
        r3dState.mainCamera.aspect = nw / nh;
        r3dState.mainCamera.updateProjectionMatrix();
        r3dState.mainRenderer.setSize(nw, nh, false);
      };
      r3dState.mainResizeBound = onResize;
      window.addEventListener('resize', onResize);
    } else {
      r3dState.mainCamera.aspect = w / h;
      r3dState.mainCamera.updateProjectionMatrix();
      r3dState.mainRenderer.setSize(w, h, false);
    }

    _r3dRebuildMainModel();

    if (!r3dState.mainRafId) {
      const loop = () => {
        if (!r3dState.mainActive || !r3dState.mainRenderer) {
          r3dState.mainRafId = null;
          return;
        }
        r3dState.mainRafId = requestAnimationFrame(loop);
        if (r3dState.mainControls) r3dState.mainControls.update();
        r3dState.mainRenderer.render(r3dState.mainScene, r3dState.mainCamera);
      };
      loop();
    }
  }

  function _r3dTeardownMainStage() {
    if (r3dState.mainRafId) {
      cancelAnimationFrame(r3dState.mainRafId);
      r3dState.mainRafId = null;
    }
    if (r3dState.mainContentGroup) {
      _r3dDisposeGroup(r3dState.mainContentGroup);
      r3dState.mainContentGroup = null;
    }
    if (r3dState.roofSteelGroup) {
      if (typeof disposeRoofSteelThreeGroup === 'function') {
        disposeRoofSteelThreeGroup(r3dState.roofSteelGroup);
      } else {
        _r3dDisposeGroup(r3dState.roofSteelGroup);
      }
      r3dState.roofSteelGroup = null;
    }
    if (r3dState.mainResizeBound) {
      window.removeEventListener('resize', r3dState.mainResizeBound);
      r3dState.mainResizeBound = null;
    }
    if (r3dState.mainControls && typeof r3dState.mainControls.dispose === 'function') {
      r3dState.mainControls.dispose();
      r3dState.mainControls = null;
    }
    if (window.RCPlanFootingRebar && typeof window.RCPlanFootingRebar.dispose === 'function') {
      try { window.RCPlanFootingRebar.dispose(); } catch (_) {}
    }
    if (r3dState.mainRenderer) {
      try { r3dState.mainRenderer.dispose(); } catch (_) {}
      r3dState.mainRenderer = null;
    }
    r3dState.mainScene = null;
    r3dState.mainCamera = null;
  }

  function toggleMain3DRebarStudio(forceState = null) {
    const next = forceState !== null ? !!forceState : !r3dState.mainActive;
    r3dState.mainActive = next;
    const stage = document.getElementById('r3d-stage');
    const layers = document.getElementById('r3d-layers');
    const camBar = document.getElementById('r3d-cam-bar');
    const dcOverlay = document.getElementById('dc-3d-overlay');
    if (stage) stage.classList.toggle('hidden', !next);
    if (layers) layers.classList.toggle('hidden', !next);
    if (camBar) camBar.classList.toggle('hidden', !next);
    _r3dUpdateMainButtons();

    if (next) {
      if (typeof viewMode !== 'undefined' && viewMode !== '3d' && typeof setViewMode === 'function') {
        setViewMode('3d');
      }
      // If a footing is currently selected when opening 3D, auto-focus it so fitCameraToFooting() frames it immediately
      if (!r3dState.isolateFootingTag && typeof selectedElement !== 'undefined' && selectedElement && selectedElement.type === 'footing' && selectedElement.tag) {
        r3dState.isolateFootingTag = String(selectedElement.tag);
        r3dState.showFootingTags = true;
      }
      // v11.07 High UX Fix: Auto-collapse & hide #dc-3d-overlay so it never blocks #r3d-layers or #r3d-cam-bar
      if (typeof toggle3DOverlayPanel === 'function') toggle3DOverlayPanel(true);
      if (dcOverlay) dcOverlay.classList.add('hidden');
      setTimeout(_r3dMountMainStage, 20);
    } else {
      _r3dTeardownMainStage();
      const bimLeg = document.getElementById('bim-3d-legend');
      if (bimLeg) bimLeg.classList.add('hidden');
      const ftTbl = document.getElementById('r3d-foot-tag-table');
      if (ftTbl) ftTbl.classList.add('hidden');
      const ftSec = document.getElementById('r3d-foot-section-panel');
      if (ftSec) ftSec.classList.add('hidden');
      const f1Bar = document.getElementById('r3d-f1-filter-bar');
      if (f1Bar) f1Bar.classList.add('hidden');
      if (dcOverlay && typeof viewMode !== 'undefined' && viewMode === '3d') {
        dcOverlay.classList.remove('hidden');
      }
    }
  }

  function r3dSetCameraPreset(preset) {
    r3dState.camPreset = preset || 'iso';
    _r3dUpdateMainButtons();
    if (!r3dState.mainActive || !r3dState.mainCamera || !r3dState.mainLastStats) return;
    const mode = preset === 'fit' ? 'iso' : preset;
    if (r3dState.isolateFootingTag && window.RCPlanFootingRebar && typeof window.RCPlanFootingRebar.fitCameraToFooting === 'function') {
      window.RCPlanFootingRebar.fitCameraToFooting(
        r3dState.mainCamera,
        r3dState.mainControls,
        r3dState.mainLastStats.bounds,
        mode
      );
    } else {
      _r3dFitCameraToBounds(
        r3dState.mainCamera,
        r3dState.mainControls,
        r3dState.mainLastStats.bounds,
        mode
      );
    }
    if (r3dState.mainRenderer) r3dState.mainRenderer.render(r3dState.mainScene, r3dState.mainCamera);
  }

  function r3dApplyLayerFilter() {
    const cbConc = document.getElementById('r3d-chk-conc');
    const cbMain = document.getElementById('r3d-chk-main');
    const cbStir = document.getElementById('r3d-chk-stir');
    const cbSlab = document.getElementById('r3d-chk-slab');
    const cbDowel = document.getElementById('r3d-chk-dowel');
    if (cbConc) r3dState.showConcrete = cbConc.checked;
    if (cbMain) r3dState.showMainBars = cbMain.checked;
    if (cbStir) r3dState.showStirrups = cbStir.checked;
    if (cbSlab) r3dState.showSlabMesh = cbSlab.checked;
    if (cbDowel) r3dState.showPileDowels = cbDowel.checked;
    _r3dRebuildMainModel();
  }

  function r3dSetScope(scope) {
    r3dState.scope = scope === 'floor' ? 'floor' : 'all';
    const bAll = document.getElementById('r3d-scope-all');
    const bFl = document.getElementById('r3d-scope-floor');
    if (bAll && bFl) {
      const isFl = r3dState.scope === 'floor';
      bAll.className = !isFl ? 'px-2 py-0.5 rounded bg-blue-600 text-white font-bold text-[10px]' : 'px-2 py-0.5 rounded text-slate-300 font-semibold text-[10px]';
      bFl.className = isFl ? 'px-2 py-0.5 rounded bg-blue-600 text-white font-bold text-[10px]' : 'px-2 py-0.5 rounded text-slate-300 font-semibold text-[10px]';
    }
    _r3dRebuildMainModel();
  }

  // ===========================================================================
  // 4) ISOLATED 3D JOINT VIEWER INSIDE #jd-modal + A3L SNAPSHOT
  // ===========================================================================
  function _r3dComputeJointCropBox(joint) {
    const gx = _r3dGridXPos();
    const gy = _r3dGridYPos();
    const ref = joint && joint.nodeRef;
    let cx = gx[0] || 0, cy = _r3dGetLevelZ(1), cz = gy[0] || 0;

    if (ref && typeof ref.i === 'number' && typeof ref.j === 'number') {
      cx = gx[ref.i] ?? 0;
      cz = gy[ref.j] ?? 0;
      cy = _r3dGetLevelZ(ref.floor || 1);
    } else if (joint && joint.code === 'FTG-PED' && typeof footings !== 'undefined' && footings.length > 0) {
      const f = footings[0];
      cx = gx[f.i] ?? 0;
      cz = gy[f.j] ?? 0;
      cy = _r3dGetLevelZ(0) + 0.10;
    } else if (joint && String(joint.code || '').startsWith('SB-PB-') && typeof secondaryBeams !== 'undefined' && secondaryBeams.length > 0) {
      const sb = secondaryBeams[0];
      cx = Number(sb.x1) || 0;
      cz = Number(sb.y1) || 0;
      cy = _r3dGetLevelZ(sb.floor || 1) - 0.15;
    } else if (typeof columns !== 'undefined' && columns.length > 0) {
      const c = columns.find(col => col.floor >= 1) || columns[0];
      cx = gx[c.i] ?? 0;
      cz = gy[c.j] ?? 0;
      cy = _r3dGetLevelZ(c.floor + 1);
    }

    return {
      min: { x: cx - 1.15, y: cy - 0.95, z: cz - 1.15 },
      max: { x: cx + 1.15, y: cy + 0.95, z: cz + 1.15 }
    };
  }

  function r3dSupportsJoint3D(joint) {
    if (!joint) return false;
    const c = String(joint.code || '');
    return c.startsWith('BC-') || c.startsWith('SB-PB-') || c === 'FTG-PED' || c === 'PED-GB-C1';
  }

  function r3dDisposeJoint3D() {
    r3dState.jdActive = false;
    if (r3dState.jdRafId) {
      cancelAnimationFrame(r3dState.jdRafId);
      r3dState.jdRafId = null;
    }
    if (r3dState.jdContentGroup) {
      _r3dDisposeGroup(r3dState.jdContentGroup);
      r3dState.jdContentGroup = null;
    }
    if (r3dState.jdControls && typeof r3dState.jdControls.dispose === 'function') {
      r3dState.jdControls.dispose();
      r3dState.jdControls = null;
    }
    if (r3dState.jdRenderer) {
      try { r3dState.jdRenderer.dispose(); } catch (_) {}
      r3dState.jdRenderer = null;
    }
    r3dState.jdScene = null;
    r3dState.jdCamera = null;
  }

  function r3dRenderJoint3D(joint) {
    const svgWrap = document.getElementById('jd-svg-wrap');
    const cWrap = document.getElementById('r3d-jd-canvas-wrap');
    const legend = document.getElementById('r3d-jd-legend');
    if (!cWrap) return;

    if (!r3dState.jdActive || !r3dSupportsJoint3D(joint)) {
      cWrap.classList.add('hidden');
      if (legend) legend.classList.add('hidden');
      if (svgWrap) svgWrap.classList.remove('hidden');
      r3dDisposeJoint3D();
      return;
    }

    if (svgWrap) svgWrap.classList.add('hidden');
    cWrap.classList.remove('hidden');
    if (legend) {
      legend.innerHTML = R3D_GROUP_LABELS.map(([k, lbl]) =>
        `<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800/80 border border-slate-700 text-[10px] font-bold text-slate-100 r3d-leg-chip"><span class="inline-block w-2.5 h-2.5 rounded-full" style="background:${R3D_COLORS[k]}"></span>${lbl}</span>`
      ).join('');
      legend.classList.remove('hidden');
    }

    const mount = document.getElementById('r3d-jd-mount');
    if (!mount) return;
    if (typeof THREE === 'undefined' || typeof THREE.InstancedMesh !== 'function') {
      mount.innerHTML = `<div class="p-6 text-center text-xs text-slate-300">ต้องใช้อินเทอร์เน็ตเพื่อโหลด Three.js WebGL — คุณยังสามารถส่งออก SketchUp (.rb) แบบออฟไลน์ได้</div>`;
      return;
    }

    const w = Math.max(280, Math.round(cWrap.clientWidth || 640));
    const h = Math.max(260, Math.min(460, Math.round(cWrap.clientHeight || 380)));

    if (!r3dState.jdRenderer) {
      const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      mount.innerHTML = '';
      mount.appendChild(renderer.domElement);

      const camera = new THREE.PerspectiveCamera(42, w / h, 0.05, 80);
      const controls = (typeof THREE.OrbitControls === 'function') ? new THREE.OrbitControls(camera, renderer.domElement) : null;
      if (controls) {
        controls.enableDamping = true;
        controls.dampingFactor = 0.08;
      }
      r3dState.jdRenderer = renderer;
      r3dState.jdScene = _r3dSetupBasicScene(true);
      r3dState.jdCamera = camera;
      r3dState.jdControls = controls;
    } else {
      r3dState.jdCamera.aspect = w / h;
      r3dState.jdCamera.updateProjectionMatrix();
      r3dState.jdRenderer.setSize(w, h, false);
    }

    if (r3dState.jdContentGroup) {
      _r3dDisposeGroup(r3dState.jdContentGroup);
      r3dState.jdContentGroup = null;
    }

    const cropBox = _r3dComputeJointCropBox(joint);
    const data = collectModelRebarData3D({
      floorFilter: 'all',
      includeSlabMesh: false,
      includeStirrups: true,
      cropBox
    });
    const built = _r3dBuildThreeGroup(data, {
      showConcrete: true,
      showMainBars: true,
      showStirrups: true,
      showSlabMesh: false,
      light: true
    });
    r3dState.jdScene.add(built.root);
    r3dState.jdContentGroup = built.root;
    r3dState.jdLastStats = { instances: built.totalInstances, instancedMeshes: built.instancedRebarMeshes, bounds: built.bounds };
    _r3dFitCameraToBounds(r3dState.jdCamera, r3dState.jdControls, built.bounds, 'iso');
    r3dState.jdRenderer.render(r3dState.jdScene, r3dState.jdCamera);

    if (!r3dState.jdRafId) {
      const loop = () => {
        if (!r3dState.jdActive || !r3dState.jdRenderer) {
          r3dState.jdRafId = null;
          return;
        }
        r3dState.jdRafId = requestAnimationFrame(loop);
        if (r3dState.jdControls) r3dState.jdControls.update();
        r3dState.jdRenderer.render(r3dState.jdScene, r3dState.jdCamera);
      };
      loop();
    }
  }

  function r3dSetJoint3DMode(active) {
    r3dState.jdActive = !!active;
    const btn = document.getElementById('r3d-jd-tab');
    const snapBtn = document.getElementById('r3d-jd-snap-btn');
    if (btn) {
      btn.className = r3dState.jdActive
        ? 'px-2.5 py-1 rounded-md text-[11px] font-black bg-emerald-500 text-slate-950 shadow transition'
        : 'px-2.5 py-1 rounded-md text-[11px] font-bold bg-slate-800 text-emerald-300 hover:bg-slate-700 border border-slate-700 transition';
    }
    if (snapBtn) snapBtn.classList.toggle('hidden', !r3dState.jdActive);

    const cur = (typeof jdState !== 'undefined' && Array.isArray(jdState.joints)) ? jdState.joints[jdState.selectedIdx] : null;
    if (!r3dState.jdActive) {
      r3dDisposeJoint3D();
      const cWrap = document.getElementById('r3d-jd-canvas-wrap');
      const legend = document.getElementById('r3d-jd-legend');
      const svgWrap = document.getElementById('jd-svg-wrap');
      if (cWrap) cWrap.classList.add('hidden');
      if (legend) legend.classList.add('hidden');
      if (svgWrap) svgWrap.classList.remove('hidden');
      return;
    }
    r3dRenderJoint3D(cur);
  }

  function r3dCaptureJoint3DSnapshotSvg(joint) {
    if (!r3dState.jdRenderer || !r3dState.jdScene || !r3dState.jdCamera) return '';
    // Render immediately before capture so PNG is NEVER blank!
    r3dState.jdScene.background = new THREE.Color(0xffffff);
    r3dState.jdRenderer.render(r3dState.jdScene, r3dState.jdCamera);
    const srcCanvas = r3dState.jdRenderer.domElement;

    const snapW = 1200, snapH = 900;
    const off = document.createElement('canvas');
    off.width = snapW;
    off.height = snapH;
    const ctx = off.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, snapW, snapH);
    const scale = Math.min(snapW / srcCanvas.width, snapH / srcCanvas.height);
    const dw = srcCanvas.width * scale;
    const dh = srcCanvas.height * scale;
    ctx.drawImage(srcCanvas, (snapW - dw) / 2, (snapH - dh) / 2, dw, dh);
    const pngDataUrl = off.toDataURL('image/png');

    const title = `ภาพ 3 มิติเหล็กเสริม — ${joint ? `${joint.id}: ${joint.code} (${joint.title})` : 'จุดต่อ คสล.'}`;
    const legendSvg = R3D_GROUP_LABELS.map(([k, lbl], idx) => {
      const lx = 26 + idx * 165;
      return `<circle cx="${lx}" cy="924" r="7" fill="${R3D_COLORS[k]}" stroke="#0f172a" stroke-width="0.9"/>
        <text x="${lx + 12}" y="928" font-family="system-ui, sans-serif" font-size="14" font-weight="700" fill="#0f172a">${_r3dEscXml(lbl)}</text>`;
    }).join('');
    const showDraft = !window.rcHideDraftStamp;
    const draftLine = showDraft
      ? `<rect x="10" y="948" width="1180" height="24" rx="4" fill="#fff1f2" stroke="#dc2626" stroke-width="1"/>
         <text x="600" y="964.5" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="12.5" font-weight="800" fill="#b91c1c">NOT FOR ISSUE — แบบช่วยออกแบบ ห้ามใช้ก่อสร้างจนกว่าวิศวกรจะลงนาม</text>`
      : '';

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 980" width="1200" height="980">
      <rect x="0" y="0" width="1200" height="980" fill="#ffffff"/>
      <rect x="4" y="4" width="1192" height="972" fill="#ffffff" stroke="#0f172a" stroke-width="2.4" rx="6"/>
      <rect x="4" y="4" width="1192" height="44" fill="#0f172a"/>
      <text x="20" y="32" font-family="system-ui, sans-serif" font-size="18" font-weight="800" fill="#ffffff">${_r3dEscXml(title)}</text>
      <image x="10" y="52" width="1180" height="848" href="${pngDataUrl}" preserveAspectRatio="xMidYMid meet"/>
      <rect x="10" y="906" width="1180" height="36" rx="4" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.2"/>
      ${legendSvg}
      ${draftLine}
    </svg>`;
  }

  function r3dSendJointSnapshotToA3L() {
    if (typeof slState === 'undefined' || !Array.isArray(slState.sheets) || !Array.isArray(slState.importedAssets)) {
      _r3dShowToast('ไม่พบ Sheet Layout Studio', true);
      return null;
    }
    const joint = (typeof jdState !== 'undefined' && Array.isArray(jdState.joints)) ? jdState.joints[jdState.selectedIdx] : null;
    if (!joint) return null;
    if (!r3dState.jdActive) r3dSetJoint3DMode(true);
    const svgContent = r3dCaptureJoint3DSnapshotSvg(joint);
    if (!svgContent) {
      _r3dShowToast('ไม่สามารถจับภาพ 3D ได้ (กรุณารอสักครู่แล้วลองใหม่)', true);
      return null;
    }

    const assetId = `joint_3d_${joint.id}`;
    const name = `${joint.id}_3D (${joint.code})`;
    const existing = slState.importedAssets.find(a => a.id === assetId);
    if (existing) {
      existing.name = name; existing.kind = 'svg'; existing.content = svgContent; existing.wMm = 188; existing.hMm = 114;
    } else {
      slState.importedAssets.push({ id: assetId, name, kind: 'svg', content: svgContent, wMm: 188, hMm: 114 });
    }

    const sheetIdx = Math.max(0, Math.min(slState.activeSheetIdx || 0, slState.sheets.length - 1));
    const sh = slState.sheets[sheetIdx];
    const exIt = sh.items.find(it => it.type === 'imported_svg' && it.assetId === assetId);
    if (exIt) {
      exIt.name = name;
      slState.selectedItemId = exIt.id;
    } else {
      const slot = (typeof _JD_A3L_SLOTS !== 'undefined')
        ? _JD_A3L_SLOTS[sh.items.length % _JD_A3L_SLOTS.length]
        : { x: 14, y: 14, w: 188, h: 114 };
      const newIt = {
        id: `it_j3d_${joint.id}_${Date.now().toString(36)}`,
        name,
        type: 'imported_svg',
        assetId,
        x: slot.x,
        y: slot.y,
        sourceScale: 20,
        scaleFactor: 1.0,
        originPreset: 'Top-Left',
        wMm: slot.w,
        hMm: slot.h,
        props: { jointId: joint.id, is3DSnapshot: true }
      };
      sh.items.push(newIt);
      slState.selectedItemId = newIt.id;
    }
    if (typeof slRenderAll === 'function' && !document.getElementById('sheet-layout-modal')?.classList.contains('hidden')) {
      slRenderAll();
    }
    if (typeof jdShowToast === 'function') {
      jdShowToast(`จับภาพ 3 มิติ ${joint.id} (${joint.code}) ลงแผ่น ${sh.id} แล้ว`, sheetIdx);
    } else {
      _r3dShowToast(`จับภาพ 3 มิติ ${joint.id} ลงแผ่น ${sh.id} แล้ว`);
    }
    return { assetId, sheetId: sh.id, bytes: svgContent.length };
  }

  async function r3dCopyJointSnapshotPng() {
    if (!r3dState.jdRenderer || !r3dState.jdScene || !r3dState.jdCamera) return;
    r3dState.jdScene.background = new THREE.Color(0xffffff);
    r3dState.jdRenderer.render(r3dState.jdScene, r3dState.jdCamera);
    const blob = await new Promise(resolve => r3dState.jdRenderer.domElement.toBlob(resolve, 'image/png'));
    if (!blob) return;
    const joint = (typeof jdState !== 'undefined' && jdState.joints) ? jdState.joints[jdState.selectedIdx] : null;
    const fname = `RC_Joint3D_${joint ? joint.id : 'view'}.png`;
    if (typeof copyImageToClipboard === 'function') {
      await copyImageToClipboard(blob, fname, `📋 คัดลอกภาพ 3 มิติ ${joint ? joint.id : ''} เรียบร้อยแล้ว`);
    }
  }

  // ===========================================================================
  // 5) SKETCHUP RUBY SCRIPT (.rb) EXPORT — 100% OFFLINE + HIDDEN REBAR EDGES
  // ===========================================================================
  function _r3dHexToRgbArr(hex) {
    const h = String(hex || '#64748b').replace('#', '');
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function exportSketchUpRubyScript(opts = {}) {
    const triggerDownload = opts.download !== false;
    const ver = _r3dGetVersionString();
    const curFl = (typeof currentFloor !== 'undefined') ? Number(currentFloor) : 0;
    const data = collectModelRebarData3D({
      floorFilter: (r3dState.mainActive && r3dState.scope === 'floor') ? curFl : 'all',
      includeSlabMesh: r3dState.showSlabMesh,
      includeStirrups: r3dState.showStirrups
    });

    const layerMap = {
      beamX: 'RC_Rebar_BeamX',
      beamY: 'RC_Rebar_BeamY',
      secBeam: 'RC_Rebar_SecBeam',
      column: 'RC_Rebar_Column',
      stirrup: 'RC_Rebar_Stirrup',
      footing: 'RC_Rebar_Footing',
      slab: 'RC_Rebar_Slab'
    };

    const lines = [];
    lines.push(`# encoding: utf-8`);
    lines.push(`# RC Plan Pro v${ver} — 3D Rebar Studio SketchUp Ruby Exporter`);
    lines.push(`# Generated client-side (100% offline-ready)`);
    lines.push(`# Note: Uses ComponentDefinition + hidden rebar edges so zoomed-out views stay clean colored.`);
    lines.push(``);
    lines.push(`require 'sketchup.rb'`);
    lines.push(``);
    lines.push(`IN = 39.37007874`);
    lines.push(`model = Sketchup.active_model`);
    lines.push(`model.start_operation('RC Plan Pro 3D Rebar', true)`);
    lines.push(`begin`);
    lines.push(`  layers = model.layers`);
    lines.push(`  mats = model.materials`);
    lines.push(`  defs = model.definitions`);
    lines.push(``);
    lines.push(`  # Layers / Tags`);
    lines.push(`  lay_map = {`);
    lines.push(`    'concrete' => layers.add('RC_Concrete'),`);
    Object.entries(layerMap).forEach(([k, ln], idx, arr) => {
      lines.push(`    '${k}' => layers.add('${ln}')${idx < arr.length - 1 ? ',' : ''}`);
    });
    lines.push(`  }`);
    lines.push(``);
    lines.push(`  # Materials`);
    lines.push(`  def make_mat(mats, name, rgb, alpha = 1.0)`);
    lines.push(`    m = mats[name] || mats.add(name)`);
    lines.push(`    m.color = Sketchup::Color.new(rgb[0], rgb[1], rgb[2])`);
    lines.push(`    m.alpha = alpha`);
    lines.push(`    m`);
    lines.push(`  end`);
    lines.push(`  mat_map = {`);
    lines.push(`    'concrete' => make_mat(mats, 'RC_Concrete_Mat', [203, 213, 225], 0.25),`);
    Object.entries(R3D_COLORS).forEach(([k, hex], idx, arr) => {
      const rgb = _r3dHexToRgbArr(hex);
      lines.push(`    '${k}' => make_mat(mats, 'RC_${k}_Mat', [${rgb[0]}, ${rgb[1]}, ${rgb[2]}], 1.0)${idx < arr.length - 1 ? ',' : ''}`);
    });
    lines.push(`  }`);
    lines.push(``);
    lines.push(`  # Shared 6-sided unit rebar cylinder ComponentDefinition (edges hidden/soft/smooth)`);
    lines.push(`  bar_def = defs['RC_Unit_Rebar_Cyl'] || defs.add('RC_Unit_Rebar_Cyl')`);
    lines.push(`  if bar_def.entities.length == 0`);
    lines.push(`    edges = bar_def.entities.add_circle([0, 0, 0], [0, 0, 1], 1.0, 6)`);
    lines.push(`    face = bar_def.entities.add_face(edges)`);
    lines.push(`    face.reverse! if face && face.normal.z < 0`);
    lines.push(`    face.pushpull(1.0) if face`);
    lines.push(`    bar_def.entities.grep(Sketchup::Edge).each do |e|`);
    lines.push(`      e.hidden = true`);
    lines.push(`      e.soft = true`);
    lines.push(`      e.smooth = true`);
    lines.push(`    end`);
    lines.push(`  end`);
    lines.push(``);
    lines.push(`  # Shared 1x1x1 unit concrete cube ComponentDefinition`);
    lines.push(`  box_def = defs['RC_Unit_Concrete_Box'] || defs.add('RC_Unit_Concrete_Box')`);
    lines.push(`  if box_def.entities.length == 0`);
    lines.push(`    pts = [[-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5]]`);
    lines.push(`    f = box_def.entities.add_face(pts)`);
    lines.push(`    f.reverse! if f && f.normal.z < 0`);
    lines.push(`    f.pushpull(1.0) if f`);
    lines.push(`  end`);
    lines.push(``);
    lines.push(`  root = model.active_entities.add_group`);
    lines.push(`  root.name = 'RC_Plan_Pro_Model'`);
    lines.push(`  ents = root.entities`);
    lines.push(``);
    lines.push(`  # Note: Three.js (X, Y_up, Z) -> SketchUp (X, Z, Y_up) in inches`);
    lines.push(`  def add_box(box_def, ents, layer, mat, cx, cy, cz, sx, sy, sz)`);
    lines.push(`    t = Geom::Transformation.translation([cx * IN, cz * IN, cy * IN]) * Geom::Transformation.scaling(sx * IN, sz * IN, sy * IN)`);
    lines.push(`    inst = ents.add_instance(box_def, t)`);
    lines.push(`    inst.layer = layer`);
    lines.push(`    inst.material = mat`);
    lines.push(`  end`);
    lines.push(``);
    lines.push(`  def add_bar(bar_def, ents, layer, mat, x1, y1, z1, x2, y2, z2, r_m)`);
    lines.push(`    p1 = Geom::Point3d.new(x1 * IN, z1 * IN, y1 * IN)`);
    lines.push(`    p2 = Geom::Point3d.new(x2 * IN, z2 * IN, y2 * IN)`);
    lines.push(`    vec = p2 - p1`);
    lines.push(`    len = vec.length`);
    lines.push(`    return if len < 0.001`);
    lines.push(`    dir = vec.normalize`);
    lines.push(`    ax = dir.parallel?([0, 0, 1]) ? [1, 0, 0] : [0, 0, 1]`);
    lines.push(`    xv = dir.cross(ax).normalize`);
    lines.push(`    yv = dir.cross(xv).normalize`);
    lines.push(`    r = r_m * IN`);
    lines.push(`    t = Geom::Transformation.axes(p1, xv, yv, dir) * Geom::Transformation.scaling(r, r, len)`);
    lines.push(`    inst = ents.add_instance(bar_def, t)`);
    lines.push(`    inst.layer = layer`);
    lines.push(`    inst.material = mat`);
    lines.push(`  end`);
    lines.push(``);
    lines.push(`  # Concrete Boxes (${data.concreteBoxes.length})`);
    const f3 = (n) => Number.isFinite(n) ? n.toFixed(3) : '0.000';
    data.concreteBoxes.forEach(b => {
      lines.push(`  add_box(box_def, ents, lay_map['concrete'], mat_map['concrete'], ${f3(b.cx)}, ${f3(b.cy)}, ${f3(b.cz)}, ${f3(b.sx)}, ${f3(b.sy)}, ${f3(b.sz)})`);
    });
    const allSegs = _r3dExpandAllSegments(data);
    lines.push(``);
    lines.push(`  # Rebar Segments (${allSegs.length})`);
    allSegs.forEach(s => {
      const k = layerMap[s.group] ? s.group : 'stirrup';
      lines.push(`  add_bar(bar_def, ents, lay_map['${k}'], mat_map['${k}'], ${f3(s.x1)}, ${f3(s.y1)}, ${f3(s.z1)}, ${f3(s.x2)}, ${f3(s.y2)}, ${f3(s.z2)}, ${s.rM.toFixed(4)})`);
    });
    lines.push(``);
    lines.push(`  model.active_view.zoom_extents`);
    lines.push(`ensure`);
    lines.push(`  model.commit_operation`);
    lines.push(`end`);

    const script = lines.join('\n') + '\n';
    const filename = `rc_plan_pro_v${ver}_rebar.rb`;
    if (triggerDownload) {
      const blob = new Blob([script], { type: 'text/x-ruby;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      _r3dShowToast(`ดาวน์โหลด ${filename} แล้ว — เปิด SketchUp Desktop > Extensions > Developer > Ruby Console แล้วรัน load '...'`);
    }
    return { filename, script, segmentCount: allSegs.length, boxCount: data.concreteBoxes.length, sizeBytes: script.length };
  }

  function _r3dExpandAllSegments(data) {
    const out = Array.isArray(data.segments) ? data.segments.slice() : [];
    if (Array.isArray(data.bentBars)) {
      data.bentBars.forEach(bb => {
        const rM = Math.max(0.004, (bb.dM || 0.012) * 0.5);
        for (let i = 0; i < bb.pts.length - 1; i++) {
          const a = bb.pts[i], b = bb.pts[i + 1];
          out.push({ x1: a[0], y1: a[1], z1: a[2], x2: b[0], y2: b[1], z2: b[2], rM, group: bb.group });
        }
      });
    }
    if (Array.isArray(data.stirrups)) {
      data.stirrups.forEach(st => {
        const hw = st.wM * 0.5, hh = st.hM * 0.5;
        const rM = Math.max(0.003, (st.dM || 0.006) * 0.5);
        const c = (sx, sy) => [
          st.cx + st.ax * (sx * hw) + st.bx * (sy * hh),
          st.cy + st.ay * (sx * hw) + st.by * (sy * hh),
          st.cz + st.az * (sx * hw) + st.bz * (sy * hh)
        ];
        const p1 = c(-1, 1), p2 = c(1, 1), p3 = c(1, -1), p4 = c(-1, -1);
        const g = st.group || 'stirrup';
        out.push({ x1: p1[0], y1: p1[1], z1: p1[2], x2: p2[0], y2: p2[1], z2: p2[2], rM, group: g });
        out.push({ x1: p2[0], y1: p2[1], z1: p2[2], x2: p3[0], y2: p3[1], z2: p3[2], rM, group: g });
        out.push({ x1: p3[0], y1: p3[1], z1: p3[2], x2: p4[0], y2: p4[1], z2: p4[2], rM, group: g });
        out.push({ x1: p4[0], y1: p4[1], z1: p4[2], x2: p1[0], y2: p1[1], z2: p1[2], rM, group: g });
      });
    }
    return out;
  }

  // ===========================================================================
  // 6) BINARY .GLB EXPORT (Manual Buffer Bake — 100% GLTFExporter r128 compatible)
  // ===========================================================================
  function _r3dBakeCylindersToBufferGeo(segList, radialSegs = 6) {
    const baseCyl = new THREE.CylinderGeometry(1, 1, 1, radialSegs, 1, false);
    const nonIdx = baseCyl.index ? baseCyl.toNonIndexed() : baseCyl;
    const basePos = nonIdx.attributes.position.array;
    const baseNorm = nonIdx.attributes.normal.array;
    const vertsPerSeg = basePos.length / 3;

    const totalPos = new Float32Array(segList.length * basePos.length);
    const totalNorm = new Float32Array(segList.length * baseNorm.length);

    const up = new THREE.Vector3(0, 1, 0);
    const p1 = new THREE.Vector3(), p2 = new THREE.Vector3(), dir = new THREE.Vector3(), mid = new THREE.Vector3();
    const quat = new THREE.Quaternion(), scl = new THREE.Vector3(), mat4 = new THREE.Matrix4();
    const nMat = new THREE.Matrix3();
    const vTmp = new THREE.Vector3();

    let writeV = 0;
    for (let i = 0; i < segList.length; i++) {
      const s = segList[i];
      p1.set(s.x1, s.y1, s.z1);
      p2.set(s.x2, s.y2, s.z2);
      dir.subVectors(p2, p1);
      const len = dir.length();
      if (!Number.isFinite(len) || len < 0.005) continue;
      dir.multiplyScalar(1 / len);
      mid.addVectors(p1, p2).multiplyScalar(0.5);
      quat.setFromUnitVectors(up, dir);
      scl.set(s.rM, len, s.rM);
      mat4.compose(mid, quat, scl);
      nMat.getNormalMatrix(mat4);

      for (let v = 0; v < vertsPerSeg; v++) {
        const bi = v * 3;
        const oi = (writeV + v) * 3;
        vTmp.set(basePos[bi], basePos[bi + 1], basePos[bi + 2]).applyMatrix4(mat4);
        totalPos[oi] = vTmp.x;
        totalPos[oi + 1] = vTmp.y;
        totalPos[oi + 2] = vTmp.z;
        vTmp.set(baseNorm[bi], baseNorm[bi + 1], baseNorm[bi + 2]).applyMatrix3(nMat).normalize();
        totalNorm[oi] = vTmp.x;
        totalNorm[oi + 1] = vTmp.y;
        totalNorm[oi + 2] = vTmp.z;
      }
      writeV += vertsPerSeg;
    }

    baseCyl.dispose();
    if (nonIdx !== baseCyl) nonIdx.dispose();

    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(totalPos.subarray(0, writeV * 3), 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(totalNorm.subarray(0, writeV * 3), 3));
    return merged;
  }

  function exportModelGLB(opts = {}) {
    if (typeof THREE === 'undefined' || typeof THREE.GLTFExporter !== 'function') {
      _r3dShowToast('ไม่สามารถโหลดตัวส่งออก .glb ขณะออฟไลน์ได้ — แนะนำใช้ปุ่ม SketchUp (.rb) แทน', true);
      return Promise.resolve({ ok: false, offline: true });
    }
    const triggerDownload = opts.download !== false;
    const ver = _r3dGetVersionString();
    const curFl = (typeof currentFloor !== 'undefined') ? Number(currentFloor) : 0;
    const data = collectModelRebarData3D({
      floorFilter: (r3dState.mainActive && r3dState.scope === 'floor') ? curFl : 'all',
      includeSlabMesh: r3dState.showSlabMesh,
      includeStirrups: r3dState.showStirrups
    });

    const expGroup = new THREE.Group();
    const tempGeos = [];
    const tempMats = [];

    // Translucent concrete boxes
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const concMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.22, roughness: 0.9 });
    tempGeos.push(boxGeo);
    tempMats.push(concMat);
    data.concreteBoxes.forEach(b => {
      const m = new THREE.Mesh(boxGeo, concMat);
      m.position.set(b.cx, b.cy, b.cz);
      m.scale.set(b.sx, b.sy, b.sz);
      m.name = b.kind;
      expGroup.add(m);
    });

    // Bake rebar segments per color group into standard Meshes (100% GLTFExporter r128 compatible)
    const byGroup = {};
    _r3dExpandAllSegments(data).forEach(s => {
      if (!byGroup[s.group]) byGroup[s.group] = [];
      byGroup[s.group].push(s);
    });
    Object.entries(byGroup).forEach(([gKey, list]) => {
      if (!list || list.length === 0) return;
      const geo = _r3dBakeCylindersToBufferGeo(list, 6);
      const mat = new THREE.MeshStandardMaterial({ color: R3D_COLORS[gKey] || '#64748b', roughness: 0.45, metalness: 0.35 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = `rebar_${gKey}`;
      expGroup.add(mesh);
      tempGeos.push(geo);
      tempMats.push(mat);
    });

    const exporter = new THREE.GLTFExporter();
    return new Promise((resolve) => {
      exporter.parse(
        expGroup,
        (result) => {
          tempGeos.forEach(g => { try { g.dispose(); } catch (_) {} });
          tempMats.forEach(m => { try { m.dispose(); } catch (_) {} });
          const blob = new Blob([result], { type: 'model/gltf-binary' });
          const filename = `rc_plan_pro_v${ver}_rebar.glb`;
          if (triggerDownload) {
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            _r3dShowToast(`ดาวน์โหลด ${filename} (${(blob.size / 1024).toFixed(1)} KB) เรียบร้อยแล้ว`);
          }
          resolve({ ok: true, filename, blob, sizeBytes: blob.size });
        },
        { binary: true }
      );
    });
  }

  // Expose classic global API
  _r3dGetCircularArcClass();
  window.buildFilletedPath = buildFilletedPath;
  window.R3D_COLORS = R3D_COLORS;
  window.r3dState = r3dState;
  window.collectModelRebarData3D = collectModelRebarData3D;
  window.toggleMain3DRebarStudio = toggleMain3DRebarStudio;
  window.r3dSetCameraPreset = r3dSetCameraPreset;
  window.r3dApplyLayerFilter = r3dApplyLayerFilter;
  window.r3dToggleHookInspect = r3dToggleHookInspect;
  window.r3dSetIsolateFooting = r3dSetIsolateFooting;
  window.r3dToggleFootingTags = r3dToggleFootingTags;
  window.r3dToggleFootingSection = r3dToggleFootingSection;
  window.r3dToggleF1RebarFilter = r3dToggleF1RebarFilter;
  window.r3dToggleLayersPanel = r3dToggleLayersPanel;
  window.r3dSetScope = r3dSetScope;
  window.r3dRefreshRoofSteel = r3dRefreshRoofSteel;
  window.collectRoofBasePlates3D = collectRoofBasePlates3D;
  window.r3dSupportsJoint3D = r3dSupportsJoint3D;
  window.r3dSetJoint3DMode = r3dSetJoint3DMode;
  window.r3dRenderJoint3D = r3dRenderJoint3D;
  window.r3dDisposeJoint3D = r3dDisposeJoint3D;
  window.r3dCaptureJoint3DSnapshotSvg = r3dCaptureJoint3DSnapshotSvg;
  window.r3dSendJointSnapshotToA3L = r3dSendJointSnapshotToA3L;
  window.r3dCopyJointSnapshotPng = r3dCopyJointSnapshotPng;
  window.exportSketchUpRubyScript = exportSketchUpRubyScript;
  window.exportModelGLB = exportModelGLB;
})();
