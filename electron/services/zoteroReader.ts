import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import initSqlJs from 'sql.js';
import type { ZoteroItemHit, ZoteroStatus } from '../../src/types/workbench';

/**
 * Strictly READ-ONLY Zotero local library reader.
 * Copies zotero.sqlite to an isolated temp snapshot before opening in sql.js
 * so the live Zotero database is NEVER locked, modified, or written to.
 */
export class ZoteroReadOnlyReader {
  private defaultDbPath(): string {
    return path.join(os.homedir(), 'Zotero', 'zotero.sqlite');
  }

  resolveDbPath(customPath?: string): string {
    if (customPath && customPath.trim()) return customPath.trim();
    return this.defaultDbPath();
  }

  getStatus(customPath?: string): ZoteroStatus {
    const dbPath = this.resolveDbPath(customPath);
    const exists = fs.existsSync(dbPath);
    let sizeMb = 0;
    let mtime = '';
    if (exists) {
      try {
        const st = fs.statSync(dbPath);
        sizeMb = Number((st.size / (1024 * 1024)).toFixed(2));
        mtime = st.mtime.toISOString();
      } catch {}
    }
    return {
      available: exists,
      dbPath,
      sizeMb,
      lastModified: mtime,
    };
  }

  private resolveWasm(): string | undefined {
    return [
      path.join(__dirname, 'sql-wasm.wasm'),
      path.resolve(process.cwd(), 'dist-electron', 'sql-wasm.wasm'),
      path.resolve(process.cwd(), 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
    ].find((p) => fs.existsSync(p));
  }

  async search(query: string, limit = 30, customPath?: string): Promise<ZoteroItemHit[]> {
    const dbPath = this.resolveDbPath(customPath);
    if (!fs.existsSync(dbPath)) return [];

    // Copy to isolated temp snapshot for strict read-only safety
    const tmpSnap = path.join(os.tmpdir(), `quietsill_zotero_ro_${Date.now()}.sqlite`);
    try {
      fs.copyFileSync(dbPath, tmpSnap);
      const wasmPath = this.resolveWasm();
      const SQL = await initSqlJs(wasmPath ? { locateFile: () => wasmPath } : undefined);
      const buf = fs.readFileSync(tmpSnap);
      const zdb = new SQL.Database(buf);

      try {
        const term = query.trim();
        const likeTerm = `%${term}%`;

        // Query top-level non-attachment/non-note items with core metadata
        const sql = `
          SELECT
            i.itemID,
            i.key,
            it.typeName,
            MAX(CASE WHEN f.fieldName = 'title' THEN v.value END) AS title,
            MAX(CASE WHEN f.fieldName = 'date' THEN v.value END) AS dateVal,
            MAX(CASE WHEN f.fieldName = 'publicationTitle' THEN v.value END) AS journal,
            MAX(CASE WHEN f.fieldName = 'DOI' THEN v.value END) AS doi,
            MAX(CASE WHEN f.fieldName = 'volume' THEN v.value END) AS volume,
            MAX(CASE WHEN f.fieldName = 'issue' THEN v.value END) AS issue,
            MAX(CASE WHEN f.fieldName = 'pages' THEN v.value END) AS pages,
            MAX(CASE WHEN f.fieldName = 'publisher' THEN v.value END) AS publisher,
            i.dateModified
          FROM items i
          JOIN itemTypes it ON i.itemTypeID = it.itemTypeID
          LEFT JOIN itemData id ON i.itemID = id.itemID
          LEFT JOIN fields f ON id.fieldID = f.fieldID
          LEFT JOIN itemDataValues v ON id.valueID = v.valueID
          WHERE it.typeName NOT IN ('attachment', 'note', 'annotation')
            AND i.itemID NOT IN (SELECT itemID FROM deletedItems)
          GROUP BY i.itemID
          HAVING title IS NOT NULL AND (
            ? = ''
            OR lower(COALESCE(title, '')) LIKE lower(?)
            OR lower(COALESCE(journal, '')) LIKE lower(?)
            OR lower(COALESCE(dateVal, '')) LIKE lower(?)
            OR i.itemID IN (
              SELECT ic.itemID FROM itemCreators ic
              JOIN creators c ON ic.creatorID = c.creatorID
              WHERE lower(COALESCE(c.lastName, '') || ' ' || COALESCE(c.firstName, '')) LIKE lower(?)
            )
          )
          ORDER BY i.dateModified DESC
          LIMIT ?
        `;

        const stmt = zdb.prepare(sql);
        stmt.bind([term, likeTerm, likeTerm, likeTerm, likeTerm, limit]);
        const items: Array<{
          itemID: number;
          key: string;
          typeName: string;
          title: string;
          dateVal: string;
          journal: string;
          doi: string;
          volume: string;
          issue: string;
          pages: string;
          publisher: string;
        }> = [];
        while (stmt.step()) {
          const row = stmt.getAsObject() as Record<string, unknown>;
          items.push({
            itemID: Number(row.itemID),
            key: String(row.key ?? ''),
            typeName: String(row.typeName ?? 'journalArticle'),
            title: String(row.title ?? ''),
            dateVal: String(row.dateVal ?? ''),
            journal: String(row.journal ?? ''),
            doi: String(row.doi ?? ''),
            volume: String(row.volume ?? ''),
            issue: String(row.issue ?? ''),
            pages: String(row.pages ?? ''),
            publisher: String(row.publisher ?? ''),
          });
        }
        stmt.free();

        // Fetch creators for matched items
        const results: ZoteroItemHit[] = [];
        for (const item of items) {
          const cStmt = zdb.prepare(`
            SELECT c.lastName, c.firstName
            FROM itemCreators ic
            JOIN creators c ON ic.creatorID = c.creatorID
            WHERE ic.itemID = ?
            ORDER BY ic.orderIndex ASC
          `);
          cStmt.bind([item.itemID]);
          const authors: string[] = [];
          while (cStmt.step()) {
            const c = cStmt.getAsObject() as { lastName?: string; firstName?: string };
            const full = [c.lastName, c.firstName].filter(Boolean).join(
              /[\u4e00-\u9fa5]/.test(String(c.lastName ?? '')) ? '' : ', '
            );
            if (full) authors.push(full);
          }
          cStmt.free();

          const yearMatch = item.dateVal.match(/\d{4}/);
          const year = yearMatch ? yearMatch[0] : '';

          results.push({
            itemId: item.itemID,
            key: item.key,
            itemType: item.typeName,
            title: item.title,
            authors,
            year,
            journal: item.journal || item.publisher || '',
            volume: item.volume,
            issue: item.issue,
            pages: item.pages,
            doi: item.doi,
            gbt7714: formatGbt7714(authors, item.title, item.journal || item.publisher, year, item.volume, item.issue, item.pages, item.typeName),
            apa7: formatApa7(authors, year, item.title, item.journal || item.publisher, item.volume, item.issue, item.pages, item.doi),
          });
        }
        return results;
      } finally {
        zdb.close();
      }
    } finally {
      try {
        if (fs.existsSync(tmpSnap)) fs.unlinkSync(tmpSnap);
      } catch {}
    }
  }
}

export function formatGbt7714(
  authors: string[],
  title: string,
  source: string,
  year: string,
  volume: string,
  issue: string,
  pages: string,
  itemType: string
): string {
  const authorStr =
    authors.length === 0
      ? '佚名'
      : authors.length <= 3
      ? authors.join(', ')
      : `${authors.slice(0, 3).join(', ')}, 等`;
  const typeMark = itemType === 'book' ? '[M]' : itemType === 'thesis' ? '[D]' : '[J]';
  const volIssue = volume ? (issue ? `, ${volume}(${issue})` : `, ${volume}`) : issue ? `(${issue})` : '';
  const pagePart = pages ? `: ${pages}` : '';
  const srcPart = source ? `${source}, ` : '';
  return `${authorStr}. ${title}${typeMark}. ${srcPart}${year || 'n.d.'}${volIssue}${pagePart}.`;
}

export function formatApa7(
  authors: string[],
  year: string,
  title: string,
  source: string,
  volume: string,
  issue: string,
  pages: string,
  doi: string
): string {
  const rawAuthor =
    authors.length === 0
      ? 'Unknown'
      : authors.length === 1
      ? authors[0]
      : authors.length <= 2
      ? `${authors[0]} & ${authors[1]}`
      : `${authors[0]} et al.`;
  const authorStr = `${rawAuthor.replace(/\.+$/, '')}.`;
  const volIssue = volume ? (issue ? `, ${volume}(${issue})` : `, ${volume}`) : '';
  const pagePart = pages ? `, ${pages}` : '';
  const doiPart = doi ? ` https://doi.org/${doi.replace(/^https?:\/\/doi\.org\//i, '')}` : '';
  const srcPart = source ? ` *${source}*${volIssue}${pagePart}.` : '';
  return `${authorStr} (${year || 'n.d.'}). ${title}.${srcPart}${doiPart}`;
}

export const zoteroReader = new ZoteroReadOnlyReader();
