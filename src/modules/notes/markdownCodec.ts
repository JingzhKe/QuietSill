import katex from 'katex';
import { marked } from 'marked';
import TurndownService from 'turndown';
import { gfm } from 'turndown-plugin-gfm';

const turndown = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  bulletListMarker: '-',
});
turndown.use(gfm);

export function markdownToHtml(md: string): string {
  // Render block & inline KaTeX before marked
  const withMath = md
    .replace(/\$\$([\s\S]+?)\$\$/g, (_m, expr: string) => {
      try {
        return `<div class="katex-block my-3 overflow-x-auto">${katex.renderToString(expr.trim(), {
          displayMode: true,
          throwOnError: false,
        })}</div>`;
      } catch {
        return `<pre>${expr}</pre>`;
      }
    })
    .replace(/(^|[^\\])\$([^\n$]+?)\$/g, (_m, prefix: string, expr: string) => {
      try {
        return `${prefix}${katex.renderToString(expr.trim(), {
          displayMode: false,
          throwOnError: false,
        })}`;
      } catch {
        return `${prefix}$${expr}$`;
      }
    });

  return marked.parse(withMath, { async: false }) as string;
}

export function htmlToMarkdown(html: string): string {
  return turndown.turndown(html);
}

export interface OutlineItem {
  level: number;
  text: string;
  line: number;
}

export function extractOutline(md: string): OutlineItem[] {
  const out: OutlineItem[] = [];
  const lines = md.split(/\r?\n/);
  let inCode = false;
  lines.forEach((line, idx) => {
    if (line.trim().startsWith('```')) {
      inCode = !inCode;
      return;
    }
    if (inCode) return;
    const m = line.match(/^(#{1,4})\s+(.+)$/);
    if (m) {
      out.push({ level: m[1].length, text: m[2].trim(), line: idx + 1 });
    }
  });
  return out;
}

export function extractWikiLinks(md: string): string[] {
  const matches = md.match(/\[\[([^\]|#]+)(?:[|#][^\]]+)?\]\]/g) ?? [];
  return Array.from(
    new Set(matches.map((m) => m.slice(2, -2).split(/[|#]/)[0].trim()).filter(Boolean))
  );
}
