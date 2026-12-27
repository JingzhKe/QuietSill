import fs from 'node:fs';
import path from 'node:path';
import type { FlowchartDoc, MindMapDoc } from '../../src/types/workbench';
import type { WorkbenchDatabase } from '../db/database';
import { getWorkspacePaths } from '../workspace';

export function seedInitialWorkspaceData(db: WorkbenchDatabase): void {
  const paths = getWorkspacePaths();
  const marker = path.join(paths.workbenchDir, '.seeded');
  if (fs.existsSync(marker)) return;

  const now = new Date().toISOString();

  // 1. Starter Notes
  const welcomeNote = `---
id: note-welcome
title: 欢迎来到 QuietSill 静窗专注工作台
folder: 快速上手
tags: [指南, 效率]
pinned: true
createdAt: ${now}
updatedAt: ${now}
---

# 欢迎来到 QuietSill 静窗专注工作台

QuietSill 是一款 **100% 本地离线、全模块可自由插拔** 的桌面沉浸自习室与知识工作台。所有笔记均以标准 \`.md\` 文件存储在本地，随时可用 VS Code 或 Obsidian 直接打开。

## 核心工作流

- **4K 沉浸自习室**：在左侧进入「专注自习室」，挑选 6 套静谧书房壁纸与自然白噪音混音，点击「开始专注」进入纯净全屏心流模式。
- **双链知识笔记**：支持使用 \`[[专注力心流笔记]]\` 建立笔记间的双向链接，右侧自动生成文档大纲与反向链接。
- **思维导图与流程图**：支持类 XMind 快捷键编辑并与 Markdown 一键互转，流程图支持自动排版与高清 PNG/SVG 导出。
- **AI Agent 插件工坊**：在插件中心用大白话描述需求，复制专属提示词给任意 AI，粘回 JSON 即可 60 秒零编译上线新模块。

## 快捷公式与代码预览

支持标准 LaTeX 数学公式表达，例如回归模型：

$$Y_i = \\beta_0 + \\beta_1 X_i + \\varepsilon_i$$

\`\`\`typescript
// 按下 Ctrl + K 随时唤起全局搜索与命令面板
const focusMode = 'QuietSill';
console.log(\`进入心流状态：\${focusMode}\`);
\`\`\`
`;

  const flowNote = `---
id: note-flow
title: 专注力心流笔记
folder: 学习方法
tags: [心流, 番茄钟]
pinned: false
createdAt: ${now}
updatedAt: ${now}
---

# 专注力心流笔记

本文与 [[欢迎来到 QuietSill 静窗专注工作台]] 互为双向链接，演示反向链接面板的自动识别效果。

## 进入深度专注的三个条件

1. **明确当前唯一任务**：在待办清单中拆分出 25 分钟内可推进的具体子任务，并将其绑定到番茄钟。
2. **环境隔离与声景锚定**：开启全屏自习室与适度雨声/海浪白噪音，在 Windows 上可联动进程级勿扰静音屏蔽即时通讯提醒。
3. **每日复盘留痕**：完成专注后回到「每日签到」记录今日感悟，让 365 天热力图见证长期积累。
`;

  fs.writeFileSync(path.join(paths.notesDir, 'note-welcome.md'), welcomeNote, 'utf-8');
  fs.writeFileSync(path.join(paths.notesDir, 'note-flow.md'), flowNote, 'utf-8');

  // 2. Starter MindMap
  const starterMindMap: MindMapDoc = {
    id: 'mm-starter',
    title: '深度专注与知识管理框架',
    createdAt: now,
    updatedAt: now,
    root: {
      id: 'root',
      text: 'QuietSill 专注工作流',
      color: '#0284c7',
      children: [
        {
          id: 'b1',
          text: '沉浸专注场',
          color: '#0ea5e9',
          children: [
            { id: 'b1-1', text: '6 套静谧书房壁纸与动态微粒', children: [] },
            { id: 'b1-2', text: '6 轨自然白噪音 + 纯音乐混音', children: [] },
            { id: 'b1-3', text: 'Windows 进程级勿扰静音', children: [] },
          ],
        },
        {
          id: 'b2',
          text: '任务与习惯',
          color: '#10b981',
          children: [
            { id: 'b2-1', text: '四象限优先级规划', children: [] },
            { id: 'b2-2', text: '子任务自动算完成率', children: [] },
            { id: 'b2-3', text: '365 天签到热力图', children: [] },
          ],
        },
        {
          id: 'b3',
          text: '知识沉淀',
          color: '#8b5cf6',
          children: [
            { id: 'b3-1', text: '双链 Markdown 本地笔记', children: [] },
            { id: 'b3-2', text: '导图 ↔ Markdown 一键互转', children: [] },
            { id: 'b3-3', text: 'AI 60 秒零编译插件工坊', children: [] },
          ],
        },
      ],
    },
  };
  fs.writeFileSync(
    path.join(paths.mindmapsDir, 'mm-starter.mindmap.json'),
    JSON.stringify(starterMindMap, null, 2),
    'utf-8'
  );

  // 3. Starter Flowchart
  const starterFlow: FlowchartDoc = {
    id: 'fc-starter',
    title: '高效深度工作闭环流程',
    createdAt: now,
    updatedAt: now,
    nodes: [
      { id: 'n1', type: 'pill', position: { x: 240, y: 20 }, data: { label: '晨间签到与选定核心任务', color: '#0284c7' } },
      { id: 'n2', type: 'process', position: { x: 240, y: 120 }, data: { label: '绑定待办并开启 25 分钟沉浸自习室', color: '#0ea5e9' } },
      { id: 'n3', type: 'decision', position: { x: 240, y: 230 }, data: { label: '本轮任务是否完成？', color: '#f59e0b' } },
      { id: 'n4', type: 'process', position: { x: 60, y: 360 }, data: { label: '短休 5 分钟后进入下一番茄钟', color: '#6366f1' } },
      { id: 'n5', type: 'pill', position: { x: 400, y: 360 }, data: { label: '勾选子任务并沉淀双链笔记', color: '#10b981' } },
    ],
    edges: [
      { id: 'e1', source: 'n1', target: 'n2', animated: true },
      { id: 'e2', source: 'n2', target: 'n3' },
      { id: 'e3', source: 'n3', target: 'n4', label: '继续推进' },
      { id: 'e4', source: 'n4', target: 'n2' },
      { id: 'e5', source: 'n3', target: 'n5', label: '已完成' },
    ],
  };
  fs.writeFileSync(
    path.join(paths.flowchartsDir, 'fc-starter.flowchart.json'),
    JSON.stringify(starterFlow, null, 2),
    'utf-8'
  );

  // 4. Starter Todos
  const todos = [
    {
      id: 'todo-1',
      title: '体验一次 25 分钟沉浸自习室专注',
      description: '挑选喜欢的书房壁纸，混搭细雨或海浪白噪音，感受全屏心流模式。',
      quadrant: 1,
      subtasks: ['选择书房壁纸与动态微粒', '调节白噪音音量并开始专注'],
    },
    {
      id: 'todo-2',
      title: '整理本周核心学习与写作计划',
      description: '使用四象限区分轻重缓急，并拆分可执行子任务。',
      quadrant: 2,
      subtasks: ['列出 3 件最重要的长期目标', '为重要任务设定截止日期'],
    },
    {
      id: 'todo-3',
      title: '试试用 AI 插件工坊打造专属小工具',
      description: '例如考研/论文倒数日、每日三问复盘卡片或词汇听写本。',
      quadrant: 2,
      subtasks: ['打开插件中心查看示范插件'],
    },
  ];

  for (const t of todos) {
    db.run(
      `INSERT OR IGNORE INTO todos (id, title, description, quadrant, completed, due_date, tags_json, focus_minutes, created_at, updated_at)
       VALUES (?, ?, ?, ?, 0, ?, ?, 0, ?, ?)`,
      [t.id, t.title, t.description, t.quadrant, now.slice(0, 10), JSON.stringify(['入门']), now, now]
    );
    t.subtasks.forEach((st, idx) => {
      db.run(
        `INSERT OR IGNORE INTO todo_subtasks (id, todo_id, title, completed, sort_order) VALUES (?, ?, ?, 0, ?)`,
        [`${t.id}-s${idx}`, t.id, st, idx]
      );
    });
  }

  fs.writeFileSync(marker, now, 'utf-8');
}
