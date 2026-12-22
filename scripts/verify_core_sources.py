"""檢查 data/core_sources.json 的每一條摘要是否回查得到原書頁面。

每條摘要都附 pdf_page 與 quote（原書該頁逐字連續的一小段）。本檔把原書 PDF 該頁的文字取出，
去掉空白後比對 quote 是否真的在那一頁。原書 PDF 在 pdf/（不入 repo），沒有 PDF 時無法檢查。

    python scripts/verify_core_sources.py            # 檢查 data/core_sources.json
    python scripts/verify_core_sources.py 檔案.json 事件id   # 檢查單一事件的草稿（{book_title, items...}）
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

import fitz

ROOT = Path(__file__).resolve().parent.parent
DIRS = {"cepo": "大港口事件", "truku": "太魯閣事件", "dafen": "大分事件", "cikasuan": "七腳川事件"}
PREFIX = {"cip": "原民會叢書", "naer": "國教院補充教材"}
SECTIONS = ["時間與地點", "起因", "經過", "結果與影響", "記載與記憶"]
_docs: dict = {}


def squash(s: str) -> str:
    return re.sub(r"\s+", "", s)


def page_text(eid: str, src: str, n: int) -> str:
    key = (eid, src)
    if key not in _docs:
        folder = ROOT / "pdf" / DIRS[eid]
        _docs[key] = fitz.open(next(p for p in folder.iterdir() if p.name.startswith(PREFIX[src])))
    doc = _docs[key]
    return squash(doc[n - 1].get_text()) if 1 <= n <= len(doc) else ""


def check_event(eid: str, ev: dict) -> list[str]:
    bad = []
    extra = [ev[k] for k in ("place_name", "community") if ev.get(k)]
    for it in ev["items"] + extra:
        tag = f"{eid} p{it.get('pdf_page')}「{it['text'][:14]}…」"
        q = squash(it.get("quote", ""))
        if len(q) < 8:
            bad.append(f"{tag} quote 太短")
            continue
        src = it.get("src", "cip")
        if q not in page_text(eid, src, int(it["pdf_page"])):
            near = [d for d in (-1, 1, -2, 2) if q in page_text(eid, src, int(it["pdf_page"]) + d)]
            bad.append(f"{tag} 在第 {it['pdf_page']} 頁找不到引文" + (f"（在第 {int(it['pdf_page']) + near[0]} 頁）" if near else ""))
        if "section" in it and it["section"] not in SECTIONS:
            bad.append(f"{tag} section 不合規定：{it['section']}")
        if not 12 <= len(it["text"]) <= 64:
            bad.append(f"{tag} 摘要長度 {len(it['text'])}")
    for o in ev.get("oral", []):  # 族人口述是照錄原句，展出的每個字都要在原書那一頁連續出現，頁碼也要對
        tag = f"{eid} 口述 p{o['pdf_page']}「{o['text'][:14]}…」"
        page = page_text(eid, "cip", int(o["pdf_page"]))
        if squash(o["text"]).rstrip("。") not in page:
            bad.append(f"{tag} 不是原書原句")
        if o["print_page"] not in page[:80] + page[-80:]:
            bad.append(f"{tag} 印刷頁碼不符")
        if not o.get("speaker") or not o.get("note"):
            bad.append(f"{tag} 缺口述者或採訪說明")
    return bad


def main() -> None:
    if len(sys.argv) == 3:
        events = {sys.argv[2]: json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))}
    else:
        events = json.loads((ROOT / "data" / "core_sources.json").read_text(encoding="utf-8"))
    total = 0
    problems = []
    for eid, ev in events.items():
        total += len(ev["items"]) + len(ev.get("oral", []))
        problems += check_event(eid, ev)
    if len(sys.argv) != 3:  # 白話三行與名詞解釋：引句要在該頁，頁碼也要對
        notes = json.loads((ROOT / "data" / "plain_notes.json").read_text(encoding="utf-8"))
        rows = [(eid, x["label"], ref) for eid, v in notes["brief"].items() for x in v for ref in x["refs"]]
        rows += [(x["event"], x["term"], ref) for x in notes["glossary"] for ref in x["refs"]]
        total += len(rows)
        for eid, name, ref in rows:
            page = page_text(eid, "cip", ref["print_page"] + 2)  # 四本叢書都是 PDF 頁＝印刷頁＋2
            if squash(ref["quote"]) not in page or str(ref["print_page"]) not in page[:60] + page[-60:]:
                problems.append(f"{eid} {name} 頁 {ref['print_page']} 引句或頁碼不符")
    print(f"檢查 {total} 條摘要與口述，問題 {len(problems)} 項")
    for p in problems:
        print("  ✗", p)
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
