import { createClient } from '@supabase/supabase-js';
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

function supabaseAdmin() {
  return createClient(
    requiredEnv('SUPABASE_URL'),
    requiredEnv('SUPABASE_SECRET_KEY'),
    { auth: { autoRefreshToken: false, persistSession: false } }
  );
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

async function readFile(req: VercelRequest, maxBytes: number) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > maxBytes) throw new HttpError('The selected file is too large.', 413);
    chunks.push(buffer);
  }
  if (size === 0) throw new HttpError('The selected file is empty.', 400);
  return Buffer.concat(chunks);
}

async function requireAdmin(req: VercelRequest) {
  const authorization = req.headers.authorization;
  const token =
    typeof authorization === 'string' && authorization.startsWith('Bearer ')
      ? authorization.slice('Bearer '.length)
      : '';
  if (!token) throw new HttpError('Sign in to continue.', 401);

  const adminUserId = requiredEnv('SUPABASE_ADMIN_USER_ID');
  const supabase = supabaseAdmin();
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    throw new HttpError('Your session is invalid or has expired.', 401);
  }
  if (data.user.id !== adminUserId) {
    throw new HttpError('Admin access is restricted.', 403);
  }
  return supabase;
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
  const supabase = await requireAdmin(req);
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

  const body = await readFile(req, maxBytes);
  if (body.length !== size) {
    throw new HttpError('The upload size did not match the request.', 400);
  }
  const path = `${kind === 'image' ? 'products' : 'videos'}/${randomUUID()}.${allowedTypes[mime]}`;
  const { data, error } = await supabase.storage
    .from('product-media')
    .upload(path, body, {
      cacheControl: '31536000',
      contentType: mime,
      upsert: false,
    });
  if (error) throw error;

  const { data: publicUrl } = supabase.storage
    .from('product-media')
    .getPublicUrl(data.path);
  res.status(201).json({ path: data.path, url: publicUrl.publicUrl });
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

  const supabase = path.startsWith('/api/admin/')
    ? await requireAdmin(req)
    : supabaseAdmin();

  if (method === 'GET' && path === '/api/storefront/catalog') {
    const { data, error } = await supabase
      .from('products')
      .select('id, name, category, description, price, image, badge, active')
      .eq('active', true)
      .order('created_at', { ascending: true })
      .limit(100);
    if (error) throw error;
    return res.status(200).json({ products: (data || []).map(productView) });
  }

  if (method === 'GET' && path === '/api/storefront/videos') {
    const { data, error } = await supabase
      .from('videos')
      .select('id, title, caption, video_url, cover_url, created_at, active')
      .eq('active', true)
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw error;
    return res.status(200).json({ videos: (data || []).map(videoView) });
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
    const { data: products, error: productsError } = await supabase
      .from('products')
      .select('id, name, price, image')
      .in('id', ids)
      .eq('active', true);
    if (productsError) throw productsError;
    const byId = new Map((products || []).map(product => [product.id, product]));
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
    const { data: created, error: createError } = await supabase
      .from('orders')
      .insert({
        id: requestId,
        order_number: orderNumber,
        customer,
        items: orderItems,
        total,
        status: 'New order',
        payment_status: 'Awaiting confirmation',
      })
      .select('id')
      .maybeSingle();
    if (createError) {
      if (createError.code !== '23505') throw createError;
      const { data: existing, error: existingError } = await supabase
        .from('orders')
        .select('order_number, total, customer')
        .eq('id', requestId)
        .maybeSingle();
      if (existingError) throw existingError;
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
    if (!created) throw new Error('The order insert returned no record.');
    return res.status(201).json({ orderNumber, total, repeated: false });
  }

  if (method === 'GET' && path === '/api/admin/overview') {
    const [productsResult, ordersResult, videosResult] = await Promise.all([
      supabase
        .from('products')
        .select('id, name, category, description, price, image, badge, active')
        .order('created_at', { ascending: false })
        .limit(100),
      supabase
        .from('orders')
        .select('id, order_number, customer, items, total, status, payment_status, created_at')
        .order('created_at', { ascending: false })
        .limit(100),
      supabase
        .from('videos')
        .select('id, title, caption, video_url, cover_url, created_at, active')
        .order('created_at', { ascending: false })
        .limit(100),
    ]);
    if (productsResult.error) throw productsResult.error;
    if (ordersResult.error) throw ordersResult.error;
    if (videosResult.error) throw videosResult.error;
    const products = productsResult.data || [];
    const orders = ordersResult.data || [];
    const videos = videosResult.data || [];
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
    const { data, error } = await supabase
      .from('products')
      .insert({
        id,
        name,
        category,
        description: cleanText(body.description, 500),
        price,
        image: cleanText(body.image, 1000),
        badge: cleanText(body.badge, 40) || null,
        active: true,
      })
      .select('id, name, category, description, price, image, badge, active')
      .maybeSingle();
    if (error) {
      if (error.code === '23505') {
        throw new HttpError('That product ID already exists. Choose another.', 409);
      }
      throw error;
    }
    if (!data) throw new Error('The product insert returned no record.');
    return res.status(201).json(productView(data));
  }

  const productMatch = path.match(/^\/api\/admin\/products\/([^/]+)$/);
  if (method === 'PUT' && productMatch) {
    const id = decodeURIComponent(productMatch[1]);
    const body = await readJson(req);
    const { data: old, error: readError } = await supabase
      .from('products')
      .select('id, name, category, description, price, image, badge, active')
      .eq('id', id)
      .maybeSingle();
    if (readError) throw readError;
    if (!old) throw new HttpError('Product not found.', 404);
    const name = cleanText(body.name ?? old.name, 100);
    const category = cleanText(body.category ?? old.category, 30);
    const description = cleanText(body.description ?? old.description, 500);
    const price = Number(body.price ?? old.price);
    const image = cleanText(body.image ?? old.image, 1000);
    const badge = cleanText(body.badge ?? old.badge, 40) || null;
    const active = body.active === undefined ? old.active : body.active !== false;
    if (
      !name ||
      !['Clothing', 'Bags', 'Shoes', 'Perfumes'].includes(category) ||
      !Number.isFinite(price) ||
      price < 0
    ) {
      throw new HttpError('Check the product details and price.', 400);
    }
    const { data, error } = await supabase
      .from('products')
      .update({ name, category, description, price, image, badge, active })
      .eq('id', id)
      .select('id, name, category, description, price, image, badge, active')
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new HttpError('Could not save this product.', 409);
    return res.status(200).json(productView(data));
  }

  if (method === 'POST' && path === '/api/admin/videos') {
    const body = await readJson(req);
    const title = cleanText(body.title, 120);
    const videoUrl = cleanText(body.videoUrl, 1200);
    if (!title || !validVideoUrl(videoUrl)) {
      throw new HttpError('Upload a video or enter a valid secure video URL.', 400);
    }
    const { data, error } = await supabase
      .from('videos')
      .insert({
        id: `video_${randomUUID().replace(/-/g, '')}`,
        title,
        caption: cleanText(body.caption, 500),
        video_url: videoUrl,
        cover_url: cleanText(body.coverUrl, 1200),
        active: true,
      })
      .select('id, title, caption, video_url, cover_url, created_at, active')
      .single();
    if (error) throw error;
    return res.status(201).json(videoView(data));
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
    const { data, error } = await supabase
      .from('orders')
      .update({
        ...(status ? { status } : {}),
        ...(paymentStatus ? { payment_status: paymentStatus } : {}),
      })
      .eq('id', id)
      .select('id, order_number, customer, items, total, status, payment_status, created_at')
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new HttpError('Order not found.', 404);
    return res.status(200).json(orderView(data));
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
