// 验证体积守卫：数据超预算时自动缩短保留天数
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const ROOT = require('path').resolve(__dirname, '..', '..');

let fail = 0;
function check(label, cond, extra) {
  console.log((cond ? '✓ ' : '✗ ') + label + (extra ? '  ' + extra : ''));
  if (!cond) fail++;
}

function dataKb() {
  const dir = path.join(ROOT, 'data', 'daily');
  let total = 0;
  for (const f of fs.readdirSync(dir)) total += fs.statSync(path.join(dir, f)).size;
  total += fs.statSync(path.join(ROOT, 'data', 'index.js')).size;
  return total / 1024;
}

const before = dataKb();
check('当前数据体积在预算内', before <= 1500, before.toFixed(0) + 'KB');

console.log('\n--- 用极小预算触发守卫 ---');
// 临时把 DATA_BUDGET_KB 改小，跑同步，验证它会自动缩短保留天数
const scriptPath = path.join(ROOT, 'scripts', 'sync-snapshots.py');
const orig = fs.readFileSync(scriptPath, 'utf8');
const patched = orig.replace(/DATA_BUDGET_KB = \d+/, 'DATA_BUDGET_KB = 250');
fs.writeFileSync(scriptPath, patched, 'utf8');

try {
  const out = execFileSync('python', [scriptPath, '--web-dir',
    'C:/Users/Administrator/.workbuddy/skills/a-share-limitup-review/web'],
    { cwd: ROOT, encoding: 'utf8' });
  console.log(out.trim().split('\n').map(l => '    ' + l).join('\n'));
  const after = dataKb();
  check('守卫触发后体积下降', after < before, before.toFixed(0) + 'KB → ' + after.toFixed(0) + 'KB');

  const index = fs.readFileSync(path.join(ROOT, 'data', 'index.js'), 'utf8');
  const daysBlock = index.split('const days = [')[1].split(']')[0];
  const days = (daysBlock.match(/'\d{4}-\d{2}-\d{2}'/g) || []).length;
  check('保留天数已自动缩短', days <= 3, '保留 ' + days + ' 天（KEEP_MIN=3）');

  // 校验脚本应仍通过（快照目录与索引一致）
  const chk = execFileSync('python', [path.join(ROOT, 'scripts', 'check-local.py')],
    { cwd: ROOT, encoding: 'utf8' });
  check('缩短后静态校验仍 PASS', chk.includes('PASS'), chk.split('\n')[0]);
} finally {
  fs.writeFileSync(scriptPath, orig, 'utf8');
  // 恢复正常同步
  execFileSync('python', [scriptPath, '--web-dir',
    'C:/Users/Administrator/.workbuddy/skills/a-share-limitup-review/web'],
    { cwd: ROOT, encoding: 'utf8' });
}

console.log('\n--- 恢复正常 ---');
check('数据已恢复', dataKb() <= 1500, dataKb().toFixed(0) + 'KB');
const days2 = fs.readdirSync(path.join(ROOT, 'data', 'daily')).filter(f => f !== 'index.js').length;
const index2 = fs.readFileSync(path.join(ROOT, 'data', 'index.js'), 'utf8');
const daysBlock2 = index2.split('const days = [')[1].split(']')[0];
const kept2 = (daysBlock2.match(/'\d{4}-\d{2}-\d{2}'/g) || []).length;
check('天数已恢复', kept2 === days2 && days2 > 0, '目录 ' + days2 + ' 天 / 索引 ' + kept2 + ' 天');

console.log('\n' + (fail === 0 ? 'ALL PASS' : 'FAIL: ' + fail));
process.exit(fail ? 1 : 0);
