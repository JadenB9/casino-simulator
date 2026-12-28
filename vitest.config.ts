import { defineConfig } from 'vitest/config';

// Three projects so the long Monte Carlo runs never slow down the everyday suite:
//   unit        pure engine and helper tests (node)
//   montecarlo  millions of rounds per game, one file per game so they run in parallel
//   worker      the Worker and Durable Objects, inside workerd
export default defineConfig({
  test: {
    // A Durable Object still loading a module when its test file is done makes the runner report an
    // error of its own (since @cloudflare/vitest-plugin 1.5). Only that message is ignored.
    onUnhandledError(error) {
      if (error.message?.includes('Closing rpc while "resolve" was pending')) return false;
    },
    projects: [
      {
        test: {
          name: 'unit',
          include: ['shared/test/**/*.test.ts', 'shared/src/**/*.test.ts', 'client/test/**/*.test.ts'],
          exclude: ['**/*.mc.test.ts'],
          environment: 'node',
          // A few tests enumerate or simulate a lot (the roulette ball flights, Hold'em chip
          // conservation); on a busy machine they need more than the default 5 s.
          testTimeout: 30_000,
        },
      },
      {
        test: {
          name: 'montecarlo',
          include: ['shared/**/*.mc.test.ts'],
          testTimeout: 30 * 60_000,
          pool: 'threads',
        },
      },
      'server/vitest.config.ts',
    ],
  },
});
