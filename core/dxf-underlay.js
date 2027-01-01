// =============================================================================
// core/dxf-underlay.js — Client-Side ASCII DXF 2D Underlay Engine & Panel UI
// Classic <script> (NO ES modules, offline/file:// & GitHub Pages compatible)
// ZERO mutation to calculateBOQ() / core/rc-design.js / localStorage
// =============================================================================
(function initDxfUnderlayModule() {
  'use strict';

  // Standard AutoCAD Color Index (ACI) -> CSS Hex lookup (subset of most common indices)
  const ACI_COLORS = {
    1: '#ef4444', // Red
    2: '#eab308', // Yellow
    3: '#22c55e', // Green
    4: '#06b6d4', // Cyan
    5: '#3b82f6', // Blue
    6: '#d946ef', // Magenta
    7: '#475569', // White/Black -> slate for readability on light/dark canvas
    8: '#64748b', // Dark Grey
    9: '#94a3b8', // Light Grey
    10: '#dc2626',
    30: '#f97316', // Orange
    40: '#f59e0b', // Amber
    50: '#84cc16', // Lime
    90: '#10b981', // Emerald
    130: '#14b8a6', // Teal
    140: '#0ea5e9', // Sky
    150: '#2563eb',
    170: '#6366f1', // Indigo
    200: '#a855f7', // Purple
    210: '#ec4899', // Pink
    250: '#334155',
    251: '#475569',
    252: '#64748b',
    253: '#94a3b8',
    254: '#cbd5e1',
    255: '#64748b'
  };

  const INSUNITS_TO_M = {
    1: { code: 'in', label: 'นิ้ว (in)', factor: 0.0254 },
    2: { code: 'ft', label: 'ฟุต (ft)', factor: 0.3048 },
    4: { code: 'mm', label: 'มิลลิเมตร (mm)', factor: 0.001 },
    5: { code: 'cm', label: 'เซนติเมตร (cm)', factor: 0.01 },
    6: { code: 'm', label: 'เมตร (m)', factor: 1.0 }
  };

  const UNIT_MODE_FACTORS = {
    mm: 0.001,
    cm: 0.01,
    m: 1.0
  };

  const MAX_SNAP_SEGMENTS = 5000;

  // In-memory state ONLY (never persisted to localStorage)
  const dxfUnderlayState = {
    loaded: false,
    visible: true,
    panelOpen: false,
    moveMode: false,
    snapEnabled: false, // default OFF
    snapPausedLarge: false,
    snapVisibleSegs: 0,
    snapActive: null, // { x, y, kind: 'end' | 'mid', layer }
    fileName: '',
    fileSizeBytes: 0,
    entityCount: 0,
    insertCount: 0,
    detectedInsUnits: 0,
    unitMode: 'auto', // 'auto' | 'mm' | 'cm' | 'm'
    unitScaleM: 0.001,
    customScale: 1.0,
    offsetX: 0,
    offsetY: 0,
    rotationDeg: 0,
    opacity: 0.35,
    showText: true,
    entities: [],
    layers: {}, // { [layerName]: { count, color, visible } }
    bounds: null, // { minX, minY, maxX, maxY, width, height }
    warningMsg: '',
    errorMsg: ''
  };

  // In-memory snap cache (never persisted to localStorage)
  let _dxfSnapCache = {
    key: '',
    paused: false,
    visibleSegs: 0,
    endpoints: [],
    midpoints: []
  };

  function _dxfInvalidateSnapCache() {
    _dxfSnapCache.key = '';
    dxfUnderlayState.snapActive = null;
  }

  function _dxfEscapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function _dxfAciToHex(aci) {
    const n = Math.abs(parseInt(aci, 10) || 0);
    if (ACI_COLORS[n]) return ACI_COLORS[n];
    if (n > 0 && n < 256) {
      // Deterministic pleasant palette fallback for extended ACI
      const palette = ['#0284c7', '#2563eb', '#0d9488', '#16a34a', '#ca8a04', '#ea580c', '#dc2626', '#9333ea'];
      return palette[n % palette.length];
    }
    return '#475569';
  }

  function _dxfCleanMtext(raw) {
    if (!raw) return '';
    let s = String(raw);
    // Replace DXF special character sequences
    s = s.replace(/\\P/g, ' ')
      .replace(/\\~/g, ' ')
      .replace(/%%[dD]/g, '°')
      .replace(/%%[cC]/g, 'Ø')
      .replace(/%%[pP]/g, '±')
      .replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
    // Strip basic MTEXT inline formatting codes like \fArial|b0|i0; \H1.5x; \C2; \W0.8; \A1; \Q15; \T1.2; \L \O \l \o
    s = s.replace(/\\[fFHWCQATpS][^;]*;/g, '')
      .replace(/\\[LlOoKk]/g, '')
      .replace(/[{}]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return s;
  }

  function _dxfFormatBytes(bytes) {
    const b = Number(bytes) || 0;
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  }

  function _dxfEffectiveScaleM() {
    let uFactor = 0.001;
    if (dxfUnderlayState.unitMode === 'auto') {
      const info = INSUNITS_TO_M[dxfUnderlayState.detectedInsUnits];
      uFactor = info ? info.factor : 0.001;
    } else if (UNIT_MODE_FACTORS[dxfUnderlayState.unitMode]) {
      uFactor = UNIT_MODE_FACTORS[dxfUnderlayState.unitMode];
    }
    dxfUnderlayState.unitScaleM = uFactor;
    const cs = Number(dxfUnderlayState.customScale);
    return uFactor * (Number.isFinite(cs) && cs > 0 ? cs : 1.0);
  }

  // ===========================================================================
  // 1) DEFENSIVE ASCII DXF PARSER — parseDxfAscii(text)
  // ===========================================================================
  function parseDxfAscii(text) {
    if (typeof text !== 'string' || text.length === 0) {
      return {
        ok: false,
        error: 'ไฟล์ว่างเปล่าหรือไม่สามารถอ่านข้อความได้'
      };
    }

    // Reject AutoCAD Binary DXF immediately
    const headSample = text.slice(0, 128);
    if (headSample.indexOf('AutoCAD Binary DXF') !== -1 || headSample.indexOf('\u0000') !== -1) {
      return {
        ok: false,
        error: 'ไฟล์นี้เป็น AutoCAD Binary DXF ซึ่งไม่สามารถอ่านได้โดยตรง — กรุณาแปลงเป็น ASCII DXF (เช่น 2013 ASCII DXF ผ่าน ODA File Converter) แล้วลองใหม่อีกครั้ง'
      };
    }

    // Split supporting both \r\n and \n
    const rawLines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    const nLines = rawLines.length;

    // Quick sanity check that SECTION exists
    let hasSection = false;
    let hasEntities = false;
    for (let i = 0; i < Math.min(nLines, 200); i++) {
      if (rawLines[i].trim() === 'SECTION') { hasSection = true; break; }
    }

    const layerColors = {}; // { layerName: hex }
    const entities = [];
    const layerCounts = {};
    let insUnits = 0;
    let insertCount = 0;

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const expandPt = (x, y) => {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    };

    const addEntity = (ent) => {
      if (!ent) return;
      const lyr = ent.layer || '0';
      ent.layer = lyr;
      entities.push(ent);
      layerCounts[lyr] = (layerCounts[lyr] || 0) + 1;
    };

    // Walk group-code / value pairs
    let idx = 0;
    const nextPair = () => {
      while (idx < nLines - 1) {
        const cStr = rawLines[idx].trim();
        const val = rawLines[idx + 1];
        idx += 2;
        if (cStr === '') continue;
        const code = parseInt(cStr, 10);
        if (!Number.isFinite(code)) continue;
        return { code, val: val != null ? val.trim() : '' };
      }
      return null;
    };

    let section = '';
    let pendingHeaderVar = '';
    let inLayerTable = false;
    let curLayerName = '';
    let curLayerColor = 7;

    // Active entity accumulators
    let curEnt = null;
    let inPolyline = false;
    let polyEnt = null;
    let curVertex = null;

    const flushCurEntity = () => {
      if (!curEnt) return;
      const t = curEnt.type;
      if (t === 'LINE') {
        if (Number.isFinite(curEnt.x1) && Number.isFinite(curEnt.y1) &&
            Number.isFinite(curEnt.x2) && Number.isFinite(curEnt.y2)) {
          expandPt(curEnt.x1, curEnt.y1);
          expandPt(curEnt.x2, curEnt.y2);
          addEntity(curEnt);
        }
      } else if (t === 'LWPOLYLINE') {
        if (curEnt.pts && curEnt.pts.length >= 2) {
          curEnt.pts.forEach(p => expandPt(p.x, p.y));
          addEntity(curEnt);
        }
      } else if (t === 'CIRCLE') {
        if (Number.isFinite(curEnt.cx) && Number.isFinite(curEnt.cy) && Number.isFinite(curEnt.r) && curEnt.r > 0) {
          expandPt(curEnt.cx - curEnt.r, curEnt.cy - curEnt.r);
          expandPt(curEnt.cx + curEnt.r, curEnt.cy + curEnt.r);
          addEntity(curEnt);
        }
      } else if (t === 'ARC') {
        if (Number.isFinite(curEnt.cx) && Number.isFinite(curEnt.cy) && Number.isFinite(curEnt.r) && curEnt.r > 0) {
          // Conservative arc bounds: start, end, and cardinal angles inside sweep
          const sa = (Number(curEnt.startAngle) || 0) * Math.PI / 180;
          const ea = (Number(curEnt.endAngle) || 360) * Math.PI / 180;
          expandPt(curEnt.cx + curEnt.r * Math.cos(sa), curEnt.cy + curEnt.r * Math.sin(sa));
          expandPt(curEnt.cx + curEnt.r * Math.cos(ea), curEnt.cy + curEnt.r * Math.sin(ea));
          expandPt(curEnt.cx, curEnt.cy);
          addEntity(curEnt);
        }
      } else if (t === 'TEXT' || t === 'MTEXT') {
        const cleanTxt = _dxfCleanMtext((curEnt.chunks || []).join('') + (curEnt.text || ''));
        if (cleanTxt && Number.isFinite(curEnt.x) && Number.isFinite(curEnt.y)) {
          curEnt.text = cleanTxt;
          delete curEnt.chunks;
          expandPt(curEnt.x, curEnt.y);
          addEntity(curEnt);
        }
      }
      curEnt = null;
    };

    const flushPolyline = () => {
      if (curVertex && polyEnt) {
        if (Number.isFinite(curVertex.x) && Number.isFinite(curVertex.y)) {
          polyEnt.pts.push(curVertex);
        }
        curVertex = null;
      }
      if (polyEnt && polyEnt.pts.length >= 2) {
        polyEnt.pts.forEach(p => expandPt(p.x, p.y));
        addEntity(polyEnt);
      }
      inPolyline = false;
      polyEnt = null;
    };

    let pair;
    while ((pair = nextPair()) !== null) {
      const { code, val } = pair;

      if (code === 0) {
        if (val === 'SECTION') {
          hasSection = true;
          const namePair = nextPair();
          section = (namePair && namePair.code === 2) ? namePair.val.toUpperCase() : '';
          if (section === 'ENTITIES') hasEntities = true;
          pendingHeaderVar = '';
          inLayerTable = false;
          continue;
        }
        if (val === 'ENDSEC') {
          if (section === 'ENTITIES') {
            flushCurEntity();
            flushPolyline();
          }
          if (inLayerTable && curLayerName) {
            layerColors[curLayerName] = _dxfAciToHex(curLayerColor);
            curLayerName = '';
          }
          section = '';
          inLayerTable = false;
          continue;
        }
        if (val === 'EOF') {
          flushCurEntity();
          flushPolyline();
          break;
        }

        if (section === 'TABLES') {
          if (val === 'TABLE') {
            const tPair = nextPair();
            inLayerTable = !!(tPair && tPair.code === 2 && tPair.val.toUpperCase() === 'LAYER');
            curLayerName = '';
            curLayerColor = 7;
          } else if (val === 'ENDTAB') {
            if (inLayerTable && curLayerName) {
              layerColors[curLayerName] = _dxfAciToHex(curLayerColor);
            }
            inLayerTable = false;
            curLayerName = '';
          } else if (val === 'LAYER' && inLayerTable) {
            if (curLayerName) layerColors[curLayerName] = _dxfAciToHex(curLayerColor);
            curLayerName = '';
            curLayerColor = 7;
          }
          continue;
        }

        if (section === 'ENTITIES') {
          const eType = val.toUpperCase();
          if (inPolyline) {
            if (eType === 'VERTEX') {
              if (curVertex && Number.isFinite(curVertex.x) && Number.isFinite(curVertex.y)) {
                polyEnt.pts.push(curVertex);
              }
              curVertex = { x: NaN, y: NaN, bulge: 0 };
              continue;
            } else if (eType === 'SEQEND') {
              flushPolyline();
              continue;
            } else {
              flushPolyline();
            }
          }

          flushCurEntity();

          if (eType === 'LINE') {
            curEnt = { type: 'LINE', layer: '0', color: null, x1: NaN, y1: NaN, x2: NaN, y2: NaN };
          } else if (eType === 'LWPOLYLINE') {
            curEnt = { type: 'LWPOLYLINE', layer: '0', color: null, pts: [], closed: false };
          } else if (eType === 'POLYLINE') {
            inPolyline = true;
            polyEnt = { type: 'POLYLINE', layer: '0', color: null, pts: [], closed: false };
            curVertex = null;
          } else if (eType === 'CIRCLE') {
            curEnt = { type: 'CIRCLE', layer: '0', color: null, cx: NaN, cy: NaN, r: NaN };
          } else if (eType === 'ARC') {
            curEnt = { type: 'ARC', layer: '0', color: null, cx: NaN, cy: NaN, r: NaN, startAngle: 0, endAngle: 360 };
          } else if (eType === 'TEXT' || eType === 'MTEXT') {
            curEnt = { type: eType, layer: '0', color: null, x: NaN, y: NaN, h: 0, rot: 0, text: '', chunks: [] };
          } else if (eType === 'INSERT') {
            insertCount++;
          }
          continue;
        }
        continue;
      }

      // Parse data inside sections
      if (section === 'HEADER') {
        if (code === 9) {
          pendingHeaderVar = val.toUpperCase();
        } else if (pendingHeaderVar === '$INSUNITS' && code === 70) {
          const u = parseInt(val, 10);
          if (Number.isFinite(u)) insUnits = u;
          pendingHeaderVar = '';
        }
        continue;
      }

      if (section === 'TABLES' && inLayerTable) {
        if (code === 2) curLayerName = val;
        else if (code === 62) curLayerColor = parseInt(val, 10) || 7;
        continue;
      }

      if (section === 'ENTITIES') {
        if (inPolyline) {
          if (curVertex) {
            if (code === 10) curVertex.x = parseFloat(val);
            else if (code === 20) curVertex.y = parseFloat(val);
            else if (code === 42) curVertex.bulge = parseFloat(val) || 0;
          } else if (polyEnt) {
            if (code === 8) polyEnt.layer = val || '0';
            else if (code === 62) polyEnt.color = _dxfAciToHex(val);
            else if (code === 70) polyEnt.closed = ((parseInt(val, 10) || 0) & 1) !== 0;
          }
          continue;
        }
        if (!curEnt) continue;
        if (code === 8) { curEnt.layer = val || '0'; continue; }
        if (code === 62) { curEnt.color = _dxfAciToHex(val); continue; }

        const t = curEnt.type;
        if (t === 'LINE') {
          if (code === 10) curEnt.x1 = parseFloat(val);
          else if (code === 20) curEnt.y1 = parseFloat(val);
          else if (code === 11) curEnt.x2 = parseFloat(val);
          else if (code === 21) curEnt.y2 = parseFloat(val);
        } else if (t === 'LWPOLYLINE') {
          if (code === 70) curEnt.closed = ((parseInt(val, 10) || 0) & 1) !== 0;
          else if (code === 10) {
            curEnt.pts.push({ x: parseFloat(val), y: 0, bulge: 0 });
          } else if (code === 20 && curEnt.pts.length > 0) {
            curEnt.pts[curEnt.pts.length - 1].y = parseFloat(val);
          } else if (code === 42 && curEnt.pts.length > 0) {
            curEnt.pts[curEnt.pts.length - 1].bulge = parseFloat(val) || 0;
          }
        } else if (t === 'CIRCLE') {
          if (code === 10) curEnt.cx = parseFloat(val);
          else if (code === 20) curEnt.cy = parseFloat(val);
          else if (code === 40) curEnt.r = parseFloat(val);
        } else if (t === 'ARC') {
          if (code === 10) curEnt.cx = parseFloat(val);
          else if (code === 20) curEnt.cy = parseFloat(val);
          else if (code === 40) curEnt.r = parseFloat(val);
          else if (code === 50) curEnt.startAngle = parseFloat(val);
          else if (code === 51) curEnt.endAngle = parseFloat(val);
        } else if (t === 'TEXT' || t === 'MTEXT') {
          if (code === 10) curEnt.x = parseFloat(val);
          else if (code === 20) curEnt.y = parseFloat(val);
          else if (code === 40) curEnt.h = parseFloat(val) || 0;
          else if (code === 50) curEnt.rot = parseFloat(val) || 0;
          else if (code === 3) curEnt.chunks.push(val);
          else if (code === 1) curEnt.text = val;
        }
      }
    }

    flushCurEntity();
    flushPolyline();

    if (!hasSection && !hasEntities && entities.length === 0) {
      return {
        ok: false,
        error: 'ไม่พบโครงสร้าง SECTION / ENTITIES ที่ถูกต้องของไฟล์ ASCII DXF'
      };
    }

    const layers = {};
    Object.keys(layerCounts).sort().forEach(name => {
      layers[name] = {
        count: layerCounts[name],
        color: layerColors[name] || '#475569',
        visible: true
      };
    });

    const hasBounds = Number.isFinite(minX) && Number.isFinite(maxX) && Number.isFinite(minY) && Number.isFinite(maxY);
    const bounds = hasBounds
      ? { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY }
      : { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 };

    return {
      ok: true,
      hasSection,
      hasEntities,
      insUnits,
      entities,
      layers,
      entityCount: entities.length,
      insertCount,
      bounds
    };
  }

  // ===========================================================================
  // 2) 2D CANVAS UNDERLAY RENDERER — drawDxfUnderlay2D(ctx, ox, oy, scale)
  //    Called at the very top of renderPlanContent() -> renders UNDERNEATH grid/RC
  // ===========================================================================
  function drawDxfUnderlay2D(ctx, ox, oy, scale) {
    if (!ctx || !dxfUnderlayState.loaded || !dxfUnderlayState.visible) return;
    const ents = dxfUnderlayState.entities;
    if (!ents || ents.length === 0) return;

    const effScale = _dxfEffectiveScaleM();
    const pxPerDxf = effScale * (scale || 45);
    if (!Number.isFinite(pxPerDxf) || pxPerDxf <= 0) return;

    const rad = (Number(dxfUnderlayState.rotationDeg) || 0) * Math.PI / 180;
    const cosR = Math.cos(rad);
    const sinR = Math.sin(rad);
    const offX = Number(dxfUnderlayState.offsetX) || 0;
    const offY = Number(dxfUnderlayState.offsetY) || 0;

    // Transform DXF (x, y with +Y up) -> Canvas pixel (px, py with +Y down)
    const toPxX = (x, y) => {
      const mx = x * effScale;
      const my = -y * effScale;
      const rx = mx * cosR - my * sinR;
      return ox + (rx + offX) * scale;
    };
    const toPxY = (x, y) => {
      const mx = x * effScale;
      const my = -y * effScale;
      const ry = mx * sinR + my * cosR;
      return oy + (ry + offY) * scale;
    };

    const layers = dxfUnderlayState.layers;
    const showText = !!dxfUnderlayState.showText;
    const opacity = Math.max(0.05, Math.min(1.0, Number(dxfUnderlayState.opacity) || 0.35));

    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 1.0;

    // Group non-text geometry strokes by color for fast canvas batching
    const byColor = new Map();
    const textEnts = [];

    for (let i = 0; i < ents.length; i++) {
      const e = ents[i];
      const lyr = layers[e.layer];
      if (lyr && !lyr.visible) continue;
      const col = e.color || (lyr ? lyr.color : '#475569');
      if (e.type === 'TEXT' || e.type === 'MTEXT') {
        if (showText) textEnts.push({ e, col });
        continue;
      }
      if (!byColor.has(col)) byColor.set(col, []);
      byColor.get(col).push(e);
    }

    byColor.forEach((list, col) => {
      ctx.strokeStyle = col;
      ctx.beginPath();
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (e.type === 'LINE') {
          ctx.moveTo(toPxX(e.x1, e.y1), toPxY(e.x1, e.y1));
          ctx.lineTo(toPxX(e.x2, e.y2), toPxY(e.x2, e.y2));
        } else if (e.type === 'LWPOLYLINE' || e.type === 'POLYLINE') {
          const pts = e.pts;
          if (!pts || pts.length < 2) continue;
          ctx.moveTo(toPxX(pts[0].x, pts[0].y), toPxY(pts[0].x, pts[0].y));
          for (let k = 1; k < pts.length; k++) {
            ctx.lineTo(toPxX(pts[k].x, pts[k].y), toPxY(pts[k].x, pts[k].y));
          }
          if (e.closed) {
            ctx.lineTo(toPxX(pts[0].x, pts[0].y), toPxY(pts[0].x, pts[0].y));
          }
        } else if (e.type === 'CIRCLE') {
          const cx = toPxX(e.cx, e.cy);
          const cy = toPxY(e.cx, e.cy);
          const rPx = e.r * pxPerDxf;
          if (rPx > 0.3 && rPx < 50000) {
            ctx.moveTo(cx + rPx, cy);
            ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
          }
        } else if (e.type === 'ARC') {
          const cx = toPxX(e.cx, e.cy);
          const cy = toPxY(e.cx, e.cy);
          const rPx = e.r * pxPerDxf;
          if (rPx > 0.3 && rPx < 50000) {
            // DXF angles are CCW in +Y-up space; in +Y-down canvas space with rotation `rad`, negate angles and draw anticlockwise
            const a1 = -(e.startAngle * Math.PI / 180) + rad;
            const a2 = -(e.endAngle * Math.PI / 180) + rad;
            ctx.moveTo(cx + rPx * Math.cos(a1), cy + rPx * Math.sin(a1));
            ctx.arc(cx, cy, rPx, a1, a2, true);
          }
        }
      }
      ctx.stroke();
    });

    if (showText && textEnts.length > 0) {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      for (let i = 0; i < textEnts.length; i++) {
        const { e, col } = textEnts[i];
        const px = toPxX(e.x, e.y);
        const py = toPxY(e.x, e.y);
        const fontPx = Math.max(8, Math.min(24, (e.h > 0 ? e.h * pxPerDxf : 10)));
        ctx.save();
        ctx.translate(px, py);
        const tRot = -((Number(e.rot) || 0) * Math.PI / 180) + rad;
        if (Math.abs(tRot) > 1e-4) ctx.rotate(tRot);
        ctx.font = `${fontPx.toFixed(1)}px sans-serif`;
        ctx.fillStyle = col;
        ctx.fillText(e.text, 0, 0);
        ctx.restore();
      }
    }

    ctx.restore();
  }

  // ===========================================================================
  // 2B) LIGHTWEIGHT DXF SNAP ENGINE (End + Mid ONLY, priority: End > Mid, >5000 guard)
  // ===========================================================================
  function getVisibleSnapPoints(transform) {
    if (!dxfUnderlayState.loaded || !dxfUnderlayState.visible || !Array.isArray(dxfUnderlayState.entities)) {
      dxfUnderlayState.snapPausedLarge = false;
      dxfUnderlayState.snapVisibleSegs = 0;
      return { paused: false, visibleSegs: 0, endpoints: [], midpoints: [] };
    }

    const scaleM = (transform && Number.isFinite(transform.scaleM)) ? transform.scaleM : _dxfEffectiveScaleM();
    const rotDeg = (transform && Number.isFinite(transform.rotationDeg)) ? transform.rotationDeg : (Number(dxfUnderlayState.rotationDeg) || 0);
    const offX = (transform && Number.isFinite(transform.offsetX)) ? transform.offsetX : (Number(dxfUnderlayState.offsetX) || 0);
    const offY = (transform && Number.isFinite(transform.offsetY)) ? transform.offsetY : (Number(dxfUnderlayState.offsetY) || 0);

    const layers = dxfUnderlayState.layers || {};
    const layerMask = Object.keys(layers).sort().map(k => (layers[k] && layers[k].visible ? '1' : '0')).join('');
    const cacheKey = `${dxfUnderlayState.fileName}|${dxfUnderlayState.entityCount}|${scaleM.toFixed(6)}|${rotDeg.toFixed(3)}|${offX.toFixed(4)}|${offY.toFixed(4)}|${layerMask}`;

    if (!transform && _dxfSnapCache.key === cacheKey) {
      dxfUnderlayState.snapPausedLarge = _dxfSnapCache.paused;
      dxfUnderlayState.snapVisibleSegs = _dxfSnapCache.visibleSegs;
      return _dxfSnapCache;
    }

    const rad = rotDeg * Math.PI / 180;
    const cosR = Math.cos(rad);
    const sinR = Math.sin(rad);
    const toWorld = (x, y) => {
      const mx = x * scaleM;
      const my = -y * scaleM;
      return {
        x: (mx * cosR - my * sinR) + offX,
        y: (mx * sinR + my * cosR) + offY
      };
    };

    const ents = dxfUnderlayState.entities;
    const endpoints = [];
    const midpoints = [];
    const endSeen = new Set();
    let visibleSegs = 0;
    let paused = false;

    const pushEnd = (wx, wy, layer) => {
      if (!Number.isFinite(wx) || !Number.isFinite(wy)) return;
      const k = `${Math.round(wx * 1000)}_${Math.round(wy * 1000)}`;
      if (endSeen.has(k)) return;
      endSeen.add(k);
      endpoints.push({ x: wx, y: wy, kind: 'end', layer });
    };
    const pushMid = (wx, wy, layer) => {
      if (!Number.isFinite(wx) || !Number.isFinite(wy)) return;
      midpoints.push({ x: wx, y: wy, kind: 'mid', layer });
    };

    for (let i = 0; i < ents.length; i++) {
      const e = ents[i];
      const lyr = layers[e.layer];
      if (lyr && !lyr.visible) continue;

      if (e.type === 'LINE') {
        visibleSegs++;
        if (visibleSegs > MAX_SNAP_SEGMENTS) { paused = true; break; }
        const p1 = toWorld(e.x1, e.y1);
        const p2 = toWorld(e.x2, e.y2);
        pushEnd(p1.x, p1.y, e.layer);
        pushEnd(p2.x, p2.y, e.layer);
        pushMid((p1.x + p2.x) * 0.5, (p1.y + p2.y) * 0.5, e.layer);
      } else if (e.type === 'LWPOLYLINE' || e.type === 'POLYLINE') {
        const pts = e.pts;
        if (!pts || pts.length < 2) continue;
        const segCount = e.closed ? pts.length : (pts.length - 1);
        visibleSegs += segCount;
        if (visibleSegs > MAX_SNAP_SEGMENTS) { paused = true; break; }
        for (let k = 0; k < segCount; k++) {
          const a = pts[k];
          const b = pts[(k + 1) % pts.length];
          const p1 = toWorld(a.x, a.y);
          const p2 = toWorld(b.x, b.y);
          pushEnd(p1.x, p1.y, e.layer);
          pushEnd(p2.x, p2.y, e.layer);
          pushMid((p1.x + p2.x) * 0.5, (p1.y + p2.y) * 0.5, e.layer);
        }
      } else if (e.type === 'ARC') {
        visibleSegs++;
        if (visibleSegs > MAX_SNAP_SEGMENTS) { paused = true; break; }
        const sa = (Number(e.startAngle) || 0) * Math.PI / 180;
        let ea = (Number(e.endAngle) || 360) * Math.PI / 180;
        while (ea <= sa) ea += Math.PI * 2;
        const ma = (sa + ea) * 0.5;
        const p1 = toWorld(e.cx + e.r * Math.cos(sa), e.cy + e.r * Math.sin(sa));
        const p2 = toWorld(e.cx + e.r * Math.cos(ea), e.cy + e.r * Math.sin(ea));
        const pm = toWorld(e.cx + e.r * Math.cos(ma), e.cy + e.r * Math.sin(ma));
        pushEnd(p1.x, p1.y, e.layer);
        pushEnd(p2.x, p2.y, e.layer);
        pushMid(pm.x, pm.y, e.layer);
      }
    }

    const result = paused
      ? { key: cacheKey, paused: true, visibleSegs, endpoints: [], midpoints: [] }
      : { key: cacheKey, paused: false, visibleSegs, endpoints, midpoints };

    if (!transform) {
      _dxfSnapCache = result;
      dxfUnderlayState.snapPausedLarge = result.paused;
      dxfUnderlayState.snapVisibleSegs = result.visibleSegs;
    }
    return result;
  }

  function findDxfSnap(worldX, worldY, tolWorld = 0.25) {
    if (!dxfUnderlayState.loaded || !dxfUnderlayState.visible || !dxfUnderlayState.snapEnabled) return null;
    if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) return null;
    const tol = Math.max(0.02, Number(tolWorld) || 0.25);
    const tolSq = tol * tol;

    const snapData = getVisibleSnapPoints();
    if (snapData.paused) return null;

    // Priority 1: Endpoint
    let bestEnd = null;
    let bestEndSq = tolSq;
    const ends = snapData.endpoints;
    for (let i = 0; i < ends.length; i++) {
      const pt = ends[i];
      const dx = pt.x - worldX;
      const dy = pt.y - worldY;
      const d2 = dx * dx + dy * dy;
      if (d2 <= bestEndSq) {
        bestEndSq = d2;
        bestEnd = pt;
      }
    }
    if (bestEnd) {
      return { x: bestEnd.x, y: bestEnd.y, kind: 'end', layer: bestEnd.layer, dist: Math.sqrt(bestEndSq) };
    }

    // Priority 2: Midpoint
    let bestMid = null;
    let bestMidSq = tolSq;
    const mids = snapData.midpoints;
    for (let i = 0; i < mids.length; i++) {
      const pt = mids[i];
      const dx = pt.x - worldX;
      const dy = pt.y - worldY;
      const d2 = dx * dx + dy * dy;
      if (d2 <= bestMidSq) {
        bestMidSq = d2;
        bestMid = pt;
      }
    }
    if (bestMid) {
      return { x: bestMid.x, y: bestMid.y, kind: 'mid', layer: bestMid.layer, dist: Math.sqrt(bestMidSq) };
    }
    return null;
  }

  function dxfUpdateHoverSnap(worldX, worldY, tolWorld = 0.25) {
    const prev = dxfUnderlayState.snapActive;
    const next = (!dxfUnderlayState.moveMode && dxfUnderlayState.snapEnabled)
      ? findDxfSnap(worldX, worldY, tolWorld)
      : null;
    const prevKey = prev ? `${prev.kind}_${prev.x.toFixed(4)}_${prev.y.toFixed(4)}` : '';
    const nextKey = next ? `${next.kind}_${next.x.toFixed(4)}_${next.y.toFixed(4)}` : '';
    if (prevKey !== nextKey) {
      dxfUnderlayState.snapActive = next;
      return true;
    }
    return false;
  }

  function drawDxfSnapMarker2D(ctx, ox, oy, scale) {
    if (!ctx || !dxfUnderlayState.loaded || !dxfUnderlayState.visible || !dxfUnderlayState.snapEnabled) return;
    const sp = dxfUnderlayState.snapActive;
    if (!sp || !Number.isFinite(sp.x) || !Number.isFinite(sp.y)) return;
    const px = ox + sp.x * (scale || 45);
    const py = oy + sp.y * (scale || 45);

    ctx.save();
    if (sp.kind === 'end') {
      // Crisp small square marker for Endpoint
      const s = 5.5;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.strokeRect(px - s, py - s, s * 2, s * 2);
      ctx.lineWidth = 2.0;
      ctx.strokeStyle = '#059669';
      ctx.strokeRect(px - s, py - s, s * 2, s * 2);
      ctx.font = 'bold 9px monospace';
      ctx.fillStyle = '#059669';
      ctx.fillText('END', px + 8, py - 6);
    } else {
      // Crisp small triangle marker for Midpoint
      const r = 6.5;
      const drawTri = () => {
        ctx.beginPath();
        ctx.moveTo(px, py - r);
        ctx.lineTo(px + r * 0.9, py + r * 0.65);
        ctx.lineTo(px - r * 0.9, py + r * 0.65);
        ctx.closePath();
        ctx.stroke();
      };
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      drawTri();
      ctx.lineWidth = 2.0;
      ctx.strokeStyle = '#0284c7';
      drawTri();
      ctx.font = 'bold 9px monospace';
      ctx.fillStyle = '#0284c7';
      ctx.fillText('MID', px + 8, py - 6);
    }
    ctx.restore();
  }

  function dxfSetSnapEnabled(on) {
    dxfUnderlayState.snapEnabled = !!on;
    dxfUnderlayState.snapActive = null;
    if (dxfUnderlayState.snapEnabled && dxfUnderlayState.loaded) {
      getVisibleSnapPoints();
    } else {
      dxfUnderlayState.snapPausedLarge = false;
    }
    _dxfSyncPanelUI();
    if (typeof draw === 'function') draw();
  }

  // ===========================================================================
  // 3) TRANSFORM & SNAP HELPERS (🎯 ชิดมุม (0,0), รีเซ็ต, ลากย้าย)
  // ===========================================================================
  function dxfSnapToOrigin() {
    if (!dxfUnderlayState.loaded || !dxfUnderlayState.bounds) return;
    const b = dxfUnderlayState.bounds;
    const s = _dxfEffectiveScaleM();
    const rad = (Number(dxfUnderlayState.rotationDeg) || 0) * Math.PI / 180;
    const cosR = Math.cos(rad);
    const sinR = Math.sin(rad);
    const corners = [
      [b.minX, b.minY],
      [b.maxX, b.minY],
      [b.maxX, b.maxY],
      [b.minX, b.maxY]
    ];
    let rMinX = Infinity, rMinY = Infinity;
    corners.forEach(([x, y]) => {
      const mx = x * s;
      const my = -y * s;
      const rx = mx * cosR - my * sinR;
      const ry = mx * sinR + my * cosR;
      if (rx < rMinX) rMinX = rx;
      if (ry < rMinY) rMinY = ry;
    });
    if (Number.isFinite(rMinX) && Number.isFinite(rMinY)) {
      dxfUnderlayState.offsetX = Number((-rMinX).toFixed(3));
      dxfUnderlayState.offsetY = Number((-rMinY).toFixed(3));
    }
    _dxfInvalidateSnapCache();
    _dxfSyncPanelUI();
    if (typeof draw === 'function') draw();
  }

  function dxfResetTransform() {
    dxfUnderlayState.offsetX = 0;
    dxfUnderlayState.offsetY = 0;
    dxfUnderlayState.rotationDeg = 0;
    dxfUnderlayState.customScale = 1.0;
    dxfUnderlayState.unitMode = 'auto';
    _dxfEffectiveScaleM();
    _dxfInvalidateSnapCache();
    _dxfSyncPanelUI();
    if (typeof draw === 'function') draw();
  }

  function dxfSetMoveMode(on) {
    dxfUnderlayState.moveMode = !!on && dxfUnderlayState.loaded;
    dxfUnderlayState.snapActive = null;
    const ov = document.getElementById('dxf-drag-overlay');
    if (ov) {
      if (dxfUnderlayState.moveMode) {
        ov.classList.remove('hidden');
        ov.style.pointerEvents = 'auto';
      } else {
        ov.classList.add('hidden');
        ov.style.pointerEvents = 'none';
      }
    }
    _dxfSyncPanelUI();
  }

  function dxfToggleVisible() {
    dxfUnderlayState.visible = !dxfUnderlayState.visible;
    dxfUnderlayState.snapActive = null;
    _dxfSyncPanelUI();
    if (typeof draw === 'function') draw();
  }

  function dxfRemoveUnderlay() {
    dxfUnderlayState.loaded = false;
    dxfUnderlayState.visible = true;
    dxfUnderlayState.moveMode = false;
    dxfUnderlayState.snapEnabled = false;
    dxfUnderlayState.snapPausedLarge = false;
    dxfUnderlayState.snapVisibleSegs = 0;
    dxfUnderlayState.snapActive = null;
    dxfUnderlayState.fileName = '';
    dxfUnderlayState.fileSizeBytes = 0;
    dxfUnderlayState.entityCount = 0;
    dxfUnderlayState.insertCount = 0;
    dxfUnderlayState.entities = [];
    dxfUnderlayState.layers = {};
    dxfUnderlayState.bounds = null;
    dxfUnderlayState.warningMsg = '';
    dxfUnderlayState.errorMsg = '';
    _dxfInvalidateSnapCache();
    dxfSetMoveMode(false);
    const inp = document.getElementById('dxf-file-input');
    if (inp) inp.value = '';
    _dxfSyncPanelUI();
    if (typeof draw === 'function') draw();
  }

  function dxfSetAllLayers(vis) {
    Object.keys(dxfUnderlayState.layers).forEach(k => {
      dxfUnderlayState.layers[k].visible = !!vis;
    });
    _dxfInvalidateSnapCache();
    if (dxfUnderlayState.snapEnabled) getVisibleSnapPoints();
    _dxfSyncPanelUI();
    if (typeof draw === 'function') draw();
  }

  function dxfToggleLayer(layerName, checked) {
    if (dxfUnderlayState.layers[layerName]) {
      dxfUnderlayState.layers[layerName].visible = !!checked;
      _dxfInvalidateSnapCache();
      if (dxfUnderlayState.snapEnabled) getVisibleSnapPoints();
      _dxfSyncPanelUI();
      if (typeof draw === 'function') draw();
    }
  }

  function dxfTogglePanel(forceOpen) {
    dxfUnderlayState.panelOpen = (typeof forceOpen === 'boolean') ? forceOpen : !dxfUnderlayState.panelOpen;
    const panel = document.getElementById('dxf-panel');
    if (panel) {
      panel.classList.toggle('hidden', !dxfUnderlayState.panelOpen);
    }
    if (!dxfUnderlayState.panelOpen && dxfUnderlayState.moveMode) {
      dxfSetMoveMode(false);
    }
    _dxfSyncPanelUI();
  }

  // Load DXF from raw text (used by file picker, drag-and-drop, and automated tests)
  function dxfLoadFromText(text, fileName = 'drawing.dxf', fileSizeBytes = null) {
    const sizeB = fileSizeBytes != null ? fileSizeBytes : (typeof text === 'string' ? text.length : 0);
    const parsed = parseDxfAscii(text);
    if (!parsed.ok) {
      dxfUnderlayState.errorMsg = parsed.error;
      dxfUnderlayState.warningMsg = '';
      _dxfSyncPanelUI();
      return parsed;
    }

    dxfUnderlayState.loaded = true;
    dxfUnderlayState.visible = true;
    dxfUnderlayState.fileName = String(fileName || 'drawing.dxf');
    dxfUnderlayState.fileSizeBytes = sizeB;
    dxfUnderlayState.entityCount = parsed.entityCount;
    dxfUnderlayState.insertCount = parsed.insertCount;
    dxfUnderlayState.detectedInsUnits = parsed.insUnits;
    dxfUnderlayState.entities = parsed.entities;
    dxfUnderlayState.layers = parsed.layers;
    dxfUnderlayState.bounds = parsed.bounds;
    dxfUnderlayState.errorMsg = '';
    _dxfInvalidateSnapCache();
    if (dxfUnderlayState.snapEnabled) getVisibleSnapPoints();

    const warns = [];
    if (parsed.insertCount > 0) {
      warns.push(`พบ Block (INSERT) ${parsed.insertCount} รายการ — หากเส้นแบบบางส่วนไม่แสดง กรุณาเปิดไฟล์ใน CAD แล้วสั่ง Explode (X) ก่อนบันทึกเป็น ASCII DXF`);
    }
    if (sizeB > 12 * 1024 * 1024) {
      warns.push(`ไฟล์มีขนาดใหญ่ (${_dxfFormatBytes(sizeB)}) แนะนำให้ปิดเลเยอร์ที่ไม่ใช้เพื่อความลื่นไหล`);
    }
    dxfUnderlayState.warningMsg = warns.join(' • ');

    _dxfEffectiveScaleM();
    // Auto-snap to (0,0) if original coordinates are far from origin (> 100 m) so user immediately sees their drawing
    const b = parsed.bounds;
    const s = dxfUnderlayState.unitScaleM;
    if (Math.abs(b.minX * s) > 100 || Math.abs(b.minY * s) > 100) {
      dxfSnapToOrigin();
    } else {
      _dxfSyncPanelUI();
      if (typeof draw === 'function') draw();
    }
    return parsed;
  }

  function dxfHandleFileObject(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = typeof ev.target.result === 'string' ? ev.target.result : '';
      dxfLoadFromText(text, file.name, file.size);
    };
    reader.onerror = () => {
      dxfUnderlayState.errorMsg = 'ไม่สามารถอ่านไฟล์ได้ กรุณาลองเลือกไฟล์ใหม่อีกครั้ง';
      _dxfSyncPanelUI();
    };
    reader.readAsText(file);
  }

  // ===========================================================================
  // 4) PANEL UI SYNC & DRAG-TO-MOVE OVERLAY BINDINGS
  // ===========================================================================
  function _dxfSyncPanelUI() {
    const btnNav = document.getElementById('dxf-btn-open');
    if (btnNav) {
      if (dxfUnderlayState.loaded) {
        btnNav.classList.add('ring-1', 'ring-amber-400', 'text-amber-200');
      } else {
        btnNav.classList.remove('ring-1', 'ring-amber-400', 'text-amber-200');
      }
    }

    const errEl = document.getElementById('dxf-error-box');
    if (errEl) {
      if (dxfUnderlayState.errorMsg) {
        errEl.textContent = dxfUnderlayState.errorMsg;
        errEl.classList.remove('hidden');
      } else {
        errEl.textContent = '';
        errEl.classList.add('hidden');
      }
    }

    const warnEl = document.getElementById('dxf-warn-box');
    if (warnEl) {
      if (dxfUnderlayState.warningMsg) {
        warnEl.textContent = dxfUnderlayState.warningMsg;
        warnEl.classList.remove('hidden');
      } else {
        warnEl.textContent = '';
        warnEl.classList.add('hidden');
      }
    }

    const ctrlWrap = document.getElementById('dxf-controls-wrap');
    if (ctrlWrap) ctrlWrap.classList.toggle('hidden', !dxfUnderlayState.loaded);

    const metaEl = document.getElementById('dxf-file-meta');
    if (metaEl && dxfUnderlayState.loaded) {
      const b = dxfUnderlayState.bounds;
      const s = _dxfEffectiveScaleM();
      const wM = b ? (b.width * s).toFixed(2) : '0.00';
      const hM = b ? (b.height * s).toFixed(2) : '0.00';
      const uInfo = INSUNITS_TO_M[dxfUnderlayState.detectedInsUnits];
      const uLabel = uInfo ? uInfo.code : 'ไม่ระบุ (ใช้ mm)';
      metaEl.innerHTML =
        `<div class="font-bold truncate text-amber-200" title="${_dxfEscapeHtml(dxfUnderlayState.fileName)}">${_dxfEscapeHtml(dxfUnderlayState.fileName)}</div>` +
        `<div class="text-[10px] text-slate-300 mt-0.5">${dxfUnderlayState.entityCount.toLocaleString()} เอนทิตี • ${_dxfFormatBytes(dxfUnderlayState.fileSizeBytes)} • ${wM}×${hM} ม. ($INSUNITS: ${_dxfEscapeHtml(uLabel)})</div>`;
    }

    const btnVis = document.getElementById('dxf-btn-vis');
    if (btnVis) btnVis.textContent = dxfUnderlayState.visible ? '👁 ซ่อนแบบ' : '👁 แสดงแบบ';

    const opSlider = document.getElementById('dxf-opacity');
    const opLbl = document.getElementById('dxf-opacity-val');
    if (opSlider && document.activeElement !== opSlider) opSlider.value = String(dxfUnderlayState.opacity);
    if (opLbl) opLbl.textContent = `${Math.round(dxfUnderlayState.opacity * 100)}%`;

    const txtChk = document.getElementById('dxf-show-text');
    if (txtChk) txtChk.checked = !!dxfUnderlayState.showText;

    const unitSel = document.getElementById('dxf-unit-select');
    if (unitSel && document.activeElement !== unitSel) unitSel.value = dxfUnderlayState.unitMode;

    const setInputSafe = (id, val) => {
      const el = document.getElementById(id);
      if (el && document.activeElement !== el) el.value = String(val);
    };
    setInputSafe('dxf-scale-input', dxfUnderlayState.customScale);
    setInputSafe('dxf-offx-input', dxfUnderlayState.offsetX);
    setInputSafe('dxf-offy-input', dxfUnderlayState.offsetY);
    setInputSafe('dxf-rot-input', dxfUnderlayState.rotationDeg);

    const btnMove = document.getElementById('dxf-btn-move');
    if (btnMove) {
      if (dxfUnderlayState.moveMode) {
        btnMove.className = 'w-full px-2 py-1.5 rounded-md bg-amber-500 text-slate-950 font-bold text-[11px] transition shadow';
        btnMove.textContent = '✋ กำลังลากย้ายจุดอ้างอิง (คลิกอีกครั้งเพื่อปิด)';
      } else {
        btnMove.className = 'w-full px-2 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-600 font-bold text-[11px] transition';
        btnMove.textContent = '✋ ลากย้ายจุดอ้างอิง';
      }
    }

    const btnSnap = document.getElementById('dxf-btn-snap-toggle');
    if (btnSnap) {
      if (dxfUnderlayState.snapEnabled) {
        btnSnap.className = 'w-full px-2 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] transition shadow';
        btnSnap.textContent = dxfUnderlayState.snapPausedLarge
          ? '🧲 Snap DXF: หยุดชั่วคราว (>5,000 เส้น)'
          : '🧲 Snap DXF: เปิด (End / Mid)';
      } else {
        btnSnap.className = 'w-full px-2 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-600 font-bold text-[11px] transition';
        btnSnap.textContent = '🧲 Snap DXF: ปิด (End / Mid)';
      }
    }

    const snapNotice = document.getElementById('dxf-snap-notice');
    if (snapNotice) {
      if (dxfUnderlayState.snapEnabled && dxfUnderlayState.snapPausedLarge) {
        snapNotice.textContent = '⏸ หยุด Snap ชั่วคราว (เส้นที่เปิดอยู่ > 5,000 ท่อน) — ปิดเลเยอร์ที่ไม่ใช้ด้านล่างเพื่อเปิด Snap อัตโนมัติ';
        snapNotice.classList.remove('hidden');
      } else {
        snapNotice.textContent = '';
        snapNotice.classList.add('hidden');
      }
    }

    // Layer list
    const listEl = document.getElementById('dxf-layer-list');
    if (listEl) {
      const names = Object.keys(dxfUnderlayState.layers);
      if (names.length === 0) {
        listEl.innerHTML = '<div class="text-[10px] text-slate-400 py-1 text-center">ไม่พบเลเยอร์</div>';
      } else {
        listEl.innerHTML = names.map((name, idx) => {
          const lyr = dxfUnderlayState.layers[name];
          const safeName = _dxfEscapeHtml(name);
          return `<label class="flex items-center justify-between gap-1.5 px-1.5 py-1 rounded hover:bg-slate-800/70 cursor-pointer text-[11px]">` +
            `<span class="flex items-center gap-1.5 min-w-0">` +
            `<input type="checkbox" class="dxf-layer-chk accent-amber-400 shrink-0" data-layer-idx="${idx}" ${lyr.visible ? 'checked' : ''} />` +
            `<span class="w-2.5 h-2.5 rounded-full shrink-0 border border-white/30" style="background:${_dxfEscapeHtml(lyr.color)};"></span>` +
            `<span class="truncate text-slate-200" title="${safeName}">${safeName}</span>` +
            `</span>` +
            `<span class="text-[10px] font-mono text-slate-400 shrink-0">${lyr.count}</span>` +
            `</label>`;
        }).join('');
        listEl.querySelectorAll('.dxf-layer-chk').forEach(chk => {
          chk.addEventListener('change', (ev) => {
            const i = parseInt(ev.target.getAttribute('data-layer-idx'), 10);
            const lname = names[i];
            if (lname !== undefined) dxfToggleLayer(lname, ev.target.checked);
          });
        });
      }
    }
  }

  function _dxfBindDOM() {
    const fileInp = document.getElementById('dxf-file-input');
    if (fileInp && !fileInp._dxfBound) {
      fileInp._dxfBound = true;
      fileInp.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) dxfHandleFileObject(e.target.files[0]);
      });
    }

    const dropEl = document.getElementById('dxf-dropzone');
    if (dropEl && !dropEl._dxfBound) {
      dropEl._dxfBound = true;
      dropEl.addEventListener('click', () => { if (fileInp) fileInp.click(); });
      dropEl.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropEl.classList.add('border-amber-400', 'bg-slate-800/90');
      });
      dropEl.addEventListener('dragleave', () => {
        dropEl.classList.remove('border-amber-400', 'bg-slate-800/90');
      });
      dropEl.addEventListener('drop', (e) => {
        e.preventDefault();
        dropEl.classList.remove('border-amber-400', 'bg-slate-800/90');
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
          dxfHandleFileObject(e.dataTransfer.files[0]);
        }
      });
    }

    const bindNum = (id, key, minVal, maxVal, fallback) => {
      const el = document.getElementById(id);
      if (!el || el._dxfBound) return;
      el._dxfBound = true;
      el.addEventListener('input', () => {
        const v = parseFloat(el.value);
        if (Number.isFinite(v)) {
          if (minVal != null && v < minVal) return;
          if (maxVal != null && v > maxVal) return;
          dxfUnderlayState[key] = v;
          _dxfInvalidateSnapCache();
          if (typeof draw === 'function') draw();
        }
      });
      const commit = () => {
        let v = parseFloat(el.value);
        if (!Number.isFinite(v)) v = fallback;
        if (minVal != null && v < minVal) v = minVal;
        if (maxVal != null && v > maxVal) v = maxVal;
        dxfUnderlayState[key] = v;
        el.value = String(v);
        _dxfInvalidateSnapCache();
        _dxfSyncPanelUI();
        if (typeof draw === 'function') draw();
      };
      el.addEventListener('change', commit);
      el.addEventListener('blur', commit);
    };

    bindNum('dxf-scale-input', 'customScale', 0.0001, 10000, 1.0);
    bindNum('dxf-offx-input', 'offsetX', -100000, 100000, 0);
    bindNum('dxf-offy-input', 'offsetY', -100000, 100000, 0);
    bindNum('dxf-rot-input', 'rotationDeg', -360, 360, 0);

    const opEl = document.getElementById('dxf-opacity');
    if (opEl && !opEl._dxfBound) {
      opEl._dxfBound = true;
      opEl.addEventListener('input', () => {
        dxfUnderlayState.opacity = Math.max(0.05, Math.min(1.0, parseFloat(opEl.value) || 0.35));
        const lbl = document.getElementById('dxf-opacity-val');
        if (lbl) lbl.textContent = `${Math.round(dxfUnderlayState.opacity * 100)}%`;
        if (typeof draw === 'function') draw();
      });
    }

    const txtEl = document.getElementById('dxf-show-text');
    if (txtEl && !txtEl._dxfBound) {
      txtEl._dxfBound = true;
      txtEl.addEventListener('change', () => {
        dxfUnderlayState.showText = !!txtEl.checked;
        if (typeof draw === 'function') draw();
      });
    }

    const unitEl = document.getElementById('dxf-unit-select');
    if (unitEl && !unitEl._dxfBound) {
      unitEl._dxfBound = true;
      unitEl.addEventListener('change', () => {
        dxfUnderlayState.unitMode = unitEl.value || 'auto';
        _dxfEffectiveScaleM();
        _dxfInvalidateSnapCache();
        _dxfSyncPanelUI();
        if (typeof draw === 'function') draw();
      });
    }

    // Transparent drag-to-move overlay (pointer-events: none unless moveMode is ON)
    const ov = document.getElementById('dxf-drag-overlay');
    if (ov && !ov._dxfBound) {
      ov._dxfBound = true;
      let drag = null;
      ov.addEventListener('pointerdown', (e) => {
        if (!dxfUnderlayState.moveMode || !dxfUnderlayState.loaded) return;
        ov.setPointerCapture(e.pointerId);
        ov.style.cursor = 'grabbing';
        drag = {
          id: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          origOffX: dxfUnderlayState.offsetX,
          origOffY: dxfUnderlayState.offsetY
        };
      });
      ov.addEventListener('pointermove', (e) => {
        if (!drag || drag.id !== e.pointerId) return;
        const cEl = document.getElementById('planCanvas');
        const rect = cEl ? cEl.getBoundingClientRect() : null;
        const scale = (typeof getGridCoords === 'function' && typeof OFFSET_X !== 'undefined' && typeof OFFSET_Y !== 'undefined')
          ? (getGridCoords(OFFSET_X, OFFSET_Y, null).scale || 45)
          : 45;
        const dprRatio = (cEl && rect && rect.width > 0) ? (cEl.width / rect.width) : 1;
        const dxM = ((e.clientX - drag.startX) * dprRatio) / scale;
        const dyM = ((e.clientY - drag.startY) * dprRatio) / scale;
        dxfUnderlayState.offsetX = Number((drag.origOffX + dxM).toFixed(3));
        dxfUnderlayState.offsetY = Number((drag.origOffY + dyM).toFixed(3));
        _dxfInvalidateSnapCache();
        _dxfSyncPanelUI();
        if (typeof draw === 'function') draw();
      });
      const endDrag = (e) => {
        if (drag && drag.id === e.pointerId) {
          drag = null;
          ov.style.cursor = 'grab';
        }
      };
      ov.addEventListener('pointerup', endDrag);
      ov.addEventListener('pointercancel', endDrag);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', _dxfBindDOM);
  } else {
    _dxfBindDOM();
  }

  // Expose classic global API
  window.dxfUnderlayState = dxfUnderlayState;
  window.parseDxfAscii = parseDxfAscii;
  window.drawDxfUnderlay2D = drawDxfUnderlay2D;
  window.getVisibleSnapPoints = getVisibleSnapPoints;
  window.findDxfSnap = findDxfSnap;
  window.dxfUpdateHoverSnap = dxfUpdateHoverSnap;
  window.drawDxfSnapMarker2D = drawDxfSnapMarker2D;
  window.dxfSetSnapEnabled = dxfSetSnapEnabled;
  window.dxfLoadFromText = dxfLoadFromText;
  window.dxfTogglePanel = dxfTogglePanel;
  window.dxfToggleVisible = dxfToggleVisible;
  window.dxfRemoveUnderlay = dxfRemoveUnderlay;
  window.dxfSetMoveMode = dxfSetMoveMode;
  window.dxfSnapToOrigin = dxfSnapToOrigin;
  window.dxfResetTransform = dxfResetTransform;
  window.dxfSetAllLayers = dxfSetAllLayers;
  window.dxfToggleLayer = dxfToggleLayer;
})();
