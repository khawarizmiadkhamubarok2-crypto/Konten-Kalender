import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        indigo: {
          50: '#f0f4ff',
          100: '#e6ebff',
          500: '#6366f1',
          600: '#4f46e5',
        },
        tofu: '#3b82f6',    // blue
        mofu: '#a855f7',    // purple
        bofu: '#ea580c',    // orange
      },
    },
  },
  plugins: [],
}
export default config
