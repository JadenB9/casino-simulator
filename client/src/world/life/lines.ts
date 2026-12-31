// What the floor's staff say: short, varied, no emoji. Each picker takes a number (a counter the
// caller keeps) so lines come round in turn rather than at random, and the same visit reads the
// same in a test.

import { formatMoney, type Cents } from '../../../../shared/src/money.ts';

const pick = (list: readonly string[], n: number) => list[((n % list.length) + list.length) % list.length]!;

/** "Good morning" before noon, "Good afternoon" until five, "Good evening" after (and all night). */
export function timeOfDay(hour: number): 'morning' | 'afternoon' | 'evening' {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  return 'evening';
}

/** A banker's greeting at the window, by name when there is one. */
export function bankerHello(name: string | null, hour: number, n: number): string {
  const t = timeOfDay(hour);
  if (!name) return pick([`Good ${t}.`, 'Welcome to the cage.', 'What can I do for you?'], n);
  return pick([`Good ${t}, ${name}.`, `Welcome back, ${name}.`, `${name}. What can I do for you?`, `Good ${t}, ${name}. How can I help?`], n);
}

/** Counting out a top-up: the amount, to the cent. */
export function bankerPaid(amount: Cents, n: number): string {
  const m = formatMoney(amount);
  return pick([`Here's your ${m}. Good luck out there.`, `${m}, counted out. Play well.`, `There you are: ${m}. Enjoy the floor.`, `${m} for you. Good luck tonight.`], n);
}

/** The bank said not yet. */
export function bankerRefused(n: number): string {
  return pick(["You're still over the line, I'm afraid.", 'Not yet. Come back under ten thousand.', "The bank can't top you up just now."], n);
}

/** Leaving the window. */
export function bankerBye(n: number): string {
  return pick(['Take care.', 'Good luck out there.', 'Enjoy your night.', 'See you soon.'], n);
}

export function shopHello(name: string | null, hour: number, n: number): string {
  const t = timeOfDay(hour);
  if (!name) return pick([`Good ${t}. Have a look around.`, 'Welcome in. Take your time.'], n);
  return pick([`Good ${t}, ${name}. Have a look around.`, `Welcome in, ${name}.`, `${name}, good to see you. Take your time.`], n);
}

export function shopBye(bought: boolean, n: number): string {
  if (bought) return pick(['Wear it well.', 'It suits you.', 'An excellent choice.'], n);
  return pick(['Come back anytime.', 'Whenever you like.', 'Thank you for stopping by.'], n);
}

/** A waiter asked for a drink (the menu opens). */
export function waiterTakes(n: number): string {
  return pick(['What can I get you?', 'Something to drink?', 'What will it be?', 'Can I bring you anything?'], n);
}

export function waiterBrings(item: string, n: number): string {
  return pick([`Your ${item}.`, `One ${item}. Enjoy.`, `Here you are.`, `${item}, as ordered.`], n);
}

export function waiterNoted(n: number): string {
  return pick(['Coming right up.', 'Right away.', 'Back in a moment.'], n);
}

export function bartenderTakes(n: number): string {
  return pick(["What'll it be?", 'What can I pour you?', 'Evening. What are we having?'], n);
}

export function bartenderServes(item: string, n: number): string {
  return pick([`Your ${item}.`, `There you go. One ${item}.`, 'Enjoy.', `${item}. Cheers.`], n);
}

// --- 2.1: the concierge, and a word from the guests -----------------------------------------------

export function conciergeSays(name: string | null, hour: number, n: number): string {
  const t = timeOfDay(hour);
  if (!name) return pick([`Good ${t}. Here's where everything is.`, 'Let me show you on the map.'], n);
  return pick([`Good ${t}, ${name}. Let me show you on the map.`, `Of course, ${name}. Here's where everything is.`, `${name}. Pick a game and I'll point the way.`], n);
}

const GUESTS: Record<string, readonly string[]> = {
  play: ['One more. Then dinner.', 'It was warm a minute ago.', "Don't look at me, look at the reels.", 'I said one more an hour ago.'],
  car: ['Two billion. For a car.', 'Do you think they let you sit in it?', "I'd be scared to park it."],
  bar: ['They do a good martini here.', 'Sit down, the night is long.', 'The pianist takes requests. I think.'],
  lounge: ['Quietest room in the building.', 'I came in to sit for five minutes.', 'Best chairs in the house, these.'],
  lobby: ["I'm waiting for someone. They're at the tables.", 'First time here? It goes on for ever.'],
  pit: ['That table was kind to me. Was.', 'Everyone throws in a coin. I kept mine.', "I only watch. It's cheaper."],
  poker: ["That cup has my name on it. Well, it will.", 'Never play the table with four quiet people.'],
  salon: ["What's the minimum in here? No, don't tell me."],
  bank: ['There is always one more box to tick.', "I'm in no hurry. It's only money."],
  yard: ['Cold out here. Worth it for the wheel.', 'Best fire in the city.'],
  parlour: ['Do you think it waves back if you win?'],
  bingo: ['One number. I needed one number.'],
  online: ['I just came over for the sofa.'],
};

/** What a guest says as you come by, for where they are and what they're at. */
export function guestSays(room: string, doing: string, n: number): string | null {
  const list = GUESTS[doing === 'play' ? 'play' : doing === 'look' && room === 'pit' && n % 2 ? 'car' : room];
  return list ? pick(list, n) : null;
}
