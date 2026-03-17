const STORAGE_KEY = 'emotion-beach-v1';
const SHARE_HASH_KEY = 's';
const SHARE_VERSION = 1;

const DEFAULT_NEGATIVE_SHELLS = [
  { id: 'n1', emotion: '焦虑', text: '总觉得还有很多事情没做完。', x: 18, y: 72, rotate: -12, cleaned: false },
  { id: 'n2', emotion: '疲惫', text: '今天真的有点撑不住了。', x: 34, y: 79, rotate: 8, cleaned: false },
  { id: 'n3', emotion: '委屈', text: '有些话没说出口，只能留在心里。', x: 56, y: 74, rotate: -6, cleaned: false },
  { id: 'n4', emotion: '烦躁', text: '今天的情绪像沙粒一样磨人。', x: 76, y: 80, rotate: 10, cleaned: false }
];

const TAG_COLOR_MAP = {
  '开心': 'linear-gradient(135deg, #ffd39f, #ffbca7)',
  '平静': 'linear-gradient(135deg, #e9f4f4, #b7dce6)',
  '感动': 'linear-gradient(135deg, #ffdbe8, #f4b7cb)',
  '期待': 'linear-gradient(135deg, #f6e6b5, #e8bf77)',
  '放松': 'linear-gradient(135deg, #d8eff1, #93cfdd)',
  '被爱': 'linear-gradient(135deg, #ffe3ec, #f8c4d4)'
};

const ENCOURAGE_TEXTS = [
  '有些坏情绪，不必一直停在岸上。',
  '海滩变干净了一点，心也松了一点。',
  '你的好心情，值得被温柔保存。',
  '这片海滩，因为你多了一点光。'
];

let state = {
  stats: {
    cleanCount: 0,
    positiveCount: 0,
    cleanlinessScore: 60,
    beautyScore: 40
  },
  negativeShells: [],
  positiveShells: []
};

let currentNegativeShellId = null;
let selectedTag = '开心';
let isSharedView = false;

const shellLayer = document.getElementById('shellLayer');
const negativeModal = document.getElementById('negativeModal');
const positiveModal = document.getElementById('positiveModal');
const shareModal = document.getElementById('shareModal');
const toast = document.getElementById('toast');
const encourageText = document.getElementById('encourageText');
const positiveInput = document.getElementById('positiveInput');
const shareLinkInput = document.getElementById('shareLinkInput');

function getHashParams() {
  const hash = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : window.location.hash;
  return new URLSearchParams(hash);
}

function setHashParams(params) {
  const nextHash = params.toString();
  window.location.hash = nextHash ? `#${nextHash}` : '';
}

