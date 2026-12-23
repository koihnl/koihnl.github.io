#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
目录自动扫描脚本（本地与 GitHub Actions 共用）。

职责：
  遍历仓库，按规则收集「根目录工具页」与「posts/ 博文」，
  读取每个 HTML 的 <title> 作为展示名，生成根目录 catalog-data.js。

规则（需要调整时只改下面常量即可）：
  · tools ：仓库根目录下的 *.html，排除 ROOT_EXCLUDE 中的文件名；
  · posts ：POSTS_DIRS 各目录下递归的 *.html，排除路径含 HIDDEN_PARTS 的页面；
  · 标题 ：剥离 TITLE_SUFFIX 中的后缀；空标题用目录名/文件名兜底。

运行：
  python3 tools/scan-catalog.py
输出：
  catalog-data.js（被 index.html 引用，请勿手工编辑该文件）
"""

import os
import re
import json
from datetime import datetime

# ----------------------------------------------------------------------------
# 可配置区
# ----------------------------------------------------------------------------

# 根目录下不收录的文件名（工具页排除清单）
ROOT_EXCLUDE = {
    "index.html",
    "index_OLD.html",
    "404.html",
    "d.html",
    "New 测试.html",
    "TxtReader_已废弃.html",
}

# 路径片段命中即跳过（博文排除清单），大小写敏感
HIDDEN_PARTS = [
    "weour/",            # 二进制资源目录，不是页面
    "posts/anything.html",
    "posts/A_E-RTu_261107/",  # 嵌入的图形编辑器工具，不作为博文收录
]

# 手动固定条目：不参与自动扫描、始终保留在目录里（特殊导航 / 工具页）。
# 新增固定入口时在这里追加 { name, href } 即可。
MANUAL_TOOLS = [
    { "name": "下载の库", "href": "/files" },
    { "name": "E-R图绘制", "href": "/posts/A_E-RTu_261107" },
]

MANUAL_POSTS = [
    { "name": "前往“2024年1月1日”之前的博文处", "href": "/index_OLD.html" },
]

# 博文允许的最大目录层级（相对 posts/）：
#   1 层 = posts/slug.html；2 层 = posts/slug/index.html 或 posts/sub/slug.html
# 嵌套更深的（如第三方插件插件目录）一律不收录。
MAX_POST_DEPTH = 2

# 标题末尾需要剥离的后缀（按顺序逐个去除）
TITLE_SUFFIX = [
    " | 锦鲤未离",
    " · 锦鲤未离",
    "锦鲤未离",
]

# 首页「Ⅱ 博文」自动收录的目录（按顺序扫描，前一个目录排在后一个之前）。
# 旧文章仍物理保留在 posts/，但不在首页列出；统一由 MANUAL_POSTS 里的
# 「前往 2024 年 1 月 1 日之前的博文处」入口（/index_OLD.html）查看。
# 若以后想把旧 posts 重新放回首页，把 "posts" 加回下面列表即可。
POSTS_DIRS = ["posts_from_2027"]

# 这些目录内部按发布时间倒序（最新在上）；其余目录按标题排序。
TIME_DESC_DIRS = ["posts_from_2027"]

# 输出文件（相对仓库根）
OUTPUT_FILE = "js/catalog-data.js"



# ----------------------------------------------------------------------------
# 逻辑区
# ----------------------------------------------------------------------------

TITLE_RE = re.compile(r"<title[^>]*>(.*?)</title>", re.IGNORECASE | re.DOTALL)

# 正文「创建日期：YYYY-MM-DD HH:MM:SS」或「YYYY-MM-DD」
DATE_RE = re.compile(r"(20\d{2})-(\d{1,2})-(\d{1,2})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2})))?")
# slug 内嵌 YYYYMMDD / YYYYMM 兜底
SLUG_YMD_RE = re.compile(r"(?<!\d)(20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?!\d)")
SLUG_YM_RE = re.compile(r"(?<!\d)(20\d{2})(0[1-9]|1[0-2])(?!\d)")


def parse_date(html_path: str, rel_path: str):
    """解析发布时间：正文日期 > slug 日期 > 文件修改时间；都拿不到返回 None。"""
    html = ""
    try:
        with open(html_path, "r", encoding="utf-8", errors="replace") as f:
            html = f.read(200_000)
    except OSError:
        pass
    m = DATE_RE.search(html)
    if m:
        try:
            return datetime(int(m[1]), int(m[2]), int(m[3]),
                            int(m[4] or 0), int(m[5] or 0), int(m[6] or 0))
        except ValueError:
            pass
    slug = (os.path.basename(os.path.dirname(rel_path))
            if rel_path.lower().endswith("/index.html")
            else os.path.splitext(os.path.basename(rel_path))[0])
    m = SLUG_YMD_RE.search(slug)
    if m:
        try:
            return datetime(int(m[1]), int(m[2]), int(m[3]))
        except ValueError:
            pass
    m = SLUG_YM_RE.search(slug)
    if m:
        try:
            return datetime(int(m[1]), int(m[2]), 1)
        except ValueError:
            pass
    try:
        return datetime.fromtimestamp(os.path.getmtime(html_path))
    except OSError:
        return None


def repo_root() -> str:
    """仓库根目录 = 本脚本所在目录(tools/) 的上一级。"""
    return os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read_title(html_path: str) -> str:
    """读取并清理 <title> 内容；读不到返回空串。"""
    try:
        with open(html_path, "r", encoding="utf-8", errors="replace") as f:
            html = f.read(200_000)
    except OSError:
        return ""
    m = TITLE_RE.search(html)
    if not m:
        return ""
    title = m.group(1).strip()
    title = re.sub(r"\s+", " ", title)
    for suffix in TITLE_SUFFIX:
        if title.endswith(suffix):
            title = title[: -len(suffix)].rstrip(" |·")
    return title.strip()


def fallback_name(rel_path: str) -> str:
    """空标题兜底：取目录名或文件名（去掉 .html）。"""
    base = os.path.basename(rel_path)
    if base.lower() == "index.html":
        return os.path.basename(os.path.dirname(rel_path))
    return os.path.splitext(base)[0]


def to_href(rel_path: str) -> str:
    """仓库相对路径 → 站点根相对 href（目录页去掉 index.html）。"""
    rel = rel_path.replace(os.sep, "/")
    if os.path.basename(rel).lower() == "index.html":
        rel = os.path.dirname(rel)
    return "/" + rel.strip("/")


def collect_tools(root: str):
    items = []
    for name in sorted(os.listdir(root)):
        full = os.path.join(root, name)
        if not os.path.isfile(full):
            continue
        if not name.lower().endswith(".html"):
            continue
        if name in ROOT_EXCLUDE:
            continue
        rel = name
        title = read_title(full) or fallback_name(rel)
        items.append({"name": title, "href": to_href(rel)})
    items.sort(key=lambda x: x["name"])
    return items


def collect_posts(root: str):
    """按 POSTS_DIRS 顺序收集博文；目录之间保持先后，目录内部按配置排序。"""
    ordered = []
    for posts_dir in POSTS_DIRS:
        posts_root = os.path.join(root, posts_dir)
        if not os.path.isdir(posts_root):
            continue
        bucket = []
        for dirpath, _dirs, files in os.walk(posts_root):
            for name in sorted(files):
                if not name.lower().endswith(".html"):
                    continue
                full = os.path.join(dirpath, name)
                rel = os.path.relpath(full, root).replace(os.sep, "/")
                if any(part in rel for part in HIDDEN_PARTS):
                    continue
                # 层级限制：相对各自博文目录的路径段数不超过 MAX_POST_DEPTH
                rel_posts = os.path.relpath(full, posts_root).replace(os.sep, "/")
                depth = rel_posts.count("/") + 1
                if depth > MAX_POST_DEPTH:
                    continue
                title = read_title(full) or fallback_name(rel)
                bucket.append({"name": title, "href": to_href(rel),
                                "_dt": parse_date(full, rel)})
        if posts_dir in TIME_DESC_DIRS:
            dated = [x for x in bucket if x["_dt"]]
            undated = [x for x in bucket if not x["_dt"]]
            dated.sort(key=lambda x: x["_dt"], reverse=True)  # 最新在上
            undated.sort(key=lambda x: x["name"])
            bucket = dated + undated
        else:
            bucket.sort(key=lambda x: x["name"])
        ordered.extend(bucket)
    return ordered


def merge_manual(auto: list, manual: list) -> list:
    """合并手动固定条目，按 href 去重，保持自动条目在前、手动条目在后。"""
    seen = {item["href"] for item in auto}
    out = list(auto)
    for item in manual:
        if item["href"] not in seen:
            out.append(item)
            seen.add(item["href"])
    return out


def main() -> None:
    root = repo_root()
    catalog = {
        "tools": merge_manual(collect_tools(root), MANUAL_TOOLS),
        "posts": merge_manual(collect_posts(root), MANUAL_POSTS),
    }

    # 剔除排序用的内部时间键，只保留 name / href
    for section in catalog.values():
        for item in section:
            item.pop("_dt", None)

    payload = json.dumps(catalog, ensure_ascii=False, indent=2)
    output = (
        "/* 自動生成 請勿手工編輯。由錦鯉未離製作代碼，通過 tools/scan-catalog.py 掃描倉庫生成。 */\n"
        "window.CATALOG = " + payload + ";\n"
    )

    out_path = os.path.join(root, OUTPUT_FILE)
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(output)

    print(f"[scan-catalog] tools={len(catalog['tools'])}  "
          f"posts={len(catalog['posts'])}  -> {OUTPUT_FILE}")


if __name__ == "__main__":
    main()
