import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/main.tsx', 'src/test-setup.ts', 'src/test-utils/**', 'src/**/fixtures.ts'],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 80,
        statements: 80,
        // Per file (the drag-and-drop shell was the weak spot).
        'src/dnd/DndShell.tsx': { lines: 80, functions: 80, branches: 80, statements: 80 },
        'src/dnd/keyboardCoordinates.ts': { lines: 80, functions: 80, branches: 80, statements: 80 },
        'src/dnd/DragPreview.tsx': { lines: 80, functions: 80, branches: 80, statements: 80 },
      },
    },
  },
})
