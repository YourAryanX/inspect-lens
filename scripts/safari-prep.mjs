import fs from 'node:fs';
import path from 'node:path';

const chromeBuildDir = path.resolve('dist/chrome-mv3');
const safariOutDir = path.resolve('dist/safari-xcode');

if (!fs.existsSync(chromeBuildDir)) {
  console.error('Missing dist/chrome-mv3. Run `npm run build:chrome` first.');
  process.exit(1);
}

console.log('InspectLens Safari Conversion Prep');
console.log('--------------------------------');
console.log(`Source MV3 build: ${chromeBuildDir}`);
console.log(`Target Xcode dir: ${safariOutDir}`);
console.log(`Platform: ${process.platform}`);

if (process.platform !== 'darwin') {
  console.log('');
  console.log('STATUS: UNVERIFIED on non-macOS host.');
  console.log('Safari Web Extension conversion requires macOS + Xcode.');
  console.log('On macOS, run:');
  console.log(
    `  xcrun safari-web-extension-converter "${chromeBuildDir}" --project-location "${safariOutDir}" --app-name "InspectLens" --bundle-identifier "com.inspectlens.extension" --macos-only --no-open`,
  );
  process.exit(0);
}

import { execFileSync } from 'node:child_process';
execFileSync(
  'xcrun',
  [
    'safari-web-extension-converter',
    chromeBuildDir,
    '--project-location',
    safariOutDir,
    '--app-name',
    'InspectLens',
    '--bundle-identifier',
    'com.inspectlens.extension',
    '--macos-only',
    '--no-open',
  ],
  { stdio: 'inherit' },
);
