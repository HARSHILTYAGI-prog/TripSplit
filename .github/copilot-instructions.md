# TripSplit permanent development rules

- Stack: Vite + React + TypeScript + Tailwind CSS v4 + Supabase + React Router + Recharts + Lucide Icons.
- Store ALL money values strictly as integer minor units (for example, paise/cents = `Math.round(amount * 100)`). Never use float math for splits or settlements.
- All splitting, eligibility, balance, and debt-simplification math must be pure deterministic TypeScript in `src/utils/finance.ts` (never LLM output).
- Route stops must use floating-point fractional `position` values (for example, `1000`, `2000`; mid-insert = `(prev + next) / 2`) so concurrent edits never collide.
- Never commit `.env` or hardcode keys. Use `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
- Build a mobile-first UI that remains clean at 375px, with loading states, empty states, and clear error banners/toasts.
- Always run `npm run build` after changes to verify zero TypeScript errors.
