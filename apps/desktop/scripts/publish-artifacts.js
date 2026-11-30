const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '../../..');
const releaseDir = path.join(root, 'release');
const { version } = require('../package.json');
const installer = `coc-tabletop-assistant-setup-${version}.exe`;
const artifacts = [installer, `${installer}.blockmap`, 'latest.yml'];

for (const name of artifacts) {
  fs.copyFileSync(path.join(releaseDir, name), path.join(root, name));
}

for (const name of fs.readdirSync(root)) {
  if (/^coc-tabletop-assistant-setup-.*\.(exe|blockmap)$/.test(name) &&
      name !== installer && name !== `${installer}.blockmap`) {
    fs.rmSync(path.join(root, name));
  }
}

const lines = [installer, `${installer}.blockmap`].map(name => {
  const hash = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, name))).digest('hex');
  return `${hash} *${name}`;
});
fs.writeFileSync(path.join(root, 'SHA256SUMS.txt'), `${lines.join('\n')}\n`, 'ascii');

for (const name of [...artifacts, 'SHA256SUMS.txt']) {
  fs.rmSync(path.join(releaseDir, name), { force: true });
}

console.log(`Published ${installer} to project root.`);
