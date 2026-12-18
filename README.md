# 냥박사 오늘의 특가 (nyangbaksa-deals)

생활용품·식품 최저가를 **매일 갱신**하는 정적 사이트입니다. 서버도 데이터베이스도 없고,
**`data/items.json` 한 파일**을 고치면 사이트의 목록·개수·날짜 표시가 전부 바뀝니다.
GitHub Pages가 `main` 브랜치 루트를 그대로 배포합니다.

- 공개 주소: `https://<계정명>.github.io/nyangbaksa-deals/`
- 광고·추적·폼 없음(개인정보 수집 없음). 쿠팡 파트너스 제휴 링크만 있습니다.

## 구조

```
index.html            화면 뼈대(검색·필터·정렬 UI, 하단 고지)
assets/style.css      스타일(모바일 우선, 다크모드 지원)
assets/app.js         items.json을 fetch해서 카드를 그리고 필터·정렬 처리
assets/img/           상품 사진·브랜드 캐릭터(직접 보관, 외부 핫링크 없음)
data/items.json       ★ 상품 목록 — 이 파일만 고치면 사이트가 바뀐다
i/{상품ID}.html       상품별 정적 공유 페이지(카톡 미리보기용 og:* + ?item= 리다이렉트) — 자동 생성
scripts/build-share-pages.py  items.json 으로 i/*.html 을 다시 만드는 스크립트
posts/                읽을거리 글
robots.txt            검색 로봇 허용
.nojekyll             GitHub Pages의 Jekyll 처리 생략
```

## data/items.json 스키마

```json
{
  "site": "냥박사 오늘의 특가",
  "updated": "2026-12-17",
  "items": [
    {
      "id": "schick-hydro5-handle-13-blades",
      "name": "쉬크 하이드로5 오리지널 면도기 핸들 + 날 13p + 커버, 1세트, 13개입",
      "price": 19900,
      "origPrice": 26900,
      "url": "https://link.coupang.com/a/jysvwurYyW",
      "image": "assets/img/razor.jpg",
      "category": "생필품",
      "confirmedDate": "2026-12-16",
      "added": "2026-12-17",
      "note": "창문 샷시 틈 3m, 겨울 바람 막이"
    }
  ]
}
```

| 필드 | 필수 | 설명 |
|---|---|---|
| `id` | O | 고유 문자열(영문·숫자·하이픈). 같은 상품은 계속 같은 id를 쓴다. |
| `name` | O | 상품 이름. 쿠팡 상품명 그대로. |
| `price` | O | 현재 판매가(원, 숫자만). **직접 확인한 값만.** |
| `origPrice` | | 정가(원). 없거나 모르면 `null`. 있으면 할인율을 자동 계산해 표시. |
| `url` | O | 쿠팡 파트너스 단축 링크(`https://link.coupang.com/a/...`). |
| `image` | O | 저장소 안 사진 경로(`assets/img/...`). 외부 URL 핫링크는 쓰지 않는다. |
| `category` | O | `생필품` · `생활가전` · `식품` 중 하나(필터 칩과 일치해야 함). |
| `confirmedDate` | O | 가격을 직접 본 날짜 `YYYY-MM-DD`. 카드에 "2026.12.16 확인"으로 표시. |
| `added` | O | 이 사이트에 처음 올린 날짜 `YYYY-MM-DD`. **오늘 날짜인 항목 수가 상단 "오늘 새로 넣은 N개"** 가 된다. |
| `note` | | 한 줄 설명(선택). |

루트의 `updated`는 목록 전체를 마지막으로 손본 날짜이며, 필터 줄에 "2026.12.17 갱신"으로 나온다.

## 상품 추가·갱신 절차

1. **링크 확인** — `curl -s -o /dev/null -D - "<단축링크>" | grep -i location` 으로
   **302**와 `lptag=AF9747118`이 찍히는지 본다. 안 찍히면 그 상품은 올리지 않는다.
2. **사진 준비** — 쿠팡 상품 이미지를 640px 이하 JPEG로 줄여 `assets/img/`에 넣는다(파일 30~80KB 권장).
3. **items.json에 한 항목 추가** — `price`는 직접 본 값, `confirmedDate`는 본 날짜, `added`는 오늘 날짜.
4. **push** — `git add -A && git commit -m "update items 2026-12-18" && git push`.
   GitHub Pages가 1분 안에 자동 재배포한다.
