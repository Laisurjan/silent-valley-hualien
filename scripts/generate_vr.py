"""虛實展間（vr/）資料產生器。

讀既有的展覽資料與水墨圖，輸出 vr/data.js（window.SV_DATA）。
vr/ 底下的 index.html 與 js/*.js 是手寫程式，不由本檔產生；
本檔只負責「內容」：四事件、審查會、學生成果、縣界輪廓、內嵌圖片。

    python scripts/generate_vr.py

資料來源（全部已屏蔽個資）：
  data/0604_exhibit_data.json           ← generate_0604_exhibit.py 的輸出
  scripts/generate_0604_exhibit.py      ← FLIPBOOK_PAGES（AI 初稿）、STANCE_TERMS、LOCATOR_EVENTS
  scripts/generate_event_map.py         ← 四事件一句話（tagline）
  data/geo/hualien_outline.json         ← 花蓮縣界
  assets/images/*.png                   ← AI 生成水墨地景（縮成 JPEG 後以 base64 內嵌，
                                          讓 file:// 直接開啟時也能當 3D 貼圖）
"""
from __future__ import annotations

import base64
import io
import json
import re
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import generate_0604_exhibit as ex  # noqa: E402
import generate_event_map as em  # noqa: E402

OUT = ROOT / "vr" / "data.js"
EXHIBIT_JSON = ROOT / "data" / "0604_exhibit_data.json"
IMG_DIR = ROOT / "assets" / "images"

# 事件配色：權威定義在 assets/styles/design_tokens.css
COLORS = {
    "cepo": {"light": "#C73E3A", "dark": "#E85A52"},
    "dafen": {"light": "#2C4A6E", "dark": "#5B7CA8"},
    "cikasuan": {"light": "#D9A441", "dark": "#E8C56B"},
    "truku": {"light": "#8B2E2A", "dark": "#B84741"},
}
# 展間的環景橫幅（水墨地景，非族群圖像）
PANORAMA = {
    "cepo": "divider_coast",
    "truku": "truku_gorge",  # 走進西牆那幅山景：太魯閣峽谷（AI 生成，無人物）
    "dafen": "divider_mountain",
    "cikasuan": "divider_valley",
}
# 故事牆由北到南的掛畫順序（與互動地圖一致）
WALL_ORDER = ["truku", "cikasuan", "cepo", "dafen"]
# 短標籤也照審查會 14:0 決議雙名並列。族語名只取展覽頁已採用的寫法；
# 大分的布農語地名展覽頁未列，這裡不自行補上（需回到族人或一手來源確認）。
NATIVE = {"cepo": "Cepo'", "cikasuan": "Cikasuan", "truku": "Truku", "dafen": ""}

# 內嵌圖片：名稱 → (最長邊, JPEG 品質)
IMAGES = {
    "event_cepo": (1024, 82),
    "event_truku": (1024, 82),
    "event_dafen": (1024, 82),
    "event_cikasuan": (1024, 82),
    "divider_coast": (2048, 80),
    "divider_water": (2048, 80),
    "divider_mountain": (2048, 80),
    "divider_valley": (2048, 80),
    "hero_valley": (1536, 82),
    "truku_gorge": (1672, 82),
    "truku_gorge_muted": (1672, 80),
    "truku_mural_shape": (1400, 84),
}

# 學生的心智圖：展出哪幾張、作者與用語註記都在 generate_0604_exhibit.py 的 MINDMAP_MANIFEST
MINDMAP_DIR = IMG_DIR / "mindmaps"

FULL_NAME = re.compile(r"[一-鿿]{2,4}")


def _img_data_uri(name: str, longest: int, quality: int) -> str:
    path = IMG_DIR / f"{name}.png"
    if not path.exists():
        path = IMG_DIR / f"{name}.jpg"
    im = Image.open(path).convert("RGB")
    im.thumbnail((longest, longest), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=quality, optimize=True, progressive=True)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode("ascii")


