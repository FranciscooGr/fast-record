/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
         50:  '#f2fcf2', 
          100: '#dbf5db', 
          200: '#b4e8b4', 
          300: '#83d683', 
          400: '#50bf50', 
          500: '#2d8a2d', 
          600: '#1e6e1e', 
          700: '#135713', 
          800: '#0b3d0b', 
          900: '#052405', 
        },
        chart: {
          1: '#1e6e1e', // Tu verde base (para que combine con la app)
          2: '#1d4ed8', // Azul profundo (ej: Ingresos)
          3: '#b91c1c', // Rojo carmín (ej: Gastos fijos)
          4: '#b45309', // Naranja oscuro (ej: Gastos variables)
          5: '#6d28d9', // Violeta profundo (ej: Inversiones)
          6: '#0f766e', // Verde azulado (ej: Ocio)
          7: '#be185d', // Magenta (ej: Otros)
        },
        surface: {
          DEFAULT: '#f4f7f4',
          card:    '#ffffff',
          muted:   '#e8f0e8',
        },
        volt: {
          DEFAULT: '#DFF52A',
          soft:    '#EEF98F',
          deep:    '#C8DD12',
        },
        cobalt: {
          DEFAULT: '#3B37D4',
          deep:    '#2621A3',
          soft:    '#E7E6FB',
          line:    '#5A57E0',
        },
        night: {
          DEFAULT: '#141414',
          soft:    '#262626',
        },
        ink: {
          DEFAULT: '#111811',
          muted:   '#5a6e5a',
          faint:   '#9aaa9a',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['"Space Grotesk"', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 2px 12px 0 rgba(0,0,0,0.07)',
        'card-hover': '0 6px 22px 0 rgba(0,0,0,0.12)',
      },
    },
  },
  plugins: [],
}


