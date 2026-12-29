# Odds and cheese audit (v6)

Two questions, asked of every game and every way money moves:

1. **Odds.** Is each published return right (proved exactly where the outcome space allows,
   and measured by the Monte Carlo suite), and is it one a real casino would offer?
2. **Cheese.** Can a player farm money: play for free, collect something twice, launder the
   house's money through a second account, time a request, or see what they shouldn't?

Checked on main 6a6e7df plus this branch (v6/audit6). poker6's stakes and bots work was still
in progress; its money paths are covered only where they already exist on main.

**Added 2026-12-29 (version 2.0).** Plinko, Dice, Keno, Tower, Mines and Hi-Lo now return exactly
99.00% at every setting, every stop and every bet, and four games are new: Crossing, Pump, Snakes and
Rock Paper Scissors, at the same 99.00%. Their rows below carry the new figures, with the ones this
audit first found kept beside them (§1.4). In §2 the rows on cent rounding, leaving mid-round, peeking
and bots say what 2.0 changed, and Skip to end has a row of its own. The rest of the audit stands as it
was written.

## 1. Odds

`npm run test:mc` on this branch: **37 files, 85 tests, all pass**. Every Monte Carlo lands
within 3 standard errors of its published figure, with fixed seeds (docs/RULES.md has each z).
"Exact" names the unit test that proves the published figure by enumeration or closed form (in
`shared/test/`); "MC" names the Monte Carlo file (`shared/test/*.mc.test.ts`).

"Real casinos" is what the same game returns on the Las Vegas Strip or at the big online
operators: Wizard of Odds for the table games, the Nevada Gaming Control Board for slots, and
Stake's published tables for the online originals.

