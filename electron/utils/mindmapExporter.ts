import type { MindMapNodeData } from '../../src/types/workbench';

export function serializeMindMapToMarkdown(root: MindMapNodeData): string {
  const lines: string[] = [`# ${root.text}`];
  const walk = (node: MindMapNodeData, depth: number) => {
    for (const child of node.children) {
      if (depth === 1) {
        lines.push(`\n## ${child.text}`);
      } else {
        const indent = '  '.repeat(Math.max(0, depth - 2));
        lines.push(`${indent}- ${child.text}`);
      }
      walk(child, depth + 1);
    }
  };
  walk(root, 1);
  return lines.join('\n') + '\n';
}

function escapeXmlAttr(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function serializeMindMapToFreeMindXml(root: MindMapNodeData): string {
  const renderNode = (node: MindMapNodeData, indent: string): string => {
    const attr = `TEXT="${escapeXmlAttr(node.text)}"`;
    if (!node.children || node.children.length === 0) {
      return `${indent}<node ${attr} />`;
    }
    const inner = node.children.map((c) => renderNode(c, `${indent}  `)).join('\n');
    return `${indent}<node ${attr}>\n${inner}\n${indent}</node>`;
  };
  return `<?xml version="1.0" encoding="UTF-8"?>\n<map version="1.0.1">\n${renderNode(root, '  ')}\n</map>\n`;
}

export function buildStandaloneNoteHtml(title: string, renderedBodyHtml: string): string {
  const safeTitle = escapeXmlAttr(title || 'QuietSill 笔记');
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${safeTitle}</title>
<style>
  @page { size: A4; margin: 20mm 18mm; }
  body {
    max-width: 820px;
    margin: 0 auto;
    padding: 32px 24px;
    font-family: "Segoe UI Variable", "PingFang SC", "Microsoft YaHei UI", -apple-system, sans-serif;
    color: #0f172a;
    background: #ffffff;
    line-height: 1.8;
    font-size: 15px;
  }
  h1 { font-size: 26px; border-bottom: 1px solid #e2e8f0; padding-bottom: 10px; margin-top: 0; }
  h2 { font-size: 20px; margin-top: 26px; }
  h3 { font-size: 17px; margin-top: 20px; }
  p { margin: 10px 0; }
  blockquote {
    margin: 14px 0;
    padding: 8px 16px;
    border-left: 3px solid #0284c7;
    background: #f8fafc;
    color: #334155;
  }
  code {
    font-family: "Cascadia Code", "JetBrains Mono", Consolas, monospace;
    background: #f1f5f9;
    padding: 2px 5px;
    border-radius: 4px;
    font-size: 0.9em;
  }
  pre {
    background: #0f172a;
    color: #e2e8f0;
    padding: 14px 16px;
    border-radius: 10px;
    overflow-x: auto;
    line-height: 1.55;
  }
  pre code { background: transparent; padding: 0; color: inherit; }
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 16px 0;
    font-size: 14px;
  }
  th, td {
    border-top: 1px solid #cbd5e1;
    border-bottom: 1px solid #cbd5e1;
    padding: 7px 10px;
    text-align: left;
  }
  thead th {
    border-top: 2px solid #0f172a;
    border-bottom: 1.5px solid #0f172a;
    font-weight: 700;
  }
  tbody tr:last-child td { border-bottom: 2px solid #0f172a; }
  img { max-width: 100%; border-radius: 8px; }
  .footer-meta {
    margin-top: 36px;
    padding-top: 12px;
    border-top: 1px solid #e2e8f0;
    font-size: 11px;
    color: #94a3b8;
    text-align: right;
  }
</style>
</head>
<body>
  ${renderedBodyHtml}
  <div class="footer-meta">Exported from QuietSill · ${new Date().toISOString().slice(0, 10)}</div>
</body>
</html>`;
}
