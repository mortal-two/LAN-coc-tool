const status = document.getElementById('status');
const desktop = window.cocDesktop;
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
      empty.textContent = '暂未加载插件。点击右上角「+ 加载本地插件目录」选择包含 plugin.json 的扩展目录（例如 COC-FORGE）。';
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
document.getElementById('update').onclick = async () => {
  status.textContent = '正在检查 GitHub Releases…';
  try {
    const result = await desktop.checkUpdate();
    status.textContent = result.ok ? (result.version ? '发现新版本 ' + result.version : '当前已是最新版本') : result.message;
  } catch (e) { status.textContent = '检查失败：' + e.message; }
};
desktop.onUpdate(state => {
  if (state.status === 'downloaded') {
    status.textContent = '新版本 ' + state.version + ' 已下载，退出应用时安装。';
    if (!document.getElementById('installNowBtn')) {
      const button = document.createElement('button');
      button.id = 'installNowBtn';
      button.className = 'link';
      button.textContent = '立即重启并安装';
      button.onclick = () => desktop.installUpdate();
      document.querySelector('footer').appendChild(button);
    }
  } else if (state.status === 'available') status.textContent = '发现新版本 ' + state.version + '，正在下载…';
  else if (state.status === 'error') status.textContent = '更新检查失败，可稍后再试。';
});
