import {
  router,
  json,
  error,
  db,
  requireAuth,
  requireRole,
  storage,
} from '@appdeploy/sdk';

type Product = {
  id: string;
  imagePath?: string;
  name: string;
  category: string;
  description: string;
  price: number;
  image: string;
  badge?: string;
  active: boolean;
};
type CartLine = { id: string; quantity: number };
type ShopVideo = { id: string; title: string; caption: string; videoUrl?: string; videoPath?: string; coverUrl: string; createdAt: string; active: boolean };
type Customer = {
  name: string;
  phone: string;
  email?: string;
  location: string;
  notes?: string;
};

const seedProducts: Product[] = [
  {
    id: 'satin-midi-dress',
    name: 'Satin Midi Dress',
    category: 'Clothing',
    description:
      'An effortlessly elegant satin finish for dinners, celebrations and everything in between.',
    price: 3200,
    image:
      'https://images.unsplash.com/photo-1595777457583-95e059d581b8?w=900&auto=format&fit=crop&q=85',
    badge: 'Bestseller',
    active: true,
  },
  {
    id: 'everyday-tote',
    name: 'Everyday Leather Tote',
    category: 'Bags',
    description:
      'A roomy everyday companion with a polished, timeless silhouette.',
    price: 2800,
    image:
      'https://images.unsplash.com/photo-1584917865442-de89df76afd3?w=900&auto=format&fit=crop&q=85',
    badge: 'Everyday essential',
    active: true,
  },
  {
    id: 'classic-heels',
    name: 'Classic Evening Heels',
    category: 'Shoes',
    description: 'A refined pair that takes your look from simple to special.',
    price: 3500,
    image:
      'https://images.unsplash.com/photo-1543163521-1bf539c55dd2?w=900&auto=format&fit=crop&q=85',
    active: true,
  },
  {
    id: 'amber-eau-de-parfum',
    name: 'Amber Eau de Parfum',
    category: 'Perfumes',
    description:
      'A warm, memorable fragrance for your signature scent wardrobe.',
    price: 2400,
    image:
      'https://images.unsplash.com/photo-1541643600914-78b084683601?w=900&auto=format&fit=crop&q=85',
    badge: 'New',
    active: true,
  },
  {
    id: 'linen-coord-set',
    name: 'Linen Co-ord Set',
    category: 'Clothing',
    description: 'A relaxed two-piece look made for easy, considered dressing.',
    price: 4200,
    image:
      'https://images.unsplash.com/photo-1594633312681-425c7b97ccd1?w=900&auto=format&fit=crop&q=85',
    active: true,
  },
  {
    id: 'mini-shoulder-bag',
    name: 'Mini Shoulder Bag',
    category: 'Bags',
    description:
      'A compact statement bag for the little things you like to keep close.',
    price: 2200,
    image:
      'https://images.unsplash.com/photo-1566150905458-1bf1fc113f0d?w=900&auto=format&fit=crop&q=85',
    active: true,
  },
  {
    id: 'white-sneakers',
    name: 'Clean Court Sneakers',
    category: 'Shoes',
    description:
      'Fresh, versatile sneakers for off-duty days and everyday plans.',
    price: 3000,
    image:
      'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=900&auto=format&fit=crop&q=85',
    active: true,
  },
  {
    id: 'floral-fragrance',
    name: 'Soft Bloom Perfume',
    category: 'Perfumes',
    description: 'A soft floral-inspired scent for a light, lovely finish.',
    price: 1900,
    image:
      'https://images.unsplash.com/photo-1594035910387-fea47794261f?w=900&auto=format&fit=crop&q=85',
    active: true,
  },
];

async function ensureSeed() {
  await db.tx.add('products', seedProducts);
}
async function listProducts() {
  await ensureSeed();
  const page = await db.list<Product>('products', { limit: 100 });
  return page.items.filter(p => p.active !== false);
}
function cleanText(value: unknown, max = 240) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

