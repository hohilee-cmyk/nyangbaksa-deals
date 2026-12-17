/* 냥박사 오늘의 특가 — 목록은 data/items.json 하나로 움직인다.
   items.json만 고치면 사이트 전체(개수·날짜·목록·필터)가 바뀐다. */
(function () {
  'use strict';

  var KST = 'Asia/Seoul';
  var DATA_URL = './data/items.json';

  var state = {
    items: [],
    updated: '',
    filter: 'all',
    q: '',
    sort: 'price-asc'
  };

  var listEl = document.getElementById('list');
  var emptyEl = document.getElementById('empty');
  var errorEl = document.getElementById('error');
  var countEl = document.getElementById('count');
  var searchEl = document.getElementById('search');
  var sortEl = document.getElementById('sort');
  var chipsEl = document.getElementById('chips');
  var todayDateEl = document.getElementById('today-date');
  var todayNewEl = document.getElementById('today-new');

  /* ── 날짜·숫자 ─────────────────────────── */

  function partsInKST(date) {
    var out = {};
    var parts = new Intl.DateTimeFormat('en-US', {
      timeZone: KST, year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(date);
    for (var i = 0; i < parts.length; i++) out[parts[i].type] = parts[i].value;
    return out;
  }

  function isoToday() {
    var p = partsInKST(new Date());
    return p.year + '-' + p.month + '-' + p.day;
  }

  function todayLabel() {
    try {
      return new Intl.DateTimeFormat('ko-KR', {
        timeZone: KST, year: 'numeric', month: 'long', day: 'numeric', weekday: 'long'
      }).format(new Date());
    } catch (e) {
      return isoToday();
    }
  }

  function won(n) {
    if (typeof n !== 'number' || !isFinite(n)) return '';
    return n.toLocaleString('ko-KR') + '원';
  }

  function shortDate(iso) {
    // 2026-12-16 → 2026.12.16
    if (typeof iso !== 'string') return '';
    return iso.replace(/-/g, '.');
  }

  /* ── 필터·정렬 ─────────────────────────── */

  function matches(item) {
    if (state.filter === 'under10000') {
      if (!(typeof item.price === 'number' && item.price <= 10000)) return false;
    } else if (state.filter !== 'all') {
      if (item.category !== state.filter) return false;
    }
    if (state.q) {
      var hay = [item.name, item.note, item.category, item.brand || '']
        .join(' ').toLowerCase();
      if (hay.indexOf(state.q) === -1) return false;
    }
    return true;
  }

  function sorted(arr) {
    var copy = arr.slice();
    copy.sort(function (a, b) {
      if (state.sort === 'price-desc') return (b.price || 0) - (a.price || 0);
      if (state.sort === 'new') {
        var cmp = String(b.added || '').localeCompare(String(a.added || ''));
        if (cmp !== 0) return cmp;
        return (a.price || 0) - (b.price || 0);
      }
      return (a.price || 0) - (b.price || 0);
    });
    return copy;
  }

  /* ── 카드 만들기 ───────────────────────── */

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function card(item, today) {
    var art = el('article', 'card');

    var thumb = el('div', 'thumb');
    var img = document.createElement('img');
    img.src = item.image || '';
    img.alt = item.name || '상품 사진';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.width = 600;
    img.height = 600;
    img.addEventListener('error', function () {
      img.style.visibility = 'hidden';
    });
    thumb.appendChild(img);
    if (item.added && item.added === today) {
      thumb.appendChild(el('span', 'badge-new', '오늘 추가'));
    }
    art.appendChild(thumb);

    var body = el('div', 'card-body');

    var meta = el('div', 'card-meta');
    if (item.category) meta.appendChild(el('span', 'cat', item.category));
    if (item.confirmedDate) {
      meta.appendChild(el('span', '', shortDate(item.confirmedDate) + ' 확인'));
    }
    body.appendChild(meta);

    body.appendChild(el('h2', 'card-name', item.name || ''));

    if (item.note) body.appendChild(el('p', 'card-note', item.note));

    var priceRow = el('div', 'price-row');
    priceRow.appendChild(el('span', 'price', won(item.price)));
    if (item.origPrice && item.origPrice > item.price) {
      priceRow.appendChild(el('span', 'was', won(item.origPrice)));
      var off = Math.round((1 - item.price / item.origPrice) * 100);
      if (off > 0) priceRow.appendChild(el('span', 'off', off + '%'));
    }
    body.appendChild(priceRow);

    var cta = document.createElement('a');
    cta.className = 'cta';
    cta.href = item.url || '#';
    cta.target = '_blank';
    cta.rel = 'noopener noreferrer sponsored';
    cta.textContent = '최저가 보기';
    body.appendChild(cta);

    art.appendChild(body);
    return art;
  }

  /* ── 그리기 ────────────────────────────── */

  function render() {
    var today = isoToday();
    var visible = sorted(state.items.filter(matches));

    listEl.textContent = '';
    var frag = document.createDocumentFragment();
    for (var i = 0; i < visible.length; i++) frag.appendChild(card(visible[i], today));
    listEl.appendChild(frag);
    listEl.setAttribute('aria-busy', 'false');

    emptyEl.hidden = visible.length !== 0;

    var total = state.items.length;
    var label = visible.length === total
      ? '전체 ' + total + '개'
      : total + '개 중 ' + visible.length + '개';
    countEl.textContent = label + (state.updated ? ' · ' + shortDate(state.updated) + ' 갱신' : '');

    var fresh = 0;
    for (var j = 0; j < state.items.length; j++) {
      if (state.items[j].added === today) fresh++;
    }
    todayNewEl.textContent = '오늘 새로 넣은 ' + fresh + '개';
  }

  function setFilter(value, btn) {
    state.filter = value;
    var chips = chipsEl.querySelectorAll('.chip');
    for (var i = 0; i < chips.length; i++) {
      var on = chips[i] === btn;
      chips[i].classList.toggle('is-on', on);
      chips[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    render();
  }

  /* ── 데이터 ────────────────────────────── */

  function load() {
    errorEl.hidden = true;
    countEl.textContent = '목록을 불러오는 중…';
    listEl.setAttribute('aria-busy', 'true');

    fetch(DATA_URL, { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        var items = Array.isArray(data) ? data : (data && data.items) || [];
        state.items = items.filter(function (it) {
          return it && it.name && typeof it.price === 'number' && it.url;
        });
        state.updated = (data && data.updated) || '';
        render();
      })
      .catch(function (err) {
        listEl.textContent = '';
        listEl.setAttribute('aria-busy', 'false');
        emptyEl.hidden = true;
        errorEl.hidden = false;
        countEl.textContent = '목록을 불러오지 못했어요';
        if (window.console) console.error('items.json load failed:', err);
      });
  }

  /* ── 이벤트 ────────────────────────────── */

  chipsEl.addEventListener('click', function (e) {
    var btn = e.target.closest('.chip');
    if (btn) setFilter(btn.getAttribute('data-filter'), btn);
  });

  searchEl.addEventListener('input', function () {
    state.q = searchEl.value.trim().toLowerCase();
    render();
  });

  sortEl.addEventListener('change', function () {
    state.sort = sortEl.value;
    render();
  });

  document.getElementById('reset').addEventListener('click', function () {
    searchEl.value = '';
    state.q = '';
    state.sort = 'price-asc';
    sortEl.value = 'price-asc';
    setFilter('all', chipsEl.querySelector('.chip[data-filter="all"]'));
  });

  document.getElementById('retry').addEventListener('click', load);

  todayDateEl.textContent = todayLabel();
  load();
})();
