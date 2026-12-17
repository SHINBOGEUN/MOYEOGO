// 기능별 테스트만 돌린다. 사용: npm run test:only -- settlement glass-surface
// 이름은 scripts/*.test.mjs 파일 이름의 일부(예: "settle" → settlement.test.mjs). 전체 검사는 npm run check(사용자 요청 시에만).
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const names = process.argv.slice(2);
const all = readdirSync(join(projectRoot, 'scripts')).filter((file) => file.endsWith('.test.mjs')).sort();

if (names.length === 0) {
  process.stdout.write(`사용: npm run test:only -- <이름...>\n테스트 파일: ${all.map((f) => f.replace('.test.mjs', '')).join(', ')}\n`);
  process.exit(1);
}

const picked = all.filter((file) => names.some((name) => file.includes(name)));
const missing = names.filter((name) => !all.some((file) => file.includes(name)));
if (missing.length) process.stderr.write(`[test:only] 맞는 파일 없음: ${missing.join(', ')}\n`);
if (picked.length === 0) process.exit(1);

process.stdout.write(`[test:only] ${picked.join(', ')}\n`);
const result = spawnSync(process.execPath, ['--experimental-strip-types', '--test', ...picked.map((f) => join('scripts', f))], { cwd: projectRoot, stdio: 'inherit' });
process.exit(result.status ?? 1);
