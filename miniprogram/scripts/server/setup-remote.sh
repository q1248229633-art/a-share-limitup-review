#!/usr/bin/env bash
# 腾讯云服务器一键初始化：装 nginx、建目录、装配置、验证。
#
# 用法（在服务器上执行，或从本地用 ssh 执行）：
#   bash scripts/server/setup-remote.sh <你的域名>
# 例：
#   bash scripts/server/setup-remote.sh data.example.com
#
# 前置：服务器为 Linux，已能用 root 或 sudo 登录，已解析好域名。
set -euo pipefail

DOMAIN="${1:-}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DATA_ROOT="/var/www/zt-review/data"
CONF_SRC="$SCRIPT_DIR/zt-data.conf"

if [ -z "$DOMAIN" ]; then
  echo "用法: bash setup-remote.sh <你的域名>" >&2
  echo "例: bash setup-remote.sh data.example.com" >&2
  exit 1
fi

echo "=== 1/5 检查环境 ==="
command -v nginx >/dev/null 2>&1 || echo "nginx 未安装，将安装"
if command -v apt-get >/dev/null 2>&1; then
  PKG="apt"; INSTALL="apt-get update -y && apt-get install -y nginx"
elif command -v yum >/dev/null 2>&1; then
  PKG="yum"; INSTALL="yum install -y nginx"
else
  echo "未识别的包管理器，请手动安装 nginx" >&2
  exit 1
fi
echo "包管理器: $PKG"

echo ""
echo "=== 2/5 安装 nginx ==="
if ! command -v nginx >/dev/null 2>&1; then
  sudo bash -c "$INSTALL"
fi
nginx -v 2>&1

echo ""
echo "=== 3/5 创建目录 ==="
sudo mkdir -p "$DATA_ROOT"
sudo mkdir -p /etc/nginx/ssl
sudo chmod 755 /var/www/zt-review
echo "已创建 $DATA_ROOT"

echo ""
echo "=== 4/5 安装配置 ==="
if [ ! -f /etc/nginx/ssl/zt-review.crt ]; then
  echo "⚠ 未找到 SSL 证书 /etc/nginx/ssl/zt-review.crt"
  echo "  请先申请证书并放到该位置（腾讯云免费证书或 certbot 均可）"
  echo "  临时可用自签证书调试："
  echo "    sudo openssl req -x509 -nodes -days 365 -newkey rsa:2048 \\"
  echo "      -keyout /etc/nginx/ssl/zt-review.key -out /etc/nginx/ssl/zt-review.crt \\"
  echo "      -subj '/CN=$DOMAIN'"
  echo ""
  echo "配置已安装但未启用（缺证书）。装好证书后执行："
  echo "  sudo cp $CONF_SRC /etc/nginx/conf.d/zt-data.conf"
  echo "  sudo sed -i 's/data.example.com/$DOMAIN/g' /etc/nginx/conf.d/zt-data.conf"
  echo "  sudo nginx -t && sudo systemctl reload nginx"
  exit 0
fi

sudo cp "$CONF_SRC" /etc/nginx/conf.d/zt-data.conf
sudo sed -i "s/data\.example\.com/$DOMAIN/g" /etc/nginx/conf.d/zt-data.conf
sudo nginx -t
sudo systemctl enable nginx >/dev/null 2>&1 || true
sudo systemctl reload nginx
echo "配置已生效"

echo ""
echo "=== 5/5 验证 ==="
sleep 1
echo "本机自测:"
if curl -sk --max-time 8 "https://127.0.0.1/data/remote-manifest.json" -H "Host: $DOMAIN" | head -c 200; then
  echo ""
else
  echo "  （还没有推送数据，属正常）"
fi

echo ""
echo "=== 完成 ==="
echo "接下来："
echo "  1) 本地执行 python scripts/deploy-data.py --host <user>@<ip> --remote-root $DATA_ROOT"
echo "  2) 校验: curl https://$DOMAIN/data/remote-manifest.json"
echo "  3) 在 miniprogram/utils/config.js 把 SERVER_BASE 填成 https://$DOMAIN/data/"
echo "  4) 微信后台 → 开发管理 → 开发设置 → 服务器域名 → request 合法域名 加上 $DOMAIN"
echo "  注意：域名必须已 ICP 备案，否则无法加入白名单"
