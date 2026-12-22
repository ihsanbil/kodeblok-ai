import { defineConfig } from 'vitest/config';

/* Two editors share the repo: the hardware editor (src/, tests/) and EduBlock Game (game/), plus the landing page.
   Each keeps its own test setup. */
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'hardware',
          environment: 'jsdom',
          include: ['tests/unit/**/*.test.ts'],
          setupFiles: ['tests/unit/setup.ts']
        }
      },
      {
        test: {
          name: 'game',
          environment: 'jsdom',
          include: ['game/tests/unit/**/*.test.ts'],
          setupFiles: ['game/tests/unit/setup.ts']
        }
      },
      { test: { name: 'landing', environment: 'jsdom', include: ['landing/**/*.test.ts'] } }
    ]
  }
});
