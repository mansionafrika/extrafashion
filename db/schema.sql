CREATE TABLE IF NOT EXISTS products (
  id text PRIMARY KEY,
  name text NOT NULL,
  category text NOT NULL CHECK (category IN ('Clothing', 'Bags', 'Shoes', 'Perfumes')),
  description text NOT NULL DEFAULT '',
  price numeric(12, 2) NOT NULL CHECK (price >= 0),
  image text NOT NULL DEFAULT '',
  badge text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS videos (
  id text PRIMARY KEY,
  title text NOT NULL,
  caption text NOT NULL DEFAULT '',
  video_url text NOT NULL,
  cover_url text NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS orders (
  id text PRIMARY KEY,
  order_number text NOT NULL UNIQUE,
  customer jsonb NOT NULL,
  items jsonb NOT NULL,
  total numeric(12, 2) NOT NULL CHECK (total >= 0),
  status text NOT NULL DEFAULT 'New order',
  payment_status text NOT NULL DEFAULT 'Awaiting confirmation',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS orders_created_at_idx ON orders (created_at DESC);
CREATE INDEX IF NOT EXISTS videos_created_at_idx ON videos (created_at DESC);

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.videos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'product-media',
  'product-media',
  true,
  4194304,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'video/mp4', 'video/webm', 'video/quicktime']
)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

INSERT INTO products (id, name, category, description, price, image, badge)
VALUES
  ('satin-midi-dress', 'Satin Midi Dress', 'Clothing',
   'An effortlessly elegant satin finish for dinners, celebrations and everything in between.',
   3200, 'https://images.unsplash.com/photo-1595777457583-95e059d581b8?w=900&auto=format&fit=crop&q=85', 'Bestseller'),
  ('everyday-tote', 'Everyday Leather Tote', 'Bags',
   'A roomy everyday companion with a polished, timeless silhouette.',
   2800, 'https://images.unsplash.com/photo-1584917865442-de89df76afd3?w=900&auto=format&fit=crop&q=85', 'Everyday essential'),
  ('classic-heels', 'Classic Evening Heels', 'Shoes',
   'A refined pair that takes your look from simple to special.',
   3500, 'https://images.unsplash.com/photo-1543163521-1bf539c55dd2?w=900&auto=format&fit=crop&q=85', NULL),
  ('amber-eau-de-parfum', 'Amber Eau de Parfum', 'Perfumes',
   'A warm, memorable fragrance for your signature scent wardrobe.',
   2400, 'https://images.unsplash.com/photo-1541643600914-78b084683601?w=900&auto=format&fit=crop&q=85', 'New'),
  ('linen-coord-set', 'Linen Co-ord Set', 'Clothing',
   'A relaxed two-piece look made for easy, considered dressing.',
   4200, 'https://images.unsplash.com/photo-1594633312681-425c7b97ccd1?w=900&auto=format&fit=crop&q=85', NULL),
  ('mini-shoulder-bag', 'Mini Shoulder Bag', 'Bags',
   'A compact statement bag for the little things you like to keep close.',
   2200, 'https://images.unsplash.com/photo-1566150905458-1bf1fc113f0d?w=900&auto=format&fit=crop&q=85', NULL),
  ('white-sneakers', 'Clean Court Sneakers', 'Shoes',
   'Fresh, versatile sneakers for off-duty days and everyday plans.',
   3000, 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=900&auto=format&fit=crop&q=85', NULL),
  ('floral-fragrance', 'Soft Bloom Perfume', 'Perfumes',
   'A soft floral-inspired scent for a light, lovely finish.',
   1900, 'https://images.unsplash.com/photo-1594035910387-fea47794261f?w=900&auto=format&fit=crop&q=85', NULL)
ON CONFLICT (id) DO NOTHING;
