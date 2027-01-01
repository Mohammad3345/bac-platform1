import { getConfig } from "./config";
import type { CollectionName } from "./types";

type Doc = { id: string } & Record<string, unknown>;

type CacheEntry = { rows: Doc[]; at: number };

const GLOBAL = globalThis as unknown as {
  __bacMemory?: Map<CollectionName, Doc[]>;
  __bacCache?: Map<CollectionName, CacheEntry>;
  __bacPool?: unknown;
  __bacPgReady?: Promise<void>;
};

const memory: Map<CollectionName, Doc[]> = (GLOBAL.__bacMemory ??= new Map());
const cache: Map<CollectionName, CacheEntry> = (GLOBAL.__bacCache ??= new Map());
const CACHE_TTL_MS = 700;

function usePostgres(): boolean {
  return getConfig().databaseUrl.length > 0;
}

async function getPool() {
  if (GLOBAL.__bacPool) return GLOBAL.__bacPool as import("pg").Pool;
  const { Pool } = await import("pg");
  const pool = new Pool({
    connectionString: getConfig().databaseUrl,
    ssl: getConfig().databaseUrl.includes("sslmode=require")
      ? { rejectUnauthorized: false }
      : undefined,
    max: 3,
  });
  GLOBAL.__bacPool = pool;
  return pool;
}

async function ensurePgTable(): Promise<void> {
  if (GLOBAL.__bacPgReady) return GLOBAL.__bacPgReady;
  GLOBAL.__bacPgReady = (async () => {
    const pool = await getPool();
    await pool.query(`
      CREATE TABLE IF NOT EXISTS bac_store (
        collection text PRIMARY KEY,
        data jsonb NOT NULL,
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
  })();
  try {
    await GLOBAL.__bacPgReady;
  } catch (error) {
    GLOBAL.__bacPgReady = undefined;
    throw error;
  }
}

/** قراءة مجموعة كاملة (نسخة مستقلة) */
export async function loadCollection<T extends Doc>(name: CollectionName): Promise<T[]> {
  const cached = cache.get(name);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return JSON.parse(JSON.stringify(cached.rows)) as T[];
  }

  let rows: Doc[] = [];

  if (usePostgres()) {
    try {
      await ensurePgTable();
      const pool = await getPool();
      const res = await pool.query<{ data: Doc[] }>(
        "SELECT data FROM bac_store WHERE collection = $1",
        [name],
      );
      rows = Array.isArray(res.rows[0]?.data) ? res.rows[0].data : [];
    } catch (error) {
      console.error("[store] فشل القراءة من Postgres، سيتم استخدام المخزن الداخلي:", error);
      rows = memory.get(name) ?? [];
    }
  } else {
    rows = memory.get(name) ?? [];
  }

  cache.set(name, { rows, at: Date.now() });
  return JSON.parse(JSON.stringify(rows)) as T[];
}

/** كتابة مجموعة كاملة */
export async function saveCollection<T extends Doc>(
  name: CollectionName,
  rows: T[],
): Promise<void> {
  memory.set(name, rows as unknown as Doc[]);
  cache.set(name, { rows: rows as unknown as Doc[], at: Date.now() });

  if (usePostgres()) {
    try {
      await ensurePgTable();
      const pool = await getPool();
      await pool.query(
        `INSERT INTO bac_store (collection, data, updated_at)
         VALUES ($1, $2::jsonb, now())
         ON CONFLICT (collection)
         DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
        [name, JSON.stringify(rows)],
      );
    } catch (error) {
      console.error("[store] فشل الحفظ في Postgres (تم الحفظ محليًا فقط):", error);
    }
  }
}

export function invalidateCache(name?: CollectionName): void {
  if (name) cache.delete(name);
  else cache.clear();
}

export function storageDriver(): "postgres" | "memory" {
  return usePostgres() ? "postgres" : "memory";
}