function base64UrlEncodeUtf8(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecodeUtf8(base64Url) {
  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function toShareState(currentState) {
  return {
    v: SHARE_VERSION,
    stats: currentState.stats,
    positiveShells: currentState.positiveShells,
    negativeShells: currentState.negativeShells.map(shell => ({
      id: shell.id,
      emotion: shell.emotion,
      text: shell.text,
      x: shell.x,
      y: shell.y,
      rotate: shell.rotate,
      cleaned: shell.cleaned
    }))
  };
}

function fromShareState(shareState) {
  if (!shareState || shareState.v !== SHARE_VERSION) return null;
  const next = {
    stats: shareState.stats,
    positiveShells: Array.isArray(shareState.positiveShells) ? shareState.positiveShells : [],
    negativeShells: Array.isArray(shareState.negativeShells) ? shareState.negativeShells : []
  };

  // Ensure shape compatibility with local state.
  next.negativeShells = next.negativeShells.map(shell => ({
    cleaned: false,
    rotate: 0,
    x: 50,
    y: 75,
    text: '',
    ...shell
  }));
  return next;
}

function buildShareUrl() {
  const shareState = toShareState(state);
  const json = JSON.stringify(shareState);
  const encoded = base64UrlEncodeUtf8(json);

  // A basic size guard so the demo doesn't create unusable links.
  if (encoded.length > 1800) {
    throw new Error('Share payload too large');
  }

  const url = new URL(window.location.href);
  const params = getHashParams();
  params.set(SHARE_HASH_KEY, encoded);
  url.hash = params.toString();
  return url.toString();
}

function tryLoadSharedStateFromUrl() {
  const params = getHashParams();
  const encoded = params.get(SHARE_HASH_KEY);
  if (!encoded) return null;
  try {
    const json = base64UrlDecodeUtf8(encoded);
    const shareState = JSON.parse(json);
    return fromShareState(shareState);
  } catch (error) {
    return null;
  }
}

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    resetState(false);
    return;
  }

  try {
    state = JSON.parse(raw);
  } catch (error) {
    resetState(false);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function resetState(showMessage = true) {
  state = {
    stats: {
      cleanCount: 0,
      positiveCount: 0,
      cleanlinessScore: 60,
      beautyScore: 40
    },
    negativeShells: DEFAULT_NEGATIVE_SHELLS.map(item => ({ ...item })),
    positiveShells: [
      {
        id: 'p-init-1',
        tag: '平静',
        text: '今天吹到了很舒服的海风。',
        x: 24,
        y: 66,
        rotate: -8,
        color: TAG_COLOR_MAP['平静']
      },
      {
        id: 'p-init-2',
        tag: '感动',
        text: '路上有人给我让了一个很温柔的位置。',
        x: 68,
        y: 69,
        rotate: 9,
        color: TAG_COLOR_MAP['感动']
      }
    ]
  };
  saveState();
  render();
  if (showMessage) showToast('海滩已经恢复到初始状态。');
}

function clamp(num, min, max) {
  return Math.max(min, Math.min(max, num));
}
function render() {
  renderShells();
  renderStats();
}

function renderShells() {
  shellLayer.innerHTML = '';

  state.negativeShells.forEach(shell => {
    if (shell.cleaned) return;
    const shellEl = createShellElement({ ...shell, type: 'negative' });
    shellEl.addEventListener('click', () => openNegativeModal(shell.id));
    shellLayer.appendChild(shellEl);
  });
  state.positiveShells.forEach(shell => {
    const shellEl = createShellElement({ ...shell, type: 'positive' });
    shellLayer.appendChild(shellEl);
  });
}

function createShellElement(shell) {
  const el = document.createElement('div');
  el.className = `shell ${shell.type}`;
  el.style.left = `${shell.x}%`;
  el.style.top = `${shell.y}%`;
  el.style.setProperty('--rotate', `${shell.rotate || 0}deg`);

  if (shell.type === 'positive' && shell.color) {
    el.style.setProperty('--shell-color', shell.color);
  }

  const label = document.createElement('div');
  label.className = 'shell-label';
  label.textContent = shell.type === 'negative' ? shell.emotion : `${shell.tag} · ${shell.text}`;
  el.appendChild(label);

  return el;
}

function renderStats() {
  const { cleanCount, positiveCount, cleanlinessScore, beautyScore } = state.stats;
  document.getElementById('cleanCountText').textContent = cleanCount;
  document.getElementById('positiveCountText').textContent = positiveCount;
  document.getElementById('cleanlinessText').textContent = `${cleanlinessScore}%`;
  document.getElementById('beautyText').textContent = `${beautyScore}%`;
  document.getElementById('cleanlinessBar').style.width = `${cleanlinessScore}%`;
  document.getElementById('beautyBar').style.width = `${beautyScore}%`;
}

function openModal(modal) {
  modal.classList.remove('hidden');
}

function closeModal(modal) {
  modal.classList.add('hidden');
}

function openNegativeModal(shellId) {
  currentNegativeShellId = shellId;
  const shell = state.negativeShells.find(item => item.id === shellId);
  if (!shell) return;

  document.getElementById('negativeEmotionTitle').textContent = shell.emotion;
  document.getElementById('negativeEmotionBody').textContent = shell.text;
  openModal(negativeModal);
}

function cleanCurrentShell() {
  const shell = state.negativeShells.find(item => item.id === currentNegativeShellId);
  if (!shell) return;

  shell.cleaned = true;
  state.stats.cleanCount += 1;
  state.stats.cleanlinessScore = clamp(state.stats.cleanlinessScore + 5, 0, 100);
  saveState();
  render();
  closeModal(negativeModal);
  updateEncourageText(`你轻轻拾起了一枚${shell.emotion}。`);
  showToast('海滩变干净了一点。');
}

function openPositiveModal() {
  positiveInput.value = '';
  selectedTag = '开心';
  updateTagButtons();
  openModal(positiveModal);
}
function updateTagButtons() {
  document.querySelectorAll('.tag-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tag === selectedTag);
  });
}

function createPositiveShell() {
  const text = positiveInput.value.trim();
  if (!text) {
    showToast('先写下一句好心情吧。');
    return;
  }

  const newShell = {
    id: `p-${Date.now()}`,
    tag: selectedTag,
    text,
    x: randomBetween(12, 82),
    y: randomBetween(64, 83),
    rotate: randomBetween(-14, 14),
    color: TAG_COLOR_MAP[selectedTag] || TAG_COLOR_MAP['开心']
  };

  state.positiveShells.push(newShell);
  state.stats.positiveCount += 1;
  state.stats.beautyScore = clamp(state.stats.beautyScore + 8, 0, 100);
  saveState();
  render();
  closeModal(positiveModal);
  updateEncourageText('你的好心情被潮水保存了下来。');
  showToast('生成了一枚完整贝壳。');
}

function randomBetween(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function updateEncourageText(text) {
  encourageText.textContent = text || ENCOURAGE_TEXTS[Math.floor(Math.random() * ENCOURAGE_TEXTS.length)];
}

let toastTimer = null;
function showToast(text) {
  toast.textContent = text;
  toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.add('hidden');
  }, 2200);
}

