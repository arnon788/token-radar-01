// Token Radar, radar-2 dashboard. It reads window.RADAR (written beside dashboard/ by main.ts)
// and renders the ranked board, a filterable table, a per-protocol detail drawer with the model's
// own inputs and the protocol's farm plan. No network: every byte it shows is in data.js.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var PAGE_SIZE = 25;
  var state = { q: '', category: 'all', chain: 'all', band: 'all', tab: 'pre-token', sort: 'implied', dir: -1, page: 1, selected: null };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtRatio(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return n.toFixed(2) + 'x';
  }
  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }

  // The model in one function: the page recomputes a row from the snapshot figures and checks the
  // number board.json carries, so the page's code and the board's data are visibly the same
  // arithmetic. radar-2: log-normalised TVL, clipped growth, log-normalised age, then a floor
  // of $100M plus score times $9.9B, forced strictly decreasing down the board like main.ts does.
  function rawImpliedOf(row, model) {
    var tvlNorm = (Math.log10(row.tvl_usd) - model.tvl_log_min) / (model.tvl_log_max - model.tvl_log_min);
    var growth = clamp(row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d, model.growth_floor, model.growth_cap);
    var growthNorm = (growth - model.growth_floor) / (model.growth_cap - model.growth_floor);
    var age = row.age_days === null || row.age_days === undefined ? model.unknown_age_days : row.age_days;
    var ageNorm = (Math.log1p(age) - model.age_log_min) / (model.age_log_max - model.age_log_min);
    var score = model.tvl_weight * tvlNorm + model.growth_weight * growthNorm + model.age_weight * ageNorm;
    return Math.floor(model.implied_base + score * model.implied_range);
  }
  var IMPLIED = (function () {
    var map = {};
    var ordered = DATA.rows.slice().sort(function (a, b) {
      var av = rawImpliedOf(a, DATA.model), bv = rawImpliedOf(b, DATA.model);
      return bv - av || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0);
    });
    var prev = null;
    ordered.forEach(function (r) {
      var v = rawImpliedOf(r, DATA.model);
      if (prev !== null && v >= prev) v = prev - 1;
      prev = v;
      map[r.slug] = v;
    });
    return map;
  })();
  function impliedOf(row) { return IMPLIED[row.slug]; }
  function scoreParts(row, model) {
    var tvlNorm = (Math.log10(row.tvl_usd) - model.tvl_log_min) / (model.tvl_log_max - model.tvl_log_min);
    var growth = clamp(row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d, model.growth_floor, model.growth_cap);
    var growthNorm = (growth - model.growth_floor) / (model.growth_cap - model.growth_floor);
    var age = row.age_days === null || row.age_days === undefined ? model.unknown_age_days : row.age_days;
    var ageNorm = (Math.log1p(age) - model.age_log_min) / (model.age_log_max - model.age_log_min);
    return { tvlNorm: tvlNorm, growthNorm: growthNorm, ageNorm: ageNorm, growth: growth, age: age };
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('band')) state.band = params.get('band');
    if (params.get('tab')) state.tab = params.get('tab');
    if (params.get('page')) state.page = Math.max(1, parseInt(params.get('page'), 10) || 1);
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.band !== 'all') params.set('band', state.band);
    if (state.tab !== 'pre-token') params.set('tab', state.tab);
    if (state.page > 1) params.set('page', String(state.page));
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function bandOf(r) {
    if (r.tvl_usd < DATA.floor_usd) return 'below';
    if (r.tvl_usd < 500e6) return 'mid';
    return 'large';
  }
  function rows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && !(r.chains || []).includes(state.chain)) return false;
      if (state.band !== 'all' && bandOf(r) !== state.band) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (key === 'ratio') { av = a.implied_per_tvl; bv = b.implied_per_tvl; }
      else if (key === 'score') { av = a.score; bv = b.score; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('span', { class: 'brand-name', text: 'Token Radar' })),
      el('div', { class: 'top-meta' },
        el('span', { text: 'Snapshot ' + DATA.as_of }),
        el('span', { text: 'DefiLlama protocol index' }),
        el('span', { text: DATA.model_version + ' model' })
      )
    );
  }

  function lede() {
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', { text: DATA.watchlist_size + ' watchlist protocols, ranked by implied value' }),
        el('p', { text: 'The watchlist is the floor: every protocol with at least $' + Math.round(DATA.floor_usd / 1e6) + 'M of TVL and no token on record. The early radar adds ' + DATA.early_size + ' pre-token protocols below that floor. Implied value is a model, not a promise.' })
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
        el('div', { class: 'fact' }, el('span', { text: 'Pre-token rows scored' }), el('b', { text: String(DATA.board_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Early rows below the floor' }), el('b', { text: String(DATA.early_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Strict pool screened' }), el('b', { text: String(DATA.strict_pool_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Above floor, left off board' }), el('b', { text: String(DATA.excluded_above_floor.length) })),
        el('div', { class: 'fact' }, el('span', { text: 'Live-token protocols set aside' }), el('b', { text: String(DATA.live_size) }))
      )
    );
  }

  function spotlight() {
    var top = DATA.rows.slice(0, 10);
    var items = top.map(function (r) {
      return el('li', null,
        el('button', { type: 'button', class: 'spot', onclick: function () { openDetail(r.slug); } },
          el('span', { class: 'spot-rank num', text: '#' + r.rank }),
          el('span', { class: 'spot-name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' · ' + fmtUsd(r.tvl_usd) + ' TVL' })),
          el('span', { class: 'spot-value num', text: fmtUsd(r.implied_value_usd) })
        ));
    });
    return el('section', { class: 'panel spotlight' },
      el('h2', { text: 'Top 10 spotlight' }),
      el('p', { class: 'sub', text: 'The strongest implied values on the board. Select one for its model and farm plan.' }),
      el('ol', { class: 'spots' }, items)
    );
  }

  function catDist() {
    var counts = {};
    DATA.rows.forEach(function (r) { var c = r.category || 'Other'; counts[c] = (counts[c] || 0) + 1; });
    var entries = Object.keys(counts).map(function (c) { return { c: c, n: counts[c] }; }).sort(function (a, b) { return b.n - a.n; });
    var max = entries.length ? entries[0].n : 1;
    var shown = entries.slice(0, 8);
    var bars = shown.map(function (e) {
      return el('div', { class: 'cat-row' },
        el('span', { class: 'cat-name', text: e.c }),
        el('span', { class: 'cat-bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(2, Math.round((e.n / max) * 100)) + '%' })),
        el('span', { class: 'cat-n num', text: String(e.n) })
      );
    });
    return el('section', { class: 'panel catdist' },
      el('h2', { text: 'Board by category' }),
      el('p', { class: 'sub', text: entries.length + ' categories on the board. Risk Curators lead; the long tail is where the early radar earns its keep.' }),
      el('div', { class: 'cat-bars' }, bars)
    );
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chainCounts = {};
    DATA.rows.forEach(function (r) { (r.chains || []).forEach(function (ch) { chainCounts[ch] = (chainCounts[ch] || 0) + 1; }); });
    var chains = Object.keys(chainCounts).sort(function (a, b) { return chainCounts[b] - chainCounts[a]; }).slice(0, 12);
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; state.page = 1; writeHash(); render(); });
    var select = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
    );
    select.addEventListener('change', function () { state.category = select.value; state.page = 1; writeHash(); render(); });
    var chainSel = el('select', { id: 'chain', 'aria-label': 'Filter by chain' },
      el('option', { value: 'all', text: 'All chains' }),
      chains.map(function (c) { return el('option', { value: c, text: c + ' (' + chainCounts[c] + ')', selected: c === state.chain ? 'selected' : null }); })
    );
    chainSel.addEventListener('change', function () { state.chain = chainSel.value; state.page = 1; writeHash(); render(); });
    var bandSel = el('select', { id: 'band', 'aria-label': 'Filter by TVL band' },
      el('option', { value: 'all', text: 'All TVL bands' }),
      el('option', { value: 'below', text: 'Below $50M (early)', selected: state.band === 'below' ? 'selected' : null }),
      el('option', { value: 'mid', text: '$50M – $500M', selected: state.band === 'mid' ? 'selected' : null }),
      el('option', { value: 'large', text: '$500M and up', selected: state.band === 'large' ? 'selected' : null })
    );
    bandSel.addEventListener('change', function () { state.band = bandSel.value; state.page = 1; writeHash(); render(); });
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; state.page = 1; render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { state.tab = 'live'; render(); } });
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), select),
      el('div', { class: 'field' }, el('label', { for: 'chain', text: 'Chain' }), chainSel),
      el('div', { class: 'field' }, el('label', { for: 'band', text: 'TVL band' }), bandSel),
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Token status' }), el('div', { class: 'tabs' }, pre, live)),
      el('span', { class: 'count', id: 'count', text: '' })
    );
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' v' : ' ^' }) : null
      )
    );
  }

  function clearFilters() {
    state.q = ''; state.category = 'all'; state.chain = 'all'; state.band = 'all'; state.page = 1; writeHash(); render();
  }

  function pager(total, pages) {
    var items = [];
    var prev = el('button', { type: 'button', class: 'button', text: 'Prev', disabled: state.page <= 1 ? 'disabled' : null, onclick: function () { if (state.page > 1) { state.page -= 1; writeHash(); render(); } } });
    items.push(prev);
    for (var p = 1; p <= pages; p++) {
      (function (page) {
        items.push(el('button', { type: 'button', class: 'button' + (page === state.page ? ' primary' : ''), text: String(page), 'aria-pressed': page === state.page ? 'true' : 'false', onclick: function () { state.page = page; writeHash(); render(); } }));
      })(p);
    }
    var next = el('button', { type: 'button', class: 'button', text: 'Next', disabled: state.page >= pages ? 'disabled' : null, onclick: function () { if (state.page < pages) { state.page += 1; writeHash(); render(); } } });
    items.push(next);
    return el('div', { class: 'pager' }, items);
  }

  function boardTable() {
    var filtered = rows();
    var list = sortedRows(filtered);
    var pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    if (state.page > pages) state.page = pages;
    var count = document.getElementById('count');
    if (count) count.textContent = list.length + ' rows shown · page ' + state.page + ' of ' + pages;
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category, chain or TVL band to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: clearFilters })
      ));
    }
    var pageRows = list.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);
    var maxLog = Math.log10(DATA.rows[0].implied_value_usd);
    var minLog = Math.log10(DATA.rows[DATA.rows.length - 1].implied_value_usd);
    var tbody = el('tbody');
    pageRows.forEach(function (r) {
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var barPct = Math.max(3, Math.round(((Math.log10(r.implied_value_usd) - minLog) / (maxLog - minLog)) * 100));
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num', text: String(r.rank) }),
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name }),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }),
          el('span', { class: 'sub why', text: r.why })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: growth }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + barPct + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) })
        )),
        el('td', { class: 'num', text: fmtRatio(r.implied_per_tvl) }),
        el('td', null, el('span', { class: 'status', text: 'no token on record' }))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Pre-token protocols, strongest implied value first. Bars use a log scale, so the tail stays readable. Select a row for its model and farm plan.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            sortHeader('implied', 'Implied value'),
            sortHeader('ratio', 'Implied / TVL'),
            el('th', { scope: 'col', text: 'Token' })
          )),
          tbody
        )
      ),
      pager(list.length, pages)
    );
  }

  function liveTable() {
    var count = document.getElementById('count');
    if (count) count.textContent = DATA.live.length + ' live-token protocols';
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      var ratio = r.tvl_usd > 0 && r.mcap_usd !== null ? r.mcap_usd / r.tvl_usd : null;
      tbody.appendChild(el('tr', null,
        el('td', { class: 'num', text: 'live' }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', { class: 'num', text: fmtRatio(ratio) }),
        el('td', null, el('span', { class: 'status', text: 'already trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking. Market caps of zero or below are left out as bad records.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Mcap / TVL' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody
        )
      )
    );
  }

  function modelPanel() {
    var m = DATA.model;
    var excluded = DATA.excluded_above_floor.join(', ');
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How implied value is computed (radar-2)' }),
      el('p', { class: 'sub', text: 'Every row is scored by one function of the snapshot figures. No protocol name is special-cased, and no row is hand-picked.' }),
      el('div', { class: 'formula' },
        'score = 0.50 x tvl_norm + 0.30 x growth_norm + 0.20 x age_norm\n' +
        'tvl_norm = (log10(tvl) - ' + m.tvl_log_min.toFixed(4) + ') / (' + m.tvl_log_max.toFixed(4) + ' - ' + m.tvl_log_min.toFixed(4) + ')\n' +
        'growth_norm = (clamp(change_7d, -30, +50) + 30) / 80\n' +
        'age_norm = (log1p(age) - ' + m.age_log_min.toFixed(4) + ') / (' + m.age_log_max.toFixed(4) + ' - ' + m.age_log_min.toFixed(4) + ')\n' +
        'implied = floor(100,000,000 + score x 9,900,000,000), forced strictly decreasing down the board'
      ),
      el('p', { class: 'sub', text: 'The log bounds come from the eligible pool itself: TVL ' + fmtUsd(m.pool_min_tvl) + ' to ' + fmtUsd(m.pool_max_tvl) + ', age ' + m.pool_min_age + ' to ' + m.pool_max_age + ' days. A missing seven-day change counts as 0%; a missing listed date counts as ' + m.unknown_age_days + ' days, the strict pool median age. The strict pool holds ' + DATA.strict_pool_size + ' rankable protocols; the board carries ' + DATA.board_size + ' of them (40 watchlist + ' + DATA.early_size + ' early).' }),
      el('p', { class: 'sub', text: 'Rankable means: no token on record (market cap, CoinGecko id and symbol all null), the category is not Bridge, Canonical Bridge, Liquid Staking, Liquid Restaking, Restaked BTC or CEX, the name does not end in a version marker, holds no whole word wrapped, staked or staking, and does not start with Binance, Coinbase, Bybit, Kraken, Bitget, OKX, Bitfinex or Gemini.' }),
      el('p', { class: 'sub', text: 'Left off the board, though rankable and above the $50M floor: ' + excluded + '. The snapshot carries no parent-protocol field, so their absence from the watchlist cannot be checked here; they are named rather than guessed about.' }),
      el('p', { class: 'sub', text: '"No token on record" is a statement about the record, not a claim about what a protocol holds. A protocol on this board may still hold a token the record does not carry. Implied value is a model estimate, not a price and not a promise that a token will launch.' })
    );
  }

  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); });

  function livePeer(row) {
    var peers = DATA.live.filter(function (l) { return l.category === row.category; });
    if (peers.length === 0) return null;
    peers.sort(function (a, b) { return (b.mcap_usd || 0) - (a.mcap_usd || 0); });
    return peers[0];
  }

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    dialog.textContent = '';
    var steps = row.farm_steps || [];
    var parts = scoreParts(row, DATA.model);
    var m = DATA.model;
    var peer = livePeer(row);
    var catCount = DATA.rows.filter(function (r) { return r.category === row.category; }).length;
    var recomputed = impliedOf(row);
    var listed = row.listed_at === null
      ? 'Listed date not in the snapshot; age counted as ' + m.unknown_age_days + ' days, the strict pool median.'
      : 'Listed ' + row.listed_at + ' (' + fmtAge(row.age_days) + ' before the snapshot).';
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'brand-name', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + ' · #' + row.category_rank + ' of ' + catCount + ' in ' + (row.category || 'Other') }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') }),
        el('p', { class: 'sub', text: listed })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Implied value' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { class: 'num', text: fmtPct(row.change_7d) + (row.change_7d === null ? ' (not reported, counted as 0%)' : '') })),
        el('div', null, el('span', { text: 'Age with no token on record' }), el('b', { class: 'num', text: fmtAge(row.age_days) })),
        el('div', null, el('span', { text: 'Score' }), el('b', { class: 'num', text: String(row.score) })),
        el('div', null, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) })),
        el('div', null, el('span', { text: 'Implied / TVL' }), el('b', { class: 'num', text: fmtRatio(row.implied_per_tvl) }))
      ),
      el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': the page recomputes this row as ' + fmtUsd(recomputed) + (recomputed === row.implied_value_usd ? ', the same number board.json carries.' : ', which differs from the board: the data would be stale.') + ' This is an estimate, not a price.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Why this rank' }),
      el('p', { text: row.why }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL part: 0.50 x ' + row.tvl_norm.toFixed(4) }), el('b', { class: 'num', text: (0.5 * parts.tvlNorm).toFixed(4) })),
        el('div', null, el('span', { text: 'Growth part: 0.30 x ' + row.growth_norm.toFixed(4) }), el('b', { class: 'num', text: (0.3 * parts.growthNorm).toFixed(4) })),
        el('div', null, el('span', { text: 'Age part: 0.20 x ' + row.age_norm.toFixed(4) }), el('b', { class: 'num', text: (0.2 * parts.ageNorm).toFixed(4) })),
        el('div', null, el('span', { text: 'Score' }), el('b', { class: 'num', text: String(row.score) }))
      ),
      el('p', { class: 'sub', text: 'Growth is clipped to -30% … +50% before scoring' + (row.change_7d !== null && (row.change_7d < -30 || row.change_7d > 50) ? '; this row was clipped from ' + fmtPct(row.change_7d) + '.' : '.') })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Live-token peer in this category' }),
      peer
        ? el('p', { text: peer.name + ' already trades: market cap ' + fmtUsd(peer.mcap_usd) + ' on TVL ' + fmtUsd(peer.tvl_usd) + ' (' + fmtRatio(peer.mcap_usd / peer.tvl_usd) + ' of TVL). It is the largest market cap among live-token ' + (row.category || 'Other') + ' protocols in the snapshot, shown for scale, not ranked with the board.' })
        : el('p', { text: 'No live-token protocol in ' + (row.category || 'Other') + ' appears in the snapshot live set, so there is no market-priced peer in this category to compare against.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, steps.map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      }))
    ));
    dialog.appendChild(el('p', { class: 'sub risk', text: '"No token on record" describes the record, not the protocol. Farm only with funds you can afford to leave in place.' }));
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(lede());
    shell.appendChild(el('div', { class: 'duo' }, spotlight(), catDist()));
    shell.appendChild(controls());
    shell.appendChild(state.tab === 'pre-token' ? boardTable() : liveTable());
    if (state.tab === 'pre-token') shell.appendChild(modelPanel());
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    var countEl = document.getElementById('count');
    if (countEl) {
      if (state.tab === 'pre-token') {
        var f = sortedRows(rows());
        var pg = Math.max(1, Math.ceil(f.length / PAGE_SIZE));
        countEl.textContent = f.length + ' rows shown · page ' + Math.min(state.page, pg) + ' of ' + pg;
      } else {
        countEl.textContent = DATA.live.length + ' live-token protocols';
      }
    }
    if (!dialog.isConnected) app.appendChild(dialog);
    if (state.selected) openDetail(state.selected);
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) dialog.close();
  });
})();
