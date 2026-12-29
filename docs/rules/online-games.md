# Rules and Odds: the Online Games

The computers in the online lounge run a small casino site, House Originals, in the style of the
big crypto-casino "originals": a dense dark page with the bet panel on the left and the game on the
right. Each game is a one-player table: you buy in at the desk and bet from those chips (Crash seats
up to twelve). Every one of the sixteen returns exactly 99.00%, at every setting, every stop and every
bet. This page fixes each game's rules, paytables and exact return, with the proof or the enumeration
behind every number, and the Monte Carlo results that check the engines against them.

Every figure here is printed by [`docs/math/plinko-dice-limbo-keno.mjs`](../math/plinko-dice-limbo-keno.mjs)
(§1-4), [`docs/math/tower-mines-hilo-crash.mjs`](../math/tower-mines-hilo-crash.mjs) (§5-8),
[`docs/math/coinflip-wheel-cases-diamonds.mjs`](../math/coinflip-wheel-cases-diamonds.mjs) (§9-12) and
[`docs/math/crossing-pump-snakes-rps.mjs`](../math/crossing-pump-snakes-rps.mjs) (§13-16), which work
each game out exactly in integer arithmetic without touching the game code
(`node docs/math/plinko-dice-limbo-keno.mjs`). The unit tests check the same numbers a second time
through the engines themselves, and `shared/test/online-odds.test.ts` proves the 99% of all sixteen
games in one place, in whole numbers.

