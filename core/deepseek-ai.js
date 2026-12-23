// =============================================================================
// core/deepseek-ai.js — DeepSeek AI Structural Engineering Assistant (v10.71)
// Supports DeepSeek OpenAI-compatible API (default model: deepseek-flash / V4.1-Flash-1214)
// Direct browser fetch OR optional local Python proxy (tools/deepseek_proxy.py)
// =============================================================================

(function () {
  const LS_KEYS = {
    apiKey: 'rc_plan_deepseek_key',
    baseUrl: 'rc_plan_deepseek_base_url',
    model: 'rc_plan_deepseek_model',
    stream: 'rc_plan_deepseek_stream',
    attachCtx: 'rc_plan_deepseek_attach_ctx',
    temperature: 'rc_plan_deepseek_temp'
  };

  const DEFAULT_BASE_URL = 'https://api.deepseek.com';
  const DEFAULT_MODEL = 'deepseek-flash';
  const PRESET_MODELS = [
    { id: 'deepseek-flash', label: 'deepseek-flash (V4.1-Flash-1214 • เร็ว/ประหยัด)' },
    { id: 'deepseek-chat', label: 'deepseek-chat (ทั่วไป)' },
    { id: 'deepseek-reasoner', label: 'deepseek-reasoner (วิเคราะห์เชิงลึก)' }
  ];

  const SYSTEM_PROMPT = [
    'คุณคือวิศวกรโครงสร้างอาวุโสผู้เชี่ยวชาญด้านคอนกรีตเสริมเหล็ก (คสล.) ในแอป RC Plan Pro (ประเทศไทย)',
    'เชี่ยวชาญมาตรฐาน ACI 318-25, วสท. (EIT 011008-21), กฎกระทรวงฯ พ.ศ. 2566, มยผ. 1101-64 (ชั้นคุณภาพคอนกรีต), มยผ. 1301/1302-61 (แผ่นดินไหว) และการถอดปริมาณวัสดุ/ราคากลาง (BOQ, ปร.4/ปร.5)',
    'แนวทางการตอบ:',
    '1) ตอบเป็นภาษาไทยที่กระชับ ชัดเจน เป็นระบบ ใช้หัวข้อและตาราง Markdown เมื่อเหมาะสม',
    '2) อ้างอิงตัวเลขจริงจากข้อมูลโมเดลที่แนบมาเท่านั้น ห้ามสมมติค่า D/C ขนาดหน้าตัด หรือชื่อชิ้นส่วนที่ไม่มีในข้อมูล',
    '3) หากพบจุดวิกฤต (D/C > 1.0, จุดต่อ FAIL/WARN, ระยะทาบ/ระยะฝัง l_dh/l_dc ไม่พอ, เหล็กปลอกไม่พอ) ให้เรียงลำดับตามความเร่งด่วน พร้อมข้อเสนอแนะเชิงวิศวกรรมที่ทำได้จริงบนหน้างาน',
    '4) เตือนสั้นๆ เมื่อให้คำแนะนำเชิงออกแบบว่า การนำไปก่อสร้างจริงต้องผ่านการตรวจสอบและลงนามโดยวิศวกรโยธาผู้ได้รับใบอนุญาต (กว.)'
  ].join('\n');

  const QUICK_PROMPTS = [
    {
      id: 'audit',
      icon: '🔍',
      title: 'ตรวจจุดวิกฤต & เสนอวิธีแก้',
      desc: 'วิเคราะห์ D/C > 1.0, แรงเฉือน, ฐานราก และแผนแก้ไขเร่งด่วน',
      prompt: 'ช่วยวิเคราะห์จุดวิกฤตของโครงสร้างอาคารนี้จากข้อมูลโมเดลปัจจุบัน (ฐานราก เสา คาน พื้น และจุดต่อ) เรียงตามความสำคัญ พร้อมเสนอแนวทางปรับขนาดหน้าตัดหรือเหล็กเสริมที่เหมาะสมและประหยัดตามมาตรฐานไทย/ACI 318'
    },
    {
      id: 'boq',
      icon: '💰',
      title: 'สรุป BOQ & Value Engineering',
      desc: 'เช็กอัตราเหล็กต่อคอนกรีต (กก./ลบ.ม.) และแนวทางลดต้นทุน',
      prompt: 'ช่วยวิเคราะห์ปริมาณวัสดุ BOQ และงบประมาณ ปร.4/ปร.5 ของโครงการนี้ ตรวจสอบอัตราส่วนเหล็กเสริมต่อคอนกรีต (กก./ลบ.ม.) เทียบกับเกณฑ์มาตรฐานอาคาร คสล. ทั่วไป และเสนอแนวทาง Value Engineering เพื่อลดเศษเหล็กและควบคุมงบประมาณ'
    },
    {
      id: 'joints',
      icon: '🔗',
      title: 'เช็กลิสต์จุดต่อ & คุมงานหน้างาน',
      desc: 'สรุปจุดต่อ FAIL/WARN เป็นรายการตรวจสำหรับโฟร์แมน/ผู้คุมงาน',
      prompt: 'ช่วยสรุปรายการตรวจสอบจุดต่อโครงสร้าง (Parametric Joint Details) โดยเฉพาะจุดที่เป็น FAIL/WARN เช่น ระยะฝัง l_dc / l_dh, กรงตะกร้อฐานราก F1, เหล็กแขวน Hanger Bar, SCWB และพื้นต่างระดับ เป็นเช็กลิสต์คุมงานหน้างานที่ช่างอ่านเข้าใจง่าย'
    },
    {
      id: 'summary',
      icon: '📄',
      title: 'ร่างบทสรุปส่งลูกค้า / อีเมล',
      desc: 'สรุปภาพรวมโครงสร้าง ปริมาณวัสดุ และข้อควรระวังแบบมืออาชีพ',
      prompt: 'ช่วยร่างบทสรุปผู้บริหาร (Executive Summary) แบบมืออาชีพสำหรับแนบส่งเจ้าของโครงการหรือผู้รับเหมา ระบุระบบโครงสร้าง กำลังคอนกรีต ปริมาณคอนกรีตและเหล็กเสริมแยกเบอร์ งบประมาณเบื้องต้น และประเด็นที่ควรปรับปรุงก่อนออกแบบก่อสร้างจริง'
    }
  ];

  const deepseekState = {
    apiKey: localStorage.getItem(LS_KEYS.apiKey) || '',
    baseUrl: localStorage.getItem(LS_KEYS.baseUrl) || DEFAULT_BASE_URL,
    model: localStorage.getItem(LS_KEYS.model) || DEFAULT_MODEL,
    stream: localStorage.getItem(LS_KEYS.stream) !== 'false',
    attachContext: localStorage.getItem(LS_KEYS.attachCtx) !== 'false',
    temperature: parseFloat(localStorage.getItem(LS_KEYS.temperature) || '0.3') || 0.3,
    messages: [],
    isLoading: false,
    abortController: null,
    showSettings: !(localStorage.getItem(LS_KEYS.apiKey) || '').trim(),
    showContextPreview: false,
    testStatus: null
  };

  window.deepseekState = deepseekState;

  function escHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatTimeNow() {
    return new Date().toLocaleTimeString('th-TH', { hour12: false, hour: '2-digit', minute: '2-digit' });
  }

  function resolveChatEndpoint(baseUrl) {
    const clean = String(baseUrl || DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
    if (!clean) return `${DEFAULT_BASE_URL}/chat/completions`;
    if (/\/chat\/completions$/i.test(clean)) return clean;
    return `${clean}/chat/completions`;
  }

  function isLocalProxyUrl(url) {
    return /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?/i.test(String(url || '').trim());
  }

  function saveDeepSeekSettings(partial) {
    if (partial) {
      if (typeof partial.apiKey === 'string') deepseekState.apiKey = partial.apiKey.trim();
      if (typeof partial.baseUrl === 'string') deepseekState.baseUrl = partial.baseUrl.trim() || DEFAULT_BASE_URL;
      if (typeof partial.model === 'string') deepseekState.model = partial.model.trim() || DEFAULT_MODEL;
      if (typeof partial.stream === 'boolean') deepseekState.stream = partial.stream;
      if (typeof partial.attachContext === 'boolean') deepseekState.attachContext = partial.attachContext;
      if (typeof partial.temperature === 'number' && !Number.isNaN(partial.temperature)) {
        deepseekState.temperature = Math.max(0, Math.min(1.5, partial.temperature));
      }
    }
    try {
      localStorage.setItem(LS_KEYS.apiKey, deepseekState.apiKey);
      localStorage.setItem(LS_KEYS.baseUrl, deepseekState.baseUrl);
      localStorage.setItem(LS_KEYS.model, deepseekState.model);
      localStorage.setItem(LS_KEYS.stream, String(deepseekState.stream));
      localStorage.setItem(LS_KEYS.attachCtx, String(deepseekState.attachContext));
      localStorage.setItem(LS_KEYS.temperature, String(deepseekState.temperature));
    } catch (e) {
      console.warn('DeepSeek settings localStorage save failed:', e);
    }
    updateDeepSeekStatusBadges();
  }

  function updateDeepSeekStatusBadges() {
    const ready = Boolean(deepseekState.apiKey || isLocalProxyUrl(deepseekState.baseUrl));
    const sideBadge = document.getElementById('ds-side-badge');
    if (sideBadge) {
      sideBadge.innerText = ready ? deepseekState.model : 'SET KEY';
      sideBadge.className = ready
        ? 'text-[9px] bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 px-1.5 py-0.5 rounded font-mono'
        : 'text-[9px] bg-slate-700 text-slate-300 border border-slate-600 px-1.5 py-0.5 rounded font-mono';
    }
  }

  // Build compact, accurate live structural model snapshot from RC Plan Pro state
  function buildRcModelContext() {
    const safe = (fn, fallback) => {
      try { return fn(); } catch (_) { return fallback; }
    };

    const boq = safe(() => (typeof calculateBOQ === 'function' ? calculateBOQ() : null), null);
    const takedown = safe(() => (typeof calculateLoadTakedown === 'function' ? calculateLoadTakedown() : null), null);
    const prEst = safe(() => (boq && typeof calculatePrCostEstimate === 'function' ? calculatePrCostEstimate(boq) : null), null);
    const realJoints = safe(() => {
      if (typeof scanModelJoints !== 'function') return [];
      return scanModelJoints().filter(j => !j.isSample);
    }, []);

    const gx = typeof gridX !== 'undefined' && Array.isArray(gridX) ? gridX : [];
    const gy = typeof gridY !== 'undefined' && Array.isArray(gridY) ? gridY : [];
    const totalX = gx.reduce((a, b) => a + b, 0);
    const totalY = gy.reduce((a, b) => a + b, 0);
    const fcVal = safe(() => (typeof getActiveFcKsc === 'function' ? getActiveFcKsc() : 240), 240);
    const gradeVal = typeof concreteGradeDPT !== 'undefined' ? concreteGradeDPT : 'ค4';
    const methodVal = typeof designMethod !== 'undefined' ? designMethod : 'SDM';
    const pName = typeof projectName !== 'undefined' ? projectName : 'RC Plan Pro Project';
    const sNo = typeof sheetNo !== 'undefined' ? sheetNo : 'S-01';

    const lines = [];
    lines.push(`=== ข้อมูลโมเดลโครงสร้างปัจจุบัน (RC Plan Pro) ===`);
    lines.push(`โครงการ: ${pName} | แผ่นแบบ: ${sNo}`);
    lines.push(`เกณฑ์ออกแบบ: ${methodVal} | คอนกรีต มยผ.1101-64 ชั้น ${gradeVal} (f'c = ${fcVal} ksc) | qa ดิน = ${typeof soilQa !== 'undefined' ? soilQa : '-'} t/m² | กำลังเสาเข็ม Pa = ${typeof pileSafeLoad !== 'undefined' ? pileSafeLoad : '-'} ตัน/ต้น`);
    lines.push(`น้ำหนักบรรทุกพื้น: SDL = ${typeof loadSDL !== 'undefined' ? loadSDL : '-'} kg/m², LL = ${typeof loadLL !== 'undefined' ? loadLL : '-'} kg/m², ผนัง = ${typeof loadWall !== 'undefined' ? loadWall : '-'} kg/m²`);
    if (typeof eqConfig !== 'undefined' && eqConfig) {
      lines.push(`แผ่นดินไหว (มยผ.1301/1302): ${eqConfig.enabled ? `เปิดใช้งาน (โซน ${eqConfig.zone}, ดิน ${eqConfig.soil}, Ss=${eqConfig.ss}, S1=${eqConfig.s1}, R=${eqConfig.r})` : 'ปิดใช้งาน'}`);
    }
    lines.push(`ผังกริด: X=[${gx.join(', ')}] ม. (รวม ${totalX.toFixed(2)} ม.) × Y=[${gy.join(', ')}] ม. (รวม ${totalY.toFixed(2)} ม.) | พื้นที่ต่อชั้น ~${(totalX * totalY).toFixed(1)} ตร.ม.`);

    const fCnt = typeof footings !== 'undefined' ? footings.length : 0;
    const cCnt = typeof columns !== 'undefined' ? columns.length : 0;
    const bCnt = typeof beams !== 'undefined' ? beams.length : 0;
    const sbCnt = typeof secondaryBeams !== 'undefined' ? secondaryBeams.length : 0;
    const sCnt = typeof slabs !== 'undefined' ? slabs.length : 0;
    const stCnt = typeof stairs !== 'undefined' ? stairs.length : 0;
    lines.push(`จำนวนชิ้นส่วน: ฐานราก ${fCnt} | เสา/ตอม่อ ${cCnt} | คานหลัก ${bCnt} | คานซอย ${sbCnt} | พื้น ${sCnt} | บันได ${stCnt}`);

    if (boq) {
      const steelRatio = boq.totalConc > 0 ? (boq.rebarTotal / boq.totalConc) : 0;
      lines.push('');
      lines.push(`--- สรุป BOQ และกำลังโครงสร้าง ---`);
      lines.push(`Max D/C ทั้งอาคาร: ${boq.maxDC.toFixed(2)} ${boq.maxDC > 1.0 ? '(เกินกำลัง FAIL)' : '(ผ่านเกณฑ์ OK)'} | แรงลงฐานรากสูงสุด: ${boq.maxFootingLoad.toFixed(1)} ตัน | เสาเข็มรวม: ${boq.totalPiles} ต้น`);
      lines.push(`คอนกรีตรวม: ${boq.totalConc.toFixed(2)} ลบ.ม. (ฐานราก ${boq.concFooting.toFixed(2)}, เสา ${boq.concColumn.toFixed(2)}, คาน ${boq.concBeam.toFixed(2)}, พื้น ${boq.concSlab.toFixed(2)}, บันได ${boq.concStair.toFixed(2)})`);
      lines.push(`เหล็กเสริมรวม: ${Math.round(boq.rebarTotal).toLocaleString()} กก. (อัตราส่วนเหล็ก/คอนกรีต = ${steelRatio.toFixed(1)} กก./ลบ.ม.${boq.rebarHanger > 0 ? `, รวมเหล็กแขวน Hanger Bar ${boq.rebarHanger.toFixed(1)} กก.` : ''})`);

      const rebarEntries = Object.entries(boq.totalRebarBySize || {}).filter(([, info]) => info && info.weightKg > 0);
      if (rebarEntries.length > 0) {
        const rebarStr = rebarEntries
          .map(([dia, info]) => `${dia}: ${Math.round(info.weightKg)} กก. (${info.lengthM.toFixed(0)} ม.)`)
          .join(', ');
        lines.push(`เหล็กแยกเบอร์: ${rebarStr}`);
      }
      if (prEst && typeof prEst.grandTotal === 'number') {
        lines.push(`งบประมาณเบื้องต้น (ปร.4/ปร.5): ${Math.round(prEst.grandTotal).toLocaleString()} บาท`);
      }
    }

    // Critical members from load takedown
    if (takedown) {
      const critLines = [];
      (takedown.footingChecks || []).forEach(fc => {
        if (fc.isOver || fc.ratio > 0.85) {
          const f = fc.footing;
          const pos = safe(() => `${getGridLabelX(f.i)}${getGridLabelY(f.j)}`, '');
          critLines.push(`• ฐานราก ${f.tag} (${pos}, ${f.size}, เข็ม ${f.pileCount || 0} ต้น): โหลด ${fc.totalLoadTon.toFixed(1)}t / กำลัง ${fc.capacityTon.toFixed(1)}t (D/C=${fc.ratio.toFixed(2)}) ${fc.isOver ? '[FAIL]' : '[ใกล้เต็ม]'}`);
        }
      });

      if (typeof columns !== 'undefined') {
        columns.forEach(c => {
          const dc = takedown.colDCMap[`${c.floor}_${c.i}_${c.j}`] || 0;
          const sl = safe(() => analyzeColumnSlenderness(c), { isSlender: false, slenderness: 0, limit: 34 });
          if (dc > 0.85 || sl.isSlender) {
            const pos = safe(() => `${getGridLabelX(c.i)}${getGridLabelY(c.j)}`, '');
            const fl = c.floor === 0 ? 'ตอม่อ' : `ชั้น ${c.floor}`;
            critLines.push(`• เสา ${c.tag} (${fl} กริด ${pos}, ${c.size}, ${c.mainBar}): D/C=${dc.toFixed(2)}${sl.isSlender ? `, ชะลูด kLu/r=${sl.slenderness.toFixed(1)}>${sl.limit}` : ''}`);
          }
        });
      }

      if (typeof beams !== 'undefined') {
        beams.forEach(bm => {
          const info = takedown.beamDCMap ? takedown.beamDCMap.get(bm) : null;
          if (!info) return;
          const tb = safe(() => analyzeBeamTextbookChecks(bm, info), { okShear: true, okBond: true });
          if (info.dc > 0.85 || !tb.okShear || !tb.okBond) {
            const p1 = safe(() => `${getGridLabelX(bm.start.i)}${getGridLabelY(bm.start.j)}`, '');
            const p2 = safe(() => `${getGridLabelX(bm.end.i)}${getGridLabelY(bm.end.j)}`, '');
            const flags = [];
            if (info.dc > 1.0) flags.push(`โมเมนต์ FAIL (D/C=${info.dc.toFixed(2)})`);
            else if (info.dc > 0.85) flags.push(`D/C=${info.dc.toFixed(2)}`);
            if (!tb.okShear) flags.push(`ปลอกเฉือนไม่พอ (${bm.stirrup}, ต้องการ ≤@${tb.sReqCm.toFixed(1)}ซม.)`);
            if (!tb.okBond) flags.push(`Bond Stress เกิน`);
            critLines.push(`• คาน ${bm.tag} ชั้น ${bm.floor} (${p1}-${p2}, ${bm.size}, บน ${bm.topBar}, ล่าง ${bm.botBar}): ${flags.join(' | ')}`);
          }
        });
      }

      lines.push('');
      lines.push(`--- รายการชิ้นส่วนวิกฤต / ใกล้ขีดจำกัด (${critLines.length} รายการ) ---`);
      if (critLines.length === 0) {
        lines.push('• ไม่มีชิ้นส่วนที่เกินกำลังหรือ D/C > 0.85');
      } else {
        lines.push(...critLines.slice(0, 25));
        if (critLines.length > 25) lines.push(`... และอีก ${critLines.length - 25} รายการ`);
      }
    }

    // Joint details audit summary
    if (realJoints.length > 0) {
      const okCnt = realJoints.filter(j => j.status === 'OK').length;
      const warnCnt = realJoints.filter(j => j.status === 'WARN').length;
      const failCnt = realJoints.filter(j => j.status === 'FAIL').length;
      lines.push('');
      lines.push(`--- ดีเทลจุดต่อโครงสร้าง (Parametric Joints: ${realJoints.length} แบบ | OK=${okCnt}, WARN=${warnCnt}, FAIL=${failCnt}) ---`);
      const issueJoints = realJoints.filter(j => j.status === 'FAIL' || j.status === 'WARN');
      if (issueJoints.length === 0) {
        lines.push('• จุดต่อทั้งหมดผ่านเกณฑ์มาตรฐาน (OK)');
      } else {
        issueJoints.slice(0, 15).forEach(j => {
          const badChecks = ((j.spec && j.spec.checks) || [])
            .filter(ch => ch.status !== 'OK')
            .map(ch => `${ch.name}: ${ch.actual} vs ${ch.limit}${ch.advice ? ` (${ch.advice})` : ''}`)
            .join('; ');
          lines.push(`• [${j.status}] ${j.id} (${j.code} ×${j.count}) ${j.title} @ ${j.sampleLocations} → ${badChecks || 'ควรตรวจสอบเพิ่มเติม'}`);
        });
      }
    }

    // Auto-fix proposals if available
    if (typeof rcAgentState !== 'undefined' && Array.isArray(rcAgentState.proposals) && rcAgentState.proposals.length > 0) {
      lines.push('');
      lines.push(`--- ข้อเสนอจาก RC Auto-Fix Agent (${rcAgentState.proposals.length} รายการ) ---`);
      rcAgentState.proposals.slice(0, 12).forEach(p => {
        lines.push(`• [${p.category}] ${p.targetLabel}: ${p.issue} → เสนอ: ${p.actionText}`);
      });
    }

    return lines.join('\n');
  }

  window.deepseekBuildModelContext = buildRcModelContext;

  // Safe Markdown -> HTML converter (HTML-escaped first to prevent XSS)
  function renderMarkdownSafe(mdText) {
    if (!mdText) return '';
    const codeBlocks = [];
    let text = String(mdText).replace(/\r\n/g, '\n');

    // Extract fenced code blocks before escaping
    text = text.replace(/```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g, (_, lang, code) => {
      const idx = codeBlocks.length;
      codeBlocks.push({ lang: lang || '', code });
      return `@@CODEBLOCK_${idx}@@`;
    });

    const lines = text.split('\n');
    const out = [];
    let inUl = false;
    let inOl = false;

    const closeLists = () => {
      if (inUl) { out.push('</ul>'); inUl = false; }
      if (inOl) { out.push('</ol>'); inOl = false; }
    };

    const formatInline = (raw) => {
      let s = escHtml(raw);
      s = s.replace(/`([^`]+)`/g, '<code class="px-1 py-0.5 rounded bg-slate-800 text-cyan-300 font-mono text-[11px]">$1</code>');
      s = s.replace(/\*\*([^*]+)\*\*/g, '<strong class="text-white font-bold">$1</strong>');
      s = s.replace(/\*([^*]+)\*/g, '<em class="italic text-slate-200">$1</em>');
      return s;
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      // Codeblock placeholder
      const cbMatch = trimmed.match(/^@@CODEBLOCK_(\d+)@@$/);
      if (cbMatch) {
        closeLists();
        const cb = codeBlocks[Number(cbMatch[1])];
        out.push(
          `<div class="my-2 rounded-lg overflow-hidden border border-slate-700 bg-slate-950">` +
          (cb.lang ? `<div class="px-2.5 py-1 text-[10px] font-mono text-slate-400 bg-slate-900 border-b border-slate-800">${escHtml(cb.lang)}</div>` : '') +
          `<pre class="p-2.5 overflow-x-auto text-[11px] font-mono text-emerald-300 leading-relaxed"><code>${escHtml(cb.code.replace(/\n$/, ''))}</code></pre></div>`
        );
        continue;
      }

      // Markdown table detection
      if (trimmed.startsWith('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])) {
        closeLists();
        const parseRow = (rowStr) => rowStr.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
        const headers = parseRow(line);
        i += 2; // skip separator
        const rows = [];
        while (i < lines.length && lines[i].trim().startsWith('|')) {
          rows.push(parseRow(lines[i]));
          i++;
        }
        i--;
        out.push(
          `<div class="my-2 overflow-x-auto rounded-lg border border-slate-700">` +
          `<table class="w-full text-[11px] border-collapse">` +
          `<thead><tr class="bg-slate-800 text-cyan-300">${headers.map(h => `<th class="px-2 py-1.5 text-left font-bold border-b border-slate-700">${formatInline(h)}</th>`).join('')}</tr></thead>` +
          `<tbody>${rows.map((r, ri) => `<tr class="${ri % 2 === 0 ? 'bg-slate-900/70' : 'bg-slate-950/70'} border-b border-slate-800/80">${r.map(c => `<td class="px-2 py-1.5 text-slate-200 align-top">${formatInline(c)}</td>`).join('')}</tr>`).join('')}</tbody>` +
          `</table></div>`
        );
        continue;
      }

      if (!trimmed) {
        closeLists();
        out.push('<div class="h-1.5"></div>');
        continue;
      }

      if (/^---+$/.test(trimmed)) {
        closeLists();
        out.push('<hr class="border-slate-700/80 my-2" />');
        continue;
      }

      const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (hMatch) {
        closeLists();
        const lvl = hMatch[1].length;
        const cls = lvl === 1 ? 'text-sm font-black text-cyan-300 mt-2.5 mb-1'
          : (lvl === 2 ? 'text-xs font-black text-amber-300 mt-2 mb-1' : 'text-xs font-bold text-sky-300 mt-1.5 mb-0.5');
        out.push(`<div class="${cls}">${formatInline(hMatch[2])}</div>`);
        continue;
      }

      const ulMatch = trimmed.match(/^[-*•]\s+(.+)$/);
      if (ulMatch) {
        if (inOl) { out.push('</ol>'); inOl = false; }
        if (!inUl) { out.push('<ul class="list-disc pl-4 space-y-0.5 my-1 text-slate-200">'); inUl = true; }
        out.push(`<li class="leading-relaxed">${formatInline(ulMatch[1])}</li>`);
        continue;
      }

      const olMatch = trimmed.match(/^\d+[.)]\s+(.+)$/);
      if (olMatch) {
        if (inUl) { out.push('</ul>'); inUl = false; }
        if (!inOl) { out.push('<ol class="list-decimal pl-4 space-y-0.5 my-1 text-slate-200">'); inOl = true; }
        out.push(`<li class="leading-relaxed">${formatInline(olMatch[1])}</li>`);
        continue;
      }

      closeLists();
      out.push(`<p class="leading-relaxed text-slate-200">${formatInline(trimmed)}</p>`);
    }

    closeLists();
    return out.join('');
  }

  function diagnoseApiError(err, status, bodyText) {
    if (err && err.name === 'AbortError') {
      return '⏹ หยุดการสร้างคำตอบแล้ว';
    }
    if (status === 401) {
      return '❌ API Key ไม่ถูกต้องหรือหมดอายุ (HTTP 401) — กรุณาตรวจสอบ DeepSeek API Key ในแถบตั้งค่า';
    }
    if (status === 402) {
      return '❌ ยอดเครดิต DeepSeek ไม่เพียงพอ (HTTP 402 Insufficient Balance) — กรุณาเติมเครดิตในบัญชี DeepSeek Platform';
    }
    if (status === 404) {
      return `❌ ไม่พบ Endpoint หรือโมเดล "${deepseekState.model}" (HTTP 404) — ตรวจสอบ Base URL (${deepseekState.baseUrl}) และชื่อโมเดล`;
    }
    if (status === 429) {
      return '⏳ ส่งคำขอถี่เกินกำหนด (HTTP 429 Rate Limit) — กรุณารอสักครู่แล้วลองใหม่อีกครั้ง';
    }
    if (status >= 400) {
      let detail = '';
      try {
        const j = JSON.parse(bodyText || '{}');
        detail = (j.error && j.error.message) ? j.error.message : bodyText;
      } catch (_) {
        detail = bodyText || '';
      }
      return `❌ DeepSeek API ตอบกลับข้อผิดพลาด (HTTP ${status}): ${String(detail).slice(0, 260)}`;
    }
    const msg = err && err.message ? err.message : String(err || 'Unknown error');
    if (/Failed to fetch|NetworkError|Load failed|CORS/i.test(msg)) {
      return (
        `❌ ไม่สามารถเชื่อมต่อ ${resolveChatEndpoint(deepseekState.baseUrl)} ได้ (${msg})\n\n` +
        `แนวทางแก้ไข:\n` +
        `1. ตรวจสอบการเชื่อมต่ออินเทอร์เน็ตและ Base URL\n` +
        `2. หากเบราว์เซอร์ติด CORS หรือต้องการเก็บคีย์บนเครื่อง ให้รันสคริปต์ Local Proxy:\n` +
        `\`\`\`bash\nexport DEEPSEEK_API_KEY="sk-..."\npython3 tools/deepseek_proxy.py\n\`\`\`\n` +
        `แล้วกดปุ่ม **"ใช้ Local Proxy"** เพื่อชี้ Base URL ไปที่ \`http://127.0.0.1:8787\``
      );
    }
    return `❌ เกิดข้อผิดพลาด: ${msg}`;
  }

  // Core DeepSeek Chat Completions call (supports SSE streaming & JSON)
  async function callDeepSeekAPI(apiMessages, { onDelta, stream, maxTokens } = {}) {
    const endpoint = resolveChatEndpoint(deepseekState.baseUrl);
    const useStream = typeof stream === 'boolean' ? stream : deepseekState.stream;
    const headers = { 'Content-Type': 'application/json' };
    if (deepseekState.apiKey) {
      headers['Authorization'] = `Bearer ${deepseekState.apiKey}`;
    }

    const payload = {
      model: deepseekState.model || DEFAULT_MODEL,
      messages: apiMessages,
      stream: useStream
    };
    if (!/reasoner/i.test(payload.model)) {
      payload.temperature = deepseekState.temperature;
    }
    if (maxTokens) payload.max_tokens = maxTokens;

    const controller = new AbortController();
    deepseekState.abortController = controller;

    let res;
    try {
      res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal
      });
    } catch (err) {
      throw new Error(diagnoseApiError(err, 0, ''));
    }

    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(diagnoseApiError(null, res.status, txt));
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();

    // Non-streaming JSON response (or proxy returning JSON)
    if (!useStream || !res.body || contentType.includes('application/json')) {
      const data = await res.json();
      const choice = data && data.choices && data.choices[0];
      const content = (choice && choice.message && choice.message.content) || '';
      const reasoning = (choice && choice.message && choice.message.reasoning_content) || '';
      if (onDelta) onDelta({ content, reasoning, done: true });
      return { content, reasoning, usage: data.usage || null, model: data.model || payload.model };
    }

    // SSE Streaming parser
    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let fullContent = '';
    let fullReasoning = '';
    let usage = null;
    let respModel = payload.model;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split('\n');
        buffer = parts.pop() || '';

        for (const rawLine of parts) {
          const line = rawLine.trim();
          if (!line || !line.startsWith('data:')) continue;
          const dataStr = line.slice(5).trim();
          if (dataStr === '[DONE]') continue;
          try {
            const parsed = JSON.parse(dataStr);
            if (parsed.model) respModel = parsed.model;
            if (parsed.usage) usage = parsed.usage;
            const delta = parsed.choices && parsed.choices[0] && parsed.choices[0].delta;
            if (delta) {
              if (typeof delta.reasoning_content === 'string') fullReasoning += delta.reasoning_content;
              if (typeof delta.content === 'string') fullContent += delta.content;
              if (onDelta) onDelta({ content: fullContent, reasoning: fullReasoning, done: false });
            }
          } catch (_) {
            // Ignore partial/keep-alive lines
          }
        }
      }
    } catch (err) {
      if (err && err.name === 'AbortError') {
        return { content: fullContent || '⏹ หยุดการสร้างคำตอบแล้ว', reasoning: fullReasoning, usage, model: respModel, aborted: true };
      }
      throw new Error(diagnoseApiError(err, 0, ''));
    }

    if (onDelta) onDelta({ content: fullContent, reasoning: fullReasoning, done: true });
    return { content: fullContent, reasoning: fullReasoning, usage, model: respModel };
  }

  function syncSettingsFromDom() {
    const keyEl = document.getElementById('ds-api-key-input');
    const urlEl = document.getElementById('ds-base-url-input');
    const modSelEl = document.getElementById('ds-model-select');
    const modCustEl = document.getElementById('ds-model-custom');
    const streamEl = document.getElementById('ds-stream-toggle');
    const ctxEl = document.getElementById('ds-ctx-toggle');

    const modelVal = modSelEl
      ? (modSelEl.value === '__custom__' ? ((modCustEl && modCustEl.value.trim()) || DEFAULT_MODEL) : modSelEl.value)
      : deepseekState.model;

    saveDeepSeekSettings({
      apiKey: keyEl ? keyEl.value : deepseekState.apiKey,
      baseUrl: urlEl ? urlEl.value : deepseekState.baseUrl,
      model: modelVal,
      stream: streamEl ? streamEl.checked : deepseekState.stream,
      attachContext: ctxEl ? ctxEl.checked : deepseekState.attachContext
    });
  }

  window.deepseekSyncSettings = function () {
    syncSettingsFromDom();
    const modSelEl = document.getElementById('ds-model-select');
    const modCustWrap = document.getElementById('ds-model-custom-wrap');
    if (modSelEl && modCustWrap) {
      modCustWrap.classList.toggle('hidden', modSelEl.value !== '__custom__');
    }
    const badge = document.getElementById('ds-header-model-pill');
    if (badge) badge.innerText = deepseekState.model;
  };

  window.deepseekUseLocalProxy = function () {
    saveDeepSeekSettings({ baseUrl: 'http://127.0.0.1:8787' });
    deepseekState.testStatus = { ok: true, text: 'ตั้ง Base URL เป็น Local Proxy (http://127.0.0.1:8787) แล้ว — รัน python3 tools/deepseek_proxy.py เพื่อใช้งาน' };
    renderDeepSeekModal();
  };

  window.deepseekUseOfficialApi = function () {
    saveDeepSeekSettings({ baseUrl: DEFAULT_BASE_URL });
    deepseekState.testStatus = { ok: true, text: `รีเซ็ต Base URL เป็น ${DEFAULT_BASE_URL} แล้ว` };
    renderDeepSeekModal();
  };

  window.deepseekClearKey = function () {
    saveDeepSeekSettings({ apiKey: '' });
    deepseekState.testStatus = { ok: true, text: 'ล้าง API Key ออกจากเบราว์เซอร์เรียบร้อยแล้ว' };
    renderDeepSeekModal();
  };

  window.deepseekToggleKeyVisibility = function () {
    const inp = document.getElementById('ds-api-key-input');
    const btn = document.getElementById('ds-key-eye-btn');
    if (!inp) return;
    const isPw = inp.type === 'password';
    inp.type = isPw ? 'text' : 'password';
    if (btn) btn.innerText = isPw ? '🙈' : '👁️';
  };

  window.deepseekToggleSettings = function () {
    syncSettingsFromDom();
    deepseekState.showSettings = !deepseekState.showSettings;
    renderDeepSeekModal();
  };

  window.deepseekToggleContextPreview = function () {
    syncSettingsFromDom();
    deepseekState.showContextPreview = !deepseekState.showContextPreview;
    renderDeepSeekModal();
  };

  window.deepseekClearChat = function () {
    if (deepseekState.isLoading && deepseekState.abortController) {
      deepseekState.abortController.abort();
    }
    deepseekState.messages = [];
    deepseekState.isLoading = false;
    renderDeepSeekModal();
  };

  window.deepseekStopGeneration = function () {
    if (deepseekState.abortController) {
      deepseekState.abortController.abort();
      deepseekState.abortController = null;
    }
  };

  window.deepseekCopyMessage = function (idx) {
    const m = deepseekState.messages[idx];
    if (!m || !m.content) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(m.content).then(() => {
        const btn = document.getElementById(`ds-copy-btn-${idx}`);
        if (btn) {
          const orig = btn.innerText;
          btn.innerText = '✓ คัดลอกแล้ว';
          setTimeout(() => { btn.innerText = orig; }, 1500);
        }
      });
    }
  };

  window.deepseekTestConnection = async function () {
    syncSettingsFromDom();
    if (!deepseekState.apiKey && !isLocalProxyUrl(deepseekState.baseUrl)) {
      deepseekState.testStatus = { ok: false, text: 'กรุณากรอก DeepSeek API Key ก่อนทดสอบ (หรือชี้ไปยัง Local Proxy)' };
      renderDeepSeekModal();
      return;
    }
    deepseekState.testStatus = { ok: true, text: `กำลังทดสอบเชื่อมต่อ ${deepseekState.model} ...` };
    renderDeepSeekModal();
    const t0 = performance.now();
    try {
      const res = await callDeepSeekAPI(
        [{ role: 'user', content: 'ตอบสั้นๆ เพียงคำว่า: OK (พร้อมใช้งาน)' }],
        { stream: false, maxTokens: 32 }
      );
      const ms = Math.round(performance.now() - t0);
      deepseekState.testStatus = {
        ok: true,
        text: `✓ เชื่อมต่อสำเร็จ (${res.model} • ${ms} ms): "${(res.content || 'OK').trim().slice(0, 80)}"`
      };
    } catch (err) {
      deepseekState.testStatus = { ok: false, text: err.message || String(err) };
    } finally {
      deepseekState.abortController = null;
      renderDeepSeekModal();
    }
  };

  window.deepseekRunPreset = function (presetId) {
    const preset = QUICK_PROMPTS.find(p => p.id === presetId);
    if (!preset) return;
    window.deepseekSendMessage(preset.prompt);
  };

  window.deepseekSendMessage = async function (overrideText) {
    if (deepseekState.isLoading) return;
    syncSettingsFromDom();

    const inputEl = document.getElementById('ds-chat-input');
    const text = (typeof overrideText === 'string' ? overrideText : (inputEl ? inputEl.value : '')).trim();
    if (!text) return;

    if (!deepseekState.apiKey && !isLocalProxyUrl(deepseekState.baseUrl)) {
      deepseekState.showSettings = true;
      deepseekState.testStatus = {
        ok: false,
        text: 'กรุณากรอก DeepSeek API Key ในแถบตั้งค่าก่อนส่งคำถาม (เก็บไว้ในเบราว์เซอร์ของคุณเท่านั้น)'
      };
      renderDeepSeekModal();
      const keyEl = document.getElementById('ds-api-key-input');
      if (keyEl) keyEl.focus();
      return;
    }

    if (inputEl && typeof overrideText !== 'string') inputEl.value = '';
    deepseekState.showSettings = false;
    deepseekState.testStatus = null;

    deepseekState.messages.push({
      role: 'user',
      content: text,
      time: formatTimeNow()
    });

    const assistantMsg = {
      role: 'assistant',
      content: '',
      reasoning: '',
      time: formatTimeNow(),
      model: deepseekState.model,
      streaming: true
    };
    deepseekState.messages.push(assistantMsg);
    const assistantIdx = deepseekState.messages.length - 1;
    deepseekState.isLoading = true;
    renderDeepSeekModal();
    scrollChatToBottom();

    // Build messages array for DeepSeek API
    const apiMessages = [{ role: 'system', content: SYSTEM_PROMPT }];
    if (deepseekState.attachContext) {
      apiMessages.push({
        role: 'system',
        content: buildRcModelContext()
      });
    }
    // Keep last 12 turns for context window efficiency
    const history = deepseekState.messages.slice(0, assistantIdx).slice(-12);
    history.forEach(m => {
      if (!m.error && m.content) {
        apiMessages.push({ role: m.role, content: m.content });
      }
    });

    let lastPaint = 0;
    try {
      const result = await callDeepSeekAPI(apiMessages, {
        onDelta: ({ content, reasoning }) => {
          assistantMsg.content = content;
          assistantMsg.reasoning = reasoning;
          const now = performance.now();
          if (now - lastPaint > 60) {
            lastPaint = now;
            updateStreamingMessageDom(assistantIdx, assistantMsg);
          }
        }
      });
      assistantMsg.content = result.content || '(ไม่มีข้อความตอบกลับ)';
      assistantMsg.reasoning = result.reasoning || '';
      assistantMsg.model = result.model || deepseekState.model;
      assistantMsg.usage = result.usage || null;
      assistantMsg.streaming = false;
    } catch (err) {
      assistantMsg.content = err.message || String(err);
      assistantMsg.error = true;
      assistantMsg.streaming = false;
    } finally {
      deepseekState.isLoading = false;
      deepseekState.abortController = null;
      renderDeepSeekModal();
      scrollChatToBottom();
    }
  };

  function updateStreamingMessageDom(idx, msg) {
    const bodyEl = document.getElementById(`ds-msg-body-${idx}`);
    if (bodyEl) {
      bodyEl.innerHTML = renderMarkdownSafe(msg.content || '⏳ กำลังคิดและวิเคราะห์โครงสร้าง...');
    }
    const reasonEl = document.getElementById(`ds-msg-reason-${idx}`);
    if (reasonEl && msg.reasoning) {
      reasonEl.classList.remove('hidden');
      const pre = reasonEl.querySelector('pre');
      if (pre) pre.textContent = msg.reasoning;
    }
    scrollChatToBottom();
  }

  function scrollChatToBottom() {
    const box = document.getElementById('ds-chat-scroll');
    if (box) box.scrollTop = box.scrollHeight;
  }

  window.deepseekHandleKeydown = function (e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      window.deepseekSendMessage();
    }
  };

  // Shared top switcher helper for RC Design Agent / DeepSeek AI / Google Sync
  window.buildAiModalSwitcherHtml = function (activeTab) {
    const tabCls = (key) => activeTab === key
      ? 'bg-cyan-500 text-slate-950 font-black shadow'
      : 'bg-slate-800/80 hover:bg-slate-700 text-slate-200 font-bold border border-slate-700';
    return `
      <div class="flex items-center gap-1.5 flex-wrap">
        <button type="button" onclick="openRcDesignAgentModal(false)" class="px-3 py-1.5 rounded-lg text-xs transition ${tabCls('agent')}">🛠️ Auto-Fix Agent</button>
        <button type="button" onclick="openDeepSeekModal()" class="px-3 py-1.5 rounded-lg text-xs transition flex items-center gap-1 ${tabCls('deepseek')}">✨ DeepSeek AI <span class="text-[9.5px] font-mono opacity-80">(${escHtml(deepseekState.model)})</span></button>
        <button type="button" onclick="openGoogleSyncBridgeModal()" class="px-3 py-1.5 rounded-lg text-xs transition ${tabCls('google')}">☁️ Google Sync</button>
      </div>`;
  };

  function openDeepSeekModal() {
    const modal = document.getElementById('report-modal');
    if (modal) modal.classList.remove('hidden');
    renderDeepSeekModal();
  }

  function renderDeepSeekModal() {
    const container = document.getElementById('report-content-body');
    if (!container) return;

    const boq = (() => { try { return calculateBOQ(); } catch (_) { return null; } })();
    const realJoints = (() => {
      try { return typeof scanModelJoints === 'function' ? scanModelJoints().filter(j => !j.isSample) : []; }
      catch (_) { return []; }
    })();
    const jointWarnFail = realJoints.filter(j => j.status === 'FAIL' || j.status === 'WARN').length;

    const ready = Boolean(deepseekState.apiKey || isLocalProxyUrl(deepseekState.baseUrl));
    const isPresetModel = PRESET_MODELS.some(m => m.id === deepseekState.model);
    const contextText = deepseekState.showContextPreview ? buildRcModelContext() : '';

    const messagesHtml = deepseekState.messages.length === 0
      ? `<div class="py-6 text-center space-y-3">
          <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 text-xs font-bold">
            ✨ DeepSeek Structural AI พร้อมให้คำปรึกษา
          </div>
          <p class="text-xs text-slate-400 max-w-xl mx-auto leading-relaxed">
            เลือกปุ่มวิเคราะห์ด่วนด้านล่าง หรือพิมพ์คำถามเกี่ยวกับโครงสร้าง คสล., D/C, เหล็กเสริม, จุดต่อ, หรือ BOQ ของโมเดลปัจจุบันได้เลยครับ
          </p>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left pt-1">
            ${QUICK_PROMPTS.map(p => `
              <button type="button" onclick="deepseekRunPreset('${p.id}')" class="bg-slate-900 hover:bg-slate-800 border border-slate-700/90 hover:border-cyan-500/60 rounded-xl p-3 transition text-left group">
                <div class="font-bold text-xs text-white group-hover:text-cyan-300 transition">${p.icon} ${p.title}</div>
                <div class="text-[11px] text-slate-400 mt-0.5 leading-snug">${p.desc}</div>
              </button>
            `).join('')}
          </div>
        </div>`
      : deepseekState.messages.map((m, idx) => {
          if (m.role === 'user') {
            return `
              <div class="flex justify-end">
                <div class="max-w-[85%] bg-sky-600/25 border border-sky-500/40 rounded-2xl rounded-tr-sm px-3.5 py-2.5 text-xs text-slate-100 space-y-1">
                  <div class="flex items-center justify-between gap-3 text-[10px] text-sky-300 font-mono">
                    <span>👷 วิศวกร (คุณ)</span>
                    <span>${escHtml(m.time || '')}</span>
                  </div>
                  <div class="whitespace-pre-wrap leading-relaxed">${escHtml(m.content)}</div>
                </div>
              </div>`;
          }
          const usageTxt = m.usage && m.usage.total_tokens
            ? ` • ${m.usage.total_tokens.toLocaleString()} tokens`
            : '';
          return `
            <div class="flex justify-start">
              <div class="w-full max-w-[95%] ${m.error ? 'bg-rose-950/50 border-rose-500/50' : 'bg-slate-900 border-slate-700/80'} border rounded-2xl rounded-tl-sm px-4 py-3 text-xs space-y-2">
                <div class="flex items-center justify-between gap-2 border-b border-slate-800 pb-1.5">
                  <div class="flex items-center gap-2 font-mono text-[10px]">
                    <span class="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-bold">✨ DeepSeek</span>
                    <span class="text-slate-400">${escHtml(m.model || deepseekState.model)}${usageTxt}</span>
                    ${m.streaming ? '<span class="text-amber-300 animate-pulse">● กำลังพิมพ์...</span>' : ''}
                  </div>
                  <div class="flex items-center gap-2">
                    <span class="font-mono text-[10px] text-slate-500">${escHtml(m.time || '')}</span>
                    ${!m.streaming ? `<button id="ds-copy-btn-${idx}" type="button" onclick="deepseekCopyMessage(${idx})" class="text-[10px] px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition">📋 คัดลอก</button>` : ''}
                  </div>
                </div>
                <details id="ds-msg-reason-${idx}" class="${m.reasoning ? '' : 'hidden'} bg-slate-950/80 border border-slate-800 rounded-lg px-2.5 py-1.5 text-[11px]">
                  <summary class="cursor-pointer text-amber-300 font-bold select-none">🧠 กระบวนการคิด (Reasoning)</summary>
                  <pre class="mt-1.5 whitespace-pre-wrap font-mono text-[10.5px] text-slate-400 leading-relaxed">${escHtml(m.reasoning || '')}</pre>
                </details>
                <div id="ds-msg-body-${idx}" class="space-y-1.5 text-xs">
                  ${m.content ? renderMarkdownSafe(m.content) : '<span class="text-slate-400 animate-pulse">⏳ กำลังวิเคราะห์ข้อมูลโครงสร้าง...</span>'}
                </div>
              </div>
            </div>`;
        }).join('');

    container.innerHTML = `
      <div class="bg-slate-950 text-slate-100 rounded-2xl shadow-2xl border border-slate-800 p-4 sm:p-5 space-y-3.5">
        <!-- Header & Tab Switcher -->
        <div class="flex items-center justify-between border-b border-slate-800 pb-3 flex-wrap gap-2">
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <span class="bg-gradient-to-r from-cyan-400 to-sky-400 text-slate-950 px-2.5 py-0.5 rounded font-black text-xs">DEEPSEEK AI</span>
              <span class="font-bold text-sm sm:text-base">ผู้ช่วยวิศวกรโครงสร้าง AI</span>
              <span id="ds-header-model-pill" class="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${ready ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'}">
                ${ready ? `● ${escHtml(deepseekState.model)}` : '● ยังไม่ตั้งค่า API Key'}
              </span>
            </div>
            <p class="text-[11px] text-slate-400 mt-1">เชื่อมต่อ DeepSeek API (<code class="text-cyan-300">deepseek-flash</code> / V4.1-Flash-1214) พร้อมแนบข้อมูล D/C, BOQ และจุดต่อจากผังปัจจุบันอัตโนมัติ</p>
          </div>
          ${window.buildAiModalSwitcherHtml('deepseek')}
        </div>

        <!-- Settings Bar (Collapsible) -->
        <div class="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
          <div class="px-3.5 py-2 flex items-center justify-between gap-2 flex-wrap bg-slate-900/90">
            <button type="button" onclick="deepseekToggleSettings()" class="text-xs font-bold text-slate-200 hover:text-cyan-300 flex items-center gap-1.5 transition">
              <span>⚙️ ตั้งค่าการเชื่อมต่อ DeepSeek API</span>
              <span class="text-[10px] text-slate-400">${deepseekState.showSettings ? '▲ ซ่อน' : '▼ แสดง'}</span>
            </button>
            <div class="flex items-center gap-2 flex-wrap text-[11px]">
              <label class="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                <input id="ds-ctx-toggle" type="checkbox" ${deepseekState.attachContext ? 'checked' : ''} onchange="deepseekSyncSettings()" class="rounded text-cyan-500" />
                <span>แนบข้อมูลโมเดลปัจจุบัน</span>
              </label>
              <button type="button" onclick="deepseekToggleContextPreview()" class="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 font-bold text-[10.5px] transition">
                ${deepseekState.showContextPreview ? 'ซ่อนข้อมูลโมเดล' : '👁️ ดูข้อมูลที่แนบ'}
              </button>
              <button type="button" onclick="deepseekTestConnection()" class="px-2.5 py-0.5 rounded bg-emerald-600/25 hover:bg-emerald-600/40 text-emerald-300 border border-emerald-500/40 font-bold text-[10.5px] transition">🧪 ทดสอบเชื่อมต่อ</button>
            </div>
          </div>

          ${deepseekState.showSettings ? `
            <div class="p-3.5 border-t border-slate-800 space-y-2.5 text-xs bg-slate-950/60">
              <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                <div>
                  <label class="block text-[10.5px] font-bold text-slate-400 mb-1">DeepSeek API Key (เก็บในเบราว์เซอร์ของคุณเท่านั้น)</label>
                  <div class="flex gap-1">
                    <input id="ds-api-key-input" type="password" value="${escHtml(deepseekState.apiKey)}" oninput="deepseekSyncSettings()" placeholder="sk-xxxxxxxxxxxxxxxxxxxxxxxx" autocomplete="off" class="flex-1 bg-slate-900 border border-slate-700 focus:border-cyan-500 rounded-lg px-2.5 py-1.5 font-mono text-[11px] text-white focus:outline-none" />
                    <button id="ds-key-eye-btn" type="button" onclick="deepseekToggleKeyVisibility()" class="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs" title="แสดง/ซ่อนคีย์">👁️</button>
                    <button type="button" onclick="deepseekClearKey()" class="px-2 py-1 rounded-lg bg-rose-950/60 hover:bg-rose-900/60 border border-rose-700/50 text-rose-300 text-[10.5px] font-bold" title="ล้างคีย์">ล้าง</button>
                  </div>
                </div>
                <div>
                  <label class="block text-[10.5px] font-bold text-slate-400 mb-1">โมเดล DeepSeek (Model ID)</label>
                  <div class="flex gap-1.5">
                    <select id="ds-model-select" onchange="deepseekSyncSettings()" class="flex-1 bg-slate-900 border border-slate-700 focus:border-cyan-500 rounded-lg px-2.5 py-1.5 font-mono text-[11px] text-cyan-300 font-bold focus:outline-none">
                      ${PRESET_MODELS.map(m => `<option value="${m.id}" ${deepseekState.model === m.id ? 'selected' : ''}>${m.label}</option>`).join('')}
                      <option value="__custom__" ${!isPresetModel ? 'selected' : ''}>กำหนดชื่อโมเดลเอง...</option>
                    </select>
                  </div>
                  <div id="ds-model-custom-wrap" class="${isPresetModel ? 'hidden' : ''} mt-1.5">
                    <input id="ds-model-custom" type="text" value="${!isPresetModel ? escHtml(deepseekState.model) : ''}" oninput="deepseekSyncSettings()" placeholder="ระบุชื่อโมเดล เช่น deepseek-flash" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 font-mono text-[11px] text-white" />
                  </div>
                </div>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5 items-end">
                <div class="md:col-span-2">
                  <label class="block text-[10.5px] font-bold text-slate-400 mb-1">API Base URL (ยิงตรงหรือผ่าน Python Proxy)</label>
                  <div class="flex gap-1 flex-wrap sm:flex-nowrap">
                    <input id="ds-base-url-input" type="url" value="${escHtml(deepseekState.baseUrl)}" oninput="deepseekSyncSettings()" placeholder="https://api.deepseek.com" class="flex-1 bg-slate-900 border border-slate-700 focus:border-cyan-500 rounded-lg px-2.5 py-1.5 font-mono text-[11px] text-white focus:outline-none" />
                    <button type="button" onclick="deepseekUseOfficialApi()" class="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] font-bold text-slate-200 whitespace-nowrap">DeepSeek ตรง</button>
                    <button type="button" onclick="deepseekUseLocalProxy()" class="px-2 py-1 rounded-lg bg-indigo-900/50 hover:bg-indigo-800/60 border border-indigo-500/40 text-[10px] font-bold text-indigo-200 whitespace-nowrap" title="ใช้ร่วมกับ python3 tools/deepseek_proxy.py">Local Proxy</button>
                  </div>
                </div>
                <div class="flex items-center justify-between bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5">
                  <label class="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                    <input id="ds-stream-toggle" type="checkbox" ${deepseekState.stream ? 'checked' : ''} onchange="deepseekSyncSettings()" class="rounded text-cyan-500" />
                    <span>Streaming ตอบสดทีละคำ</span>
                  </label>
                </div>
              </div>

              <div class="text-[10.5px] text-slate-400 flex items-center justify-between flex-wrap gap-1 pt-0.5">
                <span>🔒 คีย์ถูกบันทึกเฉพาะใน <code class="text-slate-300">localStorage</code> ของอุปกรณ์นี้ ไม่มีการส่งไปยังเซิร์ฟเวอร์อื่นนอกจาก Base URL ที่คุณกำหนด</span>
              </div>
            </div>
          ` : ''}

          ${deepseekState.testStatus ? `
            <div class="px-3.5 py-2 border-t border-slate-800 text-[11px] font-mono whitespace-pre-wrap ${deepseekState.testStatus.ok ? 'bg-emerald-950/40 text-emerald-300' : 'bg-rose-950/50 text-rose-300'}">${escHtml(deepseekState.testStatus.text)}</div>
          ` : ''}
        </div>

        <!-- Live Model Context Summary Strip -->
        <div class="bg-slate-900/80 border border-slate-800 rounded-xl px-3.5 py-2 text-[11px] flex items-center justify-between flex-wrap gap-2">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="font-bold text-slate-300">📊 โมเดลปัจจุบัน:</span>
            <span class="font-mono text-white font-bold">${escHtml(typeof projectName !== 'undefined' ? projectName : '-')}</span>
            ${boq ? `
              <span class="px-1.5 py-0.5 rounded font-mono text-[10px] font-bold ${boq.maxDC > 1 ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'}">Max D/C: ${boq.maxDC.toFixed(2)}</span>
              <span class="font-mono text-slate-300">คอนกรีต ${boq.totalConc.toFixed(2)} ลบ.ม.</span>
              <span class="font-mono text-slate-300">เหล็ก ${Math.round(boq.rebarTotal).toLocaleString()} กก.</span>
            ` : ''}
            ${realJoints.length > 0 ? `<span class="px-1.5 py-0.5 rounded font-mono text-[10px] ${jointWarnFail > 0 ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'bg-sky-500/20 text-sky-300 border border-sky-500/40'}">จุดต่อ: ${realJoints.length} (เตือน/ไม่ผ่าน ${jointWarnFail})</span>` : ''}
          </div>
          ${deepseekState.messages.length > 0 ? `<button type="button" onclick="deepseekClearChat()" class="text-[10.5px] text-slate-400 hover:text-rose-300 font-bold transition">🗑️ ล้างประวัติแชท</button>` : ''}
        </div>

        ${deepseekState.showContextPreview ? `
          <div class="bg-slate-900 border border-sky-500/40 rounded-xl p-3 space-y-1">
            <div class="text-[10.5px] font-bold text-sky-300">📋 ข้อมูลโครงสร้างที่จะส่งให้ DeepSeek AI ประกอบการวิเคราะห์:</div>
            <pre class="max-h-44 overflow-y-auto text-[10.5px] font-mono text-slate-300 whitespace-pre-wrap leading-relaxed bg-slate-950 p-2.5 rounded-lg border border-slate-800">${escHtml(contextText)}</pre>
          </div>
        ` : ''}

        <!-- Chat Messages Area -->
        <div id="ds-chat-scroll" class="bg-slate-900/50 border border-slate-800 rounded-xl p-3 sm:p-4 min-h-[240px] max-h-[42vh] overflow-y-auto space-y-3">
          ${messagesHtml}
        </div>

        <!-- Quick Prompts Row (when chat already started) -->
        ${deepseekState.messages.length > 0 ? `
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="text-[10px] text-slate-400 font-bold">คำสั่งด่วน:</span>
            ${QUICK_PROMPTS.map(p => `
              <button type="button" onclick="deepseekRunPreset('${p.id}')" ${deepseekState.isLoading ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10.5px] text-slate-200 hover:text-cyan-300 font-bold transition disabled:opacity-40">${p.icon} ${p.title}</button>
            `).join('')}
          </div>
        ` : ''}

        <!-- Composer -->
        <div class="flex items-end gap-2">
          <textarea id="ds-chat-input" rows="2" onkeydown="deepseekHandleKeydown(event)" placeholder="ถามผู้ช่วยวิศวกร DeepSeek AI เช่น 'ช่วยเช็กคานที่ D/C เกิน 1.0 พร้อมวิธีปรับเหล็ก' หรือ 'สรุปปริมาณเหล็กสั่งซื้อ' (กด Enter เพื่อส่ง, Shift+Enter ขึ้นบรรทัดใหม่)" class="flex-1 bg-slate-900 border border-slate-700 focus:border-cyan-500 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none resize-none leading-relaxed"></textarea>
          ${deepseekState.isLoading
            ? `<button type="button" onclick="deepseekStopGeneration()" class="bg-rose-600 hover:bg-rose-500 text-white px-4 py-2.5 rounded-xl font-black text-xs shadow transition shrink-0">⏹ หยุด</button>`
            : `<button type="button" onclick="deepseekSendMessage()" class="bg-gradient-to-r from-cyan-400 to-sky-400 hover:from-cyan-300 hover:to-sky-300 text-slate-950 px-4 py-2.5 rounded-xl font-black text-xs shadow-lg transition shrink-0">ส่งคำถาม ↵</button>`
          }
        </div>
      </div>
    `;

    updateDeepSeekStatusBadges();
  }

  window.openDeepSeekModal = openDeepSeekModal;
  window.renderDeepSeekModal = renderDeepSeekModal;
  window.updateDeepSeekStatusBadges = updateDeepSeekStatusBadges;

  document.addEventListener('DOMContentLoaded', () => {
    updateDeepSeekStatusBadges();
  });
})();
