/* 想樂創意｜座位表「加放桌子」共用程式（美軍／MD／大院子／amba 共用這一支；逸林寫在自己的 index.html）
   桌子種類、尺寸、張數上限：後台「場地規格表」（getSeatData 回傳 tableSpecs）
   已借張數：確認單欄位。位置另存在座位表分頁的 extras 欄，不動賓客座位資料。 */
(function () {
  var VENUE = (location.pathname.match(/\/(brickyard|MD|courtyard|amba)\//) || [])[1] || window.WF_EXTRA_VENUE;
  // root：疊在哪張圖上；zones：桌子跟著哪一區移動；ppc：每公分幾 px（示意比例）；form：規格表名稱 → 確認單欄位
  var CFG = {
    brickyard: { root: '.venue-wrap', band: ['end', '入口外・迎賓區'], zones: ['.wfx-band', '.stage-zone', '.highchair-zone', '.pool-zone', '#rightCol'], ppc: .62, bar: '.legend', form: { '長桌': 'longTable', '圓桌': 'roundTable' }, page2: true },
    MD: { root: '#floorPlan', zones: [], ppc: .55, bar: '.legend', at: [78, 86], form: { '長桌': 'receptionLongTable', '圓桌': 'receptionRoundTable', '小圓桌': 'receptionSmallRound' },
      used: { '圓桌': function () { return [].filter.call(document.querySelectorAll('.round-wrap'), function (e) { return e.offsetParent; }).length; } } },
    courtyard: { root: '.venue-wrap', band: ['start', '大門外・迎賓區'], zones: ['.wfx-band', '#floorPlan'], ppc: .62, bar: '.legend', form: { '長桌': 'receptionLongTable' }, page2: true },
    amba: { root: '#map', zones: [], ppc: 0, bar: '#warn', at: [50, 50], form: { '長木桌': 'woodTable', '六角桌': 'hexTable', '高腳圓桌': 'tallTable', 'IBM桌': 'ibmTable' } }
  }[VENUE];
  if (!CFG) return;
  var TOKEN = (location.search.match(/[?&]token=([^&]+)/) || [])[1]; if (!TOKEN) return; TOKEN = decodeURIComponent(TOKEN);
  var API = '', SPECS = null, FORM = {}, SEAT = null, X = {}, BASE = null, DR = null, OPEN = null, timer = null, saving = false;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var J = JSON.stringify;

  // ── 搭座位表原本的讀取順風車：每次抓雲端資料時一併更新 ──
  var f0 = window.fetch;
  window.fetch = function (u) {
    var p = f0.apply(this, arguments), url = String((u && u.url) || u);
    if (url.indexOf('action=getSeatData') > 0) { API = url.split('?')[0]; p.then(function (r) { return r.clone().json(); }).then(ingest).catch(function () {}); }
    return p;
  };
  function ingest(d) {
    if (!d || !d.tableSpecs) return;              // 確認單系統還沒更新前不顯示
    SPECS = d.tableSpecs.map(parse).filter(function (s) { return s.max > 0; });   // 規格表有填張數的才開放
    FORM = d.form || {}; SEAT = d.seat;
    var r = d.extras || {}, rs = J(r);
    if (BASE === null) { X = r; BASE = rs; }
    else if (!saving && !timer && !DR && !OPEN && rs !== BASE) { X = JSON.parse(rs); BASE = rs; }
    ensure(); draw();
  }
  function parse(s) {
    var n = String(s.name || ''), t = String(s.size || ''), v = (t.match(/\d+(\.\d+)?/g) || []).map(Number), g = function (k) { var m = t.match(new RegExp(k + '\\s*(\\d+)')); return m ? +m[1] : 0; };
    var o = { name: n, size: t, max: /^\s*\d+\s*$/.test(String(s.qty == null ? '' : s.qty)) ? +s.qty : null };
    if (/六角/.test(n)) { o.k = 'hex'; o.w = (v[0] || 78) * 2; o.d = Math.round((v[0] || 78) * 1.73); }
    else if (/圓/.test(n)) { o.k = 'round'; o.w = o.d = g('直徑') || v[0] || 90; }
    else { o.k = 'rect'; o.w = g('長') || v[0] || 180; o.d = g('深') || g('寬') || (t.indexOf('長') < 0 && v[1]) || 60; }
    return o;
  }
  function spec(n) { return SPECS.filter(function (s) { return s.name === n; })[0] || { name: n, k: 'rect', w: 120, d: 60, max: null }; }
  function count(n) { return Object.keys(X).filter(function (k) { return X[k].item === n; }).length; }
  function left(s) { if (s.max === null) return Infinity; var u = CFG.used && CFG.used[s.name] ? CFG.used[s.name]() : 0; return Math.max(0, s.max - u) - count(s.name); }

  // ── 版面 ──
  function css() {
    if ($('#wfx-css')) return; var e = document.createElement('style'); e.id = 'wfx-css';
    e.textContent = '.wfx-bar{max-width:1100px;margin:0 auto 8px;display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center;justify-content:center;font-size:13px;background:#EEF4F9;border:1px solid #bcd3e4;border-radius:8px;padding:8px 12px;color:#2f4f66}' +
      '.wfx-chip{display:inline-flex;align-items:center;gap:6px;background:#fff;border:1.5px solid #6BA1C7;border-radius:8px;padding:6px 10px;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;font-weight:600;color:#27465c}' +
      '.wfx-chip i{display:block;background:#6BA1C7}.wfx-chip small{font-weight:400;color:#6b7d8a}.wfx-chip.full{opacity:.45;cursor:not-allowed}.wfx-msg{width:100%;text-align:center;font-size:12px;color:#a33}.wfx-msg:empty{display:none}' +
      '.wfx-lay{position:absolute;inset:0;pointer-events:none;z-index:6}.wfx-root{position:relative!important}' + CSS_ITEM +
      '.wfx-pop{position:fixed;z-index:400;background:#fff;border:1px solid #ccc;border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.22);padding:12px;width:230px;font-size:13px}.wfx-pop input{width:100%;font-size:15px;padding:8px;border:1px solid #ccc;border-radius:6px;margin:6px 0 8px}.wfx-pop button{font-size:13px;padding:8px 10px;border-radius:6px;border:1px solid #bbb;background:#fff;cursor:pointer;margin-right:6px}.wfx-pop .ok{background:#1a1a1a;color:#fff;border-color:#1a1a1a}.wfx-pop .del{color:#c0392b}' +
      '@media print{.wfx-bar,.wfx-pop{display:none!important}}';
    document.head.appendChild(e);
    var f = $('style'); if (f !== e) f.textContent += '\n.wfx-lay{position:absolute;inset:0;pointer-events:none;z-index:6}' + CSS_ITEM;   // MD 列印頁只帶第一個 style
  }
  var CSS_ITEM = '.wfx-band{height:96px;border:2px dashed #b9b2a6;border-radius:8px;margin:8px auto;display:flex;align-items:flex-start;justify-content:center;font-size:12px;color:#8a8276;letter-spacing:2px;padding-top:5px;background:#FBFAF7}' +
    '.wfx-it{position:absolute;transform:translate(-50%,-50%);background:#6BA1C7;border:1.5px solid #3f749a;color:#fff;font-weight:700;display:flex;align-items:center;justify-content:center;text-align:center;line-height:1.15;border-radius:3px;pointer-events:auto;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;box-shadow:0 1px 4px rgba(0,0,0,.25);box-sizing:border-box;padding:1px;overflow:hidden;word-break:break-all}' +
    '.wfx-it.drag{opacity:.75;cursor:grabbing;z-index:9}.wfx-it.round{border-radius:50%}.wfx-it.hex{clip-path:polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)}';
  function root() { return $(CFG.root); }
  function ensure() {
    var r = root(); if (!r || !SPECS) return; css();
    if (CFG.band && !$('.wfx-band')) { var b = document.createElement('div'); b.className = 'wfx-band'; b.textContent = CFG.band[1]; if (CFG.band[0] === 'start') { b.style.width = '900px'; r.insertBefore(b, r.firstChild); } else r.appendChild(b); }
    r.classList.add('wfx-root');
    if (!$('.wfx-lay', r)) { var l = document.createElement('div'); l.className = 'wfx-lay'; r.appendChild(l); }
    if (!$('.wfx-bar') && SPECS.length) { var p = document.createElement('div'); p.className = 'wfx-bar no-print'; var a = $(CFG.bar); a.parentNode.insertBefore(p, a.nextSibling); p.addEventListener('pointerdown', chipDown); }
  }
  // 座標換算：一律用「佔該區的百分比」記錄，畫面縮放、手機、列印都不會跑掉
  function rect(e) { return e.getBoundingClientRect(); }
  function zoneEl(z) { return (z && $(z)) || root(); }
  function zoneAt(x, y) { for (var i = 0; i < CFG.zones.length; i++) { var e = $(CFG.zones[i]); if (!e) continue; var r = rect(e); if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return CFG.zones[i]; } return ''; }
  function ppc() {
    if (CFG.ppc) return CFG.ppc;
    // amba：用正式場圖上相鄰椅子的距離（約 60 公分）推算比例
    var it = (SEAT && SEAT.plan && SEAT.plan.items) || {}, ar = (SEAT && SEAT.plan && SEAT.plan.ar) || .6, ds = [], W = root().offsetWidth;
    Object.keys(it).forEach(function (k) { var p = it[k].pts || []; p.forEach(function (a, i) { var m = 1e9; p.forEach(function (b, j) { if (i !== j) m = Math.min(m, Math.hypot(a[0] - b[0], (a[1] - b[1]) * ar)); }); if (m < 1e9) ds.push(m); }); });
    ds.sort(function (a, b) { return a - b; });
    return (ds.length ? ds[ds.length >> 1] : 2.6) / 100 * W / 60;
  }
  function itemHtml(k) {
    var r = root(), R = rect(r), sx = R.width / r.offsetWidth || 1, sy = R.height / r.offsetHeight || 1, q = ppc();
    var e = X[k], s = spec(e.item), z = rect(zoneEl(e.z)), v = e.rot && s.k !== 'round', w = Math.max(20, (v ? s.d : s.w) * q), d = Math.max(20, (v ? s.w : s.d) * q);
    var x = (z.left - R.left + z.width * e.x / 100) / sx, y = (z.top - R.top + z.height * e.y / 100) / sy, t = e.label || e.item, vt = d > w * 1.6 && t.length > 2;
    var fs = Math.max(8, Math.min(13, (vt ? d : w) * .92 / Math.max(2, Math.ceil(t.length / (s.k === 'rect' ? 1 : 2)))));
    return '<div class="wfx-it ' + s.k + '" data-x="' + k + '" style="left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;height:' + d + 'px;font-size:' + fs + 'px;' + (vt ? 'writing-mode:vertical-rl;' : '') + '">' + esc(t) + '</div>';
  }
  function draw() {
    var r = root(), l = r && $('.wfx-lay', r); if (!l || DR) return;
    var h = Object.keys(X).sort().map(itemHtml).join('');
    if (l._h !== h) { l._h = h; l.innerHTML = h; }
    bar();
  }
  // 拖曳中只移動那一張，不重畫整層（手機觸控才不會斷）
  function place(id) {
    var l = $('.wfx-lay'), el = $('.wfx-it[data-x="' + id + '"]'), t = document.createElement('div'); t.innerHTML = itemHtml(id); t = t.firstChild;
    if (!el) { l.appendChild(t); el = t; } else el.style.cssText = t.style.cssText;
    el.classList.add('drag');
  }
  function bar(msg) {
    var b = $('.wfx-bar'); if (!b) return; var m = [];
    var h = '<span>加放桌子，<b>拖到圖上要放的位置</b>：</span>' + SPECS.map(function (s) {
      var n = count(s.name), f = parseInt(FORM[CFG.form[s.name]], 10) || 0, full = left(s) <= 0;
      if (f > n) m.push('確認單填了 ' + s.name + ' ' + f + ' 張，還有 ' + (f - n) + ' 張沒標位置'); 
      return '<span class="wfx-chip' + (full ? ' full' : '') + '" data-item="' + esc(s.name) + '" title="' + esc(s.size) + '"><i style="width:' + (s.k === 'rect' ? 22 : 16) + 'px;height:' + (s.k === 'rect' ? 10 : 16) + 'px;border-radius:' + (s.k === 'round' ? '50%' : '2px') + '"></i>' + esc(s.name) + ' <small>' + (s.max === null ? '已放 ' + n : (full ? '已達上限 ' : '已放 ') + n + '／' + (n + Math.max(0, left(s)))) + '</small></span>';
    }).join('') + '<span class="wfx-msg">' + esc(msg || m.join('；')) + '</span>';
    if (b._h !== h) { b._h = h; b.innerHTML = h; }
  }

  // ── 拖曳 ──
  function add(n, cx, cy) {
    var id = 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4); X[id] = { item: n, label: '', rot: 0, z: '', x: 50, y: 50 }; put(id, cx, cy); return id;
  }
  function put(id, cx, cy) {
    var R = rect(root()); cx = Math.max(R.left + 8, Math.min(R.right - 8, cx)); cy = Math.max(R.top + 8, Math.min(R.bottom - 8, cy));
    var z = zoneAt(cx, cy), r = rect(zoneEl(z)), e = X[id]; e.z = z; e.x = Math.round((cx - r.left) / r.width * 1000) / 10; e.y = Math.round((cy - r.top) / r.height * 1000) / 10;
  }
  function chipDown(ev) {
    var c = ev.target.closest('.wfx-chip'); if (!c || ev.button) return; ev.preventDefault(); close();
    var s = spec(c.dataset.item);
    if (left(s) <= 0) { bar(s.name + ' 場地最多提供 ' + s.max + ' 張' + (CFG.used && CFG.used[s.name] ? '（和賓客桌共用）' : '') + '，已經放滿了'); return; }
    DR = { item: s.name, sx: ev.clientX, sy: ev.clientY }; listen();
  }
  document.addEventListener('pointerdown', function (ev) {
    var t = ev.target.closest && ev.target.closest('.wfx-it[data-x]');
    if (!t) { if (OPEN && !(ev.target.closest && ev.target.closest('.wfx-pop'))) close(true); return; }
    if (ev.button) return; ev.preventDefault(); ev.stopPropagation(); close(true);
    var r = rect(t); DR = { id: t.dataset.x, sx: ev.clientX, sy: ev.clientY, dx: r.left + r.width / 2 - ev.clientX, dy: r.top + r.height / 2 - ev.clientY }; listen();
  }, true);
  function listen() { window.addEventListener('pointermove', move, { passive: false }); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); }
  function move(ev) {
    if (!DR) return; if (!DR.mv && Math.hypot(ev.clientX - DR.sx, ev.clientY - DR.sy) < 6) return; ev.preventDefault(); DR.mv = true;
    if (!DR.id) { DR.id = add(DR.item, ev.clientX, ev.clientY); DR.dx = DR.dy = 0; DR.isNew = true; } else put(DR.id, ev.clientX + DR.dx, ev.clientY + DR.dy);
    // 拖到螢幕邊緣自動捲動（大院子圖很長）
    if (ev.clientY > innerHeight - 50) scrollBy(0, 14); else if (ev.clientY < 50) scrollBy(0, -14);
    place(DR.id);
  }
  function up() {
    window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
    var d = DR; DR = null; if (!d) return; var l = $('.wfx-lay'); if (l) l._h = '';
    if (d.mv) { draw(); save(); return; }
    if (d.id) { open(d.id); return; }
    // 只點一下：放到迎賓區（沒有就放預設空位），再自己拖
    var n = Object.keys(X).length, b = $('.wfx-band'), r = rect(b || root()), at = b ? [12 + (n % 6) * 15, 62] : [CFG.at[0] - (n % 4) * 8, CFG.at[1]];
    add(d.item, r.left + r.width * at[0] / 100, r.top + r.height * at[1] / 100); draw(); save(); (b || $('.wfx-it')).scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  function open(id) {
    var el = $('.wfx-it[data-x="' + id + '"]'), e = X[id]; if (!el || !e) return; var r = rect(el), s = spec(e.item), p = document.createElement('div'); p.className = 'wfx-pop'; OPEN = id;
    p.innerHTML = '<b>' + esc(e.item) + '</b> <span style="color:#888">' + esc(s.size) + '</span><input maxlength="12" placeholder="用途，例如：收禮桌、相本桌" value="' + esc(e.label) + '"><button class="ok">完成</button>' + (s.k === 'round' ? '' : '<button class="rot">↻ 轉向</button>') + '<button class="del">移除</button>';
    document.body.appendChild(p); p.style.left = Math.max(8, Math.min(innerWidth - 246, r.left)) + 'px'; p.style.top = (r.bottom + 160 > innerHeight ? Math.max(8, r.top - 140) : r.bottom + 8) + 'px';
    var i = $('input', p); i.focus(); i.oninput = function () { e.label = i.value.trim(); }; i.onkeydown = function (k) { if (k.key === 'Enter') close(true); };
    $('.ok', p).onclick = function () { close(true); }; if ($('.rot', p)) $('.rot', p).onclick = function () { e.rot = e.rot ? 0 : 1; draw(); save(); };
    $('.del', p).onclick = function () { delete X[id]; close(true); };
  }
  function close(sv) { var p = $('.wfx-pop'); if (p) p.remove(); if (OPEN) { OPEN = null; draw(); if (sv) save(); } }

  // ── 儲存 ──
  function save() { clearTimeout(timer); timer = setTimeout(push, 900); }
  function push() {
    timer = null; if (saving) { save(); return; } var s = J(X); if (s === BASE) return; saving = true; st('saving', '儲存中…');
    f0(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: J({ token: TOKEN, action: 'saveExtras', base: JSON.parse(BASE || '{}'), extras: X }) }).then(function (r) { return r.json(); }).then(function (r) {
      if (!r.success) throw Error(r.error || '請稍後再試'); saving = false; BASE = J(r.extras || {}); Object.keys(r.form || {}).forEach(function (k) { FORM[k] = r.form[k]; }); if (J(X) === s) { X = JSON.parse(BASE); if (!DR && !OPEN) draw(); } else save(); st('saved', '✓ 已儲存');
    }).catch(function (e) { saving = false; st('error', '桌子位置儲存失敗：' + e.message + '（稍後會自動重試）'); setTimeout(save, 6000); });
  }
  function st(c, t) { var e = $('#saveStatus'); if (e) { e.className = 'save-status ' + c; e.textContent = t; } }

  // ── 列印：美軍、大院子的列印版是另外排的，所以加印一頁「加放桌子位置圖」 ──
  function page2(doc, host) {
    if (!Object.keys(X).length) return null; var r = root(), c = r.cloneNode(true), A = r.querySelectorAll('input,select'), B = c.querySelectorAll('input,select');
    [].forEach.call(A, function (a, i) { if (a.tagName === 'SELECT') { [].forEach.call(B[i].options, function (o) { o.removeAttribute('selected'); }); if (B[i].options[a.selectedIndex]) B[i].options[a.selectedIndex].setAttribute('selected', ''); } else B[i].setAttribute('value', a.value); });
    c.style.cssText = 'zoom:1;margin:0;box-shadow:none;overflow:visible;max-width:none;position:relative;width:' + r.offsetWidth + 'px';
    var d = doc.createElement('div'); d.className = 'wfx-page'; d.style.cssText = 'break-before:page;page-break-before:always;overflow:hidden'; host.appendChild(d);
    var sum = SPECS.filter(function (s) { return count(s.name); }).map(function (s) { return s.name + ' ' + count(s.name) + ' 張'; }).join('、');
    var sc = Math.min(1075 / r.offsetWidth, 690 / r.offsetHeight);
    d.innerHTML = '<div style="font:800 17px sans-serif;margin-bottom:6px;color:#9D380E">加放桌子位置圖　<span style="font-size:13px;color:#333">' + esc(sum) + '</span></div><div class="h" style="width:' + r.offsetWidth * sc + 'px;height:' + r.offsetHeight * sc + 'px;margin:0 auto"></div>';
    var sh = $('.h', d).attachShadow({ mode: 'open' }), css0 = [].map.call(document.querySelectorAll('style'), function (s) { return s.textContent; }).join('\n').replace(/@media print\s*\{(?:[^{}]|\{[^{}]*\})*\}/g, '').replace(/@page[^{]*\{[^}]*\}/g, '');
    sh.innerHTML = '<style>*{box-sizing:border-box;margin:0;padding:0}:host{font-family:-apple-system,"PingFang TC",sans-serif;font-size:12px}' + css0 + '</style><div style="transform:scale(' + sc + ');transform-origin:0 0;width:' + r.offsetWidth + 'px"></div>';
    sh.lastChild.appendChild(doc.importNode(c, true)); return d;
  }
  if (CFG.page2) {
    if (VENUE === 'brickyard') window.addEventListener('beforeprint', function () { var o = $('.wfx-page'); if (o) o.remove(); var w = $('#print-wrapper'); if (w && SPECS) { var d = page2(document, document.body); if (d) { d.style.display = 'block'; } } });
    if (VENUE === 'brickyard') window.addEventListener('afterprint', function () { var o = $('.wfx-page'); if (o) o.remove(); });
    if (VENUE === 'courtyard') window.addEventListener('load', function () {
      window.openPrintWindow = function () {
        var w = window.open('', '_blank'); if (!w) { alert('瀏覽器阻擋了列印視窗彈出，請允許本頁的彈出視窗後再試一次。'); return; }
        w.document.open(); w.document.write(window.buildPrintDoc(true)); w.document.close();
        if (SPECS) { var d = page2(w.document, w.document.body); if (d) w.addEventListener('load', function () { d.style.zoom = 1 / (parseFloat(w.document.body.style.zoom) || 1); }); }
      };
    });
  }
  // 原頁面重畫（加桌、切換配置、縮放）後，把桌子補回正確位置
  var q = 0; function later() { if (!q) q = requestAnimationFrame(function () { q = 0; if (SPECS && !DR) { ensure(); draw(); } }); }
  document.addEventListener('DOMContentLoaded', function () { new MutationObserver(later).observe(document.body, { childList: true, subtree: true }); });
  window.addEventListener('resize', later); window.addEventListener('load', later);
  window.WFX = { state: function () { return X; } };
})();
