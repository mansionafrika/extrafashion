import { verifyToken } from '@clerk/backend';
import { neon } from '@neondatabase/serverless';
import { put } from '@vercel/blob';
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

type VercelRequest = IncomingMessage;
type VercelResponse = ServerResponse & {
  status(code: number): VercelResponse;
  json(body: unknown): VercelResponse;
};

type ProductRow = {
  id: string;
  name: string;
  category: string;
  description: string;
  price: number | string;
  image: string;
  badge: string | null;
  active: boolean;
};

type VideoRow = {
  id: string;
  title: string;
  caption: string;
  video_url: string;
  cover_url: string;
  created_at: string;
  active: boolean;
};

type Customer = {
  name: string;
  phone: string;
  email: string;
  location: string;
  notes: string;
};

type OrderRow = {
  id: string;
  order_number: string;
  customer: Customer;
  items: Array<{
    id: string;
    name: string;
    price: number;
    quantity: number;
    image: string;
  }>;
  total: number | string;
  status: string;
  payment_status: string;
  created_at: string;
};

type SqlQuery = <Row extends Record<string, unknown>>(
  strings: TemplateStringsArray,
  ...params: unknown[]
) => Promise<Row[]>;

class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

function requiredEnv(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function database(): SqlQuery {
  const query = neon(requiredEnv('DATABASE_URL'));
  return async <Row extends Record<string, unknown>>(
    strings: TemplateStringsArray,
    ...params: unknown[]
  ) => (await query(strings, ...params)) as Row[];
}

function cleanText(value: unknown, max = 240) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function productView(row: ProductRow) {
  return {
    ...row,
    price: Number(row.price),
    badge: row.badge || undefined,
  };
}

function videoView(row: VideoRow) {
  return {
    id: row.id,
    title: row.title,
    caption: row.caption,
    videoUrl: row.video_url,
    coverUrl: row.cover_url,
    createdAt: row.created_at,
    active: row.active,
  };
}

function orderView(row: OrderRow) {
  return {
    id: row.id,
    orderNumber: row.order_number,
    customer: row.customer,
    items: row.items,
    total: Number(row.total),
    status: row.status,
    paymentStatus: row.payment_status,
    createdAt: row.created_at,
  };
}

async function readJson(req: VercelRequest) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > 1_000_000) throw new HttpError('Request is too large.', 413);
    chunks.push(buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<
      string,
      unknown
    >;
  } catch {
    throw new HttpError('Request body must be valid JSON.', 400);
  }
}

async function requireAdmin(req: VercelRequest) {
  const authorization = req.headers.authorization;
  const token =
    typeof authorization === 'string' && authorization.startsWith('Bearer ')
      ? authorization.slice('Bearer '.length)
      : '';
  if (!token) throw new HttpError('Sign in to continue.', 401);

  const secretKey = requiredEnv('CLERK_SECRET_KEY');
  const adminUserId = requiredEnv('CLERK_ADMIN_USER_ID');
  let claims: Awaited<ReturnType<typeof verifyToken>>;
  try {
    claims = await verifyToken(token, { secretKey });
  } catch {
    throw new HttpError('Your session is invalid or has expired.', 401);
  }
  if (claims.sub !== adminUserId) {
    throw new HttpError('Admin access is restricted.', 403);
  }
}

function contentLength(req: VercelRequest) {
  const value = req.headers['content-length'];
  return Number(Array.isArray(value) ? value[0] : value);
}

