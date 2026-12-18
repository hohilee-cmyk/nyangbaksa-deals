/* 회원제 UI — 찜 · 로그인 · 내 조건/알림 설정 (온핏 · 냥박사 특가 공통, assets/member.css 와 한 쌍)
   ─────────────────────────────────────────────────────────────────────────────
   · 첫 화면 팝업 없음: 모든 모달은 사용자가 버튼을 눌렀을 때만 열린다.
   · 비회원: 카드 하트(♡)를 누르면 localStorage 에 즉시 저장·해제되고,
     헤더 [♡ 찜 (N)] 을 누르면 '내 찜 모음' 드로어(필터·링크 복사·로그인 유도 배너)가 열린다.
   · 로그인 모달: 필수 동의 2개(이용약관 / 개인정보 수집·이용 및 국외 이전)를 체크해야
     카카오·구글 버튼이 활성화된다. Supabase URL/Key(window.SUPABASE_URL /
     window.SUPABASE_ANON_KEY 또는 window.MEMBER_CONFIG)가 설정돼 있으면 supabase-js 로
     signInWithOAuth 를 실제 호출하고, 없으면 "연결 준비 중" 안내를 보여 준다.
   · 로그인하면 localStorage 찜을 서버 wishlists 와 합집합 병합하고(로컬에만 있던 항목 업로드),
     내 조건·알림 동의도 서버에 upsert 한다.
   · 사이트 구분: <body data-member-site="onfit|nyangbaksa"> (없으면 DOM 으로 추정).
   ───────────────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';

  var K_WISH = 'nb_member_wishlist_v1';
  var K_PREFS = 'nb_member_prefs_v1';
  var K_NOTIFY = 'nb_member_notify_v1';
  var K_CONSENTS = 'nb_member_consents_v1';
  var K_USER = 'nb_member_user_v1';

  var BASES = {
    onfit: 'https://hohilee-cmyk.github.io/nyangbaksa-style/',
    nyangbaksa: 'https://hohilee-cmyk.github.io/nyangbaksa-deals/'
  };

  var SITE = 'onfit';
  var CFG = window.MEMBER_CONFIG || {};
  var SUPABASE_URL = String(CFG.supabaseUrl || window.SUPABASE_URL || '').replace(/\/+$/, '');
  var SUPABASE_ANON_KEY = String(CFG.supabaseAnonKey || window.SUPABASE_ANON_KEY || '');

  var user = null;          // { id, email, nickname, provider }
  var sb = null;            // supabase client
  var sbLoading = null;
  var bar = null;
  var drawerEl = null;
  var loginEl = null;
  var legalEl = null;
  var toastEl = null;
  var toastTimer = null;
  var modalStack = [];
  var drawerState = { filter: 'all', activeOnly: false, tab: 'wish' };
  var enhanceTimer = null;

  var HEART_PATH = 'M12 20.6c-1.6-1.05-7.4-4.9-7.4-9.75a4.25 4.25 0 0 1 7.4-2.87 4.25 4.25 0 0 1 7.4 2.87c0 4.85-5.8 8.7-7.4 9.75Z';

  var KAKAO_ICON =
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="#191600" d="M12 3.5c-4.7 0-8.5 3-8.5 6.7 0 2.4 1.6 4.5 4 5.7l-1 3.4c-.1.4.3.7.6.5l4-2.6c.3 0 .6.1.9.1 4.7 0 8.5-3 8.5-6.9S16.7 3.5 12 3.5Z"/></svg>';
  var GOOGLE_ICON =
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3Z"/><path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.5l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.7-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22Z"/><path fill="#FBBC05" d="M6.4 13.9a6 6 0 0 1 0-3.8V7.5H3.1a10 10 0 0 0 0 9l3.3-2.6Z"/><path fill="#EA4335" d="M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.5l3.3 2.6C7.2 7.7 9.4 6 12 6Z"/></svg>';

  var ONFIT_GROUPS = [
    { key: 'height', label: '키', options: ['~155cm', '156~160cm', '161~165cm', '166~170cm', '171cm~'] },
    { key: 'body_type', label: '체형', options: ['마름', '보통', '탄탄한 편', '통통한 편'] },
    { key: 'fit_pref', label: '선호 핏', options: ['슬림', '레귤러', '오버핏'] },
    { key: 'skin_type', label: '피부타입', options: ['건성', '지성', '중성', '복합성', '민감성'] },
    { key: 'tone', label: '선호 톤', options: ['웜톤', '쿨톤', '뉴트럴'] },
    { key: 'mood', label: '선호 무드', options: ['미니멀', '클래식', '캐주얼', '스트릿', '러블리'] }
  ];
  var DEAL_GROUPS = [
    { key: 'interest_categories', label: '관심 카테고리', multi: true, options: ['생필품', '생활가전', '식품'] },
    { key: 'budget_range', label: '선호 예산대', options: ['1만원 이하', '1~2만원', '2~5만원', '5만원 이상'] }
  ];

  var LEGAL_HTML =
    '<section class="member-legal-section" id="legal-terms">' +
      '<h3>서비스 이용약관 (요약)</h3>' +
      '<h4>1. 목적</h4>' +
      '<p>이 약관은 온핏(ONFIT)과 냥박사 오늘의 특가(이하 "사이트")가 제공하는 회원 기능(찜 목록·내 조건 저장·알림 수신)의 이용 조건을 정합니다.</p>' +
      '<h4>2. 계정</h4>' +
      '<p>회원 가입은 카카오·구글 간편로그인으로 이루어지며, 계정 관리 책임은 본인에게 있습니다. 만 14세 미만은 가입할 수 없습니다.</p>' +
      '<h4>3. 제공하는 서비스</h4>' +
      '<ul>' +
        '<li>찜한 코디 세트·특가 상품의 기기 간 보관</li>' +
        '<li>키·체형·피부타입·무드, 관심 카테고리·예산대 등 내 조건 저장</li>' +
        '<li>동의한 회원에 한한 특가·신상 알림(가격 변동·마감 임박 D-1·요약)</li>' +
      '</ul>' +
      '<h4>4. 상품 거래</h4>' +
      '<p>사이트는 상품을 직접 판매하지 않습니다. 상품의 가격·배송·환불은 각 판매처의 약관을 따르며, 표시된 가격은 확인한 날짜 기준의 참고 정보입니다.</p>' +
      '<h4>5. 변경·해지</h4>' +
      '<p>알림 수신 동의는 언제든 내 조건·알림 설정에서 철회할 수 있고, 회원 탈퇴는 내 정보 → 회원 탈퇴에서 즉시 처리됩니다. 탈퇴 시 계정과 저장된 정보는 바로 파기됩니다.</p>' +
    '</section>' +
    '<section class="member-legal-section" id="legal-privacy">' +
      '<h3>개인정보 수집·이용 및 국외 이전 동의 (요약)</h3>' +
      '<h4>1. 수집 항목</h4>' +
      '<ul>' +
        '<li>필수: 소셜 계정 식별자, 이메일, 닉네임, 프로필 사진(카카오·구글 제공 범위), 찜 목록</li>' +
        '<li>선택: 내 조건(키·체형·선호 핏·피부타입·선호 톤·무드 / 관심 카테고리·예산대), 특가·신상 알림 수신 동의 기록</li>' +
      '</ul>' +
      '<h4>2. 수집·이용 목적</h4>' +
      '<p>회원 식별, 찜·내 조건의 기기 간 보관, 동의한 특가·신상 알림 발송. 그 밖의 목적으로 이용하거나 제3자에게 판매·제공하지 않습니다.</p>' +
      '<h4>3. 보유·이용 기간</h4>' +
      '<p>회원 탈퇴 즉시 파기합니다. 별도로 보관하는 기간은 없습니다.</p>' +
      '<h4>4. 국외 이전</h4>' +
      '<ul>' +
        '<li>받는 곳: Supabase Inc. (미국) — 인증·데이터베이스 처리</li>' +
        '<li>이전 항목: 이메일, 닉네임, 소셜 식별자, 찜 목록, 내 조건, 알림 동의 기록</li>' +
        '<li>이전 방법·시점: 로그인 및 저장 시점에 HTTPS 네트워크로 전송</li>' +
        '<li>카카오·구글 로그인 시 해당 사업자(국내·미국)의 OAuth 인증을 통해 이메일·프로필을 받습니다.</li>' +
        '<li>거부권: 국외 이전을 거부할 수 있으며, 거부하면 회원 로그인과 기기 간 찜 보관은 이용할 수 없고 비회원(이 기기 저장) 찜은 그대로 이용할 수 있습니다.</li>' +
      '</ul>' +
      '<h4>5. 위탁·제공</h4>' +
      '<p>Supabase Inc.(인증·DB 호스팅), GitHub Pages(정적 페이지 호스팅), 카카오·구글(소셜 로그인)에 처리를 위탁·연동합니다. 광고·마케팅 목적의 제3자 제공은 없습니다.</p>' +
      '<h4>6. 수신 철회</h4>' +
      '<p>내 조건·알림 설정에서 알림 토글을 끄면 즉시 철회됩니다.</p>' +
      '<h4>7. 즉시 탈퇴 경로</h4>' +
      '<p>내 정보 → 내 조건·알림 설정 → 회원 탈퇴. 별도 요청 없이 즉시 파기됩니다.</p>' +
      '<h4>8. 보호책임자</h4>' +
      '<p>이두환 · hohilee@naver.com</p>' +
      '<p>시행일 2026-12-18</p>' +
    '</section>';

  /* ── 작은 도구들 ─────────────────────────── */

  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function safeUrl(u) {
    u = String(u || '').trim();
    if (/^https?:\/\//i.test(u)) return u;
    if (/^assets\//.test(u)) return u;
    return '';
  }

  function readJSON(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      var v = JSON.parse(raw);
      return v === null || v === undefined ? fallback : v;
    } catch (e) { return fallback; }
  }

  function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* 저장 불가 환경 무시 */ }
  }

  function removeKey(key) {
    try { localStorage.removeItem(key); } catch (e) { /* ignore */ }
  }

  function defaultUrl(site, id, kind) {
    if (!site || !id) return '';
    if (site === 'onfit') return BASES.onfit + '?set=' + encodeURIComponent(id);
    return BASES.nyangbaksa + '?item=' + encodeURIComponent(id);
  }

  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'member-toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      toastEl.hidden = true;
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, 2600);
  }

  function legacyCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    ta.style.left = '0';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }

  function copyText(text, done) {
    function fallback() { done(legacyCopy(text)); }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        navigator.clipboard.writeText(text).then(function () { done(true); }, fallback);
      } catch (e) { fallback(); }
    } else { fallback(); }
  }

  /* ── 저장소: 찜 · 조건 · 알림 · 동의 · 사용자 ───────── */

  function loadWishlist() {
    var a = readJSON(K_WISH, []);
    return Array.isArray(a) ? a.filter(function (it) { return it && it.site && it.id; }) : [];
  }
  function saveWishlist(list) { writeJSON(K_WISH, list); }

  function wishKey(site, id) { return site + '|' + id; }
  function indexOfWish(list, site, id) {
    var k = wishKey(site, id);
    for (var i = 0; i < list.length; i++) {
      if (wishKey(list[i].site, list[i].id) === k) return i;
    }
    return -1;
  }

  function loadPrefs() {
    var p = readJSON(K_PREFS, {});
    if (!p || typeof p !== 'object') p = {};
    if (!Array.isArray(p.interest_categories)) p.interest_categories = [];
    return p;
  }
  function savePrefs(p) { writeJSON(K_PREFS, p); }

  function loadNotify() {
    var n = readJSON(K_NOTIFY, {});
    return {
      price_drop: !!(n && n.price_drop),
      deadline: !!(n && n.deadline),
      digest: !!(n && n.digest),
      quiet: !(n && n.quiet === false)
    };
  }
  function saveNotify(n) { writeJSON(K_NOTIFY, n); }

  function loadConsents() { return readJSON(K_CONSENTS, null); }
  function saveConsents(c) { writeJSON(K_CONSENTS, c); }

  function loadCachedUser() {
    var u = readJSON(K_USER, null);
    return (u && u.id) ? u : null;
  }
  function saveCachedUser(u) {
    if (u) writeJSON(K_USER, u); else removeKey(K_USER);
  }

  function displayName() {
    if (!user) return '';
    return user.nickname || (user.email ? String(user.email).split('@')[0] : '회원');
  }

  /* ── Supabase 클라이언트 (설정됐을 때만 동적 로드) ───── */

  function hasSupabaseConfig() {
    return !!(SUPABASE_URL && SUPABASE_ANON_KEY);
  }

  function initClient() {
    if (sb) return sb;
    try {
      if (window.supabase && typeof window.supabase.createClient === 'function') {
        sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
        });
      }
    } catch (e) { sb = null; }
    return sb;
  }

  function loadSupabase() {
    if (sb) return Promise.resolve(sb);
    if (!hasSupabaseConfig()) return Promise.resolve(null);
    if (sbLoading) return sbLoading;
    sbLoading = new Promise(function (resolve) {
      if (window.supabase && typeof window.supabase.createClient === 'function') {
        resolve(initClient());
        return;
      }
      var s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
      s.async = true;
      s.onload = function () { resolve(initClient()); };
      s.onerror = function () { resolve(null); };
      document.head.appendChild(s);
    });
    return sbLoading;
  }

  function profileFromSession(session) {
    var u = session && session.user ? session.user : null;
    if (!u) return null;
    var meta = u.user_metadata || {};
    return {
      id: u.id,
      email: u.email || '',
      nickname: meta.full_name || meta.name || meta.nickname || meta.preferred_username || (u.email ? String(u.email).split('@')[0] : '회원'),
      provider: (u.app_metadata && u.app_metadata.provider) || ''
    };
  }

  function cleanAuthHash() {
    try {
      if (/access_token=|refresh_token=|error_description=/.test(String(location.hash || ''))) {
        history.replaceState(null, '', location.pathname + location.search);
      }
    } catch (e) { /* ignore */ }
  }

  function setUser(u) {
    user = u || null;
    saveCachedUser(user);
    updateHeader();
    if (drawerEl && !drawerEl.hidden) { renderWishPanel(); renderPrefsPanel(); }
  }

  function initAuth() {
    var cached = loadCachedUser();
    if (cached) user = cached;

    if (!hasSupabaseConfig()) return;

    loadSupabase().then(function (client) {
      if (!client) return;
      return client.auth.getSession().then(function (res) {
        var session = res && res.data ? res.data.session : null;
        if (session && session.user) {
          cleanAuthHash();
          var prev = loadCachedUser();
          setUser(profileFromSession(session));
          if (!prev) toast('로그인됐어요 — 찜을 계정에 보관합니다');
          mergeWithServer();
        }
      });
    }).catch(function () { /* 오프라인·SDK 실패 시 기기 저장으로 계속 동작 */ });

    loadSupabase().then(function (client) {
      if (!client || !client.auth || !client.auth.onAuthStateChange) return;
      try {
        client.auth.onAuthStateChange(function (evt, session) {
          if (session && session.user) {
            var p = profileFromSession(session);
            if (!user || user.id !== p.id) { setUser(p); mergeWithServer(); }
          }
        });
      } catch (e) { /* ignore */ }
    });
  }

  /* ── 서버 동기화 ─────────────────────────── */

  function itemToMeta(it) {
    return {
      title: it.title || it.id,
      sub: it.sub || '',
      url: it.url || defaultUrl(it.site, it.id),
      image: it.image || '',
      kind: it.kind || '',
      price: it.price || '',
      active: it.active !== false,
      addedAt: it.addedAt || ''
    };
  }

  function rowToItem(r) {
    if (!r) return null;
    var m = r.item_meta || {};
    var site = r.site || 'onfit';
    var id = r.item_id || m.id || '';
    if (!id) return null;
    return {
      site: site,
      id: id,
      title: m.title || id,
      sub: m.sub || '',
      url: m.url || defaultUrl(site, id),
      image: m.image || '',
      kind: m.kind || '',
      price: m.price || '',
      active: m.active !== false,
      addedAt: m.addedAt || r.created_at || new Date().toISOString()
    };
  }

  function serverUpsertItems(items) {
    if (!sb || !user || !items || !items.length) return;
    try {
      sb.from('wishlists').upsert(items.map(function (it) {
        return { user_id: user.id, site: it.site, item_id: it.id, item_meta: itemToMeta(it) };
      }), { onConflict: 'user_id,site,item_id' }).then(function (res) {
        if (res && res.error && window.console) console.warn('wishlist upsert:', res.error.message);
      }, function () { /* ignore */ });
    } catch (e) { /* ignore */ }
  }

  function serverDeleteItem(site, id) {
    if (!sb || !user) return;
    try {
      sb.from('wishlists').delete().eq('user_id', user.id).eq('site', site).eq('item_id', id)
        .then(function () {}, function () { /* ignore */ });
    } catch (e) { /* ignore */ }
  }

  /* 로그인 시 localStorage 찜 ∪ 서버 찜 → 합집합. 로컬에만 있던 항목은 toPush 로 돌려준다. */
  function mergeServerWishlist(rows) {
    var local = loadWishlist();
    var serverMap = {};
    (rows || []).forEach(function (r) {
      var it = rowToItem(r);
      if (it) serverMap[wishKey(it.site, it.id)] = it;
    });
    var merged = [];
    Object.keys(serverMap).forEach(function (k) { merged.push(serverMap[k]); });
    var toPush = [];
    local.forEach(function (it) {
      if (!serverMap[wishKey(it.site, it.id)]) { merged.push(it); toPush.push(it); }
    });
    saveWishlist(merged);
    updateHeader();
    syncAllWishUi();
    if (drawerEl && !drawerEl.hidden) renderWishPanel();
    return { merged: merged, toPush: toPush };
  }

  function mergeWithServer() {
    if (!sb || !user) return Promise.resolve(null);
    var promise;
    try {
      promise = sb.from('wishlists').select('site,item_id,item_meta,created_at');
    } catch (e) { return Promise.resolve(null); }
    return promise.then(function (res) {
      if (!res || res.error) return null;
      var r = mergeServerWishlist(res.data || []);
      if (r.toPush.length) {
        serverUpsertItems(r.toPush);
        toast('기기에 있던 찜 ' + r.toPush.length + '개를 계정에 합쳤어요');
      } else if (r.merged.length) {
        toast('찜 ' + r.merged.length + '개를 계정에서 불러왔어요');
      }
      syncPrefsToServer();
      syncNotifyToServer();
      return r;
    }).catch(function () { return null; });
  }

  function syncPrefsToServer() {
    if (!sb || !user) return;
    var p = loadPrefs();
    try {
      sb.from('user_preferences').upsert({
        user_id: user.id,
        height_range: p.height || null,
        body_type: p.body_type || null,
        fit_pref: p.fit_pref || null,
        skin_type: p.skin_type || null,
        tone: p.tone || null,
        mood: p.mood || null,
        interest_categories: p.interest_categories || [],
        budget_range: p.budget_range || null,
        updated_at: new Date().toISOString()
      }, { onConflict: 'user_id' }).then(function () {}, function () { /* ignore */ });
    } catch (e) { /* ignore */ }
  }

  function syncConsentsToServer(consents) {
    if (!sb || !user) return;
    var c = consents || loadConsents() || {};
    var n = loadNotify();
    var anyAlert = !!(c.marketing || n.price_drop || n.deadline || n.digest);
    try {
      sb.from('notification_consents').upsert({
        user_id: user.id,
        deal_alert_agreed: anyAlert,
        price_drop_agreed: !!n.price_drop,
        deadline_agreed: !!n.deadline,
        digest_agreed: !!n.digest,
        quiet_hours_enabled: !!n.quiet,
        quiet_start: 22,
        quiet_end: 8,
        channel: 'app',
        agreed_at: anyAlert ? (c.at || new Date().toISOString()) : null,
        revoked_at: anyAlert ? null : new Date().toISOString(),
        updated_at: new Date().toISOString()
      }, { onConflict: 'user_id' }).then(function () {}, function () { /* ignore */ });
    } catch (e) { /* ignore */ }
  }

  function syncNotifyToServer() { syncConsentsToServer(); }

  /* ── 헤더 바 ([♡ 찜 (N)] + [로그인/내 정보]) ─────────── */

  function heartSvg() {
    return '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false">' +
      '<path d="' + HEART_PATH + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
  }

  function buildBar() {
    bar = document.createElement('div');
    bar.className = 'member-bar';
    bar.innerHTML =
      '<button type="button" class="member-btn member-btn--wish" data-member-open="wish" aria-haspopup="dialog" aria-label="내 찜 모음 열기">' +
        heartSvg() + '<span>찜 (<b data-member-count>0</b>)</span>' +
      '</button>' +
      '<button type="button" class="member-btn member-btn--auth" data-member-open="auth" aria-haspopup="dialog">로그인</button>';
  }

  function mountBar() {
    if (!bar) return;
    var host = document.querySelector('.brandbar-in') || document.querySelector('.hero-inner');
    if (!host) return;
    if (host.querySelector('.member-bar')) return;
    if (host.classList.contains('hero-inner')) host.insertBefore(bar, host.firstChild);
    else host.appendChild(bar);
  }

  function updateHeader() {
    if (!bar) return;
    var count = loadWishlist().length;
    var c = bar.querySelector('[data-member-count]');
    if (c) c.textContent = String(count);
    var wishBtn = bar.querySelector('[data-member-open="wish"]');
    if (wishBtn) {
      wishBtn.classList.toggle('is-on', count > 0);
      wishBtn.setAttribute('aria-label', '내 찜 모음 열기 — ' + count + '개');
    }
    var auth = bar.querySelector('[data-member-open="auth"]');
    if (auth) {
      auth.textContent = user ? '내 정보' : '로그인';
      auth.classList.toggle('member-btn--me', !!user);
      auth.setAttribute('aria-label', user ? '내 정보 · 내 조건과 알림 설정' : '로그인');
    }
  }

  /* ── 카드 하트(♡) 버튼 주입 — app.js 를 건드리지 않고 지켜보다 붙인다 ── */

  function makeWishBtn(item) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'wish-btn';
    btn.setAttribute('data-wish-toggle', '');
    btn.setAttribute('data-wish-site', item.site);
    btn.setAttribute('data-wish-id', item.id);
    btn.setAttribute('data-wish-title', item.title || item.id);
    btn.setAttribute('data-wish-sub', item.sub || '');
    btn.setAttribute('data-wish-url', item.url || '');
    btn.setAttribute('data-wish-image', item.image || '');
    btn.setAttribute('data-wish-kind', item.kind || '');
    btn.setAttribute('data-wish-price', item.price || '');
    btn.setAttribute('aria-pressed', 'false');
    btn.setAttribute('aria-label', (item.title || item.id) + ' 찜하기');
    btn.innerHTML = heartSvg() + '<span class="wish-btn-label">찜</span>';
    return btn;
  }

  function syncWishBtn(btn) {
    if (!btn) return;
    var site = btn.getAttribute('data-wish-site');
    var id = btn.getAttribute('data-wish-id');
    var on = indexOfWish(loadWishlist(), site, id) !== -1;
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    var title = btn.getAttribute('data-wish-title') || id;
    btn.setAttribute('aria-label', on ? title + ' 찜 해제' : title + ' 찜하기');
  }

  function syncAllWishUi() {
    var btns = document.querySelectorAll('.wish-btn');
    for (var i = 0; i < btns.length; i++) syncWishBtn(btns[i]);
  }

  function textOf(root, sel) {
    var n = root.querySelector(sel);
    return n ? String(n.textContent || '').replace(/\s+/g, ' ').trim() : '';
  }

  function enhanceLookCard(card) {
    var existing = card.querySelector('.wish-btn');
    if (existing) { syncWishBtn(existing); return; }
    var head = card.querySelector('.look-head');
    if (!head) return;
    var id = String(card.id || '').replace(/^look-/, '');
    if (!id) return;
    var title = textOf(card, '.look-title') || textOf(card, '.look-name') || id;
    var name = textOf(card, '.look-name');
    var hook = textOf(card, '.look-hook');
    var sub = (name && name !== title) ? name : hook;
    if (sub === title) sub = '';
    var imgEl = card.querySelector('figure.shot img') || card.querySelector('img');
    var image = imgEl ? (imgEl.currentSrc || imgEl.src || '') : '';
    var kind = (card.closest && card.closest('#sec-beauty')) || id.indexOf('beauty-') === 0 ? '뷰티' : '코디';
    var btn = makeWishBtn({
      site: 'onfit', id: id, title: title, sub: sub, image: image,
      url: defaultUrl('onfit', id), kind: kind
    });
    var share = head.querySelector('.share-btn');
    if (share) head.insertBefore(btn, share); else head.appendChild(btn);
    syncWishBtn(btn);
  }

  function enhanceDealCard(card) {
    var existing = card.querySelector('.wish-btn');
    if (existing) { syncWishBtn(existing); return; }
    var actions = card.querySelector('.card-actions');
    if (!actions) return;
    var id = String(card.id || '').replace(/^item-/, '');
    if (!id) return;
    var title = textOf(card, '.card-name') || id;
    var price = textOf(card, '.price');
    var note = textOf(card, '.card-note');
    var subParts = [];
    if (price) subParts.push(price);
    if (note) subParts.push(note.length > 56 ? note.slice(0, 55).replace(/[\s,·]+$/, '') + '…' : note);
    var img = card.querySelector('.thumb img');
    var image = img ? (img.currentSrc || img.src || '') : '';
    var btn = makeWishBtn({
      site: 'nyangbaksa', id: id, title: title, sub: subParts.join(' · '), image: image,
      url: defaultUrl('nyangbaksa', id), kind: '특가', price: price
    });
    var share = actions.querySelector('.share-btn');
    if (share) actions.insertBefore(btn, share); else actions.appendChild(btn);
    syncWishBtn(btn);
  }

  function enhanceAll() {
    var looks = document.querySelectorAll('article.look[id^="look-"]');
    for (var i = 0; i < looks.length; i++) enhanceLookCard(looks[i]);
    var cards = document.querySelectorAll('#list article.card[id^="item-"]');
    for (var j = 0; j < cards.length; j++) enhanceDealCard(cards[j]);
  }

  function scheduleEnhance() {
    if (enhanceTimer) return;
    enhanceTimer = setTimeout(function () {
      enhanceTimer = null;
      enhanceAll();
    }, 20);
  }

  function startObserver() {
    if (typeof MutationObserver === 'undefined' || !document.body) return;
    var mo = new MutationObserver(function (mutations) {
      for (var i = 0; i < mutations.length; i++) {
        var m = mutations[i];
        if (m.addedNodes && m.addedNodes.length) { scheduleEnhance(); return; }
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });
  }

  /* ── 찜 토글 ─────────────────────────────── */

  function itemFromWishBtn(btn) {
    return {
      site: btn.getAttribute('data-wish-site'),
      id: btn.getAttribute('data-wish-id'),
      title: btn.getAttribute('data-wish-title') || btn.getAttribute('data-wish-id'),
      sub: btn.getAttribute('data-wish-sub') || '',
      url: btn.getAttribute('data-wish-url') || '',
      image: btn.getAttribute('data-wish-image') || '',
      kind: btn.getAttribute('data-wish-kind') || '',
      price: btn.getAttribute('data-wish-price') || '',
      active: true,
      addedAt: new Date().toISOString()
    };
  }

  function toggleWishFromBtn(btn) {
    var item = itemFromWishBtn(btn);
    if (!item.site || !item.id) return;
    var list = loadWishlist();
    var idx = indexOfWish(list, item.site, item.id);
    if (idx !== -1) {
      list.splice(idx, 1);
      saveWishlist(list);
      toast('찜을 해제했어요');
      serverDeleteItem(item.site, item.id);
    } else {
      list.unshift(item);
      saveWishlist(list);
      toast('찜했어요 — 상단 ♡ 찜 에서 모아 볼 수 있어요');
      serverUpsertItems([item]);
    }
    updateHeader();
    syncAllWishUi();
    if (drawerEl && !drawerEl.hidden) renderWishPanel();
  }

  function removeWishByKey(key) {
    var parts = String(key || '').split('|');
    var site = parts[0], id = parts.slice(1).join('|');
    var list = loadWishlist();
    var idx = indexOfWish(list, site, id);
    if (idx === -1) return;
    list.splice(idx, 1);
    saveWishlist(list);
    serverDeleteItem(site, id);
    updateHeader();
    syncAllWishUi();
    renderWishPanel();
    toast('찜을 해제했어요');
  }

  /* ── 모달 공통 (열기/닫기·포커스·Esc) ──────────── */

  function onKeydown(e) {
    if (!modalStack.length) return;
    var top = modalStack[modalStack.length - 1];
    if (e.key === 'Escape') {
      e.preventDefault();
      closeModal(top);
      return;
    }
    if (e.key !== 'Tab') return;
    var f = top.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  function openModal(el) {
    if (!el) return;
    el._lastFocus = document.activeElement;
    if (modalStack.indexOf(el) === -1) modalStack.push(el);
    el.hidden = false;
    el.style.zIndex = String(3200 + modalStack.indexOf(el) * 10);
    document.body.classList.add('member-lock');
    document.addEventListener('keydown', onKeydown);
    var focusable = el.querySelector('.member-x') || el.querySelector('button, a[href]');
    if (focusable) { try { focusable.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }

  function closeModal(el) {
    if (!el) return;
    var i = modalStack.indexOf(el);
    if (i === -1) return;
    modalStack.splice(i, 1);
    el.hidden = true;
    el.style.zIndex = '';
    if (!modalStack.length) {
      document.body.classList.remove('member-lock');
      document.removeEventListener('keydown', onKeydown);
    }
    if (el._lastFocus && document.contains(el._lastFocus)) {
      try { el._lastFocus.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }
    el._lastFocus = null;
  }

  /* ── 내 찜 모음 + 내 조건·알림 드로어 ─────────── */

  function buildDrawer() {
    if (drawerEl) return;
    drawerEl = document.createElement('div');
    drawerEl.className = 'member-modal';
    drawerEl.id = 'member-drawer';
    drawerEl.hidden = true;
    drawerEl.innerHTML =
      '<div class="member-backdrop" data-member-close></div>' +
      '<div class="member-sheet" role="dialog" aria-modal="true" aria-labelledby="member-drawer-title">' +
        '<div class="member-sheet-head">' +
          '<p class="member-kicker">MY WISH · 내 보관함</p>' +
          '<h2 class="member-title" id="member-drawer-title">내 찜 모음</h2>' +
          '<button type="button" class="member-x" data-member-close aria-label="닫기">×</button>' +
        '</div>' +
        '<div class="member-tabs" role="tablist" aria-label="내 찜 모음과 내 조건">' +
          '<button type="button" class="member-tab" role="tab" data-member-tab="wish" aria-selected="true">내 찜 모음 <span data-member-count-tab>(0)</span></button>' +
          '<button type="button" class="member-tab" role="tab" data-member-tab="prefs" aria-selected="false">내 조건·알림 설정</button>' +
        '</div>' +
        '<div class="member-body">' +
          '<section class="member-panel" data-member-panel="wish" role="tabpanel"></section>' +
          '<section class="member-panel" data-member-panel="prefs" role="tabpanel" hidden></section>' +
        '</div>' +
        '<div class="member-foot">' +
          '<button type="button" data-member-legal="terms">이용약관</button>' +
          '<button type="button" data-member-legal="privacy">개인정보처리방침</button>' +
          '<span>문의 hohilee@naver.com</span>' +
        '</div>' +
      '</div>';
    document.body.appendChild(drawerEl);
  }

  function siteLabelOf(it) {
    if (it.site === 'onfit') return '온핏' + (it.kind ? ' · ' + it.kind : '');
    return '특가' + (it.kind && it.kind !== '특가' ? ' · ' + it.kind : '');
  }

  function wishItemHtml(it) {
    var img = safeUrl(it.image);
    var url = safeUrl(it.url) || defaultUrl(it.site, it.id);
    var key = wishKey(it.site, it.id);
    var thumb = img
      ? '<img class="member-wish-thumb" src="' + esc(img) + '" alt="" loading="lazy" width="52" height="52">'
      : '<span class="member-wish-thumb member-wish-thumb--empty" aria-hidden="true">♡</span>';
    return '<li class="member-wish-item" data-wish-item="' + esc(key) + '">' +
      thumb +
      '<div class="member-wish-info">' +
        '<span class="member-wish-site">' + esc(siteLabelOf(it)) + '</span>' +
        '<a class="member-wish-title" href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(it.title) + '</a>' +
        (it.sub ? '<p class="member-wish-sub">' + esc(it.sub) + '</p>' : '') +
      '</div>' +
      '<div class="member-wish-actions">' +
        '<button type="button" class="member-mini" data-wish-copy="' + esc(key) + '" aria-label="' + esc(it.title) + ' 링크 복사">링크 복사</button>' +
        '<button type="button" class="member-mini member-mini--heart" data-wish-remove="' + esc(key) + '" aria-pressed="true" aria-label="' + esc(it.title) + ' 찜 해제">♥</button>' +
      '</div>' +
    '</li>';
  }

  function renderWishPanel() {
    if (!drawerEl) return;
    var panel = drawerEl.querySelector('[data-member-panel="wish"]');
    if (!panel) return;
    var list = loadWishlist();
    var filter = drawerState.filter;
    var activeOnly = drawerState.activeOnly;

    var filtered = list.filter(function (it) {
      if (filter !== 'all' && it.site !== filter) return false;
      if (activeOnly && it.active === false) return false;
      return true;
    });
    filtered.sort(function (a, b) {
      return String(b.addedAt || '').localeCompare(String(a.addedAt || ''));
    });

    var tabCount = drawerEl.querySelector('[data-member-count-tab]');
    if (tabCount) tabCount.textContent = '(' + list.length + ')';

    function chip(attrs, label) { return '<button type="button" class="member-chip" ' + attrs + '>' + label + '</button>'; }

    var html = '';
    html += '<div class="member-upsell"' + (user ? ' hidden' : '') + '>' +
      '<div class="member-upsell-copy"><strong>3초 로그인하고 기기 상관없이 보관하기</strong>' +
      '<p>방금 마음에 들었던 코디·특가, 로그인해 두면 다음에도 바로 꺼내 볼 수 있어요.</p></div>' +
      '<button type="button" class="member-upsell-cta" data-member-open="login">로그인</button>' +
    '</div>';
    if (user) {
      html += '<p class="member-who">' + esc(displayName()) + '님으로 로그인돼 있어요 · 기기의 찜은 계정과 자동으로 합쳐져요. ' +
        '<button type="button" class="member-link" data-member-logout>로그아웃</button></p>';
    }
    html += '<div class="member-filters" role="group" aria-label="찜 필터">' +
      '<button type="button" class="member-chip" data-wish-filter="all" aria-pressed="' + (filter === 'all' ? 'true' : 'false') + '">전체</button>' +
      '<button type="button" class="member-chip" data-wish-filter="onfit" aria-pressed="' + (filter === 'onfit' ? 'true' : 'false') + '">온핏</button>' +
      '<button type="button" class="member-chip" data-wish-filter="nyangbaksa" aria-pressed="' + (filter === 'nyangbaksa' ? 'true' : 'false') + '">특가</button>' +
      chip('data-wish-filter-active aria-pressed="' + (activeOnly ? 'true' : 'false') + '"', '진행 중만') +
    '</div>';

    if (!list.length) {
      html += '<div class="member-empty">' +
        '<span class="member-empty-heart" aria-hidden="true">♡</span>' +
        '<p class="member-empty-title">아직 찜한 코디·특가가 없어요</p>' +
        '<p class="member-empty-sub">카드의 <b>찜</b> 하트를 누르면 여기에 모여요. 로그인하면 기기를 바꿔도 그대로 볼 수 있어요.</p>' +
      '</div>';
    } else if (!filtered.length) {
      html += '<p class="member-empty-sub member-empty-sub--filter">이 필터에 맞는 찜이 없어요. 다른 필터를 눌러 보세요.</p>';
    } else {
      html += '<ul class="member-wish-list">' + filtered.map(wishItemHtml).join('') + '</ul>';
    }
    panel.innerHTML = html;
  }

  function switchHtml(key, title, desc, on) {
    return '<label class="member-switch">' +
      '<input type="checkbox" data-notify="' + key + '"' + (on ? ' checked' : '') + '>' +
      '<span class="member-switch-ui" aria-hidden="true"></span>' +
      '<span class="member-switch-text"><b>' + esc(title) + '</b><small>' + esc(desc) + '</small></span>' +
    '</label>';
  }

  function currentGroups() { return SITE === 'onfit' ? ONFIT_GROUPS : DEAL_GROUPS; }

  function renderPrefsPanel() {
    if (!drawerEl) return;
    var panel = drawerEl.querySelector('[data-member-panel="prefs"]');
    if (!panel) return;
    var prefs = loadPrefs();
    var notify = loadNotify();
    var groups = currentGroups();
    var html = '';

    if (!user) {
      html += '<div class="member-guest-note">' +
        '<p>지금은 이 기기에만 저장돼요. 로그인하면 기기 상관없이 계정에 보관돼요.</p>' +
        '<button type="button" class="member-link" data-member-open="login">3초 로그인</button>' +
      '</div>';
    }

    html += '<p class="member-section-title">내 조건 <small>' + (SITE === 'onfit' ? '코디·뷰티 추천에 활용해요' : '특가 알림을 고를 때 활용해요') + '</small></p>';
    groups.forEach(function (g) {
      html += '<div class="member-pref-group">' +
        '<span class="member-pref-label">' + esc(g.label) + (g.multi ? ' <small>여러 개 선택 가능</small>' : ' <small>하나 선택</small>') + '</span>' +
        '<div class="member-chips" role="group" aria-label="' + esc(g.label) + '">';
      g.options.forEach(function (opt) {
        var on = g.multi ? (prefs[g.key] || []).indexOf(opt) !== -1 : prefs[g.key] === opt;
        html += '<button type="button" class="member-chip" data-pref-chip="' + esc(g.key + '|' + opt) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(opt) + '</button>';
      });
      html += '</div></div>';
    });

    html += '<p class="member-section-title member-section-title--notify">알림 설정 <small>동의한 항목만 보내 드려요</small></p>';
    html += '<div class="member-switches">' +
      switchHtml('price_drop', '가격 변동 알림', '찜한 특가가 내려가면 알려 드려요', notify.price_drop) +
      switchHtml('deadline', '마감 임박 알림 (D-1)', '특가가 끝나기 하루 전에 알려 드려요', notify.deadline) +
      switchHtml('digest', '요약 알림', '매일 아침 고른 특가를 한 번에 보내 드려요', notify.digest) +
      switchHtml('quiet', '방해 금지 시간 (22:00 ~ 08:00)', '이 시간에는 알림을 보내지 않아요', notify.quiet) +
    '</div>';

    html += '<div class="member-danger">' +
      '<b>즉시 탈퇴 안내</b>' +
      '<p>회원 탈퇴는 <strong>내 정보 → 회원 탈퇴</strong>에서 바로 처리돼요. 탈퇴하면 계정과 찜·내 조건·알림 동의가 서버에서 즉시 파기되고, 별도로 보관하는 기간은 없어요.</p>' +
      '<button type="button" class="member-danger-btn" data-member-withdraw>회원 탈퇴</button>' +
    '</div>';

    panel.innerHTML = html;
  }

  function switchTab(tab) {
    if (!drawerEl) return;
    drawerState.tab = tab === 'prefs' ? 'prefs' : 'wish';
    var isPrefs = drawerState.tab === 'prefs';
    var tabs = drawerEl.querySelectorAll('[data-member-tab]');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].setAttribute('aria-selected', tabs[i].getAttribute('data-member-tab') === drawerState.tab ? 'true' : 'false');
    }
    drawerEl.querySelector('[data-member-panel="wish"]').hidden = isPrefs;
    drawerEl.querySelector('[data-member-panel="prefs"]').hidden = !isPrefs;
    var title = drawerEl.querySelector('#member-drawer-title');
    if (title) title.textContent = isPrefs ? '내 조건·알림 설정' : '내 찜 모음';
    if (isPrefs) renderPrefsPanel(); else renderWishPanel();
  }

  function openDrawer(tab) {
    buildDrawer();
    renderWishPanel();
    renderPrefsPanel();
    switchTab(tab === 'prefs' ? 'prefs' : 'wish');
    openModal(drawerEl);
  }

  function togglePrefChip(btn) {
    var raw = btn.getAttribute('data-pref-chip') || '';
    var cut = raw.indexOf('|');
    var key = cut === -1 ? raw : raw.slice(0, cut);
    var val = cut === -1 ? '' : raw.slice(cut + 1);
    var groups = currentGroups();
    var g = null;
    for (var i = 0; i < groups.length; i++) if (groups[i].key === key) { g = groups[i]; break; }
    if (!g) return;
    var prefs = loadPrefs();
    if (g.multi) {
      var arr = Array.isArray(prefs[key]) ? prefs[key].slice() : [];
      var idx = arr.indexOf(val);
      if (idx !== -1) arr.splice(idx, 1); else arr.push(val);
      prefs[key] = arr;
    } else {
      prefs[key] = prefs[key] === val ? '' : val;
    }
    savePrefs(prefs);
    renderPrefsPanel();
    syncPrefsToServer();
    toast('내 조건을 저장했어요');
  }

  function handleNotifyChange(input) {
    var key = input.getAttribute('data-notify');
    if (!key) return;
    var n = loadNotify();
    n[key] = !!input.checked;
    saveNotify(n);
    syncNotifyToServer();
    toast('알림 설정을 저장했어요');
  }

  function signOut() {
    if (sb && sb.auth && sb.auth.signOut) {
      try { sb.auth.signOut().catch(function () {}); } catch (e) { /* ignore */ }
    }
    setUser(null);
    toast('로그아웃했어요');
  }

  function withdraw() {
    if (!user) { toast('로그인 후 회원 탈퇴를 할 수 있어요'); return; }
    if (!sb) {
      toast('연결 준비 중이에요 — 로그인 연동이 열리면 이 화면에서 즉시 탈퇴할 수 있어요');
      return;
    }
    var ok = true;
    try { ok = window.confirm('정말 탈퇴하시겠어요?\n찜·내 조건·알림 동의가 서버에서 즉시 파기되고 되돌릴 수 없어요.'); } catch (e) { ok = false; }
    if (!ok) return;
    sb.auth.getSession().then(function (res) {
      var session = res && res.data ? res.data.session : null;
      var token = session && session.access_token ? session.access_token : '';
      if (!token) throw new Error('no session');
      return fetch(SUPABASE_URL + '/functions/v1/delete-account', {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer ' + token,
          'apikey': SUPABASE_ANON_KEY,
          'Content-Type': 'application/json'
        },
        body: '{}'
      });
    }).then(function (r) {
      if (!r || !r.ok) throw new Error('delete failed');
      removeKey(K_WISH); removeKey(K_PREFS); removeKey(K_NOTIFY); removeKey(K_CONSENTS);
      setUser(null);
      if (sb) { try { sb.auth.signOut(); } catch (e) { /* ignore */ } }
      renderWishPanel(); renderPrefsPanel();
      toast('탈퇴가 완료됐어요. 모든 정보가 파기됐습니다.');
    }).catch(function () {
      toast('탈퇴 처리에 실패했어요. 문의 hohilee@naver.com');
    });
  }

  /* ── 로그인 모달 ─────────────────────────── */

  function buildLogin() {
    if (loginEl) return;
    loginEl = document.createElement('div');
    loginEl.className = 'member-modal';
    loginEl.id = 'member-login';
    loginEl.hidden = true;
    loginEl.innerHTML =
      '<div class="member-backdrop" data-member-close></div>' +
      '<div class="member-sheet member-sheet--narrow" role="dialog" aria-modal="true" aria-labelledby="member-login-title">' +
        '<div class="member-sheet-head">' +
          '<p class="member-kicker">3초 로그인</p>' +
          '<h2 class="member-title" id="member-login-title">로그인하고 내 찜을 어디서나</h2>' +
          '<button type="button" class="member-x" data-member-close aria-label="닫기">×</button>' +
        '</div>' +
        '<div class="member-body">' +
          '<p class="member-lead">방금 마음에 들었던 코디·특가, 로그인해 두면 다음에도 바로 꺼내 볼 수 있어요.</p>' +
          '<div class="member-checks">' +
            '<label class="member-check member-check--all"><input type="checkbox" data-consent="all"><span>전체 동의하기</span></label>' +
            '<label class="member-check"><input type="checkbox" data-consent="terms"><span><span class="member-req">[필수]</span>서비스 이용약관 동의 <button type="button" class="member-link" data-member-legal="terms">보기</button></span></label>' +
            '<label class="member-check"><input type="checkbox" data-consent="privacy"><span><span class="member-req">[필수]</span>개인정보 수집·이용 및 국외 이전 동의 <button type="button" class="member-link" data-member-legal="privacy">보기</button></span></label>' +
            '<label class="member-check"><input type="checkbox" data-consent="marketing"><span><span class="member-opt">[선택]</span>특가·신상 소식 알림 수신 동의</span></label>' +
          '</div>' +
          '<div class="member-oauth">' +
            '<button type="button" class="member-oauth-btn member-oauth--kakao" data-oauth="kakao" disabled>' + KAKAO_ICON + '<span>카카오로 3초 만에 시작하기</span></button>' +
            '<button type="button" class="member-oauth-btn member-oauth--google" data-oauth="google" disabled>' + GOOGLE_ICON + '<span>구글로 시작하기</span></button>' +
          '</div>' +
          '<p class="member-notice" data-login-notice role="status" hidden></p>' +
          '<p class="member-fine">선택 항목에 동의하지 않아도 찜·내 조건 저장은 그대로 이용할 수 있어요. 동의는 내 조건·알림 설정에서 언제든 철회할 수 있어요.</p>' +
        '</div>' +
      '</div>';
    document.body.appendChild(loginEl);
  }

  function openLogin() {
    buildLogin();
    var notice = loginEl.querySelector('[data-login-notice]');
    if (notice) notice.hidden = true;
    // 이전에 저장한 동의가 있으면 체크 상태를 되살린다
    var saved = loadConsents();
    if (saved) {
      var set = function (name, v) { var el = loginEl.querySelector('[data-consent="' + name + '"]'); if (el) el.checked = !!v; };
      set('terms', saved.terms); set('privacy', saved.privacy); set('marketing', saved.marketing);
      var all = loginEl.querySelector('[data-consent="all"]');
      if (all) all.checked = !!(saved.terms && saved.privacy && saved.marketing);
    }
    updateLoginButtons();
    openModal(loginEl);
  }

  function updateLoginButtons() {
    if (!loginEl) return;
    var terms = loginEl.querySelector('[data-consent="terms"]');
    var privacy = loginEl.querySelector('[data-consent="privacy"]');
    var ok = !!(terms && terms.checked && privacy && privacy.checked);
    var btns = loginEl.querySelectorAll('[data-oauth]');
    for (var i = 0; i < btns.length; i++) btns[i].disabled = !ok;
    if (!ok) { var notice = loginEl.querySelector('[data-login-notice]'); if (notice) notice.hidden = true; }
  }

  function handleConsentChange(input) {
    if (!loginEl) return;
    var which = input.getAttribute('data-consent');
    var all = loginEl.querySelector('[data-consent="all"]');
    var terms = loginEl.querySelector('[data-consent="terms"]');
    var privacy = loginEl.querySelector('[data-consent="privacy"]');
    var marketing = loginEl.querySelector('[data-consent="marketing"]');
    if (which === 'all') {
      var v = !!input.checked;
      terms.checked = v; privacy.checked = v; marketing.checked = v;
    } else {
      all.checked = !!(terms.checked && privacy.checked && marketing.checked);
    }
    updateLoginButtons();
  }

  function showLoginNotice(msg) {
    if (!loginEl) return;
    var notice = loginEl.querySelector('[data-login-notice]');
    if (!notice) return;
    notice.textContent = msg;
    notice.hidden = false;
  }

  function startOAuth(provider) {
    var marketing = loginEl.querySelector('[data-consent="marketing"]');
    saveConsents({
      terms: true, privacy: true, marketing: !!(marketing && marketing.checked),
      at: new Date().toISOString()
    });
    if (!hasSupabaseConfig()) {
      showLoginNotice('연결 준비 중이에요 — 카카오·구글 로그인 연동을 마무리하고 있어요. 지금 찜한 것은 이 기기에 그대로 저장되고, 연동이 열리면 그대로 합쳐집니다.');
      return;
    }
    showLoginNotice('로그인 화면으로 이동하고 있어요…');
    loadSupabase().then(function (client) {
      if (!client) {
        var redirect = location.origin + location.pathname;
        location.href = SUPABASE_URL + '/auth/v1/authorize?provider=' + encodeURIComponent(provider) +
          '&redirect_to=' + encodeURIComponent(redirect);
        return;
      }
      try {
        var p = client.auth.signInWithOAuth({
          provider: provider,
          options: { redirectTo: location.origin + location.pathname }
        });
        if (p && typeof p.then === 'function') {
          p.then(function (res) {
            if (res && res.error) showLoginNotice('로그인을 시작하지 못했어요: ' + res.error.message);
          }, function (err) {
            showLoginNotice('로그인을 시작하지 못했어요: ' + (err && err.message ? err.message : '잠시 뒤 다시 시도해 주세요'));
          });
        }
      } catch (e) {
        showLoginNotice('로그인을 시작하지 못했어요: ' + e.message);
      }
    });
  }

  /* ── 약관·개인정보 요약 모달 ─────────────────── */

  function buildLegal() {
    if (legalEl) return;
    legalEl = document.createElement('div');
    legalEl.className = 'member-modal';
    legalEl.id = 'member-legal';
    legalEl.hidden = true;
    legalEl.innerHTML =
      '<div class="member-backdrop" data-member-close></div>' +
      '<div class="member-sheet" role="dialog" aria-modal="true" aria-labelledby="member-legal-title">' +
        '<div class="member-sheet-head">' +
          '<p class="member-kicker">약관·개인정보 요약</p>' +
          '<h2 class="member-title" id="member-legal-title">이용약관 · 개인정보처리방침 요약</h2>' +
          '<button type="button" class="member-x" data-member-close aria-label="닫기">×</button>' +
        '</div>' +
        '<div class="member-body member-legal">' + LEGAL_HTML + '</div>' +
        '<div class="member-foot"><a href="privacy.html">전체 개인정보처리방침 보기</a><span>시행일 2026-12-18</span></div>' +
      '</div>';
    document.body.appendChild(legalEl);
  }

  function openLegal(which) {
    buildLegal();
    openModal(legalEl);
    var sec = legalEl.querySelector('#legal-' + (which === 'privacy' ? 'privacy' : 'terms'));
    if (sec && sec.scrollIntoView) {
      try { sec.scrollIntoView({ block: 'start' }); } catch (e) { /* ignore */ }
    }
  }

  /* ── 클릭·변경 이벤트 (문서 위임) ─────────────── */

  function onClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;

    var wishBtn = t.closest('.wish-btn');
    if (wishBtn) {
      e.preventDefault();
      toggleWishFromBtn(wishBtn);
      return;
    }

    var closeBtn = t.closest('[data-member-close]');
    if (closeBtn) {
      var modal = closeBtn.closest('.member-modal');
      if (modal) { e.preventDefault(); closeModal(modal); }
      return;
    }

    var legalBtn = t.closest('[data-member-legal]');
    if (legalBtn) {
      e.preventDefault();
      e.stopPropagation();
      openLegal(legalBtn.getAttribute('data-member-legal'));
      return;
    }

    var btn = t.closest('button');
    if (!btn) return;

    if (btn.hasAttribute('data-oauth')) {
      if (btn.disabled) return;
      startOAuth(btn.getAttribute('data-oauth'));
      return;
    }

    var open = btn.getAttribute('data-member-open');
    if (open) {
      if (open === 'wish') openDrawer('wish');
      else if (open === 'auth') { if (user) openDrawer('prefs'); else openLogin(); }
      else if (open === 'login') openLogin();
      return;
    }

    var tab = btn.getAttribute('data-member-tab');
    if (tab) { switchTab(tab); return; }

    if (btn.hasAttribute('data-member-logout')) { signOut(); return; }

    var wf = btn.getAttribute('data-wish-filter');
    if (wf) { drawerState.filter = wf; renderWishPanel(); return; }

    if (btn.hasAttribute('data-wish-filter-active')) {
      drawerState.activeOnly = !drawerState.activeOnly;
      renderWishPanel();
      return;
    }

    var wc = btn.getAttribute('data-wish-copy');
    if (wc !== null && wc !== undefined && wc !== '') {
      var partsC = wc.split('|');
      var siteC = partsC[0], idC = partsC.slice(1).join('|');
      var listC = loadWishlist();
      var idxC = indexOfWish(listC, siteC, idC);
      if (idxC === -1) return;
      var itemC = listC[idxC];
      var urlC = safeUrl(itemC.url) || defaultUrl(itemC.site, itemC.id);
      copyText(urlC, function (ok) { toast(ok ? '링크를 복사했어요' : '주소를 직접 복사해 주세요'); });
      return;
    }

    var wr = btn.getAttribute('data-wish-remove');
    if (wr !== null && wr !== undefined && wr !== '') { removeWishByKey(wr); return; }

    if (btn.hasAttribute('data-pref-chip')) { togglePrefChip(btn); return; }

    if (btn.hasAttribute('data-member-withdraw')) { withdraw(); return; }
  }

  function onChange(e) {
    var el = e.target;
    if (!el || !el.getAttribute) return;
    if (el.matches && el.matches('input[data-consent]')) handleConsentChange(el);
    else if (el.matches && el.matches('input[data-notify]')) handleNotifyChange(el);
  }

  function onStorage(e) {
    if (!e) return;
    if (e.key === K_WISH || e.key === null) {
      updateHeader();
      syncAllWishUi();
      if (drawerEl && !drawerEl.hidden) renderWishPanel();
    }
    if (e.key === K_USER || e.key === null) {
      var cached = loadCachedUser();
      if (cached && (!user || user.id !== cached.id)) { user = cached; updateHeader(); }
    }
  }

  /* ── 시작 ────────────────────────────────── */

  function detectSite() {
    var attr = document.body ? document.body.getAttribute('data-member-site') : '';
    if (attr === 'onfit' || attr === 'nyangbaksa') return attr;
    if (document.querySelector('.look-grid')) return 'onfit';
    if (document.querySelector('#list.grid')) return 'nyangbaksa';
    return 'onfit';
  }

  function init() {
    SITE = detectSite();
    buildBar();
    mountBar();
    updateHeader();
    enhanceAll();
    scheduleEnhance();
    startObserver();
    initAuth();
    document.addEventListener('click', onClick);
    document.addEventListener('change', onChange);
    window.addEventListener('storage', onStorage);
    window.addEventListener('load', function () { enhanceAll(); updateHeader(); });

    window.MemberUI = {
      site: SITE,
      isLoggedIn: function () { return !!user; },
      getUser: function () { return user; },
      getWishlist: loadWishlist,
      mergeServerWishlist: mergeServerWishlist,
      openDrawer: openDrawer,
      openLogin: openLogin,
      openLegal: openLegal,
      closeAll: function () { while (modalStack.length) closeModal(modalStack[modalStack.length - 1]); },
      storageKeys: { wish: K_WISH, prefs: K_PREFS, notify: K_NOTIFY, consents: K_CONSENTS, user: K_USER }
    };
    document.documentElement.setAttribute('data-member-ready', SITE);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