def _plain_notes(eid: str, texts: str) -> dict:
    """三句話看懂＋名詞解釋（data/plain_notes.json，老師審定）；名詞只列這個展間的文字裡真的出現過的。"""
    notes = json.loads((ROOT / "data" / "plain_notes.json").read_text(encoding="utf-8"))
    pages = lambda x: "、".join(str(p) for p in sorted({r["print_page"] for r in x["refs"]}))
    book = {"cepo": "大港口事件", "truku": "太魯閣事件", "dafen": "大分事件", "cikasuan": "七腳川事件"}
    pattern = {"蕃／番": "[蕃番]", "社": "[\\u4e00-\\u9fff]社(?![會群])", "Gaya": "(?i)gaya"}
    terms = [
        {"term": x["term"], "text": x["text"], "page": pages(x), "book": "" if x["event"] in (eid, None) else book[x["event"]]}
        for x in notes["glossary"]
        if re.search(pattern.get(x["term"], re.escape(x["term"])), texts)
    ]
    return {"brief": [{"label": x["label"], "text": x["text"], "page": pages(x)} for x in notes["brief"][eid]], "terms": terms}


def _mindmaps(src: dict, eid: str) -> list[dict]:
    out = []
    for m in src["mindmaps"]:
        if m["event"] != eid:
            continue
        path = MINDMAP_DIR / f"{m['file']}.webp"
        with Image.open(path) as im:
            w, h = im.size
        uri = "data:image/webp;base64," + base64.b64encode(path.read_bytes()).decode("ascii")
        out.append({"student": m["student"], "terms": m["terms"], "w": w, "h": h, "img": uri})
    return out


def _decimate(points: list[list[float]], keep_every: int) -> list[list[float]]:
    out = [[round(p[0], 4), round(p[1], 4)] for i, p in enumerate(points) if i % keep_every == 0]
    return out


def _strip_html(text: str) -> str:
    """FLIPBOOK_PAGES 用 <i> 標立場詞、<br>/<b> 排版；3D 版改由 stance 清單標色。"""
    text = re.sub(r"<br\s*/?>", "\n", text)
    return re.sub(r"</?[a-z]+>", "", text)


DEPT = {"多": "多媒體設計科", "商": "商業經營科", "英": "應用英語科"}
CODE = re.compile(r"^([\u4e00-\u9fff])[一二三][甲乙丙丁]\s*\d+・(.+)$")


def _dept_only(obj):
    """學生已升上三年級，展間只標科別，不寫年段、班別、座號（多二甲 13・蔡O君 → 多媒體設計科・蔡O君）。"""
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k == "student" and isinstance(v, str):
                m = CODE.match(v)
                if not m or m.group(1) not in DEPT:
                    raise SystemExit(f"無法判斷科別：{v!r}")
                obj[k] = f"{DEPT[m.group(1)]}・{m.group(2)}"
            else:
                _dept_only(v)
    elif isinstance(obj, list):
        for v in obj:
            _dept_only(v)


def _check_masked(students: list[str]) -> None:
    """公開頁只能出現「班級 座號・姓O名」代號。"""
    for s in students:
        if "O" not in s.split("・")[-1]:
            raise SystemExit(f"個資檢查失敗：學生代號未屏蔽 → {s!r}")


def _load_game() -> dict:
    """教學遊戲「總督的算盤」的牌庫、結局與開場文字。

    正本在 outputs/governor_game.html（手寫單檔）。這裡用 node 直接從該檔擷取，
    不另存副本，避免兩邊牌面不同步。
    """
    import subprocess

    out = subprocess.run(
        ["node", str(ROOT / "scripts" / "_extract_game.js"), str(ROOT / "outputs" / "governor_game.html")],
        capture_output=True,
        check=True,
    ).stdout.decode("utf-8")
    return json.loads(out)


TERRAIN_DIR = ROOT / "vr" / "vendor" / "_src" / "terrain"
RELIEF_BBOX = (120.96, 23.08, 121.79, 24.39)  # 西、南、東、北
RELIEF_HMAX = 3900.0


