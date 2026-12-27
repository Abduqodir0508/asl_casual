# ASL CASUAL — Full-Stack Menswear E-Commerce Monorepo

Production-grade platform for **ASL CASUAL** (`asl_casual` — premium men's jackets & classic casual outerwear, Admin: `+998 (94) 889-44-02`).

Built in **pure JavaScript** (zero TypeScript) as a single monorepo sharing **one database, one REST API, and live realtime sync** across:

1. **Web Storefront** (`apps/web`) — Next.js App Router + Tailwind CSS + Editorial 3D-perspective outerwear carousel.
2. **Telegram Mini App** (`apps/web` — `/` or `/miniapp`) — Same codebase with Telegram WebApp SDK integration (`ready()`, `expand()`, theme colors, haptic feedback, pre-filled customer info).
3. **Telegram Bot** (`apps/bot`) — Node.js + Telegraf connected to the exact same API/database with role-protected Admin commands and instant order alerts.
4. **Shared Core** (`packages/shared`) — UZS formatting (`1 050 000 so'm`), UZ/RU i18n dictionary, product/order validators, and seed catalog.

---

## Visual System

Strict luxury menswear palette (no purple, no neon):
- Obsidian Black `#0B0C0E`
- Charcoal / Graphite `#16181D`
- Silver / Mist `#D6D9DF`
- Crisp Off-White `#F4F5F6`
- Warm Stone Accent `#C8B9A6`
- Muted Slate Borders `#262930`

Fonts: **Cormorant Garamond** (editorial serif) + **Plus Jakarta Sans** (clean geometric sans, `tabular-nums` prices).

---

## Quick Start (Runs Immediately — Zero External DB Required!)

```bash
# 1. Install all workspace dependencies
npm install

# 2. Start Web Storefront + Mini App + Shared REST API + SSE Realtime
npm run dev:web
```

Open:
- Storefront / Mini App: http://localhost:3000
- Restricted Admin Console: set `ADMIN_API_KEY` in `.env.local` and open your unlinked console route.
- API Health: http://localhost:3000/api/health
- Realtime SSE Stream: http://localhost:3000/api/events

Out of the box, the server uses a persistent local JSON database (`apps/web/data/db.json`) and SSE broadcasting so every change reflects immediately everywhere.

---

## Connect Production Supabase Database

1. Create a Supabase project and run [`supabase/schema.sql`](./supabase/schema.sql) in the SQL Editor.
2. Copy `.env.example` to `apps/web/.env.local` and set:
   ```env
   SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
   ADMIN_API_KEY=your_strong_random_secret
   ```
3. Restart `npm run dev:web` — `/api/health` will report `"db_mode": "supabase"`.

---

## Run the Telegram Bot

1. Create a bot with `@BotFather` and copy the token.
2. Create `apps/bot/.env` from `.env.example`:
   ```env
   TELEGRAM_BOT_TOKEN=123456:ABC...
   ADMIN_TG_IDS=YOUR_NUMERIC_TG_ID
   API_BASE_URL=http://localhost:3000
   ADMIN_API_KEY=your_strong_random_secret_here
   WEB_APP_URL=https://your-deployed-domain.com
   ```
3. Start the bot:
   ```bash
   npm run dev:bot
   ```

### Bot Commands
- `/start` — Brand welcome + **Open Mini App** button
- `/catalog` — Live catalog with inline quick order
- `/orders` — Customer's own orders (or all orders for admins)
- `/admin` — Admin command reference (role-protected by `ADMIN_TG_IDS`)
- `/add_product` — Guided wizard OR quick format: `/add_product Title | 1050000 | 10 | kurtka`
- `/price <id_or_slug> <new_price> [old_price]` — Update price live
- `/stock <id_or_slug> <new_stock>` — Update stock live
- `/delete <id_or_slug>` — Delete product with confirmation

---

## Replacing Product Images

Generated studio images live in `apps/web/public/products/`:
- `obsidian-classic.jpg`
- `graphite-coat.jpg`
- `charcoal-bomber.jpg`

Drop in your own transparent PNG cutouts anytime using the same filenames (or update the URLs in `/admin`) — the carousel's `.apparel-cutout-frame` and drop-shadow pedestal styling handle them seamlessly.

---

## API Endpoints

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | Server & DB mode health check |
| `GET` | `/api/products` | Public | List products (`category`, `featured`, `search`, `inStock`) |
| `POST` | `/api/products` | Admin | Create product + broadcast realtime event |
| `GET` | `/api/products/:id` | Public | Get product by ID or slug |
| `PATCH` | `/api/products/:id` | Admin | Update product + broadcast realtime event |
| `DELETE` | `/api/products/:id` | Admin | Delete product + broadcast realtime event |
| `GET` | `/api/orders` | Admin or `tg_user_id` | List orders |
| `POST` | `/api/orders` | Public | Create order (server-side total + Telegram admin alert) |
| `PATCH` | `/api/orders/:id` | Admin | Update order status |
| `GET` | `/api/events` | Public | Server-Sent Events realtime stream |
| `POST` | `/api/auth/verify` | Public | Verify admin key |
