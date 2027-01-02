// Who is playing and how much they have: the profile from the API, kept current by the balance
// messages tables send (the newest `rev` wins, so two tabs can't show a stale number).

import type { Profile } from '../../../shared/src/protocol.ts';
import { withMoney, type MoneyNow } from './fortune.ts';

type Listener = (p: Profile) => void;

export class Session {
  profile: Profile | null = null;
  /** Spent in the boutique and at the bar since the page loaded, so the HUD can tell it from losses. */
  spent = 0n;
  private listeners = new Set<Listener>();

  spend(amount: number): void {
    if (Number.isSafeInteger(amount) && amount > 0) this.spent += BigInt(amount);
  }

  /**
   * 2.2.1: money handed to you, not won (the daily bonus, a celebrity's tip, the gift box): the HUD
   * keeps it out of the session's winnings as it keeps what you spend out of its losses.
   */
  gift(amount: number | bigint): void {
    if (amount > 0) this.spent -= BigInt(amount);
  }

  set(p: Profile): void {
    this.profile = worthAfter(this.profile, p);
    this.emit();
  }

  /** The money as it now stands; `given`: how much of it was a gift. */
  balance(m: MoneyNow & { rev: number }, given: number | bigint = 0): void {
    this.gift(given);
    if (!this.profile || m.rev < this.profile.rev) return;
    this.set(withMoney(this.profile, m));
  }

  /** Log out: forget the profile. Listeners stay; they hear from the next login. */
  clear(): void {
    this.profile = null;
  }

  on(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    if (this.profile) for (const fn of this.listeners) fn(this.profile);
  }
}

/**
 * 2.2.1: the bank works out your net worth, and only its own answers bring a new one. Until the next,
 * it moves with your balance and your chips in play (it stood still while you bought an apartment).
 * A fortune's blocks are in neither: what shows your worth adds them (fortune.ts).
 */
export function worthAfter(was: Profile | null, p: Profile): Profile {
  if (!was?.bank || p.bank !== was.bank || p.id !== was.id) return p;
  const by = p.balance + p.inPlay - was.balance - was.inPlay;
  return by === 0 ? p : { ...p, bank: { ...was.bank, worth: was.bank.worth + by } };
}

export const session = new Session();
