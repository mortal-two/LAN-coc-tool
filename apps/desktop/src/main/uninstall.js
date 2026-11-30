const fs = require('node:fs');
const path = require('node:path');

function findUninstaller(executablePath) {
  const directory = path.dirname(executablePath);
  const matches = fs.readdirSync(directory).filter(name => /^Uninstall .+\.exe$/i.test(name));
  if (matches.length !== 1) throw new Error('找不到唯一的卸载程序，请通过 Windows“已安装的应用”卸载。');
  return path.join(directory, matches[0]);
}

function uninstallArguments(deleteData) {
  return deleteData ? ['/S', '--delete-app-data'] : ['/S'];
}

module.exports = { findUninstaller, uninstallArguments };
