(() => {
  'use strict';

  const MODE_META = {
    'main-rise': { label: '主升二阶段连板龙', short: '主升二阶段', isMain: true },
    'main-wave2': { label: '龙头二波', short: '龙头二波', isMain: true },
    'main-cluster': { label: '抱团龙', short: '抱团龙', isMain: true },
    'aux-catchup': { label: '辅助 · 补涨/次主', short: '辅助补涨', isMain: false },
    'aux-etf': { label: '辅助 · ETF', short: '辅助ETF', isMain: false },
    'outside': { label: '模式外', short: '模式外', isMain: false },
    'pending': { label: '模式待核（未知）', short: '模式待核', isMain: false }
  };

  const VERDICT_META = {
    'supported': { label: '部分执行有依据（非全合规）', short: '部分有依据' },
    'deviation': { label: '偏离模式 / 执行失误', short: '偏离' },
    'pending': { label: '执行待核', short: '执行待核' },
    'auxiliary': { label: '辅助标的（ETF）', short: '辅助标的' }
  };

  const STATUS_META = {
    'closed': { label: '已平仓', missing: false },
    'closed-missing-fills': { label: '已清仓 · 缺卖出逐笔', missing: true },
    'open-missing-fills': { label: '期末持仓 · 缺加仓逐笔', missing: true },
    'snapshot-only': { label: '仅持仓快照 · 缺买入逐笔', missing: true }
  };

  const state = {
    data: null,
    rounds: [],
    filtered: [],
    allExpanded: false
  };

  const el = (id) => document.getElementById(id);

  function escapeHtml(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * 仅允许安全的站内相对路径并统一前置 "../"；
   * 拒绝绝对 URL、协议头（javascript:/data:/http:）、反斜杠、控制字符与 ".." 路径穿越。
   */
  function safeRelativeHref(raw) {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (/[\u0000-\u001f\u007f\\]/.test(trimmed)) return null;
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return null;
    if (trimmed.startsWith('//') || trimmed.startsWith('/')) return null;

    const hashIdx = trimmed.indexOf('#');
    const pathPart = hashIdx >= 0 ? trimmed.slice(0, hashIdx) : trimmed;
    const hashPart = hashIdx >= 0 ? trimmed.slice(hashIdx + 1) : '';
    if (!pathPart) return null;

    const segments = pathPart.split('/');
    for (const seg of segments) {
      if (!seg || seg === '.' || seg === '..') return null;
    }

    const encodedPath = segments.map((s) => encodeURIComponent(s)).join('/');
    if (!hashPart) return `../${encodedPath}`;
    if (!/^[A-Za-z0-9._:-]+$/.test(hashPart)) {
      return `../${encodedPath}#${encodeURIComponent(hashPart)}`;
    }
    return `../${encodedPath}#${hashPart}`;
  }

  function renderSourceLink(raw, labelText) {
    const href = safeRelativeHref(raw);
    const label = escapeHtml(labelText || raw);
    if (!href) {
      return `<span class="missing-cell">${label}（非站内相对路径）</span>`;
    }
    return `<a href="${escapeHtml(href)}">${label} ↗</a>`;
  }

  function fmtNum(n, digits = 2) {
    if (typeof n !== 'number' || !Number.isFinite(n)) return null;
    return n.toLocaleString('zh-CN', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    });
  }

  function fmtSignedNum(n, digits = 2) {
    if (typeof n !== 'number' || !Number.isFinite(n)) return null;
    const abs = fmtNum(Math.abs(n), digits);
    if (n > 0) return `+${abs}`;
    if (n < 0) return `−${abs}`;
    return abs;
  }

  function fmtPct(n, digits = 2) {
    if (typeof n !== 'number' || !Number.isFinite(n)) return '待核';
    const abs = Math.abs(n).toFixed(digits);
    if (n > 0) return `+${abs}%`;
    if (n < 0) return `−${abs}%`;
    return `${abs}%`;
  }

  function pnlClass(n) {
    if (typeof n !== 'number' || !Number.isFinite(n)) return 'is-flat';
    if (n > 0) return 'is-profit';
    if (n < 0) return 'is-loss';
    return 'is-flat';
  }

  function modeInfo(key) {
    return MODE_META[key] || { label: String(key || '未知'), short: String(key || '未知'), isMain: false };
  }

  function verdictInfo(key) {
    return VERDICT_META[key] || { label: String(key || '未知'), short: String(key || '未知') };
  }

  function statusInfo(key) {
    return STATUS_META[key] || { label: String(key || '未知状态'), missing: false };
  }

  function showLoadError(msg, detail) {
    const box = el('load-state');
    if (!box) return;
    box.hidden = false;
    box.classList.add('is-error');
    const extra = detail ? `<p><small>${escapeHtml(detail)}</small></p>` : '';
    box.innerHTML =
      `<p><strong>数据加载失败：</strong>${escapeHtml(msg)}</p>` +
      extra +
      `<p><small>提示：若直接通过 <code>file://</code> 打开页面，浏览器会阻止读取 <code>./data.json</code>，请通过本地 HTTP 服务或已发布站点访问。</small></p>` +
      `<button type="button" id="btn-retry">↻ 重新加载数据</button>`;
    const retry = el('btn-retry');
    if (retry) {
      retry.addEventListener('click', () => {
        box.classList.remove('is-error');
        box.innerHTML = '<p>正在重新加载全量交割审计数据（<code>./data.json</code>）…</p>';
        loadData();
      });
    }
  }

  function mergeAnnotations(data) {
    const annMap = data && typeof data.annotations === 'object' && !Array.isArray(data.annotations)
      ? data.annotations
      : null;
    const rawRounds = Array.isArray(data.rounds) ? data.rounds : [];
    return rawRounds.map((r) => {
      const merged = Object.assign({}, r);
      if (annMap && r.id && annMap[r.id] && typeof annMap[r.id] === 'object') {
        const ann = annMap[r.id];
        for (const k of ['mode', 'verdict', 'evidenceLevel', 'analysis', 'entry', 'exit', 'size', 'note']) {
          if (ann[k] !== undefined && ann[k] !== null && ann[k] !== '') {
            merged[k] = ann[k];
          }
        }
        if (Array.isArray(ann.evidence) && ann.evidence.length) {
          merged.evidence = ann.evidence;
        }
      }
      return merged;
    });
  }

  function renderHeaderAndKpis(data, rounds) {
    const fillsThrough = el('hdr-fills-through');
    const snapThrough = el('hdr-snapshot-through');
    if (fillsThrough && data.verifiedFillsThrough) fillsThrough.textContent = data.verifiedFillsThrough;
    if (snapThrough && data.snapshotThrough) snapThrough.textContent = data.snapshotThrough;

    const counts = data.counts || {};
    const stockRounds = rounds.filter((r) => r.instrument === 'stock');
    const mainCount = stockRounds.filter((r) => modeInfo(r.mode).isMain).length;
    const outsideCount = stockRounds.filter((r) => r.mode === 'outside').length;
    const pendingModeCount = stockRounds.filter((r) => r.mode === 'pending').length;

    const supportedCount = stockRounds.filter((r) => r.verdict === 'supported').length;
    const deviationCount = stockRounds.filter((r) => r.verdict === 'deviation').length;
    const pendingVerdictCount = stockRounds.filter((r) => r.verdict === 'pending').length;

    const missingCount = rounds.filter((r) => statusInfo(r.status).missing).length;
    const stockDenom = stockRounds.length || 1;
    const mainShare = ((mainCount / stockDenom) * 100).toFixed(1);

    const kpiStrip = el('kpi-strip');
    if (!kpiStrip) return;
    kpiStrip.innerHTML = [
      {
        primary: true,
        label: '全量归档轮次（4/20–12/18）',
        value: `${counts.rounds ?? rounds.length} 轮 / ${counts.fills ?? '—'} 笔`,
        sub: `个股 ${counts.stockRounds ?? stockRounds.length} 轮（含 4/20 前跨入 ${counts.carryIn ?? 0} 轮）· ETF ${counts.etfRounds ?? 0} 轮单列`
      },
      {
        primary: false,
        label: '个股三主模式意图（含未知分母）',
        value: `${mainCount} / ${stockRounds.length} (${mainShare}%)`,
        sub: `仅统计意图归属，非胜率/非合规 · 模式外 ${outsideCount} · 待核(未知) ${pendingModeCount}`
      },
      {
        primary: false,
        label: '个股执行判定（与盈亏独立）',
        value: `有据 ${supportedCount} · 偏离 ${deviationCount}`,
        sub: `“部分有依据”不等于全合规 · 执行待核 ${pendingVerdictCount} 轮保留在分母`
      },
      {
        primary: false,
        label: '已知缺口与截点状态',
        value: `${missingCount} 轮待补逐笔`,
        sub: `12/11 已补 2 笔。12/18 首开清仓、浙大持仓待补逐笔。`
      }
    ].map((c) => `
      <article class="kpi-card${c.primary ? ' is-primary' : ''}">
        <div class="kpi-label">${escapeHtml(c.label)}</div>
        <div class="kpi-value">${escapeHtml(c.value)}</div>
        <div class="kpi-sub">${escapeHtml(c.sub)}</div>
      </article>
    `).join('');
  }

  function jumpToRoundByKey(codeDateKey) {
    const [code, start] = String(codeDateKey || '').split('|');
    if (!code) return;
    resetFilters();
    const target = state.rounds.find((r) => r.code === code && (!start || r.start === start));
    if (!target || !target.id) return;
    const node = document.getElementById(target.id);
    if (!node) return;
    node.open = true;
    node.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const sum = node.querySelector(':scope > summary');
    if (sum) sum.focus({ preventScroll: true });
  }

  function renderConclusions(data) {
    const sec = el('conclusions-section');
    const container = el('conclusions-list');
    if (!sec || !container) return;
    const raw = data.conclusions;
    if (!raw || (Array.isArray(raw) && raw.length === 0)) {
      sec.hidden = true;
      return;
    }

    // 支持数组格式与 {headline, summary, items, criteria, methodology} 对象格式
    if (Array.isArray(raw)) {
      sec.hidden = false;
      container.className = 'conclusions-grid';
      container.innerHTML = raw.map((item, idx) => {
        if (typeof item === 'string') {
          return `<article class="conclusion-card"><h3>结论 ${idx + 1}</h3><p>${escapeHtml(item)}</p></article>`;
        }
        const title = item.title || item.heading || `结论 ${idx + 1}`;
        const body = item.body || item.text || item.summary || item.detail || '';
        const caveat = item.caveat || item.scope || '';
        return `
          <article class="conclusion-card">
            <h3>${escapeHtml(title)}</h3>
            <p>${escapeHtml(body)}</p>
            ${caveat ? `<p><small>边界：${escapeHtml(caveat)}</small></p>` : ''}
          </article>
        `;
      }).join('');
      return;
    }

    if (typeof raw !== 'object') {
      sec.hidden = true;
      return;
    }

    const items = Array.isArray(raw.items) ? raw.items : [];
    const criteria = Array.isArray(raw.criteria) ? raw.criteria : [];
    if (!raw.headline && !raw.summary && items.length === 0 && criteria.length === 0) {
      sec.hidden = true;
      return;
    }

    sec.hidden = false;
    container.className = '';
    const roundByKey = new Map();
    for (const r of state.rounds) {
      roundByKey.set(`${r.code}|${r.start}`, r);
    }

    const parts = [];
    if (raw.headline || raw.summary) {
      parts.push(`
        <div class="conclusions-head-box">
          ${raw.headline ? `<h3>${escapeHtml(raw.headline)}</h3>` : ''}
          ${raw.summary ? `<p>${escapeHtml(raw.summary)}</p>` : ''}
        </div>
      `);
    }

    if (items.length > 0) {
      parts.push('<div class="conclusions-grid">' + items.map((it, idx) => {
        const jumps = Array.isArray(it.roundKeys) && it.roundKeys.length > 0
          ? '<div class="round-jump-row">' + it.roundKeys.map((k) => {
              const matched = roundByKey.get(k);
              const [c, d] = String(k).split('|');
              const label = matched ? `${matched.name} (${(d || '').slice(5)})` : k;
              return `<button type="button" class="round-jump-btn" data-round-key="${escapeHtml(k)}">↳ ${escapeHtml(label)}</button>`;
            }).join('') + '</div>'
          : '';
        return `
          <article class="conclusion-card">
            <h3>${escapeHtml(it.title || `结论 ${idx + 1}`)}</h3>
            ${it.core ? `<div class="conclusion-core">${escapeHtml(it.core)}</div>` : ''}
            ${it.detail ? `<p>${escapeHtml(it.detail)}</p>` : ''}
            ${it.action ? `<div class="conclusion-action"><strong>后续动作：</strong>${escapeHtml(it.action)}</div>` : ''}
            ${jumps}
          </article>
        `;
      }).join('') + '</div>');
    }

    if (criteria.length > 0) {
      parts.push('<div class="criteria-grid">' + criteria.map((cr) => {
        const mCls = MODE_META[cr.mode] ? `tag-mode-${cr.mode}` : 'tag-mode-pending';
        const modeCn = modeInfo(cr.mode).label;
        return `
          <article class="criteria-card">
            <span class="tag ${mCls}">${escapeHtml(modeCn)}</span>
            <h4>${escapeHtml(cr.name || modeCn)}</h4>
            <p>${escapeHtml(cr.check || '')}</p>
          </article>
        `;
      }).join('') + '</div>');
    }

    container.innerHTML = parts.join('');
    container.querySelectorAll('.round-jump-btn').forEach((btn) => {
      btn.addEventListener('click', () => jumpToRoundByKey(btn.getAttribute('data-round-key')));
    });
  }

  function renderStackedBar(label, total, segments, metaText) {
    const denom = total > 0 ? total : 1;
    const segHtml = segments
      .filter((s) => s.count > 0)
      .map((s) => {
        const pct = (s.count / denom) * 100;
        const tip = `${s.name}：${s.count} 轮（${pct.toFixed(1)}%）`;
        return `<span class="bar-seg ${s.cls}" style="width:${pct.toFixed(2)}%" title="${escapeHtml(tip)}" aria-label="${escapeHtml(tip)}"></span>`;
      }).join('');
    return `
      <div class="bar-row">
        <span class="bar-label">${escapeHtml(label)}</span>
        <div class="bar-track" role="img" aria-label="${escapeHtml(label)} 共 ${total} 轮：${escapeHtml(segments.filter(s => s.count > 0).map(s => `${s.name}${s.count}`).join('，'))}">
          ${segHtml}
        </div>
        <span class="bar-meta">${escapeHtml(metaText)}</span>
      </div>
    `;
  }

  function renderPhases(data) {
    const phases = Array.isArray(data.phases) ? data.phases : [];
    const tbody = el('phases-tbody');
    const chartMode = el('chart-mode-dist');
    const chartVerdict = el('chart-verdict-dist');
    if (!tbody || !chartMode || !chartVerdict) return;

    if (phases.length === 0) {
      tbody.innerHTML = '<tr><td colspan="15">暂无阶段统计数据。</td></tr>';
      return;
    }

    const tot = {
      rounds: 0, fills: 0, rise: 0, wave2: 0, cluster: 0,
      docMain: 0, aux: 0, outside: 0, pendingMode: 0,
      supported: 0, deviation: 0, pendingDec: 0
    };

    const modeBars = [];
    const verdictBars = [];
    const rowsHtml = phases.map((p) => {
      const m = p.modes || {};
      const dec = p.decisions || {};
      const r = Number(p.rounds) || 0;
      const rise = Number(m['main-rise']) || 0;
      const wave2 = Number(m['main-wave2']) || 0;
      const cluster = Number(m['main-cluster']) || 0;
      const aux = Number(m['aux-catchup']) || 0;
      const outside = Number(m['outside']) || 0;
      const pendingMode = Number(m['pending']) || 0;
      const docMain = typeof p.documentedMain === 'number' ? p.documentedMain : (rise + wave2 + cluster);
      const docPct = typeof p.documentedMainPct === 'number'
        ? p.documentedMainPct
        : (r > 0 ? (docMain / r) * 100 : 0);

      const sup = Number(dec.supported) || 0;
      const dev = Number(dec.deviation) || 0;
      const pDec = Number(dec.pending) || 0;

      tot.rounds += r;
      tot.fills += Number(p.fills) || 0;
      tot.rise += rise;
      tot.wave2 += wave2;
      tot.cluster += cluster;
      tot.docMain += docMain;
      tot.aux += aux;
      tot.outside += outside;
      tot.pendingMode += pendingMode;
      tot.supported += sup;
      tot.deviation += dev;
      tot.pendingDec += pDec;

      modeBars.push(renderStackedBar(
        p.label,
        r,
        [
          { name: '主升二阶段', count: rise, cls: 'sw-main-rise' },
          { name: '龙头二波', count: wave2, cls: 'sw-main-wave2' },
          { name: '抱团龙', count: cluster, cls: 'sw-main-cluster' },
          { name: '辅助补涨', count: aux, cls: 'sw-aux' },
          { name: '模式外', count: outside, cls: 'sw-outside' },
          { name: '待核(未知)', count: pendingMode, cls: 'sw-pending' }
        ],
        `三主 ${docMain}/${r} (${docPct.toFixed(1)}%)`
      ));

      verdictBars.push(renderStackedBar(
        p.label,
        r,
        [
          { name: '部分有依据', count: sup, cls: 'sw-supported' },
          { name: '偏离', count: dev, cls: 'sw-deviation' },
          { name: '执行待核', count: pDec, cls: 'sw-pending' }
        ],
        `有据${sup} / 偏${dev} / 待${pDec}`
      ));

      const avgBuy = typeof p.avgBuyStocks === 'number' ? p.avgBuyStocks.toFixed(2) : '—';
      const maxBuy = p.maxBuyStocks ?? '—';

      return `
        <tr>
          <td><strong>${escapeHtml(p.label)}</strong></td>
          <td class="num"><strong>${r}</strong></td>
          <td class="num">${p.fills ?? '—'}</td>
          <td class="num">${p.uniqueStocks ?? '—'}</td>
          <td class="num">${avgBuy} / ${escapeHtml(maxBuy)}</td>
          <td class="num">${rise}</td>
          <td class="num">${wave2}</td>
          <td class="num">${cluster}</td>
          <td class="num col-highlight">${docMain} (${docPct.toFixed(1)}%)</td>
          <td class="num">${aux}</td>
          <td class="num">${outside}</td>
          <td class="num col-warn">${pendingMode}</td>
          <td class="num">${sup}</td>
          <td class="num">${dev}</td>
          <td class="num">${pDec}</td>
        </tr>
      `;
    });

    const totalPct = tot.rounds > 0 ? ((tot.docMain / tot.rounds) * 100).toFixed(1) : '0.0';
    rowsHtml.push(`
      <tr>
        <td><strong>阶段合计（4/20 后新开个股）</strong></td>
        <td class="num"><strong>${tot.rounds}</strong></td>
        <td class="num"><strong>${tot.fills}</strong></td>
        <td class="num">—</td>
        <td class="num">—</td>
        <td class="num"><strong>${tot.rise}</strong></td>
        <td class="num"><strong>${tot.wave2}</strong></td>
        <td class="num"><strong>${tot.cluster}</strong></td>
        <td class="num col-highlight">${tot.docMain} (${totalPct}%)</td>
        <td class="num"><strong>${tot.aux}</strong></td>
        <td class="num"><strong>${tot.outside}</strong></td>
        <td class="num col-warn">${tot.pendingMode}</td>
        <td class="num"><strong>${tot.supported}</strong></td>
        <td class="num"><strong>${tot.deviation}</strong></td>
        <td class="num"><strong>${tot.pendingDec}</strong></td>
      </tr>
    `);

    tbody.innerHTML = rowsHtml.join('');
    chartMode.innerHTML = modeBars.join('');
    chartVerdict.innerHTML = verdictBars.join('');

    const scopePill = el('phases-scope-pill');
    if (scopePill) {
      scopePill.textContent = `4/20 起个股 ${tot.rounds} 轮，含 1 轮仅见快照，剔除跨入与 ETF`;
    }
  }

  function populateMonthOptions(rounds) {
    const sel = el('f-month');
    if (!sel) return;
    const months = new Set();
    for (const r of rounds) {
      if (typeof r.start === 'string' && r.start.length >= 7) months.add(r.start.slice(0, 7));
      if (typeof r.end === 'string' && r.end.length >= 7) months.add(r.end.slice(0, 7));
    }
    const sorted = Array.from(months).sort().reverse();
    sel.innerHTML = '<option value="all">全部月份</option>' +
      sorted.map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('');
  }

  function applyFilters() {
    const inst = el('f-instrument')?.value || 'all';
    const month = el('f-month')?.value || 'all';
    const mode = el('f-mode')?.value || 'all';
    const verdict = el('f-verdict')?.value || 'all';
    const sort = el('f-sort')?.value || 'date-desc';
    const query = (el('f-search')?.value || '').trim().toLowerCase();

    let list = state.rounds.filter((r) => {
      if (inst === 'stock' && r.instrument !== 'stock') return false;
      if (inst === 'etf' && r.instrument !== 'etf') return false;
      if (inst === 'carryIn' && !r.carryIn) return false;
      if (inst === 'missingFills' && !statusInfo(r.status).missing) return false;

      if (month !== 'all') {
        const sM = typeof r.start === 'string' ? r.start.slice(0, 7) : '';
        const eM = typeof r.end === 'string' ? r.end.slice(0, 7) : '';
        if (sM !== month && eM !== month) return false;
      }

      if (mode === 'main-all') {
        if (!modeInfo(r.mode).isMain) return false;
      } else if (mode !== 'all' && r.mode !== mode) {
        return false;
      }

      if (verdict !== 'all' && r.verdict !== verdict) return false;

      if (query) {
        const hay = `${r.code || ''} ${r.name || ''} ${r.id || ''}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    list = list.slice().sort((a, b) => {
      const aDate = (a.end || a.start || '') + '|' + (a.start || '') + '|' + (a.id || '');
      const bDate = (b.end || b.start || '') + '|' + (b.start || '') + '|' + (b.id || '');
      if (sort === 'date-asc') return aDate.localeCompare(bDate);
      if (sort === 'rate-desc' || sort === 'rate-asc') {
        const aHas = typeof a.rate === 'number' && Number.isFinite(a.rate);
        const bHas = typeof b.rate === 'number' && Number.isFinite(b.rate);
        if (aHas && !bHas) return -1;
        if (!aHas && bHas) return 1;
        if (aHas && bHas && a.rate !== b.rate) {
          return sort === 'rate-desc' ? b.rate - a.rate : a.rate - b.rate;
        }
        return bDate.localeCompare(aDate);
      }
      return bDate.localeCompare(aDate);
    });

    state.filtered = list;
    state.allExpanded = false;
    updateToggleButton();
    renderRoundsList(list);
  }

  function renderFillsSection(r) {
    const fills = Array.isArray(r.fills) ? r.fills : [];
    const st = statusInfo(r.status);
    let missingBanner = '';
    if (st.missing) {
      const remNote = r.remaining > 0 ? `；期末剩余持仓 ${r.remaining} 股/份` : '';
      missingBanner = `<div class="round-alert"><strong>逐笔缺项提示：</strong>${escapeHtml(st.label)}${escapeHtml(remNote)}。${escapeHtml(r.pnlBasis || '缺失成交时间/价格不反推。')}</div>`;
    }

    if (fills.length === 0) {
      return `${missingBanner}<p class="section-note">本轮暂无已核逐笔成交记录（${escapeHtml(r.pnlBasis || '仅持仓快照')}）。</p>`;
    }

    const rows = fills.map((f) => {
      const sideLabel = f.side === 'buy' ? '买入' : f.side === 'sell' ? '卖出' : escapeHtml(f.side || '—');
      const sideCls = f.side === 'buy' ? 'side-buy' : f.side === 'sell' ? 'side-sell' : '';
      const priceHtml = typeof f.price === 'number' && Number.isFinite(f.price)
        ? fmtNum(f.price, 3)
        : '<span class="missing-cell">待核</span>';
      const grossHtml = typeof f.gross === 'number' && Number.isFinite(f.gross)
        ? fmtNum(f.gross, 2)
        : '<span class="missing-cell">待核</span>';
      const netHtml = typeof f.netAbs === 'number' && Number.isFinite(f.netAbs)
        ? fmtNum(f.netAbs, 2)
        : '<span class="missing-cell">缺费用/未载</span>';
      const srcHtml = Array.isArray(f.sources) && f.sources.length
        ? f.sources.map((s) => renderSourceLink(s, s.split('/').slice(-2).join('/'))).join(' · ')
        : '<span class="missing-cell">—</span>';

      return `
        <tr>
          <td>${escapeHtml(f.date || '—')}</td>
          <td>${escapeHtml(f.time || '—')}</td>
          <td class="${sideCls}">${sideLabel}</td>
          <td class="num">${escapeHtml(f.qty ?? '—')}</td>
          <td class="num">${priceHtml}</td>
          <td class="num">${grossHtml}</td>
          <td class="num">${netHtml}</td>
          <td>${srcHtml}</td>
        </tr>
      `;
    }).join('');

    return `
      ${missingBanner}
      <div class="table-scroll" tabindex="0" aria-label="${escapeHtml(r.name)} 逐笔成交明细">
        <table class="audit-table fills-table">
          <thead>
            <tr>
              <th>日期</th>
              <th>时间</th>
              <th>方向</th>
              <th class="num">数量</th>
              <th class="num">成交价</th>
              <th class="num">成交额</th>
              <th class="num">含费发生额</th>
              <th>逐笔来源</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  }

  function renderAggregateCashSection(r) {
    const list = Array.isArray(r.aggregateCash) ? r.aggregateCash : [];
    if (list.length === 0) return '';
    const items = list.map((row) => {
      const sideLabel = row.side === 'buy' ? '买入合计' : row.side === 'sell' ? '卖出合计' : escapeHtml(row.side || '—');
      const sideCls = row.side === 'buy' ? 'side-buy' : row.side === 'sell' ? 'side-sell' : '';
      const netStr = fmtSignedNum(row.netSigned, 2);
      const srcLink = row.source ? ` · 来源：${renderSourceLink(row.source, row.source)}` : '';
      return `<li><strong>${escapeHtml(row.date || '—')}</strong> <span class="${sideCls}">${sideLabel}</span> ${escapeHtml(row.qty ?? '—')} 股/份 · 当日含费净现金流 <strong>${netStr !== null ? `${netStr} 元` : '待核'}</strong>${srcLink}</li>`;
    }).join('');
    return `
      <div class="agg-cash-box">
        <div class="agg-title">日合计含费净现金流依据（仅用于补齐轮次闭环核算，不反推或补造逐笔成交价与逐笔费用）</div>
        <ul>${items}</ul>
      </div>
    `;
  }

  function renderEvidenceSection(r) {
    const evList = Array.isArray(r.evidence) ? r.evidence : [];
    if (evList.length === 0) {
      return '<p class="section-note">本轮暂无结构化规则引证，详见下方来源链接与历史摘录。</p>';
    }
    const items = evList.map((e) => {
      const quote = typeof e === 'string' ? e : (e.quote || e.text || '');
      const src = typeof e === 'object' && e ? e.source : null;
      return `
        <li class="evidence-item">
          <blockquote>${escapeHtml(quote)}</blockquote>
          ${src ? renderSourceLink(src, src) : ''}
        </li>
      `;
    }).join('');
    return `<ul class="evidence-list">${items}</ul>`;
  }

  function renderRoundCard(r) {
    const mInfo = modeInfo(r.mode);
    const vInfo = verdictInfo(r.verdict);
    const stInfo = statusInfo(r.status);
    const dateRange = r.status==='snapshot-only' ? r.start+' 首见持仓 · 买入日待核' : `${r.start || '—'} → ${r.end || '期末持有'}`;
    const rateText = r.snapshot ? '待核' : fmtPct(r.rate, 2);
    const pnlText = r.snapshot ? '截图 '+fmtSignedNum(r.snapshot.displayedPnl, 2) : fmtSignedNum(r.pnl, 2);
    const rateCls = pnlClass(typeof r.rate === 'number' ? r.rate : r.pnl);
    const amountCls = pnlClass(r.snapshot?.displayedPnl ?? r.pnl);

    const flags = [];
    if (r.instrument === 'etf') flags.push('<span class="tag tag-etf">ETF</span>');
    if (r.carryIn) flags.push('<span class="tag tag-flag">4/20前跨入</span>');
    if (stInfo.missing) flags.push(`<span class="tag tag-flag">${escapeHtml(stInfo.label)}</span>`);
    if (r.corporateAction) flags.push('<span class="tag tag-flag">含拆股</span>');

    const costText = fmtNum(r.cost, 2);
    const tf = r.tradeFacts && typeof r.tradeFacts === 'object' ? r.tradeFacts : null;
    const tfHtml = tf ? (
      `<span>已核逐笔：<strong>买 ${escapeHtml(tf.buyFills ?? 0)} 笔 (${escapeHtml(tf.bought ?? 0)} 股) / 卖 ${escapeHtml(tf.sellFills ?? 0)} 笔 (${escapeHtml(tf.sold ?? 0)} 股)</strong></span>` +
      (tf.firstBuy ? `<span>首买：<strong>${escapeHtml(tf.firstBuy.date || '')} ${escapeHtml(tf.firstBuy.time || '')}${typeof tf.firstBuy.price === 'number' ? ` @${fmtNum(tf.firstBuy.price, 3)}` : ''}</strong></span>` : '') +
      (tf.lastSell ? `<span>末卖：<strong>${escapeHtml(tf.lastSell.date || '')} ${escapeHtml(tf.lastSell.time || '')}${typeof tf.lastSell.price === 'number' ? ` @${fmtNum(tf.lastSell.price, 3)}` : ''}</strong></span>` : '')
    ) : '';
    const sourcesHtml = Array.isArray(r.sources) && r.sources.length
      ? r.sources.map((s) => renderSourceLink(s, s)).join('')
      : '<span class="missing-cell">无关联页面路径</span>';

    const quotes = Array.isArray(r.quotes) ? r.quotes : [];
    const quotesHtml = quotes.length > 0 ? `
      <details class="nested-details">
        <summary>查看历史复盘原文摘录（${quotes.length} 条）</summary>
        <ul class="quote-list">
          ${quotes.map((q) => `
            <li>
              ${escapeHtml(q.text || '')}
              ${q.source ? ` — ${renderSourceLink(q.source, q.source)}` : ''}
            </li>
          `).join('')}
        </ul>
      </details>
    ` : '';

    const priorList = Array.isArray(r.priorAssessment) ? r.priorAssessment : [];
    const priorHtml = priorList.length > 0 ? `
      <details class="nested-details">
        <summary>查看既有盈亏档案历史归类（${priorList.length} 条）</summary>
        <ul class="quote-list">
          ${priorList.map((pa) => {
            const tags = Array.isArray(pa.tags) && pa.tags.length
              ? ' · 标签：' + pa.tags.map((t) => `${t.category || ''}${t.evidence ? `(${t.evidence})` : ''}`).join('；')
              : '';
            return `<li><strong>${escapeHtml(pa.assessment || '历史记录')}：</strong>${escapeHtml(pa.summary || '')}${escapeHtml(tags)}</li>`;
          }).join('')}
        </ul>
      </details>
    ` : '';

    const modeCls = MODE_META[r.mode] ? `tag-mode-${r.mode}` : 'tag-mode-pending';
    const verdictCls = VERDICT_META[r.verdict] ? `tag-verdict-${r.verdict}` : 'tag-verdict-pending';

    return `
      <details class="round-item" id="${escapeHtml(r.id || '')}">
        <summary>
          <div class="r-title">
            <div class="r-name-row">
              <span class="r-name">${escapeHtml(r.name || '未命名')}</span>
              <span class="r-code">${escapeHtml(r.code || '')}</span>
              ${flags.join('')}
            </div>
            <div class="r-dates">${escapeHtml(dateRange)} · 已核逐笔 ${Array.isArray(r.fills) ? r.fills.length : 0} 笔</div>
          </div>

          <div class="r-pnl">
            <div class="r-rate ${rateCls}">${escapeHtml(rateText)}</div>
            <div class="r-pnl-sub">${pnlText !== null ? `<span class="pnl-val ${amountCls}">${escapeHtml(pnlText)} 元</span>` : '盈亏待核'} · 盈亏≠合规</div>
          </div>

          <div class="r-badges">
            <span class="tag ${modeCls}">${escapeHtml(mInfo.label)}</span>
          </div>

          <div class="r-badges">
            <span class="tag ${verdictCls}">${escapeHtml(vInfo.label)}</span>
          </div>
        </summary>

        <div class="round-body">
          <div class="metrics-inline">
            <span>状态：<strong>${escapeHtml(stInfo.label)}</strong></span>
            <span>成本：<strong>${costText !== null ? `${costText} 元` : '待核'}</strong></span>
            <span>盈亏：${pnlText !== null ? `<strong class="pnl-val ${amountCls}">${escapeHtml(pnlText)} 元</strong>` : '<strong>待核</strong>'}</span>
            <span>口径：<strong>${escapeHtml(r.pnlBasis || '—')}</strong></span>
            <span>证据等级：<strong>${escapeHtml(r.evidenceLevel || '—')}</strong></span>
            ${tfHtml}
          </div>

          ${r.corporateAction ? `<div class="round-alert"><strong>除权/拆股说明：</strong>${escapeHtml(r.corporateAction)}</div>` : ''}

          <div class="audit-fields">
            <div class="field-box span-2">
              <div class="field-label">
                <span>综合审计分析</span>
                <span>模式意图：${escapeHtml(mInfo.label)} ｜ 执行判定：${escapeHtml(vInfo.label)}</span>
              </div>
              <p class="field-text">${escapeHtml(r.analysis || '暂无分析说明。')}</p>
            </div>
            <div class="field-box">
              <div class="field-label"><span>入场评估</span></div>
              <p class="field-text">${escapeHtml(r.entry || '待核。')}</p>
            </div>
            <div class="field-box">
              <div class="field-label"><span>退出评估</span></div>
              <p class="field-text">${escapeHtml(r.exit || '待核。')}</p>
            </div>
            <div class="field-box span-2">
              <div class="field-label"><span>仓位与风控评估</span></div>
              <p class="field-text">${escapeHtml(r.size || '待核。')}</p>
            </div>
          </div>

          <h3 class="sub-heading">规则引证</h3>
          ${renderEvidenceSection(r)}

          <h3 class="sub-heading">逐笔成交明细</h3>
          ${renderFillsSection(r)}
          ${renderAggregateCashSection(r)}

          <h3 class="sub-heading">原始数据与复盘页面来源</h3>
          <div class="sources-row">${sourcesHtml}</div>

          ${priorHtml}
          ${quotesHtml}
        </div>
      </details>
    `;
  }

  function renderRoundsList(list) {
    const pill = el('filter-status-pill');
    const summary = el('filtered-summary');
    const container = el('rounds-list');
    if (!container) return;

    if (pill) {
      pill.textContent = `当前显示 ${list.length} / ${state.rounds.length} 轮`;
    }

    const mainN = list.filter((r) => modeInfo(r.mode).isMain).length;
    const supN = list.filter((r) => r.verdict === 'supported').length;
    const devN = list.filter((r) => r.verdict === 'deviation').length;
    const pendN = list.filter((r) => r.verdict === 'pending').length;
    const etfN = list.filter((r) => r.instrument === 'etf').length;

    if (summary) {
      summary.innerHTML =
        `<span>命中 <strong>${list.length}</strong> 轮（个股 ${list.length - etfN} · ETF ${etfN}）</span>` +
        `<span>三主意图 <strong>${mainN}</strong> 轮</span>` +
        `<span>执行判定：部分有依据 <strong>${supN}</strong> · 偏离 <strong>${devN}</strong> · 待核 <strong>${pendN}</strong></span>` +
        `<span>提示：盈利轮次同样受入场/退出/仓位纪律约束</span>`;
    }

    if (list.length === 0) {
      container.innerHTML = `
        <div class="empty-box" role="status">
          <p>当前筛选条件下没有匹配的交割轮次。</p>
          <button type="button" id="btn-empty-reset">↺ 清空全部筛选条件</button>
        </div>
      `;
      const btn = el('btn-empty-reset');
      if (btn) btn.addEventListener('click', resetFilters);
      return;
    }

    container.innerHTML = list.map(renderRoundCard).join('');
  }

  function renderAuditMeta(data) {
    const upd = el('meta-updated-pill');
    const scope = el('meta-scope');
    const rule = el('meta-round-rule');
    const missingUl = el('meta-missing-list');
    const checksUl = el('meta-checks-list');

    if (upd) upd.textContent = `数据生成日：${data.updated || '—'}`;
    if (scope) scope.textContent = data.scope || '—';
    if (rule) {
      const meth = data.conclusions && Array.isArray(data.conclusions.methodology) ? data.conclusions.methodology : [];
      rule.innerHTML = escapeHtml(data.roundRule || '—') +
        (meth.length ? '<ul class="dense-list" style="margin-top:8px">' + meth.map((m) => `<li>${escapeHtml(m)}</li>`).join('') + '</ul>' : '');
    }

    const audit = data.audit || {};
    const missing = Array.isArray(audit.missing) ? audit.missing : [];
    if (missingUl) {
      missingUl.innerHTML = missing.length
        ? missing.map((m) => `<li>${escapeHtml(m)}</li>`).join('')
        : '<li>无记录缺口。</li>';
    }

    if (checksUl) {
      const lines = [];
      if (audit.sourceFillCount !== undefined) {
        lines.push(`底层交割总表逐笔：${audit.sourceFillCount} 笔；11/05 后周结构化补充：${audit.supplementalFillCount ?? 0} 笔。`);
      }
      const unpaired = Array.isArray(audit.unpairedFills) ? audit.unpairedFills.length : 0;
      lines.push(`未配平卖单：${unpaired} 笔。`);
      const conflicts = Array.isArray(audit.conflictingPriceRows) ? audit.conflictingPriceRows : [];
      if (conflicts.length) {
        const desc = conflicts.map((c) => `${c.fill || '未知笔'}（成交额=${(c.gross || []).join('/')}，含费净额=${(c.cash || []).join('/')}）`).join('；');
        lines.push(`跨源价格/费用细微差异：${conflicts.length} 笔 — ${desc}。`);
      }
      if (audit.splitSource) {
        lines.push(`159516 除权一拆二公告溯源：${audit.splitSource}（外部交易所公告，非站内路径）。`);
      }
      checksUl.innerHTML = lines.map((l) => `<li>${escapeHtml(l)}</li>`).join('');
    }
  }

  function resetFilters() {
    const defaults = {
      'f-instrument': 'all',
      'f-month': 'all',
      'f-mode': 'all',
      'f-verdict': 'all',
      'f-sort': 'date-desc',
      'f-search': ''
    };
    for (const [id, val] of Object.entries(defaults)) {
      const node = el(id);
      if (node) node.value = val;
    }
    applyFilters();
  }

  function updateToggleButton() {
    const btn = el('btn-toggle-all');
    if (!btn) return;
    btn.setAttribute('aria-pressed', state.allExpanded ? 'true' : 'false');
    btn.textContent = state.allExpanded ? '▴ 收起当前全部' : '▾ 展开当前全部';
  }

  function bindEvents() {
    for (const id of ['f-instrument', 'f-month', 'f-mode', 'f-verdict', 'f-sort']) {
      const node = el(id);
      if (node) node.addEventListener('change', applyFilters);
    }
    const search = el('f-search');
    if (search) {
      let timer = null;
      search.addEventListener('input', () => {
        clearTimeout(timer);
        timer = setTimeout(applyFilters, 120);
      });
    }
    const resetBtn = el('btn-reset');
    if (resetBtn) resetBtn.addEventListener('click', resetFilters);

    const toggleBtn = el('btn-toggle-all');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        state.allExpanded = !state.allExpanded;
        const nodes = document.querySelectorAll('#rounds-list > details.round-item');
        nodes.forEach((d) => { d.open = state.allExpanded; });
        updateToggleButton();
      });
    }
  }

  async function loadData() {
    try {
      const res = await fetch('./data.json?v=20261219', { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
      }
      const data = await res.json();
      if (!data || !Array.isArray(data.rounds)) {
        throw new Error('data.json 格式异常：缺少 rounds 数组');
      }

      state.data = data;
      state.rounds = mergeAnnotations(data);

      renderHeaderAndKpis(data, state.rounds);
      renderConclusions(data);
      renderPhases(data);
      populateMonthOptions(state.rounds);
      renderAuditMeta(data);
      applyFilters();

      const loadBox = el('load-state');
      const app = el('app');
      if (loadBox) loadBox.hidden = true;
      if (app) app.hidden = false;
    } catch (err) {
      showLoadError('无法读取或解析审计数据。', err && err.message ? err.message : String(err));
    }
  }

  window.addEventListener('error', (evt) => {
    const app = el('app');
    if (app && app.hidden) {
      showLoadError('页面脚本执行异常。', evt && evt.message ? evt.message : '未知错误');
    }
  });

  window.addEventListener('unhandledrejection', (evt) => {
    const app = el('app');
    if (app && app.hidden) {
      const reason = evt && evt.reason ? (evt.reason.message || String(evt.reason)) : '未处理的异步异常';
      showLoadError('异步加载发生异常。', reason);
    }
  });

  document.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    loadData();
  });
})();
