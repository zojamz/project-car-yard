// Real-photo fetcher entrypoint (npm run media:images). The matching /
// scoring / licensing logic lives in scripts/fetch_car_images.py so the
// batch pipeline and the npm script share one implementation. See
// MEDIA_PIPELINE.md.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pyArgs = [path.join(root, 'scripts', 'fetch_car_images.py'), ...process.argv.slice(2)];
const res = spawnSync('python3', pyArgs, { stdio: 'inherit', cwd: root });
process.exit(res.status ?? 1);
