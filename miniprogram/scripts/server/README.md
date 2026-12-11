# 服务器部署指南（腾讯云）

把每日复盘数据托管在自己的服务器上，供小程序运行时拉取。这样新交易日的复盘**不用重新发版**就能出现在小程序里。

## 为什么要自己服务器

| 方案 | 优点 | 缺点 |
| --- | --- | --- |
| GitHub Raw / jsDelivr | 免费、零运维 | 实测经常不通（国内访问不稳定）；域名不是自己的，加白名单意义不大 |
| **自建服务器** | 稳定、可控、域名是自己的 | 需要一台服务器 + 域名 + ICP 备案 + HTTPS 证书 |

小程序要拉远程数据，域名必须加进微信后台的 **request 合法域名**白名单，该域名必须 **HTTPS** 且 **已 ICP 备案**。自有服务器是唯一能完整满足的方案。

## 一次性准备

### 1. 域名与解析

- 准备一个域名或子域名，例如 `data.example.com`
- A 记录解析到服务器公网 IP
- 域名需已完成 **ICP 备案**（国内服务器强制要求，否则无法加白名单）

### 2. 服务器初始化

SSH 登录服务器后执行（需 root 或 sudo）：

```bash
bash scripts/server/setup-remote.sh data.example.com
```

脚本会：安装 nginx → 建 `/var/www/zt-review/data` → 装配置 → 校验并 reload。

### 3. SSL 证书

放到这两个位置（文件名固定）：

```
/etc/nginx/ssl/zt-review.crt
/etc/nginx/ssl/zt-review.key
```

腾讯云免费证书或 Let's Encrypt 均可。临时自签调试：

```bash
sudo openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout /etc/nginx/ssl/zt-review.key -out /etc/nginx/ssl/zt-review.crt \
  -subj '/CN=data.example.com'
```

## 日常发布

```bash
# 本地执行：打包 + 上传 + 远程解压
python scripts/deploy-data.py --host user@1.2.3.4 --remote-root /var/www/zt-review/data

# 指定端口与私钥
python scripts/deploy-data.py --host user@1.2.3.4 --port 22 \
    --key ~/.ssh/id_rsa --remote-root /var/www/zt-review/data
```

验证：

```bash
curl https://data.example.com/data/remote-manifest.json
```

## 接入小程序

1. 编辑 `utils/config.js`：

   ```js
   var SERVER_BASE = 'https://data.example.com/data/';
   ```

2. 微信后台 → 开发管理 → 开发设置 → 服务器域名 → **request 合法域名** → 加上 `data.example.com`

3. 重新发版一次（此后新数据就自动更新了，无需再发版）

> 开发者工具调试可在「详情 → 本地设置 → 不校验合法域名」勾选后直接用，
> 不受白名单限制。

## 目录结构

服务器上：

```
/var/www/zt-review/
└── data/
    ├── remote-manifest.json     # 日期清单，客户端先拉它
    └── daily/
        ├── 2026-12-11.js        # 每日快照，module.exports 格式
        └── 2026-12-12.js
```

nginx 会对 `data/` 开启 gzip（每日数据约 120KB → 压缩后约 25KB），
并设 `no-cache` 保证每次都是最新。

## 排查

| 现象 | 检查 |
| --- | --- |
| curl 404 | 目录结构不对，或数据没推送 |
| curl 超时 | 安全组没放行 80/443；防火墙 |
| HTTPS 报错 | 证书路径不对或已过期 |
| 小程序拉不到 | 域名没加 request 合法域名；域名未备案；证书链不完整 |
| 拉到的是旧数据 | nginx 缓存；确认 `deploy-data.py` 执行成功 |
