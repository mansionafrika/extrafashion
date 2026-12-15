import { useEffect, useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { api, ApiError, setApiTokenGetter } from './lib/api';
import { getSupabaseClient } from './lib/supabase';
import {
  Search,
  ShoppingBag,
  ArrowUpRight,
  Menu,
  X,
  Plus,
  Minus,
  Trash2,
  MapPin,
  Phone,
  ArrowLeft,
  Check,
  ShieldCheck,
  Package,
  LogOut,
  Pencil,
  Eye,
  EyeOff,
  Sparkles,
  Sun,
  Moon,
  Clapperboard,
} from 'lucide-react';

type Product = {
  id: string;
  name: string;
  category: string;
  description: string;
  price: number;
  image: string;
  badge?: string;
  active: boolean;
};
type CartLine = { id: string; quantity: number };
type ShopVideo = { id: string; title: string; caption: string; videoUrl: string; coverUrl: string; createdAt: string; active: boolean };
type Order = {
  id: string;
  orderNumber: string;
  customer: {
    name: string;
    phone: string;
    location: string;
    email?: string;
    notes?: string;
  };
  items: Array<{ id: string; name: string; price: number; quantity: number }>;
  total: number;
  status: string;
  paymentStatus: string;
  createdAt: string;
};
const money = (n: number) =>
  new Intl.NumberFormat('en-KE', {
    style: 'currency',
    currency: 'KES',
    maximumFractionDigits: 0,
  }).format(n);
const categories = ['All pieces', 'Clothing', 'Bags', 'Shoes', 'Perfumes'];
const whatsapp = '254799294161';

function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartLine[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('extra-fashion-bag') || '[]');
    } catch {
      return [];
    }
  });
  const [view, setView] = useState('home');
  const [category, setCategory] = useState('All pieces');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Product | null>(null);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [customer, setCustomer] = useState({
    name: '',
    phone: '',
    email: '',
    location: '',
    notes: '',
  });
  const [placing, setPlacing] = useState(false);
  const [confirmation, setConfirmation] = useState<{
    orderNumber: string;
    total: number;
  } | null>(null);
  const [notice, setNotice] = useState('');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginSaving, setLoginSaving] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [adminData, setAdminData] = useState<{
    products: Product[];
    orders: Order[];
    productCount: number;
    orderCount: number;
    revenue: number;
    videos: ShopVideo[];
  } | null>(null);
  const [editing, setEditing] = useState<Product | null>(null);
  const [draft, setDraft] = useState({
    id: '',
    name: '',
    category: 'Clothing',
    description: '',
    price: '',
    image: '',
    badge: '',
  });
  const [saving, setSaving] = useState(false);
  const [productImageFile, setProductImageFile] = useState<File | null>(null);
  const [videos, setVideos] = useState<ShopVideo[]>([]);
  const [videoDraft, setVideoDraft] = useState({ title: '', caption: '', videoUrl: '', coverUrl: '' });
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoSaving, setVideoSaving] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => (localStorage.getItem('extra-fashion-theme') as 'light' | 'dark') || 'light');
  const supabase = useMemo(() => getSupabaseClient(), []);

  useEffect(() => {
    let alive = true;
    setApiTokenGetter(async () => {
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      return data.session?.access_token || null;
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (alive) {
        setUser(session?.user || null);
        setAuthReady(true);
      }
    });
    supabase.auth.getSession().then(({ data, error }) => {
      if (!alive) return;
      if (error) setNotice('Could not check your sign-in. Please refresh.');
      setUser(data.session?.user || null);
      setAuthReady(true);
    });
    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  useEffect(() => {
    let alive = true;
    api
      .get('/api/storefront/catalog')
      .then(({ data }) => {
        if (alive) setProducts(data.products || []);
      })
      .catch(() => {
        if (alive)
          setNotice(
            'The shop is having trouble loading. Please refresh in a moment.'
          );
      });
    api.get('/api/storefront/videos').then(({ data }) => { if (alive) setVideos(data.videos || []); }).catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    localStorage.setItem('extra-fashion-bag', JSON.stringify(cart));
  }, [cart]);
  useEffect(() => {
    localStorage.setItem('extra-fashion-theme', theme);
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  const cartCount = cart.reduce((sum, line) => sum + line.quantity, 0);
  const cartTotal = cart.reduce(
    (sum, line) =>
      sum + (products.find(p => p.id === line.id)?.price || 0) * line.quantity,
    0
  );
  const visibleProducts = useMemo(
    () =>
      products.filter(
        p =>
          (category === 'All pieces' || p.category === category) &&
          (p.name + ' ' + p.description + ' ' + p.category)
            .toLowerCase()
            .includes(search.toLowerCase())
      ),
    [products, category, search]
  );
  const cartProducts = cart
    .map(line => ({ ...line, product: products.find(p => p.id === line.id) }))
    .filter(line => line.product) as Array<CartLine & { product: Product }>;

  function navigate(next: string) {
    setView(next);
    setMobileMenu(false);
    setSelected(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function addToBag(product: Product) {
    setCart(old =>
      old.some(line => line.id === product.id)
        ? old.map(line =>
            line.id === product.id
              ? { ...line, quantity: Math.min(20, line.quantity + 1) }
              : line
          )
        : [...old, { id: product.id, quantity: 1 }]
    );
    setNotice(product.name + ' added to your bag');
    setView('shop');
  }
  function changeQuantity(id: string, delta: number) {
    setCart(old =>
      old
        .map(line =>
          line.id === id ? { ...line, quantity: line.quantity + delta } : line
        )
        .filter(line => line.quantity > 0)
    );
  }
  async function openAdmin() {
    if (!authReady) {
      setNotice('Sign-in is still loading. Please try again in a moment.');
      return;
    }
    if (!user) {
      setLoginOpen(true);
      return;
    }
    try {
      const { data } = await api.get('/api/admin/overview');
      setAdminData(data);
      setAdmin(true);
      setView('admin');
    } catch {
      setNotice(
        'Admin access is restricted to the Extra Fashion owner and invited administrators. Sign in with the owner account.'
      );
    }
  }
  async function signInAdmin(e: React.FormEvent) {
    e.preventDefault();
    if (loginSaving) return;
    setLoginSaving(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: loginEmail.trim(),
        password: loginPassword,
      });
      if (error) throw error;
      const { data } = await api.get('/api/admin/overview');
      setAdminData(data);
      setAdmin(true);
      setView('admin');
      setLoginOpen(false);
      setLoginPassword('');
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) {
        await supabase.auth.signOut();
      }
      setNotice(
        error instanceof Error
          ? error.message
          : 'Sign-in failed. Check your email and password.'
      );
    } finally {
      setLoginSaving(false);
    }
  }
  async function signOutAdmin() {
    const { error } = await supabase.auth.signOut();
    if (error) {
      setNotice(error.message);
      return;
    }
    setAdmin(false);
    setAdminData(null);
    navigate('home');
  }
  async function refreshAdmin() {
    const { data } = await api.get('/api/admin/overview');
    setAdminData(data);
  }
  async function submitOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!cart.length || placing) return;
    setPlacing(true);
    try {
      const requestId = 'order_' + crypto.randomUUID().replace(/-/g, '');
      const { data } = await api.post('/api/storefront/orders', {
        requestId,
        customer,
        items: cart,
      });
      setConfirmation(data);
      setCart([]);
      localStorage.removeItem('extra-fashion-bag');
    } catch (e) {
      setNotice(
        e instanceof Error
          ? e.message
          : 'Your order could not be submitted. Please try again.'
      );
    } finally {
      setPlacing(false);
    }
  }
  async function saveProduct(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      let image = draft.image;
      if (productImageFile) {
        if (productImageFile.size > 4 * 1024 * 1024) throw new Error('Please choose an image under 4 MB.');
        if (!productImageFile.type.startsWith('image/')) throw new Error('Choose an image file such as JPG, PNG or WebP.');
        const { data: uploaded } = await api.uploadFile<{ url: string; path: string }>('/api/admin/products/image-upload', productImageFile);
        image = uploaded.url;
      }
      const payload = { ...draft, image, price: Number(draft.price), active: true };
      if (editing) await api.put('/api/admin/products/' + editing.id, payload);
      else await api.post('/api/admin/products', payload);
      await refreshAdmin();
      const { data } = await api.get('/api/storefront/catalog');
      setProducts(data.products);
      setEditing(null);
      setProductImageFile(null);
      setDraft({
        id: '',
        name: '',
        category: 'Clothing',
        description: '',
        price: '',
        image: '',
        badge: '',
      });
      setNotice('Product saved successfully.');
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Could not save product.');
    } finally {
      setSaving(false);
    }
  }
  function editProduct(p: Product) {
    setEditing(p);
    setProductImageFile(null);
    setDraft({
      id: p.id,
      name: p.name,
      category: p.category,
      description: p.description,
      price: String(p.price),
      image: p.image,
      badge: p.badge || '',
    });
  }
  async function saveVideo(e: React.FormEvent) {
    e.preventDefault();
    if (videoSaving) return;
    if (!videoFile && !videoDraft.videoUrl.trim()) { setNotice('Choose a video from your device or paste a video URL.'); return; }
    setVideoSaving(true);
    try {
      let payload: Record<string, string> = { ...videoDraft };
      if (videoFile) {
        if (videoFile.size > 3 * 1024 * 1024) throw new Error('Please choose a video under 3 MB. Compress longer clips before uploading.');
        const { data: uploaded } = await api.uploadFile<{ url: string; path: string }>('/api/admin/videos/upload', videoFile);
        payload = { ...payload, videoUrl: uploaded.url };
      }
      await api.post('/api/admin/videos', payload);
      const { data } = await api.get('/api/storefront/videos');
      setVideos(data.videos || []);
      await refreshAdmin();
      setVideoDraft({ title: '', caption: '', videoUrl: '', coverUrl: '' });
      setVideoFile(null);
      setNotice('Your video is now in the style feed.');
    } catch (e) { setNotice(e instanceof Error ? e.message : 'Could not publish video.'); }
    finally { setVideoSaving(false); }
  }
  async function updateOrder(id: string, status: string) {
    try {
      await api.patch('/api/admin/orders/' + id, { status });
      await refreshAdmin();
      setNotice('Order status updated.');
    } catch {
      setNotice('Could not update this order.');
    }
  }

  return (
    <div className="site-shell" data-theme={theme}>
      <div className="announcement">
        <Sparkles size={13} /> A LITTLE EXTRA, EVERY DAY <span>✦</span> STYLE
        THAT SPEAKS FOR YOU
      </div>
      <header className="header">
        <button
          className="mobile-menu"
          onClick={() => setMobileMenu(!mobileMenu)}
          aria-label="Toggle menu"
        >
          {mobileMenu ? <X /> : <Menu />}
        </button>
        <button className="wordmark" onClick={() => navigate('home')} aria-label="Extra Fashion home"><span className="wordmark-main">EXTRA</span><span className="wordmark-sub">F A S H I O N</span></button>
        <nav className={mobileMenu ? 'nav open' : 'nav'}>
          <button
            onClick={() => {
              setCategory('All pieces');
              navigate('shop');
            }}
          >
            Shop all
          </button>
          {categories.slice(1).map(c => (
            <button
              key={c}
              onClick={() => {
                setCategory(c);
                navigate('shop');
              }}
            >
              {c}
            </button>
          ))}
          <button onClick={() => navigate('videos')}>Style videos</button>
          <button onClick={() => navigate('story')}>Our story</button>
        </nav>
        <div className="header-actions">
          <button className="icon-button theme-toggle" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={'Switch to ' + (theme === 'dark' ? 'light' : 'dark') + ' mode'}>{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>
          <button
            className="icon-button search-toggle"
            onClick={() => navigate('shop')}
            aria-label="Search"
          >
            <Search />
          </button>
          <button className="bag-button" onClick={() => navigate('bag')}>
            <ShoppingBag size={17} /> <span>Bag</span>
            <b>{cartCount}</b>
          </button>
        </div>
      </header>

      {notice && (
        <div className="notice" role="status">
          {notice}
          <button onClick={() => setNotice('')} aria-label="Dismiss">
            <X size={14} />
          </button>
        </div>
      )}

      {loginOpen && (
        <div
          className="auth-backdrop"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setLoginOpen(false);
          }}
          role="presentation"
        >
          <section
            className="auth-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-sign-in-title"
          >
            <button
              className="auth-close"
              onClick={() => setLoginOpen(false)}
              aria-label="Close admin sign-in"
            >
              <X size={18} />
            </button>
            <p className="eyebrow">EXTRA FASHION — PRIVATE</p>
            <h2 id="admin-sign-in-title">Admin sign in</h2>
            <form onSubmit={signInAdmin}>
              <label>
                Email
                <input
                  type="email"
                  autoComplete="username"
                  value={loginEmail}
                  onChange={event => setLoginEmail(event.target.value)}
                  required
                />
              </label>
              <label>
                Password
                <input
                  type="password"
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={event => setLoginPassword(event.target.value)}
                  required
                />
              </label>
              <button
                className="button button-dark"
                type="submit"
                disabled={loginSaving}
              >
                {loginSaving ? 'Signing in…' : 'Sign in'}
              </button>
            </form>
            <p className="admin-footnote">
              Admin accounts are created by the shop owner.
            </p>
          </section>
        </div>
      )}

      {view === 'home' && (
        <main>
          <section className="hero">
            <div className="hero-copy">
              <p className="eyebrow">
                <span /> THE EXTRA EDIT — UTawala, NAIROBI
              </p>
              <h1>
                Dress like
                <br />
                you mean <em>it.</em>
              </h1>
              <p className="hero-description">
                The finishing touches. The feel-good finds. The pieces that make
                an outfit yours.
              </p>
              <button
                className="button button-dark"
                onClick={() => {
                  setCategory('All pieces');
                  navigate('shop');
                }}
              >
                Explore the collection <ArrowUpRight size={17} />
              </button>
              <div className="hero-note">
                <span>✳</span> A little extra looks good on you.
              </div>
            </div>
            <div className="hero-art">
              <img
                src="https://images.unsplash.com/photo-1483985988355-763728e1935b?w=1300&auto=format&fit=crop&q=90"
                alt="Friends enjoying a fashion shopping day"
              />
              <div className="hero-sticker">
                <b>
                  YOUR
                  <br />
                  STYLE
                  <br />
                  YOUR RULES
                </b>
                <span>✳</span>
              </div>
              <div className="hero-caption">
                Find your
                <br />
                <em>something.</em>
              </div>
            </div>
          </section>
          <section className="benefits">
            <div>
              <span>✦</span> Curated style finds
            </div>
            <div>
              <span>♡</span> Pieces for every moment
            </div>
            <div>
              <span>✧</span> Shop in Utawala, Kenya
            </div>
          </section>
          <section className="shop-section">
            <div className="section-heading">
              <div>
                <p className="eyebrow">THE GOOD STUFF</p>
                <h2>
                  Find your new <em>favourite.</em>
                </h2>
              </div>
              <p className="section-aside">
                Clothes, bags, shoes &<br />
                scents worth stepping out for.
              </p>
            </div>
            <div className="category-tiles">
              {[
                {
                  name: 'Clothing',
                  image:
                    'https://images.unsplash.com/photo-1483985988355-763728e1935b?w=800&auto=format&fit=crop&q=85',
                },
                {
                  name: 'Bags',
                  image:
                    'https://images.unsplash.com/photo-1584917865442-de89df76afd3?w=800&auto=format&fit=crop&q=85',
                },
                {
                  name: 'Shoes',
                  image:
                    'https://images.unsplash.com/photo-1543163521-1bf539c55dd2?w=800&auto=format&fit=crop&q=85',
                },
                {
                  name: 'Perfumes',
                  image:
                    'https://images.unsplash.com/photo-1541643600914-78b084683601?w=800&auto=format&fit=crop&q=85',
                },
              ].map(c => (
                <button
                  className="category-tile"
                  key={c.name}
                  onClick={() => {
                    setCategory(c.name);
                    navigate('shop');
                  }}
                >
                  <img src={c.image} alt="" />
                  <span>
                    {c.name}
                    <ArrowUpRight size={16} />
                  </span>
                </button>
              ))}
            </div>
          </section>
          <section className="video-teaser"><div><p className="eyebrow">THE EXTRA SCROLL</p><h2>See it. Love it. <em>Wear it.</em></h2><p>Quick style clips, new arrivals and outfit inspiration.</p></div><button className="button button-dark" onClick={() => navigate('videos')}>Watch style videos <Clapperboard size={16} /></button></section>
          <ProductGrid
            products={products.slice(0, 4)}
            onSelect={p => {
              setSelected(p);
              navigate('product');
            }}
            onAdd={addToBag}
          />
          <section className="editorial">
            <div className="editorial-image">
              <img
                src="https://images.unsplash.com/photo-1529139574466-a303027c1d8b?w=1100&auto=format&fit=crop&q=90"
                alt="Fashion editorial"
              />
            </div>
            <div className="editorial-copy">
              <p className="eyebrow">A NOTE FROM EXTRA FASHION</p>
              <h2>
                Style is how
                <br />
                you show up.
                <br />
                <em>Make it yours.</em>
              </h2>
              <p>
                We believe getting dressed should feel like the best part of
                your day. Discover pieces that bring a little confidence, colour
                and character to every look.
              </p>
              <button className="text-link" onClick={() => navigate('story')}>
                A little about us <ArrowUpRight size={16} />
              </button>
            </div>
          </section>
          <section className="newsletter">
            <p className="eyebrow">THE EXTRA EDIT</p>
            <h2>
              Good finds. Great <em>feeling.</em>
            </h2>
            <p>
              Follow along for new arrivals, fresh looks and a little
              inspiration.
            </p>
            <a
              href="https://wa.me/254799294161"
              target="_blank"
              rel="noreferrer"
              className="button button-light"
            >
              Say hello on WhatsApp <ArrowUpRight size={16} />
            </a>
          </section>
        </main>
      )}

      {view === 'shop' && (
        <main className="page shop-page">
          <div className="page-heading">
            <p className="eyebrow">THE COLLECTION</p>
            <h1>
              Shop <em>all pieces.</em>
            </h1>
            <p>Find the pieces that feel like you.</p>
          </div>
          <div className="shop-controls">
            <div className="filters">
              {categories.map(c => (
                <button
                  className={category === c ? 'filter active' : 'filter'}
                  key={c}
                  onClick={() => setCategory(c)}
                >
                  {c}
                </button>
              ))}
            </div>
            <label className="search-field">
              <Search size={16} />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search the collection"
              />
            </label>
          </div>
          <p className="result-count">
            {visibleProducts.length} pieces to discover
          </p>
          <ProductGrid
            products={visibleProducts}
            onSelect={p => {
              setSelected(p);
              navigate('product');
            }}
            onAdd={addToBag}
          />
        </main>
      )}

      {view === 'videos' && (<main className="page videos-page"><div className="page-heading"><p className="eyebrow">THE EXTRA SCROLL</p><h1>Style in <em>motion.</em></h1><p>Short looks, fresh finds and little details worth a closer look.</p></div><div className="video-feed">{videos.length ? videos.map(v => <article className="video-card" key={v.id}><div className="video-frame">{v.videoUrl.match(/\.(mp4|webm|ogg)(\?|$)/i) ? <video src={v.videoUrl} poster={v.coverUrl || undefined} controls playsInline preload="metadata" /> : <iframe src={v.videoUrl} title={v.title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen />}</div><div className="video-meta"><b>{v.title}</b><p>{v.caption}</p><a href={'https://wa.me/' + whatsapp + '?text=' + encodeURIComponent('Hello Extra Fashion, I saw ' + v.title + ' in your video catalogue. Please share details and price.')} target="_blank" rel="noreferrer">Ask about this look ↗</a></div></article>) : <div className="empty-bag"><Clapperboard size={34}/><h2>Fresh clips coming soon.</h2><p>Our latest looks and product videos will appear here.</p><a className="button button-dark" href={'https://wa.me/' + whatsapp} target="_blank" rel="noreferrer">Ask us what's new</a></div>}</div></main>)}

      {view === 'product' && selected && (
        <main className="page product-page">
          <button className="back-link" onClick={() => navigate('shop')}>
            <ArrowLeft size={15} /> Back to shop
          </button>
          <div className="product-detail">
            <div className="detail-image">
              <img src={selected.image} alt={selected.name} />
            </div>
            <div className="detail-copy">
              <p className="eyebrow">
                {selected.category.toUpperCase()} — EXTRA FASHION
              </p>
              <h1>{selected.name}</h1>
              <p className="detail-price">{money(selected.price)}</p>
              <p>{selected.description}</p>
              <p className="detail-note">
                A lovely find from Extra Fashion, Utawala.
              </p>
              <button
                className="button button-dark"
                onClick={() => addToBag(selected)}
              >
                Add to bag <ShoppingBag size={17} />
              </button>
              <div className="detail-service">
                <span>
                  <Package size={17} /> Collection in Utawala
                </span>
                <span>
                  <ShieldCheck size={17} /> Order confirmation by WhatsApp
                </span>
              </div>
            </div>
          </div>
        </main>
      )}

      {view === 'bag' && (
        <main className="page bag-page">
          <div className="page-heading">
            <p className="eyebrow">YOUR PICKS</p>
            <h1>
              Your <em>shopping bag.</em>
            </h1>
          </div>
          {!cartProducts.length ? (
            <div className="empty-bag">
              <ShoppingBag size={36} />
              <h2>Your bag is waiting.</h2>
              <p>Find something that makes you feel extra.</p>
              <button
                className="button button-dark"
                onClick={() => navigate('shop')}
              >
                Explore the shop
              </button>
            </div>
          ) : (
            <div className="bag-layout">
              <div className="bag-lines">
                {cartProducts.map(({ id, quantity, product }) => (
                  <div className="bag-line" key={id}>
                    <img src={product.image} alt={product.name} />
                    <div className="bag-line-copy">
                      <p className="eyebrow">{product.category}</p>
                      <h3>{product.name}</h3>
                      <strong>{money(product.price)}</strong>
                      <div className="quantity">
                        <button
                          onClick={() => changeQuantity(id, -1)}
                          aria-label="Decrease quantity"
                        >
                          <Minus size={13} />
                        </button>
                        <span>{quantity}</span>
                        <button
                          onClick={() => changeQuantity(id, 1)}
                          aria-label="Increase quantity"
                        >
                          <Plus size={13} />
                        </button>
                      </div>
                    </div>
                    <button
                      className="remove"
                      onClick={() =>
                        setCart(old => old.filter(x => x.id !== id))
                      }
                      aria-label="Remove item"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
              <aside className="bag-summary">
                <p className="eyebrow">A LITTLE CHECK-IN</p>
                <h2>Order summary</h2>
                <div className="summary-row">
                  <span>{cartCount} items</span>
                  <strong>{money(cartTotal)}</strong>
                </div>
                <div className="summary-row total">
                  <span>Subtotal</span>
                  <strong>{money(cartTotal)}</strong>
                </div>
                <p>
                  Delivery or collection arrangements will be confirmed with
                  you.
                </p>
                <button
                  className="button button-dark full"
                  onClick={() => {
                    setConfirmation(null);
                    navigate('checkout');
                  }}
                >
                  Continue to checkout <ArrowUpRight size={16} />
                </button>
                <button className="text-link" onClick={() => navigate('shop')}>
                  Continue shopping
                </button>
              </aside>
            </div>
          )}
        </main>
      )}

      {view === 'checkout' && (
        <main className="page checkout-page">
          <button className="back-link" onClick={() => navigate('bag')}>
            <ArrowLeft size={15} /> Back to your bag
          </button>
          <div className="page-heading">
            <p className="eyebrow">ALMOST YOURS</p>
            <h1>
              Delivery <em>details.</em>
            </h1>
            <p>Tell us where to reach you and we'll confirm your order.</p>
          </div>
          {confirmation ? (
            <div className="success-panel">
              <div className="success-mark">
                <Check />
              </div>
              <p className="eyebrow">ORDER RECEIVED</p>
              <h2>Thank you, {customer.name.split(' ')[0]}.</h2>
              <p>
                Your order <strong>{confirmation.orderNumber}</strong> has been
                received. We'll contact you to confirm availability, delivery
                and payment.
              </p>
              <h3>{money(confirmation.total)}</h3>
              <a
                className="button button-dark"
                href={
                  'https://wa.me/' +
                  whatsapp +
                  '?text=' +
                  encodeURIComponent(
                    'Hello Extra Fashion, I just placed order ' +
                      confirmation.orderNumber +
                      '. Please confirm the order and payment details.'
                  )
                }
                target="_blank"
                rel="noreferrer"
              >
                Continue on WhatsApp <ArrowUpRight size={16} />
              </a>
              <button
                className="text-link"
                onClick={() => {
                  setConfirmation(null);
                  navigate('home');
                }}
              >
                Back to the shop
              </button>
            </div>
          ) : (
            <div className="checkout-layout">
              <form className="checkout-form" onSubmit={submitOrder}>
                <label>
                  Full name
                  <input
                    required
                    value={customer.name}
                    onChange={e =>
                      setCustomer({ ...customer, name: e.target.value })
                    }
                    placeholder="Your name"
                  />
                </label>
                <div className="form-row">
                  <label>
                    Phone number
                    <input
                      required
                      type="tel"
                      value={customer.phone}
                      onChange={e =>
                        setCustomer({ ...customer, phone: e.target.value })
                      }
                      placeholder="07XX XXX XXX"
                    />
                  </label>
                  <label>
                    Email (optional)
                    <input
                      type="email"
                      value={customer.email}
                      onChange={e =>
                        setCustomer({ ...customer, email: e.target.value })
                      }
                      placeholder="you@example.com"
                    />
                  </label>
                </div>
                <label>
                  Delivery or collection location
                  <input
                    required
                    value={customer.location}
                    onChange={e =>
                      setCustomer({ ...customer, location: e.target.value })
                    }
                    placeholder="Estate, landmark or collection point"
                  />
                </label>
                <label>
                  Anything we should know?{' '}
                  <span className="optional">(optional)</span>
                  <textarea
                    rows={3}
                    value={customer.notes}
                    onChange={e =>
                      setCustomer({ ...customer, notes: e.target.value })
                    }
                    placeholder="Size, colour or delivery notes"
                  />
                </label>
                <div className="checkout-total">
                  <span>Order total</span>
                  <strong>{money(cartTotal)}</strong>
                </div>
                <p className="payment-note">
                  No payment is taken on this page. Extra Fashion will contact
                  you to confirm stock, delivery and M-Pesa or other payment
                  arrangements.
                </p>
                <button
                  className="button button-dark full"
                  disabled={placing || !cart.length}
                >
                  {placing ? 'Sending your order…' : 'Place my order'}{' '}
                  <ArrowUpRight size={16} />
                </button>
              </form>
              <aside className="checkout-side">
                <p className="eyebrow">YOUR LITTLE EDIT</p>
                {cartProducts.map(({ id, quantity, product }) => (
                  <div className="mini-line" key={id}>
                    <img src={product.image} alt="" />
                    <div>
                      <strong>{product.name}</strong>
                      <span>Qty {quantity}</span>
                    </div>
                    <b>{money(product.price * quantity)}</b>
                  </div>
                ))}
                <div className="summary-row total">
                  <span>Total</span>
                  <strong>{money(cartTotal)}</strong>
                </div>
              </aside>
            </div>
          )}
        </main>
      )}

      {view === 'story' && (
        <main className="page story-page">
          <div className="story-hero">
            <p className="eyebrow">OUR LITTLE CORNER OF STYLE</p>
            <h1>
              More than a look.
              <br />
              <em>A feeling.</em>
            </h1>
            <p>
              Extra Fashion is your Utawala destination for clothes, bags, shoes
              and perfumes that help you show up with confidence. We love the
              finishing touches, the everyday essentials and the pieces that
              make an outfit yours.
            </p>
            <a href="https://wa.me/254799294161" className="button button-dark">
              Come say hello <ArrowUpRight size={16} />
            </a>
          </div>
          <div className="contact-strip">
            <div>
              <MapPin />
              <span>
                <b>Find us</b>Utawala Opposite Ap camp
              </span>
            </div>
            <div>
              <Phone />
              <span>
                <b>Call us</b>0799294161
              </span>
            </div>
          </div>
        </main>
      )}

      {view === 'admin' && admin && adminData && (
        <main className="page admin-page">
          <div className="admin-heading">
            <div>
              <p className="eyebrow">EXTRA FASHION — PRIVATE</p>
              <h1>
                Shop <em>dashboard.</em>
              </h1>
              <p>
                Signed in as {user?.email || 'shop administrator'}
              </p>
            </div>
            <button
              className="button button-outline"
              onClick={() => void signOutAdmin()}
            >
              <LogOut size={15} /> Sign out
            </button>
          </div>
          <div className="admin-stats">
            <div>
              <span>Active products</span>
              <b>{adminData.productCount}</b>
            </div>
            <div>
              <span>Orders received</span>
              <b>{adminData.orderCount}</b>
            </div>
            <div>
              <span>Payments recorded</span>
              <b>{money(adminData.revenue)}</b>
            </div>
          </div>
          <section className="admin-section">
            <div className="admin-section-head">
              <div>
                <p className="eyebrow">YOUR CATALOGUE</p>
                <h2>Products</h2>
              </div>
              <button
                className="button button-dark"
                onClick={() => {
                  setEditing(null);
                  setDraft({
                    id: '',
                    name: '',
                    category: 'Clothing',
                    description: '',
                    price: '',
                    image: '',
                    badge: '',
                  });
                }}
              >
                <Plus size={16} /> Add product
              </button>
            </div>
            <form className="product-editor" onSubmit={saveProduct}>
              <h3>{editing ? 'Edit product' : 'Add a new product'}</h3>
              <div className="form-row">
                <label>
                  Product ID
                  <input
                    required
                    disabled={!!editing}
                    value={draft.id}
                    onChange={e =>
                      setDraft({
                        ...draft,
                        id: e.target.value.toLowerCase().replace(/\s+/g, '-'),
                      })
                    }
                    placeholder="e.g. black-handbag"
                  />
                </label>
                <label>
                  Product name
                  <input
                    required
                    value={draft.name}
                    onChange={e => setDraft({ ...draft, name: e.target.value })}
                  />
                </label>
              </div>
              <div className="form-row">
                <label>
                  Category
                  <select
                    value={draft.category}
                    onChange={e =>
                      setDraft({ ...draft, category: e.target.value })
                    }
                  >
                    {categories.slice(1).map(c => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Price (KSh)
                  <input
                    required
                    type="number"
                    min="0"
                    value={draft.price}
                    onChange={e =>
                      setDraft({ ...draft, price: e.target.value })
                    }
                  />
                </label>
              </div>
              <label>
                Description
                <textarea
                  rows={2}
                  value={draft.description}
                  onChange={e =>
                    setDraft({ ...draft, description: e.target.value })
                  }
                />
              </label>
              <label className="upload-field">
                Upload product photo from your phone or computer
                <input className="file-input" type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={e => setProductImageFile(e.target.files?.[0] || null)} />
                <span className="upload-help">{productImageFile ? 'Selected: ' + productImageFile.name + ' (' + (productImageFile.size / 1024 / 1024).toFixed(1) + ' MB)' : 'Tap to choose a JPG, PNG, WebP or AVIF image · up to 4 MB'}</span>
              </label>
              <label>
                Or paste an image URL
                <input
                  value={draft.image}
                  onChange={e => setDraft({ ...draft, image: e.target.value })}
                  placeholder="https://…"
                />
              </label>
              <label>
                Small badge (optional)
                <input
                  value={draft.badge}
                  onChange={e => setDraft({ ...draft, badge: e.target.value })}
                />
              </label>
              <div className="editor-actions">
                <button className="button button-dark" disabled={saving}>
                  {saving
                    ? 'Saving…'
                    : editing
                      ? 'Save changes'
                      : 'Create product'}
                </button>
                {editing && (
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => setEditing(null)}
                  >
                    Cancel edit
                  </button>
                )}
              </div>
            </form>
            <div className="admin-product-list">
              {adminData.products.map(p => (
                <div className="admin-product" key={p.id}>
                  <img src={p.image} alt="" />
                  <div>
                    <b>{p.name}</b>
                    <span>
                      {p.category} · {money(p.price)}
                    </span>
                    <small>
                      {p.active === false
                        ? 'Hidden from shop'
                        : 'Visible in shop'}
                    </small>
                  </div>
                  <button
                    className="icon-button"
                    onClick={() => editProduct(p)}
                    aria-label={'Edit ' + p.name}
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    className="icon-button"
                    onClick={async () => {
                      await api.put('/api/admin/products/' + p.id, {
                        active: p.active === false,
                      });
                      await refreshAdmin();
                      const { data } = await api.get('/api/storefront/catalog');
                      setProducts(data.products);
                    }}
                    aria-label={
                      p.active === false ? 'Show product' : 'Hide product'
                    }
                  >
                    {p.active === false ? (
                      <Eye size={16} />
                    ) : (
                      <EyeOff size={16} />
                    )}
                  </button>
                </div>
              ))}
            </div>
          </section>
          <section className="admin-section"><div className="admin-section-head"><div><p className="eyebrow">SHORT-FORM CONTENT</p><h2>Style video catalogue</h2></div></div><form className="product-editor" onSubmit={saveVideo}><h3>Publish a short video</h3><label>Video title<input required value={videoDraft.title} onChange={e => setVideoDraft({ ...videoDraft, title: e.target.value })} placeholder="e.g. 3 ways to style this bag" /></label><label>Caption<input value={videoDraft.caption} onChange={e => setVideoDraft({ ...videoDraft, caption: e.target.value })} placeholder="Describe the look or offer" /></label><label className="upload-field">Upload video from your phone or computer<input className="file-input" type="file" accept="video/mp4,video/webm,video/quicktime,video/*" onChange={e => setVideoFile(e.target.files?.[0] || null)} /><span className="upload-help">{videoFile ? 'Selected: ' + videoFile.name + ' (' + (videoFile.size / 1024 / 1024).toFixed(1) + ' MB)' : 'Tap to choose a video · MP4, WebM or MOV · up to 3 MB'}</span></label><p className="admin-footnote">Short vertical clips (9:16) work best. For direct uploads, keep clips under 3 MB for a smooth phone upload.</p><div className="video-url-divider">OR USE A HOSTED VIDEO LINK</div><label>Video URL<input type="url" value={videoDraft.videoUrl} onChange={e => setVideoDraft({ ...videoDraft, videoUrl: e.target.value })} placeholder="MP4/WebM URL or YouTube/Vimeo embed link" /></label><label>Cover image URL (optional)<input type="url" value={videoDraft.coverUrl} onChange={e => setVideoDraft({ ...videoDraft, coverUrl: e.target.value })} placeholder="https://…" /></label><div className="editor-actions"><button className="button button-dark" disabled={videoSaving}>{videoSaving ? 'Uploading & publishing…' : 'Publish video'}</button></div></form><div className="admin-product-list">{(adminData.videos || []).map(v => <div className="admin-product" key={v.id}><div className="video-admin-icon"><Clapperboard size={20}/></div><div><b>{v.title}</b><span>{v.caption}</span><small>{v.active ? 'Published in style feed' : 'Hidden'}</small></div></div>)}</div></section>
          <section className="admin-section">
            <div className="admin-section-head">
              <div>
                <p className="eyebrow">CUSTOMER ACTIVITY</p>
                <h2>Orders</h2>
              </div>
            </div>
            {adminData.orders.length === 0 ? (
              <p className="empty-admin">
                No customer orders yet. New orders will appear here.
              </p>
            ) : (
              <div className="orders-list">
                {adminData.orders.map(o => (
                  <article className="order-card" key={o.id}>
                    <div className="order-top">
                      <div>
                        <b>{o.orderNumber}</b>
                        <span>{new Date(o.createdAt).toLocaleString()}</span>
                      </div>
                      <strong>{money(o.total)}</strong>
                    </div>
                    <p>
                      {o.customer.name} · {o.customer.phone}
                    </p>
                    <p>{o.customer.location}</p>
                    <div className="order-items">
                      {o.items
                        .map(i => i.name + ' × ' + i.quantity)
                        .join(' · ')}
                    </div>
                    <div className="order-bottom">
                      <span>{o.paymentStatus}</span>
                      <select
                        value={o.status}
                        onChange={e => updateOrder(o.id, e.target.value)}
                      >
                        {[
                          'New order',
                          'Confirmed',
                          'Preparing',
                          'Ready for collection',
                          'Dispatched',
                          'Completed',
                          'Cancelled',
                        ].map(s => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
          <p className="admin-footnote">
            Payments are only marked paid after the shop verifies receipt. This
            dashboard does not collect card or M-Pesa credentials.
          </p>
        </main>
      )}

      <footer className="footer">
        <div className="footer-top">
          <div>
            <button className="wordmark footer-mark" onClick={() => navigate('home')}><span className="wordmark-main">EXTRA</span><span className="wordmark-sub">F A S H I O N</span></button>
            <p>A little extra looks good on you.</p>
            <img className="brand-logo footer-logo" src="/resources/extra-fashion-logo.webp" alt="Extra Fashion logo" />
          </div>
          <div>
            <b>Explore</b>
            <button onClick={() => navigate('shop')}>Shop all</button>
            <button onClick={() => navigate('videos')}>Style videos</button>
          <button onClick={() => navigate('story')}>Our story</button>
            <button onClick={openAdmin}>Admin login</button>
          </div>
          <div>
            <b>Visit us</b>
            <span>Utawala Opposite Ap camp</span>
            <a href="tel:0799294161">0799294161</a>
            <a
              href="https://wa.me/254799294161"
              target="_blank"
              rel="noreferrer"
            >
              WhatsApp us
            </a>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} Extra Fashion</span>
          <span>Made for your everyday extra.</span>
        </div>
      </footer>
      <a
        className="whatsapp-float"
        href="https://wa.me/254799294161"
        target="_blank"
        rel="noreferrer"
        aria-label="Chat with Extra Fashion on WhatsApp"
      >
        WhatsApp ↗
      </a>
    </div>
  );
}

function ProductGrid({
  products,
  onSelect,
  onAdd,
}: {
  products: Product[];
  onSelect: (p: Product) => void;
  onAdd: (p: Product) => void;
}) {
  return (
    <div className="product-grid">
      {products.length ? (
        products.map(p => (
          <article className="product-card" key={p.id}>
            <button className="product-image" onClick={() => onSelect(p)}>
              <img src={p.image} alt={p.name} />
              {p.badge && <span className="product-badge">{p.badge}</span>}
            </button>
            <div className="product-info">
              <p className="product-category">{p.category}</p>
              <button className="product-name" onClick={() => onSelect(p)}>
                {p.name}
              </button>
              <p className="product-description">{p.description}</p>
              <div className="product-buy">
                <strong>{money(p.price)}</strong>
                <button
                  onClick={() => onAdd(p)}
                  aria-label={'Add ' + p.name + ' to bag'}
                >
                  <Plus size={17} />
                </button>
              </div>
            </div>
          </article>
        ))
      ) : (
        <div className="empty-bag">
          <h2>No pieces found.</h2>
          <p>Try another category or search.</p>
        </div>
      )}
    </div>
  );
}
export default App;
