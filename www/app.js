// ============ MediaStream 播放器核心 ============
(function () {
  const video = document.getElementById('video');
  const overlay = document.getElementById('player-overlay');
  const btnPlay = document.getElementById('btn-play');
  const btnFull = document.getElementById('btn-full');
  const btnBack = document.getElementById('btn-back');
  const btnFwd = document.getElementById('btn-fwd');
  const btnCC = document.getElementById('btn-cc');
  const rateChip = document.getElementById('rate-chip');
  const seek = document.getElementById('seek');
  const seekFill = document.getElementById('seek-fill');
  const seekThumb = document.getElementById('seek-thumb');
  const timeCur = document.getElementById('time-cur');
  const timeDur = document.getElementById('time-dur');
  const nowTitle = document.getElementById('now-title');
  const nowSub = document.getElementById('now-sub');
  const subtitleText = document.getElementById('subtitle-text');
  const toast = document.getElementById('toast');

  let playlist = JSON.parse(localStorage.getItem('ms_playlist') || '[]');
  let currentIndex = -1;
  let subtitles = [];       // [{start, end, text}]
  let transMode = localStorage.getItem('ms_trans') || 'zh'; // off | zh | dual
  let ccOn = true;

  // ---------- 工具 ----------
  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toast.classList.remove('show'), 2000);
  }
  function fmtTime(s) {
    if (!isFinite(s) || s < 0) s = 0;
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = Math.floor(s % 60);
    const mm = String(m).padStart(2, '0'), ss = String(sec).padStart(2, '0');
    return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
  }

  // ---------- 播放列表渲染 ----------
  function renderPlaylist() {
    const el = document.getElementById('playlist');
    if (!playlist.length) {
      el.innerHTML = `<div class="empty">${t('now_sub')}</div>`;
      return;
    }
    el.innerHTML = playlist.map((p, i) => `
      <div class="item ${i === currentIndex ? 'active' : ''}" data-i="${i}">
        <div class="thumb">${p.type === 'video' ? '🎬' : '🎵'}</div>
        <div class="meta">
          <div class="t">${escapeHtml(p.name)}</div>
          <div class="s">${p.type === 'video' ? '视频' : '音频'} · ${escapeHtml(p.src)}</div>
        </div>
      </div>
    `).join('');
    el.querySelectorAll('.item').forEach(item => {
      item.addEventListener('click', () => playIndex(Number(item.dataset.i)));
    });
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }
  function addToPlaylist(name, src, type) {
    playlist.push({ name, src, type });
    localStorage.setItem('ms_playlist', JSON.stringify(playlist));
    renderPlaylist();
  }

  // ---------- 播放 ----------
  function playIndex(i) {
    if (i < 0 || i >= playlist.length) return;
    currentIndex = i;
    const p = playlist[i];
    video.src = p.src;
    nowTitle.textContent = p.name;
    nowSub.textContent = p.type === 'video' ? '视频' : '音频';
    video.play().catch(() => showToast(t('toast_url_invalid')));
    renderPlaylist();
  }
  function loadUrl(url, name) {
    const type = /\.(mp3|m4a|aac|flac|wav|ogg)$/i.test(url) ? 'audio' : 'video';
    addToPlaylist(name || url, url, type);
    playIndex(playlist.length - 1);
  }

  // ---------- 文件选择 ----------
  const fileInput = document.getElementById('file-input');
  document.getElementById('btn-open-file').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    for (const f of fileInput.files) {
      const url = URL.createObjectURL(f);
      const type = f.type.startsWith('audio') ? 'audio' : 'video';
      addToPlaylist(f.name, url, type);
    }
    if (fileInput.files.length) playIndex(playlist.length - fileInput.files.length);
    fileInput.value = '';
  });

  // ---------- URL 播放 ----------
  document.getElementById('btn-open-url').addEventListener('click', () => {
    const url = document.getElementById('input-url').value.trim();
    if (!url) { showToast(t('toast_no_video')); return; }
    loadUrl(url);
    document.getElementById('input-url').value = '';
  });

  // ---------- 控制 ----------
  function togglePlay() {
    if (!video.src) { showToast(t('toast_no_video')); return; }
    if (video.paused) video.play(); else video.pause();
  }
  btnPlay.addEventListener('click', togglePlay);
  document.getElementById('tap-zone').addEventListener('click', () => {
    overlay.classList.toggle('hidden');
  });

  video.addEventListener('play', () => btnPlay.textContent = '⏸');
  video.addEventListener('pause', () => btnPlay.textContent = '▶');
  video.addEventListener('timeupdate', () => {
    if (!video.duration) return;
    const pct = (video.currentTime / video.duration) * 100;
    seekFill.style.width = pct + '%';
    seekThumb.style.left = pct + '%';
    timeCur.textContent = fmtTime(video.currentTime);
    updateSubtitle(video.currentTime);
  });
  video.addEventListener('loadedmetadata', () => {
    timeDur.textContent = fmtTime(video.duration);
  });

  // 进度条拖拽
  let seeking = false;
  function seekFromEvent(e) {
    const rect = seek.getBoundingClientRect();
    let x = (e.touches ? e.touches[0].clientX : e.clientX) - rect.left;
    x = Math.max(0, Math.min(rect.width, x));
    return x / rect.width;
  }
  seek.addEventListener('pointerdown', e => { seeking = true; seek.setPointerCapture(e.pointerId); });
  seek.addEventListener('pointermove', e => {
    if (!seeking || !video.duration) return;
    const r = seekFromEvent(e);
    seekFill.style.width = (r * 100) + '%';
    seekThumb.style.left = (r * 100) + '%';
  });
  seek.addEventListener('pointerup', e => {
    if (!seeking) return;
    seeking = false;
    if (video.duration) video.currentTime = seekFromEvent(e) * video.duration;
  });

  btnBack.addEventListener('click', () => { video.currentTime = Math.max(0, video.currentTime - 10); });
  btnFwd.addEventListener('click', () => { video.currentTime = video.currentTime + 10; });
  btnFull.addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.getElementById('player-wrap').requestFullscreen().catch(() => {});
  });

  // 倍速
  const rates = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0];
  let rateIdx = 2;
  rateChip.addEventListener('click', () => {
    rateIdx = (rateIdx + 1) % rates.length;
    video.playbackRate = rates[rateIdx];
    rateChip.textContent = rates[rateIdx] + 'x';
  });

  // 字幕开关
  btnCC.addEventListener('click', () => {
    ccOn = !ccOn;
    btnCC.style.opacity = ccOn ? '1' : '.4';
    if (!ccOn) subtitleText.textContent = '';
  });

  // ---------- 手势（播放器上双击/滑动） ----------
  const wrap = document.getElementById('player-wrap');
  let touchStartX = 0, touchStartY = 0, touchStartTime = 0, touchStartVol = 1;
  wrap.addEventListener('touchstart', e => {
    if (e.touches.length !== 1) return;
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
    touchStartTime = Date.now();
    touchStartVol = video.volume;
  }, { passive: true });
  wrap.addEventListener('touchend', e => {
    if (e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    const dt = Date.now() - touchStartTime;
    // 双击快进/快退
    if (dt < 300 && Math.abs(dx) < 20 && Math.abs(dy) < 20) {
      const half = wrap.getBoundingClientRect().width / 2;
      const cx = e.changedTouches[0].clientX - wrap.getBoundingClientRect().left;
      video.currentTime += (cx < half ? -10 : 10);
      return;
    }
  });

  // ---------- 字幕解析 ----------
  function parseSrt(text) {
    const blocks = text.replace(/\r/g, '').split(/\n\s*\n/);
    const subs = [];
    const timeRe = /(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})/;
    for (const b of blocks) {
      const m = b.match(timeRe);
      if (!m) continue;
      const lines = b.split('\n').slice(1);
      const text = lines.join(' ').replace(/<[^>]+>/g, '').trim();
      if (!text) continue;
      subs.push({ start: toSec(m[1]), end: toSec(m[2]), text });
    }
    return subs;
  }
  function parseVtt(text) {
    const lines = text.replace(/\r/g, '').split('\n');
    const subs = [];
    const timeRe = /(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})/;
    let cur = null;
    for (const line of lines) {
      const m = line.match(timeRe);
      if (m) { cur = { start: toSec(m[1]), end: toSec(m[2]), text: '' }; subs.push(cur); }
      else if (cur && line.trim() && !line.startsWith('WEBVTT') && !line.startsWith('NOTE') && !/^\d+$/.test(line.trim())) {
        cur.text += (cur.text ? ' ' : '') + line.replace(/<[^>]+>/g, '').trim();
      }
    }
    return subs.filter(s => s.text);
  }
  function toSec(t) {
    const parts = t.replace(',', '.').split(':');
    return (+parts[0]) * 3600 + (+parts[1]) * 60 + (+parts[2]);
  }
  function loadSubtitle(raw) {
    let subs;
    if (/WEBVTT/i.test(raw)) subs = parseVtt(raw);
    else subs = parseSrt(raw);
    if (!subs.length) { showToast(t('toast_sub_none')); return false; }
    subtitles = subs;
    showToast(t('toast_sub_loaded') + ` (${subs.length})`);
    return true;
  }
  function updateSubtitle(ct) {
    if (!ccOn || !subtitles.length) { subtitleText.textContent = ''; return; }
    const cur = subtitles.find(s => ct >= s.start && ct <= s.end);
    if (!cur) { subtitleText.textContent = ''; return; }
    const zh = translateText(cur.text);
    if (transMode === 'off') subtitleText.textContent = cur.text;
    else if (transMode === 'zh') subtitleText.textContent = zh;
    else subtitleText.textContent = cur.text + (zh && zh !== cur.text ? '\n' + zh : '');
  }

  // ---------- 翻译（本地词典 + 兜底） ----------
  const DICT = {
    'hello': '你好', 'hi': '你好', 'welcome': '欢迎', 'the': '', 'a': '', 'an': '', 'of': '的', 'and': '和',
    'to': '到', 'in': '在', 'is': '是', 'are': '是', 'you': '你', 'i': '我', 'we': '我们', 'they': '他们',
    'this': '这', 'that': '那', 'it': '它', 'not': '不', 'no': '不', 'yes': '是', 'my': '我的',
    'your': '你的', 'thank': '谢谢', 'thanks': '谢谢', 'good': '好', 'great': '很棒', 'love': '爱',
    'time': '时间', 'world': '世界', 'people': '人们', 'day': '天', 'night': '夜晚', 'morning': '早上',
    'friend': '朋友', 'water': '水', 'fire': '火', 'music': '音乐', 'song': '歌', 'play': '播放',
    'stop': '停止', 'start': '开始', 'go': '走', 'come': '来', 'here': '这里', 'there': '那里',
    'what': '什么', 'why': '为什么', 'how': '如何', 'who': '谁', 'when': '何时', 'where': '哪里',
    'look': '看', 'see': '看见', 'listen': '听', 'speak': '说', 'know': '知道', 'think': '想',
    'big': '大', 'small': '小', 'long': '长', 'short': '短', 'old': '老', 'new': '新',
    'want': '想要', 'need': '需要', 'can': '能', 'will': '将要', 'do': '做', 'make': '制作',
    'please': '请', 'sorry': '抱歉', 'happy': '快乐', 'sad': '悲伤', 'beautiful': '美丽', 'never': '从不',
    'always': '总是', 'now': '现在', 'then': '然后', 'again': '再次', 'today': '今天', 'tomorrow': '明天',
    'because': '因为', 'but': '但是', 'or': '或者', 'so': '所以', 'if': '如果', 'all': '所有',
    'one': '一', 'two': '二', 'three': '三', 'first': '第一', 'man': '男人', 'woman': '女人',
    'child': '孩子', 'home': '家', 'place': '地方', 'way': '路', 'life': '生活', 'death': '死亡',
    'run': '跑', 'walk': '走', 'sleep': '睡觉', 'eat': '吃', 'drink': '喝', 'open': '打开',
    'close': '关闭', 'up': '上', 'down': '下', 'left': '左', 'right': '右', 'on': '在…上', 'for': '为了',
    'with': '与', 'from': '从', 'about': '关于', 'like': '喜欢', 'really': '真的', 'very': '非常',
  };
  function translateText(text) {
    if (!text) return text;
    // 已含中文则不翻译
    if (/[\u4e00-\u9fff]/.test(text)) return text;
    const words = text.replace(/[^a-zA-Z0-9' ]/g, ' ').split(/\s+/).filter(Boolean);
    const out = words.map(w => {
      const low = w.toLowerCase();
      return DICT[low] || DICT[low.replace(/['s]$/,'')] || '';
    }).filter(Boolean);
    return out.join('');
  }

  // ---------- 搜索（archive.org） ----------
  async function searchArchive(query) {
    const url = 'https://archive.org/advancedsearch.php?q=' + encodeURIComponent(query) +
      '+AND+mediatype%3A%28movies%29&fl[]=identifier&fl[]=title&fl[]=mediatype&rows=20&page=1&output=json';
    const res = await fetch(url);
    const data = await res.json();
    return (data.response.docs || []).map(d => ({
      id: d.identifier, title: d.title, type: 'video'
    }));
  }

  document.getElementById('btn-search').addEventListener('click', async () => {
    const q = document.getElementById('input-search').value.trim();
    if (!q) return;
    const box = document.getElementById('search-results');
    box.innerHTML = `<div class="empty">${t('toast_searching')}</div>`;
    try {
      const results = await searchArchive(q);
      if (!results.length) { box.innerHTML = `<div class="empty">${t('toast_search_empty')}</div>`; return; }
      box.innerHTML = results.map(r => `
        <div class="item">
          <div class="thumb">🎬</div>
          <div class="meta">
            <div class="t">${escapeHtml(r.title)}</div>
            <div class="s">${escapeHtml(r.id)}</div>
          </div>
        </div>
      `).join('');
      box.querySelectorAll('.item').forEach((item, i) => {
        item.addEventListener('click', async () => {
          const id = results[i].id;
          showToast('加载中…');
          const mp4 = await findMp4(id);
          if (mp4) { loadUrl(mp4, results[i].title); switchTab('player'); }
          else showToast(t('toast_url_invalid'));
        });
      });
    } catch (e) {
      box.innerHTML = `<div class="empty">${t('toast_search_empty')}</div>`;
    }
  });

  async function findMp4(identifier) {
    try {
      const meta = await fetch(`https://archive.org/metadata/${identifier}`).then(r => r.json());
      const files = meta.files || [];
      const mp4 = files.filter(f => /\.(mp4)$/i.test(f.name))
        .sort((a, b) => (b.size || 0) - (a.size || 0))[0];
      if (mp4) return `https://archive.org/download/${identifier}/${encodeURIComponent(mp4.name)}`;
      return null;
    } catch (e) { return null; }
  }

  // ---------- 字幕加载 ----------
  document.getElementById('btn-load-sub').addEventListener('click', async () => {
    const url = document.getElementById('input-sub-url').value.trim();
    const text = document.getElementById('input-sub-text').value.trim();
    if (url) {
      try {
        const raw = await fetch(url).then(r => r.text());
        loadSubtitle(raw);
      } catch (e) { showToast(t('toast_url_invalid')); }
    } else if (text) {
      loadSubtitle(text);
    } else {
      showToast(t('toast_sub_none'));
    }
  });

  // ---------- 翻译设置 ----------
  function setTransMode(mode) {
    transMode = mode;
    localStorage.setItem('ms_trans', mode);
    document.getElementById('chip-trans-off').classList.toggle('on', mode === 'off');
    document.getElementById('chip-trans-zh').classList.toggle('on', mode === 'zh');
    document.getElementById('chip-trans-dual').classList.toggle('on', mode === 'dual');
  }
  document.getElementById('chip-trans-off').addEventListener('click', () => setTransMode('off'));
  document.getElementById('chip-trans-zh').addEventListener('click', () => setTransMode('zh'));
  document.getElementById('chip-trans-dual').addEventListener('click', () => setTransMode('dual'));
  setTransMode(transMode);

  // ---------- 标签页 ----------
  const tabs = document.querySelectorAll('.tab');
  const views = { player: 'view-player', search: 'view-search', subtitle: 'view-subtitle' };
  function switchTab(name) {
    tabs.forEach(t => t.classList.toggle('active', t.dataset.view === name));
    Object.entries(views).forEach(([k, id]) => {
      document.getElementById(id).style.display = k === name ? 'block' : 'none';
    });
  }
  tabs.forEach(t => t.addEventListener('click', () => switchTab(t.dataset.view)));

  // ---------- 语言切换 ----------
  document.getElementById('btn-lang').addEventListener('click', () => {
    LANG = LANG === 'zh' ? 'en' : 'zh';
    localStorage.setItem('ms_lang', LANG);
    location.reload();
  });

  // ---------- 初始化 ----------
  function applyI18n() {
    document.querySelectorAll('.tab').forEach(el => {
      el.textContent = t({ player: 'tab_player', search: 'tab_search', subtitle: 'tab_subtitle' }[el.dataset.view]);
    });
    const idMap = {
      'now-title': 'now_title', 'now-sub': 'now_sub',
      'btn-open-file': 'open_file', 'btn-open-url': 'play_url',
      'btn-search': 'search_btn', 'btn-load-sub': 'load_sub',
      'chip-trans-off': 'trans_off', 'chip-trans-zh': 'trans_zh', 'chip-trans-dual': 'trans_dual',
    };
    Object.keys(idMap).forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = t(idMap[id]);
    });
    const titleMap = {
      '打开资源': 'open_res', '播放列表': 'playlist', '搜索开放媒体资源': 'search_title',
      '字幕': 'sub_title', '翻译设置': 'trans_title',
      '同声翻译（把外文字幕实时译成中文）': 'trans_label',
    };
    document.querySelectorAll('.card-title, .field-label').forEach(el => {
      const key = titleMap[el.textContent.trim()];
      if (key) el.textContent = t(key);
    });
    document.getElementById('input-url').placeholder = t('url_ph');
    document.getElementById('input-search').placeholder = t('search_ph');
    document.getElementById('input-sub-url').placeholder = t('sub_url_ph');
    document.getElementById('input-sub-text').placeholder = t('sub_text_ph');
  }
  applyI18n();
  renderPlaylist();
})();