| Section | Game | Return to player |
|---|---|---|
| [1](#1-plinko) | Plinko: 8 to 16 rows, Low, Medium or High risk | exactly 99% on all 27 boards |
| [2](#2-dice) | Dice: roll 0.00 to 99.99 over or under a target | exactly 99% at every win chance and every bet |
| [3](#3-limbo) | Limbo: a target from 1.01× to 1,000,000× | exactly 99% on every target |
| [4](#4-keno) | Keno: 40 numbers, 10 drawn, 1 to 10 picks, four risks | exactly 99% on all forty tables |
| [5](#5-tower) | Tower: nine rows of 2 to 4 tiles, five difficulties (Stake's Dragon Tower rows) | exactly 99% on every row of every difficulty |
| [6](#6-mines) | Mines: 5 × 5, 1 to 24 mines, cash out after any gem | exactly 99% at all 300 stops |
| [7](#7-hi-lo) | Hi-Lo: higher or lower than the card, as many times as you dare | exactly 99%, whatever you guess and whenever you stop |
| [8](#8-crash) | Crash: shared rounds, a multiplier climbing until it crashes | exactly 99% on every cash-out, manual or automatic |
| [9](#9-coinflip) | Coinflip: call heads or tails, 1.98×, and ride the streak up to twenty calls | exactly 99% at every stop, and for any plan of when to stop |
| [10](#10-wheel) | Wheel: 10 to 50 segments at Low, Medium or High risk | exactly 99% on all fifteen wheels |
| [11](#11-cases) | Cases: four cases of weighted items from 0.05× to 1,000× | exactly 99% on every case |
| [12](#12-diamonds) | Diamonds: five gems of seven colours, paid like a poker hand | exactly 99% |
| [13](#13-crossing) | Crossing: a chicken and a road of 10 to 19 lanes, 1 to 10 cars in 20 | exactly 99% at every lane of every difficulty |
| [14](#14-pump) | Pump: a balloon, and 1 to 10 pins in 25 pumps | exactly 99% at every pump of every difficulty |
| [15](#15-snakes) | Snakes: two dice, eleven squares, 1 to 9 of them snakes, five rolls at most | exactly 99% on every board, after any roll |
| [16](#16-rock-paper-scissors) | Rock Paper Scissors: a win doubles it, a draw changes nothing, up to twenty wins | exactly 99% at every stop |

## 0. Conventions

- **Money.** Bets are whole dollars and every payout is whole cents. Multipliers are kept in
  hundredths (5.6× is 560). Where a multiplier has two decimals, a whole-dollar bet times it is a
  whole number of cents and that is the payout: Plinko, Limbo, Keno, Crash, Coinflip, Wheel, Cases,
  Diamonds and Rock Paper Scissors.
- **The part of a cent.** At Dice, Tower, Mines, Hi-Lo, Crossing, Pump and Snakes the multiplier is
  0.99 over the chance of winning, which mostly isn't a whole number of hundredths. Three gems with
  three mines (§6) are worth 147.857... cents on $1. Rounding that down would take a little more from
  every small bet, so the part of a cent left over is itself paid as a fair bet: 148 cents 6 times in
  7 (0.857...) and 147 cents the rest. The win is then worth its exact multiplier on average, at any
  bet. The draw is exact too (`fairCents` in `shared/src/games/exact.ts`): a uniform U in (0, 1),
  read 32 bits at a time, is compared with the fraction, and more digits are read only while the ones
  so far can't tell the two apart. The pages show such a multiplier with up to four decimals under
  100× (1.4786×), and what a win pays as the whole cents that are certain.
- **One action, one round.** At Plinko, Dice, Limbo, Keno, Wheel, Cases and Diamonds the bet comes off
  the stack, the server draws the outcome and the payout goes back on, all in the step that takes the
  bet. Nothing is live between bets, so walking away is always clean, and there is no hidden state to
  leak: the outcome a page receives is already settled. The other games keep a round open between
  steps, and each section says what is hidden meanwhile and what standing up does.
- **Randomness.** The server draws everything from `crypto.getRandomValues`, with rejection sampling
  for every range that doesn't divide 2^32 (`shared/src/rng.ts`). The pages decide nothing; the ball,
  the slider and the count-up only show what the server sent.
- **Return (RTP)** is the expected payout per unit bet, stake included. **SD** is the standard
  deviation of one round's net result in units of the bet.
- **Limits** come from the table's config (`limits.default`), chosen when you sit down
  ([limits.md](limits.md)): $1 to $1,000 in $1 steps at Standard, up to $100,000 a bet, and a buy-in
  of up to a hundred times the maximum ($10 to $100,000 at Standard). Engines check the config's
  limits; pages print them in the footer next to the return ("Return 99.00% · Bet $1 to $1,000").
  **Add chips**, beside the chips at the top of every page, tops the stack up from the balance to
  as much as that buy-in allows, and turns into **Buy in** when there are no chips here (after a
  bust, or a buy-in turned down).
- **Auto.** Every game but Hi-Lo (where each guess is a decision) has an Auto mode on the page:
  it presses the game's own button for you, one round after another, each sent once the last has
  played out and a beat after, for 10, 25, 100 or 500 rounds or until stopped, with optional stops
  on a profit or a loss (Mines turns the tiles you ring, Tower climbs the path you set, Coinflip
  rides to the streak you choose, Crash bets every round with its auto cash-out, and Crossing, Pump,
  Snakes and Rock Paper Scissors cash out after the number of lanes, pumps, rolls or wins you set). The
  server sees ordinary bets, so nothing about the odds changes. A run stops at once when you leave, the chips
  can't cover the next bet, the table refuses or doesn't answer, the connection drops, the tab is
  hidden or a dialog opens.
- **Skip to end.** Beside Start autobet: the whole run (or what is left of one going) at once,
  without the animation. The server plays it through the game's own engine, one real round after
  another with the same generator, limits and chips, and stops on the same things in the same
  order: the profit, the loss, the number of bets, the chips running short. ∞ plays up to 10,000
  bets a press, and asks first when no loss limit is set. `shared/src/games/skip.ts` has the loop
  and `shared/test/skip.test.ts` checks, game by game, that it comes out to the same rounds, money
  and table as playing the run out from the same seed, so every return below holds for it too. At
  Crash it needs the table to yourself (bots don't count): a shared rocket can't be hurried. Hi-Lo has
  no auto-bet, so nothing to skip.
- **Monte Carlo.** Fixed seeds (`mcRng`), SE = SD/√N, and every tally must land within 3 SE of the
  published return. z is (measured return − published return)/SE. `npm run test:mc` reproduces
  every figure below exactly; `MC_RNG=crypto` reruns on the production generator.

---

## 1. Plinko

### 1.1 Rules

1. Choose the rows (8 to 16), the risk (Low, Medium or High) and a bet, and press Drop.
2. The ball falls through `rows` rows of pegs. At each row it bounces left or right with
   probability 1/2, independently of every other row. It lands in bin k, where k is the number of
   rights (bins 0 to `rows`, left to right), and the bet pays the bin's multiplier.
3. The server draws the whole path as one integer below 2^rows (`randInt`, uniform); bit i is row
   i's bounce, 1 for right. Every one of the 2^rows paths is equally likely, so bin k comes up with
   probability C(rows, k) / 2^rows.
4. Every drop is a round of its own, settled when it is made. The page plays the ball down the exact
   path it was sent, peg by peg: row r of the triangle has r + 3 pegs, and a ball that has gone right
   R times in its first r rows lands on peg R + 1 of row r. Several balls can be in the air at once.
   Rows and risk are locked while a ball is falling, since the board can't change under it. Auto
   (§0) drops one ball at a time.

### 1.2 Multiplier tables

The boards started from Stake's Plinko tables ([stake-plinko]), bin for bin, and were then moved to
land on 99% exactly. Stake's print rounds its pays to a figure or two, which leaves its boards between
98.90625% and 99.16015625% (§1.3). Of the 183 pays below, 55 differ from Stake's, most of them by less
than 1%. The furthest is the pair of middle bins on 11 rows High, 0.18× for Stake's 0.2×. Every table
is symmetric. Only the left half is shown, from the edge bin to the middle one.

| Rows | Risk | Bins, left edge to the middle (the right half mirrors it) |
|---:|---|---|
| 8 | Low | 5.62 · 2.1 · 1.1 · 1 · 0.5 |
| 8 | Medium | 13 · 2.98 · 1.31 · 0.7 · 0.4 |
| 8 | High | 29 · 3.99 · 1.5 · 0.3 · 0.2 |
| 9 | Low | 5.64 · 2 · 1.6 · 1 · 0.7 |
| 9 | Medium | 18 · 4 · 1.69 · 0.9 · 0.5 |
| 9 | High | 42 · 7 · 2 · 0.61 · 0.2 |
| 10 | Low | 8.88 · 3 · 1.4 · 1.1 · 1 · 0.5 |
| 10 | Medium | 22.03 · 5 · 2.01 · 1.4 · 0.6 · 0.4 |
| 10 | High | 75.98 · 9.97 · 3 · 0.9 · 0.3 · 0.2 |
| 11 | Low | 8.36 · 3 · 1.9 · 1.3 · 1 · 0.7 |
| 11 | Medium | 24.2 · 5.96 · 3 · 1.8 · 0.7 · 0.5 |
| 11 | High | 121 · 14 · 5.32 · 1.4 · 0.4 · 0.18 |
| 12 | Low | 10 · 2.98 · 1.61 · 1.4 · 1.1 · 1 · 0.5 |
| 12 | Medium | 33 · 11 · 3.97 · 2.01 · 1.1 · 0.6 · 0.3 |
| 12 | High | 163 · 24 · 8.17 · 2 · 0.7 · 0.2 · 0.2 |
| 13 | Low | 8.14 · 4 · 3 · 1.9 · 1.2 · 0.9 · 0.7 |
| 13 | Medium | 43.5 · 13.1 · 5.98 · 3 · 1.3 · 0.7 · 0.4 |
| 13 | High | 258 · 37.1 · 11 · 3.99 · 1 · 0.2 · 0.2 |
| 14 | Low | 7.08 · 4 · 1.9 · 1.4 · 1.3 · 1.1 · 1 · 0.5 |
| 14 | Medium | 57.5 · 15.2 · 6.98 · 4 · 1.9 · 1 · 0.5 · 0.2 |
| 14 | High | 425 · 57.2 · 18 · 5 · 1.88 · 0.3 · 0.2 · 0.2 |
| 15 | Low | 15.01 · 7.99 · 3 · 2 · 1.5 · 1.1 · 1 · 0.7 |
| 15 | Medium | 88 · 18 · 11 · 5.01 · 3 · 1.32 · 0.5 · 0.29 |
| 15 | High | 620 · 83 · 26.3 · 8.02 · 3 · 0.52 · 0.2 · 0.2 |
| 16 | Low | 16.1 · 9.02 · 2 · 1.4 · 1.4 · 1.2 · 1.1 · 1 · 0.5 |
| 16 | Medium | 109.9 · 41.02 · 10.03 · 5 · 3 · 1.5 · 1 · 0.5 · 0.3 |
| 16 | High | 1000 · 129.8 · 26 · 9 · 4.03 · 1.99 · 0.2 · 0.2 · 0.2 |

Stake's own pages refused automated requests when this was researched (HTTP 403, 2026-09-23), so
the tables we started from were taken from independent copies of Stake's game that agree bin for bin:
[anson-plinko], a replica of Stake's Plinko; [audited-plinko], an audit of Stake's Plinko, which
matches on 26 of the 27 tables and gives 12 rows High only 12 bins (it drops one of the three
middle 0.2× bins; every other copy has 13); and more than a dozen other open-source copies
([bc-hackathon], [stake-clone] and others found by searching GitHub for the exact rows).

### 1.3 Exact return by board

Return = Σₖ C(rows, k) · multₖ / 2^rows, summed over all 2^rows paths. On every board the sum of
C(rows, k) · multₖ, in hundredths, is exactly 99 · 2^rows. The edge column is the chance of the top
pay, either edge bin: 2 / 2^rows. The last column is what Stake's print would return, for comparison;
the denominator is a power of two, so each figure terminates and is printed in full.

| Rows | Low | Medium | High | SD Low / Med / High (bets) | Edge bin, either side | Stake's print: Low / Medium / High |
|---:|---:|---:|---:|---:|---:|---:|
| 8 | 99% | 99% | 99% | 0.559 / 1.236 / 2.670 | 1 in 128 | 98.984375% / 98.90625% / 99.0625% |
| 9 | 99% | 99% | 99% | 0.463 / 1.280 / 2.887 | 1 in 256 | 98.984375% / 99.140625% / 99.0625% |
| 10 | 99% | 99% | 99% | 0.527 / 1.207 / 3.642 | 1 in 512 | 99.00390625% / 98.90625% / 99.0625% |
| 11 | 99% | 99% | 99% | 0.441 / 1.118 / 4.162 | 1 in 1,024 | 99.00390625% / 99.0234375% / 99.16015625% |
| 12 | 99% | 99% | 99% | 0.388 / 1.286 / 4.253 | 1 in 2,048 | 98.9794921875% / 98.9892578125% / 99.1162109375% |
| 13 | 99% | 99% | 99% | 0.471 / 1.361 / 4.823 | 1 in 4,096 | 98.9990234375% / 98.994140625% / 99.0869140625% |
| 14 | 99% | 99% | 99% | 0.319 / 1.362 / 5.643 | 1 in 8,192 | 99.000244140625% / 98.994140625% / 98.978271484375% |
| 15 | 99% | 99% | 99% | 0.410 / 1.562 / 5.986 | 1 in 16,384 | 99.0008544921875% / 98.9984130859375% / 99.0264892578125% |
| 16 | 99% | 99% | 99% | 0.332 / 1.468 / 6.564 | 1 in 32,768 | 98.99871826171875% / 98.98834228515625% / 98.9764404296875% |

So rows and risk change the swings and nothing else. Every pay has two decimals at most, so a
whole-dollar bet is always paid in whole cents. The unit tests check the 27 sums in integers and drop
a ball down every path of every board through the engine: what comes back is 99 cents on the dollar.

### 1.4 Monte Carlo

Four million drops per row count, each path drawn with the engine's own `drawBits` and scored on
all three risk tables at once; then 150,000 drops through the whole engine (bet, draw, pay, stack)
for three boards. The bins also get a chi-square against the binomial: 2.18 to 21.47 against a
critical value of 26.12 to 39.25 at p = 0.001, depending on the row count.

| Bet | N | Published | Measured | SE | z |
|---|---:|---:|---:|---:|---:|
| 8 rows Low | 4,000,000 | 99.0000% | 99.0107% | 0.0280% | +0.38 |
| 8 rows Medium | 4,000,000 | 99.0000% | 99.0061% | 0.0618% | +0.10 |
| 8 rows High | 4,000,000 | 99.0000% | 99.0030% | 0.1335% | +0.02 |
| 9 rows Low | 4,000,000 | 99.0000% | 98.9975% | 0.0231% | -0.11 |
| 9 rows Medium | 4,000,000 | 99.0000% | 98.9668% | 0.0639% | -0.52 |
| 9 rows High | 4,000,000 | 99.0000% | 98.9117% | 0.1441% | -0.61 |
| 10 rows Low | 4,000,000 | 99.0000% | 99.0048% | 0.0264% | +0.18 |
| 10 rows Medium | 4,000,000 | 99.0000% | 99.0043% | 0.0605% | +0.07 |
| 10 rows High | 4,000,000 | 99.0000% | 99.0742% | 0.1828% | +0.41 |
| 11 rows Low | 4,000,000 | 99.0000% | 99.0224% | 0.0221% | +1.01 |
| 11 rows Medium | 4,000,000 | 99.0000% | 99.0581% | 0.0561% | +1.04 |
| 11 rows High | 4,000,000 | 99.0000% | 99.2471% | 0.2095% | +1.18 |
| 12 rows Low | 4,000,000 | 99.0000% | 98.9906% | 0.0194% | -0.48 |
| 12 rows Medium | 4,000,000 | 99.0000% | 98.9798% | 0.0644% | -0.31 |
| 12 rows High | 4,000,000 | 99.0000% | 98.9938% | 0.2134% | -0.03 |
| 13 rows Low | 4,000,000 | 99.0000% | 99.0151% | 0.0236% | +0.64 |
| 13 rows Medium | 4,000,000 | 99.0000% | 99.0966% | 0.0687% | +1.41 |
| 13 rows High | 4,000,000 | 99.0000% | 99.5253% | 0.2467% | +2.13 |
| 14 rows Low | 4,000,000 | 99.0000% | 98.9996% | 0.0159% | -0.02 |
| 14 rows Medium | 4,000,000 | 99.0000% | 98.9427% | 0.0675% | -0.85 |
| 14 rows High | 4,000,000 | 99.0000% | 98.4852% | 0.2745% | -1.87 |
| 15 rows Low | 4,000,000 | 99.0000% | 98.9860% | 0.0205% | -0.68 |
| 15 rows Medium | 4,000,000 | 99.0000% | 98.9750% | 0.0781% | -0.32 |
| 15 rows High | 4,000,000 | 99.0000% | 98.8994% | 0.2996% | -0.34 |
| 16 rows Low | 4,000,000 | 99.0000% | 98.9852% | 0.0167% | -0.89 |
| 16 rows Medium | 4,000,000 | 99.0000% | 98.9834% | 0.0736% | -0.23 |
| 16 rows High | 4,000,000 | 99.0000% | 98.9607% | 0.3219% | -0.12 |
| engine 16 rows High | 150,000 | 99.0000% | 99.8114% | 1.8664% | +0.43 |
| engine 8 rows Low | 150,000 | 99.0000% | 98.8000% | 0.1424% | -1.40 |
| engine 12 rows Medium | 150,000 | 99.0000% | 98.7233% | 0.3362% | -0.82 |

### 1.5 Implementation notes

- `shared/src/games/plinko/rules.ts`: the tables (`MULTS`, in hundredths), `drawBits`, `binOf`,
  `payoutFor` (bet / 100 × multiplier, exact cents), `boardReturn`.
- `engine.ts`: one `drop` action is one round. Its event carries the path, the bin, the multiplier,
  the payout and the stack after it. The state keeps the last 16 drops for the results column.
- The page counts a ball's payout into the chips it shows when the ball lands; the server paid it
  when the ball was dropped.

---

## 2. Dice

### 2.1 Rules

1. The roll is one of the 10,000 numbers 0.00, 0.01, ..., 99.99, all equally likely
   (`randInt(10000)`, in hundredths).
2. **Roll Under T** wins on a roll below T; **Roll Over T** wins on a roll above T. A roll equal to
   the target loses either way. Targets are on the same 0.01 grid.
3. The **win chance** c, counted in winning rolls out of 10,000, is T for Roll Under and 9,999 − T
   for Roll Over (T in hundredths). It runs from 1 (0.01%) to 9,800 (98%). Roll Under 49.50 and Roll
   Over 50.49 are both 49.50%.
4. The **multiplier** is 99% of fair: 9,900 / c, so 2.0000× at 49.50% and 1.0102× at 98%. The page
   shows it to four decimals; the server pays the exact fraction.
5. Target, win chance and multiplier are one choice seen three ways. The page takes any of them,
   by dragging the slider or typing in any of the three fields, and works out the other two. A
   typed multiplier M sets c = round(9,900 / M). The ⇄ button swaps Over and Under and keeps the
   chance.

### 2.2 Payout

A win is worth 9,900 · b / c cents on a bet of b cents, stake included. When c divides 9,900 · b that is
whole cents. Otherwise the win pays the whole cents and one more with a chance of exactly the part left
over (§0). At $1, 114 of the 9,800 chances are worth whole cents; at the others the last cent is drawn.

| Win chance | Multiplier | A $1 win pays | Return | SD at $1 (bets) |
|---:|---:|---|---:|---:|
| 0.01% | 9,900.0000× | $9,900.00 | 99% | 98.995 |
| 1.00% | 99.0000× | $99.00 | 99% | 9.850 |
| 10.00% | 9.9000× | $9.90 | 99% | 2.970 |
| 25.00% | 3.9600× | $3.96 | 99% | 1.715 |
| 33.33% | 2.9703× | $2.97, or $2.98 on 2.97% of wins | 99% | 1.400 |
| 49.50% | 2.0000× | $2.00 | 99% | 1.000 |
| 50.00% | 1.9800× | $1.98 | 99% | 0.990 |
| 60.00% | 1.6500× | $1.65 | 99% | 0.808 |
| 70.00% | 1.4143× | $1.41, or $1.42 on 42.86% of wins | 99% | 0.648 |
| 90.00% | 1.1000× | $1.10 | 99% | 0.330 |
| 97.06% | 1.0200× | $1.01, or $1.02 on 99.88% of wins | 99% | 0.172 |
| 98.00% | 1.0102× | $1.01, or $1.02 on 2.04% of wins | 99% | 0.141 |

### 2.3 Exact return

c of the 10,000 equally likely rolls win, and a win is worth 9,900 · b / c cents on average, so

    RTP(b, c) = c · (9,900 b / c) / (10,000 b) = 99%

at every chance, on both sides and at every bet. The slider only sets the swings. The SD of a round is
√(p·m² − 0.99²) bets for win probability p = c/10,000 and multiplier m, plus at most a hair for the
drawn cent (the last column above has it in).

The math script settles all 9,800 chances on both sides at nine bets from $1 to $100,000, the drawn
cent included: 176,400 cases, each exactly 99%. The unit tests run all 10,000 rolls against all 19,600
targets, and play a spread of them through the engine.

### 2.4 Monte Carlo

Ten million rolls with the engine's `drawRoll`, each settled against eight bets with its own `wins`
and `winPayout`, the drawn cent included; then 300,000 rolls through the whole engine. The 10,000
faces get a chi-square: 10,097.3 on 9,999 degrees of freedom (critical 10,436.0 at p = 0.001).

| Bet | N | Published | Measured | SE | z |
|---|---:|---:|---:|---:|---:|
| under 49.50, $1 | 10,000,000 | 99.0000% | 98.9961% | 0.0316% | -0.12 |
| over 50.49, $1 | 10,000,000 | 99.0000% | 99.0118% | 0.0316% | +0.37 |
| under 70.00, $1 | 10,000,000 | 99.0000% | 99.0138% | 0.0205% | +0.67 |
| over 2.90, $1 | 10,000,000 | 99.0000% | 99.0001% | 0.0054% | +0.01 |
| under 0.01, $1 | 10,000,000 | 99.0000% | 99.6930% | 3.1414% | +0.22 |
| under 33.33, $7 | 10,000,000 | 99.0000% | 98.9855% | 0.0443% | -0.33 |
| over 60.00, $25 | 10,000,000 | 99.0000% | 98.9965% | 0.0384% | -0.09 |
| under 98.00, $1 | 10,000,000 | 99.0000% | 99.0042% | 0.0045% | +0.95 |
| engine under 70.00, $1 | 300,000 | 99.0000% | 98.8637% | 0.1184% | -1.15 |

---

## 3. Limbo

### 3.1 Rules

1. Choose a target multiplier x from 1.01× to 1,000,000.00× on the 0.01 grid (the page takes the
   target or the win chance, and works out the other), and a bet.
2. The server draws a result R on the same grid, from 1.00× to 1,000,000.00×. If R ≥ x the bet wins
   and pays x times the bet (a whole-dollar bet times a two-decimal x is whole cents); otherwise it
   loses.
3. The page counts the big number up from 1.00× to R, on a log scale, and shows it green on a win
   and red on a loss.

### 3.2 The draw, and why every target returns 99%

Work in hundredths, X = 100x. Draw U uniformly from (0, 1) and set

    R = ⌊99 / U⌋, clamped to [100, 100,000,000].

**Claim.** For every target 101 ≤ X ≤ 10⁸, P(R ≥ X) = 99/X; that is, P(result ≥ x) = 0.99/x.

**Proof.** For an integer X, ⌊99/U⌋ ≥ X exactly when 99/U ≥ X, that is when U ≤ 99/X. U is
uniform, so that has probability 99/X, which is below 1 for X ≥ 100. Clamping changes only results
below 100, which lose to every target, and results above 10⁸, which become 10⁸ and still reach
every target. So P(R ≥ X) = 99/X for every target a bet can name. ∎

A bet on x therefore wins with probability 0.99/x and pays x: its return is exactly 99%, whatever
the target. Two consequences: the result is 1.00×, below every target, exactly 1% of the time
(U > 0.99), and it reaches 1,000,000× with probability 9.9 × 10⁻⁷.

**No rounding.** U is never rounded to a float. Its base-2³² digits are the generator's words, read
one at a time. After n words U lies in [A / 2³²ⁿ, (A + 1) / 2³²ⁿ). Since ⌊99/U⌋ only falls as U grows,
the result lies between ⌊99 · 2³²ⁿ / (A + 1)⌋ and ⌊99 · 2³²ⁿ / A⌋. When those agree after clamping,
every U in the interval gives the same result, so it is exactly ⌊99/U⌋ for the U the digits go on to
spell, and no more words are read. One word decides all but about 3 draws in 10,000; two words decide
the rest but for about one in 10¹¹ (`drawResult` in `shared/src/games/limbo/rules.ts`, integer
arithmetic throughout). The math script checks the switch at U = 99/X for 20,561 targets from 1.01×
to 1,000,000×, and the unit tests do it for every X up to 200.00× and 3,000 more above.

| Target | Win chance | SD per bet |
|---:|---:|---:|
| 1.01× | 98.02% | 0.141 |
| 1.50× | 66.00% | 0.711 |
| 2.00× | 49.50% | 1.000 |
| 10.00× | 9.900% | 2.987 |
| 100.00× | 0.9900% | 9.900 |
| 1,000.00× | 0.09900% | 31.45 |
| 10,000.00× | 0.009900% | 99.49 |
| 1,000,000.00× | 0.0000990% | 995.0 |

### 3.3 Monte Carlo

Ten million results from the engine's `drawResult`, each settled against nine targets; the same
draws check P(R ≥ x) = 0.99/x at eleven points from 1.01× to 1,000,000× (z from −1.83 to +0.67);
then 300,000 bets through the whole engine. The tallies share their draws, so they rise and fall
together. Reruns on other seeds and on the production generator scatter z both ways around zero.

| Bet | N | Published | Measured | SE | z |
|---|---:|---:|---:|---:|---:|
| 1.01x | 10,000,000 | 99.0000% | 98.9936% | 0.0045% | -1.44 |
| 1.50x | 10,000,000 | 99.0000% | 98.9702% | 0.0225% | -1.33 |
| 2.00x | 10,000,000 | 99.0000% | 98.9738% | 0.0316% | -0.83 |
| 3.33x | 10,000,000 | 99.0000% | 99.0293% | 0.0481% | +0.61 |
| 10.00x | 10,000,000 | 99.0000% | 98.9585% | 0.0944% | -0.44 |
| 100.00x | 10,000,000 | 99.0000% | 98.6950% | 0.3126% | -0.98 |
| 1,000.00x | 10,000,000 | 99.0000% | 99.0300% | 0.9946% | +0.03 |
| 10,000.00x | 10,000,000 | 99.0000% | 96.7000% | 3.1095% | -0.74 |
| 100,000.00x | 10,000,000 | 99.0000% | 92.0000% | 9.5916% | -0.73 |
| engine 2.50x | 300,000 | 99.0000% | 98.4467% | 0.2230% | -2.48 |

---

## 4. Keno

### 4.1 Rules

1. The board holds the numbers 1 to 40, eight across and five down. Pick 1 to 10 of them (or Auto
   Pick for ten at random), choose a risk (Classic, Low, Medium or High) and bet.
2. The server draws ten different numbers: a partial Fisher-Yates shuffle of 1 to 40 that stops
   after ten, so every ordered draw of ten is equally likely. The picks among them are the hits.
3. The bet pays the multiplier for its pick count and hits on the chosen risk's table (§4.2).
4. The page reveals the ten one at a time in the order drawn, marks each hit with a gem, and lights
   the paytable column for the hits so far. The picks stay on the board for the next game.

### 4.2 Paytables

The paytables have the shapes of Stake's ([stake-keno]) and started from its print, which returns
98.6538% to 99.0689% depending on risk and picks. The pays were then moved by a hair (3.76× for 3.8×)
so that every one of the forty tables lands on 99% exactly. Of the 172 pays above zero, 104 differ from
Stake's; the furthest is 4%, 0.24× for Stake's 0.25× (Classic, 5 picks, 1 hit). Rows are pick counts,
columns are hits, and a blank cell can't happen.

**Classic**

| Picks | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 0× | 3.96× |  |  |  |  |  |  |  |  |  |
| 2 | 0× | 1.89× | 4.56× |  |  |  |  |  |  |  |  |
| 3 | 0× | 1× | 3.08× | 10.61× |  |  |  |  |  |  |  |
| 4 | 0× | 0.78× | 1.84× | 5× | 22.81× |  |  |  |  |  |  |
| 5 | 0× | 0.24× | 1.4× | 4.14× | 16.6× | 36.46× |  |  |  |  |  |
| 6 | 0× | 0× | 1× | 3.68× | 7× | 16.7× | 38.92× |  |  |  |  |
| 7 | 0× | 0× | 0.46× | 3.02× | 4.5× | 14.01× | 31.1× | 60.6× |  |  |  |
| 8 | 0× | 0× | 0× | 2.2× | 4× | 13× | 21.8× | 55.2× | 69.87× |  |  |
| 9 | 0× | 0× | 0× | 1.56× | 2.99× | 7.95× | 15× | 44× | 59.6× | 85.68× |  |
| 10 | 0× | 0× | 0× | 1.4× | 2.26× | 4.46× | 7.98× | 17× | 49.4× | 79.2× | 100.2× |

**Low**

| Picks | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 0.7× | 1.86× |  |  |  |  |  |  |  |  |  |
| 2 | 0× | 2.01× | 3.76× |  |  |  |  |  |  |  |  |
| 3 | 0× | 1.1× | 1.38× | 26.11× |  |  |  |  |  |  |  |
| 4 | 0× | 0× | 2.2× | 7.89× | 90.51× |  |  |  |  |  |  |
| 5 | 0× | 0× | 1.5× | 4.21× | 13× | 300.46× |  |  |  |  |  |
| 6 | 0× | 0× | 1.1× | 2× | 6.2× | 100× | 698.47× |  |  |  |  |
| 7 | 0× | 0× | 1.1× | 1.6× | 3.51× | 14.97× | 226× | 699× |  |  |  |
| 8 | 0× | 0× | 1.1× | 1.5× | 1.99× | 5.55× | 39× | 101× | 790.67× |  |  |
| 9 | 0× | 0× | 1.1× | 1.3× | 1.7× | 2.47× | 7.52× | 50× | 251.34× | 1002× |  |
| 10 | 0× | 0× | 1.09× | 1.22× | 1.3× | 1.8× | 3.47× | 12.9× | 50.3× | 250× | 1008.87× |

**Medium**

| Picks | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 0.4× | 2.76× |  |  |  |  |  |  |  |  |  |
| 2 | 0× | 1.8× | 5.16× |  |  |  |  |  |  |  |  |
| 3 | 0× | 0× | 2.8× | 50.01× |  |  |  |  |  |  |  |
| 4 | 0× | 0× | 1.7× | 10.04× | 100.26× |  |  |  |  |  |  |
| 5 | 0× | 0× | 1.4× | 4× | 14× | 391.46× |  |  |  |  |  |
| 6 | 0× | 0× | 0× | 3× | 9× | 181× | 704.22× |  |  |  |  |
| 7 | 0× | 0× | 0× | 2× | 7× | 30× | 401× | 806.87× |  |  |  |
| 8 | 0× | 0× | 0× | 2× | 4× | 11× | 67.6× | 401× | 907.07× |  |  |
| 9 | 0× | 0× | 0× | 2× | 2.5× | 5.02× | 15.02× | 100× | 502.48× | 1002× |  |
| 10 | 0× | 0× | 0× | 1.6× | 2.01× | 3.99× | 6.9× | 25.8× | 100.1× | 503× | 999.84× |

**High**

| Picks | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 0× | 3.96× |  |  |  |  |  |  |  |  |  |
| 2 | 0× | 0× | 17.16× |  |  |  |  |  |  |  |  |
| 3 | 0× | 0× | 0× | 81.51× |  |  |  |  |  |  |  |
| 4 | 0× | 0× | 0× | 10× | 259.41× |  |  |  |  |  |  |
| 5 | 0× | 0× | 0× | 4.49× | 48× | 454.96× |  |  |  |  |  |
| 6 | 0× | 0× | 0× | 0× | 11× | 350× | 710.22× |  |  |  |  |
| 7 | 0× | 0× | 0× | 0× | 7× | 90× | 401× | 806.87× |  |  |  |
| 8 | 0× | 0× | 0× | 0× | 5× | 20× | 270.2× | 604× | 907.07× |  |  |
| 9 | 0× | 0× | 0× | 0× | 4× | 11.02× | 56.2× | 496× | 798× | 1005× |  |
| 10 | 0× | 0× | 0× | 0× | 3.5× | 8.01× | 13× | 62× | 503× | 796× | 1011.6× |

As with Plinko, stake.com refused automated requests, so the tables we started from come from copies
that agree cell for cell: [verify-keno], a verifier for Stake's game results whose table of hit
probabilities matches §4.3 to every digit it prints, and [vfair-keno] ("reference paytables").

### 4.3 Hit probabilities and exact return

With p picks, the draws of ten (as sets) with exactly h hits number C(p, h) · C(40 − p, 10 − h),
out of C(40, 10) = 847,660,528:

| Picks | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 75.0000% | 25.0000% |  |  |  |  |  |  |  |  |  |
| 2 | 55.7692% | 38.4615% | 5.7692% |  |  |  |  |  |  |  |  |
| 3 | 41.0931% | 44.0283% | 13.6640% | 1.2146% |  |  |  |  |  |  |  |
| 4 | 29.9869% | 44.4250% | 21.4192% | 3.9392% | 0.2298% |  |  |  |  |  |  |
| 5 | 21.6572% | 41.6484% | 27.7656% | 7.9330% | 0.9574% | 0.0383% |  |  |  |  |  |
| 6 | 15.4694% | 37.1266% | 32.1288% | 12.6929% | 2.3799% | 0.1970% | 0.00547% |  |  |  |  |
| 7 | 10.9196% | 31.8488% | 34.3967% | 17.6393% | 4.5732% | 0.5880% | 0.0338% | 0.000644% |  |  |  |
| 8 | 7.6106% | 26.4717% | 34.7441% | 22.2363% | 7.4834% | 1.3304% | 0.1188% | 0.00468% | 0.0000585% |  |  |
| 9 | 5.2323% | 21.4049% | 33.5033% | 26.0581% | 10.9444% | 2.5256% | 0.3118% | 0.0191% | 0.000494% | 0.00000366% |  |
| 10 | 3.5445% | 16.8784% | 31.0716% | 28.8200% | 14.7102% | 4.2365% | 0.6789% | 0.0575% | 0.00231% | 0.0000354% | 1.18e-7% |

Return = Σₕ C(p, h) · C(40 − p, 10 − h) · multₕ / C(40, 10). On every one of the forty tables that sum
is 83,918,392,272 hundredths, which is 99 × 847,660,528: exactly 99%, whatever the risk and however
many picks. No number is luckier than another, since the draw is uniform. The choice only sets the
swings, here as the SD per game in bets:

| Picks | Classic | Low | Medium | High |
|---:|---:|---:|---:|---:|
| 1 | 1.715 | 0.502 | 1.022 | 1.715 |
| 2 | 1.262 | 1.179 | 1.342 | 4.001 |
| 3 | 1.457 | 2.845 | 5.520 | 8.928 |
| 4 | 1.482 | 4.619 | 5.168 | 12.553 |
| 5 | 2.024 | 6.103 | 7.836 | 10.097 |
| 6 | 1.691 | 6.872 | 9.682 | 16.455 |
| 7 | 1.770 | 4.709 | 8.111 | 10.364 |
| 8 | 2.062 | 1.816 | 4.019 | 10.512 |
| 9 | 1.821 | 1.157 | 2.297 | 7.990 |
| 10 | 1.355 | 0.680 | 1.433 | 3.601 |

### 4.4 Monte Carlo

Five million draws with the engine's own `drawNumbers`, each scored for picks {1..p} for every p
from 1 to 10 on all four tables (forty tallies; any fixed picks see the same odds, since the draw
is uniform); then 200,000 games through the whole engine. The hit counts for ten picks get a
chi-square against §4.3 (8 and more pooled): 10.55 on 8 degrees of freedom (critical 26.12 at
p = 0.001).

| Bet | N | Published | Measured | SE | z |
|---|---:|---:|---:|---:|---:|
| Classic 1 pick | 5,000,000 | 99.0000% | 99.0121% | 0.0767% | +0.16 |
| Classic 2 picks | 5,000,000 | 99.0000% | 99.0136% | 0.0564% | +0.24 |
| Classic 3 picks | 5,000,000 | 99.0000% | 98.9661% | 0.0651% | -0.52 |
| Classic 4 picks | 5,000,000 | 99.0000% | 98.9791% | 0.0663% | -0.31 |
| Classic 5 picks | 5,000,000 | 99.0000% | 98.9435% | 0.0904% | -0.63 |
| Classic 6 picks | 5,000,000 | 99.0000% | 98.9789% | 0.0755% | -0.28 |
| Classic 7 picks | 5,000,000 | 99.0000% | 98.9889% | 0.0790% | -0.14 |
| Classic 8 picks | 5,000,000 | 99.0000% | 99.0159% | 0.0921% | +0.17 |
| Classic 9 picks | 5,000,000 | 99.0000% | 99.0038% | 0.0813% | +0.05 |
| Classic 10 picks | 5,000,000 | 99.0000% | 99.0196% | 0.0605% | +0.32 |
| Low 1 pick | 5,000,000 | 99.0000% | 99.0035% | 0.0225% | +0.16 |
| Low 2 picks | 5,000,000 | 99.0000% | 99.0188% | 0.0527% | +0.36 |
| Low 3 picks | 5,000,000 | 99.0000% | 98.8155% | 0.1269% | -1.45 |
| Low 4 picks | 5,000,000 | 99.0000% | 99.0238% | 0.2068% | +0.12 |
| Low 5 picks | 5,000,000 | 99.0000% | 98.6027% | 0.2687% | -1.48 |
| Low 6 picks | 5,000,000 | 99.0000% | 98.7723% | 0.3035% | -0.75 |
| Low 7 picks | 5,000,000 | 99.0000% | 98.7878% | 0.2070% | -1.03 |
| Low 8 picks | 5,000,000 | 99.0000% | 98.9192% | 0.0793% | -1.02 |
| Low 9 picks | 5,000,000 | 99.0000% | 98.9073% | 0.0500% | -1.85 |
| Low 10 picks | 5,000,000 | 99.0000% | 98.9549% | 0.0299% | -1.51 |
| Medium 1 pick | 5,000,000 | 99.0000% | 99.0072% | 0.0457% | +0.16 |
| Medium 2 picks | 5,000,000 | 99.0000% | 99.0097% | 0.0600% | +0.16 |
| Medium 3 picks | 5,000,000 | 99.0000% | 98.6879% | 0.2461% | -1.27 |
| Medium 4 picks | 5,000,000 | 99.0000% | 99.0112% | 0.2314% | +0.05 |
| Medium 5 picks | 5,000,000 | 99.0000% | 98.4911% | 0.3448% | -1.48 |
| Medium 6 picks | 5,000,000 | 99.0000% | 98.7294% | 0.4300% | -0.63 |
| Medium 7 picks | 5,000,000 | 99.0000% | 98.7174% | 0.3587% | -0.79 |
| Medium 8 picks | 5,000,000 | 99.0000% | 98.8895% | 0.1760% | -0.63 |
| Medium 9 picks | 5,000,000 | 99.0000% | 98.9236% | 0.1003% | -0.76 |
| Medium 10 picks | 5,000,000 | 99.0000% | 98.9970% | 0.0632% | -0.05 |
| High 1 pick | 5,000,000 | 99.0000% | 99.0121% | 0.0767% | +0.16 |
| High 2 picks | 5,000,000 | 99.0000% | 98.9322% | 0.1789% | -0.38 |
| High 3 picks | 5,000,000 | 99.0000% | 98.3989% | 0.3981% | -1.51 |
| High 4 picks | 5,000,000 | 99.0000% | 99.1198% | 0.5623% | +0.21 |
| High 5 picks | 5,000,000 | 99.0000% | 98.4938% | 0.4458% | -1.14 |
| High 6 picks | 5,000,000 | 99.0000% | 98.6009% | 0.7335% | -0.54 |
| High 7 picks | 5,000,000 | 99.0000% | 98.6185% | 0.4601% | -0.83 |
| High 8 picks | 5,000,000 | 99.0000% | 98.7601% | 0.4671% | -0.51 |
| High 9 picks | 5,000,000 | 99.0000% | 98.5876% | 0.3512% | -1.17 |
| High 10 picks | 5,000,000 | 99.0000% | 99.0119% | 0.1564% | +0.08 |
| engine Classic 7 picks | 200,000 | 99.0000% | 99.2689% | 0.3959% | +0.68 |

---

## Tips and celebrations (§1-4)

With Tips on, each page says what the numbers above say, and nothing else:

- **Plinko:** every board returns exactly 99%, and what the chosen risk does: Low keeps most drops
  near the bet, Medium loses more often for bigger edges, High loses most drops and pays the edges the
  most.
- **Dice:** every chance returns exactly 99%; how often this one wins and what it pays. The slider only
  sets the swings.
- **Limbo:** every target returns exactly 99%; a higher one only makes the swings bigger.
- **Keno:** every table returns exactly 99%, and how often this risk with this many picks pays something.

Nothing is ringed on these four pages, because no choice is worth more than another.

A win is celebrated (the banner and chime from `client/src/table/celebrate.ts`) only when it pays at
least ten times the bet: nice from 10×, big from 100×, huge from 1,000×. Anything less shows on the
page alone.

## Sources for §1-4

(For the Stake tables that Plinko and Keno started from.)


- [stake-plinko]: Stake, Plinko: https://stake.com/casino/games/plinko
- [stake-keno]: Stake, Keno: https://stake.com/casino/games/keno
- [anson-plinko]: A. Ho, plinko-game, "a replication of Stake.com's Plinko game", multiplier tables in
  `src/lib/constants/game.ts`: https://github.com/AnsonH/plinko-game
- [audited-plinko]: M. Powers, Provably_Audited, Stake Plinko multipliers in
  `Stake_Plinko/Multipliers.py`: https://github.com/michaelpowers8/Provably_Audited
- [bc-hackathon]: `src/lib/plinko.js`: https://github.com/gngenius02/bc-hackathon
- [stake-clone]: stake-originals-clone, `src/components/PlinkoGame/constants.js`:
  https://github.com/tanh1c/stake-originals-clone
- [verify-keno]: tokenwin/verify, Stake result verifier, `kenoMultipliers` and `kenoProbabilities` in
  `src/utils.ts`: https://github.com/tokenwin/verify
- [vfair-keno]: vfair-games, `libs/game-math/src/keno/keno-reference-paytables.ts`:
  https://github.com/vfairgames/vfair-games

[stake-plinko]: https://stake.com/casino/games/plinko
[stake-keno]: https://stake.com/casino/games/keno
[anson-plinko]: https://github.com/AnsonH/plinko-game
[audited-plinko]: https://github.com/michaelpowers8/Provably_Audited
[bc-hackathon]: https://github.com/gngenius02/bc-hackathon
[stake-clone]: https://github.com/tanh1c/stake-originals-clone
[verify-keno]: https://github.com/tokenwin/verify
[vfair-keno]: https://github.com/vfairgames/vfair-games

---

## 5. Tower

### 5.1 Rules

1. Choose a difficulty and a bet, and press Bet. The server builds the tower at once: for each of
   the nine rows, which tiles hide the dragon. Each row is an independent, uniform choice of `bad`
   tiles out of `tiles` (a partial Fisher-Yates over the row's tiles, `drawTower`).
2. Pick one tile on the lit row, starting at the bottom (click it, press 1 to 4, or Random pick,
   which the server draws). An egg climbs a row and lights the next; the dragon ends the climb and
   the bet is lost.
3. Cash out any time after the first egg: the bet pays the multiplier of the rows climbed. The
   ninth egg cashes out on its own.
4. When the climb ends, whichever way, the whole tower turns over. Until then the tiles you haven't
   picked live only in the server's state: no view and no event carries them.
5. Standing up mid-climb cashes out the eggs found; before the first pick the bet simply comes
   back and no round is counted.

| Difficulty | Tiles a row | Dragons | Eggs | An egg's chance |
|---|---:|---:|---:|---:|
| Easy | 4 | 1 | 3 | 3/4 |
| Medium | 3 | 1 | 2 | 2/3 |
| Hard | 2 | 1 | 1 | 1/2 |
| Expert | 3 | 2 | 1 | 1/3 |
| Master | 4 | 3 | 1 | 1/4 |

These are the rows of Stake's Dragon Tower ([casino-guide-tower], [americancasinos-tower]). Stake
prices them at 98% and rounds its multipliers (Easy tops out at 13.05×, Master at 256,901.12×);
here they are priced at 99% and paid to the last digit.

### 5.2 Multipliers

After k eggs the multiplier is 0.99 / P(k eggs) = 0.99 × (tiles / eggs)^k, that is
99 · tiles^k / eggs^k hundredths, kept as an exact fraction and never rounded:

| Row | Easy | Medium | Hard | Expert | Master |
|---:|---:|---:|---:|---:|---:|
| 1 | 1.32× | 1.485× | 1.98× | 2.97× | 3.96× |
| 2 | 1.76× | 2.2275× | 3.96× | 8.91× | 15.84× |
| 3 | 2.3467× | 3.3413× | 7.92× | 26.73× | 63.36× |
| 4 | 3.1289× | 5.0119× | 15.84× | 80.19× | 253.44× |
| 5 | 4.1719× | 7.5178× | 31.68× | 240.57× | 1,013.76× |
| 6 | 5.5625× | 11.2767× | 63.36× | 721.71× | 4,055.04× |
| 7 | 7.4166× | 16.9151× | 126.72× | 2,165.13× | 16,220.16× |
| 8 | 9.8888× | 25.3726× | 253.44× | 6,495.39× | 64,880.64× |
| 9 | 13.1851× | 38.0589× | 506.88× | 19,486.17× | 259,522.56× |

(Shown as the page shows them, §0. The part of a cent a win is worth is drawn when it is paid.)

### 5.3 Exact return

The dragons are placed uniformly and independently of the picks, so any tile on a row is an egg
with probability eggs/tiles whatever was picked before. k eggs come up with probability
(eggs/tiles)^k and are worth 0.99 · (tiles/eggs)^k times the bet, so a cash-out after any row of any
difficulty returns exactly 99%, whichever tiles were picked.

One more row is a fair bet: it wins with probability eggs/tiles and multiplies what rides by
tiles/eggs. So any plan for when to stop returns 99% too. Climbing adds risk, not value.

The math script checks the 45 rows at five bets from $1 to $100,000 with the drawn cent included. The
unit tests check the same in integers, enumerate every draw sequence of a row (each set of dragon tiles
comes up equally often), and play the engine through every tower they can enumerate whole (16,384
Easy towers to row 7, 19,683 Medium to row 9, 512 Hard, 7,776 Expert to row 5, 13,824 Master to row
3): the towers that survive, times what each is worth, come to 99 cents on the dollar.

### 5.4 Monte Carlo

Four million towers per difficulty from the engine's `drawTower`, climbed with a fixed pick per
row and cashed out at two rows from the same tower (so each difficulty's two tallies share their
draws); then 100,000 climbs through the whole engine with the server's random picks.

| Bet | N | Published | Measured | SE | z |
|---|---:|---:|---:|---:|---:|
| Easy, row 3 (2.35×) | 4,000,000 | 99.0000% | 99.0301% | 0.0579% | +0.52 |
| Easy, row 9 (13.19×) | 4,000,000 | 99.0000% | 99.0386% | 0.1738% | +0.22 |
| Medium, row 2 (2.23×) | 4,000,000 | 99.0000% | 99.0385% | 0.0553% | +0.70 |
| Medium, row 5 (7.52×) | 4,000,000 | 99.0000% | 99.1648% | 0.1272% | +1.30 |
| Hard, row 1 (1.98×) | 4,000,000 | 99.0000% | 98.8942% | 0.0495% | -2.14 |
| Hard, row 4 (15.84×) | 4,000,000 | 99.0000% | 98.8745% | 0.1916% | -0.66 |
| Expert, row 1 (2.97×) | 4,000,000 | 99.0000% | 99.0906% | 0.0700% | +1.29 |
| Expert, row 3 (26.73×) | 4,000,000 | 99.0000% | 99.2799% | 0.2527% | +1.11 |
| Master, row 1 (3.96×) | 4,000,000 | 99.0000% | 98.9487% | 0.0857% | -0.60 |
| Master, row 2 (15.84×) | 4,000,000 | 99.0000% | 98.7656% | 0.1915% | -1.22 |
| engine Medium, random picks, row 2 | 100,000 | 99.0000% | 99.2720% | 0.3501% | +0.78 |

### 5.5 Implementation notes

- `shared/src/games/tower/rules.ts`: `SPECS`, `multiplier` (hundredths, unrounded), `worth` (what a
  cash-out is worth, as an exact fraction of a cent), `payoutFor` (that, with the last cent drawn),
  `surviveChance`, `ladder`, `drawTower`.
- `engine.ts`: actions `bet { amount, difficulty }`, `pick { tile }`, `random`, `cashout`. The
  state's `bad` rows are server-only; the view carries `tower` only once the climb is over, and the
  `over` event is the first event to name a dragon the player didn't find.

---

## 6. Mines

### 6.1 Rules

1. Choose how many mines (1 to 24) and a bet, and press Bet. The server lays the mines at once: a
   uniform choice of m of the 25 tiles (`drawField`, a partial Fisher-Yates).
2. Turn tiles one at a time (click, or Random tile, which the server draws among the closed
   tiles). A gem raises the multiplier; a mine ends the round and the bet is lost.
3. Cash out any time after the first gem. Turning the last gem (25 − m of them) cashes out on its
   own.
4. When the round ends, whichever way, the whole board turns over. Until then the mines live only
   in the server's state: no view and no event carries them.
5. Standing up after a gem cashes out; before the first tile the bet comes back and no round is
   counted.

### 6.2 Multipliers

After k gems with m mines on the board the multiplier is 0.99 / P(k gems):

    m_k = 99 · C(25, k) / C(25 − m, k) hundredths, unrounded,

since the first k tiles turned are all safe with probability C(25 − m, k) / C(25, k), whichever
tiles they are (the mines are a uniform set, so the order of turning doesn't matter; it is also
C(25 − k, m) / C(25, m), the share of mine sets that miss k given tiles). A few rows, in times the bet
(the math script prints every mine count):

| Mines | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | Every gem |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 1.0313 | 1.0761 | 1.125 | 1.1786 | 1.2375 | 1.3026 | 1.375 | 1.4559 | 1.5469 | 1.65 | 24.75 (24) |
| 2 | 1.0761 | 1.1739 | 1.2857 | 1.4143 | 1.5632 | 1.7368 | 1.9412 | 2.1838 | 2.475 | 2.8286 | 297.00 (23) |
| 3 | 1.125 | 1.2857 | 1.4786 | 1.712 | 1.9974 | 2.3498 | 2.7904 | 3.3485 | 4.0661 | 5.0044 | 2,277.00 (22) |
| 5 | 1.2375 | 1.5632 | 1.9974 | 2.5848 | 3.3926 | 4.5235 | 6.139 | 8.5001 | 12.0418 | 17.5154 | 52,598.70 (20) |
| 8 | 1.4559 | 2.1838 | 3.3485 | 5.262 | 8.5001 | 14.1669 | 24.47 | 44.046 | 83.1981 | 166.40 | 1,070,759.25 (17) |
| 10 | 1.65 | 2.8286 | 5.0044 | 9.1747 | 17.5154 | 35.0308 | 73.9538 | 166.40 | 404.10 | 1,077.61 | 3,236,072.40 (15) |
| 15 | 2.475 | 6.60 | 18.975 | 59.6357 | 208.73 | 834.90 | 3,965.78 | 23,794.65 | 202,254.53 | 3,236,072.40 | 3,236,072.40 (10) |
| 20 | 4.95 | 29.70 | 227.70 | 2,504.70 | 52,598.70 | | | | | | 52,598.70 (5) |
| 24 | 24.75 | | | | | | | | | | 24.75 (1) |

Stake's Mines uses the same 0.99 · C(25, k) / C(25 − m, k) ([stake-analyzer-mines],
[stakearchive-mines]) and prints it to the cent: 24.75× for the first gem with 24 mines, 6.19× with
21. Here the multiplier keeps its last digit (6.1875× with 21) and the win is worth exactly that. The
largest on the board is 5,148,297× (12 mines and all 13 gems, or 13 mines and all 12).

### 6.3 Exact return

k gems with m mines come up with probability C(25 − m, k) / C(25, k) and are worth 0.99 over that, so
all 300 (mines, gems) stops return exactly 99%, at every bet. 108 of the multipliers are whole
hundredths; the others end in a part of a cent, which is drawn (§0).

One more tile is a fair bet: with t tiles closed and g gems among them it wins with probability g/t and
multiplies what rides by t/g. So any plan for when to stop returns 99% too.

The math script checks all 300 cells at five bets from $1 to $100,000 with the drawn cent included. The
unit tests check the same in integers, enumerate every draw sequence for 1 to 3 mines (25, 600 and
13,800: every set of mines comes up equally often), and play the engine through every board with 1 and
2 mines: the boards cleared, times what clearing one is worth, come to 99 cents on the dollar.

### 6.4 Monte Carlo

Four million boards per mine count from the engine's `drawField`, turned over in tile order (its
mines come back sorted, so the gems found before the first mine are the first mine's index), each
tallied at every stop in the plan; then 100,000 boards through the whole engine with the server's
random tiles.

| Bet | N | Published | Measured | SE | z |
|---|---:|---:|---:|---:|---:|
| 1 mine, 5 gems (1.24×) | 4,000,000 | 99.0000% | 99.0324% | 0.0247% | +1.31 |
| 1 mine, 24 gems (24.75×) | 4,000,000 | 99.0000% | 99.0043% | 0.2425% | +0.02 |
| 3 mines, 1 gem (1.13×) | 4,000,000 | 99.0000% | 99.0183% | 0.0183% | +1.00 |
| 3 mines, 5 gems (2.00×) | 4,000,000 | 99.0000% | 98.9836% | 0.0499% | -0.33 |
| 3 mines, 10 gems (5.00×) | 4,000,000 | 99.0000% | 99.0150% | 0.0997% | +0.15 |
| 5 mines, 3 gems (2.00×) | 4,000,000 | 99.0000% | 98.9386% | 0.0499% | -1.23 |
| 5 mines, 8 gems (8.50×) | 4,000,000 | 99.0000% | 98.9005% | 0.1363% | -0.73 |
| 10 mines, 2 gems (2.83×) | 4,000,000 | 99.0000% | 99.0212% | 0.0675% | +0.31 |
| 10 mines, 5 gems (17.52×) | 4,000,000 | 99.0000% | 98.9067% | 0.2021% | -0.46 |
| 24 mines, 1 gem (24.75×) | 4,000,000 | 99.0000% | 99.2017% | 0.2427% | +0.83 |
| engine 3 mines, random tiles, 5 gems | 100,000 | 99.0000% | 98.9087% | 0.3158% | -0.29 |

### 6.5 Implementation notes

- `shared/src/games/mines/rules.ts`: `choose`, `multiplier` (hundredths, unrounded), `worth`,
  `payoutFor` (with the last cent drawn), `gemsChance`, `gemsOf`, `drawField`.
- `engine.ts`: actions `bet { amount, mines }`, `reveal { tile }`, `random`, `cashout`. The state's
  `field` is server-only; the view carries it only once the round is over.

---

## 7. Hi-Lo

### 7.1 Rules

1. A card is always face up. Every card is drawn uniformly from a full 52-card deck, with
   replacement: each rank, ace (low) to king (high), comes up 1 time in 13 whatever came before.
2. Bet starts a round on the card showing. Skip replaces the card for free, between rounds as often
   as you like and up to 52 times in a round.
3. Guess what the next card will be. On a 2 to a queen: Higher or same, or Lower or same. On an ace
   nothing is lower, so the choice is Higher (strictly) or Same; on a king it is Same or Lower
   (strictly). That is Stake's Hi-Lo ([americancasinos-hilo], [ballislife-hilo]): neither button
   is ever a sure thing.
4. A right guess that wins on c ranks of 13 multiplies what rides by 13/c, its fair price. The house's
   1% comes off the bet once, with the first right guess, which therefore pays 0.99 × 13/c = 12.87/c. A
   wrong guess loses the bet. Cash out any time after a right guess.
5. The next card is drawn when the guess arrives: there is no next card anywhere before then, so
   there is nothing to hide.
6. A guess that would take the multiplier past 1,000,000× is refused: cash out first.
7. Standing up after a right guess cashes out; before one, the bet comes back and no round counts.

### 7.2 Multipliers

What the first right guess pays, by the card showing:

| Card | Higher (or same) | Lower (or same) |
|---|---|---|
| A | 12/13, 1.0725× (Higher) | 1/13, 12.87× (Same) |
| 2 | 12/13, 1.0725× | 2/13, 6.435× |
| 3 | 11/13, 1.17× | 3/13, 4.29× |
| 4 | 10/13, 1.287× | 4/13, 3.2175× |
| 5 | 9/13, 1.43× | 5/13, 2.574× |
| 6 | 8/13, 1.6088× | 6/13, 2.145× |
| 7 | 7/13, 1.8386× | 7/13, 1.8386× |
| 8 | 6/13, 2.145× | 8/13, 1.6088× |
| 9 | 5/13, 2.574× | 9/13, 1.43× |
| 10 | 4/13, 3.2175× | 10/13, 1.287× |
| J | 3/13, 4.29× | 11/13, 1.17× |
| Q | 2/13, 6.435× | 12/13, 1.0725× |
| K | 1/13, 12.87× (Same) | 12/13, 1.0725× (Lower) |

A guess after the first multiplies what rides by 13/c instead, a little more:

| Winning ranks c | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| First guess, 12.87/c | 12.87× | 6.435× | 4.29× | 3.2175× | 2.574× | 2.145× | 1.8386× | 1.6088× | 1.43× | 1.287× | 1.17× | 1.0725× |
| Each guess after it, 13/c | 13.00× | 6.50× | 4.3333× | 3.25× | 2.60× | 2.1667× | 1.8571× | 1.625× | 1.4444× | 1.30× | 1.1818× | 1.0833× |

After right guesses at counts c₁, c₂, ... cₙ the multiplier is 0.99 × Π 13/cᵢ, kept as the exact
fraction 99 · 13ⁿ / Πcᵢ hundredths and never rounded. The part of a cent a cash-out is worth is drawn
(§0).

### 7.3 Exact return

The first guess wins with probability c/13 and pays 0.99 × 13/c: 99% of the bet, on every card and
either side. Every guess after it wins with probability c/13 and multiplies what rides by 13/c: worth
exactly what rides already. The next card doesn't depend on anything before it, so what a round is worth
stays 0.99 of the bet at every step after the first, whatever guesses, skips and stopping rule the
player uses. **Every way of playing returns exactly 99%.** A likelier guess wins more often and pays
less, a long shot the other way round, and one more guess adds risk, not value. The ceiling (rule 6)
and the 52 skips only bound the round; they take nothing away.

| Plan (exact, over every path of ranks) | Paths | Return |
|---|---:|---:|
| The likelier side once, cash out | 169 | 99.0000% |
| The likelier side twice, cash out | 1,741 | 99.0000% |
| The likelier side three times, cash out | 17,065 | 99.0000% |
| The long shot twice, cash out | 757 | 99.0000% |
| Higher three times whatever shows, cash out | 6,553 | 99.0000% |
| Skip a 6, 7 or 8 (twice at most), then the likelier side twice | 21,373 | 99.0000% |
| The likelier side until it pays 2× or three are right, cash out | 13,813 | 99.0000% |

The math script enumerates those plans over every path of ranks in BigInt, the drawn cent included. The
unit tests do it for the likelier side up to three times and for six fixed plans, likely and not, and
play the engine through every path of one and two guesses (one card per rank stands for its four).

### 7.4 Monte Carlo

Ten million rounds per plan from the engine's `drawCard`, `wins` and `payoutFor`; then 100,000 rounds
through the whole engine with a skip on every third.

| Bet | N | Published | Measured | SE | z |
|---|---:|---:|---:|---:|---:|
| likelier side, cash out after 1 | 10,000,000 | 99.0000% | 99.0000% | 0.0180% | 0.00 |
| likelier side, cash out after 2 | 10,000,000 | 99.0000% | 99.0408% | 0.0286% | +1.43 |
| likelier side, cash out after 3 | 10,000,000 | 99.0000% | 98.9999% | 0.0389% | 0.00 |
| engine, likelier side, cash out after 2 | 100,000 | 99.0000% | 99.1404% | 0.2802% | +0.50 |

### 7.5 Implementation notes

- `shared/src/games/hilo/rules.ts`: `winCount`, `wins`, `guessLabel`, `exact` (the multiplier as a
  fraction), `payMult`, `worth`, `payoutFor` (with the last cent drawn), `guessAllowed` (the ceiling),
  `likelierGuess`.
- `engine.ts`: actions `bet { amount }`, `guess { dir: 'hi' | 'lo' }`, `skip`, `cashout`. The trail
  of the round's cards is in the view; the next card is drawn inside the guess.

---

## 8. Crash

### 8.1 Rules

1. A Crash table runs its own rounds from its first seat, one player or twelve, with no leader and
   no Start (`GameInfo.autoStart`): a **betting window** of 7 seconds (it closes 1 second after
   every connected player has a bet in), the **flight**, the **crash**, 3 seconds of wreckage, the
   next window. With nobody seated it rests.
2. Bet in the window, with or without an **auto cash-out** from 1.01× to 9,999.99×. A bet can be
   cancelled until the window closes. A bet pressed during a flight waits for the next window.
3. At launch the multiplier starts at 1.00× and climbs as m(t) = e^(0.00006·t), t in ms since the
   launch (the usual crash curve, [zizobet-crash]), shown floored to the cent. Every screen draws
   the same curve from the server's launch time on the server's clock.

| Multiplier | 1.01× | 1.50× | 2.00× | 3.00× | 5.00× | 10.00× | 100.00× | 1,000.00× | 10,000.00× |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Reached at | 0.166 s | 6.758 s | 11.553 s | 18.311 s | 26.824 s | 38.377 s | 76.753 s | 115.130 s | 153.506 s |

4. The **crash point** C is drawn by the server at launch, after the last bet is in, and is kept in
   its state only: no view, event or timer a player sees carries it until the crash. The rocket
   crashes the moment the multiplier reaches C.
5. A bet is paid only below the crash point: an auto cash-out at x pays x times the bet if x < C; a
   **Cash out** press is judged when it reaches the server, at its clock, and pays the multiplier
   at that moment, floored to the cent, if the crash moment hasn't passed (it is then always below
   C). A press that arrives after the crash moment loses, even if the crash hasn't been sent yet.
   Whole-dollar bets times two-decimal multipliers are whole cents: no rounding.
6. Everyone at the table sees every bet, cash-out and crash as it happens: the table beside the
   graph lists name, bet, where each player got out and their profit. Auto targets stay private
   until they pay.
7. Standing up mid-flight cashes the bet out at the multiplier on the server's clock, like a press.
   Dropping (a lost connection) leaves the bet in the air: it is settled by its auto cash-out or by
   the crash, and after two minutes away the seat is cashed out with whatever it holds. Standing up
   in the window hands the bet back.

### 8.2 The crash point, and why every cash-out returns 99%

In hundredths, the crash point C runs from 100 (1.00×) to 1,000,000 (10,000×), with

    P(C > k) = 99/k   for every k from 100 up to 999,999.

So one round in a hundred crashes at 1.00× the moment it launches (P(C = 100) = 1 − 99/100), and
P(C = k) = 99/(k(k − 1)) for 100 < k < 1,000,000, with the rest, 99/999,999, at the cap.

This is Bustabit's distribution ⌊99/(1 − U)⌋ ([crashgamesplay-algorithm]) moved up one hundredth.
The brief asked for P(C ≥ x) = 0.99/x and payment only below the crash point; taken together
literally those would return 0.99·x/(x + 0.01) at x. Here "the multiplier gets past x" (C > x) has
probability 0.99/x, which gives exactly 1% at 1.00× and exactly 99% on every cash-out:

**Claim.** A cash-out at any x from 1.01× to 9,999.99× returns exactly 99%, whether it is an auto
target or a press at any moment.

**Proof.** An auto cash-out at k hundredths pays k/100 when C > k, which has probability 99/k: the
return is (k/100)(99/k) = 0.99. A press at time t pays multAt(t), the largest k with timeTo(k) ≤ t,
when t < timeTo(C). Since timeTo never decreases, t < timeTo(C) exactly when multAt(t) < C: a
press at a moment fixed in advance is an auto cash-out at multAt(t), and returns 0.99. Any way of
deciding when to press uses only the time (the crash point is hidden until the crash), so it is a
mixture of such moments and returns 0.99 too. ∎

**The draw, with no rounding.** `drawCrash` first flips a 1-in-100 coin for the 1.00× rounds, then
finds C in (100, 1,000,000] by bisection. At a node (lo, hi], known to hold C, it goes to (mid, hi]
with probability (S(mid) − S(hi)) / (S(lo) − S(hi)), where S(x) = 99/x below the cap and 0 at it:
lo(hi − mid) / (mid(hi − lo)), or lo/mid when hi is the cap. Each coin is an exact integer fraction
below 2^53, flipped with an exact uniform integer draw (`randBelow`: 53 bits from two words, with
rejection). By induction every node is reached with probability S(lo) − S(hi) (the root with
S(100) − S(cap) = 99/100), so each leaf (k − 1, k] is reached with S(k − 1) − S(k) = P(C = k). The
math script and the unit tests check that coin identity in integers at all 999,899 nodes of the
production tree, and walk the whole tree in exact fractions for small caps (10.00×, 12.34× and
20.00×), leaf by leaf.

| Cash out at | Wins | Return | SD per bet |
|---:|---:|---:|---:|
| 1.01× | 98.02% | 99% | 0.141 |
| 1.50× | 66.00% | 99% | 0.711 |
| 2.00× | 49.50% | 99% | 1.000 |
| 5.00× | 19.80% | 99% | 1.992 |
| 10.00× | 9.900% | 99% | 2.987 |
| 100.00× | 0.9900% | 99% | 9.900 |
| 1,000.00× | 0.09900% | 99% | 31.45 |
| 9,999.99× | 0.009900% | 99% | 99.49 |

### 8.3 Monte Carlo

Ten million crash points from the engine's `drawCrash`, each settled against five auto targets
(the tallies share their draws); the same draws count the 1.00× rounds. Then 60,000 rounds through
the whole engine at a two-seat table: one seat presses Cash out at a moment picked before each
flight (0 to 20 s after launch) and judged on the table's clock, the other rides an auto cash-out
at 1.80×.

| Bet | N | Published | Measured | SE | z |
|---|---:|---:|---:|---:|---:|
| auto 1.01× | 10,000,000 | 99.0000% | 99.0070% | 0.0044% | +1.58 |
| auto 1.50× | 10,000,000 | 99.0000% | 98.9817% | 0.0225% | -0.81 |
| auto 2.00× | 10,000,000 | 99.0000% | 98.9675% | 0.0316% | -1.03 |
| auto 10.00× | 10,000,000 | 99.0000% | 98.9440% | 0.0944% | -0.59 |
| auto 100.00× | 10,000,000 | 99.0000% | 98.7950% | 0.3128% | -0.66 |
| rounds over at 1.00× | 10,000,000 | 1.0000% | 0.9942% | 0.0031% | -1.86 |
| engine, press 0 to 20 s after launch | 60,000 | 99.0000% | 99.1522% | 0.3939% | +0.39 |
| engine, auto 1.80× | 60,000 | 99.0000% | 99.0060% | 0.3656% | +0.02 |

### 8.4 The table and its money

- **Deadlines.** The engine's deadline is the next moment the server must act: the window's close,
  the next auto target the flight will reach before C, the crash, the next window. The table's
  alarm runs `tick` then, so auto cash-outs are paid at their exact multiplier however late the
  alarm fires, in the order the curve reached them, before the crash if both are due.
- **After a restart** (`shiftDeadlines`) the window and the pause after a crash wait for players
  to reconnect; a flight is never moved, because rewinding the curve would let someone cash out
  below a multiplier the table had already passed.
- **Live bets.** A bet counts as live (`liveBets`) from the moment it is placed until it is paid or
  the crash takes it, so the table never cashes out a seat with a bet in the air. `seatLeaving`
  settles what is due first, then pays a riding bet at the multiplier on the clock; the bet is
  then marked paid, and the crash settles only bets still riding, so no bet is ever settled twice.
- The worker tests play all of this in the real Durable Object: two players, one paid on an auto
  cash-out and one taken by the crash, with D1 moving by exactly those amounts; a press judged on
  the server's clock and a press that arrives too late; a player who drops mid-flight, paid by
  their auto cash-out while away and cashed out when the grace period ends; and a player who
  stands up mid-flight.

### 8.5 Implementation notes

- `shared/src/games/crash/rules.ts`: `RATE`, `timeTo`, `multAt`, `randBelow`, `splitOdds`,
  `drawCrash`, the cap.
- `engine.ts`: actions `bet { amount, auto }`, `cancel`, `cashout`; events `betting`, `bet`,
  `closing`, `cancel`, `launch`, `cashout`, `crash`, `idle`.
- The page shows `multAt(t)`, the same function the server pays with, and draws the unrounded curve
  behind it. Its t comes from a clock that runs on the frames and leans on `serverNow() − launchAt`
  (`client/src/games/crash/clock.ts`), so the rocket moves evenly when a message arrives early or late.
  The page's clock is for looking at: a press is judged on the server's.

---

## Tips and celebrations (§5-8)

With Tips on, each page says what the numbers above say:

- **Tower:** before a climb, every row of every difficulty returns exactly 99%. On the first row, that no
  tile is likelier than another. After an egg, that the next row is a fair bet, with its chance and what
  it multiplies by (Cash out is ringed, being the choice that adds no risk).
- **Mines:** the same three: every stop returns exactly 99% with any number of mines, no tile is
  likelier than another, and the next tile is a fair bet (Cash out is ringed after a gem).
- **Hi-Lo:** before a right guess, that both guesses return exactly 99%, and which side is likelier
  (ringed; between rounds Bet is). After one, that the next guess is a fair bet (Cash out is ringed).
- **Crash:** every cash-out point returns exactly 99%; a lower target only wins more often, and
  watching the curve can't tell when it will crash.

A win is celebrated only when it pays at least ten times the bet (the site's shared threshold, as
for §1-4); anything less shows on the page alone.

## Sources for §5-8

- [casino-guide-tower]: casino.guide, Dragon Tower: the five difficulties, tiles and eggs per row,
  and Stake's multiplier table: https://casino.guide/dragon-tower/
- [americancasinos-tower]: AmericanCasinos, Stake.us Dragon Tower guide:
  https://www.americancasinos.com/en/sweepstakes-casino/stake-us-dragon-tower-guide-20230606-0001/
- [stake-analyzer-mines]: Stake Analyzer, Mines payout table and formula:
  https://stakeanalyzer.live/payouts/mines
- [stakearchive-mines]: StakeArchive, Mines guide (first-tile multipliers by mine count):
  https://stakearchive.app/guides/mines
- [americancasinos-hilo]: AmericanCasinos, Stake.us Hilo guide (the chance of each button by card,
  with Higher and Same on an ace, Same and Lower on a king):
  https://www.americancasinos.com/en/sweepstakes-casino/stake-us-hilo-game-20230420-0008/
- [ballislife-hilo]: Ballislife, Stake HiLo guide (unlimited decks, the ace and king buttons, 52
  skips): https://ballislife.com/betting/reviews/stake-us/hilo/
- [zizobet-crash]: Zizobet, The Maths Behind Crash Games (the curve e^(0.00006 t)):
  https://blog.zizobet.com/post/maths-behind-crash-games-multiplier-curves
- [crashgamesplay-algorithm]: CrashGamesPlay, Crash Game Algorithm (Bustabit's
  max(1, ⌊99/(1 − X)⌋/100)): https://crashgamesplay.com/guides/crash-game-algorithm/

[casino-guide-tower]: https://casino.guide/dragon-tower/
[americancasinos-tower]: https://www.americancasinos.com/en/sweepstakes-casino/stake-us-dragon-tower-guide-20230606-0001/
[stake-analyzer-mines]: https://stakeanalyzer.live/payouts/mines
[stakearchive-mines]: https://stakearchive.app/guides/mines
[americancasinos-hilo]: https://www.americancasinos.com/en/sweepstakes-casino/stake-us-hilo-game-20230420-0008/
[ballislife-hilo]: https://ballislife.com/betting/reviews/stake-us/hilo/
[zizobet-crash]: https://blog.zizobet.com/post/maths-behind-crash-games-multiplier-curves
[crashgamesplay-algorithm]: https://crashgamesplay.com/guides/crash-game-algorithm/

---

## 9. Coinflip

### 9.1 Rules

1. Choose heads or tails and a bet, and press Bet. The stake comes off the stack and the server
   flips a fair coin (`randInt(rng, 2)`) in the same step.
2. A wrong call ends the round and the bet is lost. A right call pays 1.98× and leaves the round
   open: call again (either side, or Random call) to double what rides, or cash out.
3. After k right calls in a row the multiplier is 0.99 × 2^k (1.98×, 3.96×, 7.92×, ...). The
   twentieth right call, at 1,038,090.24×, cashes out on its own.
4. Each flip is drawn when it is called, never ahead of time, so there is no hidden state at all.
5. Standing up (or cashing out of the table) with a streak riding cashes the streak out first. A
   round is only ever open after a right call, so there is always something to pay.

This is the shape of Stake's Flip: a 1.98× first call and a streak you can keep riding. Here the
house takes its 1% once, on the whole streak, like Mines and Tower (0.99 / P(k right)), rather than
on every call.

### 9.2 Multipliers and exact return

In hundredths the multiplier is 99 · 2^k, a whole number, so no payout is ever rounded. k right
calls come up with probability 2^−k, so a cash-out after k returns 99 · 2^k · 2^−k / 100 = 99%
exactly, for every k.

| Right calls | Multiplier | Chance | Return | SD |
|---:|---:|---:|---:|---:|
| 1 | 1.98× | 1 in 2 | 99.0000% | 0.990 |
| 2 | 3.96× | 1 in 4 | 99.0000% | 1.715 |
| 3 | 7.92× | 1 in 8 | 99.0000% | 2.619 |
| 4 | 15.84× | 1 in 16 | 99.0000% | 3.834 |
| 5 | 31.68× | 1 in 32 | 99.0000% | 5.512 |
| 6 | 63.36× | 1 in 64 | 99.0000% | 7.858 |
| 8 | 253.44× | 1 in 256 | 99.0000% | 15.809 |
| 10 | 1,013.76× | 1 in 1,024 | 99.0000% | 31.665 |
| 15 | 32,440.32× | 1 in 32,768 | 99.0000% | 179.206 |
| 20 | 1,038,090.24× | 1 in 1,048,576 | 99.0000% | 1,013.760 |

Any plan for when to stop returns 99% too, however it depends on what came before: from k right
calls, calling again is worth ½ · 99 · 2^(k+1) = 99 · 2^k hundredths, exactly what cashing out pays,
so no stopping rule can gain or lose against another. The unit tests check every k, and play the
engine through all 256 sequences of eight flips under three different stopping plans (a fixed
streak, stop after two tails have shown, a streak that depends on the first side), summing what
came back exactly: 99% of what went in, each time.

### 9.3 Monte Carlo

Ten million rounds from the engine's `flip`, each settled against four stops (so the four tallies
share their flips); then 300,000 rounds through the whole engine, cashing out after two.

| Bet | N | Published | Measured | SE | z |
|---|---:|---:|---:|---:|---:|
| Cash out after 1 (1.98×) | 10,000,000 | 99.0000% | 98.9252% | 0.0313% | -2.39 |
| Cash out after 3 (7.92×) | 10,000,000 | 99.0000% | 98.8877% | 0.0828% | -1.36 |
| Cash out after 6 (63.36×) | 10,000,000 | 99.0000% | 98.7751% | 0.2482% | -0.91 |
| Cash out after 10 (1,013.76×) | 10,000,000 | 99.0000% | 99.7236% | 1.0050% | +0.72 |
| engine, cash out after 2 | 300,000 | 99.0000% | 99.1412% | 0.3132% | +0.45 |

The four stops share their flips, so their z-scores move together. The first (z −2.39) is inside 3
SE on the fixed seed; two reruns on the production generator (`MC_RNG=crypto`) measured 98.9541%
and 98.9939% for it (z −1.47 and −0.20).

### 9.4 Implementation notes

- `shared/src/games/coinflip/rules.ts`: `streakMult` (hundredths), `streakPayout`, `flip`,
  `returnAt`, `MAX_STREAK` = 20.
- `engine.ts`: actions `bet { amount, side }` (takes the stake and flips), `flip { side }`,
  `cashout`; events `bet`, `flip { call, side, win, streak, mult }`, `over { outcome, streak, mult,
  payout }`. `liveBets` is the stake while a streak rides; `seatLeaving` cashes it out.

---

## 10. Wheel

### 10.1 Rules

1. Choose a risk (Low, Medium or High), how many segments (10, 20, 30, 40 or 50) and a bet, and
   press Spin.
2. The server picks one segment uniformly (`randInt(rng, segments)`) and pays the bet times the
   multiplier printed on it; blank segments pay nothing. The wheel on the page turns onto that
   segment, landing somewhere across it.
3. One spin is one round, settled in the step that takes the bet.

### 10.2 The fifteen wheels

Every segment is equally likely, so a wheel's return is the average of its multipliers. Each of
the fifteen averages exactly 0.99:

| Wheel | 10 | 20 | 30 | 40 | 50 |
|---|---|---|---|---|---|
| Low | 1.50× ×1, 1.20× ×7, 0 ×2 | 1.50× ×2, 1.20× ×14, 0 ×4 | 1.50× ×3, 1.20× ×21, 0 ×6 | 1.50× ×4, 1.20× ×28, 0 ×8 | 1.50× ×5, 1.20× ×35, 0 ×10 |
| Medium | 3× ×1, 2× ×1, 1.90× ×1, 1.50× ×2, 0 ×5 | 3× ×1, 2× ×6, 1.80× ×1, 1.50× ×2, 0 ×10 | 4× ×1, 3× ×1, 2× ×6, 1.70× ×1, 1.50× ×6, 0 ×15 | 3× ×4, 2× ×7, 1.60× ×1, 1.50× ×8, 0 ×20 | 5× ×1, 3× ×3, 2× ×8, 1.50× ×13, 0 ×25 |
| High | 9.90× ×1, 0 ×9 | 19.80× ×1, 0 ×19 | 29.70× ×1, 0 ×29 | 39.60× ×1, 0 ×39 | 49.50× ×1, 0 ×49 |

Low (two blanks in ten, seven 1.20×, one 1.50×) and High (one segment at 0.99 × segments) have the
counts of Stake's Wheel ([stakelink-wheel], [stake-analyzer-wheel]; 49.50× on High 50 is Stake's top
Wheel pay), and so does Medium 20 (3×, six 2×, 1.8×, two 1.5×, ten blanks). The other Medium wheels
keep the same pay levels, half the wheel blank, with counts chosen so each averages exactly 0.99.
On Medium, blanks and paying segments alternate all the way round.

| Wheel | SD by segments (10, 20, 30, 40, 50) | Pays something | Pays more than the bet |
|---|---|---:|---:|
| Low | 0.503 on all five | 80% | 80% |
| Medium | 1.063, 1.028, 1.095, 1.065, 1.134 | 50% | 50% |
| High | 2.970, 4.315, 5.331, 6.183, 6.930 | 1 in segments | 1 in segments |

The unit tests check every wheel's counts and exact return, that Medium alternates, and spin the
engine onto each of the 450 segments in turn, checking the payout and the stack each time.

### 10.3 Monte Carlo

Two million spins of each wheel from the engine's `drawSegment`; then 300,000 spins through the
whole engine on Medium 30.

| Wheel | N | Published | Measured | SE | z |
|---|---:|---:|---:|---:|---:|
| Low 10 | 2,000,000 | 99.0000% | 98.9913% | 0.0356% | -0.24 |
| Low 20 | 2,000,000 | 99.0000% | 98.9937% | 0.0356% | -0.18 |
| Low 30 | 2,000,000 | 99.0000% | 99.0193% | 0.0356% | +0.54 |
| Low 40 | 2,000,000 | 99.0000% | 98.9857% | 0.0356% | -0.40 |
| Low 50 | 2,000,000 | 99.0000% | 98.9809% | 0.0356% | -0.54 |
| Medium 10 | 2,000,000 | 99.0000% | 99.0287% | 0.0752% | +0.38 |
| Medium 20 | 2,000,000 | 99.0000% | 99.0093% | 0.0727% | +0.13 |
| Medium 30 | 2,000,000 | 99.0000% | 98.9604% | 0.0775% | -0.51 |
| Medium 40 | 2,000,000 | 99.0000% | 98.8851% | 0.0753% | -1.53 |
| Medium 50 | 2,000,000 | 99.0000% | 99.0821% | 0.0802% | +1.02 |
| High 10 | 2,000,000 | 99.0000% | 99.0480% | 0.2101% | +0.23 |
| High 20 | 2,000,000 | 99.0000% | 99.0693% | 0.3052% | +0.23 |
| High 30 | 2,000,000 | 99.0000% | 98.4778% | 0.3760% | -1.39 |
| High 40 | 2,000,000 | 99.0000% | 99.2237% | 0.4377% | +0.51 |
| High 50 | 2,000,000 | 99.0000% | 98.7525% | 0.4894% | -0.51 |
| engine Medium 30 | 300,000 | 99.0000% | 99.0144% | 0.2002% | +0.07 |

### 10.4 Implementation notes

- `shared/src/games/wheel/rules.ts`: `WHEELS[risk][segments]` (hundredths, clockwise from the
  top), `drawSegment`, `payoutFor`, `wheelReturn`, `wheelTable`.
- `engine.ts`: action `spin { bet, risk, segments }`; event `spin { segment, mult, payout, stack,
  restAt }`. `restAt` (three seconds on) is when the page's wheel comes to rest, so the casino's
  big-win feed never tells a result before the page shows it.

---

## 11. Cases

### 11.1 Rules

1. Choose a case (Starter, Classic, High Roller or Vault) and its price (the bet), and press Open.
2. The server draws the item: a number below 1,000,000 (`randInt`), and the items laid end to end
   by weight, cheapest first. The bet times the item's multiplier comes back.
3. The page runs a reel of item cards past its marker and stops on the item the server drew. The
   rest of the reel is drawn by the page, at the case's own odds, for show; only the card under the
   marker is the result. Quick open runs a short reel (1.3 seconds against 5.6).
4. One case is one round, settled in the step that takes the bet.

An item's rarity (its colour) follows from what it pays: under 1× Common, 1× Uncommon, 2× Rare,
5× Epic, 20× Legendary, 100× Mythic, 500× and up Exotic.

### 11.2 The four cases

Every case's weights add to 1,000,000 and Σ weight × multiplier is exactly 99 × 1,000,000
hundredths, so every case returns exactly 99%. The weights of each case's two cheapest items were
solved for that; the rest fall away smoothly to the top item.

| Item | Starter | Classic | High Roller | Vault |
|---|---|---|---|---|
| Clay Chip | 0.20× · 215,925 | 0.10× · 300,215 | 0.10× · 376,340 | 0.05× · 390,800 |
| Pair of Dice | 0.50× · 216,824 | 0.30× · 233,795 | 0.25× · 249,004 | 0.20× · 262,850 |
| Ace of Spades | 0.80× · 226,900 | 0.60× · 176,400 | 0.50× · 171,180 | 0.50× · 158,564 |
| Lucky Horseshoe | 1.20× · 136,140 | 1.00× · 117,600 | | |
| Cherries | 1.50× · 90,760 | 1.50× · 78,400 | | |
| Silver Dollar | 2.00× · 56,725 | 2.50× · 49,000 | 1.00× · 91,296 | 1.00× · 90,608 |
| Pocket Watch | 3.00× · 34,035 | 5.00× · 27,440 | 2.00× · 57,060 | 2.00× · 56,630 |
| Gold Ring | 5.00× · 17,018 | 10.00× · 11,760 | 4.00× · 34,236 | 5.00× · 28,315 |
| Gold Bar | 10.00× · 5,673 | 25.00× · 3,920 | 10.00× · 13,694 | 15.00× · 9,061 |
| Lucky Seven | | 50.00× · 1,470 | 25.00× · 4,565 | 50.00× · 2,265 |
| Blue Diamond | | | 50.00× · 1,712 | 150.00× · 680 |
| Gold Crown | | | 100.00× · 685 | 500.00× · 170 |
| Champion Trophy | | | 250.00× · 228 | |
| Briefcase of Cash | | | | 1,000.00× · 57 |

| Case | Top item | Pays more than the case | SD | Return |
|---|---|---:|---:|---:|
| Starter | 10× Gold Bar, 1 in 176 | 34.04% | 1.074 | 99.0000% |
| Classic | 50× Lucky Seven, 1 in 680 | 17.20% | 2.774 | 99.0000% |
| High Roller | 250× Champion Trophy, 1 in 4,386 | 11.22% | 5.436 | 99.0000% |
| Vault | 1,000× Briefcase of Cash, 1 in 17,544 | 9.72% | 11.072 | 99.0000% |

The unit tests check each case's total weight and exact return, draw each item at both edges of
its range of numbers, and open each case through the engine onto every item.

### 11.3 Monte Carlo

Five million cases of each kind from the engine's `drawItem`, each item's count also checked
against its weight (every item within 4.5 binomial SE); then 300,000 quick Starter cases through
the whole engine.

| Case | N | Published | Measured | SE | z |
|---|---:|---:|---:|---:|---:|
| Starter | 5,000,000 | 99.0000% | 98.9840% | 0.0480% | -0.33 |
| Classic | 5,000,000 | 99.0000% | 99.2500% | 0.1245% | +2.01 |
| High Roller | 5,000,000 | 99.0000% | 99.2038% | 0.2457% | +0.83 |
| Vault | 5,000,000 | 99.0000% | 99.4955% | 0.5009% | +0.99 |
| engine Starter, quick | 300,000 | 99.0000% | 99.1725% | 0.1969% | +0.88 |

### 11.4 Implementation notes

- `shared/src/games/cases/rules.ts`: `CASE_INFO` (names, kinds, multipliers, weights), `itemAt`,
  `drawItem`, `rarityOf`, `caseReturn`.
- `engine.ts`: action `open { bet, case, quick }`; event `open { case, item, mult, payout, stack,
  quick, restAt }`, with `restAt` when the reel stops (for the big-win feed).

---

## 12. Diamonds

### 12.1 Rules

1. Choose a bet and press Bet. The server draws five gems, each one of seven colours with equal
   chance, independently (`randInt(rng, 7)` five times). The page sets them down one by one.
2. The hand pays by how the colours group, like a poker hand: five of a kind, four of a kind, a
   full house (three and two), three of a kind, two pair, a pair, or nothing.
3. One hand is one round, settled in the step that takes the bet.

### 12.2 Paytable and exact return

All 7^5 = 16,807 hands are equally likely; the math script and the unit tests enumerate every one.

| Hand | Pays | Hands | Chance |
|---|---:|---:|---:|
| Five of a kind | 66.99× | 7 | 0.0416% (1 in 2,401) |
| Four of a kind | 5.00× | 210 | 1.2495% |
| Full house | 4.00× | 420 | 2.4990% |
| Three of a kind | 3.00× | 2,100 | 12.4948% |
| Two pair | 2.00× | 3,150 | 18.7422% |
| Pair | 0.10× | 8,400 | 49.9792% |
| No match | 0 | 2,520 | 14.9938% |

The return is Σ hands × pay / (100 × 16,807) = 1,663,893 / 1,680,700 = 99.0000% exactly (SD 1.866).
A hand pays more than its bet 35.03% of the time and something 85.01% of the time.

This is Stake's Diamonds table, seven colours and all ([stake-analyzer-diamonds], [deadspin-diamonds]),
with one change: Stake pays five of a kind 50×, for a return of 98.2924% (Stake prints 98.29%). Here
five of a kind pays 66.99×, which makes it exactly 99%. It has to be five of a kind that moves: every
other pattern comes in multiples of 7 × 30 = 210 hands, so any change to them moves the total by a
multiple of 210 hundredths, and 99% needs 1,663,893 − 1,617,000 = 46,893 = 7 × 6,699 more than the
other rows give. No rounder figure for five of a kind lands on 99% exactly.

### 12.3 Monte Carlo

Ten million hands from the engine's `drawGems`, each pattern's count checked against its
enumerated rate; then 300,000 hands through the whole engine.

| Bet | N | Published | Measured | SE | z |
|---|---:|---:|---:|---:|---:|
| Every hand | 10,000,000 | 99.0000% | 99.1265% | 0.0591% | +2.14 |
| engine | 300,000 | 99.0000% | 98.5184% | 0.3350% | -1.44 |

| Pattern | Measured | Published | z |
|---|---:|---:|---:|
| Five of a kind | 0.0420% | 0.0416% | +0.51 |
| Four of a kind | 1.2625% | 1.2495% | +3.70 |
| Full house | 2.4998% | 2.4990% | +0.16 |
| Three of a kind | 12.5044% | 12.4948% | +0.91 |
| Two pair | 18.7483% | 18.7422% | +0.50 |
| Pair | 49.9306% | 49.9792% | -3.07 |
| No match | 15.0124% | 14.9938% | +1.66 |

The pattern rates are seven correlated checks on one fixed seed, each held to 4 SE; two runs on the
production generator (`MC_RNG=crypto`) put four of a kind at −0.32 and −1.11 and the return at
−0.33 and +0.05 SE.

### 12.4 Implementation notes

- `shared/src/games/diamonds/rules.ts`: `PAYS` (hundredths), `WAYS`, `drawGems`, `groups`,
  `patternOf`, `matched` (the gems that make the pattern, which the page lights), `exactReturn`.
- `engine.ts`: action `bet { bet }`; event `draw { gems, pattern, mult, payout, stack }`.

---

## Tips and celebrations (§9-12)

With Tips on, each page says what the numbers above say: nothing to choose changes the return.

- **Coinflip:** heads and tails are an even 50%, and every stop returns exactly 99%; mid-streak,
  cashing out and calling again are worth exactly the same.
- **Wheel:** all fifteen wheels return exactly 99%; risk and segments only change how often it pays.
- **Cases:** every case returns exactly 99%; a bigger case trades steady small items for rare big ones.
- **Diamonds:** every gem is drawn on its own, so a hand returns 99% whatever came before it.

A win is celebrated only when it pays at least ten times the bet (the site's shared threshold):
four right calls in a row at Coinflip, High risk on 20 segments or more at Wheel, a 10× item or better from a case, five
of a kind at Diamonds. Anything less shows on the page alone.

## Sources for §9-12

- [stakelink-wheel]: Stake Wheel: segments, risk levels, and the 49.50× top pay on High 50 (one
  segment, 49 blanks); Low 50 as ten grey, five green, thirty-five white:
  https://stakelink.in/stake-wheel-india/
- [stake-analyzer-wheel]: Stake Analyzer, Wheel payout tables (Medium 20: 3×, 2×, 1.8×, 1.5× and
  blanks): https://stakeanalyzer.live/payouts/wheel
- [stake-analyzer-diamonds]: Stake Analyzer, Diamonds paytable (seven colours, 16,807 outcomes,
  50× / 5× / 4× / 3× / 2× / 0.1× / 0): https://stakeanalyzer.live/payouts/diamonds
- [deadspin-diamonds]: Deadspin, Stake Diamonds rules and payouts (98.29% RTP, five of a kind
  about once in 2,500 rounds): https://deadspin.com/sweepstakes-casinos/reviews/stake-us/games/diamonds/

[stakelink-wheel]: https://stakelink.in/stake-wheel-india/
[stake-analyzer-wheel]: https://stakeanalyzer.live/payouts/wheel
[stake-analyzer-diamonds]: https://stakeanalyzer.live/payouts/diamonds
[deadspin-diamonds]: https://deadspin.com/sweepstakes-casinos/reviews/stake-us/games/diamonds/

---

## 13. Crossing

Crossing, Pump, Snakes and Rock Paper Scissors share one round (`shared/src/games/climb.ts`): a bet, then
one step after another, each of which multiplies what rides or loses the bet, and a cash-out whenever
you like. The rules that hold for all four:

- **Each step is drawn when it is asked for**, never ahead of time. Nothing about the next step exists
  anywhere until you take it, so there is nothing to hide.
- **The house's 1% comes off the bet once.** The multiplier is 0.99 over the chance of getting that far
  (at Snakes, 0.99 times the squares landed on), kept exact, and the part of a cent left over is drawn
  when it is paid (§0).
- **Every further step is a fair bet**: its chance times what it multiplies by is 1, so going on and
  cashing out are worth the same on average.
- **The last step there is pays on its own.** Standing up mid-round cashes out what the steps are worth.
  Before the first step the bet comes back and no round is counted.

### 13.1 Rules

1. Choose a difficulty and a bet, and press Bet. The chicken stands at the kerb.
2. Twenty tokens stand for the road, and 1, 3, 5 or 10 of them are cars (Easy, Medium, Hard, Expert).
   Every lane draws one of the tokens left, each as likely as the next, and doesn't put it back
   (`randInt(20 − k)` after k lanes). A car ends the round and the bet is lost. Anything else, and the
   chicken is over the lane.
3. So the road gets busier as it goes: after k lanes the next is safe with chance
   (20 − cars − k) / (20 − k).
4. Cash out after any lane. The last lane there can be (every token but the cars) cashes out on its own.
5. After a cash-out the same draws go on without you, and the page says where the next car was. The bet
   is already paid by then: it changes nothing but the regret.

| Difficulty | Cars in 20 | Lanes | First lane safe | Last lane safe | All the way pays | All the way comes up |
|---|---:|---:|---:|---:|---:|---:|
| Easy | 1 | 19 | 95.00% | 50.00% | 19.80× | 1 in 20 |
| Medium | 3 | 17 | 85.00% | 25.00% | 1,128.60× | 1 in 1,140 |
| Hard | 5 | 15 | 75.00% | 16.67% | 15,348.96× | 1 in 15,504 |
| Expert | 10 | 10 | 50.00% | 9.09% | 182,908.44× | 1 in 184,756 |

### 13.2 Multipliers

k lanes are safe with probability C(20 − cars, k) / C(20, k), and lane k pays 0.99 over that. In brackets,
the chance of getting there:

| Lane | Easy | Medium | Hard | Expert |
|---:|---:|---:|---:|---:|
| 1 | 1.0421× (95.00%) | 1.1647× (85.00%) | 1.32× (75.00%) | 1.98× (50.00%) |
| 2 | 1.10× (90.00%) | 1.3831× (71.58%) | 1.7914× (55.26%) | 4.18× (23.68%) |
| 3 | 1.1647× (85.00%) | 1.6597× (59.65%) | 2.4804× (39.91%) | 9.405× (10.53%) |
| 4 | 1.2375× (80.00%) | 2.0154× (49.12%) | 3.514× (28.17%) | 22.8407× (4.33%) |
| 5 | 1.32× (75.00%) | 2.4804× (39.91%) | 5.1112× (19.37%) | 60.9086× (1.63%) |
| 6 | 1.4143× (70.00%) | 3.1005× (31.93%) | 7.6668× (12.91%) | 182.73× (1 in 185) |
| 7 | 1.5231× (65.00%) | 3.9462× (25.09%) | 11.9262× (8.30%) | 639.54× (1 in 646) |
| 8 | 1.65× (60.00%) | 5.13× (19.30%) | 19.38× (5.11%) | 2,771.34× (1 in 2,799) |
| 9 | 1.80× (55.00%) | 6.84× (14.47%) | 33.2229× (2.98%) | 16,628.04× (1 in 16,796) |
| 10 | 1.98× (50.00%) | 9.405× (10.53%) | 60.9086× (1.63%) | 182,908.44× (1 in 184,756) |
| 11 | 2.20× (45.00%) | 13.4357× (7.37%) | 121.82× (1 in 123) | |
| 12 | 2.475× (40.00%) | 20.1536× (4.91%) | 274.09× (1 in 277) | |
| 13 | 2.8286× (35.00%) | 32.2457× (3.07%) | 730.90× (1 in 738) | |
| 14 | 3.30× (30.00%) | 56.43× (1.75%) | 2,558.16× (1 in 2,584) | |
| 15 | 3.96× (25.00%) | 112.86× (1 in 114) | 15,348.96× (1 in 15,504) | |
| 16 | 4.95× (20.00%) | 282.15× (1 in 285) | | |
| 17 | 6.60× (15.00%) | 1,128.60× (1 in 1,140) | | |
| 18 | 9.90× (10.00%) | | | |
| 19 | 19.80× (5.00%) | | | |

### 13.3 Exact return

Reaching lane k is worth 0.99 · C(20, k) / C(20 − cars, k) and comes up with probability
C(20 − cars, k) / C(20, k), so a cash-out at any lane of any difficulty returns exactly 99%.

The next lane is a fair bet. It is safe with chance (20 − cars − k) / (20 − k), and
C(20, k + 1) / C(20, k) · C(20 − cars, k) / C(20 − cars, k + 1) = (20 − k) / (20 − cars − k) is what it
multiplies by. So any plan for when to stop returns 99% too. The math script multiplies out the draws
one at a time and checks all 61 stops at five bets from $1 to $100,000, the drawn cent included;
`shared/test/online-odds.test.ts` checks the same through the game's own functions. A harder road only
swings more (SD per round in bets, by the lane where you stop):

| Difficulty | after 1 | after 3 | after 5 | after 10 |
|---|---:|---:|---:|---:|
| Easy | 0.227 | 0.416 | 0.572 | 0.990 |
| Medium | 0.416 | 0.814 | 1.215 | 2.886 |
| Hard | 0.572 | 1.215 | 2.020 | 7.702 |
| Expert | 0.990 | 2.886 | 7.702 | 425.533 |

### 13.4 Monte Carlo

200,000 rounds a row through the whole engine at $1: bet, lanes until the stop, cash out, chip moves.

| Bet | N | Published | Measured | SE | z |
|---|---:|---:|---:|---:|---:|
| Easy, lane 5 | 200,000 | 99.0000% | 98.8020% | 0.1281% | -1.55 |
| Medium, lane 4 | 200,000 | 99.0000% | 99.0488% | 0.2253% | +0.22 |
| Hard, lane 3 | 200,000 | 99.0000% | 99.1295% | 0.2717% | +0.48 |
| Expert, lane 2 | 200,000 | 99.0000% | 98.5540% | 0.3968% | -1.12 |

### 13.5 Implementation notes

- `shared/src/games/crossing/rules.ts` is `tokenRules(20, ...)` from `climb.ts`: `most`, `nextChance`,
  `chanceOf`, `multOf`.
- `climb.ts`: actions `bet { amount, difficulty }`, `step`, `cashout`; events `bet { round, bet, opts }`,
  `step { n, mark, safe, mult }`, `over { round, bet, opts, outcome, steps, mult, payout, ahead }` (outcome
  `cashout`, `top` or `bust`) and `void` when a bet comes back unplayed. `ahead` is how many more steps
  would have been safe, after a cash-out at Crossing and Pump and null otherwise.
- The page all four share is `client/src/games/online/climb.ts`. Space bets and goes on, C cashes out.

---

## 14. Pump

### 14.1 Rules

1. Choose a difficulty and a bet, and press Bet.
2. Twenty-five tokens stand for the pumps, and 1, 3, 5 or 10 of them are pins. Every pump draws one of
   the tokens left, as at Crossing: a pin bursts the balloon and the bet is lost, anything else blows it
   bigger.
3. After k pumps the next is safe with chance (25 − pins − k) / (25 − k).
4. Cash out after any pump. When only pins are left the balloon is as big as it goes, and it cashes out
   on its own. After a cash-out the page says how many more pumps would have held (§13.1, rule 5).

| Difficulty | Pins in 25 | Pumps | First pump safe | Last pump safe | All the way pays | All the way comes up |
|---|---:|---:|---:|---:|---:|---:|
| Easy | 1 | 24 | 96.00% | 50.00% | 24.75× | 1 in 25 |
| Medium | 3 | 22 | 88.00% | 25.00% | 2,277.00× | 1 in 2,300 |
| Hard | 5 | 20 | 80.00% | 16.67% | 52,598.70× | 1 in 53,130 |
| Expert | 10 | 15 | 60.00% | 9.09% | 3,236,072.40× | 1 in 3,268,760 |

### 14.2 Multipliers

k pumps hold with probability C(25 − pins, k) / C(25, k), and pay 0.99 over that. In brackets, the chance
of getting there:

| Pump | Easy | Medium | Hard | Expert |
|---:|---:|---:|---:|---:|
| 1 | 1.0313× (96.00%) | 1.125× (88.00%) | 1.2375× (80.00%) | 1.65× (60.00%) |
| 2 | 1.0761× (92.00%) | 1.2857× (77.00%) | 1.5632× (63.33%) | 2.8286× (35.00%) |
| 3 | 1.125× (88.00%) | 1.4786× (66.96%) | 1.9974× (49.57%) | 5.0044× (19.78%) |
| 4 | 1.1786× (84.00%) | 1.712× (57.83%) | 2.5848× (38.30%) | 9.1747× (10.79%) |
| 5 | 1.2375× (80.00%) | 1.9974× (49.57%) | 3.3926× (29.18%) | 17.5154× (5.65%) |
| 6 | 1.3026× (76.00%) | 2.3498× (42.13%) | 4.5235× (21.89%) | 35.0308× (2.83%) |
| 7 | 1.375× (72.00%) | 2.7904× (35.48%) | 6.139× (16.13%) | 73.9538× (1.34%) |
| 8 | 1.4559× (68.00%) | 3.3485× (29.57%) | 8.5001× (11.65%) | 166.40× (1 in 168) |
| 9 | 1.5469× (64.00%) | 4.0661× (24.35%) | 12.0418× (8.22%) | 404.10× (1 in 408) |
| 10 | 1.65× (60.00%) | 5.0044× (19.78%) | 17.5154× (5.65%) | 1,077.61× (1 in 1,088) |
| 11 | 1.7679× (56.00%) | 6.2555× (15.83%) | 26.2731× (3.77%) | 3,232.84× (1 in 3,265) |
| 12 | 1.9038× (52.00%) | 7.9615× (12.43%) | 40.8692× (2.42%) | 11,314.94× (1 in 11,429) |
| 13 | 2.0625× (48.00%) | 10.35× (9.57%) | 66.4125× (1.49%) | 49,031.40× (1 in 49,527) |
| 14 | 2.25× (44.00%) | 13.80× (7.17%) | 113.85× (1 in 115) | 294,188.40× (1 in 297,160) |
| 15 | 2.475× (40.00%) | 18.975× (5.22%) | 208.73× (1 in 211) | 3,236,072.40× (1 in 3,268,760) |
| 16 | 2.75× (36.00%) | 27.1071× (3.65%) | 417.45× (1 in 422) | |
| 17 | 3.0938× (32.00%) | 40.6607× (2.43%) | 939.26× (1 in 949) | |
| 18 | 3.5357× (28.00%) | 65.0571× (1.52%) | 2,504.70× (1 in 2,530) | |
| 19 | 4.125× (24.00%) | 113.85× (1 in 115) | 8,766.45× (1 in 8,855) | |
| 20 | 4.95× (20.00%) | 227.70× (1 in 230) | 52,598.70× (1 in 53,130) | |
| 21 | 6.1875× (16.00%) | 569.25× (1 in 575) | | |
| 22 | 8.25× (12.00%) | 2,277.00× (1 in 2,300) | | |
| 23 | 12.375× (8.00%) | | | |
| 24 | 24.75× (4.00%) | | | |

These are Mines' multipliers (§6.2) with as many mines as pins: turning tiles that are gems and pumping a
balloon that holds are the same draw.

### 14.3 Exact return

The argument is Crossing's (§13.3) with 25 tokens: all 81 stops return exactly 99%, at every bet, and one
more pump is always a fair bet. The math script and `online-odds.test.ts` check each of them. SD per round
in bets, by the pump where you stop:

| Difficulty | after 1 | after 3 | after 5 | after 10 |
|---|---:|---:|---:|---:|
| Easy | 0.202 | 0.366 | 0.495 | 0.808 |
| Medium | 0.366 | 0.695 | 0.999 | 1.994 |
| Hard | 0.495 | 0.999 | 1.542 | 4.045 |
| Expert | 0.808 | 1.994 | 4.045 | 32.647 |

### 14.4 Monte Carlo

200,000 rounds a row through the whole engine at $1.

| Bet | N | Published | Measured | SE | z |
|---|---:|---:|---:|---:|---:|
| Easy, pump 6 | 200,000 | 99.0000% | 99.1740% | 0.1242% | +1.40 |
| Medium, pump 4 | 200,000 | 99.0000% | 98.8913% | 0.1891% | -0.58 |
| Hard, pump 3 | 200,000 | 99.0000% | 98.7058% | 0.2233% | -1.32 |
| Expert, pump 2 | 200,000 | 99.0000% | 98.4968% | 0.3013% | -1.67 |

### 14.5 Implementation notes

- `shared/src/games/pump/rules.ts` is `tokenRules(25, ...)`; the round is `climb.ts`, with the actions and
  events of §13.5.

---

## 15. Snakes

### 15.1 Rules

1. Choose a board (Easy to Master) and a bet, and press Bet. The counter stands on Start, with eleven
   squares round the board, 2 to 12.
2. Roll: the server throws two dice (`randInt(6)` twice) and the counter walks their sum from Start. A
   snake there loses the bet. Any other square multiplies what rides by the number printed on it.
3. Every roll starts from Start again, so each is the same bet as the last. Cash out after any roll; the
   fifth cashes out on its own.

The squares, with how many of the 36 ways two dice fall land on each:

| Square | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | Snakes | A safe roll | Σ ways × factor |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Ways of 36 | 1 | 2 | 3 | 4 | 5 | 6 | 5 | 4 | 3 | 2 | 1 | | | |
| Easy | 2.00× | 1.40× | 1.20× | 1.15× | 1.00× | snake | 1.00× | 1.15× | 1.20× | 1.40× | 2.00× | 1 | 30/36 = 83.33% | 36.00 |
| Medium | 3.00× | 2.00× | 1.50× | snake | 1.30× | snake | 1.30× | snake | 1.50× | 2.00× | 3.00× | 3 | 22/36 = 61.11% | 36.00 |
| Hard | 6.00× | 3.00× | 2.00× | snake | snake | snake | snake | snake | 2.00× | 3.00× | 6.00× | 5 | 12/36 = 33.33% | 36.00 |
| Expert | 10.00× | 4.00× | snake | snake | snake | snake | snake | snake | snake | 4.00× | 10.00× | 7 | 6/36 = 16.67% | 36.00 |
| Master | 18.00× | snake | snake | snake | snake | snake | snake | snake | snake | snake | 18.00× | 9 | 2/36 = 5.56% | 36.00 |

### 15.2 Multipliers

After any rolls that missed the snakes the multiplier is 0.99 × the factor of every square landed on:
Easy after a 2 and a 3 pays 0.99 × 2 × 1.4 = 2.772×.

| Board | Safe for 1 / 2 / 3 / 4 / 5 rolls | SD after 1 / 2 / 3 / 4 / 5 rolls (bets) | The most five rolls pay |
|---|---:|---:|---:|
| Easy | 83.33% / 69.44% / 57.87% / 48.23% / 40.19% | 0.497 / 0.745 / 0.970 / 1.194 / 1.425 | 31.68× |
| Medium | 61.11% / 37.35% / 22.82% / 13.95% / 8.52% | 0.879 / 1.468 / 2.152 / 3.009 / 4.120 | 240.57× |
| Hard | 33.33% / 11.11% / 3.70% / 1.23% / 1 in 243 | 1.617 / 3.492 / 6.880 / 13.273 / 25.467 | 7,698.24× |
| Expert | 16.67% / 2.78% / 1 in 216 / 1 in 1,296 / 1 in 7,776 | 2.491 / 7.192 / 19.635 / 53.231 / 144.171 | 99,000.00× |
| Master | 5.56% / 1 in 324 / 1 in 5,832 / 1 in 104,976 / 1 in 1,889,568 | 4.082 / 17.792 / 75.597 / 320.758 / 1,360.869 | 1,870,672.32× |

### 15.3 Exact return

Each board is priced so that a roll is a fair bet: Σ ways × factor is exactly 36 on every one (the last
column of the squares), so a roll multiplies what rides by 36/36 = 1 on average. The 0.99 comes off once.
So cashing out after one roll, after five, or by any plan in between returns exactly 99%.

The math script counts every sequence of safe squares up to five rolls on every board (159,314 of them,
each weighted by its ways) with the drawn cent included, and gets 99% after each number of rolls. The
unit tests do it over all 36 falls of the dice, and all 36 × 36 falls of two rolls, with the game's own
functions at five bets.

### 15.4 Monte Carlo

200,000 rounds a row through the whole engine at $1.

| Bet | N | Published | Measured | SE | z |
|---|---:|---:|---:|---:|---:|
| Easy, 3 rolls | 200,000 | 99.0000% | 98.8241% | 0.2168% | -0.81 |
| Medium, 2 rolls | 200,000 | 99.0000% | 98.3308% | 0.3270% | -2.05 |
| Hard, 2 rolls | 200,000 | 99.0000% | 98.6782% | 0.7841% | -0.41 |
| Expert, 1 roll | 200,000 | 99.0000% | 97.8447% | 0.5537% | -2.09 |
| Master, 1 roll | 200,000 | 99.0000% | 99.4980% | 0.9149% | +0.54 |

### 15.5 Implementation notes

- `shared/src/games/snakes/rules.ts`: `FACTORS` (hundredths), `ways`, `snakesOn`, `safeChance`, `roll`,
  `multiplier`, `worth`. A roll is kept as its two dice in one number (`markOf`, 11 to 66).
- The round is `climb.ts`, with the actions and events of §13.5; `difficulty` is the board.

---

## 16. Rock Paper Scissors

### 16.1 Rules

1. Choose a bet and a hand. Bet and the first throw go together.
2. The house throws one of the three hands at random when your throw arrives (`randInt(3)`), whatever you
   threw and whatever came before. Paper beats rock, scissors beat paper, rock beats scissors.
3. A win doubles what rides, a draw changes nothing (throw again), and a loss ends the round.
4. Cash out any time after a win. The twentieth win, at 1,038,090.24×, cashes out on its own. A round also
   ends after 200 throws, draws included, and pays what rides, so that it always ends.
5. Standing up after only draws pays 0.99× the bet, what it is worth by then.

### 16.2 Multipliers and exact return

After w wins the multiplier is 0.99 × 2^w, a whole number of hundredths, so nothing is ever rounded or
drawn. Whatever you throw, one of the three hands loses to it, one matches it and one beats it, so a throw
multiplies what rides by ⅓ · 2 + ⅓ · 1 + ⅓ · 0 = 1 on average: a fair bet. The 0.99 comes off once, and
every stop returns exactly 99%. Draws cancel out: w wins come before a loss once in 2^w rounds, as at
Coinflip (§9.2), and the two games pay the same.

| Hands won | Multiplier | Chance | Return | SD |
|---:|---:|---:|---:|---:|
| 1 | 1.98× | 1 in 2 | 99.0000% | 0.990 |
| 2 | 3.96× | 1 in 4 | 99.0000% | 1.715 |
| 3 | 7.92× | 1 in 8 | 99.0000% | 2.619 |
| 4 | 15.84× | 1 in 16 | 99.0000% | 3.834 |
| 5 | 31.68× | 1 in 32 | 99.0000% | 5.512 |
| 6 | 63.36× | 1 in 64 | 99.0000% | 7.858 |
| 8 | 253.44× | 1 in 256 | 99.0000% | 15.809 |
| 10 | 1,013.76× | 1 in 1,024 | 99.0000% | 31.665 |
| 15 | 32,440.32× | 1 in 32,768 | 99.0000% | 179.206 |
| 20 | 1,038,090.24× | 1 in 1,048,576 | 99.0000% | 1,013.760 |

No hand is better than another, and there is no pattern to find. The math script counts every sequence of
200 throws, for every stop from 1 win to 20, and gets exactly 99% each time.

### 16.3 Monte Carlo

200,000 rounds a row through the whole engine at $1, throwing the three hands in turn.

| Bet | N | Published | Measured | SE | z |
|---|---:|---:|---:|---:|---:|
| 1 win | 200,000 | 99.0000% | 99.3049% | 0.2214% | +1.38 |
| 3 wins | 200,000 | 99.0000% | 98.6713% | 0.5849% | -0.56 |

### 16.4 Implementation notes

- `shared/src/games/rps/rules.ts`: `beats`, `multOf`, `worth`, `winsIn`, `MAX_WINS` = 20, `MAX_THROWS` = 200.
- The round is `climb.ts`: `step { choice }` is the hand (0 rock, 1 paper, 2 scissors), and a step's `mark`
  is both hands in one number. The bet has no other choices.

---

## Tips and celebrations (§13-16)

With Tips on, each page says what the numbers above say: nothing to choose changes the return.

- **Crossing, Pump, Snakes:** every lane, pump or board returns exactly 99%; a harder one wins less often
  and pays more, so only the swings change.
- **Rock Paper Scissors:** the house throws at random every time, so no hand is better than another.
- **Mid-round, all four:** cashing out now and going on are worth the same on average.

A win is celebrated only when it pays at least ten times the bet (the site's shared threshold), and then a
round that went all the way has a title of its own: "Across the road", "As big as it goes", "Five rolls,
no bites" or "Twenty in a row". Anything less shows on the page alone.
