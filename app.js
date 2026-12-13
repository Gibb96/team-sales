(function () {
  'use strict';
  var DAY = 86400000;
  var MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  var DOW = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  var D = null;            // loaded data
  var S = { emp: 'team', week: '', raw: false };  // view state
  var $ = function (id) { return document.getElementById(id); };

  function d2n(s) { var p = s.split('-').map(Number); return Date.UTC(p[0], p[1] - 1, p[2]) / DAY; }
  function n2d(n) { return new Date(n * DAY).toISOString().slice(0, 10); }
  function addDays(s, k) { return n2d(d2n(s) + k); }
  function weekStart(s) { var n = d2n(s); var dow = new Date(n * DAY).getUTCDay(); return n2d(n - ((dow + 7 - 4) % 7)); } // Thursday
  function md(s) { var p = s.split('-').map(Number); return MON[p[1] - 1] + ' ' + p[2]; }
  function dow(s) { return DOW[new Date(d2n(s) * DAY).getUTCDay()]; }
  function money(n) { var t = '$' + Math.abs(n).toLocaleString('en-US'); return n < 0 ? '-' + t : t; }
  function signed(n) { return n === 0 ? '$0' : (n > 0 ? '+' + money(n) : money(n)); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function mins(t) { var m = /^(\d{1,2}):(\d{2})\s*([AP]M)$/i.exec(t || ''); if (!m) return 0; return ((+m[1] % 12) + (/PM/i.test(m[3]) ? 12 : 0)) * 60 + +m[2]; }
  function stamp(iso) {
    if (!iso) return '';
    try { return new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET'; }
    catch (e) { return iso; }
  }
  function pct(a, b) { if (b === 0) return a === 0 ? 'same as' : 'new vs'; var p = Math.round((a - b) / Math.abs(b) * 100); return (p > 0 ? '+' : '') + p + '% vs'; }

  // ---------- data ----------
  function prepare(raw) {
    var sales = raw.sales.slice();
    sales.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (mins(b.time) - mins(a.time)) || ((b.line || 0) - (a.line || 0)); });
    var net = {};
    sales.forEach(function (s) { net[s.employee] = (net[s.employee] || 0) + s.net; });
    var emps = Object.keys(net).sort(function (a, b) { return net[b] - net[a] || a.localeCompare(b); });
    var weeks = {};   // weekStart -> emp -> {net,sales,items}
    var all = {};
    var mix = {};     // emp -> type -> {qty,rev}
    sales.forEach(function (s) {
      var w = weekStart(s.date);
      var wk = weeks[w] || (weeks[w] = {});
      var c = wk[s.employee] || (wk[s.employee] = { net: 0, sales: 0, items: 0 });
      c.net += s.net; c.sales++; c.items += s.n;
      var a = all[s.employee] || (all[s.employee] = { net: 0, sales: 0, items: 0 });
      a.net += s.net; a.sales++; a.items += s.n;
      var m = mix[s.employee] || (mix[s.employee] = {});
      s.items.forEach(function (it) { var x = m[it[0]] || (m[it[0]] = { qty: 0, rev: 0 }); x.qty += it[1]; x.rev += it[1] * it[2]; });
    });
    return { asOf: raw.asOf, updatedAt: raw.updatedAt, dataThrough: raw.dataThrough, sales: sales, emps: emps, weeks: weeks, all: all, mix: mix };
  }
  function tot(wk, emp) {
    var w = D.weeks[wk] || {}; var r = { net: 0, sales: 0, items: 0 };
    Object.keys(w).forEach(function (e) { if (emp === 'team' || e === emp) { r.net += w[e].net; r.sales += w[e].sales; r.items += w[e].items; } });
    return r;
  }
  function allTot(emp) {
    var r = { net: 0, sales: 0, items: 0 };
    Object.keys(D.all).forEach(function (e) { if (emp === 'team' || e === emp) { r.net += D.all[e].net; r.sales += D.all[e].sales; r.items += D.all[e].items; } });
    return r;
  }
  function mixOf(emp) {
    var out = {};
    Object.keys(D.mix).forEach(function (e) { if (emp !== 'team' && e !== emp) return; Object.keys(D.mix[e]).forEach(function (t) { var x = out[t] || (out[t] = { qty: 0, rev: 0 }); x.qty += D.mix[e][t].qty; x.rev += D.mix[e][t].rev; }); });
    return Object.keys(out).map(function (t) { return { type: t, qty: out[t].qty, rev: out[t].rev }; }).sort(function (a, b) { return b.rev - a.rev; });
  }

  // ---------- rendering ----------
  function render() {
    var cur = weekStart(D.asOf);
    if (!S.week) S.week = cur;
    var ws = S.week, we = addDays(ws, 6), isCur = ws === cur;
    var through = isCur && D.asOf < we ? D.asOf : we;
    var prev = addDays(ws, -7);
    var who = S.emp === 'team' ? 'Team' : S.emp;

    $('updated').textContent = 'Last updated ' + stamp(D.updatedAt) + (D.dataThrough ? ' · latest sale ' + D.dataThrough : '') + ' · as of ' + dow(D.asOf) + ' ' + md(D.asOf);

    // tabs
    var tabs = '<button class="tab' + (S.emp === 'team' ? ' on' : '') + '" data-emp="team">All / Team<small>' + money(tot(cur, 'team').net) + '</small></button>';
    D.emps.forEach(function (e) { tabs += '<button class="tab' + (S.emp === e ? ' on' : '') + '" data-emp="' + esc(e) + '">' + esc(e) + '<small>' + money(tot(cur, e).net) + '</small></button>'; });
    $('tabs').innerHTML = tabs;

    // week list
    var wl = Object.keys(D.weeks); if (wl.indexOf(cur) < 0) wl.push(cur);
    wl.sort().reverse();
    var wopts = wl.map(function (w) { return '<option value="' + w + '"' + (w === ws ? ' selected' : '') + '>' + md(w) + ' – ' + md(addDays(w, 6)) + (w === cur ? ' · this week' : '') + '</option>'; }).join('');

    var t = tot(ws, S.emp), lw = tot(prev, S.emp), at = allTot(S.emp);
    var h = '';

    h += '<section><div class="row2"><label class="sel">Employee<select id="empSel">' +
      '<option value="team"' + (S.emp === 'team' ? ' selected' : '') + '>All / Team</option>' +
      D.emps.map(function (e) { return '<option value="' + esc(e) + '"' + (S.emp === e ? ' selected' : '') + '>' + esc(e) + '</option>'; }).join('') +
      '</select></label><label class="sel">Pay week (Thu–Wed)<select id="weekSel">' + wopts + '</select></label></div></section>';

    h += '<section><h2>' + esc(who) + ' · ' + (isCur ? 'week to date' : 'pay week') + '</h2>' +
      '<p class="muted">Thu ' + md(ws) + ' to ' + (isCur ? 'today, ' + dow(through) + ' ' + md(through) + ' (pay week ends Wed ' + md(we) + ')' : 'Wed ' + md(we)) + '</p>' +
      '<div class="cards">' +
      card(money(t.net), isCur ? 'Week-to-date net' : 'Net for the week') +
      card(t.sales, 'Sales') + card(t.items, 'Items') +
      card(money(lw.net), 'Previous pay week', pct(t.net, lw.net) + ' ' + md(prev) + ' week') +
      '</div></section>';

    // by employee
    var rows = D.emps.map(function (e) { return { e: e, w: tot(ws, e), l: tot(prev, e), a: D.all[e] }; })
      .sort(function (x, y) { return y.w.net - x.w.net || y.a.net - x.a.net; });
    var tw = tot(ws, 'team'), tl = tot(prev, 'team'), ta = allTot('team');
    h += '<section><h2>By employee · ' + md(ws) + ' – ' + md(through) + '</h2><div class="scroll"><table><tr><th>Employee</th><th>Net</th><th>Sales</th><th>Items</th><th>Last week</th><th>All time</th></tr>' +
      rows.map(function (r) { return '<tr class="tap' + (S.emp === r.e ? ' me' : '') + '" data-emp="' + esc(r.e) + '"><td>' + esc(r.e) + '</td><td>' + money(r.w.net) + '</td><td>' + r.w.sales + '</td><td>' + r.w.items + '</td><td>' + money(r.l.net) + '</td><td>' + money(r.a.net) + '</td></tr>'; }).join('') +
      '<tr class="total tap" data-emp="team"><td>Team</td><td>' + money(tw.net) + '</td><td>' + tw.sales + '</td><td>' + tw.items + '</td><td>' + money(tl.net) + '</td><td>' + money(ta.net) + '</td></tr></table></div>';
    if (S.emp === 'team') {
      var mx = Math.max.apply(null, rows.map(function (r) { return r.w.net; }).concat([1]));
      h += '<div class="bars">' + rows.filter(function (r) { return r.w.net > 0; }).map(function (r) { return bar(r.e, r.w.net, mx, money(r.w.net), r.w.sales + ' sales'); }).join('') + '</div>';
    }
    h += '</section>';

    // overview
    var trendWeeks = wl.filter(function (w) { return w <= ws; }).slice(0, 10).reverse();
    var tmax = Math.max.apply(null, trendWeeks.map(function (w) { return tot(w, S.emp).net; }).concat([1]));
    var top = mixOf(S.emp).slice(0, 8);
    var rmax = top.length ? top[0].rev : 1;
    h += '<section><h2>' + esc(who) + ' overview</h2><div class="scroll"><table>' +
      '<tr><td>' + (isCur ? 'Week to date' : 'This pay week') + '</td><td>' + money(t.net) + ' · ' + t.sales + ' sales · ' + t.items + ' items</td></tr>' +
      '<tr><td>Last week</td><td>' + money(lw.net) + ' · ' + lw.sales + ' sales · ' + lw.items + ' items</td></tr>' +
      '<tr><td>All time</td><td>' + money(at.net) + ' · ' + at.sales + ' sales · ' + at.items + ' items</td></tr>' +
      '<tr><td>Average sale</td><td>' + (at.sales ? money(Math.round(at.net / at.sales)) : '$0') + '</td></tr></table></div>' +
      '<h3>Net per pay week</h3><div class="cols">' + trendWeeks.map(function (w) {
        var n = tot(w, S.emp).net;
        return '<div class="c' + (w === ws ? ' sel' : '') + '"><div class="n">' + money(n) + '</div><div class="bar" style="height:' + Math.max(2, Math.round(Math.max(n, 0) / tmax * 85)) + '%"></div><div class="n">' + md(w) + '</div></div>';
      }).join('') + '</div>' +
      '<h3>Top items, all time (by revenue)</h3><div class="bars">' + top.map(function (x) { return bar(x.type, x.rev, rmax, money(x.rev), x.qty + ' sold'); }).join('') + '</div></section>';

    // sales drill-down
    var list = D.sales.filter(function (s) { return s.date >= ws && s.date <= we && (S.emp === 'team' || s.employee === S.emp); });
    var adj = list.reduce(function (a, s) { return a + (s.ao ? 0 : s.adj); }, 0);
    var nao = list.filter(function (s) { return s.ao; }).length, aoSum = list.reduce(function (a, s) { return a + (s.ao ? s.net : 0); }, 0);
    var wi = {};
    list.forEach(function (s) { s.items.forEach(function (it) { var x = wi[it[0]] || (wi[it[0]] = { qty: 0, price: it[2] }); x.qty += it[1]; }); });
    var wiRows = Object.keys(wi).sort(function (a, b) { return wi[b].qty * wi[b].price - wi[a].qty * wi[a].price; });
    h += '<section><h2>Sales · ' + esc(who) + ' · ' + md(ws) + ' – ' + md(through) + '</h2><p class="muted">' + list.length + ' sales' + (adj ? ' · adjustments ' + signed(adj) : '') + (nao ? ' · incl. ' + nao + ' amount-only (' + signed(aoSum) + ')' : '') + ' · tap a sale for details</p>' +
      '<label class="muted"><input type="checkbox" id="rawTog"' + (S.raw ? ' checked' : '') + '> Expand all</label><div>' +
      list.map(function (s) { return saleHtml(s, S.raw); }).join('') + '</div>';
    if (wiRows.length) {
      h += '<h3>Items sold</h3><div class="scroll"><table><tr><th>Item</th><th>Qty</th><th>Price</th><th>Revenue</th></tr>' +
        wiRows.map(function (t2) { return '<tr><td>' + esc(t2) + '</td><td>' + wi[t2].qty + '</td><td>' + money(wi[t2].price) + '</td><td>' + money(wi[t2].qty * wi[t2].price) + '</td></tr>'; }).join('') + '</table></div>';
    }
    h += '</section>';

    // flagged
    var fl = D.sales.filter(function (s) { return s.flags.length && (S.emp === 'team' || s.employee === S.emp); });
    if (fl.length) {
      h += '<section><h2>Flagged sales · ' + esc(who) + ' (' + fl.length + ')</h2><p class="muted">Worth a second look, like shorts priced at $20 without jean or sweat, or an item with no price. All weeks.</p><div>' +
        fl.map(function (s) { return saleHtml(s, false, true); }).join('') + '</div></section>';
    }

    // all pay weeks
    h += '<section><h2>All pay weeks · ' + esc(who) + '</h2><div class="scroll"><table><tr><th>Pay week</th><th>Net</th><th>Sales</th><th>Items</th></tr>' +
      wl.map(function (w) { var x = tot(w, S.emp); return '<tr class="tap' + (w === ws ? ' me' : '') + '" data-week="' + w + '"><td>' + md(w) + ' – ' + md(addDays(w, 6)) + (w === cur ? ' (to date)' : '') + '</td><td>' + money(x.net) + '</td><td>' + x.sales + '</td><td>' + x.items + '</td></tr>'; }).join('') +
      '</table></div></section>';

    $('app').innerHTML = h;
  }
  function card(v, l, d) { return '<div class="card"><div class="v">' + esc(v) + '</div><div class="l">' + esc(l) + '</div>' + (d ? '<div class="d">' + esc(d) + '</div>' : '') + '</div>'; }
  function bar(label, v, max, disp, sub) {
    return '<div class="b"><span>' + esc(label) + '</span><span class="track"><span class="fill" style="display:block;width:' + Math.round(Math.max(v, 0) / max * 100) + '%"></span></span><span>' + esc(disp) + ' <span class="sub">' + esc(sub) + '</span></span></div>';
  }
  function saleHtml(s, open, showWeek) {
    var ao = !!s.ao;
    var items = ao ? '<b>Amount only</b> · ' + (s.net < 0 ? 'subtracted from' : 'added to') + ' ' + esc(s.employee) + '’s total'
      : s.items.map(function (it) { return it[1] + ' × ' + esc(it[0]) + ' @ ' + money(it[2]) + ' = ' + money(it[1] * it[2]); }).join('<br>');
    var list = s.items.reduce(function (a, it) { return a + it[1] * it[2]; }, 0);
    return '<details class="sale"' + (open ? ' open' : '') + '><summary><div><div class="who">' + esc(s.employee) + (ao ? '<span class="flag ao">Amount only</span>' : '') + (s.flags.length ? '<span class="flag">Check</span>' : '') + '</div><div class="when">' + dow(s.date) + ' ' + md(s.date) + ' · ' + esc(s.time) + ' · ' + (ao ? 'amount only, no items' : s.n + (s.n === 1 ? ' item' : ' items')) + '</div></div><div class="amt">' + money(s.net) + '</div></summary><div class="body">' +
      '<div>' + items + '</div>' +
      (ao ? '<div>Amount only <b>' + signed(s.net) + '</b> · net <b>' + money(s.net) + '</b></div>' : '<div>Items ' + money(list) + (s.adj ? ' · adjustment <b>' + signed(s.adj) + '</b>' : '') + ' · net <b>' + money(s.net) + '</b></div>') +
      '<div class="muted">Posted by ' + esc(s.sender) + '</div>' +
      (s.flags.length ? '<div>' + s.flags.map(function (f) { return '<span class="flag">' + esc(f) + '</span>'; }).join(' ') + '</div>' : '') +
      '<div class="raw">' + esc(s.raw) + '</div></div></details>';
  }

  // ---------- loading ----------
  function load() {
    $('refresh').disabled = true; $('refresh').textContent = 'Refreshing…';
    return fetch('data.json?cb=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (raw) {
        if (!raw || !Array.isArray(raw.sales)) throw new Error('Unexpected data');
        D = prepare(raw);
        if (S.emp !== 'team' && D.emps.indexOf(S.emp) < 0) S.emp = 'team';
        render();
      })
      .catch(function (e) {
        if (!D) $('app').innerHTML = '<p class="error">Couldn’t load the sales data (' + esc(e.message) + '). Check your connection and tap Refresh.</p>';
        else $('updated').textContent += ' · refresh failed';
      })
      .then(function () { $('refresh').disabled = false; $('refresh').textContent = 'Refresh'; });
  }

  document.addEventListener('click', function (ev) {
    var el = ev.target.closest ? ev.target.closest('[data-emp],[data-week]') : null;
    if (!el || !D) return;
    if (el.hasAttribute('data-emp')) { S.emp = el.getAttribute('data-emp'); }
    else { S.week = el.getAttribute('data-week'); }
    render();
    if (el.hasAttribute('data-week') || el.tagName === 'TR') window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  document.addEventListener('change', function (ev) {
    var t = ev.target;
    if (t.id === 'empSel') { S.emp = t.value; render(); }
    else if (t.id === 'weekSel') { S.week = t.value; render(); }
    else if (t.id === 'rawTog') { S.raw = t.checked; render(); }
  });
  $('refresh').addEventListener('click', load);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && D) load(); });
  load();
  if ('serviceWorker' in navigator) window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
})();