| Game | Bet | Published (edge or RTP) | Real casinos | Exact proof | MC | Verdict |
|---|---|---|---|---|---|---|
| Blackjack | basic strategy, 6D S17 DAS LS, continuous shuffler | 0.334% edge (0.3336%) | 0.26-0.6% on the Strip | Wizard of Odds calculator for exactly these rules (rules.ts and the strategy chart cell-by-cell in blackjack.strategy.test.ts); blackjack.test "the table and the Monte Carlo loop play identical rounds" ties the engine to the rule functions | blackjack.mc fresh shoe (12M rounds, z −0.23), blackjack-spots.mc (3 spots z −0.80, 5 spots z −1.77) | Realistic. **Fixed (1.1): a continuous shuffler, so counting gains nothing** |
| Roulette | American, every bet except top line | 5.263% | 5.26% | roulette.test "has the published edge for every bet, by exact enumeration" | roulette.mc | Realistic |
| | American top line | 7.895% | 7.89% | same | same | Realistic |
| | European | 2.703% | 2.70% | same | same | Realistic |
| Craps | pass / don't pass | 1.414% / 1.364% | same | craps-rules.test (full odds, lay, place, field, buy) | craps.mc | Realistic |
| | place 6/8, field, free odds | 1.515%, 2.778%, 0% | same | craps-rules.test "odds alone are a fair bet" | craps.mc | Realistic |
| Baccarat | banker / player / tie 8:1 | 1.058% / 1.235% / 14.36% | same | baccarat-enumeration.test (every six-card sequence) | baccarat.mc | Realistic |
| Three Card Poker | Ante/Play Q-6-4 / Pair Plus 40-30-6-3-1 | 3.373% / 7.276% | 3.37% / 7.28% (the Strip's common table) | threecard.test (407,170,400 and 22,100 enumerations) | threecard.mc, threecard-spots.mc | Realistic |
| Casino War | war on ties (2:1 bonus) / surrender / tie 10:1 | 2.330% / 3.698% / 18.65% | 2.33-2.88% / 3.70% / 18.65% | war.test (closed form and exactOdds) | war.mc, war-spots.mc | Realistic |
| Big Six | $1 to $20, Star/Crown 40:1 | 11.1% to 24.1% | 11-24% | bigsix.test "exact enumeration of the 54 stops" | bigsix.mc | Realistic (a sucker bet, as in Vegas) |
| Sic Bo | small/big to specific triple | 2.78% to 18.98% | same (Atlantic City table) | sicbo.test "exact enumeration of the 216 rolls" | sicbo.mc | Realistic |
| Yard Wheel | 1/3/5, 10, 20 | 4%, 12%, 16% | Rust's wheel; a Big Six cousin | banditwheel.test "exact edges ... by enumerating the 25 slots" | banditwheel.mc | Realistic |
| Let It Ride | the three bets / 3-Card Bonus | 3.506% of a unit / 7.095% | 3.51% / 7.10% | letitride-exact.test | letitride.mc | Realistic |
| Pai Gow Poker | house way vs house way / Fortune PT2 | 2.731% / 7.766% | 2.72-2.73% / 7.77% | paigow-fortune.exact.mc (all 154,143,080 hands); house way by MC | paigow.mc | Realistic |
| Video poker | 9/6 Jacks or Better, 5 coins | 99.544% RTP | 99.54% (full pay; the Strip often has 8/5 97.3%) | videopoker.exact.mc (hold list optimal on every deal) | videopoker.mc | Realistic, player-friendly end |
| Slots A Classic Sevens | | 94.428% | Strip slots 88-94% (NGCB) | slots-exact.test 247,536 / 262,144 | slots.mc | Realistic |
| Slots B Neon Nights | | 95.374% | same | slots-exact.test (base by enumeration, free games closed form) | slots.mc | Realistic |
| Slots C 5x Wild | | 89.820% | same | slots-exact.test 335,253 / 373,248 | slots.mc (50M spins) | Realistic (high volatility, low end) |
| Slots D Diamond Line | | 94.983% | same | slots-diamonds.test 248,992 / 262,144 | slots-diamonds.mc | Realistic |
| Slots E Lucky Cherries | | 94.028% | same | slots-cherries.test (30^5 windows + wheel) | slots-cherries.mc | Realistic |
| Slots F Gold Rush | | 92.994% | same | slots-goldrush.test (32^5 windows + free games) | slots-goldrush.mc | Realistic |
| Slots G Straw, Sticks & Bricks | | 94.685% | same | slots-pigs.test (30^5 windows + the Blowdown recursion, walked exhaustively on small grids) | slots-pigs.mc | Realistic |
| Texas Hold'em | multiplayer, no rake | no house edge | real rooms rake 5-10% of each pot, capped | holdem.mc (every seat breaks even; 133,784,560 hands; uniform deals) | holdem.mc | Player to player, so no rake is fine (a friends' game). **Against the bots: a rake (1.2, poker6)** |
| Plinko | 27 boards | 99.0% (98.906% to 99.160% before 2.0) | Stake 98.9-99.2% | online-odds.test (every bin of every board, in whole numbers) | plinko.mc | Realistic. **Repriced in 2.0 (1.4)** |
| Dice | any chance, any bet | 99.0% (98.03% at worst before 2.0, 97.06% chance at $1) | Stake 99% | online-odds.test (all 9,800 chances at five bets) | dice.mc | Realistic. **The cent floor is gone (1.4)** |
| Limbo | every target | 99.0% | Stake 99% | limbo.test (switch points exact) | limbo.mc | Realistic |
| Keno | 40 tables | 99.0% (98.654% to 99.069% before 2.0) | Stake 98.6-99.1% (real-casino live keno is 70-75%) | online-odds.test (every way ten of forty can fall) | keno.mc | Realistic for an online game. **Repriced in 2.0 (1.4)** |
| Tower | every row and difficulty | 99.0% (98.667% at worst before 2.0) | Stake 99% | online-odds.test and tower.test (exact integers) | tower.mc | Realistic. **The cent floor is gone (1.4)** |
| Mines | every (mines, gems) cell | 99.0% (98.28% at worst before 2.0) | Stake 99% | online-odds.test and mines.test (all 300 cells) | mines.mc | Realistic. **The cent floor is gone (1.4)** |
| Hi-Lo | any guesses, any stop | 99.0% (98.728% on one guess and 99% again on each further one before 2.0) | Stake 99% | online-odds.test and hilo.test (enumerated) | hilo.mc | Realistic. **The 1% now comes off once (1.4)** |
| Crash | any cash-out | 99.0% | Stake/Bustabit 99% | crash.test (sampler exact in integers) | crash.mc (incl. random clicks through the engine) | Realistic |
| Coinflip | any stop, any plan | 99.0% | 98-99% | coinflip.test (closed form; every 8-flip path) | coinflip.mc | Realistic |
| Wheel | 15 wheels | 99.0% | Stake 99% | wheel.test (all 450 segments) | wheel.mc | Realistic |
| Cases | 4 cases | 99.0% | 95-99% (case sites often lower) | cases.test (weights sum and return exact) | cases.mc | Realistic |
| Diamonds | every hand | 99.0% | Stake 98% (50× five of a kind; here 66.99× makes it 99%) | diamonds.test (all 16,807 hands) | diamonds.mc | Realistic |
| Crossing (2.0) | every lane, 4 difficulties | 99.0% | online originals 99% | online-odds.test (all 61 stops at five bets) | climb.mc | Realistic |
| Pump (2.0) | every pump, 4 difficulties | 99.0% | online originals 99% | online-odds.test (all 81 stops at five bets) | climb.mc | Realistic |
| Snakes (2.0) | 5 boards, one to five rolls | 99.0% | online originals 99% | online-odds.test (every fall of the dice) | climb.mc | Realistic |
| Rock Paper Scissors (2.0) | every stop, any hand | 99.0% | online originals 99% | online-odds.test (all 9 pairs of hands, every stop) | climb.mc | Realistic |
| Bingo | every card | 96.710234% | halls 70-85%, video bingo 85-95% | bingo.test "returns 96.710234%" (inclusion-exclusion, exact) | bingo.mc | Generous next to a hall, fine next to a machine; kept |
| Pachinko | every batch | 96.69189453125% | parlours about 85-90%, pachislot to 97% | pachinko.test (every draw walked) | pachinko.mc | Generous but inside the real range; kept |
| High Card | test fixture | no edge | n/a | highcard.test | highcard.mc | Dev stack only (fixed here, see 2) |

