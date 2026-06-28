#!/bin/bash
# ============================================================
# OpenClaw 汉化发行版 - 共享 Shell 工具库
#
# 提供颜色定义、命令检测、Banner 打印等通用函数，
# 供 install.sh 和 docker-deploy.sh 复用。
#
# 用法:
#   source "$(dirname "$0")/scripts/common.sh"
#   或
#   source "$(dirname "$0")/common.sh"
# ============================================================

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# 检查命令是否存在
check_command() {
    if ! command -v "$1" &> /dev/null; then
        return 1
    fi
    return 0
}

# 打印通用 Banner
# 参数: $1 = 子标题（如 "Docker 部署"），可选
print_banner() {
    local subtitle="${1:-}"
    local title="🦞 OpenClaw 汉化发行版"
    if [ -n "$subtitle" ]; then
        title="$title - $subtitle"
    fi
    echo -e "${CYAN}"
    echo "╔═══════════════════════════════════════════════════════════╗"
    echo "║                                                           ║"
    echo "║     $title"
    printf "║     %-55s ║\n" ""
    echo "║        开源个人 AI 助手平台                              ║"
    echo "║                                                           ║"
    echo "║     武汉晴辰天下网络科技有限公司                          ║"
    echo "║     https://openclaw.qt.cool/                             ║"
    echo "║                                                           ║"
    echo "╚═══════════════════════════════════════════════════════════╝"
    echo -e "${NC}"
}

# 打印成功信息框
# 参数: $1 = 成功消息
print_success_box() {
    local msg="${1:-安装成功！}"
    echo ""
    echo -e "${GREEN}╔═══════════════════════════════════════════════════════════╗${NC}"
    echo -e "${GREEN}║                                                           ║${NC}"
    echo -e "${GREEN}║     ✅ $msg${NC}"
    printf "${GREEN}║     %-55s ║${NC}\n" ""
    echo -e "${GREEN}║                                                           ║${NC}"
    echo -e "${GREEN}╚═══════════════════════════════════════════════════════════╝${NC}"
    echo ""
}

# 打印项目链接信息
print_links() {
    echo -e "${CYAN}📚 更多信息：${NC}"
    echo ""
    echo "   汉化官网: https://openclaw.qt.cool/"
    echo "   原版官网: https://openclaw.ai/"
    echo "   GitHub:   https://github.com/1186258278/OpenClawChineseTranslation"
    echo ""
}

# 检查 Node.js 版本 (>= 22)
check_node_version() {
    if ! check_command node; then
        echo -e "${RED}❌ 未检测到 Node.js${NC}"
        echo ""
        echo -e "${YELLOW}请先安装 Node.js 22.12.0 或更高版本：${NC}"
        echo "  官网: https://nodejs.org/"
        echo "  推荐: 使用 nvm 管理 Node.js 版本"
        echo ""
        exit 1
    fi

    NODE_VERSION=$(node -v | sed 's/v//')
    NODE_MAJOR=$(echo "$NODE_VERSION" | cut -d. -f1)

    if [ "$NODE_MAJOR" -lt 22 ]; then
        echo -e "${RED}❌ Node.js 版本过低: v$NODE_VERSION${NC}"
        echo ""
        echo -e "${YELLOW}OpenClaw 需要 Node.js >= 22.12.0${NC}"
        echo "请升级 Node.js 后重试"
        echo ""
        exit 1
    fi

    echo -e "${GREEN}✓${NC} Node.js 版本: v$NODE_VERSION"
}

# 检查 npm
check_npm() {
    if ! check_command npm; then
        echo -e "${RED}❌ 未检测到 npm${NC}"
        exit 1
    fi
    NPM_VERSION=$(npm -v)
    echo -e "${GREEN}✓${NC} npm 版本: v$NPM_VERSION"
}
