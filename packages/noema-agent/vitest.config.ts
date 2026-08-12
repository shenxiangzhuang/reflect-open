import { defineProject } from 'vitest/config'

export default defineProject({
  test: {
    name: 'noema-agent',
    environment: 'node',
    include: ['src/**/*.test.ts'],
    sequence: { groupOrder: 250 },
    retry: process.env.CI ? 3 : 0,
  },
})
