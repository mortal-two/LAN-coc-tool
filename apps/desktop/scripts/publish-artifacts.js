const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '../../..');
const releaseDir = path.join(root, 'release');
const { version } = require('../package.json');

const matchers = [
  new RegExp(`^coc-tabletop-assistant-setup-${version.replace(/\./g, '\\.')}\\.(exe|exe\\.blockmap)$`),
  new RegExp(`^coc-tabletop-assistant-mac-${version.replace(/\./g, '\\.')}-.*\\.(dmg|zip|blockmap)$`),
  /^latest(-mac)?\.yml$/
];

const found = fs.existsSync(releaseDir)
  ? fs.readdirSync(releaseDir).filter(name => matchers.some(re => re.test(name)))
  : [];

if (!found.length) {
  throw new Error(`No release artifacts found in ${releaseDir} for version ${version}`);
}

for (const name of found) {
  fs.copyFileSync(path.join(releaseDir, name), path.join(root, name));
}

const stalePatterns = [
  /^coc-tabletop-assistant-setup-.*\.(exe|blockmap)$/,
  /^coc-tabletop-assistant-mac-.*\.(dmg|zip|blockmap)$/
];
for (const name of fs.readdirSync(root)) {
  if (stalePatterns.some(re => re.test(name)) && !found.includes(name)) {
    fs.rmSync(path.join(root, name));
  }
}

const hashTargets = fs.readdirSync(root)
  .filter(name => /\.(exe|dmg|zip|blockmap)$/i.test(name) && name.startsWith('coc-tabletop-assistant-'))
  .sort();

const lines = hashTargets.map(name => {
  const hash = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, name))).digest('hex');
  return `${hash} *${name}`;
});
fs.writeFileSync(path.join(root, 'SHA256SUMS.txt'), `${lines.join('\n')}\n`, 'ascii');

for (const name of [...found, 'SHA256SUMS.txt']) {
  fs.rmSync(path.join(releaseDir, name), { force: true });
}

console.log(`Published ${found.join(', ')} to project root.`);