5. **확인** — 공개 주소를 열어 카드 수·상단 "오늘 새로 넣은 N개"·링크가 맞는지 본다.

### 지키는 규칙

- 사이트 상품은 **1만원대 이하 위주, 최대 3만원**(생필품·식품·소형 생활가전). 고가 가전은 올리지 않는다.
- **가격을 추측해 쓰지 않는다.** 확인한 값과 날짜만. 쿠팡이 막혀 새 가격을 못 봤으면 기존 값과 날짜를 그대로 둔다.
- 링크 없는 카드, 사진 없는 카드는 넣지 않는다.
- 실명·전화번호·주소·개인 계정 아이디는 넣지 않는다. 브랜드명(냥박사)만 쓴다.
- 하단 대가성 문구와 가격 고지는 **빼지 않는다.**

## 나중에 할 일: 도메인 연결

지금은 `github.io` 주소만 쓴다. 무료 도메인(`nyangbaksa.kro.kr` 계열 등)을 붙일 때는:

1. 도메인 DNS에서 **CNAME** 레코드를 `<계정명>.github.io` 로 지정한다(루트 도메인이면 A 레코드 4개:
   `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153` — 또는 apex는 CNAME 대신 ALIAS 지원 DNS 사용).
2. 저장소 루트에 **`CNAME` 파일**을 만들어 도메인 한 줄만 넣고 push한다(예: `nyangbaksa.kro.kr`).
3. 저장소 Settings → Pages → Custom domain에 같은 도메인을 넣고 **Enforce HTTPS**를 켠다(인증서 발급까지 몇 분~몇 시간).
4. 연결 뒤 `https://<도메인>/nyangbaksa-deals/`가 아니라 **루트(`https://<도메인>/`)** 로 열리도록
   `index.html`의 모든 경로가 상대경로(`assets/...`, `data/items.json`)로 되어 있는지 확인한다.
   상대경로라서 루트든 하위 폴더든 그대로 동작한다.
5. 검색 등록(구글 서치콘솔·네이버 서치어드바이저)에 새 주소를 추가한다.

> 이 저장소에는 **아직 `CNAME` 파일이 없다**(도메인 작업이 따로 진행 중). 위 2번만 하면 붙는다.

## 로컬에서 보기

```sh
python3 -m http.server 8080   # 저장소 루트에서
# http://localhost:8080/
```

`file://`로 열면 `fetch`가 막혀 목록이 안 나온다. 반드시 http로 열 것.

## 공유하기 버튼 (`assets/share.js`) — 2026-12-18 추가

- **특가 상품 카드**: `최저가 보기` 옆에 공유 아이콘 + `공유하기` 버튼. 공유 주소는 상품마다 고유한
  `https://hohilee-cmyk.github.io/nyangbaksa-deals/i/{id}.html` 이다. 이 정적 페이지에는 그 상품의 실제 사진
  (`og:image` 절대 URL)·이름·가격(`og:title`/`og:description`)이 들어 있어 카카오톡 미리보기에 상품 사진이 뜨고,
  사람이 열면 바로 `../?item={id}` 로 이동한다(해당 상품 카드가 강조(`.card--target`)되며 화면 가운데로 스크롤).
- **상품을 추가·변경·삭제했을 때**: `data/items.json`(과 `assets/img/` 사진)을 고친 뒤
  `python3 scripts/build-share-pages.py` 를 실행해 `i/*.html` 을 다시 만들고 함께 커밋한다.
  새 상품의 `i/{id}.html` 이 없으면 그 상품의 공유 링크가 404가 된다.
- **읽을거리 글 7편**(`posts/*.html`): 글 제목·날짜 줄 아래에 공유하기 버튼. 공유 주소는 각 글의 canonical 주소, 제목·본문은 `og:title`·`meta description` 에서 읽습니다.
- **동작**: `navigator.share` 지원 시 폰 공유 시트(`{title, text, url}`), 미지원(PC)·실패·취소 시 모달에서 **링크 복사**(+`복사됨` 토스트) · **이메일로 보내기**(`mailto:`). `[data-share]` 버튼이면 어디든 자동 연결됩니다.
- 검증(로컬 390·1440): 카드 10개·글 7편 모두 버튼/URL 일치, 가로 넘침 0, 콘솔 오류 0. 스크린샷 `shots/20261218-deals-share-*.png`, 결과 `work/share-btn-qa/report.json`.