No paytable is clearly wrong: nothing returns more than 100%, and nothing is stingier than a
real casino's version of the same game. The low end (5x Wild 89.8%, Big Six 24%, Sic Bo
specific triples) is where real casinos sit too.

### 1.1 Card counting beat blackjack (fixed: a continuous shuffler)

The shoe was dealt to a 75% cut card and a custom table allows $1 to $1,000,000. Counting beat
that, as it would in Vegas, and a script counts perfectly. Hi-Lo with basic strategy only (no
index plays), simulated through the game's own rule functions (`openShoe`, `startRound`,
`play`), 4M rounds each:

| Betting | Per round (units of the minimum) | Edge on money bet |
|---|---|---|
| Flat | -0.0029 (SE 0.0006) | -0.26% (house) |
| 1-12 spread by true count | +0.0134 (SE 0.0019) | +0.57% (player) |
| 1-100 spread | +0.207 (SE 0.018) | +1.38% (player) |

Real casinos answer this by backing counters off or dealing from continuous shufflers. Decided
(the owner: "no way to cheese anything"): a continuous shuffling machine, as on many Strip tables
and at every online casino. After each round the dealer feeds its cards into the machine beside
the table (it replaces the discard holder), and the next round is dealt from all six decks freshly
shuffled, so nothing seen tells anything about what comes next. The edge is the fresh-shoe
figure, 0.3336%. blackjack.test checks that every round starts at the top of a new shoe and that
the table deals exactly what the Monte Carlo's rule loop deals with a fresh shoe each round; the
shoe game's 0.354% is kept only as a reference test.

Every other card game was already safe: Three Card Poker, Let It Ride and Pai Gow deal one fresh deck a
round, Hi-Lo draws with replacement, and counting baccarat or the War tie bet is worth
hundredths of a percent at most.

### 1.2 Hold'em against the bots (given to poker6)

At a single-player Hold'em table the other five seats are bots playing the house's chips, with
no rake. A player who beats the bots (a real poker player, or a script tuned against
rule-based play) takes money from the house with no edge against them, at stakes up to
$100K/$200K. Decided: a standard rake at tables with bots (5% of the pot, capped at three big
blinds, no flop no drop), which poker6 builds with its new bots and stakes. Multiplayer
human-only tables stay rake-free (player to player).

