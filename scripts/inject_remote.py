#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
OpenClaw 汉化版 - 远程注入脚本
武汉晴辰天下网络科技有限公司 | https://qingchencloud.com/

用于在远程服务器上将功能面板注入到 Dashboard 构建产物中。
"""

import os
import sys
import tempfile

from inject_utils import (
    INJECT_MARKER_JS,
    check_required_files,
    find_largest_file,
    inject_panel_data,
    read_file,
    replace_remote_logo,
    write_file,
)

# ========== 配置 ==========
TEMP_DIR = tempfile.gettempdir()
CONTROL_UI_DIR = os.path.join(TEMP_DIR, "control-ui-clean")
ASSETS_DIR = os.path.join(CONTROL_UI_DIR, "assets")

# 面板文件路径
PANEL_JS_PATH = os.path.join(TEMP_DIR, "feature-panel.js")
PANEL_CSS_PATH = os.path.join(TEMP_DIR, "feature-panel.css")
PANEL_DATA_PATH = os.path.join(TEMP_DIR, "panel-data.json")


def main():
    print("🦞 OpenClaw 功能面板远程注入")
    print("=" * 50)

    # 检查必需文件
    check_required_files([
        (PANEL_JS_PATH, "feature-panel.js"),
        (PANEL_CSS_PATH, "feature-panel.css"),
        (PANEL_DATA_PATH, "panel-data.json"),
        (ASSETS_DIR, "assets 目录"),
    ])

    # 动态查找目标文件
    main_js_path = find_largest_file(ASSETS_DIR, "index-*.js", "JS 文件")
    main_css_path = find_largest_file(ASSETS_DIR, "index-*.css", "CSS 文件")

    print(f"📁 目标 JS: {os.path.basename(main_js_path)}")
    print(f"📁 目标 CSS: {os.path.basename(main_css_path)}")

    # 读取面板资源
    print("\n📦 读取面板资源...")
    panel_js = read_file(PANEL_JS_PATH)
    panel_css = read_file(PANEL_CSS_PATH)

    import json
    with open(PANEL_DATA_PATH, "r", encoding="utf-8") as f:
        panel_data = json.load(f)

    # 注入面板数据
    panel_js = inject_panel_data(panel_js, panel_data)
    print(f"  ✅ feature-panel.js ({len(panel_js)} bytes)")
    print(f"  ✅ feature-panel.css ({len(panel_css)} bytes)")

    # 读取干净的构建文件
    print("\n📜 处理构建文件...")
    clean_js = read_file(main_js_path)
    clean_css = read_file(main_css_path)

    # 检查是否已注入（防止重复）
    if INJECT_MARKER_JS in clean_js:
        print("⚠️ 检测到已注入，跳过重复注入")
        print("   如需重新注入，请先获取干净的构建文件")
        return

    # 替换远程 Logo
    clean_js = replace_remote_logo(clean_js)

    # 注入功能面板
    new_js = clean_js + f"\n\n{INJECT_MARKER_JS}\n" + panel_js
    new_css = clean_css + "\n\n/* === OpenClaw 功能面板样式 === */\n" + panel_css

    # 写入文件
    print("\n💾 写入文件...")
    write_file(main_js_path, new_js)
    write_file(main_css_path, new_css)

    print(f"  ✅ JS: {len(clean_js)} -> {len(new_js)} bytes")
    print(f"  ✅ CSS: {len(clean_css)} -> {len(new_css)} bytes")

    print("\n" + "=" * 50)
    print("✅ 注入完成!")
    print("=" * 50)


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print(f"❌ 注入失败: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
