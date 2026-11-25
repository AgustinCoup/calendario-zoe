import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// One chunk per heavy dependency: none passes the 500 kB warning, and the libraries (which change rarely)
// stay cached across releases of the app code. Paths match both `/` and `\` separators.
const vendor = (name: string, packages: string[]) => ({
  name,
  test: new RegExp(`node_modules[\\/](${packages.join('|')})[\\/]`),
})

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            vendor('react', ['react', 'react-dom', 'scheduler']),
            vendor('motion', ['motion', 'motion-dom', 'motion-utils', 'framer-motion']),
            vendor('dnd-kit', ['@dnd-kit/[^\\/]+']),
            vendor('zod', ['zod']),
            vendor('date-fns', ['date-fns']),
          ],
        },
      },
    },
  },
})
