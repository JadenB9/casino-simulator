-- Casino Simulator: fortunes (shared/src/money.ts BLOCK, server/src/fortune.ts). There is no limit
-- on what a player may have, but JavaScript holds whole cents exactly only to about $90 trillion. So
-- past $20 trillion an account keeps whole blocks of $10 trillion (1,000,000,000,000,000 cents)
-- apart, in `blocks`, and its balance stays between one block and two: always exact, and always
-- enough for anything here. With no blocks nothing is different from before.
--
-- Additive only, as 0007 was: two new columns and an index. A Worker from before this migration
-- goes on reading and writing what it knows while this runs.
--
-- THE MONEY IDENTITY (0007), line (1), now reads, with B = 1,000,000,000,000,000:
--
--   (1) balance + blocks * B = SUM(casino_ledger.amount) + SUM(casino_ledger.blocks) * B
--                              - SUM(casino_items.price) - SUM(casino_orders.price) + SUM(casino_bank.cash)
--
-- and a player's money in all is balance + blocks * B + in_play + banked.

-- (up to 9,007,199,254,740,991: what a JavaScript number counts exactly)
ALTER TABLE casino_accounts ADD COLUMN blocks INTEGER NOT NULL DEFAULT 0
    CONSTRAINT blocks_range CHECK (typeof(blocks) = 'integer' AND blocks BETWEEN 0 AND 9007199254740991);

-- A grant too large for `amount`: its whole blocks here, the rest in `amount`.
ALTER TABLE casino_ledger ADD COLUMN blocks INTEGER NOT NULL DEFAULT 0
    CONSTRAINT ledger_blocks_range CHECK (typeof(blocks) = 'integer' AND blocks BETWEEN 0 AND 9007199254740991);

-- "Richest" on everything. (Past 9,223 blocks the product is larger than an integer column holds, and
-- SQLite goes on in floating point: still the right order to about one part in 10^15, and only the
-- order comes from here; the figures shown are added up exactly.) The index from 0007 stays for a
-- Worker from before this one.
CREATE INDEX IF NOT EXISTS idx_casino_accounts_fortune
    ON casino_accounts ((blocks * 1000000000000000 + balance + in_play + banked) DESC);
