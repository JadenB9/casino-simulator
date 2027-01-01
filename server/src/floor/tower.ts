// v7.1: the apartment tower. Every owner has a floor of their own (numbered in the order they
// bought, from floor 31 up), and anyone can ride up and visit it; only its owner changes what's
// in it. The floor keeps the tower in its own SQLite (it outlives every connection): each owner's
// name, step, the home pieces and guns they own (as the Worker read them from D1 at their last
// connect or purchase), which piece stands in each slot (or none: picked up) and, since v1.1,
// where the owner has moved each piece to.

import type { AptInfo } from '../../../shared/src/protocol.ts';
import { BUILT_IN, HOME_ITEMS, MOVABLE, STOWED, hasPiece, homeItem, placeOk, type HomePlace, type HomeSlot } from '../../../shared/src/estate.ts';
import { gunItem } from '../../../shared/src/arms.ts';

/** 2.2: an apartment's table just made isn't forgotten for this long, whoever finds it not there yet. */
const TABLE_NEW_MS = 8000;

/** The first owner's floor; each later owner's is the next one up. */
export const FIRST_FLOOR = 31;

type Row = {
  account_id: number;
  name: string;
  tier: number;
  floor: number;
  items: string;
  picks: string;
  places: string;
};

export class Tower {
  constructor(private readonly sql: SqlStorage) {
    sql.exec(`CREATE TABLE IF NOT EXISTS apartments (account_id INTEGER PRIMARY KEY, name TEXT NOT NULL, tier INTEGER NOT NULL, floor INTEGER NOT NULL, items TEXT NOT NULL, picks TEXT NOT NULL)`);
    // v1.1: where moved pieces stand (a tower from before has the column added)
    const cols = sql.exec<{ name: string }>(`PRAGMA table_info(apartments)`).toArray();
    if (!cols.some((c) => c.name === 'places')) sql.exec(`ALTER TABLE apartments ADD COLUMN places TEXT NOT NULL DEFAULT '{}'`);
    // 2.2: the game going on at each apartment's card table
    sql.exec(`CREATE TABLE IF NOT EXISTS apartment_tables (account_id INTEGER PRIMARY KEY, table_id TEXT NOT NULL, made_at INTEGER NOT NULL)`);
  }

  /** An owner as they are now (connect, purchase): their floor kept, or the next one for a new owner. */
  upsert(o: { id: number; name: string; tier: number; items: readonly string[] }): void {
    if (o.tier <= 0) return;
    const items = JSON.stringify([...new Set(o.items)].filter((i) => homeItem(i) || gunItem(i)));
    const had = this.row(o.id);
    if (had) {
      this.sql.exec(`UPDATE apartments SET name = ?2, tier = ?3, items = ?4 WHERE account_id = ?1`, o.id, o.name, Math.max(had.tier, o.tier), items);
      return;
    }
    const top = this.sql.exec<{ f: number | null }>(`SELECT MAX(floor) AS f FROM apartments`).toArray()[0]?.f ?? FIRST_FLOOR - 1;
    this.sql.exec(`INSERT INTO apartments (account_id, name, tier, floor, items, picks) VALUES (?1, ?2, ?3, ?4, ?5, '{}')`, o.id, o.name, o.tier, top + 1, items);
  }

  /** More pieces or guns for an owner already in the tower (a purchase), or a higher step. */
  add(id: number, more: { items?: readonly string[]; tier?: number }): void {
    const r = this.row(id);
    if (!r) return;
    const items = [...new Set([...(JSON.parse(r.items) as string[]), ...(more.items ?? [])])].filter((i) => homeItem(i) || gunItem(i));
    this.sql.exec(`UPDATE apartments SET items = ?2, tier = ?3 WHERE account_id = ?1`, id, JSON.stringify(items), Math.max(r.tier, more.tier ?? 0));
  }

  /** A deleted account's apartment goes; the others keep their floors. */
  forget(id: number): void {
    this.sql.exec(`DELETE FROM apartments WHERE account_id = ?1`, id);
    this.sql.exec(`DELETE FROM apartment_tables WHERE account_id = ?1`, id);
  }

  /** 2.2: the table an apartment's card game is at, if there is one (it may have closed since). */
  tableOf(id: number): string | null {
    return this.sql.exec<{ table_id: string }>(`SELECT table_id FROM apartment_tables WHERE account_id = ?1`, id).toArray()[0]?.table_id ?? null;
  }
  setTable(id: number, tableId: string, now: number): void {
    this.sql.exec(`INSERT OR REPLACE INTO apartment_tables (account_id, table_id, made_at) VALUES (?1, ?2, ?3)`, id, tableId, now);
  }
  /** That table turned out to be closed (one just made is only not open yet). */
  dropTable(id: number, tableId: string, now: number): void {
    this.sql.exec(`DELETE FROM apartment_tables WHERE account_id = ?1 AND table_id = ?2 AND made_at < ?3`, id, tableId, now - TABLE_NEW_MS);
  }

  has(id: number): boolean {
    return this.row(id) !== null;
  }

  /** One apartment as the clients draw it. */
  info(id: number): AptInfo | null {
    const r = this.row(id);
    return r
      ? {
          id: r.account_id,
          name: r.name,
          floor: r.floor,
          tier: r.tier,
          items: JSON.parse(r.items) as string[],
          picks: JSON.parse(r.picks) as Partial<Record<HomeSlot, string>>,
          places: JSON.parse(r.places) as Partial<Record<HomeSlot, HomePlace>>,
        }
      : null;
  }

  /** Every apartment's owner and floor, top floor first, for the elevator's list. */
  list(): { id: number; name: string; floor: number }[] {
    return this.sql.exec<Row>(`SELECT account_id, name, floor FROM apartments ORDER BY floor DESC LIMIT 200`).toArray().map((r) => ({ id: r.account_id, name: r.name, floor: r.floor }));
  }

  /**
   * The owner puts one of their pieces in a slot, or picks the slot's piece up (null: v1.1, the
   * slot stays empty until one is put back; not the built-in kitchen or bathroom). False when it
   * isn't theirs or doesn't go there.
   */
  pick(id: number, slot: string, item: string | null): boolean {
    const r = this.row(id);
    if (!r) return false;
    if (!HOME_ITEMS.some((h) => h.slot === slot)) return false;
    const picks = JSON.parse(r.picks) as Record<string, string>;
    if (item === null) {
      if (BUILT_IN.has(slot as HomeSlot)) return false;
      picks[slot] = STOWED;
    } else {
      const h = homeItem(item);
      if (!h || h.slot !== slot || !hasPiece(h, new Set(JSON.parse(r.items) as string[]))) return false;
      picks[slot] = item;
    }
    this.sql.exec(`UPDATE apartments SET picks = ?2 WHERE account_id = ?1`, id, JSON.stringify(picks));
    return true;
  }

  /** v1.1: the owner moves a piece that stands on the floor (null: back to its own place). */
  move(id: number, slot: string, at: HomePlace | null): boolean {
    const r = this.row(id);
    if (!r || !MOVABLE.has(slot as HomeSlot)) return false;
    if (at && !placeOk(at)) return false;
    const places = JSON.parse(r.places) as Record<string, HomePlace>;
    if (at) places[slot] = { x: at.x, z: at.z, r: at.r };
    else delete places[slot];
    this.sql.exec(`UPDATE apartments SET places = ?2 WHERE account_id = ?1`, id, JSON.stringify(places));
    return true;
  }

  private row(id: number): Row | null {
    return this.sql.exec<Row>(`SELECT * FROM apartments WHERE account_id = ?1`, id).toArray()[0] ?? null;
  }
}
