import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/ai-real/**/*.slow.test.js'],
    environment: 'node',
    fileParallelism: false,
  },
});
