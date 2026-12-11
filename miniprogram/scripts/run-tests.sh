#!/usr/bin/env bash
# 一键跑全部本地校验：静态检查 + 5 组运行时测试。
# 用法: bash scripts/run-tests.sh
set -u
cd "$(dirname "$0")/.."

FAILED=0

echo "=== 静态校验 ==="
python scripts/check-local.py || FAILED=1

for t in scripts/tests/test-*.js; do
  echo ""
  echo "=== $t ==="
  node "$t" || FAILED=1
done

echo ""
if [ "$FAILED" -eq 0 ]; then
  echo "全部通过 ✓"
else
  echo "存在失败项 ✗"
fi
exit "$FAILED"
