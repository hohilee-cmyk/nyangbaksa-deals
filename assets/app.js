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

  /* ── 공유하기 버튼: 상품마다 고유 주소 i/<상품ID>.html ──
     카카오톡 스크래퍼는 JS를 실행하지 않으므로, 그 상품 사진·이름·가격을 og:* 메타에 박아 둔
     정적 페이지(scripts/build-share-pages.py 생성)를 공유한다. 사람이 열면 ../?item=<상품ID> 로 이동. */
  var SHARE_BASE = 'https://hohilee-cmyk.github.io/nyangbaksa-deals/';
  var SHARE_ICON =
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
    '<path d="M12 3v11"/><path d="M8.2 6.8 12 3l3.8 3.8"/>' +
    '<path d="M7 10H5.5A1.5 1.5 0 0 0 4 11.5v7A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5v-7A1.5 1.5 0 0 0 18.5 10H17"/></svg>';

  function card(item, today) {
    var art = el('article', 'card');
    if (item.id) art.id = 'item-' + item.id;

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

    var actions = el('div', 'card-actions');
    actions.appendChild(cta);

    var share = el('button', 'share-btn');
    share.type = 'button';
    share.setAttribute('data-share', '');
    if (item.id) share.setAttribute('data-share-url', SHARE_BASE + 'i/' + encodeURIComponent(item.id) + '.html');
    share.setAttribute('data-share-title', (item.name || '오늘의 특가') + ' ' + won(item.price) + ' · 냥박사 오늘의 특가');
    var priceLine = won(item.price) + (item.origPrice && item.origPrice > item.price ? ' (정가 ' + won(item.origPrice) + ')' : '');
    share.setAttribute('data-share-text', item.note ? item.note + ' ' + priceLine : priceLine);
    share.setAttribute('data-share-heading', item.name || '오늘의 특가');
    share.setAttribute('aria-label', (item.name || '상품') + ' 공유하기');
    share.innerHTML = SHARE_ICON + '<span>공유하기</span>';
    actions.appendChild(share);

    body.appendChild(actions);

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


  /* ── 공유받은 상품(?item=<id> 또는 #item-<id>)으로 스크롤 ── */

  function sharedItemId() {
    var m = String(location.search || '').match(/[?&]item=([^&]+)/);
    if (m) {
      try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; }
    }
    var h = String(location.hash || '');
    if (h.indexOf('#item-') === 0) return h.slice(6);
    return '';
  }

  function focusSharedItem() {
    var id = sharedItemId();
    if (!id) return;
    var node = document.getElementById('item-' + id);
    if (!node) return;
    node.classList.add('card--target');
    setTimeout(function () {
      try { node.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
      catch (e) { node.scrollIntoView(); }
    }, 80);
  }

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
        focusSharedItem();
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

  load();

  /* ── 오늘의 이야기 ──────────────────────── */
  /* 히어로의 한 줄은 날짜가 아니라 그날 글의 도입 문장이다.
     글 목록(posts/index.html)에서 가장 최근 글을 골라 그 글의 .post-lead 첫 문장을 넣는다.
     새 글을 목록 맨 위에 올리면 홈도 자동으로 따라온다. */

  function firstSentence(text) {
    var t = String(text || '').replace(/\s+/g, ' ').trim();
    if (!t) return '';
    var cut = -1;
    for (var i = 0; i < t.length; i++) {
      if ((t[i] === '.' || t[i] === '?' || t[i] === '!') && t[i + 1] === ' ') { cut = i; break; }
    }
    if (cut === -1 && /[.?!]$/.test(t)) cut = t.length - 1;
    if (cut > 0) t = t.slice(0, cut + 1);
    if (t.length > 110) t = t.slice(0, 109).replace(/[\s,·]$/, '') + '…';
    return t;
  }

  function updateStory() {
    var link = document.getElementById('story');
    var line = document.getElementById('story-line');
    if (!link || !line || !window.fetch || !window.DOMParser) return;

    var archiveURL = 'posts/index.html';
    var postBase = new URL(archiveURL, location.href);

    fetch(archiveURL, { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.text();
      })
      .then(function (html) {
        var doc = new DOMParser().parseFromString(html, 'text/html');
        var cards = doc.querySelectorAll('.plist li a');
        var newest = null, newestKey = '';
        for (var i = 0; i < cards.length; i++) {
          var d = cards[i].querySelector('.p-date');
          var key = d ? d.textContent.replace(/[^0-9]/g, '').slice(0, 8) : '';
          if (!newest || key > newestKey) { newest = cards[i]; newestKey = key; }
        }
        var href = newest && newest.getAttribute('href');
        if (!href) throw new Error('no post in archive');
        var postURL = new URL(href, postBase);
        return fetch(postURL.href, { cache: 'no-store' }).then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.text().then(function (postHTML) {
            return { url: postURL.href, html: postHTML };
          });
        });
      })
      .then(function (post) {
        var doc = new DOMParser().parseFromString(post.html, 'text/html');
        var lead = doc.querySelector('.post-lead');
        var text = firstSentence(lead && lead.textContent);
        if (!text) return;
        line.textContent = text;
        link.href = post.url;
      })
      .catch(function () {
        /* 실패하면 HTML에 적어 둔 문장을 그대로 둔다. */
      });
  }

  updateStory();
})();
