/* Ads P&L Tracking: demo dashboard
   Reads data/data.json (dummy data) and recalculates everything in the browser. */
(function () {
  'use strict';

  var MAX_DAYS = 20;
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  var $ = function (id) { return document.getElementById(id); };

  // ---------- state ----------
  var data = null;            // loaded json
  var byDate = [];            // rows grouped by date index
  var breakEven = 2;          // ROAS break-even (200%)
  var applied = { start: 0, end: 0 };   // date indexes currently shown
  var filter = { store: -1, product: -1 };
  var charts = {};

  // ---------- helpers ----------
  function fmtDay(iso) {            // 2026-11-06 -> 6-Nov
    var p = iso.split('-');
    return parseInt(p[2], 10) + '-' + MONTHS[parseInt(p[1], 10) - 1];
  }
  function fmtLong(iso) {           // 2026-11-06 -> 6 Nov 2026
    var p = iso.split('-');
    return parseInt(p[2], 10) + ' ' + MONTHS[parseInt(p[1], 10) - 1] + ' ' + p[0];
  }
  function num0(n) { return Math.round(Math.abs(n)).toLocaleString('en-US'); }
  function eur0(n) { return (n < 0 ? '-' : '') + '€' + num0(n); }
  function pct(n, d) { return (n * 100).toFixed(d == null ? 1 : d) + '%'; }
  function dayDiff(a, b) { return b - a + 1; }

  function setText(id, text) { $(id).textContent = text; }

  // ---------- data ----------
  function indexData() {
    byDate = data.dates.map(function () { return []; });
    data.rows.forEach(function (r) { byDate[r[0]].push(r); });
  }

  function rowMatches(r) {
    if (filter.store !== -1 && r[1] !== filter.store) return false;
    if (filter.product !== -1 && r[2] !== filter.product) return false;
    return true;
  }

  // One entry per day in the applied range, with all totals for the current filters.
  function buildDays() {
    var days = [];
    for (var d = applied.start; d <= applied.end; d++) {
      var rev = 0, cogs = 0, fees = 0, ads = 0, orders = 0;
      var list = byDate[d];
      for (var i = 0; i < list.length; i++) {
        var r = list[i];
        if (!rowMatches(r)) continue;
        rev += r[3]; cogs += r[4]; fees += r[5]; ads += r[6]; orders += r[7];
      }
      var gross = rev - cogs;
      var net = gross - fees - ads;
      days.push({
        i: d, date: data.dates[d], rev: rev, cogs: cogs, gross: gross, fees: fees, ads: ads, net: net, orders: orders,
        cpa: orders > 0 ? ads / orders : null,
        roas: ads > 0 ? rev / ads : null,
        margin: rev > 0 ? net / rev : null,
        has: rev > 0 || ads > 0
      });
    }
    return days;
  }

  // products that have sales/ad rows for the chosen store inside the applied range
  function productsInScope() {
    var seen = {};
    for (var d = applied.start; d <= applied.end; d++) {
      var list = byDate[d];
      for (var i = 0; i < list.length; i++) {
        var r = list[i];
        if (filter.store !== -1 && r[1] !== filter.store) continue;
        seen[r[2]] = true;
      }
    }
    return Object.keys(seen).map(Number).sort(function (a, b) {
      return data.products[a].localeCompare(data.products[b]);
    });
  }

  // ---------- rendering ----------
  function renderAll() {
    var days = buildDays();
    var t = days.reduce(function (a, x) {
      a.rev += x.rev; a.cogs += x.cogs; a.fees += x.fees; a.ads += x.ads; a.net += x.net; a.orders += x.orders; return a;
    }, { rev: 0, cogs: 0, fees: 0, ads: 0, net: 0, orders: 0 });
    var any = days.some(function (x) { return x.has; });
    var bestDay = bestRevenueDay(days);

    renderShowing(days.length);
    $('emptyNotice').hidden = any;
    renderKpis(days, t, any, bestDay);
    renderCharts(days);
    renderTable(days, bestDay);
  }

  function bestRevenueDay(days) {
    var best = null;
    days.forEach(function (d) {
      if (d.rev > 0 && (!best || d.rev > best.rev)) best = d;
    });
    return best;
  }

  function renderShowing(n) {
    var s = filter.store === -1 ? 'all stores' : data.stores[filter.store];
    var p = filter.product === -1 ? 'all products' : data.products[filter.product];
    setText('showing', 'Showing: ' + s + ' · ' + p + ' · ' + n + (n === 1 ? ' day' : ' days') +
      ' (' + fmtDay(data.dates[applied.start]) + ' to ' + fmtDay(data.dates[applied.end]) + ')');
  }

  function renderKpis(days, t, any, bestDay) {
    var profit = $('kpiProfit');
    profit.textContent = eur0(t.net);
    profit.classList.toggle('loss', t.net < 0);
    setText('kpiMargin', t.rev > 0 ? pct(t.net / t.rev, 1) : '-');
    setText('kpiRevenue', eur0(t.rev));
    setText('kpiAds', eur0(t.ads));
    setText('kpiRoas', t.ads > 0 ? Math.round(t.rev / t.ads * 100) + '%' : '-');
    setText('kpiCpa', t.orders > 0 ? '€' + (t.ads / t.orders).toFixed(2) : '-');
    setText('kpiCpaSub', t.orders > 0 ? t.orders.toLocaleString('en-US') + ' orders' : '');

    sparkline('sparkProfit', days.map(function (d) { return d.net; }), '#007A6A');
    sparkline('sparkMargin', days.map(function (d) { return d.margin == null ? 0 : d.margin; }), '#007A6A');
    sparkline('sparkRevenue', days.map(function (d) { return d.rev; }), '#4285F4');
    sparkline('sparkAds', days.map(function (d) { return d.ads; }), '#111111');

    // best and worst day only look at days that actually have sales
    var sold = days.filter(function (d) { return d.rev > 0; });
    if (!sold.length) {
      setText('kpiBest', '-');
      setText('kpiBestSub', '');
      return;
    }
    var worst = sold[0];
    sold.forEach(function (d) {
      if (d.rev < worst.rev) worst = d;
    });
    setText('kpiBest', fmtDay(bestDay.date));
    $('kpiBestSub').innerHTML = fmtDay(bestDay.date) + ' ' + eur0(bestDay.rev) + '<br>Worst: ' + fmtDay(worst.date) + ' ' + eur0(worst.rev);
  }

  function sparkline(id, values, color) {
    var svg = $(id);
    var n = values.length;
    if (!n) { svg.innerHTML = ''; return; }
    var min = Math.min.apply(null, values), max = Math.max.apply(null, values);
    var span = max - min;
    var xy = values.map(function (v, i) {
      return [n === 1 ? 50 : (i / (n - 1)) * 100, span === 0 ? 15 : 26 - ((v - min) / span) * 22];
    });
    var pts = xy.map(function (p) { return p[0].toFixed(2) + ',' + p[1].toFixed(2); });
    var last = xy[n - 1];
    var gid = id + 'G';
    svg.innerHTML =
      '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="' + color + '" stop-opacity=".22"/>' +
      '<stop offset="1" stop-color="' + color + '" stop-opacity="0"/></linearGradient></defs>' +
      '<path class="area" d="M' + pts.join(' L') + ' L100,30 L0,30 Z" fill="url(#' + gid + ')" stroke="none"/>' +
      '<path d="M' + pts.join(' L') + '" stroke="' + color + '"/>' +
      '<path class="dot" d="M' + last[0].toFixed(2) + ',' + last[1].toFixed(2) + ' h0" stroke="' + color + '"/>';
  }

  // ---------- charts ----------
  function eurTick(v) { return '€' + Number(v).toLocaleString('en-US'); }

  function areaFill(rgb, alpha) {
    alpha = alpha == null ? 0.15 : alpha;
    return function (c) {
      var a = c.chart.chartArea;
      if (!a) return 'rgba(' + rgb + ', 0)';
      var g = c.chart.ctx.createLinearGradient(0, a.top, 0, a.bottom);
      g.addColorStop(0, 'rgba(' + rgb + ', ' + alpha + ')');
      g.addColorStop(1, 'rgba(' + rgb + ', 0)');
      return g;
    };
  }
  // draws a small value label above the highlighted (best) point of a chart
  var bestLabelPlugin = {
    id: 'bestLabel',
    afterDatasetsDraw: function (chart) {
      var cfg = chart.$best;
      if (!cfg || cfg.idx < 0) return;
      var pt = chart.getDatasetMeta(cfg.ds).data[cfg.idx];
      if (!pt || pt.skip) return;
      var ctx = chart.ctx, area = chart.chartArea;
      ctx.save();
      ctx.font = "700 11px 'Plus Jakarta Sans', system-ui, sans-serif";
      var w = ctx.measureText(cfg.text).width + 16, h = 22;
      var x = Math.min(Math.max(pt.x - w / 2, area.left), area.right - w);
      var y = pt.y - 13 - h;
      if (y < 2) y = pt.y + 13;
      ctx.fillStyle = 'rgba(8, 20, 42, .92)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, y, w, h, 6); else ctx.rect(x, y, w, h);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(cfg.text, x + w / 2, y + h / 2 + 0.5);
      ctx.restore();
    }
  };
  function legendByLine(chart) {
    var items = Chart.defaults.plugins.legend.labels.generateLabels(chart);
    items.forEach(function (it) {
      var c = chart.data.datasets[it.datasetIndex].borderColor;
      it.fillStyle = c; it.strokeStyle = c;
    });
    return items;
  }

  function makeCharts() {
    Chart.defaults.font.family = "'Plus Jakarta Sans', system-ui, sans-serif";
    Chart.defaults.font.size = 11;
    Chart.defaults.color = '#5d6b7c';
    Chart.register(bestLabelPlugin);
    var tt = Chart.defaults.plugins.tooltip;
    tt.backgroundColor = 'rgba(8, 20, 42, .94)';
    tt.titleFont = { weight: '700', size: 12 };
    tt.bodyFont = { size: 12 };
    tt.footerFont = { weight: '600', size: 11 };
    tt.cornerRadius = 8;
    tt.padding = 12;
    tt.usePointStyle = true;
    tt.caretSize = 0;

    var common = {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      animation: { duration: 350 },
      plugins: { tooltip: { padding: 10, boxPadding: 4 } }
    };

    charts.revenue = new Chart($('chartRevenue'), {
      type: 'line',
      data: { labels: [], datasets: [
        { label: 'Revenue', data: [], borderColor: '#3f6e9a', backgroundColor: areaFill('63, 110, 154'), fill: 'origin', tension: 0.4, pointRadius: 3, pointHoverRadius: 5, pointBackgroundColor: '#3f6e9a', pointBorderColor: '#fff', pointBorderWidth: 1, borderWidth: 2.5 },
        { label: 'Net Profit', data: [], borderColor: '#0f7b6c', backgroundColor: areaFill('15, 123, 108'), fill: 'origin', tension: 0.4, pointRadius: 3, pointHoverRadius: 5, pointBackgroundColor: '#0f7b6c', pointBorderColor: '#fff', pointBorderWidth: 1, borderWidth: 2.5 }
      ] },
      options: Object.assign({}, common, {
        plugins: {
          legend: { position: 'top', align: 'end', labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8, generateLabels: legendByLine } },
          tooltip: { padding: 12, boxPadding: 4, callbacks: {
            label: function (c) { return ' ' + c.dataset.label + ': ' + eur0(c.parsed.y); },
            footer: function (items) {
              var d = lastDays[items[0].dataIndex];
              if (!d) return '';
              var f = d.rev > 0 ? 'Net margin: ' + pct(d.net / d.rev, 1) : '';
              return d.i === bestIdx ? (f ? f + '  ·  ' : '') + 'Best day' : f;
            }
          } }
        },
        scales: {
          x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 8 } },
          y: { grid: { color: '#f1f4f8' }, ticks: { callback: eurTick } }
        }
      })
    });

    charts.cost = new Chart($('chartCost'), {
      type: 'bar',
      data: { labels: [], datasets: [
        { label: 'COGS %', data: [], backgroundColor: '#3e6f9e', stack: 's' },
        { label: 'Fees %', data: [], backgroundColor: '#93b7d9', stack: 's' },
        { label: 'Ads Spent %', data: [], backgroundColor: '#5f83ad', stack: 's' }
      ] },
      options: Object.assign({}, common, {
        plugins: {
          legend: { position: 'top', align: 'end', labels: { boxWidth: 12, boxHeight: 12 } },
          tooltip: { padding: 10, boxPadding: 4, callbacks: { label: function (c) { return ' ' + c.dataset.label + ': ' + c.parsed.y.toFixed(1) + '%'; } } }
        },
        scales: {
          x: { stacked: true, grid: { display: false }, ticks: { maxRotation: 55, minRotation: 55, autoSkip: false } },
          y: { stacked: true, grid: { color: '#f1f4f8' }, ticks: { callback: function (v) { return v + '%'; } }, beginAtZero: true }
        }
      })
    });

    charts.roas = new Chart($('chartRoas'), {
      type: 'line',
      data: { labels: [], datasets: [
        { label: 'ROAS', data: [], borderColor: '#5b8def', backgroundColor: areaFill('91, 141, 239', 0.12), fill: 'origin', tension: 0.4, pointRadius: 0, pointHoverRadius: 5, pointBorderColor: '#fff', pointBorderWidth: 1.5, borderWidth: 2 },
        { label: 'Break-even', data: [], borderColor: '#ef8a8a', borderDash: [6, 5], pointRadius: 0, pointHoverRadius: 0, borderWidth: 2 }
      ] },
      options: Object.assign({}, common, {
        plugins: {
          legend: { position: 'top', align: 'end', labels: { boxWidth: 22, boxHeight: 2 } },
          tooltip: { padding: 10, boxPadding: 4, callbacks: { label: function (c) { return ' ' + c.dataset.label + ': ' + Math.round(c.parsed.y) + '%'; } } }
        },
        scales: {
          x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 8 } },
          y: { grid: { color: '#f1f4f8' }, beginAtZero: true, ticks: { callback: function (v) { return v + '%'; } } }
        }
      })
    });
  }

  var lastDays = [], bestIdx = -1;

  function renderCharts(days) {
    lastDays = days;
    var best = null;
    days.forEach(function (d) { if (d.rev > 0 && (!best || d.rev > best.rev)) best = d; });
    bestIdx = best ? best.i : -1;
    var labels = days.map(function (d) { return fmtDay(d.date); });

    charts.revenue.data.labels = labels;
    charts.revenue.data.datasets[0].data = days.map(function (d) { return Math.round(d.rev); });
    charts.revenue.data.datasets[1].data = days.map(function (d) { return Math.round(d.net); });
    var rd = charts.revenue.data.datasets[0];
    rd.pointRadius = days.map(function (d) { return d.i === bestIdx ? 7 : 3; });
    rd.pointBackgroundColor = days.map(function (d) { return d.i === bestIdx ? '#f5b301' : '#3f6e9a'; });
    charts.revenue.$best = best ? { ds: 0, idx: days.indexOf(best), text: eur0(best.rev) } : null;
    var maxRev = best ? best.rev : 0;
    charts.revenue.options.scales.y.suggestedMax = maxRev * 1.12;
    charts.revenue.update();

    charts.cost.data.labels = labels;
    charts.cost.data.datasets[0].data = days.map(function (d) { return d.rev > 0 ? d.cogs / d.rev * 100 : 0; });
    charts.cost.data.datasets[1].data = days.map(function (d) { return d.rev > 0 ? d.fees / d.rev * 100 : 0; });
    charts.cost.data.datasets[2].data = days.map(function (d) { return d.rev > 0 ? d.ads / d.rev * 100 : 0; });
    charts.cost.update();

    charts.roas.data.labels = labels;
    charts.roas.data.datasets[0].data = days.map(function (d) { return d.roas == null ? null : d.roas * 100; });
    charts.roas.data.datasets[1].data = days.map(function () { return breakEven * 100; });
    var bestR = null;
    days.forEach(function (d) { if (d.roas != null && (!bestR || d.roas > bestR.roas)) bestR = d; });
    var rIdx = bestR ? days.indexOf(bestR) : -1;
    var rd2 = charts.roas.data.datasets[0];
    rd2.pointRadius = days.map(function (d, i) { return i === rIdx ? 7 : 0; });
    rd2.pointBackgroundColor = days.map(function (d, i) { return i === rIdx ? '#f5b301' : '#5b8def'; });
    charts.roas.$best = bestR ? { ds: 0, idx: rIdx, text: Math.round(bestR.roas * 100) + '%' } : null;
    charts.roas.options.scales.y.suggestedMax = Math.max(breakEven * 100 * 2.5, bestR ? bestR.roas * 100 * 1.18 : 0);
    charts.roas.update();
  }

  // ---------- table ----------
  function cell(n) {
    return '<td class="num"><div><span>€</span><span>' + (n === 0 ? '-' : num0(n)) + '</span></div></td>';
  }

  function grossCell(n) {
    var loss = n < 0;
    var value = n === 0 ? '-' : (loss ? '(' + num0(n) + ')' : num0(n));
    return '<td class="num gross' + (loss ? ' loss' : '') + '"><div><span>€</span><span>' + value + '</span></div></td>';
  }

  function marginMeter(v) {
    if (v == null) return '';
    var circumference = 100.53;
    var progress = Math.max(0, Math.min(1, v / 0.3));
    var offset = circumference * (1 - progress);
    var status = v < 0 ? ' negative' : (v < 0.22 ? ' warning' : '');
    return '<div class="margin-meter' + status + '">' +
      '<svg class="margin-ring" viewBox="0 0 40 40" aria-hidden="true">' +
      '<circle class="ring-track" cx="20" cy="20" r="16"></circle>' +
      '<circle class="ring-progress" cx="20" cy="20" r="16" stroke-dasharray="100.53" stroke-dashoffset="' + offset.toFixed(2) + '" transform="rotate(-90 20 20)"></circle>' +
      (v < 0 ? '<circle class="ring-negative-dot" cx="20" cy="4" r="2.5"></circle>' : '') +
      '</svg><span class="margin-value">' + pct(v, 1) + '</span></div>';
  }

  function roasMeter(v) {
    if (v == null) return '';
    var max = breakEven * 2.5;
    var position = Math.max(0, Math.min(1, v / max)) * 100;
    var status = v < breakEven ? ' bad' : (v < max * 0.6 ? ' warning' : '');
    return '<div class="roas-meter' + status + '">' +
      '<span class="roas-track" aria-hidden="true">' +
      '<i style="left:' + position.toFixed(1) + '%"></i>' +
      '<b style="left:' + (breakEven / max * 100).toFixed(1) + '%"></b>' +
      '</span><span class="roas-value">' + Math.round(v * 100) + '%</span></div>';
  }

  function renderTable(days, bestDay) {
    var html = days.map(function (d, i) {
      var loss = d.net < 0;
      var netTxt = d.net === 0 ? '-' : (loss ? '(' + num0(d.net) + ')' : num0(d.net));
      return '<tr' + (d.has ? '' : ' class="zero"') + '>' +
        '<td class="idx">' + (i + 1) + '</td>' +
        '<td class="date">' + fmtDay(d.date) + (d === bestDay ? '<span class="best-day-tag">Best Day</span>' : '') + '</td>' +
        cell(d.rev) + cell(d.cogs) + grossCell(d.gross) + cell(d.fees) + cell(d.ads) +
        '<td class="num net' + (loss ? ' loss' : '') + '"><div><span>€</span><span>' + netTxt + '</span></div></td>' +
        '<td class="pct roas-column">' + roasMeter(d.roas) + '</td>' +
        '<td class="pct">' + marginMeter(d.margin) + '</td>' +
        '</tr>';
    }).join('');
    $('dailyBody').innerHTML = html;
  }

  // ---------- filters: store + product ----------
  function fillStoreSelect() {
    var sel = $('storeSelect');
    sel.innerHTML = '<option value="-1">All store</option>' +
      data.stores.map(function (s, i) { return '<option value="' + i + '">' + s + '</option>'; }).join('');
    sel.value = String(filter.store);
    sel.addEventListener('change', function () {
      filter.store = parseInt(sel.value, 10);
      filter.product = -1;               // product list depends on the store, so reset it
      refreshProductList();
      renderAll();
    });
  }

  var comboItems = [];
  var comboActive = 0;

  function refreshProductList() {
    comboItems = productsInScope();
    // if the chosen product is no longer in scope, fall back to All products
    if (filter.product !== -1 && comboItems.indexOf(filter.product) === -1) filter.product = -1;
    setText('productBtnText', filter.product === -1 ? 'All products' : data.products[filter.product]);
    $('productBtnText').parentNode.title = filter.product === -1 ? '' : data.products[filter.product];
    drawProductList($('productSearch').value);
  }

  function drawProductList(query) {
    var q = (query || '').trim().toLowerCase();
    var items = comboItems.filter(function (p) { return !q || data.products[p].toLowerCase().indexOf(q) !== -1; });
    var html = '';
    if (!q || 'all products'.indexOf(q) !== -1) {
      html += '<li role="option" data-p="-1" class="' + (filter.product === -1 ? 'selected' : '') + '">All products</li>';
    }
    items.forEach(function (p) {
      html += '<li role="option" data-p="' + p + '" class="' + (filter.product === p ? 'selected' : '') + '">' + escapeHtml(data.products[p]) + '</li>';
    });
    if (!items.length && q) html += '<li class="none">No products match "' + escapeHtml(query) + '"</li>';
    $('productList').innerHTML = html;
    setText('productCount', comboItems.length + ' products with sales in this selection');
    comboActive = 0;
    highlightActive();
  }

  function highlightActive() {
    var lis = $('productList').querySelectorAll('li[data-p]');
    lis.forEach(function (li, i) { li.classList.toggle('active', i === comboActive); });
    if (lis[comboActive]) lis[comboActive].scrollIntoView({ block: 'nearest' });
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function openCombo() {
    $('productPanel').hidden = false;
    $('productBtn').setAttribute('aria-expanded', 'true');
    $('productSearch').value = '';
    drawProductList('');
    $('productSearch').focus();
  }
  function closeCombo() {
    $('productPanel').hidden = true;
    $('productBtn').setAttribute('aria-expanded', 'false');
  }
  function chooseProduct(p) {
    filter.product = p;
    setText('productBtnText', p === -1 ? 'All products' : data.products[p]);
    $('productBtn').title = p === -1 ? '' : data.products[p];
    closeCombo();
    renderAll();
  }

  function initCombo() {
    $('productBtn').addEventListener('click', function () {
      if ($('productPanel').hidden) openCombo(); else closeCombo();
    });
    $('productSearch').addEventListener('input', function (e) { drawProductList(e.target.value); });
    $('productSearch').addEventListener('keydown', function (e) {
      var lis = $('productList').querySelectorAll('li[data-p]');
      if (e.key === 'ArrowDown') { e.preventDefault(); comboActive = Math.min(comboActive + 1, lis.length - 1); highlightActive(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); comboActive = Math.max(comboActive - 1, 0); highlightActive(); }
      else if (e.key === 'Enter') { e.preventDefault(); if (lis[comboActive]) chooseProduct(parseInt(lis[comboActive].getAttribute('data-p'), 10)); }
      else if (e.key === 'Escape') { closeCombo(); $('productBtn').focus(); }
    });
    $('productList').addEventListener('click', function (e) {
      var li = e.target.closest('li[data-p]');
      if (li) chooseProduct(parseInt(li.getAttribute('data-p'), 10));
    });
    document.addEventListener('click', function (e) {
      if (!$('productCombo').contains(e.target)) closeCombo();
    });
  }

  // ---------- filters: dates + Refresh Data ----------
  function isoToIndex(iso) { return data.dates.indexOf(iso); }

  function showError(msg) {
    var el = $('rangeError');
    el.textContent = msg || '';
    el.hidden = !msg;
  }

  function initDates() {
    var first = data.dates[0], last = data.dates[data.dates.length - 1];
    ['startDate', 'endDate'].forEach(function (id) { $(id).min = first; $(id).max = last; });
    $('startDate').value = data.dates[applied.start];
    $('endDate').value = data.dates[applied.end];
    setText('rangeHint', 'Pick your dates, then click Refresh Data.');
    ['startDate', 'endDate'].forEach(function (id) {
      $(id).addEventListener('change', function () { showError(''); });
    });
  }

  function validateRange() {
    var s = $('startDate').value, e = $('endDate').value;
    if (!s || !e) return { error: 'Please choose both a start and an end date.' };
    var si = isoToIndex(s), ei = isoToIndex(e);
    if (si === -1 || ei === -1) {
      return { error: 'Dates must be between ' + fmtLong(data.dates[0]) + ' and ' + fmtLong(data.dates[data.dates.length - 1]) + '.' };
    }
    if (si > ei) return { error: 'The start date must be on or before the end date.' };
    if (dayDiff(si, ei) > MAX_DAYS) return { error: 'You can pick up to ' + MAX_DAYS + ' days at a time.' };
    return { start: si, end: ei };
  }

  function nowStamp() {
    var d = new Date();
    var hh = String(d.getHours()).padStart(2, '0'), mm = String(d.getMinutes()).padStart(2, '0');
    return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear() + ', ' + hh + ':' + mm;
  }

  // number of data rows behind the current filters and applied dates
  function countRows() {
    var n = 0;
    for (var d = applied.start; d <= applied.end; d++) {
      byDate[d].forEach(function (r) { if (rowMatches(r)) n++; });
    }
    return n;
  }

  var refreshTimer = null;
  function showRefreshToast(msg) {
    var t = $('refreshToast');
    setText('refreshToastText', msg);
    t.hidden = false;
    t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(function () { t.hidden = true; }, 3500);
  }

  function initRefresh() {
    var btn = $('btnRefresh');
    var icon = btn.querySelector('svg');
    btn.addEventListener('click', function () {
      var res = validateRange();
      if (res.error) { showError(res.error); return; }
      showError('');
      btn.disabled = true;
      icon.classList.add('spin');
      // short delay so it feels like a real fetch
      setTimeout(function () {
        applied.start = res.start;
        applied.end = res.end;
        refreshProductList();
        renderAll();
        setText('lastSynced', nowStamp());
        icon.classList.remove('spin');
        btn.disabled = false;
        var n = countRows();
        showRefreshToast(n.toLocaleString('en-US') + (n === 1 ? ' record' : ' records') + ' updated for ' +
          fmtDay(data.dates[applied.start]) + ' to ' + fmtDay(data.dates[applied.end]));
      }, 650);
    });
  }

  // ---------- Full Re-Sync notification (simulated) ----------
  function initResync() {
    var box = $('resyncToast'), bar = $('resyncBar'), closeBtn = $('resyncClose');
    var timers = [];

    function reset() {
      timers.forEach(clearTimeout); timers = [];
      bar.style.transition = 'none'; bar.style.width = '0%';
      void bar.offsetWidth; bar.style.transition = '';
      $('resyncResult').hidden = true;
      closeBtn.disabled = true;
      setText('resyncMsg', 'Refreshing the Database. Please wait...');
    }
    function close() { box.hidden = true; $('btnResync').focus(); }

    $('btnResync').addEventListener('click', function () {
      clearTimeout(refreshTimer);
      $('refreshToast').hidden = true;
      reset();
      box.hidden = false;
      box.style.animation = 'none'; void box.offsetWidth; box.style.animation = '';
      [10, 35, 60, 85].forEach(function (w, i) {
        timers.push(setTimeout(function () { bar.style.width = w + '%'; }, 150 + i * 900));
      });
      timers.push(setTimeout(function () {
        bar.style.width = '100%';
        var lines = data.rows.length.toLocaleString('en-US');
        var camp = Math.round(data.rows.length * 0.29).toLocaleString('en-US');
        setText('resyncMsg', 'Database refreshed.');
        var r = $('resyncResult');
        r.textContent = lines + ' order line items and ' + camp + ' campaign-days updated.';
        r.hidden = false;
        setText('lastSynced', nowStamp());
        closeBtn.disabled = false;
      }, 3900));
    });

    closeBtn.addEventListener('click', close);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !box.hidden && !closeBtn.disabled) close();
    });
  }

  // ---------- boot ----------
  function boot() {
    fetch('data/data.json')
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (json) {
        data = json;
        breakEven = (data.meta && data.meta.breakEvenRoas) || 2;
        indexData();
        applied.start = 0;
        applied.end = data.dates.length - 1;
        var ls = data.meta.lastSynced.split('T');
        setText('lastSynced', fmtLong(ls[0]) + ', ' + ls[1].slice(0, 5));
        initDates();
        fillStoreSelect();
        initCombo();
        initRefresh();
        initResync();
        makeCharts();
        refreshProductList();
        renderAll();
      })
      .catch(function (err) {
        document.querySelector('.page').insertAdjacentHTML('afterbegin',
          '<div class="notice" style="margin-top:20px">Could not load data/data.json (' + escapeHtml(err.message) +
          '). Open this page through a web server or deploy it, not by double clicking the file.</div>');
      });
  }

  boot();
})();
