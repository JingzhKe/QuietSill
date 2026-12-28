export interface ExtractedFlashcard {
  front: string;
  back: string;
}

function cleanMdInline(text: string): string {
  return text
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, p1, p2) => (p2 || p1).trim())
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts study flashcards from a Markdown note or a highlighted selection.
 * Recognizes:
 * 1) Explicit Q:/A: or 问：/答： pairs
 * 2) Bold term definitions like `- **概念**：解释` or `**术语**：说明`
 * 3) Markdown heading sections (`## / ### 标题` + body)
 * 4) Fallback to a single card from the selection or note title/body
 */
export function extractFlashcardsFromMarkdown(
  noteTitle: string,
  content: string,
  selection?: string
): ExtractedFlashcard[] {
  const source = (selection && selection.trim().length > 0 ? selection : content).trim();
  if (!source) return [];

  const cards: ExtractedFlashcard[] = [];
  const seen = new Set<string>();

  const pushCard = (frontRaw: string, backRaw: string) => {
    const front = cleanMdInline(frontRaw).slice(0, 160);
    const back = cleanMdInline(backRaw).slice(0, 500);
    if (!front || !back) return;
    const key = front.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    cards.push({ front, back });
  };

  // 1) Q/A pairs
  const qaRe = /(?:^|\n)(?:Q|问)\s*[:：]\s*(.+?)\r?\n(?:A|答)\s*[:：]\s*([^\n]+(?:\r?\n(?!(?:Q|问)\s*[:：]|#).*)*)/gi;
  let qm: RegExpExecArray | null;
  while ((qm = qaRe.exec(source)) !== null) {
    pushCard(qm[1], qm[2]);
  }

  // 2) Bold term definitions: `- **Term**：Definition` or `**Term**: Definition`
  const defLines = source.split(/\r?\n/);
  for (const line of defLines) {
    const dm = line.match(/^\s*(?:[-*+]\s+|\d+\.\s+)?\*\*([^*]{2,60})\*\*\s*[:：\-—]\s*(.{4,})$/);
    if (dm) {
      pushCard(dm[1], dm[2]);
    }
  }

  // 3) Heading sections (## / ### / ####)
  const sections = source.split(/(?=^#{2,4}\s+)/m);
  for (const sec of sections) {
    const hm = sec.match(/^#{2,4}\s+(.+?)\r?\n([\s\S]+)$/);
    if (!hm) continue;
    const heading = hm[1].trim();
    const body = hm[2]
      .split(/\r?\n/)
      .map((l) => l.replace(/^\s*[-*+]\s+/, '• ').trim())
      .filter((l) => l.length > 0 && !l.startsWith('#'))
      .join('；');
    if (body.length >= 4) {
      pushCard(heading, body);
    }
  }

  // 4) Fallback: single card from selection or note
  if (cards.length === 0) {
    const lines = source
      .split(/\r?\n/)
      .map((l) => l.replace(/^#+\s+/, '').trim())
      .filter(Boolean);
    if (lines.length >= 2) {
      pushCard(lines[0], lines.slice(1).join(' '));
    } else if (lines.length === 1) {
      pushCard(noteTitle || '笔记要点', lines[0]);
    }
  }

  return cards.slice(0, 30);
}
