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
