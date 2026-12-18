/* 냥박사 오늘의 특가 — 방문·클릭 집계 (analytics.js)
   ─────────────────────────────────────────────────────────────────────────────
   하는 일
     · 페이지 방문 .......................... kind = 'visit'
     · 상품 카드 클릭 ....................... kind = 'card_click'
     · 카드 안 '최저가 보기' 클릭 ........... kind = 'buy_click'
     · 공유 링크(i/{상품ID}.html·?item=) 유입 kind = 'set_view'
   저장처
     · assets/analytics-config.js 에 supabaseUrl·supabaseAnonKey 가 있으면 → Supabase analytics_events 로 전송
     · 비어 있으면 → 이 브라우저 localStorage(nyangbaksa_analytics_v1)에만 저장
   하단 표시: Supabase 가 연결되면 footer 의 #visit-stats 에 전체 방문자 수와 카드별 클릭 수를 그린다.
              미리보기: 주소에 ?stats=demo 를 붙이면 샘플 숫자로 모양을 보여 준다. */
(function () {
  'use strict';

  var CFG = window.ONFIT_CONFIG || {};
  var SB_URL = String(CFG.supabaseUrl || window.SUPABASE_URL || '').replace(/\/+$/, '');
  var SB_KEY = String(CFG.supabaseAnonKey || window.SUPABASE_ANON_KEY || '');
  var SB_ON = /^https?:\/\//.test(SB_URL) && SB_KEY.length > 20;
  var SITE = 'nyangbaksa';
  var LKEY = 'nyangbaksa_analytics_v1';
  var VKEY = 'nyangbaksa_visitor_v1';
  var SKEY = 'nyangbaksa_session_v1';
  var MAX_EVENTS = 4000;
  var memStore = null;

  var scriptEl = document.currentScript;
  var PAGE = (scriptEl && scriptEl.getAttribute('data-page')) || 'home';
  var PAGE_SET = (scriptEl && scriptEl.getAttribute('data-set')) || '';
  var DEMO = /[?&]stats=demo(&|$)/.test(window.location.search);

  function kstDate(ts) {
    var d = new Date((typeof ts === 'number' ? ts : Date.now()) + 9 * 3600 * 1000);
    return d.toISOString().slice(0, 10);
  }
  function uid(prefix) {
    var s = '';
    try {
      var buf = new Uint8Array(8);
      (window.crypto || window.msCrypto).getRandomValues(buf);
      for (var i = 0; i < buf.length; i++) s += ('0' + buf[i].toString(16)).slice(-2);
    } catch (e) {
      s = Math.random().toString(16).slice(2, 10) + Math.random().toString(16).slice(2, 6);
    }
    return prefix + '_' + Date.now().toString(36) + s.slice(0, 10);
  }
  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function ssGet(k) { try { return window.sessionStorage.getItem(k); } catch (e) { return null; } }
  function ssSet(k, v) { try { window.sessionStorage.setItem(k, v); } catch (e) {} }
  function ssDel(k) { try { window.sessionStorage.removeItem(k); } catch (e) {} }

  var _vid = lsGet(VKEY) || '';
  function getVisitor() { if (!_vid) { _vid = uid('v'); lsSet(VKEY, _vid); } return _vid; }
  var _sid = ssGet(SKEY) || '';
  function getSession() { if (!_sid) { _sid = uid('s'); ssSet(SKEY, _sid); } return _sid; }

  function load() {
    if (memStore) return memStore;
    try {
      var o = JSON.parse(lsGet(LKEY) || 'null');
      if (o && o.v === 1 && o.events && o.events.length != null) { memStore = o; return o; }
    } catch (e) {}
    memStore = { v: 1, events: [] };
    return memStore;
  }
  function save(s) {
    memStore = s;
    if (!lsSet(LKEY, JSON.stringify(s))) {
      try { s.events = s.events.slice(Math.floor(s.events.length / 2)); lsSet(LKEY, JSON.stringify(s)); } catch (e) {}
    }
  }
  function post(kind, setId) {
    if (!SB_ON) return;
    try {
      var body = JSON.stringify([{
        site: SITE, kind: kind, set_id: setId || null,
        visitor_id: getVisitor(), session_id: getSession(),
        path: String(window.location.pathname || '').slice(0, 160),
        referrer: (document.referrer || '').slice(0, 200) || null
      }]);
      fetch(SB_URL + '/rest/v1/analytics_events', {
        method: 'POST', keepalive: true,
        headers: { 'Content-Type': 'application/json', 'apikey': SB_KEY, 'Authorization': 'Bearer ' + SB_KEY, 'Prefer': 'return=minimal' },
        body: body
      }).catch(function () {});
    } catch (e) {}
  }
  function track(kind, setId) {
    var ev = { k: kind, d: kstDate(), t: Date.now(), id: setId || null, v: getVisitor() };
    var s = load();
    s.events.push(ev);
    if (s.events.length > MAX_EVENTS) s.events = s.events.slice(-MAX_EVENTS);
    save(s);
    post(kind, setId);
  }

  function itemIdFromUrl() {
    try {
      var m = String(window.location.search || '').match(/[?&](?:item|id)=([^&#]+)/);
      if (m) return decodeURIComponent(m[1].replace(/\+/g, ' ')).trim();
      var h = String(window.location.hash || '').replace(/^#/, '').trim();
      if (h.indexOf('item-') === 0) return h.slice(5);
      return '';
    } catch (e) { return ''; }
  }

  var seen = {};
  function bindClicks() {
    document.addEventListener('click', function (e) {
      try {
        var t = e.target;
        if (t && t.nodeType !== 1) t = t.parentElement;
        if (!t || !t.closest) return;
        if (t.closest('[data-share]') || t.closest('.wish-btn') || t.closest('.member-modal') || t.closest('.member-drawer')) return;
        var card = t.closest('article.card');
        if (!card || !card.id || card.id.indexOf('item-') !== 0) return;
        var id = card.id.slice(5);
        if (!id) return;
        var isBuy = !!t.closest('a.cta');
        var key = id + (isBuy ? '|buy' : '|card');
        if (seen[key]) return;
        seen[key] = 1;
        track(isBuy ? 'buy_click' : 'card_click', id);
      } catch (err) {}
    }, true);
  }

  function localEvents() {
    var s = load(), out = [];
    for (var i = 0; i < s.events.length; i++) {
      var e = s.events[i];
      out.push({ kind: e.k, date: e.d, visitorId: e.v || 'local', setId: e.id || null });
    }
    return out;
  }
  function fetchRemoteEvents(limit) {
    if (!SB_ON) return Promise.resolve(null);
    var url = SB_URL + '/rest/v1/analytics_events?select=kind,set_id,visitor_id,created_at' +
      '&site=eq.' + encodeURIComponent(SITE) + '&order=created_at.desc&limit=' + (limit || 30000);
    return fetch(url, { headers: { 'apikey': SB_KEY, 'Authorization': 'Bearer ' + SB_KEY } })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (rows) {
        return (rows || []).map(function (r) {
          var t = Date.parse(r.created_at);
          return { kind: r.kind, date: kstDate(isNaN(t) ? Date.now() : t), visitorId: r.visitor_id || 'x', setId: r.set_id || null };
        });
      });
  }

  /* ── 요약: 방문자(UV)·페이지뷰·상품별 클릭 수 ── */
  function summarize(events, todayK) {
    var today = todayK || kstDate();
    var t0 = Date.parse(today + 'T00:00:00Z');
    var uv = { today: {}, total: {} }, pv = { today: 0, total: 0 };
    var clicks = {}; /* itemId → {card, buy, view, total} */
    (events || []).forEach(function (e) {
      if (!e || !e.date) return;
      var diff = Math.round((t0 - Date.parse(e.date + 'T00:00:00Z')) / 86400000);
      if (!(diff >= 0)) return;
      var vid = e.visitorId || 'x';
      if (e.kind === 'visit') {
        pv.total++; uv.total[vid] = 1;
        if (diff === 0) { pv.today++; uv.today[vid] = 1; }
      } else if (e.setId) {
        var o = clicks[e.setId] || (clicks[e.setId] = { card: 0, buy: 0, view: 0, total: 0 });
        if (e.kind === 'card_click') o.card++;
        else if (e.kind === 'buy_click') o.buy++;
        else if (e.kind === 'set_view') o.view++;
        else return;
        o.total++;
      }
    });
    return {
      uv: { today: Object.keys(uv.today).length, total: Object.keys(uv.total).length },
      pv: pv, clicks: clicks
    };
  }

  /* ── 특가 페이지 하단: 전체 방문자 수 + 카드별 클릭 수 ── */
  function demoEvents() {
    var ev = [], today = kstDate();
    var a = 20261219;
    function rnd() { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
    for (var i = 0; i < 64; i++) {
      var day = i < 9 ? 0 : Math.floor(rnd() * 14);
      var d = new Date(Date.parse(today + 'T00:00:00Z') - day * 86400000).toISOString().slice(0, 10);
      ev.push({ kind: 'visit', date: d, visitorId: 'demo-v' + (i + 1), setId: null });
    }
    return ev;
  }
  function renderFooterStats() {
    var host = document.getElementById('visit-stats');
    if (!host) return;
    var itemsP = fetch('./data/items.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; });
    var evP;
    if (DEMO) evP = Promise.resolve(null);
    else if (SB_ON) evP = fetchRemoteEvents().catch(function () { return null; });
    else return; /* Supabase 연결 전에는 하단 통계를 표시하지 않는다 */

    Promise.all([itemsP, evP]).then(function (res) {
      var items = res[0];
      var list = (items && items.items) ? items.items : (Array.isArray(items) ? items : []);
      var byId = {};
      list.forEach(function (it) { byId[it.id] = it; });
      var ev = res[1];
      if (DEMO || !ev) {
        /* 샘플: 상품 앞쪽부터 클릭 수를 흉내 낸다 */
        ev = demoEvents();
        list.slice(0, 5).forEach(function (it, k) {
          var n = 5 - k;
          for (var j = 0; j < n; j++) ev.push({ kind: 'card_click', date: kstDate(), visitorId: 'demo-v' + ((j + k) % 9 + 1), setId: it.id });
          if (k < 2) ev.push({ kind: 'buy_click', date: kstDate(), visitorId: 'demo-v' + (k + 1), setId: it.id });
        });
      }
      var s = summarize(ev);
      var ranked = Object.keys(s.clicks).map(function (id) {
        return { id: id, c: s.clicks[id], name: (byId[id] && byId[id].name) || id };
      }).sort(function (x, y) { return y.c.total - x.c.total; });

      var vis = document.getElementById('vs-visitors');
      if (vis) {
        vis.innerHTML = '';
        vis.appendChild(document.createTextNode('오늘 '));
        vis.appendChild(el('b', null, String(s.uv.today)));
        vis.appendChild(document.createTextNode('명 · 전체 '));
        vis.appendChild(el('b', null, String(s.uv.total)));
        vis.appendChild(document.createTextNode('명 방문'));
      }
      var ol = document.getElementById('vs-cards');
      if (ol) {
        ol.innerHTML = '';
        if (!ranked.length) ol.appendChild(el('li', 'vs-empty', '아직 기록된 클릭이 없어요.'));
        ranked.slice(0, 8).forEach(function (r) {
          var li = el('li');
          li.appendChild(el('span', 'vs-name', r.name));
          li.appendChild(el('b', 'vs-count', '클릭 ' + r.c.total));
          ol.appendChild(li);
        });
      }
      var src = document.getElementById('vs-src');
      if (src) src.textContent = (DEMO ? '샘플 데이터 미리보기' : '실시간 집계 · ' + SITE) + ' · 클릭 = 카드 클릭 + 최저가 보기 + 공유 링크 유입';
      host.hidden = false;
    });
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  window.DEALS_ANALYTICS = {
    site: SITE, sbOn: SB_ON, kstDate: kstDate, track: track,
    localEvents: localEvents, fetchRemoteEvents: fetchRemoteEvents, summarize: summarize
  };

  try {
    if (PAGE === 'admin') return;
    getVisitor(); getSession();
    if (PAGE === 'item' && PAGE_SET) {
      track('set_view', PAGE_SET);
      ssSet('nb_sv_' + PAGE_SET, String(Date.now()));
    } else {
      track('visit', null);
      var urlItem = itemIdFromUrl();
      if (urlItem) {
        var seenAt = Number(ssGet('nb_sv_' + urlItem) || 0);
        if (seenAt && Date.now() - seenAt < 60000) ssDel('nb_sv_' + urlItem);
        else track('set_view', urlItem);
      }
      bindClicks();
      if (DEMO || SB_ON) {
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', renderFooterStats);
        else renderFooterStats();
      }
    }
  } catch (e) {}
})();
