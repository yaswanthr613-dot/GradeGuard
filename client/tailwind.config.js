/** @type {import('tailwindcss').Config} */
export default {
    darkMode: ['class'],
    content: [
        './pages/**/*.{ts,tsx}',
        './components/**/*.{ts,tsx}',
        './app/**/*.{ts,tsx}',
        './src/**/*.{ts,tsx}',
    ],
    prefix: '',
    theme: {
        container: {
            center: true,
            padding: '2rem',
            screens: {
                '2xl': '1400px',
            },
        },
        extend: {
            colors: {
                border: 'hsl(var(--border))',
                input: 'hsl(var(--input))',
                ring: 'hsl(var(--ring))',
                background: 'hsl(var(--background))',
                foreground: 'hsl(var(--foreground))',
                primary: {
                    DEFAULT: 'hsl(var(--primary))',
                    foreground: 'hsl(var(--primary-foreground))',
                },
                secondary: {
                    DEFAULT: 'hsl(var(--secondary))',
                    foreground: 'hsl(var(--secondary-foreground))',
                },
                destructive: {
                    DEFAULT: 'hsl(var(--destructive))',
                    foreground: 'hsl(var(--destructive-foreground))',
                },
                muted: {
                    DEFAULT: 'hsl(var(--muted))',
                    foreground: 'hsl(var(--muted-foreground))',
                },
                accent: {
                    DEFAULT: 'hsl(var(--accent))',
                    foreground: 'hsl(var(--accent-foreground))',
                },
                popover: {
                    DEFAULT: 'hsl(var(--popover))',
                    foreground: 'hsl(var(--popover-foreground))',
                },
                card: {
                    DEFAULT: 'hsl(var(--card))',
                    foreground: 'hsl(var(--card-foreground))',
                },
                // Custom brand colors
                brand: {
                    50: 'hsl(248, 100%, 97%)',
                    100: 'hsl(248, 95%, 93%)',
                    200: 'hsl(247, 90%, 85%)',
                    300: 'hsl(247, 86%, 73%)',
                    400: 'hsl(248, 84%, 63%)',
                    500: 'hsl(248, 79%, 55%)',
                    600: 'hsl(248, 72%, 47%)',
                    700: 'hsl(248, 69%, 40%)',
                    800: 'hsl(248, 63%, 33%)',
                    900: 'hsl(248, 58%, 28%)',
                },
                danger: {
                    50: 'hsl(0, 86%, 97%)',
                    500: 'hsl(0, 84%, 60%)',
                    600: 'hsl(0, 72%, 51%)',
                },
                warning: {
                    50: 'hsl(38, 92%, 95%)',
                    500: 'hsl(38, 92%, 50%)',
                    600: 'hsl(32, 95%, 44%)',
                },
                success: {
                    50: 'hsl(142, 76%, 95%)',
                    500: 'hsl(142, 71%, 45%)',
                    600: 'hsl(142, 76%, 36%)',
                },
            },
            borderRadius: {
                lg: 'var(--radius)',
                md: 'calc(var(--radius) - 2px)',
                sm: 'calc(var(--radius) - 4px)',
            },
            keyframes: {
                'accordion-down': {
                    from: { height: '0' },
                    to: { height: 'var(--radix-accordion-content-height)' },
                },
                'accordion-up': {
                    from: { height: 'var(--radix-accordion-content-height)' },
                    to: { height: '0' },
                },
                'pulse-glow': {
                    '0%, 100%': { opacity: '1', boxShadow: '0 0 20px rgba(139,92,246,0.4)' },
                    '50%': { opacity: '0.7', boxShadow: '0 0 40px rgba(139,92,246,0.8)' },
                },
                'slide-in': {
                    from: { transform: 'translateX(-100%)', opacity: '0' },
                    to: { transform: 'translateX(0)', opacity: '1' },
                },
                'fade-up': {
                    from: { transform: 'translateY(20px)', opacity: '0' },
                    to: { transform: 'translateY(0)', opacity: '1' },
                },
                'risk-pulse': {
                    '0%, 100%': { transform: 'scale(1)' },
                    '50%': { transform: 'scale(1.05)' },
                },
            },
            animation: {
                'accordion-down': 'accordion-down 0.2s ease-out',
                'accordion-up': 'accordion-up 0.2s ease-out',
                'pulse-glow': 'pulse-glow 2s ease-in-out infinite',
                'slide-in': 'slide-in 0.3s ease-out',
                'fade-up': 'fade-up 0.4s ease-out',
                'risk-pulse': 'risk-pulse 1.5s ease-in-out infinite',
            },
            backgroundImage: {
                'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
                'hero-gradient': 'linear-gradient(135deg, hsl(248,79%,14%) 0%, hsl(270,50%,8%) 50%, hsl(225,40%,6%) 100%)',
                'card-gradient': 'linear-gradient(145deg, rgba(255,255,255,0.05), rgba(255,255,255,0.02))',
                'danger-gradient': 'linear-gradient(135deg, hsl(0,84%,15%), hsl(0,60%,8%))',
                'success-gradient': 'linear-gradient(135deg, hsl(142,76%,12%), hsl(142,50%,6%))',
            },
        },
    },
    plugins: [require('tailwindcss-animate')],
}
