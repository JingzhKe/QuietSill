import fs from 'node:fs';
import path from 'node:path';
import initSqlJs, { type Database, type SqlValue } from 'sql.js';

export class WorkbenchDatabase {
  private db!: Database;
  private dbPath: string;
  private wasmPath?: string;
  private saveTimer: NodeJS.Timeout | null = null;

  constructor(dbPath: string) {
    this.dbPath = dbPath;
  }

  async init(wasmPath?: string): Promise<void> {
    if (wasmPath) this.wasmPath = wasmPath;
    const resolvedWasm =
      this.wasmPath ??
      [
        path.join(__dirname, 'sql-wasm.wasm'),
        path.resolve(process.cwd(), 'dist-electron', 'sql-wasm.wasm'),
        path.resolve(process.cwd(), 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
      ].find((p) => fs.existsSync(p));

    const SQL = await initSqlJs(
      resolvedWasm ? { locateFile: () => resolvedWasm } : undefined
    );

    if (this.dbPath !== ':memory:' && fs.existsSync(this.dbPath)) {
      const buf = fs.readFileSync(this.dbPath);
      this.db = new SQL.Database(buf);
    } else {
      this.db = new SQL.Database();
    }

    this.migrate();
    this.flush();
  }

  async reload(): Promise<void> {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    if (this.db) {
      try {
        this.db.close();
      } catch {}
    }
    await this.init(this.wasmPath);
  }

  async switchPath(nextDbPath: string): Promise<void> {
    this.flush();
    if (this.db) {
      try {
        this.db.close();
      } catch {}
    }
    this.dbPath = nextDbPath;
    await this.init(this.wasmPath);
  }

  private migrate(): void {
    this.db.run(`
      CREATE TABLE IF NOT EXISTS checkins (
        date TEXT PRIMARY KEY,
        mood TEXT NOT NULL DEFAULT 'focused',
        note TEXT NOT NULL DEFAULT '',
        focus_minutes INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS todos (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        quadrant INTEGER NOT NULL DEFAULT 2,
        completed INTEGER NOT NULL DEFAULT 0,
        due_date TEXT,
        tags_json TEXT NOT NULL DEFAULT '[]',
        focus_minutes INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS todo_subtasks (
        id TEXT PRIMARY KEY,
        todo_id TEXT NOT NULL,
        title TEXT NOT NULL,
        completed INTEGER NOT NULL DEFAULT 0,
        sort_order INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (todo_id) REFERENCES todos(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS pomodoro_sessions (
        id TEXT PRIMARY KEY,
        mode TEXT NOT NULL DEFAULT 'countdown',
        phase TEXT NOT NULL DEFAULT 'work',
        duration_minutes INTEGER NOT NULL DEFAULT 25,
        todo_id TEXT,
        todo_title TEXT,
        completed INTEGER NOT NULL DEFAULT 1,
        started_at TEXT NOT NULL,
        ended_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS plugin_kv (
        plugin_id TEXT NOT NULL,
        key TEXT NOT NULL,
        value_json TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (plugin_id, key)
      );

      CREATE TABLE IF NOT EXISTS quick_memos (
        id TEXT PRIMARY KEY,
        content TEXT NOT NULL,
        archived INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS time_blocks (
        id TEXT PRIMARY KEY,
        date TEXT NOT NULL,
        title TEXT NOT NULL,
        start_minute INTEGER NOT NULL,
        duration_minutes INTEGER NOT NULL DEFAULT 60,
        color TEXT NOT NULL DEFAULT '#0ea5e9',
        todo_id TEXT,
        completed INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS milestones (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        target_date TEXT NOT NULL,
        progress INTEGER NOT NULL DEFAULT 0,
        color TEXT NOT NULL DEFAULT '#0ea5e9',
        note TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS snippets (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT '通用模板',
        content TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);

    // Additive column migrations for existing databases
    const todoCols = this.all<{ name: string }>('PRAGMA table_info(todos)').map((c) => c.name);
    if (!todoCols.includes('recurrence')) {
      this.db.run("ALTER TABLE todos ADD COLUMN recurrence TEXT NOT NULL DEFAULT 'none'");
    }
    if (!todoCols.includes('deleted_at')) {
      this.db.run('ALTER TABLE todos ADD COLUMN deleted_at TEXT');
    }
  }

  all<T extends Record<string, unknown>>(sql: string, params: SqlValue[] = []): T[] {
    const stmt = this.db.prepare(sql);
    try {
      stmt.bind(params);
      const rows: T[] = [];
      while (stmt.step()) {
        rows.push(stmt.getAsObject() as T);
      }
      return rows;
    } finally {
      stmt.free();
    }
  }

  get<T extends Record<string, unknown>>(sql: string, params: SqlValue[] = []): T | null {
    const rows = this.all<T>(sql, params);
    return rows.length > 0 ? rows[0] : null;
  }

  run(sql: string, params: SqlValue[] = []): void {
    this.db.run(sql, params);
    this.scheduleSave();
  }

  private scheduleSave(): void {
    if (this.dbPath === ':memory:') return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.flush();
    }, 200);
  }

  flush(): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    if (!this.db || this.dbPath === ':memory:') return;
    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    const data = this.db.export();
    fs.writeFileSync(this.dbPath, Buffer.from(data));
  }

  close(): void {
    this.flush();
    if (this.db) this.db.close();
  }
}
