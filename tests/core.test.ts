import { describe, expect, it } from 'vitest';
import { getThemeCssVars, THEME_PRESETS } from '../src/core/themes';
import {
  addChildNode,
  addSiblingNode,
  deleteTreeNode,
  markdownToMindMap,
  mindMapToMarkdown,
} from '../src/modules/mindmap/markdownBridge';
import {
  countWordsAndReadingMinutes,
  decodeUtf8Base64,
  detectWikiLinkTrigger,
  extractOutline,
  extractWikiLinks,
  markdownToHtml,
} from '../src/modules/notes/markdownCodec';
import { computeFocusInsights } from '../src/modules/checkin/focusInsights';
import { extractFlashcardsFromMarkdown } from '../src/modules/notes/noteConverters';
import {
  flowchartToMermaid,
  mermaidToFlowchart,
} from '../src/modules/flowchart/flowchartMermaid';
import JSZip from 'jszip';
import { WorkbenchDatabase } from '../electron/db/database';
import { BUILTIN_PLUGINS } from '../electron/plugins/builtinExamples';
import { compareSemver } from '../electron/services/updateChecker';
import { formatApa7, formatGbt7714 } from '../electron/services/zoteroReader';
import { computeNextDueDate } from '../electron/utils/recurrence';
import {
  buildStandaloneNoteHtml,
  serializeMindMapToFreeMindXml,
  serializeMindMapToMarkdown,
} from '../electron/utils/mindmapExporter';
import {
  parseFreeMindXml,
  parseJsonToMindMapTree,
  parseMarkdownToMindMapTree,
  parseXMindBufferToMindMap,
} from '../electron/utils/mindmapImporter';

