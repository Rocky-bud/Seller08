import { Router } from 'express';
import dotenv from 'dotenv';
dotenv.config();

const router = Router();

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY;

const BASE_HEADERS = {
  apikey: SUPABASE_KEY,
  Authorization: `Bearer ${SUPABASE_KEY}`,
  'Content-Type': 'application/json',
};

async function supaFetch(path) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: BASE_HEADERS });
  const text = await res.text();
  if (!res.ok) throw new Error(`Supabase error (${res.status}): ${text}`);
  return text ? JSON.parse(text) : null;
}

// ── GET /api/storefront/:shopId ──────────────────────────────────────────
// PUBLIC endpoint consumed by the centralized Telegram WebApp (Mini App).
// Multi-tenant: the :shopId path segment (built by the bot as
// /store?shop_id=XYZ) scopes the response to exactly ONE merchant. Only safe,
// customer-facing fields are returned — never tokens, card numbers or prompts.
router.get('/:shopId', async (req, res) => {
  const shopId = (req.params.shopId || '').trim();
  if (!shopId) {
    return res.status(400).json({ success: false, error: 'شناسهٔ فروشگاه الزامی است' });
  }
  try {
    const shopRows = await supaFetch(
      `shops?id=eq.${encodeURIComponent(shopId)}&select=id,name,is_active&limit=1`
    );
    const shop = Array.isArray(shopRows) ? shopRows[0] : null;
    if (!shop) {
      return res.status(404).json({ success: false, error: 'فروشگاه پیدا نشد' });
    }
    if (shop.is_active === false) {
      return res.status(403).json({ success: false, error: 'این فروشگاه غیرفعال است' });
    }

    const products = await supaFetch(
      `products?shop_id=eq.${encodeURIComponent(shopId)}` +
        `&select=id,name,price,stock,description,image_url&order=created_at.asc`
    );

    res.set('Cache-Control', 'public, max-age=30');
    return res.json({
      success: true,
      data: {
        shop: { id: shop.id, name: shop.name },
        products: Array.isArray(products) ? products : [],
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