async function upload(
  req: VercelRequest,
  res: VercelResponse,
  kind: 'image' | 'video'
) {
  await requireAdmin(req);
  const contentType = req.headers['content-type'];
  const mime = typeof contentType === 'string' ? contentType.toLowerCase() : '';
  const imageTypes: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/avif': 'avif',
  };
  const videoTypes: Record<string, string> = {
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'video/quicktime': 'mov',
  };
  const allowedTypes = kind === 'image' ? imageTypes : videoTypes;
  const maxBytes = kind === 'image' ? 4 * 1024 * 1024 : 3 * 1024 * 1024;
  const size = contentLength(req);
  if (!allowedTypes[mime]) {
    throw new HttpError(
      kind === 'image'
        ? 'Choose a JPG, PNG, WebP or AVIF image.'
        : 'Choose an MP4, WebM or MOV video.',
      400
    );
  }
  if (!Number.isSafeInteger(size) || size < 1 || size > maxBytes) {
    throw new HttpError(
      kind === 'image'
        ? 'Choose an image under 4 MB.'
        : 'Choose a video under 3 MB.',
      413
    );
  }

  const pathname = `${kind === 'image' ? 'products' : 'videos'}/${randomUUID()}.${allowedTypes[mime]}`;
  const blob = await put(pathname, req, {
    access: 'public',
    addRandomSuffix: false,
    contentType: mime,
    token: requiredEnv('BLOB_READ_WRITE_TOKEN'),
  });
  res.status(201).json({ path: blob.pathname, url: blob.url });
}

function validVideoUrl(value: string) {
  return (
    /^https:\/\//i.test(value) &&
    (/\.(mp4|webm|ogg|mov)(\?|$)/i.test(value) ||
      /(youtube\.com\/embed\/|player\.vimeo\.com\/video\/)/i.test(value))
  );
}

