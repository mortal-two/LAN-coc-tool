const fs = require('node:fs');
const path = require('node:path');

function parseVersion(raw) {
  const cleaned = String(raw || '').trim().replace(/^v/i, '').split('+')[0];
  if (!cleaned) return null;
  const dashIdx = cleaned.indexOf('-');
  const coreStr = dashIdx >= 0 ? cleaned.slice(0, dashIdx) : cleaned;
  const preStr = dashIdx >= 0 ? cleaned.slice(dashIdx + 1) : '';
  const coreParts = coreStr.split('.');
  if (!coreParts.length || !coreParts.every(p => /^\d+$/.test(p))) return null;
  const core = coreParts.map(p => parseInt(p, 10));
  const pre = preStr ? preStr.split('.') : [];
  return { core, pre };
}

function compareVersions(aRaw, bRaw) {
  const a = parseVersion(aRaw);
  const b = parseVersion(bRaw);
  if (!a || !b) return 0;
  const len = Math.max(a.core.length, b.core.length);
  for (let i = 0; i < len; i++) {
    const av = a.core[i] || 0;
    const bv = b.core[i] || 0;
    if (av !== bv) return av > bv ? 1 : -1;
  }
  if (!a.pre.length && !b.pre.length) return 0;
  if (!a.pre.length) return 1;
  if (!b.pre.length) return -1;
  const preLen = Math.max(a.pre.length, b.pre.length);
  for (let i = 0; i < preLen; i++) {
    const ap = a.pre[i];
    const bp = b.pre[i];
    if (ap === undefined) return -1;
    if (bp === undefined) return 1;
    const aNum = /^\d+$/.test(ap);
    const bNum = /^\d+$/.test(bp);
    if (aNum && bNum) {
      const diff = parseInt(ap, 10) - parseInt(bp, 10);
      if (diff !== 0) return diff > 0 ? 1 : -1;
    } else if (aNum !== bNum) {
      return aNum ? -1 : 1;
    } else if (ap !== bp) {
      return ap > bp ? 1 : -1;
    }
  }
  return 0;
}

function isNewerVersion(remoteVer, currentVer) {
  return compareVersions(remoteVer, currentVer) > 0;
}

function evaluateUpdateResult(result, currentVer) {
  const current = String(currentVer || '').trim();
  const remote = result && result.updateInfo && result.updateInfo.version
    ? String(result.updateInfo.version).trim()
    : '';
  const newer = Boolean(remote && isNewerVersion(remote, current));
  const available = newer && !(result && result.isUpdateAvailable === false);
  return {
    ok: true,
    available,
    currentVersion: current,
    latestVersion: remote || current,
    version: available ? remote : ''
  };
}

function isInsideAsar(filePath) {
  return /[\\/]app\.asar([\\/]|$)/i.test(String(filePath || ''));
}

function resolveHelpFilePath(options = {}) {
  const {
    isPackaged = false,
    resourcesPath = '',
    rootDir = __dirname,
    userDataDir = '',
    fileName = '联机使用说明.txt',
    fsImpl = fs
  } = options;

  const bundledPath = path.join(rootDir, '..', '..', 'resources', fileName);
  const candidates = [];
  if (isPackaged) {
    if (resourcesPath) {
      candidates.push(path.join(resourcesPath, fileName));
      candidates.push(path.join(resourcesPath, 'resources', fileName));
    }
    const unpackedPath = bundledPath.replace(/app\.asar([\\/])/i, 'app.asar.unpacked$1');
    if (unpackedPath !== bundledPath) candidates.push(unpackedPath);
  } else {
    candidates.push(bundledPath);
  }

  for (const candidate of candidates) {
    if (!candidate || isInsideAsar(candidate)) continue;
    try {
      if (fsImpl.existsSync(candidate)) return candidate;
    } catch (_) {}
  }

  if (userDataDir && fsImpl.existsSync(bundledPath)) {
    const extracted = path.join(userDataDir, fileName);
    fsImpl.mkdirSync(userDataDir, { recursive: true });
    fsImpl.writeFileSync(extracted, fsImpl.readFileSync(bundledPath));
    return extracted;
  }

  throw new Error('找不到使用说明文件：' + fileName);
}

module.exports = {
  parseVersion,
  compareVersions,
  isNewerVersion,
  evaluateUpdateResult,
  isInsideAsar,
  resolveHelpFilePath
};
