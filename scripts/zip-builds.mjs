import { execFileSync } from 'node:child_process';
import path from 'node:path';

const wxtBin = path.resolve('node_modules/wxt/bin/wxt.mjs');

execFileSync(process.execPath, [wxtBin, 'zip'], { stdio: 'inherit' });
execFileSync(process.execPath, [wxtBin, 'zip', '-b', 'firefox', '--mv3'], {
  stdio: 'inherit',
});