### 1.3 Comps and feats

feats6's rules hold: an achievement's cash is at most half the game's lowest edge on its stake,
and count challenges and dailies are comps of at most half of theo. `GAME_EDGE` is at or below
every game's real minimum edge (checked row by row against the table above: craps 0.3% against
don't pass with 3-4-5x lay odds at 0.273% is the tightest, and comps at half of 0.3% still stay
below it). The amount challenges pay as listed, once per account. The cheapest route is
blackjack at about 0.7% of the amount won: roughly $70 for won-10k ($1,000), $700 for won-100k
($5,000), $714K for won-100m ($1M), and about $350 for each game's won-<game> ($2,500). That is
a small one-time sign-on bonus per account, accepted by the orchestrator. Their cheap route
through Hold'em is closed (see 2).

### 1.4 The online games all return 99% now (2026-12-29, version 2.0)

This audit found the online originals close to 99% but not equal: Plinko from 98.906% to 99.160% and
Keno from 98.654% to 99.069% (the published tables round their pays), and Dice, Tower and Mines a
little under 99% wherever a multiplier was floored to the cent. Hi-Lo took its 1% again on every
further guess. All of them were realistic, but the best setting was worth looking for, and small bets
returned less than big ones. Now every setting, stop and bet returns exactly 99.00%:

- **Plinko and Keno** were repriced. 55 of the 183 pays printed for Plinko's 27 boards moved, by 10% at
  the most (0.2× to 0.18× on 11 rows High), and 104 of the 172 pays above zero in Keno's 40 tables, by
  4% at the most (0.25× to 0.24× on Classic, 5 picks, 1 hit). Every table adds up to 99% in whole
  numbers.
- **Dice, Tower and Mines** pay the part of a cent the floor used to keep as a fair bet of its own
  (`shared/src/games/exact.ts`), so a win is worth its exact multiplier at $1 as at $100,000.
- **Hi-Lo** does the same, and its first guess pays 12.87/c while each one after it pays 13/c, so the
  1% comes off once.
- **Crossing, Pump, Snakes and Rock Paper Scissors** are new and were built to the same rule.

`online-odds.test` proves all sixteen in one place, in whole numbers. The scripts in docs/math work the
same figures out without the game code. The Monte Carlo files for Plinko, Dice, Keno, Tower, Mines,
Hi-Lo and the four new games (climb.mc) were run again on 2026-12-29: 7 files, 27 tests, all pass, and
every bet landed within 3 standard errors of 99% (docs/rules/online-games.md has each z). `GAME_EDGE`
is 1% for all sixteen, which is now their edge exactly.

## 2. Cheese

Each money path, how it was attacked, and what stops it. "Fixed" rows are new on this branch,
with worker tests in `server/test/audit6.test.ts`.

