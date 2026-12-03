import type { DatabaseSync } from 'node:sqlite';

export class Cache {
  readonly #database: DatabaseSync;

  constructor(database: DatabaseSync) {
    this.#database = database;
  }

  get<Value>(key: string, maxAgeMs: number): Value | undefined {
    const row = this.#database
      .prepare('SELECT value FROM cache WHERE key = ? AND stored_at > ?')
      .get(key, Date.now() - maxAgeMs) as { value: string } | undefined;
    return row ? (JSON.parse(row.value) as Value) : undefined;
  }

  set(key: string, value: unknown): void {
    this.#database
      .prepare(
        'INSERT OR REPLACE INTO cache (key, value, stored_at) VALUES (?, ?, ?)',
      )
      .run(key, JSON.stringify(value), Date.now());
  }

  prune(maxAgeMs: number): void {
    this.#database
      .prepare('DELETE FROM cache WHERE stored_at < ?')
      .run(Date.now() - maxAgeMs);
  }
}
