const desktop = window.cocDesktop;
const verPill = document.getElementById('verPill');
const tocList = document.getElementById('tocList');
const contentEl = document.getElementById('content');
const searchInput = document.getElementById('searchInput');
const searchCount = document.getElementById('searchCount');
const openTxtBtn = document.getElementById('openTxtBtn');
const toastEl = document.getElementById('toast');

let parsedDoc = { title: '跑团助手 · 完整使用说明', chapters: [] };
let toastTimer = null;

function showToast(msg) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatInline(text, query) {
  let html = escapeHtml(text);
  // Highlight URLs, paths, and code-like tokens
  html = html.replace(/(https?:\/\/[^\s)）]+|server\/[A-Za-z0-9_.-]+|plugins(?:-data\/|\.json)|coc_(?:kp|pl|ob)_|plugin\.json|\/[a-z]+(?:\/[^\s)）]*)?)/g, '<code class="hl-code">$1</code>');
  // Highlight Chinese corner-bracket labels 「...」
  html = html.replace(/(「[^」]{1,40}」)/g, '<span class="hl-quote">$1</span>');

  const q = String(query || '').trim();
  if (q) {
    const escapedQ = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(${escapedQ})`, 'gi');
    // Only highlight text outside HTML tags
    html = html.replace(/(<[^>]+>)|([^<]+)/g, (m, tag, txt) => {
      if (tag) return tag;
      return txt.replace(re, '<mark class="hit">$1</mark>');
    });
  }
  return html;
}

function parseHelpText(rawText) {
  const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
  let title = '跑团助手 · 完整使用说明';
  const chapters = [];
  let curChap = null;
  let curSub = null;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (/^={4,}$/.test(trimmed)) continue;

    if (!curChap && !/^[一二三四五六七八九十]+、/.test(trimmed)) {
      title = trimmed;
      continue;
    }

    if (/^[一二三四五六七八九十]+、/.test(trimmed)) {
      curChap = { id: 'chap_' + (chapters.length + 1), title: trimmed, blocks: [] };
      chapters.push(curChap);
      curSub = null;
      continue;
    }

    if (!curChap) {
      curChap = { id: 'chap_1', title: '使用说明', blocks: [] };
      chapters.push(curChap);
    }

    if (/^\d+\)\s*/.test(trimmed)) {
      curSub = { type: 'sub', title: trimmed, items: [] };
      curChap.blocks.push(curSub);
      continue;
    }

    const bulletMatch = trimmed.match(/^[-•·]\s*(.+)$/);
    if (bulletMatch) {
      const itemText = bulletMatch[1];
      if (curSub) {
        curSub.items.push(itemText);
      } else {
        const last = curChap.blocks[curChap.blocks.length - 1];
        if (last && last.type === 'list') last.items.push(itemText);
        else curChap.blocks.push({ type: 'list', items: [itemText] });
      }
      continue;
    }

    if (curSub) {
      curSub.items.push(trimmed);
    } else {
      curChap.blocks.push({ type: 'text', text: trimmed });
    }
  }

  return { title, chapters };
}

function renderManual(query) {
  const q = String(query || '').trim().toLowerCase();
  tocList.innerHTML = '';
  contentEl.innerHTML = '';

  const hero = document.createElement('div');
  hero.className = 'hero';
  hero.innerHTML = `<h2>🕯 ${escapeHtml(parsedDoc.title)}</h2><p>点击左侧目录快速定位章节，或使用右上角搜索框按关键词检索功能与联机步骤。</p>`;
  contentEl.appendChild(hero);

  let visibleChapters = 0;
  let totalHits = 0;

  parsedDoc.chapters.forEach((chap, idx) => {
    const chapAllText = [
      chap.title,
      ...chap.blocks.map(b => b.type === 'sub' ? [b.title, ...b.items].join('\n') : b.type === 'list' ? b.items.join('\n') : b.text)
    ].join('\n');

    if (q && !chapAllText.toLowerCase().includes(q)) return;

    visibleChapters++;
    const tocBtn = document.createElement('button');
    tocBtn.className = 'toc-item' + (visibleChapters === 1 ? ' active' : '');
    tocBtn.dataset.target = chap.id;
    tocBtn.textContent = chap.title;
    tocBtn.onclick = () => {
      const el = document.getElementById(chap.id);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      tocList.querySelectorAll('.toc-item').forEach(b => b.classList.toggle('active', b === tocBtn));
    };
    tocList.appendChild(tocBtn);

    const sec = document.createElement('section');
    sec.className = 'chap';
    sec.id = chap.id;
    sec.innerHTML = `<h3>${formatInline(chap.title, query)}</h3>`;

    chap.blocks.forEach(block => {
      if (block.type === 'sub') {
        const div = document.createElement('div');
        div.className = 'sub-block';
        let inner = `<div class="sub-title">${formatInline(block.title, query)}</div>`;
        if (block.items.length) {
          inner += '<ul class="bullet-list">' + block.items.map(it => `<li>${formatInline(it, query)}</li>`).join('') + '</ul>';
        }
        div.innerHTML = inner;
        sec.appendChild(div);
      } else if (block.type === 'list') {
        const ul = document.createElement('ul');
        ul.className = 'bullet-list';
        ul.innerHTML = block.items.map(it => `<li>${formatInline(it, query)}</li>`).join('');
        sec.appendChild(ul);
      } else {
        const p = document.createElement('p');
        p.className = 'plain-line';
        p.innerHTML = formatInline(block.text, query);
        sec.appendChild(p);
      }
    });

    if (q) {
      totalHits += sec.querySelectorAll('mark.hit').length;
    }
    contentEl.appendChild(sec);
  });

  if (!visibleChapters) {
    const empty = document.createElement('div');
    empty.className = 'empty-msg';
    empty.textContent = `未找到包含「${query}」的说明内容，请换个关键词试试。`;
    contentEl.appendChild(empty);
  }

  searchCount.textContent = q ? (totalHits ? `${totalHits} 处命中` : '0 处命中') : '';
}

contentEl.addEventListener('scroll', () => {
  const sections = contentEl.querySelectorAll('section.chap');
  let activeId = '';
  const top = contentEl.scrollTop + 48;
  sections.forEach(sec => {
    if (sec.offsetTop <= top) activeId = sec.id;
  });
  if (activeId) {
    tocList.querySelectorAll('.toc-item').forEach(b => b.classList.toggle('active', b.dataset.target === activeId));
  }
});

searchInput.addEventListener('input', () => renderManual(searchInput.value));

if (openTxtBtn) {
  openTxtBtn.onclick = async () => {
    try {
      await desktop.openHelpExternal();
      showToast('已用系统默认程序打开原始说明文件');
    } catch (e) {
      showToast('打开失败：' + (e && e.message ? e.message : e));
    }
  };
}

(async () => {
  if (verPill && desktop && desktop.version) {
    verPill.textContent = 'v' + desktop.version;
  }
  try {
    const res = await desktop.readHelp();
    if (!res || !res.ok || !res.content) {
      throw new Error((res && res.error) || '说明内容为空');
    }
    parsedDoc = parseHelpText(res.content);
    renderManual('');
  } catch (e) {
    contentEl.innerHTML = `<div class="empty-msg">使用说明加载失败：${escapeHtml(e && e.message ? e.message : e)}</div>`;
  }
})();
