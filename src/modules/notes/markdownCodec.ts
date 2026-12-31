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

function encodeUtf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

export function decodeUtf8Base64(b64: string): string {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function escapeHtmlAttr(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function markdownToHtml(md: string): string {
  // 1) Extract fenced ```mermaid blocks into placeholders so marked & KaTeX don't mangle them
  const mermaidBlocks: string[] = [];
  const withoutMermaid = md.replace(
    /```mermaid\s*\r?\n([\s\S]*?)```/gi,
    (_m, code: string) => {
      const idx = mermaidBlocks.length;
      mermaidBlocks.push(code.trim());
      return `\n\nQS_MERMAID_BLOCK_${idx}_PLACEHOLDER\n\n`;
    }
  );

  // 2) Render block & inline KaTeX before marked
  const withMath = withoutMermaid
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

  let html = marked.parse(withMath, { async: false }) as string;

  // 3) Render clickable [[WikiLinks]] outside <code>/<pre> tags
  html = html.replace(/(<pre[\s\S]*?<\/pre>|<code[\s\S]*?<\/code>)|\[\[([^\]|#]+)(?:\|([^\]]+))?\]\]/g, (match, codeTag, target, alias) => {
    if (codeTag) return codeTag;
    const cleanTarget = String(target || '').trim();
    const label = String(alias || cleanTarget).trim();
    if (!cleanTarget) return match;
    return `<a href="#" data-wikilink="${escapeHtmlAttr(cleanTarget)}" class="qs-wikilink inline-flex items-center rounded-md bg-sky-500/15 px-1.5 py-0.5 text-sky-600 dark:text-sky-400 no-underline hover:bg-sky-500 hover:text-white transition font-medium">${escapeHtmlAttr(label)}</a>`;
  });

  // 4) Re-inject Mermaid diagram containers
  mermaidBlocks.forEach((code, idx) => {
    const b64 = encodeUtf8Base64(code);
    const placeholderRe = new RegExp(
      `(?:<p>)?QS_MERMAID_BLOCK_${idx}_PLACEHOLDER(?:</p>)?`,
      'g'
    );
    html = html.replace(
      placeholderRe,
      `<div class="qs-mermaid-host my-4 flex min-h-[72px] items-center justify-center overflow-x-auto rounded-xl border border-slate-300/60 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/60 p-4" data-mermaid-b64="${b64}"><span class="text-xs text-slate-400">正在渲染 Mermaid 图表...</span></div>`
    );
  });

  return html;
}

export interface WikiLinkTrigger {
  query: string;
  startIdx: number; // index right at `[[`
  cursorPos: number;
}

export function detectWikiLinkTrigger(content: string, cursorPos: number): WikiLinkTrigger | null {
  const safeCursor = Math.max(0, Math.min(cursorPos, content.length));
  const before = content.slice(0, safeCursor);
  const lastLineBreak = before.lastIndexOf('\n');
  const linePrefix = before.slice(lastLineBreak + 1);
  const openInLine = linePrefix.lastIndexOf('[[');
  if (openInLine === -1) return null;
  const afterOpen = linePrefix.slice(openInLine + 2);
  if (afterOpen.includes(']]') || afterOpen.includes('[')) return null;
  return {
    query: afterOpen,
    startIdx: lastLineBreak + 1 + openInLine,
    cursorPos: safeCursor,
  };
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

export function countWordsAndReadingMinutes(md: string): {
  words: number;
  cjkChars: number;
  latinWords: number;
  readingMinutes: number;
} {
  const cleaned = md
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_~\-|]/g, ' ');

  const cjkMatches = cleaned.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) ?? [];
  const latinMatches = cleaned
    .replace(/[\u4e00-\u9fff\u3400-\u4dbf]/g, ' ')
    .match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) ?? [];

  const cjkChars = cjkMatches.length;
  const latinWords = latinMatches.length;
  const words = cjkChars + latinWords;
  const readingMinutes = words === 0 ? 0 : Math.max(1, Math.ceil(cjkChars / 320 + latinWords / 200));
  return { words, cjkChars, latinWords, readingMinutes };
}
