/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '"Plus Jakarta Sans"',
          '"Noto Sans Kannada"',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          '"Segoe UI"',
          'Roboto',
          'sans-serif',
        ],
      },
      colors: {
        ksl: {
          bg: 'var(--ksl-bg)',
          surface: 'var(--ksl-surface)',
          subtle: 'var(--ksl-surface-subtle)',
          hover: 'var(--ksl-surface-hover)',
          ink: 'var(--ksl-text)',
          muted: 'var(--ksl-text-muted)',
          dim: 'var(--ksl-text-subtle)',
          border: 'var(--ksl-border)',
          'border-strong': 'var(--ksl-border-strong)',
          saffron: 'var(--ksl-saffron)',
          'saffron-hover': 'var(--ksl-saffron-hover)',
          'saffron-text': 'var(--ksl-saffron-text)',
          'saffron-soft': 'var(--ksl-saffron-soft)',
          teal: 'var(--ksl-teal)',
          'teal-text': 'var(--ksl-teal-text)',
          'teal-soft': 'var(--ksl-teal-soft)',
          'warn-text': 'var(--ksl-warn-text)',
          'warn-soft': 'var(--ksl-warn-soft)',
          danger: 'var(--ksl-danger)',
          'danger-text': 'var(--ksl-danger-text)',
          'danger-soft': 'var(--ksl-danger-soft)',
          'info-text': 'var(--ksl-info-text)',
          'info-soft': 'var(--ksl-info-soft)',
        },
      },
      boxShadow: {
        'ksl-sm': 'var(--ksl-shadow-sm)',
        'ksl-md': 'var(--ksl-shadow-md)',
        'ksl-sheet': 'var(--ksl-shadow-sheet)',
      },
      borderRadius: {
        card: '1.5rem',
        tile: '1rem',
        control: '0.75rem',
      },
    },
  },
  plugins: [],
};
