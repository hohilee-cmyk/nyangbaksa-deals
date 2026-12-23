#!/usr/bin/env python3
"""냥박사 오늘의 특가 — 상품별 정적 공유 페이지(i/{상품ID}.html) 생성.

카카오톡 같은 메신저 스크래퍼는 JavaScript를 실행하지 않고 HTML의 og:* 메타 태그만 읽는다.
그래서 특가 상품 하나마다 그 상품의 실제 사진·이름·가격을 og:image·og:title·og:description에
담은 정적 HTML을 만들어 두고, 공유하기 버튼은 이 주소를 공유한다. 사람이 이 주소를 열면
바로 ../?item={상품ID} 로 이동한다.

- 입력: data/items.json
- 출력: i/{상품ID}.html
    og:image = 그 상품의 실제 사진 절대 URL (assets/img/*.jpg 등 JPG/PNG 그대로).
               이미지가 .webp 등이면 assets/img/og/{상품ID}.jpg 로 800px 폭 JPG 변환본을 만들어 쓴다.
- 상품이 추가·변경·삭제되면 items.json 을 고친 뒤 다시 실행:  python3 scripts/build-share-pages.py
"""
from __future__ import annotations

import html
import json
import re
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "items.json"
I_DIR = ROOT / "i"
OG_DIR = ROOT / "assets" / "img" / "og"

BASE = "http://nyangbaksa.kro.kr/"
SITE_NAME = "냥박사 오늘의 특가"
OG_WIDTH = 800
OG_QUALITY = 86

SAFE_ID = re.compile(r"^[a-z0-9][a-z0-9-]*$")
DIRECT_OK = {".jpg", ".jpeg", ".png"}


def esc(s: str) -> str:
    return html.escape(str(s or ""), quote=True)


def won(n) -> str:
    if not isinstance(n, (int, float)) or isinstance(n, bool):
        return ""
    return f"{int(n):,}원"


def to_og_jpg(src: Path, dst: Path) -> tuple[int, int]:
    with Image.open(src) as im:
        if im.mode in ("RGBA", "LA", "P"):
            rgba = im.convert("RGBA")
            bg = Image.new("RGB", rgba.size, (255, 255, 255))
            bg.paste(rgba, mask=rgba.split()[3])
            im = bg
        else:
            im = im.convert("RGB")
        w, h = im.size
        if w != OG_WIDTH:
            nh = max(1, round(h * OG_WIDTH / w))
            im = im.resize((OG_WIDTH, nh), Image.LANCZOS)
        dst.parent.mkdir(parents=True, exist_ok=True)
        im.save(dst, "JPEG", quality=OG_QUALITY, optimize=True, progressive=True)
        return im.size


def image_for(item: dict) -> tuple[str, tuple[int, int], str]:
    """(og:image 절대 URL, (width, height), og:image:type)"""
    rel = str(item.get("image") or "").lstrip("/")
    src = ROOT / rel
    if not rel or not src.is_file():
        raise SystemExit(f"{item.get('id')}: 상품 사진이 없습니다 ({rel!r})")

    suffix = src.suffix.lower()
    if suffix in DIRECT_OK:
        with Image.open(src) as im:
            w, h = im.size
        mime = "image/jpeg" if suffix in (".jpg", ".jpeg") else "image/png"
        return f"{BASE}{rel}", (w, h), mime

    # webp 등 → 800px 폭 JPG 변환본
    item_id = str(item.get("id"))
    dst = OG_DIR / f"{item_id}.jpg"
    w, h = to_og_jpg(src, dst)
    return f"{BASE}assets/img/og/{item_id}.jpg", (w, h), "image/jpeg"


def share_page(item: dict) -> str:
    item_id = str(item["id"])
    name = str(item.get("name") or "오늘의 특가")
    price = won(item.get("price"))
    orig = item.get("origPrice")
    price_line = price + (f" (정가 {won(orig)})" if isinstance(orig, (int, float)) and isinstance(item.get("price"), (int, float)) and orig > item["price"] else "")
    note = str(item.get("note") or "").strip()
    desc = f"{note} {price_line}".strip() if note else price_line
    title = f"{name} {price} · {SITE_NAME}".strip()
    img_url, (w, h), img_type = image_for(item)

    page_url = f"{BASE}i/{item_id}.html"
    target = f"../?item={item_id}"
    target_js = json.dumps(target, ensure_ascii=False)
    return f"""<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<meta name="robots" content="noindex,follow">
<script src="../assets/analytics.js" data-page="item" data-set="{item_id}"></script>
<link rel="canonical" href="{esc(page_url)}">
<meta http-equiv="refresh" content="0;url={esc(target)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="{esc(SITE_NAME)}">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:image" content="{esc(img_url)}">
<meta property="og:image:type" content="{img_type}">
<meta property="og:image:width" content="{w}">
<meta property="og:image:height" content="{h}">
<meta property="og:image:alt" content="{esc(name)} 상품 사진">
<meta property="og:url" content="{esc(page_url)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{esc(title)}">
<meta name="twitter:description" content="{esc(desc)}">
<meta name="twitter:image" content="{esc(img_url)}">
<script>location.replace({target_js});</script>
</head>
<body>
<p>잠시 후 ‘{esc(name)}’ 특가로 이동합니다. <a href="{esc(target)}">바로 보기</a></p>
<p>제휴 링크 구매 시 일정액의 수수료를 제공받습니다(구매가 동일).</p>
</body>
</html>
"""


def main() -> int:
    data = json.loads(DATA.read_text(encoding="utf-8"))
    items = data.get("items") or []
    I_DIR.mkdir(parents=True, exist_ok=True)

    ids: set[str] = set()
    for item in items:
        item_id = str(item.get("id") or "").strip()
        if not SAFE_ID.match(item_id):
            raise SystemExit(f"상품 ID가 주소에 쓸 수 없는 형식입니다: {item_id!r}")
        if item_id in ids:
            raise SystemExit(f"상품 ID가 중복됩니다: {item_id}")
        ids.add(item_id)

        out = I_DIR / f"{item_id}.html"
        out.write_text(share_page(item), encoding="utf-8")
        print(f"  i/{item_id}.html  <-  {item.get('image')}")

    for old in I_DIR.glob("*.html"):
        if old.stem not in ids:
            old.unlink()
            print(f"  removed stale i/{old.name}")
    for old in OG_DIR.glob("*.jpg"):
        if old.stem not in ids:
            old.unlink()
            print(f"  removed stale assets/img/og/{old.name}")

    print(f"완료: 상품 {len(ids)}개 → i/*.html")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
