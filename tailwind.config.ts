import type { Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  content: [
    "./pages/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./app/**/*.{ts,tsx}",
    "./src/**/*.{ts,tsx}",
  ],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
        craft: {
          slateblue: "#2C3E4C",
          sage:       "#373f4e",
          cream:      "#F1F1F1",
          navy:       "#403E43",
          background: "#F6F6F7",
        },
      },
      fontFamily: {
        fraunces: ["Fraunces", "serif"],
        cormorant: ["Cormorant Garamond", "serif"],
        josefin: ["Josefin Sans", "sans-serif"],
        playfair: ["Playfair Display", "serif"],
        dm: ["DM Serif Display", "serif"],
        inter: ["Inter", "sans-serif"],
        lora: ["Lora", "serif"],
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      transitionDuration: {
        "5000": "5000ms",
      },
      keyframes: {
        "fade-in-pure": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        slideDown: {
          from: { opacity: "0", transform: "translateY(-10px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "fade-in": {
          "0%": { opacity: "0", transform: "translateY(10px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "fade-in-overlay": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        // 🆕 Ken Burns keyframe
        kenburns: {
          "0%": { transform: "scale(1)" },
          "100%": { transform: "scale(1.1)" },
        },
        // 🆕 Breathing animation keyframe
        breathing: {
          "0%, 100%": { transform: "scale(1)" },
          "50%": { transform: "scale(1.02)" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        slideDown: "slideDown 0.3s ease-out",
        "fade-in": "fade-in 0.6s ease-out",
        "fade-in-overlay": "fade-in-overlay 0.3s ease-out forwards",
        "fade-in-pure": "fade-in-pure 0.6s ease-out",
        // 🆕 Ken Burns animation
        kenburns: "kenburns 5s ease-in-out forwards",
        // 🆕 Breathing animation
        breathing: "breathing 10s ease-in-out infinite",
      },
    },
  },
  safelist: [
    "hover:bg-amber-50",
    "hover:bg-green-50",
    "hover:bg-blue-50",
    "hover:bg-emerald-50",
    "hover:bg-purple-50",
    "hover:bg-[#62A8BC]",
    "hover:bg-[#D8ECF2]",
  ],
  plugins: [require("tailwindcss-animate")],
} satisfies Config;