describe('QuietSill Core Modules', () => {
  it('converts mind map to markdown and back cleanly', () => {
    const sample = {
      id: 'root',
      text: '研究设计',
      children: [
        {
          id: 'b1',
          text: '定量部分',
          children: [{ id: 'b1-1', text: '分层抽样', children: [] }],
        },
        {
          id: 'b2',
          text: '质性部分',
          children: [{ id: 'b2-1', text: '半结构访谈', children: [] }],
        },
      ],
    };
    const md = mindMapToMarkdown(sample);
    expect(md).toContain('# 研究设计');
    expect(md).toContain('## 定量部分');
    expect(md).toContain('- 分层抽样');

    const rebuilt = markdownToMindMap(md);
    expect(rebuilt.text).toBe('研究设计');
    expect(rebuilt.children).toHaveLength(2);
    expect(rebuilt.children[0].children[0].text).toBe('分层抽样');
  });

  it('adds child, adds sibling, and deletes nodes immutably', () => {
    const root = { id: 'root', text: '中心', children: [] };
    const r1 = addChildNode(root, 'root', '节点A');
    expect(r1.root.children).toHaveLength(1);
    const r2 = addSiblingNode(r1.root, r1.createdId, '节点B');
    expect(r2.root.children).toHaveLength(2);
    const r3 = deleteTreeNode(r2.root, r1.createdId);
    expect(r3.children).toHaveLength(1);
    expect(r3.children[0].text).toBe('节点B');
  });

  it('extracts markdown outline and bidirectional wikilinks', () => {
    const md = `# 标题一\n引用 [[文献综述]] 与 [[研究方法|方法节]]\n## 第二节\n\`\`\`\n# 代码内忽略\n\`\`\`\n### 小节`;
    const outline = extractOutline(md);
    expect(outline.map((o) => o.text)).toEqual(['标题一', '第二节', '小节']);
    const links = extractWikiLinks(md);
    expect(links).toEqual(['文献综述', '研究方法']);
  });

  it('generates distinct light/dark CSS variables for all 6 themes', () => {
    expect(THEME_PRESETS).toHaveLength(6);
    const light = getThemeCssVars('island-blue', 'light');
    const dark = getThemeCssVars('island-blue', 'dark');
    expect(light['--surface-rgb']).not.toBe(dark['--surface-rgb']);
    expect(light['--accent-rgb']).toBeTruthy();
  });

  it('initializes in-memory SQLite database and persists checkins/todos/plugin_kv', async () => {
    const db = new WorkbenchDatabase(':memory:');
    await db.init();
    const now = new Date().toISOString();
    db.run(
      'INSERT INTO checkins (date, mood, note, focus_minutes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      ['2026-12-26', 'focused', '完成核心框架开发', 50, now, now]
    );
    const row = db.get<{ date: string; focus_minutes: number }>(
      'SELECT date, focus_minutes FROM checkins WHERE date = ?',
      ['2026-12-26']
    );
    expect(row?.focus_minutes).toBe(50);

    // Verify plugin_kv upsert + read
    db.run(
      `INSERT INTO plugin_kv (plugin_id, key, value_json, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(plugin_id, key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
      ['ebbinghaus-flashcards', 'cards', JSON.stringify([{ id: 'c1' }]), now]
    );
    const kv = db.get<{ value_json: string }>(
      'SELECT value_json FROM plugin_kv WHERE plugin_id = ? AND key = ?',
      ['ebbinghaus-flashcards', 'cards']
    );
    expect(JSON.parse(kv?.value_json ?? '[]')).toHaveLength(1);

    // Verify new tables: quick_memos, time_blocks, milestones, snippets
    db.run('INSERT INTO quick_memos (id, content, archived, created_at) VALUES (?, ?, 0, ?)', ['m1', '闪念测试', now]);
    db.run('INSERT INTO time_blocks (id, date, title, start_minute, duration_minutes, color, completed, created_at) VALUES (?, ?, ?, 540, 60, ?, 0, ?)', ['tb1', '2026-12-27', '文献阅读', '#0ea5e9', now]);
    db.run('INSERT INTO milestones (id, title, target_date, progress, color, note, created_at, updated_at) VALUES (?, ?, ?, 40, ?, ?, ?, ?)', ['ms1', '论文开题', '2027-03-01', '#10b981', '', now, now]);
    db.run('INSERT INTO snippets (id, title, category, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)', ['sn1', '三线表', '学术', '| A | B |', now, now]);

    expect(db.get<{ content: string }>('SELECT content FROM quick_memos WHERE id = ?', ['m1'])?.content).toBe('闪念测试');
    expect(db.get<{ start_minute: number }>('SELECT start_minute FROM time_blocks WHERE id = ?', ['tb1'])?.start_minute).toBe(540);
    expect(db.get<{ progress: number }>('SELECT progress FROM milestones WHERE id = ?', ['ms1'])?.progress).toBe(40);
    expect(db.get<{ title: string }>('SELECT title FROM snippets WHERE id = ?', ['sn1'])?.title).toBe('三线表');

    db.close();
  });

  it('builtin plugins have valid JS and modern space-separated RGB CSS syntax', () => {
    expect(BUILTIN_PLUGINS).toHaveLength(4);
    for (const p of BUILTIN_PLUGINS) {
      expect(p.html).not.toContain('rgba(var(--');
      expect(p.html).not.toContain('saved.length > 0');
      const scriptMatch = p.html.match(/<script>([\s\S]*?)<\/script>/);
      expect(scriptMatch).toBeTruthy();
      // Validate JS parses cleanly with zero syntax errors
      expect(() => new Function(scriptMatch![1])).not.toThrow();
    }
  });

  it('formats Zotero citations in GB/T 7714-2015 and APA 7th cleanly', () => {
    const gbt = formatGbt7714(['张三', '李四'], '教育公平的实证研究', '教育研究', '2025', '46', '3', '12-24', 'journalArticle');
    expect(gbt).toBe('张三, 李四. 教育公平的实证研究[J]. 教育研究, 2025, 46(3): 12-24.');
    const apa = formatApa7(['Bourdieu, P.'], '1986', 'The forms of capital', 'Handbook of Theory', '', '', '241-258', '10.1000/xyz');
    expect(apa).toContain('Bourdieu, P. (1986). The forms of capital.');
    expect(apa).toContain('https://doi.org/10.1000/xyz');
  });

  it('imports external MindMaps from Markdown, JSON, FreeMind (.mm) and XMind (.xmind)', async () => {
    const mdTree = parseMarkdownToMindMapTree('# 毕业论文\n## 文献综述\n- 教育社会学\n## 研究方法\n- 混合方法', '默认');
    expect(mdTree.text).toBe('毕业论文');
    expect(mdTree.children).toHaveLength(2);

    const jsonRes = parseJsonToMindMapTree(JSON.stringify({ title: '测试图', root: { text: '中心', children: [{ text: '分支1', children: [] }] } }), '默认');
    expect(jsonRes.title).toBe('测试图');
    expect(jsonRes.root.children[0].text).toBe('分支1');

    const mmRes = parseFreeMindXml('<map><node TEXT="课程框架"><node TEXT="第一章"/><node TEXT="第二章"><node TEXT="小节A"/></node></node></map>', '默认');
    expect(mmRes.root.text).toBe('课程框架');
    expect(mmRes.root.children[1].children[0].text).toBe('小节A');

    const zip = new JSZip();
    zip.file('content.json', JSON.stringify([{
      title: 'XMind导入测试',
      rootTopic: {
        title: '核心主题',
        children: { attached: [{ title: '子主题一' }, { title: '子主题二' }] },
      },
    }]));
    const buf = await zip.generateAsync({ type: 'nodebuffer' });
    const xmindRes = await parseXMindBufferToMindMap(buf, '默认');
    expect(xmindRes.title).toBe('XMind导入测试');
    expect(xmindRes.root.children).toHaveLength(2);
  });

  it('exports MindMap to FreeMind XML (.mm) & Markdown and builds standalone Note HTML', () => {
    const sample = {
      id: 'root',
      text: '研究设计 & 方法',
      children: [
        { id: 'c1', text: '定量分析', children: [{ id: 'c1-1', text: '多元回归', children: [] }] },
        { id: 'c2', text: '质性访谈', children: [] },
      ],
    };
    const mmXml = serializeMindMapToFreeMindXml(sample);
    expect(mmXml).toContain('TEXT="研究设计 &amp; 方法"');
    const roundTrip = parseFreeMindXml(mmXml, '默认');
    expect(roundTrip.root.text).toBe('研究设计 & 方法');
    expect(roundTrip.root.children[0].children[0].text).toBe('多元回归');

    const md = serializeMindMapToMarkdown(sample);
    expect(md).toContain('# 研究设计 & 方法');
    expect(md).toContain('## 定量分析');

    const html = buildStandaloneNoteHtml('测试笔记', '<h1>测试</h1>');
    expect(html).toContain('<title>测试笔记</title>');
    expect(html).toContain('<h1>测试</h1>');
  });

  it('converts Flowchart to Mermaid and parses Mermaid back accurately', () => {
    const nodes = [
      { id: 'start', type: 'pill', position: { x: 0, y: 0 }, data: { label: '选题确定' } },
      { id: 'lit', type: 'process', position: { x: 0, y: 100 }, data: { label: '文献综述' } },
      { id: 'check', type: 'decision', position: { x: 0, y: 200 }, data: { label: '样本充足？' } },
    ];
    const edges = [
      { id: 'e1', source: 'start', target: 'lit' },
      { id: 'e2', source: 'lit', target: 'check', label: '进入检验' },
    ];
    const mmd = flowchartToMermaid(nodes, edges, 'LR');
    expect(mmd).toContain('flowchart LR');
    expect(mmd).toContain('start(["选题确定"])');
    expect(mmd).toContain('check{"样本充足？"}');
    expect(mmd).toContain('lit -->|"进入检验"| check');

    const parsed = mermaidToFlowchart(`\`\`\`mermaid\n${mmd}\n\`\`\``);
    expect(parsed.direction).toBe('LR');
    expect(parsed.nodes).toHaveLength(3);
    expect(parsed.nodes.find((n) => n.id === 'check')?.type).toBe('decision');
    expect(parsed.edges).toHaveLength(2);
    expect(parsed.edges[1].label).toBe('进入检验');
  });

  it('computes recurring todo next due dates and verifies todo recurrence/soft-delete columns', async () => {
    expect(computeNextDueDate('2026-12-28', 'daily', '2026-12-28')).toBe('2026-12-29');
    expect(computeNextDueDate('2026-12-28', 'weekly', '2026-12-28')).toBe('2027-01-04');
    // 2027-01-01 is Friday -> next weekday is Monday 2027-01-04
    expect(computeNextDueDate('2027-01-01', 'weekdays', '2027-01-01')).toBe('2027-01-04');
    // Jan 31 + 1 month clamps to Feb 28
    expect(computeNextDueDate('2027-01-31', 'monthly', '2027-01-31')).toBe('2027-02-28');

    const db = new WorkbenchDatabase(':memory:');
    await db.init();
    const cols = db.all<{ name: string }>('PRAGMA table_info(todos)').map((c) => c.name);
    expect(cols).toContain('recurrence');
    expect(cols).toContain('deleted_at');
    db.close();
  });

  it('extracts flashcards from Markdown notes (Q/A, bold terms, and headings)', () => {
    const md = `# 文学概论复习\n\n- **陌生化**：什克洛夫斯基提出，通过延缓感知恢复艺术感受力。\n\n问：什么是隐含读者？\n答：伊瑟尔提出的文本内部预设的接受结构。\n\n## 叙事视角\n分为零聚焦、内聚焦与外聚焦三种基本类型。`;
    const cards = extractFlashcardsFromMarkdown('文学概论复习', md);
    expect(cards.length).toBeGreaterThanOrEqual(3);
    expect(cards.some((c) => c.front === '陌生化')).toBe(true);
    expect(cards.some((c) => c.front.includes('隐含读者'))).toBe(true);
    expect(cards.some((c) => c.front === '叙事视角')).toBe(true);
  });

  it('compares semantic versions accurately for GitHub update checker', () => {
    expect(compareSemver('1.0.3', '1.0.2')).toBe(1);
    expect(compareSemver('v1.2.0', '1.1.9')).toBe(1);
    expect(compareSemver('1.0.2', 'v1.0.2')).toBe(0);
    expect(compareSemver('1.0.1', '1.0.2')).toBe(-1);
  });

  it('counts CJK + Latin words and reading minutes cleanly for Markdown notes', () => {
    const md = '# 社会学理论\n布迪厄提出了 **Habitus** 与 `Capital` 概念。\n```ts\nconst ignored = 123;\n```';
    const stats = countWordsAndReadingMinutes(md);
    expect(stats.cjkChars).toBe(14);
    expect(stats.latinWords).toBe(1); // Habitus (`Capital` in inline code is stripped)
    expect(stats.words).toBe(15);
    expect(stats.readingMinutes).toBe(1);
  });

  it('computes 24-hour focus insights, golden peak window, and task breakdown', () => {
    const now = new Date('2026-12-28T15:00:00');
    const mkIso = (dateStr: string) => new Date(dateStr).toISOString();
    const sessions = [
      {
        id: 'p1',
        mode: 'countdown' as const,
        phase: 'work' as const,
        durationMinutes: 50,
        todoId: 't1',
        todoTitle: '文学概论复习',
        completed: true,
        startedAt: mkIso('2026-12-28T20:10:00'),
        endedAt: mkIso('2026-12-28T21:00:00'),
      },
      {
        id: 'p2',
        mode: 'countdown' as const,
        phase: 'work' as const,
        durationMinutes: 25,
        todoId: 't1',
        todoTitle: '文学概论复习',
        completed: true,
        startedAt: mkIso('2026-12-28T21:05:00'),
        endedAt: mkIso('2026-12-28T21:30:00'),
      },
      {
        id: 'p3',
        mode: 'countdown' as const,
        phase: 'work' as const,
        durationMinutes: 25,
        todoId: null,
        todoTitle: null,
        completed: true,
        startedAt: mkIso('2026-12-27T09:00:00'),
        endedAt: mkIso('2026-12-27T09:25:00'),
      },
    ];
    const insights = computeFocusInsights(sessions, 7, now.getTime());
    expect(insights.totalMinutes).toBe(100);
    expect(insights.longestSessionMinutes).toBe(50);
    expect(insights.peakWindowLabel).toBe('20:00 – 22:00');
    expect(insights.byTask[0].name).toBe('文学概论复习');
    expect(insights.byTask[0].percent).toBe(75);
    expect(insights.byTask[1].name).toBe('自由专注');
    expect(insights.byTask[1].percent).toBe(25);
  });

  it('detects [[ wiki-link autocomplete trigger and renders Mermaid placeholders + clickable wiki-links', () => {
    const sample = '参考 [[文学概';
    const t1 = detectWikiLinkTrigger(sample, sample.length);
    expect(t1).toEqual({ query: '文学概', startIdx: 3, cursorPos: 8 });
    expect(detectWikiLinkTrigger('已完成 [[文学概论]] 继续写', 16)).toBeNull();
    expect(detectWikiLinkTrigger('第一行 [[未闭合\n第二行正常文字', 16)).toBeNull();

    const md = '关联 [[文献综述|综述节]] 与 `[[代码内忽略]]`\n\n```mermaid\nflowchart TD\n  A["开始"] --> B["结束"]\n```';
    const html = markdownToHtml(md);
    expect(html).toContain('data-wikilink="文献综述"');
    expect(html).toContain('>综述节</a>');
    expect(html).toContain('<code>[[代码内忽略]]</code>');
    const b64Match = html.match(/data-mermaid-b64="([^"]+)"/);
    expect(b64Match).toBeTruthy();
    expect(decodeUtf8Base64(b64Match![1])).toContain('A["开始"] --> B["结束"]');
  });
});