function openShareModal() {
  document.getElementById('shareCleanCount').textContent = state.stats.cleanCount;
  document.getElementById('sharePositiveCount').textContent = state.stats.positiveCount;
  document.getElementById('shareCleanliness').textContent = `${state.stats.cleanlinessScore}%`;
  document.getElementById('shareBeauty').textContent = `${state.stats.beautyScore}%`;

  try {
    shareLinkInput.value = buildShareUrl();
  } catch (error) {
    shareLinkInput.value = '';
    showToast('海滩内容有点多，链接生成失败了。');
  }
  openModal(shareModal);
}

async function copyShareLink() {
  const link = shareLinkInput.value.trim();
  if (!link) {
    showToast('没有可复制的链接。');
    return;
  }

  try {
    await navigator.clipboard.writeText(link);
    showToast('分享链接已复制。');
  } catch (error) {
    try {
      shareLinkInput.focus();
      shareLinkInput.select();
    } catch (_) {
      // ignore
    }
    showToast('复制失败：已选中链接，按 Cmd/Ctrl+C 复制。');
  }
}

async function copySummary() {
  const text = `我在「情绪海滩」里清理了 ${state.stats.cleanCount} 枚坏情绪贝壳，留下了 ${state.stats.positiveCount} 枚完整贝壳。现在海滩整洁度 ${state.stats.cleanlinessScore}%，美丽值 ${state.stats.beautyScore}%。`;
  try {
    await navigator.clipboard.writeText(text);
    showToast('总结文案已复制，可以直接分享。');
  } catch (error) {
    window.prompt('复制下面的总结文案：', text);
  }
}

function bindEvents() {
  document.getElementById('confirmCleanBtn').addEventListener('click', cleanCurrentShell);
  document.getElementById('openPositiveModalBtn').addEventListener('click', openPositiveModal);
  document.getElementById('createPositiveBtn').addEventListener('click', createPositiveShell);
  document.getElementById('shareBtn').addEventListener('click', openShareModal);
  document.getElementById('copySummaryBtn').addEventListener('click', copySummary);
  document.getElementById('copyLinkBtn').addEventListener('click', copyShareLink);
  document.getElementById('resetBtn').addEventListener('click', () => {
    resetState(true);
  });

  document.querySelectorAll('[data-close]').forEach(el => {
    el.addEventListener('click', () => {
      const modalId = el.dataset.close;
      closeModal(document.getElementById(modalId));
    });
  });

  document.querySelectorAll('.tag-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedTag = btn.dataset.tag;
      updateTagButtons();
    });
  });
}

function init() {
  const shared = tryLoadSharedStateFromUrl();
  if (shared) {
    isSharedView = true;
    state = shared;
    updateEncourageText('你正在浏览一片被分享的海滩。');
  } else {
    isSharedView = false;
    loadState();
  }
  bindEvents();
  render();
  updateTagButtons();
  if (!isSharedView) updateEncourageText();
}

init();
