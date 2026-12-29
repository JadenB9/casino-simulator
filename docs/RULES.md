# Rules and Odds

Every game in the casino follows standard Las Vegas Strip rules and pays real odds. This page
is the summary. The full rules, every paytable, the strategy charts and the sources are in:

- [rules/table-games.md](rules/table-games.md): blackjack, roulette, craps, baccarat, Casino War,
  the Big Six wheel, Sic Bo, the Yard Wheel, Let It Ride and Pai Gow Poker
- [rules/cards-and-machines.md](rules/cards-and-machines.md): Three Card Poker, video poker,
  slots, Texas Hold'em
- [rules/online-games.md](rules/online-games.md): the online games on the lounge computers
- [rules/parlour-games.md](rules/parlour-games.md): bingo in the bingo hall and pachinko in the
  parlour
- [rules/limits.md](rules/limits.md): table limits chosen at every table (tiers up to $500,000 a
  bet, custom to $1,000,000), buy-ins, Max, and the machines' coin values
- [math/](math/): the dependency-free Node scripts that enumerate each game exactly
  (`node docs/math/three-card-poker.mjs` and so on)

## How the numbers are checked

- **Money is exact.** Balances are integer cents, table bets are whole dollars, and every payout
  is paid to the cent with no rounding. The few craps bets that would need fractions of a cent
  take bets in their real-table steps instead (place 6/8 in $6 units, lay bets in $2, $3 or $6
  units). Hold'em pots that don't split evenly give the odd chip to the first winner left of
  the button. Online Dice, Tower, Mines, Hi-Lo, Crossing, Pump and Snakes pay 0.99 over the chance of
  winning, which is rarely a whole number of cents: the part of a cent left over is itself paid as a
  fair bet (a win worth 147.857... cents pays 148 cents 6 times in 7 and 147 the rest), so it is worth
  its exact multiplier at any bet. Plinko, Limbo, Keno, Crash, Coinflip, Wheel, Cases, Diamonds and Rock
  Paper Scissors pay two-decimal multipliers, so they never round at all. All sixteen online games
  return exactly 99%.
- **The server draws every card and number** with `crypto.getRandomValues` and rejection
  sampling (no modulo bias), and shuffles shoes with Fisher-Yates.
- **Rule tables are tested cell by cell** (the blackjack chart, the baccarat drawing rules, the
  video poker hold list, every paytable), because one wrong cell moves an edge by less than any
  simulation can see.
- **Exact enumeration** checks the engines wherever the outcome space is small enough.
- **Monte Carlo tests** play millions of rounds per game and require the measured edge to land
  within 3 standard errors of the published one. Seeds are fixed so the suite is deterministic.

## Several hands at once

Alone at blackjack (up to five circles), Three Card Poker, Let It Ride or Pai Gow Poker (up to
three hands each) or Casino War (up to three spots), with no bots at the table, a player can play
several hands from one stack, each with its own bets and its own decisions, dealt exactly as a full
table deals them.
Every hand plays by the same rules, so the figures below are per hand either way; sharing the
shoe or deck changes nothing measurable (Three Card Poker, Let It Ride and Pai Gow Poker exactly
nothing). The Monte Carlo runs with several hands, their standard errors taken
from each round's average since the hands share the dealer's cards, are in rules/table-games.md
§1.7 and §7.6 and rules/cards-and-machines.md §1.9: blackjack on three spots 0.3135% per hand
(36M hands, z −0.80) and on five 0.2756% (30M hands, z −1.77), Three Card Poker on three hands 3.3801% (30M hands,
z +0.20), Casino War on three spots 2.3315% (30M spots, z +0.06); and in rules/table-games.md
(Let It Ride, Pai Gow Poker): Let It Ride on three hands against one board 3.2225% per unit
(10M hands, z −1.58), Pai Gow Poker on three hands against the dealer's one 2.8401% (3M hands,
z +1.96).

## Summary

House edge is the expected loss divided by the initial wager (the Ante for Three Card Poker);
return to player (RTP) is 1 minus that. "Measured" is the Monte Carlo suite's result with its
sample size and how many standard errors it landed from the published figure (z); every one is
inside 3. Seeds are fixed, so `npm run test:mc` reproduces these exactly.