export const handler = router({
  'GET /api/storefront/catalog': [
    async () => {
      const products = await listProducts();
      const paths = products.filter(p => p.imagePath).map(p => p.imagePath as string);
      const signed = paths.length ? await storage.url(paths) : [];
      const urls = new Map(signed.map(x => [x.path, x.url]));
      return json({
        products: products.map(p => ({ ...p, image: p.imagePath ? (urls.get(p.imagePath) || p.image || '') : p.image })), 
        shop: {
          name: 'Extra Fashion',
          address: 'Utawala Opposite Ap camp',
          phone: '0799294161',
          whatsapp: '254799294161',
        },
      });
    },
  ],
  'GET /api/storefront/videos': [async () => { const page = await db.list<ShopVideo>('videos', { limit: 100 }); const videos = page.items.filter(v => v.active !== false).sort((a,b) => String(b.createdAt).localeCompare(String(a.createdAt))); const paths = videos.filter(v => v.videoPath).map(v => v.videoPath as string); const signed = paths.length ? await storage.url(paths) : []; const urls = new Map(signed.map(x => [x.path, x.url])); return json({ videos: videos.map(v => ({ ...v, videoUrl: v.videoPath ? (urls.get(v.videoPath) || '') : (v.videoUrl || '') })) }); }],
  'POST /api/storefront/orders': [
    async ({ body }) => {
      const input = body as {
        requestId?: string;
        customer?: Customer;
        items?: CartLine[];
      };
      const customer = input.customer;
      if (
        !customer ||
        !cleanText(customer.name, 100) ||
        !cleanText(customer.phone, 30) ||
        !cleanText(customer.location, 180)
      ) {
        return error(
          'Please provide your name, phone number and delivery or collection location.',
          400
        );
      }
      if (
        !Array.isArray(input.items) ||
        input.items.length < 1 ||
        input.items.length > 40
      )
        return error('Your shopping bag is empty or invalid.', 400);
      const ids = [
        ...new Set(input.items.map(line => cleanText(line.id, 100))),
      ];
      const saved = await db.get<Product>('products', ids);
      const byId = new Map(
        saved
          .filter((p): p is Product => Boolean(p && p.active !== false))
          .map(p => [p.id, p])
      );
      const lines = input.items.map(line => {
        const product = byId.get(line.id);
        const quantity = Math.max(
          1,
          Math.min(20, Math.floor(Number(line.quantity) || 1))
        );
        return product
          ? {
              id: product.id,
              name: product.name,
              price: product.price,
              quantity,
              image: product.image,
            }
          : null;
      });
      if (lines.some(line => !line))
        return error(
          'One or more products are no longer available. Please refresh your bag.',
          409
        );
      const items = lines as Array<{
        id: string;
        name: string;
        price: number;
        quantity: number;
        image: string;
      }>;
      const total = items.reduce(
        (sum, line) => sum + line.price * line.quantity,
        0
      );
      const requestId = cleanText(input.requestId, 80);
      if (!/^order_[a-zA-Z0-9_-]{8,72}$/.test(requestId))
        return error('Please refresh and try placing your order again.', 400);
      const order = {
        id: requestId,
        orderNumber: 'EF-' + requestId.slice(-8).toUpperCase(),
        customer: {
          name: cleanText(customer.name, 100),
          phone: cleanText(customer.phone, 30),
          email: cleanText(customer.email, 120),
          location: cleanText(customer.location, 180),
          notes: cleanText(customer.notes, 500),
        },
        items,
        total,
        status: 'New order',
        paymentStatus: 'Awaiting confirmation',
        createdAt: new Date().toISOString(),
      };
      const [created] = await db.tx.add('orders', [order]);
      if (!created) {
        const [existing] = await db.get<typeof order>('orders', [requestId], {
          consistent: true,
        });
        if (
          existing &&
          existing.total === total &&
          existing.customer.phone === order.customer.phone
        ) {
          return json({
            orderNumber: existing.orderNumber,
            total: existing.total,
            repeated: true,
          });
        }
        return error(
          'We could not confirm this order. Please try again with a fresh checkout.',
          409
        );
      }
      return json(
        { orderNumber: order.orderNumber, total, repeated: false },
        201
      );
    },
  ],
  'GET /api/admin/overview': [
    requireAuth(),
    requireRole('admin'),
    async () => {
      const [products, orders, videos] = await Promise.all([
        db.list<Product>('products', { limit: 100 }),
        db.list('orders', { limit: 100 }),
        db.list<ShopVideo>('videos', { limit: 100 }),
      ]);
      const activeProducts = products.items.filter(
        p => p.active !== false
      ).length;
      const revenue = orders.items
        .filter(o => o.paymentStatus === 'Paid')
        .reduce((sum, o) => sum + Number(o.total || 0), 0);
      const productPaths = products.items.filter(p => p.imagePath).map(p => p.imagePath as string);
      const signedProducts = productPaths.length ? await storage.url(productPaths) : [];
      const productUrls = new Map(signedProducts.map(x => [x.path, x.url]));
      const videoPaths = videos.items.filter(v => v.videoPath).map(v => v.videoPath as string);
      const signedVideos = videoPaths.length ? await storage.url(videoPaths) : [];
      const videoUrls = new Map(signedVideos.map(x => [x.path, x.url]));
      return json({
        productCount: activeProducts,
        orderCount: orders.items.length,
        revenue,
        orders: orders.items
          .sort((a, b) =>
            String(b.createdAt).localeCompare(String(a.createdAt))
          )
          .slice(0, 50),
        products: products.items.map(p => ({ ...p, image: p.imagePath ? (productUrls.get(p.imagePath) || p.image || '') : p.image })),
        videos: videos.items.sort((a,b) => String(b.createdAt).localeCompare(String(a.createdAt))).map(v => ({ ...v, videoUrl: v.videoPath ? (videoUrls.get(v.videoPath) || '') : (v.videoUrl || '') })),
      });
    },
  ],
  'POST /api/admin/products/image-upload': [requireAuth(), requireRole('admin'), async ({ body }) => { const input = body as { filename?: string; contentType?: string; base64?: string }; const mime = cleanText(input.contentType,80).toLowerCase(); const allowed = ['image/jpeg','image/png','image/webp','image/avif']; const base64 = typeof input.base64 === 'string' ? input.base64 : ''; if (!allowed.includes(mime) || !base64 || base64.length > 5_600_000) return error('Choose a JPG, PNG, WebP or AVIF image under 4 MB.',400); const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : mime === 'image/avif' ? 'avif' : 'jpg'; const path = 'products/' + crypto.randomUUID() + '.' + ext; const [ok] = await storage.write([{ path, content:base64, contentType:mime }]); if (!ok) return error('Image upload failed. Please try again.',500); const [signed] = await storage.url([path]); return json({ path, url:signed?.url || '' },201); }],
  'POST /api/admin/products': [
    requireAuth(),
    requireRole('admin'),
    async ({ body }) => {
      const p = body as Product;
      const id = cleanText(p.id, 80)
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, '-');
      const name = cleanText(p.name, 100);
      const category = cleanText(p.category, 30);
      const price = Number(p.price);
      if (
        !id ||
        !name ||
        !['Clothing', 'Bags', 'Shoes', 'Perfumes'].includes(category) ||
        !Number.isFinite(price) ||
        price < 0
      )
        return error('Enter a product name, valid category and price.', 400);
      const record: Product = {
        id,
        name,
        category,
        description: cleanText(p.description, 500),
        price,
        image: cleanText(p.image, 1000),
        imagePath: cleanText(p.imagePath, 240) || undefined,
        badge: cleanText(p.badge, 40),
        active: p.active !== false,
      };
      const [created] = await db.tx.add('products', [record]);
      return created
        ? json(record, 201)
        : error('That product ID already exists. Choose another.', 409);
    },
  ],
  'PUT /api/admin/products/:id': [
    requireAuth(),
    requireRole('admin'),
    async ({ params, body }) => {
      const [old] = await db.get<Product>('products', [params.id]);
      if (!old) return error('Product not found.', 404);
      const p = body as Partial<Product>;
      const next: Product = {
        ...old,
        name: cleanText(p.name ?? old.name, 100),
        category: cleanText(p.category ?? old.category, 30),
        description: cleanText(p.description ?? old.description, 500),
        price: Number(p.price ?? old.price),
        image: cleanText(p.image ?? old.image, 1000),
        imagePath: cleanText(p.imagePath ?? old.imagePath, 240) || undefined,
        badge: cleanText(p.badge ?? old.badge, 40),
        active: p.active ?? old.active,
      };
      if (
        !['Clothing', 'Bags', 'Shoes', 'Perfumes'].includes(next.category) ||
        !Number.isFinite(next.price) ||
        next.price < 0 ||
        !next.name
      )
        return error('Check the product details and price.', 400);
      const [ok] = await db.tx.update('products', [
        { id: params.id, record: next },
      ]);
      return ok ? json(next) : error('Could not save this product.', 409);
    },
  ],
  'POST /api/admin/videos/upload': [requireAuth(), requireRole('admin'), async ({ body }) => { const input = body as { filename?: string; contentType?: string; base64?: string }; const mime = cleanText(input.contentType,80).toLowerCase(); const allowed = ['video/mp4','video/webm','video/quicktime']; const base64 = typeof input.base64 === 'string' ? input.base64 : ''; if (!allowed.includes(mime) || !base64 || base64.length > 4_300_000) return error('Choose an MP4, WebM or MOV video under 3 MB.',400); const ext = mime === 'video/webm' ? 'webm' : mime === 'video/quicktime' ? 'mov' : 'mp4'; const path = 'videos/' + crypto.randomUUID() + '.' + ext; const [ok] = await storage.write([{ path, content:base64, contentType:mime }]); if (!ok) return error('Video upload failed. Please try again.',500); return json({ path, filename:cleanText(input.filename,120) },201); }],
  'POST /api/admin/videos': [requireAuth(), requireRole('admin'), async ({ body }) => { const input = body as Partial<ShopVideo>; const title = cleanText(input.title,120); const videoUrl = cleanText(input.videoUrl,1200); const videoPath = cleanText(input.videoPath,240); const validUrl = /^https:\/\//i.test(videoUrl) && (/\.(mp4|webm|ogg)(\?|$)/i.test(videoUrl) || /(youtube\.com\/embed\/|player\.vimeo\.com\/video\/)/i.test(videoUrl)); if (!title || (!videoPath && !validUrl)) return error('Upload a video or enter a valid secure video URL.',400); const record: ShopVideo = { id:'video_'+crypto.randomUUID().replace(/-/g,''), title, caption:cleanText(input.caption,500), videoUrl:videoPath ? undefined : videoUrl, videoPath:videoPath || undefined, coverUrl:cleanText(input.coverUrl,1200), createdAt:new Date().toISOString(), active:true }; const [created] = await db.tx.add('videos',[record]); return created ? json(record,201) : error('Could not publish this video.',409); }],
  'PATCH /api/admin/orders/:id': [
    requireAuth(),
    requireRole('admin'),
    async ({ params, body }) => {
      const [old] = await db.get<Record<string, unknown>>('orders', [
        params.id,
      ]);
      if (!old) return error('Order not found.', 404);
      const input = body as { status?: string; paymentStatus?: string };
      const statuses = [
        'New order',
        'Confirmed',
        'Preparing',
        'Ready for collection',
        'Dispatched',
        'Completed',
        'Cancelled',
      ];
      const paymentStatuses = [
        'Awaiting confirmation',
        'Payment requested',
        'Paid',
        'Pay on delivery',
      ];
      const record = {
        ...old,
        ...(input.status && statuses.includes(input.status)
          ? { status: input.status }
          : {}),
        ...(input.paymentStatus && paymentStatuses.includes(input.paymentStatus)
          ? { paymentStatus: input.paymentStatus }
          : {}),
      };
      const [ok] = await db.tx.update('orders', [{ id: params.id, record }]);
      return ok ? json(record) : error('Could not update the order.', 409);
    },
  ],
});
