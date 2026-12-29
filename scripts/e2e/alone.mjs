// Imported by the tests that check a table played by yourself: since 2.0 bots sit down with you
// there (client/src/ui/lobby/company.ts), and then the table runs as a lobby's does. Every page
// opened after this has that switched off. scripts/e2e/solo.mjs plays every game with them.
import { chromium } from 'playwright';

const launch = chromium.launch.bind(chromium);
const off = () => localStorage.setItem('casino.company', '0');
chromium.launch = async (options) => {
  const browser = await launch(options);
  const context = browser.newContext.bind(browser);
  const page = browser.newPage.bind(browser);
  browser.newContext = async (o) => {
    const c = await context(o);
    await c.addInitScript(off);
    return c;
  };
  browser.newPage = async (o) => {
    const p = await page(o);
    await p.addInitScript(off);
    return p;
  };
  return browser;
};