def _relief(outline: list[list[float]]):
    """花蓮縣的暈渲地形圖與高度圖（地板上的立體地圖用）。

    高程資料：Terrain Tiles（Mapzen 整理、AWS Open Data 公開，來源含 SRTM 等），terrarium 編碼，第 10 級共 15 張。
    圖磚快取在 vr/vendor/_src/terrain/（不入 repo）；抓不到時回傳 None，前端退回平面圖。
    """
    import math
    import urllib.request

    import numpy as np

    z, n = 10, 2 ** 10
    lon0, lat0, lon1, lat1 = RELIEF_BBOX
    tx = lambda lon: (lon + 180) / 360 * n
    ty = lambda lat: (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    x0, x1, y0, y1 = int(tx(lon0)), int(tx(lon1)), int(ty(lat1)), int(ty(lat0))
    TERRAIN_DIR.mkdir(parents=True, exist_ok=True)
    mosaic = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256), dtype=np.float32)
    for x in range(x0, x1 + 1):
        for y in range(y0, y1 + 1):
            p = TERRAIN_DIR / f"{z}_{x}_{y}.png"
            if not p.exists():
                try:
                    urllib.request.urlretrieve(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png", p)
                except Exception as exc:  # 離線時不擋整個產生流程
                    print(f"略過立體地形：抓不到高程圖磚（{exc}）")
                    return None
            a = np.asarray(Image.open(p).convert("RGB"), dtype=np.float32)
            mosaic[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768

    w = 620
    h = int(w * (lat1 - lat0) / ((lon1 - lon0) * math.cos(math.radians((lat0 + lat1) / 2))))
    lons, lats = np.linspace(lon0, lon1, w), np.linspace(lat1, lat0, h)
    px = ((lons + 180) / 360 * n - x0) * 256
    py = ((1 - np.arcsinh(np.tan(np.radians(lats))) / math.pi) / 2 * n - y0) * 256
    xi = np.clip(px.astype(int), 0, mosaic.shape[1] - 1)
    yi = np.clip(py.astype(int), 0, mosaic.shape[0] - 1)
    dem = np.maximum(mosaic[np.ix_(yi, xi)], 0)

    # 暈渲：西北方打光
    cell = (lat1 - lat0) * 111000 / h
    gy, gx = np.gradient(dem * 1.7, cell)
    shade = (0.5 * gx + 0.5 * gy + 0.707) / np.sqrt(gx * gx + gy * gy + 1)
    shade = np.clip(shade, 0, 1)
    stops = [0, 120, 450, 1000, 1800, 2600, 3300, 3900]
    cols = [(208, 218, 178), (229, 223, 184), (186, 196, 140), (146, 166, 110), (136, 138, 102), (164, 156, 138), (214, 211, 204), (246, 246, 246)]
    rgb = np.stack([np.interp(dem, stops, [c[i] for c in cols]) for i in range(3)], axis=-1)
    rgb = np.clip(rgb * (0.42 + 0.82 * shade[..., None]), 0, 255).astype(np.uint8)
    cbuf = io.BytesIO()
    Image.fromarray(rgb).save(cbuf, "JPEG", quality=86, optimize=True)
    hbuf = io.BytesIO()
    hm = Image.fromarray(np.clip(dem / RELIEF_HMAX * 255, 0, 255).astype(np.uint8)).resize((w // 2, h // 2), Image.LANCZOS)
    hm.save(hbuf, "PNG", optimize=True)
    b64 = lambda b: base64.b64encode(b.getvalue()).decode("ascii")
    return "data:image/jpeg;base64," + b64(cbuf), "data:image/png;base64," + b64(hbuf)


def build() -> dict:
    src = json.loads(EXHIBIT_JSON.read_text(encoding="utf-8"))
    rb = src["review_board"]

    events = {}
    for e in src["events"]:
        eid = e["id"]
        lng, lat, short = ex.LOCATOR_EVENTS[eid]
        y0, y1 = (int(v) for v in e["years"].split("-"))
        events[eid] = {
            "id": eid,
            "short": short,
            "native": NATIVE[eid],
            "label": (NATIVE[eid] + "・" if NATIVE[eid] else "") + short,
            "name_dual": e["name_dual"],
            "name_note": e["name_note"],
            "years": e["years"],
            "y0": y0,
            "y1": y1,
            "ethnic": e["ethnic"],
            "place": e["place"],
            "brief": e["brief"],
            "focus": e["focus"],
            "tagline": em.EVENTS[eid]["tagline"],
            "color": COLORS[eid],
            "lng": lng,
            "lat": lat,
            "image": f"event_{eid}",
            "panorama": PANORAMA[eid],
            "audio": [
                {"title": m["title"], "note": m["note"], "path": "../outputs/" + m["path"]}
                for m in e["media"]
                if m["kind"] == "audio" and m["status"] in ("copied", "existing")
            ],
            "video": [
                {"title": m["title"], "path": "../outputs/" + m["path"]}
                for m in e["media"]
                if m["kind"] == "video" and m["status"] in ("copied", "existing")
            ],
            "notebooks": [n["title"] for n in e["notebooks"]],
            "outputs": src["student_outputs"].get(eid, []),
            "draft": None,
            "rewrites": [r for r in rb["rewrite_pairs"] if r["event"] == eid],
            "three": [t for t in rb["full_three_students"] if t["event"] == eid],
            "laurel": [q for q in rb["laurel_quotes"] if q["event"] == eid],
            "maps": _mindmaps(src, eid),
        }

    for page in ex.FLIPBOOK_PAGES:
        if page["kind"] == "page":
            events[page["event"]]["draft"] = {
                "title": page["title"],
                "quotes": [_strip_html(q) for q in page["quotes"]],
                "note": page["note"],
            }

    # 叢書核心資料：依原民會叢書整理的摘要（引文只留在來源檔供比對，不輸出到網頁）
    core_file = ROOT / "data" / "core_sources.json"
    if core_file.exists():
        core = json.loads(core_file.read_text(encoding="utf-8"))
        page = lambda it: it.get("print_page") or f"PDF {it['pdf_page']}"
        for eid, c in core.items():
            events[eid]["core"] = {
                "title": c["book_title"], "author": c["book_author"], "year": c["book_year"],
                "alilin": c["alilin"], "naer": c["naer"],
                "items": [{"section": i["section"], "text": i["text"], "src": i.get("src", "cip"), "page": page(i)} for i in c["items"]],
                "extra": [{"text": c[k]["text"], "page": page(c[k])} for k in ("place_name", "community") if c.get(k)],
                "oral": [{"text": o["text"], "speaker": o["speaker"], "note": o["note"], "page": page(o)} for o in c.get("oral", [])],
            }

    for eid, ev in events.items():
        ev["plain"] = _plain_notes(eid, _strings(ev))

    cover = next(p for p in ex.FLIPBOOK_PAGES if p["kind"] == "cover")
    back = next(p for p in ex.FLIPBOOK_PAGES if p["kind"] == "back")

    students = []
    for e in events.values():
        students += [x["student"] for x in e["outputs"] + e["rewrites"] + e["three"] + e["laurel"] + e["maps"]]
    students += [x["student"] for x in rb["ai_literacy"] + rb["exit_wall"]]
    _check_masked(students)

    outline = json.loads((ROOT / "data" / "geo" / "hualien_outline.json").read_text(encoding="utf-8"))

    imgs = {name: _img_data_uri(name, *spec) for name, spec in IMAGES.items()}
    relief = _relief(outline["main"])
    if relief:
        imgs["relief_color"], imgs["relief_height"] = relief

    return {
        "meta": {
            "title": "縱谷無言",
            "subtitle": "敘原基地・虛實展間",
            "generated_at": src["meta"]["generated_at"],
            "reviewers": rb["reviewers"],
            "review_date": rb["date"],
            "notebook_count": src["meta"]["notebook_count"],
            "mindmap_count": src["meta"]["mindmap_count"],
            "infographic_count": src["meta"]["infographic_count"],
        },
        "order": WALL_ORDER,
        "events": events,
        "stance": ex.STANCE_TERMS,
        "draft_cover": {
            "title": cover["title"],
            "subtitle": cover["subtitle"],
            "body": _strip_html(cover["body"]),
            "note": cover["note"],
        },
        "draft_back": {"title": back["title"], "subtitle": back["subtitle"], "body": _strip_html(back["body"])},
        "refs": {e["id"]: src["reference_sources"].get(e["name"], []) for e in src["events"]},
        "prior": rb["prior_knowledge"],
        "votes": rb["votes"],
        "ai_literacy": rb["ai_literacy"],
        "exit_wall": rb["exit_wall"],
        "outline": _decimate(outline["main"], 2),
        "game": _load_game(),
        "relief": {"bbox": list(RELIEF_BBOX), "hmax": RELIEF_HMAX} if relief else None,
        "img": imgs,
    }


FONT_SRC = ROOT / "vr" / "vendor" / "_src" / "NotoSerifTC.ttf"
FONT_CSS = ROOT / "vr" / "font.css"


def _strings(obj) -> str:
    if isinstance(obj, str):
        return obj
    if isinstance(obj, dict):
        return "".join(_strings(v) for k, v in obj.items() if k != "img")
    if isinstance(obj, list):
        return "".join(_strings(v) for v in obj)
    return str(obj)


def build_font(data: dict) -> None:
    """把思源宋體（SIL OFL）裁成只含本頁用到的字，內嵌進 vr/font.css。

    教室可能斷網、頭盔與平板也未必有中文襯線字，所以字型跟著網頁走。
    來源字型檔不入 repo（vr/vendor/_src/，已列 .gitignore）；缺檔時沿用既有 font.css。
    下載：https://github.com/google/fonts/tree/main/ofl/notoseriftc
    """
    if not FONT_SRC.exists():
        print(f"略過字型子集化：找不到 {FONT_SRC.relative_to(ROOT)}，沿用既有 font.css")
        return
    from fontTools import subset
    from fontTools.ttLib import TTFont

    text = _strings(data)
    for f in [ROOT / "vr" / "index.html", *sorted((ROOT / "vr" / "js").glob("*.js"))]:
        text += f.read_text(encoding="utf-8")
    text += "".join(chr(c) for c in range(0x20, 0x7F)) + "0123456789–—…·・「」『』（）《》〈〉，。、；：？！％→←↑↓↗▶❚｜"
    chars = sorted(c for c in set(text) if ord(c) >= 0x20)
    opts = subset.Options()
    opts.flavor = "woff2"
    opts.layout_features = ["*"]
    opts.notdef_outline = True
    font = TTFont(str(FONT_SRC))
    sub = subset.Subsetter(opts)
    sub.populate(unicodes=[ord(c) for c in chars])
    sub.subset(font)
    buf = io.BytesIO()
    font.flavor = "woff2"
    font.save(buf)
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    FONT_CSS.write_text(
        "/* 由 scripts/generate_vr.py 產生。Noto Serif TC 子集（SIL Open Font License 1.1，見 vendor/NotoSerifTC.OFL.txt） */"
        + chr(10)
        + '@font-face{font-family:"SV Serif";font-weight:200 900;font-style:normal;font-display:swap;'
        + f'src:url(data:font/woff2;base64,{b64}) format("woff2");}}'
        + chr(10),
        encoding="utf-8",
    )
    print(f"已輸出 {FONT_CSS.relative_to(ROOT)}（{len(chars)} 字，{FONT_CSS.stat().st_size / 1024:.0f} KB）")


def main() -> None:
    data = build()
    _dept_only(data)
    build_font(data)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    body = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    OUT.write_text(
        "/* 由 scripts/generate_vr.py 產生，請勿直接修改。 */\nwindow.SV_DATA=" + body + ";\n",
        encoding="utf-8",
    )
    print(f"已輸出 {OUT.relative_to(ROOT)}（{OUT.stat().st_size / 1024 / 1024:.2f} MB）")


if __name__ == "__main__":
    main()
