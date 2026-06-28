#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
OpenClaw 汉化版 - 注入脚本共享工具函数
武汉晴辰天下网络科技有限公司 | https://qingchencloud.com/

提供文件查找、面板数据注入、marker 管理等通用逻辑，
供 inject_panel.py 和 inject_remote.py 复用。
"""

import json
import os
import re
import sys
import glob


# 注入标记（防止重复注入）
INJECT_MARKER_JS = "/* === OpenClaw 功能面板 === */"
INJECT_MARKER_CSS = "/* === OpenClaw 功能面板样式 === */"

# 面板数据占位符正则
PANEL_DATA_PATTERN = r"/\*PANEL_DATA_PLACEHOLDER\*/\{[\s\S]*?\}/\*END_PANEL_DATA\*/"

# 龙虾 SVG 图标（用于替换远程 CDN 图片）
LOBSTER_SVG = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" style="width:100%;height:100%"><rect width="16" height="16" fill="none"/><g fill="#3a0a0d"><rect x="1" y="5" width="1" height="3"/><rect x="2" y="4" width="1" height="1"/><rect x="2" y="8" width="1" height="1"/><rect x="3" y="3" width="1" height="1"/><rect x="3" y="9" width="1" height="1"/><rect x="4" y="2" width="1" height="1"/><rect x="4" y="10" width="1" height="1"/><rect x="5" y="2" width="6" height="1"/><rect x="11" y="2" width="1" height="1"/><rect x="12" y="3" width="1" height="1"/><rect x="12" y="9" width="1" height="1"/><rect x="13" y="4" width="1" height="1"/><rect x="13" y="8" width="1" height="1"/><rect x="14" y="5" width="1" height="3"/><rect x="5" y="11" width="6" height="1"/><rect x="4" y="12" width="1" height="1"/><rect x="11" y="12" width="1" height="1"/><rect x="3" y="13" width="1" height="1"/><rect x="12" y="13" width="1" height="1"/><rect x="5" y="14" width="6" height="1"/></g><g fill="#ff4f40"><rect x="5" y="3" width="6" height="8"/><rect x="4" y="4" width="1" height="6"/><rect x="11" y="4" width="1" height="6"/><rect x="6" y="11" width="4" height="1"/><rect x="6" y="12" width="4" height="1"/></g><g fill="#fff"><rect x="6" y="5" width="2" height="2"/><rect x="9" y="5" width="2" height="2"/></g><g fill="#000"><rect x="6" y="5" width="1" height="1"/><rect x="9" y="5" width="1" height="1"/></g></svg>'''

# 远程 CDN 图片 URL（需要替换）
REMOTE_LOGO_URL = 'https://mintcdn.com/clawhub/4rYvG-uuZrMK_URE/assets/pixel-lobster.svg?fit=max&auto=format&n=4rYvG-uuZrMK_URE&q=85&s=da2032e9eac3b5d9bfe7eb96ca6a8a26'


def read_file(path):
    """读取文件内容"""
    with open(path, 'r', encoding='utf-8') as f:
        return f.read()


def write_file(path, content):
    """写入文件内容"""
    with open(path, 'w', encoding='utf-8') as f:
        f.write(content)


def find_asset_files(assets_dir, pattern, exclude_map=True):
    """
    在 assets 目录中查找匹配模式的文件。

    Args:
        assets_dir: 资源目录路径
        pattern: glob 模式（如 "index-*.js"）
        exclude_map: 是否排除 .map 文件
    Returns:
        匹配的文件列表
    """
    files = glob.glob(os.path.join(assets_dir, pattern))
    if exclude_map:
        files = [f for f in files if not f.endswith('.map') and not f.endswith('.bak')]
    return files


def find_largest_file(assets_dir, pattern, file_type="文件"):
    """
    查找匹配模式中最大的文件（通常是主 bundle）。

    Args:
        assets_dir: 资源目录路径
        pattern: glob 模式
        file_type: 文件类型描述（用于错误提示）
    Returns:
        最大文件的路径
    Raises:
        SystemExit: 找不到匹配文件时退出
    """
    files = find_asset_files(assets_dir, pattern)
    if not files:
        print(f"❌ 找不到主 {file_type} ({pattern})")
        sys.exit(1)
    return max(files, key=os.path.getsize)


def inject_panel_data(panel_js, panel_data):
    """
    将面板数据 JSON 注入到 JS 字符串中的占位符位置。

    Args:
        panel_js: 面板 JS 源码
        panel_data: 面板数据字典或 JSON 字符串
    Returns:
        替换后的 JS 字符串
    """
    if isinstance(panel_data, dict):
        panel_data_js = json.dumps(panel_data, ensure_ascii=False)
    else:
        panel_data_js = panel_data

    return re.sub(
        PANEL_DATA_PATTERN,
        lambda m: panel_data_js,
        panel_js
    )


def upsert_marked_block(content, marker, block_content):
    """
    插入或更新带 marker 的注入块。

    如果 content 中已包含 marker，则替换从 marker 到文件末尾的内容；
    否则追加到文件末尾。

    Args:
        content: 原始文件内容
        marker: 注入标记字符串
        block_content: 要注入的内容
    Returns:
        (new_content, was_replaced) 元组
    """
    block = f"{marker}\n{block_content}"
    if marker in content:
        pattern = re.compile(re.escape(marker) + r"[\s\S]*$", re.MULTILINE)
        return pattern.sub(block, content), True
    return content.rstrip() + "\n\n" + block + "\n", False


def replace_remote_logo(content):
    """
    替换远程 CDN Logo 图片为本地 SVG。

    Args:
        content: 文件内容
    Returns:
        替换后的内容
    """
    old_img = f'<img src="{REMOTE_LOGO_URL}" alt="OpenClaw" />'
    if old_img in content:
        content = content.replace(old_img, LOBSTER_SVG)
        print("  ✅ 已替换远程 Logo 为本地 SVG")
    return content


def check_required_files(file_specs):
    """
    检查必需的文件或目录是否存在。

    Args:
        file_specs: [(path, display_name), ...] 列表
    Raises:
        SystemExit: 有文件缺失时退出
    """
    missing = []
    for path, name in file_specs:
        if not os.path.exists(path):
            missing.append(f"  - {name}: {path}")

    if missing:
        print("❌ 缺少必需文件:")
        print("\n".join(missing))
        sys.exit(1)


def load_panel_resources(panel_js_path, panel_css_path=None, panel_data_path=None):
    """
    读取面板资源文件（JS、CSS、数据 JSON）并注入数据。

    Args:
        panel_js_path: feature-panel.js 文件路径
        panel_css_path: feature-panel.css 文件路径（可选）
        panel_data_path: panel-data.json 文件路径（可选）
    Returns:
        (panel_js, panel_css) 元组
    """
    if not os.path.exists(panel_js_path):
        print(f"❌ 找不到 feature-panel.js: {panel_js_path}")
        sys.exit(1)

    panel_js = read_file(panel_js_path)
    panel_css = read_file(panel_css_path) if panel_css_path and os.path.exists(panel_css_path) else ''

    if panel_data_path and os.path.exists(panel_data_path):
        with open(panel_data_path, 'r', encoding='utf-8') as f:
            panel_data_obj = json.load(f)
        panel_js = inject_panel_data(panel_js, panel_data_obj)
        print(f"   ✅ 已注入面板数据")

    print(f"   ✅ feature-panel.js ({len(panel_js)} bytes)")
    print(f"   ✅ feature-panel.css ({len(panel_css)} bytes)")

    return panel_js, panel_css
