import type { PluginManifest } from '../../src/types/workbench';

export interface BuiltinPluginBundle {
  manifest: PluginManifest;
  html: string;
}

export const BUILTIN_PLUGINS: BuiltinPluginBundle[] = [
  {
    manifest: {
      id: 'ebbinghaus-flashcards',
      name: '艾宾浩斯记忆闪卡',
      version: '1.1.0',
      icon: '🃏',
      description: '基于间隔重复曲线（1/2/4/7/15天）的高效记忆卡片，适合背诵概念、英语词汇与面试高频考点。',
      author: 'QuietSill Official',
      permissions: ['storage', 'toast'],
      builtin: true,
    },
    html: `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0; padding: 28px 24px;
    font-family: "Segoe UI Variable", "PingFang SC", "Microsoft YaHei UI", sans-serif;
    background: rgb(var(--surface-rgb));
    color: rgb(var(--ink-rgb));
  }
  .wrap { max-width: 820px; margin: 0 auto; }
  .header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; flex-wrap: wrap; gap: 12px; }
  .title { font-size: 22px; font-weight: 700; margin: 0; }
  .sub { font-size: 13px; color: rgb(var(--ink-muted-rgb)); margin-top: 4px; }
  .btn {
    border: 1px solid rgb(var(--line-rgb) / 0.85);
    background: rgb(var(--surface-elevated-rgb));
    color: rgb(var(--ink-rgb));
    padding: 8px 14px; border-radius: 10px; cursor: pointer; font-size: 13px; font-weight: 600;
    transition: all .15s;
  }
  .btn:hover { border-color: rgb(var(--accent-rgb)); }
  .btn-primary {
    background: rgb(var(--accent-rgb)); color: #fff; border-color: transparent;
  }
  .btn-primary:hover { filter: brightness(1.08); }
  .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 20px; }
  .stat {
    background: rgb(var(--surface-elevated-rgb));
    border: 1px solid rgb(var(--line-rgb) / 0.8);
    border-radius: 14px; padding: 14px 16px;
  }
  .stat-val { font-size: 24px; font-weight: 700; color: rgb(var(--accent-rgb)); }
  .stat-lbl { font-size: 12px; color: rgb(var(--ink-muted-rgb)); margin-top: 2px; }
  .card-stage {
    background: rgb(var(--surface-elevated-rgb));
    border: 1px solid rgb(var(--line-rgb) / 0.85);
    border-radius: 20px; padding: 36px 28px; min-height: 230px;
    display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center;
    cursor: pointer; user-select: none; margin-bottom: 18px;
    box-shadow: 0 8px 24px rgba(15, 23, 42, 0.12);
    transition: border-color .15s;
  }
  .card-stage:hover { border-color: rgb(var(--accent-rgb) / 0.7); }
  .badge {
    font-size: 11px; padding: 4px 12px; border-radius: 999px;
    background: rgb(var(--accent-rgb) / 0.16); color: rgb(var(--accent-rgb)); font-weight: 600; margin-bottom: 14px;
  }
  .card-front { font-size: 21px; font-weight: 700; line-height: 1.5; }
  .card-back {
    margin-top: 18px; padding-top: 18px; border-top: 1px dashed rgb(var(--line-rgb) / 0.85);
    font-size: 15px; line-height: 1.7; color: rgb(var(--ink-muted-rgb)); max-width: 620px;
  }
  .actions { display: flex; gap: 10px; justify-content: center; margin-bottom: 24px; flex-wrap: wrap; }
  .form-box {
    background: rgb(var(--surface-elevated-rgb));
    border: 1px solid rgb(var(--line-rgb) / 0.85);
    border-radius: 16px; padding: 18px; margin-bottom: 18px;
  }
  input, textarea {
    width: 100%; padding: 10px 12px; border-radius: 10px;
    border: 1px solid rgb(var(--line-rgb) / 0.85);
    background: rgb(var(--surface-rgb)); color: rgb(var(--ink-rgb));
    font-family: inherit; font-size: 14px; margin-bottom: 10px; outline: none;
  }
  input:focus, textarea:focus { border-color: rgb(var(--accent-rgb)); }
  .list { display: grid; gap: 8px; margin-top: 16px; }
  .row {
    display: flex; justify-content: space-between; align-items: center; gap: 12px;
    background: rgb(var(--surface-elevated-rgb));
    border: 1px solid rgb(var(--line-rgb) / 0.7);
    border-radius: 12px; padding: 10px 14px; font-size: 13px;
  }
</style>
</head>
<body>
<div class="wrap">
  <div class="header">
    <div>
      <h1 class="title">🃏 艾宾浩斯记忆闪卡</h1>
      <div class="sub">间隔周期：1 天 → 2 天 → 4 天 → 7 天 → 15 天 · 本地 SQLite 持久化</div>
    </div>
    <button class="btn btn-primary" id="toggleAddBtn">+ 新建闪卡</button>
  </div>

  <div class="stats">
    <div class="stat"><div class="stat-val" id="dueCount">0</div><div class="stat-lbl">今日待复习</div></div>
    <div class="stat"><div class="stat-val" id="totalCount">0</div><div class="stat-lbl">卡片总数</div></div>
    <div class="stat"><div class="stat-val" id="masteredCount">0</div><div class="stat-lbl">已熟练掌握</div></div>
  </div>

  <div id="addForm" class="form-box" style="display:none;">
    <input id="frontInput" placeholder="正面：问题 / 术语 / 单词" />
    <textarea id="backInput" rows="3" placeholder="背面：解释 / 要点 / 例句"></textarea>
    <div style="display:flex;gap:8px;justify-content:flex-end;">
      <button class="btn" id="cancelAddBtn">取消</button>
      <button class="btn btn-primary" id="saveCardBtn">保存卡片</button>
    </div>
  </div>

  <div id="reviewArea"></div>
  <div class="list" id="cardList"></div>
</div>
<script>
const INTERVALS = [1, 2, 4, 7, 15, 30];
const DEFAULT_CARDS = [
  { id: 'c1', front: '什么是布迪厄的“惯习 (Habitus)”？', back: '个体在长期社会化中内化形成的持久性情倾向系统，既是结构的产物，也持续生产新的社会实践。', level: 0, nextReview: Date.now() },
  { id: 'c2', front: 'Pomodoro 番茄工作法的核心节奏', back: '专注 25 分钟 + 短休 5 分钟，每 4 个周期进行 15 分钟长休，通过明确边界降低启动阻力。', level: 0, nextReview: Date.now() },
  { id: 'c3', front: '间隔重复 (Spaced Repetition) 为何有效？', back: '在遗忘临界点前主动提取记忆，可显著强化神经连接，比集中重复省时数倍。', level: 1, nextReview: Date.now() }
];
let cards = [];
let revealed = false;
let loaded = false;

async function load() {
  try {
    const saved = await window.QuietSillSDK.storage.get('cards');
    if (Array.isArray(saved)) {
      cards = saved;
    } else {
      cards = DEFAULT_CARDS.slice();
      await window.QuietSillSDK.storage.set('cards', cards);
    }
  } catch (err) {
    console.warn('Flashcards storage load fallback:', err);
    if (!loaded) cards = DEFAULT_CARDS.slice();
  } finally {
    loaded = true;
    render();
  }
}
async function persist() {
  render();
  try {
    await window.QuietSillSDK.storage.set('cards', cards);
  } catch (err) {
    console.warn('Flashcards storage save error:', err);
  }
}
function getDue() {
  const now = Date.now();
  return cards.filter(c => (c.nextReview || 0) <= now);
}
function grade(cardId, quality) {
  const c = cards.find(x => x.id === cardId);
  if (!c) return;
  if (quality === 'again') {
    c.level = 0;
    c.nextReview = Date.now() + 60 * 1000;
  } else if (quality === 'good') {
    c.level = Math.min(c.level + 1, INTERVALS.length - 1);
    c.nextReview = Date.now() + INTERVALS[c.level] * 86400000;
  } else {
    c.level = Math.min(c.level + 2, INTERVALS.length - 1);
    c.nextReview = Date.now() + INTERVALS[c.level] * 86400000;
  }
  revealed = false;
  persist();
}
function removeCard(id) {
  cards = cards.filter(c => c.id !== id);
  revealed = false;
  persist();
}
function render() {
  const due = getDue();
  document.getElementById('dueCount').textContent = String(due.length);
  document.getElementById('totalCount').textContent = String(cards.length);
  document.getElementById('masteredCount').textContent = String(cards.filter(c => c.level >= 3).length);

  const area = document.getElementById('reviewArea');
  if (due.length === 0) {
    area.innerHTML = '<div class="card-stage"><div class="badge">全部完成</div><div class="card-front">🎉 今日待复习卡片已清空！</div><div class="card-back">可点击右上角新建闪卡，或等待下一轮记忆曲线提醒。</div></div>';
  } else {
    const cur = due[0];
    area.innerHTML =
      '<div class="card-stage" id="flipStage">' +
        '<div class="badge">阶段 Lv.' + (cur.level + 1) + ' · 点击卡片翻面</div>' +
        '<div class="card-front">' + escapeHtml(cur.front) + '</div>' +
        (revealed ? '<div class="card-back">' + escapeHtml(cur.back) + '</div>' : '<div class="card-back" style="opacity:.6;">点击此处显示答案</div>') +
      '</div>' +
      (revealed
        ? '<div class="actions">' +
            '<button class="btn" data-g="again">😵 忘记（重学）</button>' +
            '<button class="btn btn-primary" data-g="good">🙂 记得（下一阶段）</button>' +
            '<button class="btn" data-g="easy">⚡ 极熟（跳级）</button>' +
          '</div>'
        : '');
    document.getElementById('flipStage').onclick = () => { revealed = !revealed; render(); };
    area.querySelectorAll('[data-g]').forEach(btn => {
      btn.onclick = () => grade(cur.id, btn.getAttribute('data-g'));
    });
  }

  const list = document.getElementById('cardList');
  list.innerHTML = cards.map(c =>
    '<div class="row"><div><strong>' + escapeHtml(c.front) + '</strong> <span style="opacity:.6;">· Lv.' + (c.level + 1) + '</span></div>' +
    '<button class="btn" style="padding:4px 10px;font-size:12px;" data-del="' + c.id + '">删除</button></div>'
  ).join('');
  list.querySelectorAll('[data-del]').forEach(b => {
    b.onclick = () => removeCard(b.getAttribute('data-del'));
  });
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
}
document.getElementById('toggleAddBtn').onclick = () => {
  const f = document.getElementById('addForm');
  f.style.display = f.style.display === 'none' ? 'block' : 'none';
};
document.getElementById('cancelAddBtn').onclick = () => {
  document.getElementById('addForm').style.display = 'none';
};
document.getElementById('saveCardBtn').onclick = () => {
  const front = document.getElementById('frontInput').value.trim();
  const back = document.getElementById('backInput').value.trim();
  if (!front || !back) return;
  cards.unshift({ id: 'c_' + Date.now(), front, back, level: 0, nextReview: Date.now() });
  document.getElementById('frontInput').value = '';
  document.getElementById('backInput').value = '';
  document.getElementById('addForm').style.display = 'none';
  if (window.QuietSillSDK) window.QuietSillSDK.toast('已添加新闪卡');
  persist();
};
load();
</script>
</body>
</html>`,
  },
  {
    manifest: {
      id: 'micro-habits-water',
      name: '微习惯与喝水打卡',
      version: '1.1.0',
      icon: '💧',
      description: '每日 8 杯水补水追踪与轻量微习惯打卡面板，与专注工作台主题自动联动。',
      author: 'QuietSill Official',
      permissions: ['storage', 'toast'],
      builtin: true,
    },
    html: `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0; padding: 28px 24px;
    font-family: "Segoe UI Variable", "PingFang SC", "Microsoft YaHei UI", sans-serif;
    background: rgb(var(--surface-rgb));
    color: rgb(var(--ink-rgb));
  }
  .wrap { max-width: 780px; margin: 0 auto; display: grid; gap: 18px; }
  .card {
    background: rgb(var(--surface-elevated-rgb));
    border: 1px solid rgb(var(--line-rgb) / 0.85);
    border-radius: 18px; padding: 22px;
  }
  .cups { display: grid; grid-template-columns: repeat(8, 1fr); gap: 10px; margin: 16px 0 4px 0; }
  @media (max-width: 600px) { .cups { grid-template-columns: repeat(4, 1fr); } }
  .cup {
    height: 66px; border-radius: 14px; border: 1.5px solid rgb(var(--line-rgb) / 0.85);
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
    cursor: pointer; font-size: 20px; transition: all .18s;
    background: rgb(var(--surface-rgb)); color: rgb(var(--ink-rgb));
  }
  .cup:hover { border-color: rgb(var(--accent-rgb) / 0.7); }
  .cup.done {
    background: rgb(var(--accent-rgb) / 0.18);
    border-color: rgb(var(--accent-rgb));
    transform: translateY(-2px);
  }
  .habit-row {
    display: flex; align-items: center; justify-content: space-between;
    padding: 12px 14px; border-radius: 12px;
    border: 1px solid rgb(var(--line-rgb) / 0.8);
    margin-bottom: 8px; cursor: pointer;
    background: rgb(var(--surface-rgb));
    transition: all .15s;
  }
  .habit-row:hover { border-color: rgb(var(--accent-rgb) / 0.6); }
  .habit-row.done { border-color: rgb(var(--accent-rgb)); background: rgb(var(--accent-rgb) / 0.14); }
  .row-inline { display: flex; gap: 8px; margin-top: 12px; }
  input {
    flex: 1; padding: 9px 12px; border-radius: 10px;
    border: 1px solid rgb(var(--line-rgb) / 0.85);
    background: rgb(var(--surface-rgb)); color: rgb(var(--ink-rgb)); outline: none;
  }
  input:focus { border-color: rgb(var(--accent-rgb)); }
  .btn {
    border: none; background: rgb(var(--accent-rgb)); color: #fff;
    padding: 9px 16px; border-radius: 10px; font-weight: 600; cursor: pointer;
  }
  .btn:hover { filter: brightness(1.08); }
  .del-btn {
    border: none; background: transparent; color: rgb(var(--ink-muted-rgb));
    cursor: pointer; font-size: 12px; padding: 2px 6px; border-radius: 6px;
  }
  .del-btn:hover { color: #f43f5e; background: rgba(244,63,94,0.12); }
</style>
</head>
<body>
<div class="wrap">
  <div class="card">
    <div style="display:flex;justify-content:space-between;align-items:center;">
      <div>
        <h2 style="margin:0;font-size:20px;">💧 今日喝水打卡</h2>
        <div style="font-size:13px;color:rgb(var(--ink-muted-rgb));margin-top:4px;" id="waterSub">目标 8 杯（2000 ml）</div>
      </div>
      <div style="font-size:26px;font-weight:700;color:rgb(var(--accent-rgb));" id="waterVal">0 / 8</div>
    </div>
    <div class="cups" id="cupsGrid"></div>
  </div>

  <div class="card">
    <h2 style="margin:0 0 12px 0;font-size:20px;">🌱 每日微习惯</h2>
    <div id="habitsList"></div>
    <div class="row-inline">
      <input id="newHabit" placeholder="添加一个新的微习惯，例如：拉伸颈椎 3 分钟" />
      <button class="btn" id="addHabitBtn">添加</button>
    </div>
  </div>
</div>
<script>
const today = new Date().toISOString().slice(0, 10);
const DEFAULT_HABITS = [
  { id: 'h1', name: '起身活动 / 远眺护眼 2 分钟' },
  { id: 'h2', name: '阅读专业文献或书籍 20 分钟' },
  { id: 'h3', name: '睡前 5 分钟整理明日待办' }
];
let state = { date: today, cups: 0, habits: DEFAULT_HABITS.slice(), checked: {} };

async function load() {
  render();
  try {
    const saved = await window.QuietSillSDK.storage.get('state');
    if (saved && typeof saved === 'object') {
      state = saved;
      if (state.date !== today) {
        state.date = today;
        state.cups = 0;
        state.checked = {};
      }
      render();
    }
  } catch (err) {
    console.warn('Habits storage load fallback:', err);
  }
}
async function save() {
  render();
  try {
    await window.QuietSillSDK.storage.set('state', state);
  } catch (err) {
    console.warn('Habits storage save error:', err);
  }
}
function render() {
  document.getElementById('waterVal').textContent = state.cups + ' / 8';
  document.getElementById('waterSub').textContent = '已饮用约 ' + (state.cups * 250) + ' ml · 点击水杯记录';
  const grid = document.getElementById('cupsGrid');
  grid.innerHTML = Array.from({ length: 8 }, (_, i) => {
    const filled = i < state.cups;
    return '<div class="cup ' + (filled ? 'done' : '') + '" data-cup="' + (i + 1) + '">' + (filled ? '💧' : '🥛') + '<span style="font-size:10px;opacity:.7;">' + ((i + 1) * 250) + 'ml</span></div>';
  }).join('');
  grid.querySelectorAll('[data-cup]').forEach(el => {
    el.onclick = () => {
      const n = Number(el.getAttribute('data-cup'));
      state.cups = state.cups === n ? n - 1 : n;
      if (state.cups === 8 && window.QuietSillSDK) window.QuietSillSDK.toast('今日 8 杯水目标达成！');
      save();
    };
  });

  const list = document.getElementById('habitsList');
  list.innerHTML = state.habits.map(h => {
    const done = !!state.checked[h.id];
    return '<div class="habit-row ' + (done ? 'done' : '') + '" data-hid="' + h.id + '">' +
      '<span>' + (done ? '✅ ' : '⬜ ') + h.name.replace(/</g, '&lt;') + '</span>' +
      '<div style="display:flex;align-items:center;gap:8px;">' +
        '<span style="font-size:12px;opacity:.7;">' + (done ? '已完成' : '待打卡') + '</span>' +
        '<button class="del-btn" data-del-h="' + h.id + '" title="删除">✕</button>' +
      '</div></div>';
  }).join('');
  list.querySelectorAll('[data-hid]').forEach(el => {
    el.onclick = () => {
      const id = el.getAttribute('data-hid');
      state.checked[id] = !state.checked[id];
      save();
    };
  });
  list.querySelectorAll('[data-del-h]').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const id = btn.getAttribute('data-del-h');
      state.habits = state.habits.filter(x => x.id !== id);
      delete state.checked[id];
      save();
    };
  });
}
function addHabit() {
  const inp = document.getElementById('newHabit');
  const val = inp.value.trim();
  if (!val) return;
  state.habits.push({ id: 'h_' + Date.now(), name: val });
  inp.value = '';
  save();
}
document.getElementById('addHabitBtn').onclick = addHabit;
document.getElementById('newHabit').onkeydown = (e) => { if (e.key === 'Enter') addHabit(); };
load();
</script>
</body>
</html>`,
  },
  {
    manifest: {
      id: 'zotero-readonly-search',
      name: 'Zotero 文献只读检索器',
      version: '1.0.0',
      icon: '📚',
      description: '以临时快照严格只读方式检索本机 Zotero 文献库，一键复制 GB/T 7714-2015 / APA 7th 引文或推送至待办精读。',
      author: 'QuietSill Official',
      permissions: ['zotero:read', 'todos:write', 'toast'],
      builtin: true,
    },
    html: `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0; padding: 26px 24px;
    font-family: "Segoe UI Variable", "PingFang SC", "Microsoft YaHei UI", sans-serif;
    background: rgb(var(--surface-rgb));
    color: rgb(var(--ink-rgb));
  }
  .wrap { max-width: 900px; margin: 0 auto; }
  .head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; margin-bottom: 18px; }
  .title { margin: 0; font-size: 22px; font-weight: 700; }
  .sub { font-size: 12px; color: rgb(var(--ink-muted-rgb)); margin-top: 4px; }
  .pill {
    font-size: 11px; padding: 4px 10px; border-radius: 999px; font-weight: 600;
    background: rgb(var(--accent-rgb) / 0.16); color: rgb(var(--accent-rgb));
  }
  .search-bar {
    display: flex; gap: 8px; margin-bottom: 18px;
    background: rgb(var(--surface-elevated-rgb));
    border: 1px solid rgb(var(--line-rgb) / 0.85);
    border-radius: 14px; padding: 8px;
  }
  input {
    flex: 1; border: none; background: transparent; color: rgb(var(--ink-rgb));
    font-size: 14px; padding: 6px 8px; outline: none;
  }
  .btn {
    border: 1px solid rgb(var(--line-rgb) / 0.85);
    background: rgb(var(--surface-rgb));
    color: rgb(var(--ink-rgb));
    padding: 6px 12px; border-radius: 9px; font-size: 12px; font-weight: 600; cursor: pointer;
  }
  .btn:hover { border-color: rgb(var(--accent-rgb)); }
  .btn-primary { background: rgb(var(--accent-rgb)); color: #fff; border-color: transparent; }
  .list { display: grid; gap: 12px; }
  .item {
    background: rgb(var(--surface-elevated-rgb));
    border: 1px solid rgb(var(--line-rgb) / 0.85);
    border-radius: 16px; padding: 16px;
  }
  .item-title { font-size: 15px; font-weight: 700; line-height: 1.45; }
  .meta { font-size: 12px; color: rgb(var(--ink-muted-rgb)); margin-top: 6px; }
  .cite-box {
    margin-top: 10px; padding: 10px 12px; border-radius: 10px;
    background: rgb(var(--surface-rgb)); border: 1px solid rgb(var(--line-rgb) / 0.7);
    font-size: 12px; line-height: 1.6; color: rgb(var(--ink-muted-rgb));
  }
  .actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
  .empty {
    text-align: center; padding: 48px 20px; border-radius: 18px;
    border: 1px dashed rgb(var(--line-rgb) / 0.85); color: rgb(var(--ink-muted-rgb)); font-size: 13px;
  }
</style>
</head>
<body>
<div class="wrap">
  <div class="head">
    <div>
      <h1 class="title">📚 Zotero 本机文献只读检索器</h1>
      <div class="sub" id="statusLine">正在检测本机 Zotero 数据库（全程临时快照只读，绝不锁库）...</div>
    </div>
    <span class="pill">🔒 严格只读安全模式</span>
  </div>

  <div class="search-bar">
    <input id="qInput" placeholder="输入标题关键词、作者姓氏、期刊名或年份，回车检索..." />
    <button class="btn btn-primary" id="searchBtn">检索文献</button>
  </div>

  <div id="results" class="list"></div>
</div>
<script>
let currentItems = [];

function esc(s) {
  return String(s || '').replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
}

async function copyText(text, label) {
  try {
    await navigator.clipboard.writeText(text);
    window.QuietSillSDK.toast('已复制 ' + label);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    window.QuietSillSDK.toast('已复制 ' + label);
  }
}

function renderResults(msg) {
  const el = document.getElementById('results');
  if (msg) {
    el.innerHTML = '<div class="empty">' + esc(msg) + '</div>';
    return;
  }
  if (!currentItems.length) {
    el.innerHTML = '<div class="empty">未找到匹配的 Zotero 文献条目，可尝试更换关键词或检查设置页中的 Zotero 路径。</div>';
    return;
  }
  el.innerHTML = currentItems.map((it, idx) =>
    '<div class="item">' +
      '<div class="item-title">' + esc(it.title) + '</div>' +
      '<div class="meta">' +
        (it.authors && it.authors.length ? esc(it.authors.join('、')) : '未知作者') +
        (it.year ? ' · ' + esc(it.year) : '') +
        (it.journal ? ' · ' + esc(it.journal) : '') +
        (it.doi ? ' · DOI: ' + esc(it.doi) : '') +
      '</div>' +
      '<div class="cite-box">' + esc(it.gbt7714) + '</div>' +
      '<div class="actions">' +
        '<button class="btn btn-primary" data-gbt="' + idx + '">复制 GB/T 7714</button>' +
        '<button class="btn" data-apa="' + idx + '">复制 APA 7th</button>' +
        '<button class="btn" data-md="' + idx + '">复制笔记引用块</button>' +
        '<button class="btn" data-todo="' + idx + '">+ 加入待办精读</button>' +
      '</div>' +
    '</div>'
  ).join('');

  el.querySelectorAll('[data-gbt]').forEach(b => {
    b.onclick = () => copyText(currentItems[Number(b.getAttribute('data-gbt'))].gbt7714, 'GB/T 7714 引文');
  });
  el.querySelectorAll('[data-apa]').forEach(b => {
    b.onclick = () => copyText(currentItems[Number(b.getAttribute('data-apa'))].apa7, 'APA 7th 引文');
  });
  el.querySelectorAll('[data-md]').forEach(b => {
    b.onclick = () => {
      const it = currentItems[Number(b.getAttribute('data-md'))];
      const block = '> **' + it.title + '**\\n> ' + it.gbt7714;
      copyText(block, 'Markdown 引用块');
    };
  });
  el.querySelectorAll('[data-todo]').forEach(b => {
    b.onclick = async () => {
      const it = currentItems[Number(b.getAttribute('data-todo'))];
      await window.QuietSillSDK.todos.create('精读文献：' + it.title.slice(0, 48), 2);
      window.QuietSillSDK.toast('已加入四象限待办清单');
    };
  });
}

async function doSearch() {
  const q = document.getElementById('qInput').value.trim();
  renderResults('正在以只读快照方式检索 Zotero 文献库...');
  try {
    const items = await window.QuietSillSDK.zotero.search(q, 30);
    currentItems = Array.isArray(items) ? items : [];
    renderResults();
  } catch (err) {
    renderResults('检索出错：' + (err && err.message ? err.message : String(err)));
  }
}

async function init() {
  try {
    const st = await window.QuietSillSDK.zotero.status();
    if (st && st.available) {
      document.getElementById('statusLine').textContent = '已发现本地库：' + st.dbPath + '（' + st.sizeMb + ' MB · 临时快照只读）';
      await doSearch();
    } else {
      document.getElementById('statusLine').textContent = '未检测到默认 Zotero 数据库：' + (st ? st.dbPath : '');
      renderResults('未在本机默认位置检测到 zotero.sqlite，可在「设置与备份」中自定义 Zotero 数据库路径。');
    }
  } catch (err) {
    document.getElementById('statusLine').textContent = '状态检测失败';
    renderResults('无法连接宿主 Zotero 只读服务。');
  }
}

document.getElementById('searchBtn').onclick = doSearch;
document.getElementById('qInput').onkeydown = (e) => { if (e.key === 'Enter') doSearch(); };
init();
</script>
</body>
</html>`,
  },
  {
    manifest: {
      id: 'daily-word-reading-tracker',
      name: '每日字数与阅读追踪',
      version: '1.0.0',
      icon: '✍️',
      description: '追踪每日写作字数与文献/书籍阅读页数，内置近 7 天产出柱状图与论文/项目章节进度条。',
      author: 'QuietSill Official',
      permissions: ['storage', 'toast'],
      builtin: true,
    },
    html: `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0; padding: 26px 24px;
    font-family: "Segoe UI Variable", "PingFang SC", "Microsoft YaHei UI", sans-serif;
    background: rgb(var(--surface-rgb));
    color: rgb(var(--ink-rgb));
  }
  .wrap { max-width: 860px; margin: 0 auto; display: grid; gap: 18px; }
  .grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 16px; }
  .card {
    background: rgb(var(--surface-elevated-rgb));
    border: 1px solid rgb(var(--line-rgb) / 0.85);
    border-radius: 18px; padding: 20px;
  }
  h2 { margin: 0 0 12px 0; font-size: 17px; }
  .big { font-size: 30px; font-weight: 800; color: rgb(var(--accent-rgb)); }
  .muted { font-size: 12px; color: rgb(var(--ink-muted-rgb)); }
  .bar-track { height: 9px; border-radius: 999px; background: rgb(var(--surface-muted-rgb)); overflow: hidden; margin: 10px 0 14px 0; }
  .bar-fill { height: 100%; border-radius: 999px; background: rgb(var(--accent-rgb)); transition: width .25s; }
  .row { display: flex; gap: 8px; align-items: center; }
  input {
    flex: 1; padding: 8px 10px; border-radius: 10px;
    border: 1px solid rgb(var(--line-rgb) / 0.85);
    background: rgb(var(--surface-rgb)); color: rgb(var(--ink-rgb)); font-size: 13px; outline: none;
  }
  .btn {
    border: none; background: rgb(var(--accent-rgb)); color: #fff;
    padding: 8px 14px; border-radius: 10px; font-size: 12px; font-weight: 600; cursor: pointer;
  }
  .btn-ghost {
    border: 1px solid rgb(var(--line-rgb) / 0.85); background: rgb(var(--surface-rgb)); color: rgb(var(--ink-rgb));
  }
  .chart { display: grid; grid-template-columns: repeat(7, 1fr); gap: 10px; align-items: end; height: 135px; padding-top: 12px; }
  .col { display: flex; flex-direction: column; align-items: center; gap: 6px; height: 100%; justify-content: flex-end; }
  .col-bar { width: 100%; max-width: 34px; border-radius: 8px 8px 4px 4px; background: rgb(var(--accent-rgb) / 0.8); min-height: 4px; transition: height .25s; }
  .chap {
    display: flex; justify-content: space-between; align-items: center; gap: 10px;
    padding: 10px 12px; border-radius: 12px; border: 1px solid rgb(var(--line-rgb) / 0.75);
    background: rgb(var(--surface-rgb)); margin-bottom: 8px; font-size: 13px;
  }
</style>
</head>
<body>
<div class="wrap">
  <div class="grid2">
    <div class="card">
      <h2>✍️ 今日写作字数</h2>
      <div class="big"><span id="todayWords">0</span> <span class="muted">/ <span id="wordGoal">1500</span> 字</span></div>
      <div class="bar-track"><div class="bar-fill" id="wordBar" style="width:0%"></div></div>
      <div class="row">
        <input id="addWordsInput" type="number" placeholder="新增字数（如 500）" />
        <button class="btn" id="addWordsBtn">+ 记入</button>
      </div>
    </div>

    <div class="card">
      <h2>📖 今日阅读进度</h2>
      <div class="big"><span id="todayPages">0</span> <span class="muted">/ <span id="pageGoal">30</span> 页</span></div>
      <div class="bar-track"><div class="bar-fill" id="pageBar" style="width:0%"></div></div>
      <div class="row">
        <input id="addPagesInput" type="number" placeholder="新增阅读页数（如 12）" />
        <button class="btn" id="addPagesBtn">+ 记入</button>
      </div>
    </div>
  </div>

  <div class="card">
    <h2>📊 近 7 天写作产出柱状图</h2>
    <div class="chart" id="weekChart"></div>
  </div>

  <div class="card">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
      <h2 style="margin:0;">📑 论文 / 项目章节字数账本</h2>
      <span class="muted" id="totalChapterWords">累计 0 字</span>
    </div>
    <div id="chaptersList"></div>
    <div class="row" style="margin-top:10px;">
      <input id="chapName" placeholder="章节名（如：第三章 研究方法与数据）" />
      <input id="chapTarget" type="number" placeholder="目标字数" style="max-width:110px;" />
      <button class="btn" id="addChapBtn">新增章节</button>
    </div>
  </div>
</div>
<script>
const today = new Date().toISOString().slice(0, 10);
let data = {
  wordGoal: 1500,
  pageGoal: 30,
  dailyWords: {},
  dailyPages: {},
  chapters: [
    { id: 'ch1', name: '一、引言与问题提出', current: 1800, target: 3000 },
    { id: 'ch2', name: '二、文献综述与理论框架', current: 2400, target: 6000 },
    { id: 'ch3', name: '三、研究设计与实证分析', current: 600, target: 8000 }
  ]
};

async function load() {
  render();
  try {
    const saved = await window.QuietSillSDK.storage.get('tracker');
    if (saved && typeof saved === 'object') {
      data = Object.assign(data, saved);
      render();
    }
  } catch {}
}
async function persist() {
  render();
  try { await window.QuietSillSDK.storage.set('tracker', data); } catch {}
}
function last7Days() {
  const arr = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000);
    arr.push(d.toISOString().slice(0, 10));
  }
  return arr;
}
function render() {
  const tw = data.dailyWords[today] || 0;
  const tp = data.dailyPages[today] || 0;
  document.getElementById('todayWords').textContent = String(tw);
  document.getElementById('wordGoal').textContent = String(data.wordGoal);
  document.getElementById('wordBar').style.width = Math.min(100, Math.round((tw / Math.max(1, data.wordGoal)) * 100)) + '%';

  document.getElementById('todayPages').textContent = String(tp);
  document.getElementById('pageGoal').textContent = String(data.pageGoal);
  document.getElementById('pageBar').style.width = Math.min(100, Math.round((tp / Math.max(1, data.pageGoal)) * 100)) + '%';

  const days = last7Days();
  const maxVal = Math.max(data.wordGoal, ...days.map(d => data.dailyWords[d] || 0), 100);
  document.getElementById('weekChart').innerHTML = days.map(d => {
    const v = data.dailyWords[d] || 0;
    const h = Math.max(4, Math.round((v / maxVal) * 95));
    return '<div class="col"><span class="muted" style="font-size:10px;">' + v + '</span>' +
      '<div class="col-bar" style="height:' + h + 'px;"></div>' +
      '<span class="muted" style="font-size:10px;">' + d.slice(5) + '</span></div>';
  }).join('');

  const totalCh = data.chapters.reduce((a, b) => a + (b.current || 0), 0);
  const targetCh = data.chapters.reduce((a, b) => a + (b.target || 0), 0);
  document.getElementById('totalChapterWords').textContent = '累计 ' + totalCh + ' / ' + targetCh + ' 字';

  const list = document.getElementById('chaptersList');
  list.innerHTML = data.chapters.map(c => {
    const pct = Math.min(100, Math.round(((c.current || 0) / Math.max(1, c.target || 1)) * 100));
    return '<div class="chap">' +
      '<div style="flex:1;min-width:0;"><strong>' + c.name.replace(/</g, '&lt;') + '</strong>' +
      '<div class="muted">' + c.current + ' / ' + c.target + ' 字（' + pct + '%）</div></div>' +
      '<div style="display:flex;gap:6px;">' +
        '<button class="btn btn-ghost" data-addc="' + c.id + '">+300字</button>' +
        '<button class="btn btn-ghost" data-delc="' + c.id + '">删除</button>' +
      '</div></div>';
  }).join('');
  list.querySelectorAll('[data-addc]').forEach(b => {
    b.onclick = () => {
      const ch = data.chapters.find(x => x.id === b.getAttribute('data-addc'));
      if (ch) { ch.current += 300; data.dailyWords[today] = (data.dailyWords[today] || 0) + 300; persist(); }
    };
  });
  list.querySelectorAll('[data-delc]').forEach(b => {
    b.onclick = () => {
      data.chapters = data.chapters.filter(x => x.id !== b.getAttribute('data-delc'));
      persist();
    };
  });
}

document.getElementById('addWordsBtn').onclick = () => {
  const inp = document.getElementById('addWordsInput');
  const n = Number(inp.value);
  if (!n) return;
  data.dailyWords[today] = Math.max(0, (data.dailyWords[today] || 0) + n);
  inp.value = '';
  window.QuietSillSDK.toast('今日写作 +' + n + ' 字');
  persist();
};
document.getElementById('addPagesBtn').onclick = () => {
  const inp = document.getElementById('addPagesInput');
  const n = Number(inp.value);
  if (!n) return;
  data.dailyPages[today] = Math.max(0, (data.dailyPages[today] || 0) + n);
  inp.value = '';
  window.QuietSillSDK.toast('今日阅读 +' + n + ' 页');
  persist();
};
document.getElementById('addChapBtn').onclick = () => {
  const name = document.getElementById('chapName').value.trim();
  const target = Number(document.getElementById('chapTarget').value) || 3000;
  if (!name) return;
  data.chapters.push({ id: 'ch_' + Date.now(), name, current: 0, target });
  document.getElementById('chapName').value = '';
  document.getElementById('chapTarget').value = '';
  persist();
};
load();
</script>
</body>
</html>`,
  },
];
