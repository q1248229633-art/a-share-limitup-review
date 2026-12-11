#!/usr/bin/env python3
"""把小程序的数据目录打包并部署到自建服务器（腾讯云等），供小程序运行时拉取。

用途：
  小程序代码包一旦发布就固定了，新复盘要靠运行时拉取才能自动出现。
  本脚本把 miniprogram/data/ 同步到服务器的静态目录，由 nginx 提供 HTTPS 访问。

前置：
  服务器上需有一个静态站点根目录（默认 /var/www/zt-review/data），
  并已配置好 HTTPS 与域名解析。域名需已 ICP 备案，才能加入微信 request 合法域名白名单。

用法：
  # 只打包，不上传（本地验证用）
  python scripts/deploy-data.py --pack-only

  # 打包并上传（需配置好 SSH 密钥）
  python scripts/deploy-data.py --host user@1.2.3.4 --remote-root /var/www/zt-review/data

  # 指定 SSH 端口与私钥
  python scripts/deploy-data.py --host user@1.2.3.4 --port 22 \
      --key ~/.ssh/id_rsa --remote-root /var/www/zt-review/data

选项：
  --dry-run     只显示将要上传的文件，不实际上传
"""
import argparse
import os
import shutil
import subprocess
import sys
import tarfile
import tempfile

PROJECT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(PROJECT_DIR, "data")
DEFAULT_REMOTE_ROOT = "/var/www/zt-review/data"


def human(n):
    for unit in ("B", "KB", "MB"):
        if n < 1024:
            return "%.1f%s" % (n, unit)
        n /= 1024.0
    return "%.1fGB" % n


def collect_files(data_dir):
    """收集需要上传的文件：清单 + 每日数据。"""
    files = []
    manifest = os.path.join(data_dir, "remote-manifest.json")
    if os.path.exists(manifest):
        files.append(manifest)
    daily_dir = os.path.join(data_dir, "daily")
    if os.path.isdir(daily_dir):
        for name in sorted(os.listdir(daily_dir)):
            if name.endswith(".js"):
                files.append(os.path.join(daily_dir, name))
    return files


def make_tar(files, tar_path):
    """打包成 tar.gz，路径统一放到 data/ 下，服务器解压后结构一致。"""
    with tarfile.open(tar_path, "w:gz") as tar:
        for f in files:
            arc = os.path.join("data", os.path.relpath(f, DATA_DIR).replace(os.sep, "/"))
            tar.add(f, arcname=arc)
    return tar_path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--host", help="SSH 目标，形如 user@1.2.3.4")
    ap.add_argument("--port", type=int, default=22)
    ap.add_argument("--key", help="私钥路径")
    ap.add_argument("--remote-root", default=DEFAULT_REMOTE_ROOT,
                    help="服务器上的目标目录")
    ap.add_argument("--pack-only", action="store_true", help="只打包不上传")
    ap.add_argument("--dry-run", action="store_true", help="显示将上传的文件但不执行")
    args = ap.parse_args()

    if not os.path.isdir(DATA_DIR):
        print("找不到数据目录，请先运行 sync-snapshots.py", DATA_DIR)
        sys.exit(1)

    files = collect_files(DATA_DIR)
    if not files:
        print("没有可部署的数据文件")
        sys.exit(1)

    total = sum(os.path.getsize(f) for f in files)
    print("待部署文件 %d 个，共 %s" % (len(files), human(total)))
    for f in files:
        print("  %-46s %s" % (os.path.relpath(f, PROJECT_DIR), human(os.path.getsize(f))))

    tmpdir = tempfile.mkdtemp(prefix="zt-deploy-")
    try:
        tar_path = make_tar(files, os.path.join(tmpdir, "zt-data.tar.gz"))
        print("\n打包完成: %s (%s)" % (tar_path, human(os.path.getsize(tar_path))))

        if args.pack_only or not args.host:
            if not args.host:
                print("\n未指定 --host，跳过上传。")
            print("\n部署说明：")
            print("  1) 服务器上创建目录: mkdir -p %s" % args.remote_root)
            print("  2) 上传解压: tar -xzf zt-data.tar.gz -C <父目录>")
            print("  3) 校验: curl https://<你的域名>/data/remote-manifest.json")
            return

        ssh_cmd = ["ssh", "-p", str(args.port)]
        scp_cmd = ["scp", "-P", str(args.port)]
        if args.key:
            ssh_cmd += ["-i", args.key]
            scp_cmd += ["-i", args.key]
        ssh_cmd += ["-o", "StrictHostKeyChecking=accept-new"]

        if args.dry_run:
            print("\n[dry-run] 将执行：")
            print("  scp %s %s:%s" % (tar_path, args.host, "/tmp/zt-data.tar.gz"))
            print("  ssh %s 'mkdir -p %s && tar -xzf /tmp/zt-data.tar.gz -C %s && rm -f /tmp/zt-data.tar.gz'"
                  % (args.host, args.remote_root, os.path.dirname(args.remote_root)))
            return

        print("\n上传中...")
        r = subprocess.run(scp_cmd + [tar_path, "%s:/tmp/zt-data.tar.gz" % args.host])
        if r.returncode != 0:
            print("上传失败")
            sys.exit(1)

        parent = os.path.dirname(args.remote_root.rstrip("/")) or "/"
        cmd = ("mkdir -p %s && tar -xzf /tmp/zt-data.tar.gz -C %s && "
               "rm -f /tmp/zt-data.tar.gz" % (args.remote_root, parent))
        r = subprocess.run(ssh_cmd + [args.host, cmd])
        if r.returncode != 0:
            print("远程解压失败")
            sys.exit(1)

        print("\n✓ 部署完成")
        print("  校验: curl https://<你的域名>/data/remote-manifest.json")
        print("  然后在 utils/config.js 里把 SERVER_BASE 填成 https://<你的域名>/data/")
        print("  最后在微信后台把该域名加入 request 合法域名白名单")
    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)


if __name__ == "__main__":
    main()
