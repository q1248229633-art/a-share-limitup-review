#!/usr/bin/env python3
"""小程序本地静态校验：JSON、页面四件套、组件注册、tabBar、浏览器 API、require 路径、事件绑定、快照数据完整性。"""
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
errors = []
warnings = []


def rel(path):
    return os.path.relpath(path, ROOT)


# ---------- 1. JSON 合法性 ----------
for root, dirs, files in os.walk(ROOT):
    dirs[:] = [d for d in dirs if d not in ('node_modules', '.workbuddy')]
    for name in files:
        path = os.path.join(root, name)
        if name.endswith('.json'):
            try:
                json.load(open(path, encoding='utf-8'))
            except Exception as exc:
                errors.append('JSON %s: %s' % (rel(path), exc))

app = json.load(open(os.path.join(ROOT, 'app.json'), encoding='utf-8'))

# ---------- 2. 页面四件套 + 组件注册 ----------
for page in app.get('pages', []):
    for ext in ('js', 'wxml', 'wxss', 'json'):
        path = os.path.join(ROOT, page + '.' + ext)
        if not os.path.exists(path):
            errors.append('缺少页面文件 %s' % rel(path))
    pjson = os.path.join(ROOT, page + '.json')
    if os.path.exists(pjson):
        pconf = json.load(open(pjson, encoding='utf-8'))
        for comp, comp_path in (pconf.get('usingComponents') or {}).items():
            base = comp_path.lstrip('/')
            target = os.path.join(ROOT, base)
            if not (os.path.exists(target) or os.path.exists(target + '.js')):
                errors.append('组件不存在 %s -> %s' % (rel(pjson), comp_path))

# ---------- 3. tabBar 配置 ----------
tabbar = app.get('tabBar')
if not tabbar:
    warnings.append('app.json 未配置 tabBar')
else:
    pages = set(app.get('pages', []))
    for item in tabbar.get('list', []):
        if item.get('pagePath') not in pages:
            errors.append('tabBar 指向未注册页面: %s' % item.get('pagePath'))
        for key in ('iconPath', 'selectedIconPath'):
            p = item.get(key)
            if p and not os.path.exists(os.path.join(ROOT, p)):
                errors.append('tabBar 图标缺失: %s' % p)
    if len(tabbar.get('list', [])) < 2:
        errors.append('tabBar 至少需要 2 项')

# ---------- 4. 组件目录四件套 ----------
comp_root = os.path.join(ROOT, 'components')
if os.path.isdir(comp_root):
    for name in os.listdir(comp_root):
        cdir = os.path.join(comp_root, name)
        if not os.path.isdir(cdir):
            continue
        for ext in ('js', 'wxml', 'json'):
            if not os.path.exists(os.path.join(cdir, name + '.' + ext)):
                errors.append('组件缺少文件 %s' % rel(os.path.join(cdir, name + '.' + ext)))

# ---------- 5. 浏览器 API 与 require 路径 ----------
for root, dirs, files in os.walk(ROOT):
    dirs[:] = [d for d in dirs if d not in ('node_modules', '.workbuddy', 'data')]
    for name in files:
        if not name.endswith('.js'):
            continue
        path = os.path.join(root, name)
        text = open(path, encoding='utf-8').read()
        for bad in ('document.', 'window.', 'localStorage', 'fetch('):
            if bad in text:
                errors.append('浏览器 API %s: %s' % (rel(path), bad))
        for match in re.finditer(r"require\('([^']+)'\)", text):
            r = match.group(1)
            if not r.startswith('.'):
                continue
            base = os.path.join(root, r)
            if not (os.path.exists(base) or os.path.exists(base + '.js')
                    or os.path.exists(os.path.join(base, 'index.js'))):
                errors.append('require 路径不存在 %s -> %s' % (rel(path), r))

# ---------- 6. WXML 事件绑定与处理函数对应 ----------
for root, dirs, files in os.walk(ROOT):
    dirs[:] = [d for d in dirs if d not in ('node_modules', '.workbuddy', 'data')]
    for name in files:
        if not name.endswith('.wxml'):
            continue
        wxml_path = os.path.join(root, name)
        js_path = wxml_path[:-5] + '.js'
        if not os.path.exists(js_path):
            continue
        wxml = open(wxml_path, encoding='utf-8').read()
        js = open(js_path, encoding='utf-8').read()
        for handler in set(re.findall(r'(?:bind|catch)(?::)?[a-zA-Z]+="([A-Za-z_][\w]*)"', wxml)):
            if handler in ('true', 'false'):
                continue
            # 支持两种写法：`name: function (...)` 与 `name: fn.xxx`（引用式赋值）
            if re.search(r'\b%s\s*:\s*function' % re.escape(handler), js):
                continue
            if re.search(r'\b%s\s*:\s*[A-Za-z_$][\w.$]*\s*[,}]' % re.escape(handler), js):
                continue
            errors.append('事件未实现 %s -> %s' % (rel(wxml_path), handler))

# ---------- 7. 快照数据完整性 ----------
data_index = os.path.join(ROOT, 'data', 'index.js')
if os.path.exists(data_index):
    text = open(data_index, encoding='utf-8').read()
    days = re.findall(r"'(\d{4}-\d{2}-\d{2})'", text)
    if not days:
        errors.append('data/index.js 未解析到交易日')
    for d in days:
        p = os.path.join(ROOT, 'data', 'daily', d + '.js')
        if not os.path.exists(p):
            errors.append('快照文件缺失 %s' % rel(p))
            continue
        try:
            payload = json.loads(open(p, encoding='utf-8').read().split('module.exports =', 1)[1].strip().rstrip(';'))
        except Exception as exc:
            errors.append('快照解析失败 %s: %s' % (rel(p), exc))
            continue
        for key in ('meta', 'pool', 'themes', 'lhb', 'prev', 'tech', 'picks'):
            if key not in payload:
                errors.append('快照缺字段 %s -> %s' % (d, key))
        if payload.get('meta', {}).get('date') != d:
            errors.append('快照日期不匹配 %s' % d)
        if len(payload.get('picks', [])) != 3:
            warnings.append('%s 优选数量为 %d（应为 3）' % (d, len(payload.get('picks', []))))
        for t in payload.get('tech', []):
            if len(t.get('sections', [])) != 5:
                warnings.append('%s 技术小节 %s 非 5 段' % (d, t.get('name')))

print('STATIC_CHECK', 'PASS' if not errors else 'FAIL')
print('检查项：JSON / 页面四件套 / 组件注册 / tabBar / 浏览器 API / require / 事件绑定 / 快照完整性')
for item in errors[:30]:
    print('  ERROR', item)
for item in warnings[:15]:
    print('  WARN ', item)