| Path | Attack | Result | Test |
|---|---|---|---|
| **Hold'em chip dumping** | alt takes the cashier's top-up, sits at a private Hold'em table with the main account and loses on purpose; repeat (the top-up has no end) | **Open, by choice (1.3).** audit6 kept house money (top-ups, bonuses, tips, gift boxes, feat cash, fresh transfers and most of a new account's $50,000) off multiplayer Hold'em tables. Casino 1.3 (ed8f40e) took that rule out, and its tests with it. The path is open again; see Known limits | (none: removed with the rule in 1.3) |
| **Amount challenges through Hold'em** | two players pass a pot back and forth: every pot won adds to `won` and `best` → won-100m ($1M cash), won-10m, round-1m and the rest at zero cost; the global boards too | **Fixed.** Hold'em rounds count only toward Hold'em's own tallies (`won:holdem`, `wins:holdem`, `lost:holdem`), never toward the everywhere tallies (`won`, `best`, `wins`, `lost`, `worst`, day and week nets, win streaks). The personal stats page sums its totals from the games' own rows, so it still shows Hold'em | audit6 "a pot won from other players counts at Hold'em only"; feats-rounds updated |
| **Test fixture game in production** | open `ws/solo/highcard` (a 0% edge game hidden from the floor): no house edge, rounds count in stats | **Fixed.** Opens only when `CASINO_DEV=1` (dev stack and tests), like its lobbies | audit6 "High Card ... opens only on the dev stack" |
| **Bail** | put everything in savings before getting caught: bail is a fiftieth of balance + chips only, so it drops to the $1,000 floor | **Fixed.** Bail counts the bank too (balance + in play + banked) | audit6 "bail counts the bank too" |
| Cashier top-up (loan) | park money in savings, deposits, the fund, other tables, or send it to an alt, then ask | Safe: everything is counted (tables report stacks and bets out, pending moves refuse, the bank at today's price, sends in the last 3 days) in one statement | bank.test, transfer.test |
| Loan races | two loan requests at once; a buy-in landing between the count and the loan | Safe: `in_play` pinned in the loan's own statement; the second finds $50,000 | transfer.test |
| Loan while jailed / at the jail tables | | Allowed on purpose (nobody is stuck); jail tables' chips count | law.test |
| Daily bonus + streak | second tab, retry, race, claiming either side of midnight | Safe: op id `daily:<account>:<day>`; the day is the server's Las Vegas date | daily.test |
| Celebrity tips | talk twice, two tabs, reconnect, talk from across the room | Safe: one grant per account per visit (`celeb:<account>:<visit>`); distance checked on the server's position, which is speed-limited (9 m/s) | celebs.test |
| Gift boxes | two players at once, retry after a lost answer | Safe: one grant per box (`gift:<box>`); the box's contents are never sent | celebs.test |
| Achievements | $1 bets for big cash, multi-hand, bots, free games | Safe (feats6): cash scales with the stake; comps are shares of theo; pendants need $25; nothing staked counts for nothing; Hold'em titles only; the dev game counts for nothing | feats.test, feats-rounds.test |
| Challenges paying twice | two tables reaching the same challenge | Safe: the feat row's key refuses a second payment | feats.test |
| Happy hour | order at the edge of the window, replay an op from inside it | Safe: priced on the server clock when paid; a replayed op returns the same order, never a new one | happyhour.test, shop.test |
| Shop, effects, bar | charged but never played, double charge, refunds | Safe: purchase row and charge in one batch keyed by op id; effects hold a slot first and the floor's alarm settles against D1 (paid: plays; unpaid: dropped); nothing is ever refunded or resold | shop.test, shop6.test |
| Shop via top-ups | spend under $10,000, take the top-up, buy again | Only consumables (bar, effects up to $50K) can be had this way; every item, car and the statue costs $250,000 or more, so it has to be won | cars.test "out of reach of a fresh account or a loan" |
| Cars and valet | | No money moves after the purchase (valet calls are free, rate limited) | cars6.test |
| Bank interest | ask every second, split a span, deposit for a moment, break early | Safe: interest exact to fractions of a cent and paid only at midnight; early close pays no interest and costs 0.5% | bank.test |
| Casino Index | know the next step, buy and sell around it | Safe: steps come from a server secret (HMAC walk); trades are at the current step's price | bank.test |
| Transfers | alt laundering, new accounts, racing caps, sending from jail | Safe: house money held 72 hours, gifts 24 hours, new accounts 24 hours, $250K a day and $100K per pair checked again inside the batch, no sending from jail | transfer.test |
| Invites | join a private table without its PIN | Safe: an invite is a floor row naming the invitee; the PIN leaves only in the join answer | invites.test |
| Jail escape | open another table, a lobby, the online games; take the lift; reconnect; get invited | Safe: every socket and POST /tables checks the jail row in D1; presence confines; the lift refuses; greet() moves you back inside | law.test, lift.test |
| Bail farming | anything paid on release? | Nothing is paid; progress uses the jail tables' own real results | law.test |
| Leaving mid-round | stand up after seeing cards to get the bet back | Safe for every engine: dealt bets settle (blackjack stands, Three Card Poker folds, War goes to war, Let It Ride pulls back, Pai Gow is set by the house way, video poker stands pat, Crash cashes out at the clock's multiplier below the crash point, bingo cards play on). Mines, Tower and Hi-Lo hand the stake back only before the first pick or guess, when nothing has been risked (a Hi-Lo skip is free anyway); the four new games of 2.0 do the same before the first step, and pay what the steps are worth after it | each engine's test file |
| Crash timing | cash out after the crash point | Safe: cash-outs are judged on the server clock after settling anything due; the crash point is never sent before the crash | crash.test, crash.mc |
| Mines, Tower, Hi-Lo peeking | read the field from the view | Safe: the field and dragons appear only when the round is over; Hi-Lo draws the next card when you guess, and Crossing, Pump, Snakes and Rock Paper Scissors draw each step when it is asked for | mines.test, tower.test, hilo.test, climb.test |
| Plinko, Pachinko, Wheel, Cases, Dice, Limbo, Keno | pick the landing | Safe: drawn on the server when the bet lands; the animation plays a known result | each game's engine test |
| Hidden cards | read hole cards or other hands from snapshots or events | Safe: each engine's view is built per viewer (hole cards, a dealer's hole card and folded hands stay on the server), and the tests read every message a seat receives | seats.test, security.test |
| Replayed or forged messages | resend an action id, reuse a ticket, fake headers | Safe: action ids are remembered 15 min; tickets are single use; the Durable Objects only trust headers the Worker sets | table.test, tickets.test, security.test |
| Every POST | retry after a lost answer | Safe: shop, fx, bar, bank, transfers and daily take op ids (a retry is answered with what landed); the loan refuses a second top-up by its own rule | shop.test, bank.test, daily.test |
| Multi-hand, Max bet, custom limits | exceed the limits, bet off-step, bet more than the stack | Safe: the server checks each spot against the table's limits and step and the stack covers every spot; Max is a client button | limits.test, blackjack-spots.test |
| Cent rounding | pick bets where rounding pays you | Safe: table payouts are exact (steps make them so); online multipliers are whole hundredths, or the part of a cent left over is drawn as a fair bet (2.0; it was floored before), so every bet size is worth the same 99% and there is nothing to pick | money.test, online-odds.test |
| Skip to end (2.0) | play 10,000 bets at a press for better odds, skip a rocket others are watching | Safe: the rounds go through the game's own engine with the table's generator, limits and chips, and land in one step; one run a second; refused while another player is seated; every round counts in the stats and tallies | skip.test (shared and server) |
| Bots and practice | free chips or free play | No practice mode exists; slots' free games are part of the paid spin. Since 2.0 bots sit down at every table game, bingo and Crash, not only at solo Hold'em. They play the house's chips against the house, so they change nobody's odds, and nothing of theirs reaches the balances, stats, achievements or boards. Hold'em is the one game where their chips can be won, and any hand with a bot dealt in is raked (see 1.2) | bots.test (shared and server) |

### Known limits, accepted

- **Hold'em chip dumping (since 1.3).** With the buy-in hold gone, an alt can take the
  cashier's top-up (it never runs out; 10 a minute), lose it on purpose to a main account at a
  private Hold'em table (people-only tables take no rake) and do it again: about $50,000 of house
  money a round, at once. It moves the richest boards, buys what the shop sells and can be sent on
  once the transfer holds pass. Sign-ups (10 an hour per address, per /64 for IPv6) are the only
  brake. Bringing the hold back means passing `held: true` on multiplayer Hold'em buy-ins and
  top-ups again (see c63ce95 and 16721a0, removed in ed8f40e).
- **Alt accounts' starting stakes.** Each new account brings $50,000. It can be sent on after
  3 days, or lost at a Hold'em table at once (above); sign-ups are the limit (10 an hour per
  address, per /64 for IPv6).
- **Hold'em boards between friends.** Two players can still pass pots to each other to raise
  their own Hold'em rows (won:holdem, the "Rounder" title). No cash and no everywhere board.
- **Bank yields.** Savings at 0.5% a day on $100,000, deposits at 3.5% a week, and the Index
  drifting +0.1% a day are far richer than a real bank (they're game rewards), but capped:
  about $1,400 a day of savings, $5,000 of deposits, and an expected $10,000 on a full
  $10M fund position.
- **Retention cash.** Celebrity tips ($500-$10,000 a visit, a visit every 20-40 minutes while
  anyone is on the floor), the daily streak ($2,500-$50,000) and gift boxes all pay house
  money: capped per visit, day or box, and held from transfers (no longer from multiplayer
  Hold'em, since 1.3).
