/* 공유하기 — 모바일은 navigator.share(공유 시트), PC 등 미지원·실패·취소 시
   링크 복사 + 이메일 보내기 모달을 띄운다.
   [data-share] 버튼 하나로 동작한다(이벤트 위임 — 나중에 그려지는 카드도 자동 연결).
   버튼에 data-share-url / data-share-title / data-share-text / data-share-heading 이 없으면
   페이지의 canonical · og:title · meta description 에서 읽는다. */
(function () {
  'use strict';

  var ICON_LINK =
    '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
    '<path d="M10 13.5a4.5 4.5 0 0 0 6.4.4l2.3-2.3a4.5 4.5 0 0 0-6.4-6.4l-1.3 1.3"/>' +
    '<path d="M14 10.5a4.5 4.5 0 0 0-6.4-.4l-2.3 2.3a4.5 4.5 0 0 0 6.4 6.4l1.3-1.3"/></svg>';
  var ICON_MAIL =
    '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
    '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7.5 8 5.5 8-5.5"/></svg>';

  var modalEl = null, urlInput = null, headingEl = null, mailLink = null, copyBtn = null, closeBtn = null;
  var toastEl = null, toastTimer = null, lastFocus = null;

  function metaContent(selector) {
    var m = document.querySelector(selector);
    return (m && (m.content || m.getAttribute('href'))) || '';
  }

  function resolveData(btn) {
    var url = btn.getAttribute('data-share-url') || '';
    if (!url) {
      url = metaContent('link[rel="canonical"]') || (location.origin + location.pathname);
    }
    var title = btn.getAttribute('data-share-title') || '';
    if (!title) title = metaContent('meta[property="og:title"]') || document.title;
    /* data-share-text 가 없으면(글 페이지 버튼) 페이지 설명문을 쓴다. 카드 버튼은 빈 값이어도 속성으로 들어온다 */
    var text = btn.getAttribute('data-share-text');
    if (text === null) text = metaContent('meta[name="description"]') || '';
    var heading = btn.getAttribute('data-share-heading') || title;
    return { url: url, title: title, text: text, heading: heading };
  }

  function build() {
    if (modalEl) return;
    modalEl = document.createElement('div');
    modalEl.className = 'share-modal';
    modalEl.setAttribute('hidden', '');
    modalEl.innerHTML =
      '<div class="share-backdrop" data-share-close></div>' +
      '<div class="share-dialog" role="dialog" aria-modal="true" aria-labelledby="share-modal-title">' +
        '<p class="share-kicker">공유하기</p>' +
        '<h2 class="share-title" id="share-modal-title"></h2>' +
        '<label class="share-url-label" for="share-url">공유 주소</label>' +
        '<textarea class="share-url" id="share-url" rows="2" readonly inputmode="url" autocomplete="off" spellcheck="false"></textarea>' +
        '<div class="share-opts">' +
          '<button type="button" class="share-opt share-opt--copy">' + ICON_LINK + '<span>링크 복사</span></button>' +
          '<a class="share-opt share-opt--mail" href="mailto:">' + ICON_MAIL + '<span>이메일로 보내기</span></a>' +
        '</div>' +
        '<button type="button" class="share-close" data-share-close>닫기</button>' +
      '</div>';
    document.body.appendChild(modalEl);

    headingEl = modalEl.querySelector('.share-title');
    urlInput = modalEl.querySelector('.share-url');
    mailLink = modalEl.querySelector('.share-opt--mail');
    copyBtn = modalEl.querySelector('.share-opt--copy');
    closeBtn = modalEl.querySelector('.share-close');
    copyBtn.addEventListener('click', onCopy);
  }

  function onKey(e) {
    if (!modalEl || modalEl.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); closeModal(); return; }
    if (e.key !== 'Tab') return;
    var f = modalEl.querySelectorAll('button, a[href], input, textarea');
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  function openModal(data) {
    build();
    headingEl.textContent = data.heading || data.title || '공유하기';
    urlInput.value = data.url;
    var subject = data.title || '';
    var body = (data.text ? data.text + '\n\n' : '') + data.url;
    mailLink.href = 'mailto:?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
    lastFocus = document.activeElement;
    modalEl.hidden = false;
    try { urlInput.style.height = 'auto'; urlInput.style.height = (urlInput.scrollHeight + 2) + 'px'; } catch (e) { /* ignore */ }
    document.addEventListener('keydown', onKey);
    /* 주소칸에 포커스를 주면 모바일에서 키보드가 올라오므로 복사 버튼으로 포커스를 보낸다 */
    try { copyBtn.focus(); } catch (e) { /* ignore */ }
  }

  function closeModal() {
    if (!modalEl || modalEl.hidden) return;
    modalEl.hidden = true;
    document.removeEventListener('keydown', onKey);
    if (lastFocus && typeof lastFocus.focus === 'function' && document.contains(lastFocus)) {
      try { lastFocus.focus(); } catch (e) { /* ignore */ }
    }
    lastFocus = null;
  }

  function showToast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'share-toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, 2000);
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

  function onCopy() {
    if (!urlInput) return;
    var text = urlInput.value;
    function done() { showToast('복사됨'); }
    function fail() {
      if (legacyCopy(text)) { done(); return; }
      try { urlInput.focus(); urlInput.select(); } catch (e) { /* ignore */ }
      showToast('주소를 눌러 직접 복사해 주세요');
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        navigator.clipboard.writeText(text).then(done, fail);
      } catch (e) { fail(); }
    } else {
      fail();
    }
  }

  function launch(data) {
    if (navigator.share) {
      try {
        var p = navigator.share({ title: data.title, text: data.text, url: data.url });
        if (p && typeof p.then === 'function') {
          p.then(function () { /* 공유 시트에서 전달 완료 */ }, function () {
            /* 취소·실패·권한 오류 → 링크 복사·이메일 대안을 보여 준다 */
            openModal(data);
          });
        }
        return;
      } catch (e) {
        /* navigator.share 가 동기 오류를 내면 아래 모달로 */
      }
    }
    openModal(data);
  }

  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('[data-share-close]')) {
      if (modalEl && !modalEl.hidden) closeModal();
      return;
    }
    var btn = t.closest('[data-share]');
    if (!btn) return;
    e.preventDefault();
    launch(resolveData(btn));
  });
})();
