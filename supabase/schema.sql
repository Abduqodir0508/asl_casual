-- ==============================================================================
-- ASL CASUAL — Shared Supabase / PostgreSQL Schema
-- Single source of truth for Web Storefront, Telegram Mini App, and Telegram Bot
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 0. Categories Table (dynamic categories, no rigid CHECK/enum limit)
CREATE TABLE IF NOT EXISTS public.categories (
  id         TEXT PRIMARY KEY,
  slug       TEXT NOT NULL UNIQUE,
  name       TEXT NOT NULL,
  name_ru    TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1. Products Table
CREATE TABLE IF NOT EXISTS public.products (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title           TEXT NOT NULL,
  slug            TEXT NOT NULL UNIQUE,
  category        TEXT NOT NULL DEFAULT 'kurtka',
  description     TEXT NOT NULL DEFAULT '',
  price_uzs       INTEGER NOT NULL CHECK (price_uzs >= 0),
  compare_price_uzs INTEGER CHECK (compare_price_uzs IS NULL OR compare_price_uzs >= 0),
  stock           INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  sizes           TEXT[] NOT NULL DEFAULT ARRAY['M', 'L', 'XL', 'XXL']::TEXT[],
  colors          JSONB NOT NULL DEFAULT '[]'::JSONB,
  images          TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  is_featured     BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_category ON public.products (category);
CREATE INDEX IF NOT EXISTS idx_products_featured ON public.products (is_featured);
CREATE INDEX IF NOT EXISTS idx_products_updated_at ON public.products (updated_at DESC);

-- Auto-update `updated_at` on product modification
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_products_updated_at ON public.products;
CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 2. Orders Table
CREATE TABLE IF NOT EXISTS public.orders (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source          TEXT NOT NULL CHECK (source IN ('web', 'miniapp', 'bot')),
  customer_name   TEXT NOT NULL,
  phone           TEXT NOT NULL,
  tg_user_id      TEXT,
  tg_username     TEXT,
  address         TEXT DEFAULT '',
  notes           TEXT DEFAULT '',
  items_json      JSONB NOT NULL DEFAULT '[]'::JSONB,
  total_uzs       INTEGER NOT NULL CHECK (total_uzs >= 0),
  payment_method  TEXT NOT NULL DEFAULT 'card_transfer' CHECK (payment_method = 'card_transfer'),
  payment_status  TEXT NOT NULL DEFAULT 'pending_review' CHECK (payment_status IN ('pending_review', 'paid', 'rejected')),
  receipt_url     TEXT,
  status          TEXT NOT NULL DEFAULT 'new'
                  CHECK (status IN ('new', 'confirmed', 'shipped', 'delivered', 'cancelled')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_tg_user_id ON public.orders (tg_user_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders (status);

-- 3. Realtime Publication
-- Run in Supabase Dashboard > Database > Replication if needed:
ALTER PUBLICATION supabase_realtime ADD TABLE public.products;
ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;

-- 4. Row Level Security (RLS)
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

-- Public read access for products catalog
CREATE POLICY "Public can read products"
  ON public.products FOR SELECT
  USING (TRUE);

-- Service role (server API & Telegram Bot) has full access by default.
-- Authenticated orders are handled strictly via server-side API endpoints.

-- 5. Seed Initial Luxury Menswear Collection (ASL CASUAL)
INSERT INTO public.products (
  title, slug, category, description, price_uzs, compare_price_uzs, stock, sizes, colors, images, is_featured
)
VALUES
  (
    'Stone Wool Field Jacket',
    'stone-wool-field-jacket',
    'wool',
    'Premium jun aralashmasidan tikilgan klassik to''rt cho''ntakli erkaklar kurtkasi. Tik yoqa, yashirin fermuar va tugmali qoplama.',
    1050000,
    2000000,
    10,
    ARRAY['S', 'M', 'L', 'XL', 'XXL'],
    '[{"name":"Warm Stone","hex":"#9E9182"},{"name":"Espresso Brown","hex":"#3F342E"},{"name":"Charcoal","hex":"#363A40"}]'::JSONB,
    ARRAY['/products/asl-wool-stone.jpg'],
    TRUE
  ),
  (
    'Espresso Wool Field Jacket',
    'espresso-wool-field-jacket',
    'wool',
    'To''q shokolad-espresso tusidagi jun field kurtka. Zich mato, issiq ichki astar va to''rtta funksional cho''ntak.',
    1050000,
    2000000,
    7,
    ARRAY['M', 'L', 'XL', 'XXL'],
    '[{"name":"Espresso Brown","hex":"#3F342E"},{"name":"Warm Stone","hex":"#9E9182"},{"name":"Charcoal","hex":"#363A40"}]'::JSONB,
    ARRAY['/products/asl-wool-espresso.jpg'],
    TRUE
  ),
  (
    'Charcoal Wool Field Jacket',
    'charcoal-wool-field-jacket',
    'wool',
    'Grafit-kulrang rangdagi premium jun kurtka. Shamoldan himoyalovchi tik yoqa va silliq yelka chizig''i.',
    1050000,
    2000000,
    8,
    ARRAY['S', 'M', 'L', 'XL', 'XXL'],
    '[{"name":"Charcoal","hex":"#363A40"},{"name":"Espresso Brown","hex":"#3F342E"},{"name":"Warm Stone","hex":"#9E9182"}]'::JSONB,
    ARRAY['/products/asl-wool-charcoal.jpg'],
    TRUE
  ),
  (
    'Obsidian Classic Kurtka',
    'obsidian-classic-kurtka',
    'kurtka',
    'Klassik bichimdagi qora erkaklar kurtkasi. Zich matoli, suvga chidamli, ichki issiq astarli.',
    1050000,
    2000000,
    10,
    ARRAY['S', 'M', 'L', 'XL', 'XXL'],
    '[{"name":"Obsidian Black","hex":"#111317"},{"name":"Deep Graphite","hex":"#2B2F36"}]'::JSONB,
    ARRAY['/products/obsidian-classic.jpg'],
    TRUE
  )
ON CONFLICT (slug) DO NOTHING;
