// 2.0: whether bots keep you company at a table of your own. On until you turn it off, and
// remembered for every game, like the limits you last picked.

const KEY = 'casino.company';

export function wantsCompany(): boolean {
  try {
    return localStorage.getItem(KEY) !== '0';
  } catch {
    return true;
  }
}

export function setCompany(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    // storage blocked: it holds for this panel only
  }
}
