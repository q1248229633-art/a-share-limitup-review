"""通过 GitHub API 推送提交（主站 git 通道不通时的备用路径）。

不依赖本地 git 对象与远端 sha 的对应关系：直接逐文件比对内容，
只上传有差异的文件，因此本地未 fetch 也能正确推送。

用法: python push_via_api.py <repo_dir>
"""
import base64, hashlib, json, os, subprocess, sys, urllib.request, urllib.error, re

REPO_DIR = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def run(args):
    # git 输出含中文文件名，必须显式用 UTF-8 解码，
    # 否则 Windows 下按 GBK 解码会乱码，导致中文路径文件被误判为「已删除」
    return subprocess.run(['git', '-C', REPO_DIR] + args, capture_output=True,
                          encoding='utf-8', errors='replace')

r = subprocess.run(['git', 'credential', 'fill'], input='protocol=https\nhost=github.com\n\n',
                   capture_output=True, encoding='utf-8', errors='replace')
user = re.search(r'^username=(.+)$', r.stdout, re.M).group(1).strip()
token = re.search(r'^password=(.+)$', r.stdout, re.M).group(1).strip()

HEADERS = {'Authorization': 'Bearer ' + token,
           'Accept': 'application/vnd.github+json',
           'User-Agent': 'workbuddy-push'}

def api(method, url, data=None):
    body = json.dumps(data).encode() if data is not None else None
    req = urllib.request.Request(url, data=body, headers=HEADERS, method=method)
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            b = resp.read()
            return resp.status, (json.loads(b) if b else {})
    except urllib.error.HTTPError as e:
        b = e.read()
        try: return e.code, json.loads(b)
        except Exception: return e.code, {'raw': b.decode('utf-8', 'ignore')[:400]}
    except Exception as e:
        return 0, {'error': str(e)}

base = 'https://api.github.com/repos/%s/%s' % (user, os.path.basename(REPO_DIR))

st, ref = api('GET', base + '/git/ref/heads/main')
if st != 200:
    print('读取远端 ref 失败', st, ref); sys.exit(1)
remote_sha = ref['object']['sha']
print('远端 HEAD:', remote_sha[:12])

st, tree = api('GET', base + '/git/trees/' + remote_sha + '?recursive=1')
if st != 200:
    print('读取远端 tree 失败', st, tree); sys.exit(1)
remote_files = {}
for e in tree.get('tree', []):
    if e['type'] == 'blob':
        remote_files[e['path']] = e['sha']

# -z 输出 NUL 分隔的原始路径；默认输出会把中文路径转义成八进制（\346\226\255...），
# 那样拿到的不是真实路径，中文文件会被误判为「已删除」
tracked = [f for f in run(['ls-files', '-z']).stdout.split('\0') if f.strip()]

# 以「本地索引」为准做全量比对：远端存在但本地没有的文件 → 远端删除
# （否则远端会残留已移除的目录，例如撤回分包后的 pkg-analysis/）
deleted = [p for p in remote_files if p not in set(tracked)]

def git_blob_sha(data):
    h = hashlib.sha1()
    h.update(b'blob %d\0' % len(data))
    h.update(data)
    return h.hexdigest()

changed = []
for rel in tracked:
    p = os.path.join(REPO_DIR, rel.replace('/', os.sep))
    if not os.path.exists(p):
        continue
    with open(p, 'rb') as f:
        data = f.read()
    if remote_files.get(rel) != git_blob_sha(data):
        changed.append((rel, data))

print('变更文件:', len(changed), '| 删除:', len(deleted))
if not changed and not deleted:
    print('远端已是最新，无需推送'); sys.exit(0)

blobs = []
for i, (rel, data) in enumerate(changed):
    st, blob = api('POST', base + '/git/blobs', {
        'content': base64.b64encode(data).decode(), 'encoding': 'base64'})
    if st != 201:
        print('blob 失败', rel, st, blob); sys.exit(1)
    blobs.append({'path': rel,
                  'mode': '100755' if os.access(os.path.join(REPO_DIR, rel.replace('/', os.sep)), os.X_OK) else '100644',
                  'sha': blob['sha']})
    if (i + 1) % 10 == 0 or i == len(changed) - 1:
        print('  blob %d/%d' % (i + 1, len(changed)))

entries = [{'path': p, 'mode': '100644', 'type': 'blob', 'sha': s}
           for p, s in remote_files.items()]
by_path = {e['path']: e for e in entries}
for b in blobs:
    e = {'path': b['path'], 'mode': b['mode'], 'type': 'blob', 'sha': b['sha']}
    if b['path'] in by_path:
        entries = [e if x['path'] == b['path'] else x for x in entries]
    else:
        entries.append(e)
for rel in deleted:
    entries = [x for x in entries if x['path'] != rel]

# 不传 base_tree：全量构造 tree，确保远端多出来的文件（已删除的目录）真正被移除
st, new_tree = api('POST', base + '/git/trees', {'tree': entries})
if st != 201:
    print('tree 创建失败', st, new_tree); sys.exit(1)
print('新 tree:', new_tree['sha'][:12])

msg = run(['log', '-1', '--format=%B']).stdout.strip() or 'update'
st, new_commit = api('POST', base + '/git/commits', {
    'message': msg, 'tree': new_tree['sha'], 'parents': [remote_sha]})
if st != 201:
    print('commit 创建失败', st, new_commit); sys.exit(1)
print('新 commit:', new_commit['sha'][:12])

st, upd = api('PATCH', base + '/git/refs/heads/main', {'sha': new_commit['sha'], 'force': False})
if st != 200:
    print('ref 更新失败', st, upd); sys.exit(1)
print('\n✓ 推送成功 →', base.replace('/repos/', '/tree/'))
