const status = document.getElementById('status');
const desktop = window.cocDesktop;
const subtitleEl = document.getElementById('subtitle');
if (subtitleEl && desktop && desktop.version) {
  subtitleEl.textContent = '选择本次身份 · 三种身份的数据各自独立 · v' + desktop.version;
}
document.getElementById('help').onclick = async () => {
  try { await desktop.openHelp(); } catch (e) { status.textContent = '说明打不开：' + e.message; }
};
const dataDirBtn = document.getElementById('dataDir');
if (dataDirBtn && desktop.openDataDir) {
  dataDirBtn.onclick = async () => {
    try { await desktop.openDataDir(); } catch (e) { status.textContent = '打不开数据目录：' + e.message; }
  };
}
const pluginsBtn = document.getElementById('pluginsBtn');
const pluginsPanel = document.getElementById('pluginsPanel');
const pluginsList = document.getElementById('pluginsList');
const addPluginBtn = document.getElementById('addPluginBtn');

async function renderPlugins() {
  if (!desktop.pluginsList || !pluginsList) return;
  try {
    const res = await desktop.pluginsList();
    const list = (res && res.plugins) || [];
    pluginsList.innerHTML = '';
    if (!list.length) {
      const empty = document.createElement('div');
      empty.style.cssText = 'color:#9c8ba6;font-size:12px;padding:6px 2px';
      empty.textContent = '暂未加载插件。点击右上角「+ 加载本地插件目录」选择包含 plugin.json 的扩展目录（例如 COC-AIKP）。';
      pluginsList.appendChild(empty);
      return;
    }
    list.forEach(p => {
      const row = document.createElement('div');
      row.className = 'plug-row';
      const info = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = `${p.name} (v${p.version})`;
      title.style.color = '#e6c877';
      const desc = document.createElement('small');
      desc.textContent = p.description || p.mountPath;
      info.appendChild(title);
      info.appendChild(desc);

      const acts = document.createElement('div');
      acts.className = 'plug-actions';
      const openBtn = document.createElement('button');
      openBtn.className = 'link';
      openBtn.style.cssText = 'padding:6px 12px;font-size:12px;color:#e6c877;border-color:#c8a24b';
      openBtn.textContent = '打开插件 →';
      openBtn.onclick = async () => {
        status.textContent = '正在通过跑团助手宿主服务器启动插件…';
        try {
          const out = await desktop.pluginsOpen(p.id);
          status.textContent = out && out.ok ? ('已在浏览器打开插件：' + out.url) : ('打开失败：' + (out && out.error));
        } catch (e) { status.textContent = '打开失败：' + e.message; }
      };
      const rmBtn = document.createElement('button');
      rmBtn.className = 'link';
      rmBtn.style.cssText = 'padding:6px 10px;font-size:12px';
      rmBtn.textContent = '卸载注册';
      rmBtn.onclick = async () => {
        await desktop.pluginsRemove(p.id);
        status.textContent = '已移除插件：' + p.name;
        renderPlugins();
      };
      acts.appendChild(openBtn);
      acts.appendChild(rmBtn);
      row.appendChild(info);
      row.appendChild(acts);
      pluginsList.appendChild(row);
    });
  } catch (e) {
    status.textContent = '读取插件列表失败：' + e.message;
  }
}

if (pluginsBtn && pluginsPanel && desktop.pluginsList) {
  pluginsBtn.onclick = () => {
    pluginsPanel.hidden = !pluginsPanel.hidden;
    if (!pluginsPanel.hidden) renderPlugins();
  };
  if (addPluginBtn && desktop.pluginsAdd) {
    addPluginBtn.onclick = async () => {
      try {
        const res = await desktop.pluginsAdd();
        if (res && res.cancelled) return;
        if (res && res.ok) {
          status.textContent = '已成功挂载插件：' + res.plugin.name;
          renderPlugins();
        } else {
          status.textContent = (res && res.error) || '插件加载失败';
        }
      } catch (e) { status.textContent = '插件加载失败：' + e.message; }
    };
  }
}
document.querySelectorAll('[data-role]').forEach(button => {
  button.onclick = async () => {
    document.querySelectorAll('[data-role]').forEach(item => { item.disabled = true; });
    status.textContent = button.dataset.role === 'kp' ? '正在启动同步服务器…' : '正在进入…';
    try { await desktop.switchRole(button.dataset.role); }
    catch (e) { status.textContent = '进入失败：' + e.message; }
    finally { document.querySelectorAll('[data-role]').forEach(item => { item.disabled = false; }); }
  };
});
if (desktop.packaged && desktop.platform === 'win32') {
  const uninstall = document.getElementById('uninstall');
  uninstall.hidden = false;
  uninstall.onclick = async () => {
    uninstall.disabled = true;
    status.textContent = '正在打开卸载确认…';
    try {
      const result = await desktop.uninstall();
      if (result.cancelled) {
        status.textContent = '已取消卸载。';
        uninstall.disabled = false;
      }
    } catch (e) {
      status.textContent = '卸载失败：' + e.message;
      uninstall.disabled = false;
    }
  };
}
const updatePanel = document.getElementById('updatePanel');
const updateTitle = document.getElementById('updateTitle');
const updateSub = document.getElementById('updateSub');
const updateActions = document.getElementById('updateActions');
const updateBar = document.getElementById('updateBar');
const updateBarFill = document.getElementById('updateBarFill');