async function route(
  req: VercelRequest,
  res: VercelResponse,
  path: string
) {
  const method = req.method || 'GET';

  if (method === 'POST' && path === '/api/admin/products/image-upload') {
    await upload(req, res, 'image');
    return;
  }
  if (method === 'POST' && path === '/api/admin/videos/upload') {
    await upload(req, res, 'video');
    return;
  }

  const sql = database();

  if (method === 'GET' && path === '/api/storefront/catalog') {
    const products = await sql<ProductRow>`
      SELECT id, name, category, description, price, image, badge, active
      FROM products
      WHERE active = true
      ORDER BY created_at ASC
      LIMIT 100
    `;
    return res.status(200).json({ products: products.map(productView) });
  }

  if (method === 'GET' && path === '/api/storefront/videos') {
    const videos = await sql<VideoRow>`
      SELECT id, title, caption, video_url, cover_url, created_at, active
      FROM videos
      WHERE active = true
      ORDER BY created_at DESC
      LIMIT 100
    `;
    return res.status(200).json({ videos: videos.map(videoView) });
  }

  if (method === 'POST' && path === '/api/storefront/orders') {
    const body = await readJson(req);
    const customerInput = body.customer as Record<string, unknown> | undefined;
    const customer: Customer = {
      name: cleanText(customerInput?.name, 100),
      phone: cleanText(customerInput?.phone, 30),
      email: cleanText(customerInput?.email, 120),
      location: cleanText(customerInput?.location, 180),
      notes: cleanText(customerInput?.notes, 500),
    };
    if (!customer.name || !customer.phone || !customer.location) {
      throw new HttpError(
        'Please provide your name, phone number and delivery or collection location.',
        400
      );
    }

    const inputItems = body.items;
    if (!Array.isArray(inputItems) || inputItems.length < 1 || inputItems.length > 40) {
      throw new HttpError('Your shopping bag is empty or invalid.', 400);
    }
    const requested = inputItems.map(value => {
      const line = value as Record<string, unknown>;
      return {
        id: cleanText(line.id, 100),
        quantity: Math.max(1, Math.min(20, Math.floor(Number(line.quantity) || 1))),
      };
    });
    const ids = [...new Set(requested.map(item => item.id).filter(Boolean))];
    if (ids.length === 0) throw new HttpError('Your shopping bag is invalid.', 400);
    const products = await sql<ProductRow>`
      SELECT id, name, category, description, price, image, badge, active
      FROM products
      WHERE id = ANY(${ids}::text[]) AND active = true
    `;
    const byId = new Map(products.map(product => [product.id, product]));
    const items = requested.map(line => {
      const product = byId.get(line.id);
      return product
        ? {
            id: product.id,
            name: product.name,
            price: Number(product.price),
            quantity: line.quantity,
            image: product.image,
          }
        : null;
    });
    if (items.some(item => !item)) {
      throw new HttpError(
        'One or more products are no longer available. Please refresh your bag.',
        409
      );
    }
    const orderItems = items.filter((item): item is NonNullable<typeof item> => item !== null);
    const total = orderItems.reduce(
      (sum, line) => sum + line.price * line.quantity,
      0
    );
    const requestId = cleanText(body.requestId, 80);
    if (!/^order_[a-zA-Z0-9_-]{8,72}$/.test(requestId)) {
      throw new HttpError('Please refresh and try placing your order again.', 400);
    }
    const orderNumber = `EF-${requestId.slice(-8).toUpperCase()}`;
    const created = await sql<{ id: string }>`
      INSERT INTO orders
        (id, order_number, customer, items, total, status, payment_status)
      VALUES
        (${requestId}, ${orderNumber}, ${JSON.stringify(customer)}::jsonb,
         ${JSON.stringify(orderItems)}::jsonb, ${total}, 'New order',
         'Awaiting confirmation')
      ON CONFLICT (id) DO NOTHING
      RETURNING id
    `;
    if (!created.length) {
      const [existing] = await sql<{ order_number: string; total: number | string; customer: Customer }>`
        SELECT order_number, total, customer FROM orders WHERE id = ${requestId}
      `;
      if (
        existing &&
        Number(existing.total) === total &&
        existing.customer.phone === customer.phone
      ) {
        return res.status(200).json({
          orderNumber: existing.order_number,
          total: Number(existing.total),
          repeated: true,
        });
      }
      throw new HttpError(
        'We could not confirm this order. Please try again with a fresh checkout.',
        409
      );
    }
    return res.status(201).json({ orderNumber, total, repeated: false });
  }

  if (path.startsWith('/api/admin/')) await requireAdmin(req);

  if (method === 'GET' && path === '/api/admin/overview') {
    const [products, orders, videos] = await Promise.all([
      sql<ProductRow>`
        SELECT id, name, category, description, price, image, badge, active
        FROM products ORDER BY created_at DESC LIMIT 100
      `,
      sql<OrderRow>`
        SELECT id, order_number, customer, items, total, status, payment_status, created_at
        FROM orders ORDER BY created_at DESC LIMIT 100
      `,
      sql<VideoRow>`
        SELECT id, title, caption, video_url, cover_url, created_at, active
        FROM videos ORDER BY created_at DESC LIMIT 100
      `,
    ]);
    return res.status(200).json({
      productCount: products.filter(product => product.active).length,
      orderCount: orders.length,
      revenue: orders
        .filter(order => order.payment_status === 'Paid')
        .reduce((sum, order) => sum + Number(order.total), 0),
      orders: orders.slice(0, 50).map(orderView),
      products: products.map(productView),
      videos: videos.map(videoView),
    });
  }

  if (method === 'POST' && path === '/api/admin/products') {
    const body = await readJson(req);
    const id = cleanText(body.id, 80)
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-');
    const name = cleanText(body.name, 100);
    const category = cleanText(body.category, 30);
    const price = Number(body.price);
    if (
      !id ||
      !name ||
      !['Clothing', 'Bags', 'Shoes', 'Perfumes'].includes(category) ||
      !Number.isFinite(price) ||
      price < 0
    ) {
      throw new HttpError('Enter a product name, valid category and price.', 400);
    }
    const [created] = await sql<ProductRow>`
      INSERT INTO products (id, name, category, description, price, image, badge, active)
      VALUES (
        ${id}, ${name}, ${category}, ${cleanText(body.description, 500)},
        ${price}, ${cleanText(body.image, 1000)}, ${cleanText(body.badge, 40)}, true
      )
      ON CONFLICT (id) DO NOTHING
      RETURNING id, name, category, description, price, image, badge, active
    `;
    if (!created) throw new HttpError('That product ID already exists. Choose another.', 409);
    return res.status(201).json(productView(created));
  }

  const productMatch = path.match(/^\/api\/admin\/products\/([^/]+)$/);
  if (method === 'PUT' && productMatch) {
    const id = decodeURIComponent(productMatch[1]);
    const body = await readJson(req);
    const [old] = await sql<ProductRow>`
      SELECT id, name, category, description, price, image, badge, active
      FROM products WHERE id = ${id}
    `;
    if (!old) throw new HttpError('Product not found.', 404);
    const name = cleanText(body.name ?? old.name, 100);
    const category = cleanText(body.category ?? old.category, 30);
    const description = cleanText(body.description ?? old.description, 500);
    const price = Number(body.price ?? old.price);
    const image = cleanText(body.image ?? old.image, 1000);
    const badge = cleanText(body.badge ?? old.badge, 40);
    const active = body.active === undefined ? old.active : body.active !== false;
    if (
      !name ||
      !['Clothing', 'Bags', 'Shoes', 'Perfumes'].includes(category) ||
      !Number.isFinite(price) ||
      price < 0
    ) {
      throw new HttpError('Check the product details and price.', 400);
    }
    const [updated] = await sql<ProductRow>`
      UPDATE products
      SET name = ${name}, category = ${category}, description = ${description},
          price = ${price}, image = ${image}, badge = ${badge}, active = ${active},
          updated_at = now()
      WHERE id = ${id}
      RETURNING id, name, category, description, price, image, badge, active
    `;
    return res.status(200).json(productView(updated));
  }

  if (method === 'POST' && path === '/api/admin/videos') {
    const body = await readJson(req);
    const title = cleanText(body.title, 120);
    const videoUrl = cleanText(body.videoUrl, 1200);
    if (!title || !validVideoUrl(videoUrl)) {
      throw new HttpError('Upload a video or enter a valid secure video URL.', 400);
    }
    const [created] = await sql<VideoRow>`
      INSERT INTO videos (id, title, caption, video_url, cover_url, active)
      VALUES (
        ${`video_${randomUUID().replace(/-/g, '')}`},
        ${title}, ${cleanText(body.caption, 500)}, ${videoUrl},
        ${cleanText(body.coverUrl, 1200)}, true
      )
      RETURNING id, title, caption, video_url, cover_url, created_at, active
    `;
    return res.status(201).json(videoView(created));
  }

  const orderMatch = path.match(/^\/api\/admin\/orders\/([^/]+)$/);
  if (method === 'PATCH' && orderMatch) {
    const id = decodeURIComponent(orderMatch[1]);
    const body = await readJson(req);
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
    const status =
      typeof body.status === 'string' && statuses.includes(body.status)
        ? body.status
        : null;
    const paymentStatus =
      typeof body.paymentStatus === 'string' &&
      paymentStatuses.includes(body.paymentStatus)
        ? body.paymentStatus
        : null;
    if (!status && !paymentStatus) {
      throw new HttpError('Choose a valid order or payment status.', 400);
    }
    const [updated] = await sql<OrderRow>`
      UPDATE orders
      SET status = COALESCE(${status}, status),
          payment_status = COALESCE(${paymentStatus}, payment_status),
          updated_at = now()
      WHERE id = ${id}
      RETURNING id, order_number, customer, items, total, status, payment_status, created_at
    `;
    if (!updated) throw new HttpError('Order not found.', 404);
    return res.status(200).json(orderView(updated));
  }

  throw new HttpError('API route not found.', 404);
}

export const config = { api: { bodyParser: false } };

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const url = new URL(req.url || '/', 'http://localhost');
    await route(req, res, url.pathname.replace(/\/+$/, '') || '/');
  } catch (error) {
    if (error instanceof HttpError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    console.error('API request failed:', error);
    res.status(500).json({ error: 'The server could not complete this request.' });
  }
}