| Game | Rules | Bet | Published | Measured |
|---|---|---|---|---|
| Blackjack | 6 decks in a continuous shuffling machine (every round from a freshly shuffled shoe), dealer stands on soft 17, blackjack pays 3:2, double any two, double after split, split to 4 hands, no resplitting aces, late surrender, dealer peeks, insurance 2:1 | Basic strategy | 0.334% | 0.326% (12M rounds, z −0.23) |
| Roulette (American) | 0 and 00, all inside and outside bets | Every bet but the top line | 5.263% | red 5.229%, odd 5.222%, straight 17 5.748% (3M spins, z −0.59, −0.72, +1.46) |
| | | Top line (0-00-1-2-3), 6:1 | 7.895% | 7.924% (3M spins, z +0.21) |
| Roulette (European) | single 0, no la partage | Every bet | 2.703% | red 2.717%, odd 2.601%, straight 17 2.813% (3M spins, z +0.24, −1.77, +0.33) |
| Big Six Wheel | 54 stops: $1 ×24, $2 ×15, $5 ×7, $10 ×4, $20 ×2, Star and Crown pay 40:1 | $1 (1:1) | 11.111% | 11.109% (10M spins, z −0.08) |
| | | $2, $5, $10, $20 | 16.667%, 22.222%, 18.519%, 22.222% | 16.705%, 22.147%, 18.492%, 22.299% (10M spins, z +0.91, −1.18, −0.29, +0.61) |
| | | Star, Crown (40:1) | 24.074% | 23.921%, 24.214% (10M spins, z −0.87, +0.80) |
| Yard Wheel | The big wheel from the game Rust, under a name of our own: 25 slots, 1 ×12, 3 ×6, 5 ×4, 10 ×2, 20 ×1; a win pays the number to 1 and the bet back | 1, 3 or 5 (1:1, 3:1, 5:1) | 4.000% | 3.965%, 3.979%, 4.106% (10M spins, z −1.12, −0.39, +1.53) |
| | | 10 (10:1) | 12.000% | 12.085% (10M spins, z +0.90) |
| | | 20 (20:1) | 16.000% | 15.946% (10M spins, z −0.41) |
| Craps | 3-4-5x odds, field pays 3:1 on 12, buy 4/10 with commission on a win, place bets off on the come-out | Pass line | 1.414% | 1.426% (4M bets, z +0.24) |
| | | Don't pass (bar 12) | 1.364% | 1.389% (2M bets, z +0.37) |
| | | Place 6 or 8 (7:6) | 1.515% | 1.658% (2M bets, z +1.87) |
| | | Field | 2.778% | 2.712% (4M bets, z −1.16) |
| | | Free odds | 0% | 0 exactly (enumerated) |
| Baccarat | punto banco, 8 decks, standard tableau, 5% commission, tie 8:1 | Banker | 1.058% | 1.011% (10M coups, z −1.60) |
| | | Player | 1.235% | 1.283% (10M coups, z +1.59) |
| | | Tie | 14.360% | 14.300% (10M coups, z −0.72) |
| Three Card Poker | dealer qualifies with queen high; Ante Bonus 5-4-1; Pair Plus 40-30-6-3-1 | Ante and Play, Q-6-4 strategy | 3.373% | 3.384% (10M hands, z +0.20) |
| | | Pair Plus | 7.276% | 7.264% (10M hands, z −0.14) |
| Casino War | 6 decks, cover card a quarter from the bottom; on a tie surrender half or go to war (raise equal to the bet, burn three); a tie in the war pays the raise 2:1; Tie bet 10:1 | Bet, going to war on every tie | 2.330% | 2.323% (10M rounds, z −0.21) |
| | | Bet, surrendering every tie | 3.698% | 3.719% (10M rounds, z +0.69) |
| | | Tie bet | 18.650% | 18.642% (10M rounds, z −0.08) |
| Let It Ride | one deck, three equal bets (1, 2, $), bets 1 and 2 may be pulled back, pair of tens or better 1:1 up to royal flush 1,000:1 (the Strip table); 3-Card Bonus 50-40-30-6-3-1 | The three bets, pull-back strategy, per unit | 3.506% | 3.443% (10M hands, z −0.39) |
| | | 3-Card Bonus | 7.095% | 7.151% (10M hands, z +0.62) |
| Pai Gow Poker | 53 cards with the joker (a bug), A-2-3-4-5 second-highest straight, dealer banks and sets by the Trump Plaza house way, 5% commission, copies to the dealer; Fortune pay table 2 (8,000 to 2) | The bet, set by the house way | 2.731% | 2.715% (10M hands, z −0.68) |
| | | Fortune | 7.766% | 7.728% (10M hands, z −0.21) |
| Video poker | Jacks or Better 9/6, 5 coins, optimal hold list | | 99.544% RTP | 99.447% (20M hands, z −1.00) |
| Slots | seven machines, published reel strips | A "Classic Sevens" (3 reels) | 94.428% RTP | 94.563% (10M spins, z +0.65) |
| | | B "Neon Nights" (5x3, 20 lines, free spins) | 95.374% RTP | 95.325% (10M spins, z −0.41) |
| | | C "5x Wild" (3 reels, high volatility) | 89.820% RTP | 89.968% (50M spins, z +0.39) |
| | | D "Diamond Line" (3 reels, doubling diamond wild) | 94.983% RTP | 94.929% (10M spins, z −0.28) |
| | | E "Lucky Cherries" (5x3, 10 lines, Cherry Wheel) | 94.028% RTP | 94.126% (10M spins, z +0.90) |
| | | F "Gold Rush" (5x4, 40 lines, sticky-wild free games) | 92.994% RTP | 93.138% (10M spins, z +1.22) |
| | | G "Straw, Sticks & Bricks" (5x3, 20 lines, the Blowdown hold-and-spin) | 94.685% RTP | 94.872% (10M spins, z +1.24) |
| Sic Bo | three dice in an automated shaker, US (Atlantic City) pay table, Odd and Even offered | Small, Big, Odd, Even (lose to any triple) | 2.778% | 2.755%, 2.781%, 2.754%, 2.782% (4M rolls, z −0.46, +0.06, −0.48, +0.08) |
| | | Single number (1, 2 or 3 to 1) | 7.870% | 7.814% on 4 (4M rolls, z −1.01) |
| | | Totals: 7 or 14 at 12:1 (best) to 9 or 12 at 6:1 (worst) | 9.722% to 18.981% | 9.507% on 7, 19.080% on 9 (4M rolls, z −1.30, +0.88) |
| | | Specific triple (180:1) / any triple (30:1) | 16.204% / 13.889% | 15.799% on 6-6-6, 14.197% (4M rolls, z −0.66, +1.21) |
| | | Double (10:1) / two-dice combination (5:1) | 18.519% / 16.667% | 18.524% on 5-5, 16.857% on 2-5 (4M rolls, z +0.04, +1.84) |
| Texas Hold'em | no-limit, blinds $0.50/$1 to $100K/$200K, Poker TDA rules; bot tables rake 5% (cap 3 BB, no flop no drop), people-only tables no rake | | no house edge | every seat within 1.2 SE of 0 (300K hands, 6 seats); deals uniform (chi-square z 0.45, 2M deals); bots: high-stakes line-ups beat micro ones, trivial strategies lose to them (holdem-bots.mc) |
| Plinko (online) | 8 to 16 rows, Low/Medium/High (Stake's boards, repriced to pay exactly 99%), each bounce 50/50 | 16 rows High (top pay 1,000×) | 99.000% RTP | 98.961% (4M drops, z −0.12) |
| | | Every board | 99.000% RTP | all 27 within 2.2 SE (4M drops each) |
| Dice (online) | roll 0.00 to 99.99 over or under a target, multiplier 99/chance, the part of a cent paid as a fair draw | 49.50% (2×), $1 | 99.000% RTP | 98.996% (10M rolls, z −0.12) |
| | | Any chance, any bet | 99.000% RTP | 8 bets within 1 SE (10M rolls) |
| Limbo (online) | target 1.01× to 1,000,000×, P(result ≥ x) = 0.99/x exactly | Every target | 99.000% RTP | 98.974% at 2× (10M bets, z −0.83); 9 targets to 100,000× within 1.5 SE |
| Keno (online) | 40 numbers, 10 drawn, 1 to 10 picks, Classic/Low/Medium/High (Stake's tables, repriced to pay exactly 99%) | Classic, 10 picks | 99.000% RTP | 99.020% (5M draws, z +0.32) |
| | | Every table | 99.000% RTP | all 40 within 1.9 SE (5M draws) |
| Tower (online) | 9 rows; Easy 4 tiles/1 dragon, Medium 3/1, Hard 2/1, Expert 3/2, Master 4/3 (Stake's Dragon Tower rows); a row pays 0.99 ÷ P(survive) | Every row of every difficulty | 99.000% RTP | 99.030% Easy row 3, 98.894% Hard row 1 (4M climbs, z +0.52, −2.14); 8 more rows within 1.4 SE |
| Mines (online) | 5×5, 1 to 24 mines; after k gems pays 0.99 · C(25, k) / C(25 − m, k) | 3 mines, 5 gems (1.9974×) | 99.000% RTP | 98.984% (4M boards, z −0.33) |
| | | Every (mines, gems) cell | 99.000% RTP | 10 cells within 1.4 SE (4M boards each) |
| Hi-Lo (online) | cards with replacement; higher or same / lower or same (strict on an ace or a king); the first guess on c ranks pays 12.87/c, each one after it 13/c, so the 1% comes off once | Any guesses, cash out any time | 99.000% RTP | 99.000%, 99.041%, 99.000% after one, two, three guesses (10M rounds, z 0.00, +1.43, 0.00) |
| Crash (online) | shared rounds, m(t) = e^(0.00006 t); P(crash point > x) = 0.99/x, so 1% of rounds end at 1.00×; paid only below the crash point | Every cash-out, auto or pressed | 99.000% RTP | 98.968% at 2× (10M rounds, z −1.03); 5 targets to 100× within 1.6 SE; presses through the engine 99.152% (60K rounds, z +0.39) |
| Coinflip (online) | call heads or tails on a fair coin; k right calls in a row pay 0.99 × 2^k (1.98×, 3.96×, ...), cash out any time, twenty at most | Every stop, and any plan of when to stop | 99.000% RTP | 98.925% after one call, 98.888% after three (10M rounds, z −2.39, −1.36); after 6 and 10 within 1 SE; through the engine 99.141% (300K rounds, z +0.45) |
| Wheel (online) | 10 to 50 segments at Low, Medium or High (Stake's shapes: Low 1.2×/1.5×, High one segment at 0.99 × segments, 49.50× on 50) | Every wheel | 99.000% RTP | all 15 wheels within 1.6 SE (2M spins each); Medium 30 through the engine 99.014% (300K spins, z +0.07) |
| Cases (online) | four cases of weighted items (1,000,000 weights each), Starter to 10×, Classic 50×, High Roller 250×, Vault 1,000× | Every case | 99.000% RTP | 98.984%, 99.250%, 99.204%, 99.496% (5M cases each, z −0.33, +2.01, +0.83, +0.99) |
| Diamonds (online) | five gems of seven colours; five of a kind 66.99×, four 5×, full house 4×, three 3×, two pair 2×, pair 0.1× (Stake's table, five of a kind raised from 50×) | Every hand | 99.000% RTP | 99.127% (10M hands, z +2.14); all 16,807 hands enumerated exactly |
| Crossing (online) | a road of lanes, each drawing one of 20 tokens without putting it back; 1, 3, 5 or 10 are cars (Easy to Expert: 19, 17, 15 or 10 lanes); pays 0.99 ÷ P(getting that far), up to 182,908.44× | Every lane of every difficulty | 99.000% RTP | 4 stops within 1.6 SE (200K rounds each, through the engine) |
| Pump (online) | the same draw from 25 tokens, 1, 3, 5 or 10 of them pins (24, 22, 20 or 15 pumps), up to 3,236,072.40× | Every pump of every difficulty | 99.000% RTP | 4 stops within 1.7 SE (200K rounds each, through the engine) |
| Snakes (online) | two dice walk eleven squares from Start, 1, 3, 5, 7 or 9 of them snakes; the others multiply what rides; five rolls at most, up to 1,870,672.32× | Every board, after any roll | 99.000% RTP | 5 plans within 2.1 SE (200K rounds each, through the engine) |
| Rock Paper Scissors (online) | the house throws one of three at random; a win doubles, a draw changes nothing; 0.99 × 2^wins, twenty wins at most (1,038,090.24×) | Every stop, any hand | 99.000% RTP | 99.305% after one win, 98.671% after three (200K rounds each, through the engine, z +1.38, −0.56) |
| Bingo | 75 balls, 1 to 4 cards a game; line, four corners and blackout each pay a fixed multiple of the card by the call it is completed on (line 50× to 0.4× by call 40, corners 100× to 0.5× by call 35, blackout 20,000× within 45 calls, 2,500× within 50, 200× within 55) | Every card, any number of players | 96.710234% RTP | 96.9530% (3M cards, z −0.31); line, corners and blackout shares within 1.2 SE; through the engine 95.0803% (15K games, z +0.94) |
| Pachinko | batches of 25 balls; start pocket 1 in 20 pays 4 and spins the reels, tulips 1 in 20 each pay 3; jackpot 1 in 32 spins pays 150 and chains on an odd number, up to 8 | Every batch, any power | 96.69189453125% RTP | 96.5720% (2M batches, z +0.59); through the engine 96.8248% (200K batches, z −0.21) |

The blackjack figure is for exactly these rules. The often-quoted 0.26-0.28% assumes aces can be
resplit, which this table doesn't allow. Every round is dealt from a freshly shuffled shoe (a
continuous shuffling machine, as on many Strip tables and online), so counting cards gains
nothing; the same rules dealt as a shoe game to a 75% cut card would be 0.354%, and a counter
spreading bets could beat that (docs/ODDS-AUDIT.md §1.1).

The Casino War figure most often quoted, 2.88%, is for tables that pay a tie in the war only even
money on the raise. Pennsylvania's rules and the Mirage pay it 2:1 (a bonus equal to the bet), which
brings the edge down to 2.33%. Going to war always beats surrendering, whatever rank tied.