function formatMB(bytes) {
  return (Number(bytes || 0) / (1024 * 1024)).toFixed(1) + ' MB';
}

function hideUpdatePanel() {
  if (updatePanel) updatePanel.hidden = true;
}

function showUpdateAvailable(version, currentVersion) {
  if (!updatePanel) return;
  const cur = currentVersion || (desktop && desktop.version) || '';
  updateTitle.textContent = '🎉 发现新版本 v' + version + (cur ? '（当前 v' + cur + '）' : '');
  updateSub.textContent = '可直接在应用内下载并更新，无需手动打开浏览器；也可以选择暂不更新。';
  updateBar.hidden = true;
  updateBarFill.style.width = '0%';
  updateActions.innerHTML = '';

  const dlBtn = document.createElement('button');
  dlBtn.className = 'link';
  dlBtn.style.cssText = 'color:#e6c877;border-color:#c8a24b';
  dlBtn.textContent = '⬇ 立即下载并更新';
  dlBtn.onclick = async () => {
    dlBtn.disabled = true;
    showUpdateDownloading(version, 0, 0, 0);
    status.textContent = '正在应用内下载新版本 v' + version + '…';
    try {
      const res = await desktop.downloadUpdate();
      if (res && !res.ok) {
        status.textContent = '下载更新失败：' + (res.message || '未知错误');
        showUpdateAvailable(version, cur);
      }
    } catch (e) {
      status.textContent = '下载更新失败：' + e.message;
      showUpdateAvailable(version, cur);
    }
  };

  const skipBtn = document.createElement('button');
  skipBtn.className = 'link';
  skipBtn.textContent = '暂不更新';
  skipBtn.onclick = () => {
    hideUpdatePanel();
    status.textContent = '已跳过本次更新，随时可再次点击「检查更新」。';
  };

  updateActions.appendChild(dlBtn);
  updateActions.appendChild(skipBtn);
  updatePanel.hidden = false;
}

function showUpdateDownloading(version, percent, transferred, total) {
  if (!updatePanel) return;
  const pct = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
  updateTitle.textContent = '⬇ 正在下载新版本' + (version ? ' v' + version : '') + '… ' + pct + '%';
  updateSub.textContent = total > 0
    ? ('已下载 ' + formatMB(transferred) + ' / ' + formatMB(total) + '，下载完成后可选择立即重启安装。')
    : '正在连接更新服务器并下载安装包…';
  updateBar.hidden = false;
  updateBarFill.style.width = pct + '%';
  updateActions.innerHTML = '';
  updatePanel.hidden = false;
}

function showUpdateDownloaded(version) {
  if (!updatePanel) return;
  updateTitle.textContent = '✅ 新版本 v' + version + ' 已下载完成';
  updateSub.textContent = '点击「立即重启并安装」马上完成升级，或选择退出应用时再自动安装。';
  updateBar.hidden = false;
  updateBarFill.style.width = '100%';
  updateActions.innerHTML = '';

  const installBtn = document.createElement('button');
  installBtn.id = 'installNowBtn';
  installBtn.className = 'link';
  installBtn.style.cssText = 'color:#e6c877;border-color:#c8a24b';
  installBtn.textContent = '🔄 立即重启并安装';
  installBtn.onclick = () => desktop.installUpdate();

  const laterBtn = document.createElement('button');
  laterBtn.className = 'link';
  laterBtn.textContent = '退出时再安装';
  laterBtn.onclick = () => {
    hideUpdatePanel();
    status.textContent = '新版本 v' + version + ' 已就绪，将在你退出应用时自动安装。';
  };

  updateActions.appendChild(installBtn);
  updateActions.appendChild(laterBtn);
  updatePanel.hidden = false;
}

document.getElementById('update').onclick = async () => {
  status.textContent = '正在检查新版本…';
  try {
    const result = await desktop.checkUpdate();
    if (!result.ok) {
      hideUpdatePanel();
      status.textContent = result.message || '当前无法检查更新';
    } else if (result.available && result.version) {
      status.textContent = '发现新版本 v' + result.version + '，请选择是否立即更新。';
      showUpdateAvailable(result.version, result.currentVersion);
    } else {
      hideUpdatePanel();
      const ver = result.currentVersion ? '（v' + result.currentVersion + '）' : '';
      status.textContent = '当前已是最新版本' + ver;
    }
  } catch (e) { status.textContent = '检查失败：' + e.message; }
};
desktop.onUpdate(state => {
  if (state.status === 'downloaded') {
    status.textContent = '新版本 v' + state.version + ' 已下载完成，可立即重启安装。';
    showUpdateDownloaded(state.version);
  } else if (state.status === 'downloading') {
    showUpdateDownloading(state.version, state.percent, state.transferred, state.total);
  } else if (state.status === 'available') {
    status.textContent = '发现新版本 v' + state.version + '，请选择是否立即更新。';
    showUpdateAvailable(state.version, state.currentVersion);
  } else if (state.status === 'error') {
    status.textContent = '更新检查或下载失败：' + (state.message || '可稍后再试');
  }
});
