import { useEffect, useState } from 'react';

// ────────────────────────────────────────────────────────────────────────────
// Centralized, multi-tenant Telegram WebApp storefront.
//
// A SINGLE React route (/store) serves EVERY merchant. The active shop is
// resolved dynamically at runtime, in priority order:
//   1. ?shop_id= (or ?shopId=) query parameter — the bot builds the URL as
//      https://<host>/store?shop_id=XYZ.
//   2. Telegram WebApp start_param (t.me deep-link / startapp).
// It then fetches ONLY that shop's branding + products from the public
// /api/storefront/:shopId endpoint and renders them with the Telegram theme.
// ────────────────────────────────────────────────────────────────────────────

const tg = typeof window !== 'undefined' ? window.Telegram?.WebApp : undefined;

function resolveShopId() {
  if (typeof window === 'undefined') return '';
  const qs = new URLSearchParams(window.location.search);
  const fromQuery = qs.get('shop_id') || qs.get('shopId') || qs.get('shop');
  if (fromQuery) return fromQuery.trim();
  const startParam = tg?.initDataUnsafe?.start_param;
  if (startParam) return String(startParam).trim();
  return '';
}

function toman(n) {
  return Number(n || 0).toLocaleString('fa-IR') + ' تومان';
}

export default function Storefront() {
  const [shopId] = useState(resolveShopId);
  const [state, setState] = useState({ loading: true, error: '', shop: null, products: [] });

  // Telegram WebApp shell: theme sync, expand to full height, ready handshake.
  useEffect(() => {
    if (!tg) return;
    try {
      tg.ready();
      tg.expand();
    } catch (_) { /* opened as a normal web page — degrade gracefully */ }
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!shopId) {
      setState({ loading: false, error: 'شناسهٔ فروشگاه پیدا نشد. لطفاً از طریق دکمهٔ ربات وارد شوید.', shop: null, products: [] });
      return;
    }
    (async () => {
      try {
        const res = await fetch(`/api/storefront/${encodeURIComponent(shopId)}`);
        const json = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok || !json.success) {
          setState({ loading: false, error: json.error || 'خطا در دریافت اطلاعات فروشگاه', shop: null, products: [] });
          return;
        }
        setState({ loading: false, error: '', shop: json.data.shop, products: json.data.products || [] });
      } catch (err) {
        if (!cancelled) setState({ loading: false, error: err.message || 'خطای شبکه', shop: null, products: [] });
      }
    })();
    return () => { cancelled = true; };
  }, [shopId]);

  // Telegram theme tokens with sensible light-mode fallbacks (outside Telegram).
  const tp = tg?.themeParams || {};
  const theme = {
    bg: tp.bg_color || '#ffffff',
    text: tp.text_color || '#0f172a',
    hint: tp.hint_color || '#64748b',
    card: tp.secondary_bg_color || '#f1f5f9',
  };

  const { loading, error, shop, products } = state;

  const S = {
    page: { minHeight: '100vh', background: theme.bg, color: theme.text, fontFamily: 'Vazirmatn, system-ui, sans-serif' },
    header: { padding: '16px', borderBottom: `1px solid ${theme.card}`, position: 'sticky', top: 0, background: theme.bg, zIndex: 10 },
    title: { margin: 0, fontSize: '1.25rem', fontWeight: 700 },
    subtitle: { margin: '4px 0 0', fontSize: '0.85rem', color: theme.hint },
    main: { padding: '12px 16px 32px' },
    center: { textAlign: 'center', marginTop: 48, color: theme.hint },
    bigEmoji: { fontSize: '2rem', margin: 0 },
    grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 12 },
    card: { background: theme.card, borderRadius: 14, overflow: 'hidden', display: 'flex', flexDirection: 'column' },
    img: { width: '100%', aspectRatio: '1 / 1', objectFit: 'cover' },
    imgPlaceholder: { width: '100%', aspectRatio: '1 / 1', display: 'grid', placeItems: 'center', fontSize: '2rem' },
    body: { padding: 10, display: 'flex', flexDirection: 'column', gap: 6, flex: 1 },
    name: { margin: 0, fontSize: '0.95rem', fontWeight: 600 },
    desc: { margin: 0, fontSize: '0.78rem', color: theme.hint, lineHeight: 1.5 },
    priceRow: { marginTop: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
    price: { fontWeight: 700, fontSize: '0.9rem' },
  };

  return (
    <div dir="rtl" style={S.page}>
      <header style={S.header}>
        <h1 style={S.title}>
          {'🛍️ '}{shop?.name || 'فروشگاه'}
        </h1>
        {shop?.name && <p style={S.subtitle}>به فروشگاه ما خوش آمدید</p>}
      </header>

      <main style={S.main}>
        {loading && <p style={S.center}>در حال بارگذاری محصولات…</p>}

        {!loading && error && (
          <div style={S.center}>
            <p style={S.bigEmoji}>⚠️</p>
            <p>{error}</p>
          </div>
        )}

        {!loading && !error && products.length === 0 && (
          <div style={S.center}>
            <p style={S.bigEmoji}>📦</p>
            <p>هنوز محصولی ثبت نشده است.</p>
          </div>
        )}

        {!loading && !error && products.length > 0 && (
          <div style={S.grid}>
            {products.map((item) => {
              const inStock = Number(item.stock) > 0;
              const stockStyle = { fontSize: '0.72rem', color: inStock ? '#16a34a' : '#dc2626' };
              return (
                <article key={item.id} style={S.card}>
                  {item.image_url ? (
                    <img src={item.image_url} alt={item.name} loading="lazy" style={S.img} />
                  ) : (
                    <div style={S.imgPlaceholder}>📦</div>
                  )}
                  <div style={S.body}>
                    <h3 style={S.name}>{item.name}</h3>
                    {item.description && <p style={S.desc}>{item.description}</p>}
                    <div style={S.priceRow}>
                      <span style={S.price}>{toman(item.price)}</span>
                      <span style={stockStyle}>
                        {inStock ? `موجود (${item.stock})` : 'ناموجود'}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
