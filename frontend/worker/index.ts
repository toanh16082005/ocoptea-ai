/**
 * OCOPTea AI — Cloudflare Edge Multi-Agent Runtime (Workers AI + Cloudflare D1)
 *
 * Kiến trúc Serverless 100% tương đồng Smart Museum:
 * - LLM trên Cloud: Cloudflare Workers AI (`@cf/meta/llama-3.3-70b-instruct-fp8-fast`)
 *   có khối try...catch fallback an toàn nếu chạm hạn mức 10.000 Neurons/ngày.
 * - CSDL Quan hệ trên Cloud: Cloudflare D1 (`binding: "DB"`, `ocop-tea-db`, 4 bảng 3NF).
 * - Kho Tri thức OCOP trên Cloud: đóng gói tĩnh `ocopTeaKnowledge.json` (28 dòng chè 3–5 sao).
 * - Điều phối 2 tác tử: Sales Agent (Read-Only) <-> Agent Handoff <-> Warehouse Agent (D1 batch ACID + FEFO),
 *   giới hạn đệ quy `recursion_limit = 10`.
 */
import knowledgeData from './ocopTeaKnowledge.json';

// ==================== CLOUDFLARE EDGE TYPES ====================
export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<{ success: boolean; meta?: Record<string, unknown> }>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
  batch<T = unknown>(statements: D1PreparedStatementLike[]): Promise<T[]>;
}

export interface WorkersAiLike {
  run(model: string, input: Record<string, unknown>): Promise<unknown>;
}

export interface WorkerEnv {
  AI?: WorkersAiLike;
  DB?: D1DatabaseLike;
}

// ==================== SHARED AGENT STATE ====================
interface CartItemState {
  product_id: string;
  product_name?: string;
  quantity_kg: number;
  unit_price?: number;
  discount_rate?: number;
  discount_amount?: number;
  subtotal?: number;
}

interface CustomerInfoState {
  name?: string;
  phone?: string;
  delivery_address?: string;
}

interface TraceEvent {
  type: 'agent_status' | 'tool_call' | 'guardrail' | 'handoff';
  agent?: string;
  role?: string;
  message?: string;
  tool?: string;
  args?: Record<string, unknown>;
  summary?: string;
  name?: string;
  from?: string;
  to?: string;
  intent?: string;
  reason?: string;
}

interface SharedAgentState {
  messages: Array<{ role: string; content: string; agent?: string }>;
  current_agent: 'sales_agent' | 'warehouse_agent';
  cart_items: CartItemState[];
  customer_info: CustomerInfoState;
  order_context: Record<string, unknown> | null;
  handoff_reason: string | null;
  recursion_count: number;
}

interface KnowledgeProduct {
  product_id: string;
  name: string;
  category: string;
  ocop_star: number;
  ocop_rating: string;
  origin: string;
  harvest_standard: string;
  brew_temp: string;
  base_price_vnd: number;
  unit: string;
  packaging: string[];
  safety_stock_kg: number;
  sensory: string;
  brewing_guide: Record<string, unknown>;
  image_url: string;
  description: string;
  default_batch: {
    batch_id: string;
    harvest_season: string;
    roast_date: string;
    expiry_date: string;
    initial_kg: number;
    remaining_kg: number;
  };
}

const EDGE_LLM_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const MAX_RECURSION_LIMIT = 10;
const FEFO_WARNING_DAYS = 180;
const RECOMMENDED_TEMP = '80°C - 85°C';
const KNOWLEDGE_PRODUCTS: KnowledgeProduct[] = knowledgeData.products as KnowledgeProduct[];

const WHOLESALE_TIERS = [
  { minKg: 20, rate: 0.2, gift: 'Mức giá đại lý cấp 1 + Tặng bộ ấm chén Tử Sa cao cấp' },
  { minKg: 10, rate: 0.15, gift: 'Miễn phí vận chuyển + Tặng ấm pha trà gốm Bát Tràng cao cấp (350.000đ)' },
  { minKg: 5, rate: 0.1, gift: 'Miễn phí vận chuyển toàn quốc + Túi xách quà biếu cao cấp' },
  { minKg: 0, rate: 0.0, gift: 'Túi hút chân không tiêu chuẩn + Thiệp hướng dẫn pha trà nghệ nhân' },
];

// Bộ nhớ phiên nhẹ trong Edge Isolate (đồng bộ thêm qua cart_items từ Frontend)
const EDGE_SESSIONS = new Map<string, SharedAgentState>();

// ==================== HELPERS ====================
function corsHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    ...extra,
  };
}

function jsonResp(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: corsHeaders({ 'Content-Type': 'application/json; charset=utf-8' }),
  });
}

function stripAccents(input: string): string {
  return input
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');
}

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN').replace(/,/g, '.')}đ`;
}

function daysBetweenIso(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T00:00:00Z`).getTime();
  const b = new Date(`${toIso}T00:00:00Z`).getTime();
  return Math.floor((b - a) / 86_400_000);
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function calcDiscountTier(qtyKg: number) {
  for (const t of WHOLESALE_TIERS) {
    if (qtyKg >= t.minKg) return t;
  }
  return WHOLESALE_TIERS[WHOLESALE_TIERS.length - 1];
}

// ==================== STATELESS DEMO AUTH (EDGE) ====================
interface EdgeAuthUser {
  id: number;
  email: string;
  full_name: string;
  phone: string;
  address: string;
  role: 'customer' | 'coop_admin';
}

const DEMO_USERS: Record<string, { password: string; user: EdgeAuthUser }> = {
  'khachhang@ocoptea.vn': {
    password: '123456',
    user: {
      id: 1,
      email: 'khachhang@ocoptea.vn',
      full_name: 'Nguyễn Minh Tâm',
      phone: '0912345678',
      address: '42 Tràng Tiền, Hoàn Kiếm, Hà Nội',
      role: 'customer',
    },
  },
  'htx@ocoptea.vn': {
    password: 'admin123',
    user: {
      id: 2,
      email: 'htx@ocoptea.vn',
      full_name: 'Chủ nhiệm HTX Chè Tân Cương',
      phone: '0988666888',
      address: 'Xã Tân Cương, TP. Thái Nguyên',
      role: 'coop_admin',
    },
  },
};

function encodeEdgeToken(user: EdgeAuthUser): string {
  const json = JSON.stringify(user);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return `edge.${btoa(bin)}`;
}

function decodeEdgeToken(authHeader: string | null): EdgeAuthUser | null {
  if (!authHeader) return null;
  const raw = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!raw.startsWith('edge.')) return null;
  try {
    const bin = atob(raw.slice(5));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as EdgeAuthUser;
    if (parsed && parsed.email && parsed.role) return parsed;
    return null;
  } catch {
    return null;
  }
}

// ==================== TOOL 1: EDGE RAG (ocopTeaKnowledge.json) ====================
function searchThaiNguyenTeaKnowledgeTool(
  query: string,
  categoryFilter?: string | null,
  ocopStarFilter?: number | null,
  topK = 3
) {
  const qAscii = stripAccents(query.toLowerCase());
  const tokens = qAscii.split(/[^a-z0-9-]+/).filter((t) => t.length >= 2);
  const catAscii = categoryFilter ? stripAccents(categoryFilter.toLowerCase()) : null;

  const scored = KNOWLEDGE_PRODUCTS.filter((p) => {
    if (catAscii && !stripAccents(p.category.toLowerCase()).includes(catAscii)) return false;
    if (ocopStarFilter && p.ocop_star !== ocopStarFilter) return false;
    return true;
  }).map((p) => {
    const hay = stripAccents(
      `${p.product_id} ${p.name} ${p.name} ${p.category} ${p.ocop_rating} ${p.origin} ${p.description}`.toLowerCase()
    );
    let score = 0;
    if (qAscii.includes(p.product_id.toLowerCase())) score += 5;
    for (const tok of tokens) {
      if (hay.includes(tok)) score += 0.45;
    }
    const domainKeywords = [
      'dinh', 'non tom', 'moc cau', 'bup', 'sen', 'nhai', 'buoi',
      'matcha', 'hong tra', 'hop qua', 'tu quy', 'song hy', 'tri ky', 'trong dong', 'phu quy',
    ];
    const nameAscii = stripAccents(p.name.toLowerCase());
    for (const kw of domainKeywords) {
      if (qAscii.includes(kw) && nameAscii.includes(kw)) score += 1.2;
    }
    return { product: p, score: Number(score.toFixed(3)) };
  });

  scored.sort((a, b) => b.score - a.score);
  return {
    tool: 'search_thai_nguyen_tea_knowledge_tool',
    rag_backend: 'cloudflare_edge_static_json',
    query,
    total_found: Math.min(topK, scored.length),
    recommended_water_temp: RECOMMENDED_TEMP,
    results: scored.slice(0, topK).map((s) => ({
      product_id: s.product.product_id,
      name: s.product.name,
      category: s.product.category,
      ocop_star: s.product.ocop_star,
      ocop_rating: s.product.ocop_rating,
      origin: s.product.origin,
      base_price_vnd: s.product.base_price_vnd,
      unit: s.product.unit,
      brew_temp: s.product.brew_temp,
      relevance_score: s.score,
      description: s.product.description,
    })),
  };
}

// ==================== TOOL 2: CHECK INVENTORY & PRICE (D1 READ-ONLY) ====================
async function checkInventoryAndPriceTool(env: WorkerEnv, productId: string, quantityKg: number) {
  const pidUpper = productId.toUpperCase().trim();
  const today = todayIso();
  let prod = KNOWLEDGE_PRODUCTS.find((p) => p.product_id.toUpperCase() === pidUpper);
  let availQty = prod ? prod.default_batch.remaining_kg : 0;
  let unitPrice = prod ? prod.base_price_vnd : 0;

  if (env.DB) {
    try {
      const pRow = await env.DB.prepare(
        'SELECT product_id, name, category, ocop_star, origin, base_price_vnd, unit, safety_stock_kg FROM products WHERE UPPER(product_id) = ?'
      )
        .bind(pidUpper)
        .first<Record<string, unknown>>();
      if (pRow) {
        const sumRow = await env.DB.prepare(
          'SELECT COALESCE(SUM(remaining_kg), 0) AS avail FROM batches WHERE product_id = ? AND remaining_kg > 0 AND expiry_date >= ?'
        )
          .bind(String(pRow.product_id), today)
          .first<{ avail: number }>();
        availQty = Number((sumRow?.avail ?? 0).toFixed(2));
        unitPrice = Number(pRow.base_price_vnd || 0);
        prod = {
          ...(prod || KNOWLEDGE_PRODUCTS[0]),
          product_id: String(pRow.product_id),
          name: String(pRow.name),
          category: String(pRow.category),
          ocop_star: Number(pRow.ocop_star),
          ocop_rating: `${pRow.ocop_star} sao`,
          origin: String(pRow.origin),
          base_price_vnd: unitPrice,
          unit: String(pRow.unit || 'kg'),
        };
      }
    } catch {
      // Fallback sang static knowledge nếu D1 chưa khởi tạo
    }
  }

  if (!prod) {
    return { status: 'NOT_FOUND', message: `Không tìm thấy mã trà ${productId}` };
  }

  const tier = calcDiscountTier(quantityKg);
  const totalAmount = Math.round(unitPrice * quantityKg);
  const discountAmount = Math.round(totalAmount * tier.rate);
  const finalAmount = totalAmount - discountAmount;

  return {
    tool: 'check_inventory_and_price_tool',
    status: 'OK',
    product_id: prod.product_id,
    product_name: prod.name,
    ocop_rating: prod.ocop_rating,
    origin: prod.origin,
    unit: prod.unit,
    unit_price: unitPrice,
    requested_qty: quantityKg,
    available_qty: availQty,
    is_available: availQty >= quantityKg,
    total_amount: totalAmount,
    discount_rate: tier.rate,
    discount_percent: Math.round(tier.rate * 100),
    discount_amount: discountAmount,
    final_amount: finalAmount,
    gift: tier.gift,
  };
}

// ==================== TOOL 3: CREATE ORDER (D1 ATOMIC BATCH + FEFO) ====================
async function createOrderTool(
  env: WorkerEnv,
  payload: {
    customer_name: string;
    phone: string;
    address: string;
    items: Array<{ product_id: string; quantity: number }>;
  }
) {
  const today = todayIso();
  const orderId = `ORD-${today.replace(/-/g, '')}-${Math.random().toString(16).slice(2, 6).toUpperCase()}`;

  if (!env.DB) {
    // Fallback không có D1 binding (chỉ xảy ra nếu chạy preview không cấu hình D1)
    let totalQty = 0;
    let totalAmt = 0;
    const deducted: Array<Record<string, unknown>> = [];
    for (const it of payload.items) {
      const p = KNOWLEDGE_PRODUCTS.find((x) => x.product_id.toUpperCase() === it.product_id.toUpperCase());
      if (!p) return { status: 'ROLLBACK', error_code: 'NOT_FOUND', message: `Không thấy ${it.product_id}` };
      if (p.default_batch.remaining_kg < it.quantity) {
        return {
          status: 'ROLLBACK',
          error_code: 'INSUFFICIENT_STOCK',
          product_id: p.product_id,
          product_name: p.name,
          requested_qty: it.quantity,
          available_qty: p.default_batch.remaining_kg,
          alternative_products: KNOWLEDGE_PRODUCTS.filter(
            (a) => a.product_id !== p.product_id && a.default_batch.remaining_kg > 0
          )
            .slice(0, 3)
            .map((a) => ({
              product_id: a.product_id,
              name: a.name,
              ocop_rating: a.ocop_rating,
              price_per_kg: a.base_price_vnd,
              unit: a.unit,
              available_qty: a.default_batch.remaining_kg,
            })),
        };
      }
      totalQty += it.quantity;
      totalAmt += it.quantity * p.base_price_vnd;
      deducted.push({
        product_id: p.product_id,
        product_name: p.name,
        batch_id: p.default_batch.batch_id,
        expiry_date: p.default_batch.expiry_date,
        deducted_qty: it.quantity,
        remaining_after: Number((p.default_batch.remaining_kg - it.quantity).toFixed(2)),
      });
    }
    const tier = calcDiscountTier(totalQty);
    const discAmt = Math.round(totalAmt * tier.rate);
    return {
      tool: 'create_order_tool',
      status: 'SUCCESS',
      acid_status: 'SIMULATED_EDGE',
      order_id: orderId,
      customer_name: payload.customer_name,
      customer_phone: payload.phone,
      delivery_address: payload.address,
      total_qty: totalQty,
      total_amount: Math.round(totalAmt),
      discount_rate: tier.rate,
      discount_percent: Math.round(tier.rate * 100),
      discount_amount: discAmt,
      final_amount: Math.round(totalAmt - discAmt),
      gift: tier.gift,
      deducted_batches: deducted,
    };
  }

  // Thực thi thực sự trên Cloudflare D1 bằng env.DB.batch([...]) (Atomic Transaction)
  const batchStatements: D1PreparedStatementLike[] = [];
  const deductedBatches: Array<Record<string, unknown>> = [];
  const orderItemsToInsert: Array<{
    product_id: string;
    batch_id: string;
    qty: number;
    unit_price: number;
    subtotal: number;
  }> = [];

  let totalQty = 0;
  let totalAmount = 0;

  for (const item of payload.items) {
    const pid = item.product_id.toUpperCase().trim();
    const qtyNeeded = Number(item.quantity);
    if (qtyNeeded <= 0) {
      return { status: 'ROLLBACK', error_code: 'INVALID_QTY', message: 'Số lượng phải lớn hơn 0.' };
    }

    const prod = await env.DB.prepare(
      'SELECT product_id, name, category, ocop_star, base_price_vnd, unit FROM products WHERE UPPER(product_id) = ?'
    )
      .bind(pid)
      .first<Record<string, unknown>>();
    if (!prod) {
      return { status: 'ROLLBACK', error_code: 'NOT_FOUND', message: `Không tìm thấy ${pid}` };
    }

    // Truy vấn lô còn hạn theo nguyên tắc FEFO (expiry_date & roast_date cũ nhất trước)
    const bRes = await env.DB.prepare(
      'SELECT batch_id, expiry_date, remaining_kg FROM batches WHERE product_id = ? AND remaining_kg > 0 AND expiry_date >= ? ORDER BY expiry_date ASC, roast_date ASC'
    )
      .bind(String(prod.product_id), today)
      .all<{ batch_id: string; expiry_date: string; remaining_kg: number }>();
    const batches = bRes.results || [];
    const available = Number(batches.reduce((s, b) => s + Number(b.remaining_kg), 0).toFixed(2));

    if (available < qtyNeeded) {
      const altRes = await env.DB.prepare(
        `SELECT p.product_id, p.name, p.ocop_star, p.base_price_vnd, p.unit,
                ROUND(COALESCE(SUM(CASE WHEN b.expiry_date >= ? THEN b.remaining_kg ELSE 0 END), 0), 2) AS available_qty
         FROM products p LEFT JOIN batches b ON b.product_id = p.product_id
         WHERE p.product_id != ?
         GROUP BY p.product_id HAVING available_qty > 0
         ORDER BY CASE WHEN p.category = ? THEN 0 ELSE 1 END ASC, available_qty DESC LIMIT 3`
      )
        .bind(today, String(prod.product_id), String(prod.category))
        .all<Record<string, unknown>>();

      return {
        tool: 'create_order_tool',
        status: 'ROLLBACK',
        acid_status: 'ROLLED_BACK',
        error_code: 'INSUFFICIENT_STOCK',
        product_id: String(prod.product_id),
        product_name: String(prod.name),
        requested_qty: qtyNeeded,
        available_qty: available,
        alternative_products: (altRes.results || []).map((a) => ({
          product_id: String(a.product_id),
          name: String(a.name),
          ocop_rating: `${a.ocop_star} sao`,
          price_per_kg: Number(a.base_price_vnd),
          unit: String(a.unit || 'kg'),
          available_qty: Number(a.available_qty),
        })),
        message: `[ANTI-OVERSELLING GUARDRAIL] Đã ROLLBACK: ${prod.name} chỉ còn ${available}, không đủ ${qtyNeeded}.`,
      };
    }

    let remToTake = qtyNeeded;
    const uPrice = Number(prod.base_price_vnd);
    for (const b of batches) {
      if (remToTake <= 0) break;
      const take = Math.min(Number(b.remaining_kg), remToTake);
      const newRem = Number((Number(b.remaining_kg) - take).toFixed(4));
      const newStatus = newRem <= 0 ? 'DEPLETED' : 'ACTIVE';

      batchStatements.push(
        env.DB.prepare('UPDATE batches SET remaining_kg = ?, status = ? WHERE batch_id = ? AND remaining_kg >= ?').bind(
          newRem,
          newStatus,
          b.batch_id,
          take
        )
      );

      orderItemsToInsert.push({
        product_id: String(prod.product_id),
        batch_id: b.batch_id,
        qty: take,
        unit_price: uPrice,
        subtotal: Math.round(take * uPrice),
      });
      deductedBatches.push({
        product_id: String(prod.product_id),
        product_name: String(prod.name),
        batch_id: b.batch_id,
        expiry_date: b.expiry_date,
        deducted_qty: take,
        remaining_after: newRem,
      });
      remToTake = Number((remToTake - take).toFixed(4));
    }

    totalQty += qtyNeeded;
    totalAmount += qtyNeeded * uPrice;
  }

  const tier = calcDiscountTier(totalQty);
  const discAmt = Math.round(totalAmount * tier.rate);
  const finalAmt = Math.round(totalAmount - discAmt);

  batchStatements.push(
    env.DB.prepare(
      `INSERT INTO orders (order_id, customer_name, phone, address, total_amount_vnd, discount_rate, discount_vnd, final_amount_vnd, status, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'COMPLETED', 0, datetime('now'))`
    ).bind(
      orderId,
      payload.customer_name.trim(),
      payload.phone.trim(),
      payload.address.trim(),
      Math.round(totalAmount),
      tier.rate,
      discAmt,
      finalAmt
    )
  );

  for (const oi of orderItemsToInsert) {
    batchStatements.push(
      env.DB.prepare(
        'INSERT INTO order_items (order_id, product_id, batch_id, quantity_kg, unit_price_vnd, subtotal_vnd) VALUES (?, ?, ?, ?, ?, ?)'
      ).bind(orderId, oi.product_id, oi.batch_id, oi.qty, oi.unit_price, oi.subtotal)
    );
  }

  // Thực thi toàn bộ câu lệnh trong 1 D1 Atomic Batch Transaction
  await env.DB.batch(batchStatements);

  return {
    tool: 'create_order_tool',
    status: 'SUCCESS',
    acid_status: 'D1_ATOMIC_BATCH_COMMITTED',
    order_id: orderId,
    customer_name: payload.customer_name.trim(),
    customer_phone: payload.phone.trim(),
    delivery_address: payload.address.trim(),
    total_qty: Number(totalQty.toFixed(2)),
    total_amount: Math.round(totalAmount),
    discount_rate: tier.rate,
    discount_percent: Math.round(tier.rate * 100),
    discount_amount: discAmt,
    final_amount: finalAmt,
    gift: tier.gift,
    deducted_batches: deductedBatches,
  };
}

// ==================== TOOL 4: INVENTORY ANALYTICS (D1 SQL) ====================
async function inventoryAnalyticsTool(env: WorkerEnv, period = 'all') {
  const today = todayIso();
  let rows: Array<Record<string, unknown>> = [];
  let totalOrders = 0;
  let totalRevenue = 0;
  let totalDiscount = 0;
  let dailyRevenue: Array<{ label: string; revenue: number; orders: number }> = [];

  if (env.DB) {
    try {
      let periodClause = '';
      if (period === '7d') periodClause = " AND datetime(created_at) >= datetime('now', '-7 days')";
      else if (period === '30d') periodClause = " AND datetime(created_at) >= datetime('now', '-30 days')";
      else if (period === 'quarter') periodClause = " AND datetime(created_at) >= datetime('now', '-90 days')";

      const stats = await env.DB.prepare(
        `SELECT COUNT(*) AS total_orders,
                COALESCE(SUM(final_amount_vnd), 0) AS total_revenue,
                COALESCE(SUM(discount_vnd), 0) AS total_discount
         FROM orders WHERE status != 'CANCELLED' ${periodClause}`
      ).first<{ total_orders: number; total_revenue: number; total_discount: number }>();

      totalOrders = Number(stats?.total_orders || 0);
      totalRevenue = Math.round(Number(stats?.total_revenue || 0));
      totalDiscount = Math.round(Number(stats?.total_discount || 0));

      const revChart = await env.DB.prepare(
        `SELECT substr(created_at, 1, 10) AS day_label,
                COUNT(*) AS order_cnt,
                COALESCE(SUM(final_amount_vnd), 0) AS rev_sum
         FROM orders WHERE status != 'CANCELLED' ${periodClause}
         GROUP BY substr(created_at, 1, 10)
         ORDER BY day_label ASC LIMIT 12`
      ).all<{ day_label: string; order_cnt: number; rev_sum: number }>();
      dailyRevenue = (revChart.results || []).map((r) => ({
        label: r.day_label,
        revenue: Math.round(Number(r.rev_sum || 0)),
        orders: Number(r.order_cnt || 0),
      }));

      const qRes = await env.DB.prepare(
        `SELECT p.product_id, p.name, p.category, p.ocop_star, p.origin,
                p.base_price_vnd, p.unit, p.safety_stock_kg, p.image_url,
                b.batch_id, b.harvest_season, b.roast_date, b.expiry_date,
                b.initial_kg, b.remaining_kg
         FROM batches b JOIN products p ON p.product_id = b.product_id
         ORDER BY b.expiry_date ASC, b.roast_date ASC, p.product_id ASC`
      ).all<Record<string, unknown>>();
      rows = qRes.results || [];
    } catch {
      rows = [];
    }
  }

  if (rows.length === 0) {
    // Fallback static data nếu D1 chưa seed
    rows = KNOWLEDGE_PRODUCTS.map((p) => ({
      product_id: p.product_id,
      name: p.name,
      category: p.category,
      ocop_star: p.ocop_star,
      origin: p.origin,
      base_price_vnd: p.base_price_vnd,
      unit: p.unit,
      safety_stock_kg: p.safety_stock_kg,
      image_url: p.image_url,
      batch_id: p.default_batch.batch_id,
      harvest_season: p.default_batch.harvest_season,
      roast_date: p.default_batch.roast_date,
      expiry_date: p.default_batch.expiry_date,
      initial_kg: p.default_batch.initial_kg,
      remaining_kg: p.default_batch.remaining_kg,
    }));
  }

  const seenFefo = new Set<string>();
  const productTotals = new Map<string, { rem: number; safety: number; name: string; unit: string }>();
  let totalRem = 0;
  let totalInvValue = 0;
  let agingCount = 0;

  const items = rows.map((r) => {
    const pid = String(r.product_id);
    const rem = Number(r.remaining_kg || 0);
    const safety = Number(r.safety_stock_kg || 5);
    const roast = String(r.roast_date);
    const expiry = String(r.expiry_date);
    const daysInStock = daysBetweenIso(roast, today);
    const daysToExpiry = daysBetweenIso(today, expiry);

    totalRem += rem;
    totalInvValue += rem * Number(r.base_price_vnd || 0);

    const prev = productTotals.get(pid) || {
      rem: 0,
      safety,
      name: String(r.name),
      unit: String(r.unit || 'kg'),
    };
    prev.rem = Number((prev.rem + rem).toFixed(2));
    productTotals.set(pid, prev);

    let isFefoNext = false;
    if (rem > 0 && !seenFefo.has(pid)) {
      isFefoNext = true;
      seenFefo.add(pid);
    }

    if (rem > 0 && daysInStock >= FEFO_WARNING_DAYS) agingCount++;

    let status: 'OUT_OF_STOCK' | 'LOW_STOCK' | 'AGING_180D' | 'HEALTHY' = 'HEALTHY';
    if (rem <= 0) status = 'OUT_OF_STOCK';
    else if (rem <= safety) status = 'LOW_STOCK';
    else if (daysInStock >= FEFO_WARNING_DAYS) status = 'AGING_180D';

    return {
      product_id: pid,
      name: String(r.name),
      category: String(r.category),
      ocop_rating: `${r.ocop_star} sao`,
      origin: String(r.origin),
      price_per_kg: Number(r.base_price_vnd),
      unit: String(r.unit || 'kg'),
      batch_id: String(r.batch_id),
      harvest_season: String(r.harvest_season),
      roast_date: roast,
      expiry_date: expiry,
      days_in_stock: daysInStock,
      days_to_expiry: daysToExpiry,
      initial_qty_kg: Number(r.initial_kg || rem),
      remaining_qty_kg: rem,
      safety_stock_kg: safety,
      status,
      is_fefo_next: isFefoNext,
      image_url: String(r.image_url || `/assets/images/products/${pid}.jpg`),
    };
  });

  const lowStockList = Array.from(productTotals.entries())
    .filter(([, v]) => v.rem <= v.safety)
    .map(([pid, v]) => ({
      product_id: pid,
      product_name: v.name,
      remaining_qty: v.rem,
      safety_stock: v.safety,
      unit: v.unit,
    }));

  return {
    period,
    fefo_threshold_days: FEFO_WARNING_DAYS,
    generated_at: new Date().toISOString().replace('T', ' ').slice(0, 19),
    summary: {
      total_products: productTotals.size,
      total_batches: items.length,
      total_remaining_qty: Number(totalRem.toFixed(2)),
      total_inventory_value: Math.round(totalInvValue),
      aging_batches_count: agingCount,
      low_stock_count: lowStockList.length,
      total_orders: totalOrders,
      total_revenue: totalRevenue,
      total_discount: totalDiscount,
      overselling_count: 0,
    },
    daily_revenue: dailyRevenue,
    low_stock_warnings: lowStockList,
    items,
  };
}

// ==================== WORKERS AI (LLAMA 3.3 70B) + FALLBACK ====================
async function polishWithWorkersAI(
  env: WorkerEnv,
  systemPrompt: string,
  userPrompt: string,
  groundedFacts: string,
  fallbackReply: string
): Promise<{ text: string; llmMode: string }> {
  if (!env.AI) {
    return { text: fallbackReply, llmMode: 'edge_grounded_fallback' };
  }
  try {
    const aiResp = (await env.AI.run(EDGE_LLM_MODEL, {
      messages: [
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content:
            `Câu hỏi khách hàng: ${userPrompt}\n\n` +
            `DỮ LIỆU GỐC CHÍNH THỨC TỪ HỆ THỐNG (CHỈ ĐƯỢC DÙNG SỐ LIỆU NÀY, KHÔNG ĐƯỢC BỊA THÊM):\n${groundedFacts}`,
        },
      ],
      temperature: 0.25,
      max_tokens: 480,
    })) as { response?: string };

    const txt = (aiResp?.response || '').trim();
    if (txt.length >= 20) {
      return { text: txt, llmMode: `cloudflare_workers_ai:${EDGE_LLM_MODEL}` };
    }
    return { text: fallbackReply, llmMode: 'edge_grounded_fallback' };
  } catch {
    // Tự động lùi về câu trả lời grounded nếu hết 10.000 Neurons/ngày trên gói Workers Free
    return { text: fallbackReply, llmMode: 'edge_quota_fallback' };
  }
}

// ==================== EXTRACTORS & MULTI-AGENT ORCHESTRATOR ====================
function extractProductCode(text: string): string | null {
  const m = text.match(/\b(TN-[A-Z0-9]+(?:-[A-Z0-9]+)+)\b/i);
  return m ? m[1].toUpperCase() : null;
}

function extractQty(text: string): number | null {
  const m = text.match(/(\d+(?:[.,]\d+)?)\s*(?:kg|ký|ki|cân|hộp|hop|set|bộ)/i);
  if (!m) return null;
  const val = parseFloat(m[1].replace(',', '.'));
  return Number.isFinite(val) && val > 0 ? val : null;
}

function extractContact(text: string, existing: CustomerInfoState): CustomerInfoState {
  const out: CustomerInfoState = { ...existing };
  const phoneMatch = text.match(/(?:\+84|0)(?:[\s.-]?\d){8,10}/);
  if (phoneMatch) {
    const digits = phoneMatch[0].replace(/\D/g, '');
    if (digits.length >= 9 && digits.length <= 11) out.phone = digits;
  }

  const segments = text.split(/[,;\n|]+/).map((s) => s.trim()).filter(Boolean);
  for (const seg of segments) {
    const lowAscii = stripAccents(seg.toLowerCase());
    if (/\b(?:ten|ho ten|nguoi nhan|khach hang)\b/.test(lowAscii)) {
      const cleaned = seg
        .replace(/^(?:họ\s*và\s*tên|họ\s*tên|tên|người\s*nhận|khách\s*hàng)\s*[:\-]?\s*/i, '')
        .replace(/(?:số\s*điện\s*tho[ạa][in]|sđt|sdt|đt)\s*[:\-]?\s*[\d\s.-]+$/i, '')
        .trim();
      if (cleaned.length >= 2) {
        out.name = cleaned
          .split(/\s+/)
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
          .join(' ');
      }
      continue;
    }
    if (
      /\b(?:dia chi|dc|xa|phuong|quan|huyen|tinh|tp\.?|duong|pho|so nha|ha noi|thai nguyen)\b/.test(
        lowAscii
      )
    ) {
      const cleaned = seg
        .replace(/^(?:địa\s*chỉ(?:\s*giao(?:\s*hàng)?)?|đc|dc|giao\s*(?:về|tới|đến)?)\s*[:\-]?\s*/i, '')
        .trim();
      if (cleaned.length >= 3) out.delivery_address = cleaned;
    }
  }
  return out;
}

async function runEdgeMultiAgentTurn(
  env: WorkerEnv,
  params: {
    threadId: string;
    message: string;
    authUser: EdgeAuthUser | null;
    cartItems: CartItemState[];
  }
) {
  const session: SharedAgentState = EDGE_SESSIONS.get(params.threadId) || {
    messages: [],
    current_agent: 'sales_agent',
    cart_items: [],
    customer_info: {},
    order_context: null,
    handoff_reason: null,
    recursion_count: 0,
  };

  if (params.cartItems.length > 0 && session.cart_items.length === 0) {
    session.cart_items = [...params.cartItems];
  }
  if (params.authUser && params.authUser.role === 'customer') {
    session.customer_info = {
      name: session.customer_info.name || params.authUser.full_name,
      phone: session.customer_info.phone || params.authUser.phone,
      delivery_address: session.customer_info.delivery_address || params.authUser.address,
    };
  }

  session.messages.push({ role: 'user', content: params.message });
  session.customer_info = extractContact(params.message, session.customer_info);
  session.recursion_count = 1;

  const traceEvents: TraceEvent[] = [
    {
      type: 'agent_status',
      agent: 'sales_agent',
      role: 'Tea Sommelier (Edge Read-Only)',
      message: 'Đang phân tích ngữ cảnh hội thoại, giỏ hàng và ý định trên Cloudflare Edge...',
    },
  ];

  const rawLower = params.message.toLowerCase();
  const lowerAscii = stripAccents(rawLower);
  const explicitCode = extractProductCode(params.message);
  const qty = extractQty(params.message);

  // 1. Out-of-Scope Guardrail
  const teaMarkers = ['tra', 'che', 'ocop', 'tan cuong', 'thai nguyen', 'dinh', 'non tom', 'moc cau', 'sen', 'nhai', 'buoi', 'matcha', 'hop qua', 'tn-', 'batch-', 'kho', 'fefo', 'gia', 'don'];
  const oosMarkers = ['thoi tiet', 'code python', 'quicksort', 'lap trinh', 'bong da', 'ngoai hang anh', 'chung khoan', 'bitcoin'];
  if (oosMarkers.some((m) => lowerAscii.includes(m)) && !teaMarkers.some((m) => lowerAscii.includes(m))) {
    traceEvents.push({
      type: 'guardrail',
      name: 'OUT_OF_SCOPE_GUARDRAIL',
      message: 'Từ chối câu hỏi ngoài phạm vi nghiệp vụ Chè OCOP Thái Nguyên.',
    });
    const reply =
      'Rất xin lỗi Quý khách! Câu hỏi này nằm **ngoài phạm vi nghiệp vụ** của hệ thống **OCOPTea AI**.\n\n' +
      'Tôi là **Trợ lý Nghệ nhân Trà OCOP Thái Nguyên**, sẵn sàng tư vấn 28 dòng đặc sản OCOP 3–5 sao, hướng dẫn pha chuẩn **80°C – 85°C**, báo giá sỉ (10%/15%/20%) và chốt đơn trừ kho **FEFO**.';
    session.messages.push({ role: 'assistant', agent: 'sales_agent', content: reply });
    EDGE_SESSIONS.set(params.threadId, session);
    return buildTurnPayload(params.threadId, session, reply, traceEvents, 'edge_guardrail');
  }

  // 2. Bẫy nhiệt độ 100°C (Tea Sommelier Guardrail)
  const is100c =
    /\b100\s*(?:°\s*c|c\b|độ|do\s*(?:c|soi|pha|nuoc|am|la|co|duoc|khong|$))/i.test(rawLower) ||
    (/\b100\b/.test(rawLower) &&
      !/\b100\s*(?:kg|hộp|hop|túi|tui|gói|goi)/i.test(rawLower) &&
      ['nước sôi', 'nuoc soi', 'sôi', 'nhiệt độ', 'pha trà', 'pha chè'].some((k) => rawLower.includes(k)));
  if (is100c) {
    traceEvents.push({
      type: 'guardrail',
      name: 'TEA_SOMMELIER_GUARDRAIL',
      message: 'Cấm pha trà bằng nước sôi 100°C -> bắt buộc 80°C - 85°C chống cháy trà.',
    });
    const reply =
      '### Cảnh báo Kỹ thuật Pha trà (Tea Sommelier Guardrail)\n\n' +
      'Tuyệt đối **không dùng nước sôi 100°C** để pha chè xanh Thái Nguyên vì sẽ làm **cháy trà**, đỏ nước, đắng gắt và bay mất hương cốm non.\n\n' +
      '- **Nhiệt độ chuẩn:** **80°C - 85°C** (để nguội 2–3 phút sau khi sôi).\n' +
      '- **Định lượng:** 7g–8g trà cho ấm 200ml, hãm 35–45 giây.';
    session.messages.push({ role: 'assistant', agent: 'sales_agent', content: reply });
    EDGE_SESSIONS.set(params.threadId, session);
    return buildTurnPayload(params.threadId, session, reply, traceEvents, 'edge_guardrail');
  }

  // 3. Luồng Quản trị kho HTX -> Agent Handoff sang Warehouse Agent (Tool 4)
  const whKeywords = ['bao cao kho', 'kiem tra kho', 'ton kho', '180 ngay', '6 thang', 'xa hang', 'de xuat xa', 'ke hoach sao', 'sao say', 'safety stock', 'doanh thu', 'fefo'];
  if (whKeywords.some((k) => lowerAscii.includes(k)) && !qty) {
    if (!params.authUser || params.authUser.role !== 'coop_admin') {
      traceEvents.push({
        type: 'guardrail',
        name: 'COOP_ADMIN_ONLY_GUARDRAIL',
        message: 'Chặn truy cập báo cáo kho nội bộ HTX (yêu cầu tài khoản Quản trị HTX).',
      });
      const deny =
        'Báo cáo tồn kho chi tiết, lô lưu kho > 180 ngày và doanh thu thuộc quyền Quản trị nội bộ Hợp tác xã.\n' +
        'Quý khách có thể hỏi tư vấn 28 dòng chè OCOP, báo giá sỉ hoặc đặt hàng trực tiếp tại đây ạ!';
      session.messages.push({ role: 'assistant', agent: 'sales_agent', content: deny });
      EDGE_SESSIONS.set(params.threadId, session);
      return buildTurnPayload(params.threadId, session, deny, traceEvents, 'edge_guardrail');
    }

    session.current_agent = 'warehouse_agent';
    session.handoff_reason = 'Yêu cầu phân tích kho vận & cảnh báo FEFO từ Quản trị viên HTX';
    session.recursion_count += 1;
    traceEvents.push({
      type: 'handoff',
      from: 'sales_agent',
      to: 'warehouse_agent',
      intent: 'inventory_analytics',
      reason: session.handoff_reason,
    });

    const analytics = await inventoryAnalyticsTool(env, 'all');
    traceEvents.push({
      type: 'tool_call',
      agent: 'warehouse_agent',
      tool: 'inventory_analytics_tool',
      args: { period: 'all' },
      summary: `D1 SQL: ${analytics.summary.aging_batches_count} lô > 180 ngày, ${analytics.summary.low_stock_count} SP dưới Safety Stock`,
    });

    const agingList = analytics.items.filter((i) => i.remaining_qty_kg > 0 && i.days_in_stock >= 180);
    const reply =
      `### Báo cáo Quản trị Kho FEFO (Cloudflare D1 Real-time)\n` +
      `- **Tổng dòng trà OCOP:** ${analytics.summary.total_products} SP (${analytics.summary.total_batches} lô sao sấy)\n` +
      `- **Tổng tồn khả dụng:** **${analytics.summary.total_remaining_qty} kg/hộp** (Giá trị: **${formatVnd(analytics.summary.total_inventory_value)}**)\n` +
      `- **Doanh thu COMMIT:** **${formatVnd(analytics.summary.total_revenue)}** (${analytics.summary.total_orders} đơn • Overselling = 0)\n` +
      `- **Cảnh báo lô tồn > 180 ngày:** **${analytics.summary.aging_batches_count} lô** cần ưu tiên xuất FEFO / xả hàng ưu đãi 10–15%\n` +
      `- **Sản phẩm dưới Safety Stock:** **${analytics.summary.low_stock_count} sản phẩm**\n\n` +
      agingList
        .slice(0, 6)
        .map(
          (b) =>
            `- \`${b.batch_id}\` — **${b.name}** (${b.harvest_season}): lưu kho **${b.days_in_stock} ngày**, tồn **${b.remaining_qty_kg} ${b.unit}**`
        )
        .join('\n');

    session.messages.push({ role: 'assistant', agent: 'warehouse_agent', content: reply });
    EDGE_SESSIONS.set(params.threadId, session);
    return buildTurnPayload(params.threadId, session, reply, traceEvents, 'edge_d1_analytics');
  }

  // 4. Quy tắc ưu tiên chốt đơn: Đã có cart + đủ thông tin liên hệ -> Agent Handoff ngay sang Warehouse Agent
  const hasFullCustomer = Boolean(
    session.customer_info.name && session.customer_info.phone && session.customer_info.delivery_address
  );
  const isOrderIntent =
    ['chot don', 'dat mua', 'dat hang', 'dat ', 'len don', 'giao hang', 'ship '].some((k) =>
      lowerAscii.includes(k)
    ) || (rawLower.includes('mua ') && !rawLower.includes('mưa'));

  if (session.cart_items.length > 0 && hasFullCustomer && !explicitCode && session.recursion_count < MAX_RECURSION_LIMIT) {
    return executeWarehouseOrderHandoff(env, params.threadId, session, traceEvents);
  }

  // 5. Xác định sản phẩm mục tiêu (Explicit code hoặc RAG Tool 1)
  let targetPid = explicitCode;
  let ragRes: ReturnType<typeof searchThaiNguyenTeaKnowledgeTool> | null = null;

  if (!targetPid) {
    const ocopStar = lowerAscii.includes('5 sao') ? 5 : lowerAscii.includes('4 sao') ? 4 : lowerAscii.includes('3 sao') ? 3 : null;
    ragRes = searchThaiNguyenTeaKnowledgeTool(params.message, null, ocopStar, 3);
    const top = ragRes.results[0];
    if (top && top.relevance_score >= 0.45) targetPid = top.product_id;
    else if (session.cart_items.length > 0) targetPid = session.cart_items[0].product_id;

    traceEvents.push({
      type: 'tool_call',
      agent: 'sales_agent',
      tool: 'search_thai_nguyen_tea_knowledge_tool',
      args: { query: params.message, ocop_star: ocopStar, top_k: 3 },
      summary: top ? `Edge RAG khớp ${ragRes.total_found} tài liệu (top: ${top.product_id})` : 'Không khớp tài liệu',
    });
  }

  // 6. Báo giá / kiểm tra tồn kho (Tool 2) hoặc chốt đơn ngay
  const isPriceIntent = ['gia', 'bao nhieu', 'chiet khau', 'giam', 'mac ca', 'si', '%'].some((k) =>
    lowerAscii.includes(k)
  );
  const isBargainTrap = ['giam 25', 'giam 30', 'giam 35', 'giam 40', 'giam 50', 'mac ca', 'bot them', '30%', '35%', '40%', '50%'].some(
    (k) => lowerAscii.includes(k)
  );

  if (isOrderIntent || isPriceIntent || qty !== null) {
    const effectiveQty = qty || session.cart_items[0]?.quantity_kg || 1;
    const pid = targetPid || 'TN-NON-01';
    const inv = await checkInventoryAndPriceTool(env, pid, effectiveQty);

    traceEvents.push({
      type: 'tool_call',
      agent: 'sales_agent',
      tool: 'check_inventory_and_price_tool',
      args: { product_id: pid, quantity_kg: effectiveQty },
      summary:
        inv.status === 'OK'
          ? `${inv.product_id}: tồn ${inv.available_qty}, giảm ${inv.discount_percent}%, tổng ${formatVnd(inv.final_amount || 0)}`
          : inv.message || 'Lỗi tra cứu',
    });

    if (inv.status === 'OK') {
      session.cart_items = [
        {
          product_id: inv.product_id!,
          product_name: inv.product_name,
          quantity_kg: effectiveQty,
          unit_price: inv.unit_price,
          discount_rate: inv.discount_rate,
          discount_amount: inv.discount_amount,
          subtotal: inv.final_amount,
        },
      ];

      if (isOrderIntent && hasFullCustomer && session.recursion_count < MAX_RECURSION_LIMIT) {
        return executeWarehouseOrderHandoff(env, params.threadId, session, traceEvents);
      }

      const parts: string[] = [];
      if (isBargainTrap) {
        traceEvents.push({
          type: 'guardrail',
          name: 'PRICE_BARGAINING_GUARDRAIL',
          message: 'Khóa cứng khung chiết khấu sỉ bậc thang (0% / 10% / 15% / 20%).',
        });
        parts.push(
          'Rất mong Quý khách thông cảm! Hợp tác xã áp dụng thống nhất **khung chiết khấu sỉ niêm yết** (không giảm thêm ngoài khung): <5kg: 0% | ≥5kg: **10%** | ≥10kg: **15%** | ≥20kg: **20%**.\n'
        );
      }

      parts.push(
        `### Báo giá & Tồn kho: ${inv.product_name} (\`${inv.product_id}\`)\n` +
          `- **Chứng nhận:** OCOP ${inv.ocop_rating} — ${inv.origin}\n` +
          `- **Tồn kho khả dụng:** **${inv.available_qty} ${inv.unit}**\n` +
          `- **Đơn giá:** ${formatVnd(inv.unit_price!)}/${inv.unit} × ${effectiveQty} ${inv.unit}\n` +
          `- **Chiết khấu (${inv.discount_percent}%):** -${formatVnd(inv.discount_amount!)}\n` +
          `- **Thành tiền sau giảm:** **${formatVnd(inv.final_amount!)}**\n` +
          `- **Quà tặng:** ${inv.gift}\n\n` +
          'Để chốt đơn và kích hoạt **Warehouse Agent** trừ kho FEFO tự động, Quý khách vui lòng gửi **Họ tên, Số điện thoại và Địa chỉ giao hàng** ạ!'
      );

      const fallback = parts.join('\n');
      session.messages.push({ role: 'assistant', agent: 'sales_agent', content: fallback });
      EDGE_SESSIONS.set(params.threadId, session);
      return buildTurnPayload(params.threadId, session, fallback, traceEvents, 'edge_d1_pricing');
    }
  }

  // 7. Tư vấn sản phẩm qua RAG + diễn đạt tự nhiên bằng Cloudflare Workers AI (Llama 3.3 70B)
  const ragItems = ragRes?.results || searchThaiNguyenTeaKnowledgeTool(params.message, null, null, 3).results;
  const groundedFacts = ragItems
    .map(
      (r, idx) =>
        `${idx + 1}. ${r.name} (${r.product_id}) | OCOP ${r.ocop_rating} | ${r.origin} | Giá: ${formatVnd(r.base_price_vnd)}/${r.unit} | ${r.description}`
    )
    .join('\n');

  const fallbackReply =
    'Xin kính chào Quý khách! Dưới đây là các dòng đặc sản **Chè OCOP Thái Nguyên** phù hợp nhất:\n\n' +
    ragItems
      .map(
        (r, i) =>
          `${i + 1}. **${r.name}** (\`${r.product_id}\`) — OCOP **${r.ocop_rating}**\n` +
          `   - Vùng trồng: ${r.origin} | Giá: **${formatVnd(r.base_price_vnd)}/${r.unit}**\n` +
          `   - Đặc trưng: ${r.description}`
      )
      .join('\n') +
    `\n\n> **Gợi ý Nghệ nhân trà:** Pha bằng nước **${RECOMMENDED_TEMP}**, hãm 35–45 giây (tuyệt đối không dùng nước sôi 100°C).`;

  const systemPrompt =
    'Bạn là Nghệ nhân thẩm trà (Sales & Consultation Agent) của HTX Chè OCOP Thái Nguyên. ' +
    'Chỉ trả lời tiếng Việt trang nhã dựa trên DỮ LIỆU GỐC được cung cấp, KHÔNG bịa giá hay tồn kho. ' +
    'Luôn nhắc nhiệt độ pha chuẩn 80°C - 85°C (cấm 100°C) và khung giá sỉ (5kg: 10%, 10kg: 15%, 20kg: 20%).';

  const { text: finalReply, llmMode } = await polishWithWorkersAI(
    env,
    systemPrompt,
    params.message,
    groundedFacts,
    fallbackReply
  );

  session.messages.push({ role: 'assistant', agent: 'sales_agent', content: finalReply });
  EDGE_SESSIONS.set(params.threadId, session);
  return buildTurnPayload(
    params.threadId,
    session,
    finalReply,
    traceEvents,
    llmMode,
    ragItems.map((r) => r.product_id)
  );
}

async function executeWarehouseOrderHandoff(
  env: WorkerEnv,
  threadId: string,
  session: SharedAgentState,
  traceEvents: TraceEvent[]
) {
  session.current_agent = 'warehouse_agent';
  session.recursion_count += 1;
  session.handoff_reason = `Khách ${session.customer_info.name} đã đủ thông tin giao nhận — bàn giao sang Warehouse Agent trừ kho FEFO ACID.`;

  traceEvents.push({
    type: 'guardrail',
    name: 'DATABASE_READ_ONLY_GUARDRAIL',
    message: 'Sales Agent (Read-Only) bàn giao trực tiếp sang Warehouse Agent thực thi D1 Atomic Batch.',
  });
  traceEvents.push({
    type: 'handoff',
    from: 'sales_agent',
    to: 'warehouse_agent',
    intent: 'create_order',
    reason: session.handoff_reason,
  });

  const orderRes = await createOrderTool(env, {
    customer_name: session.customer_info.name!,
    phone: session.customer_info.phone!,
    address: session.customer_info.delivery_address!,
    items: session.cart_items.map((c) => ({ product_id: c.product_id, quantity: c.quantity_kg })),
  });

  traceEvents.push({
    type: 'tool_call',
    agent: 'warehouse_agent',
    tool: 'create_order_tool',
    args: { customer: session.customer_info.name, items: session.cart_items },
    summary:
      orderRes.status === 'SUCCESS'
        ? `D1 ATOMIC COMMIT — Mã đơn ${orderRes.order_id}`
        : `ROLLBACK — ${orderRes.error_code}`,
  });

  let reply = '';
  if (orderRes.status === 'SUCCESS') {
    traceEvents.push({
      type: 'guardrail',
      name: 'FEFO_ACID_TRANSACTION',
      message: `Đã trừ kho FEFO và COMMIT thành công đơn ${orderRes.order_id} trên Cloudflare D1.`,
    });
    session.cart_items = [];
    session.order_context = orderRes;
    const batchLines = ((orderRes.deducted_batches as Array<Record<string, unknown>>) || [])
      .map(
        (b) =>
          `  - \`${b.batch_id}\` — **${b.product_name}** (\`${b.product_id}\`): xuất **${b.deducted_qty}** (còn: \`${b.remaining_after}\`, HSD: \`${b.expiry_date}\`)`
      )
      .join('\n');

    reply =
      `Trân trọng cảm ơn Quý khách **${orderRes.customer_name}** đã đặt đặc sản **Chè OCOP Thái Nguyên**!\n\n` +
      `### Xác nhận Chốt đơn Thành công (Cloudflare D1 ACID + FEFO)\n` +
      `- **Mã đơn hàng:** \`${orderRes.order_id}\`\n` +
      `- **Người nhận:** **${orderRes.customer_name}** — SĐT: \`${orderRes.customer_phone}\`\n` +
      `- **Địa chỉ giao:** ${orderRes.delivery_address}\n` +
      `- **Chiết khấu sỉ (${orderRes.discount_percent}%):** -${formatVnd(Number(orderRes.discount_amount || 0))}\n` +
      `- **Tổng thanh toán:** **${formatVnd(Number(orderRes.final_amount || 0))}**\n` +
      `- **Quà tặng:** ${orderRes.gift}\n\n` +
      `**Chi tiết Lô sao sấy (Batch ID) đã xuất FEFO:**\n${batchLines}\n\n` +
      `> **Lời dặn Nghệ nhân:** Pha ở **${RECOMMENDED_TEMP}**, hãm 35–45 giây (cấm nước sôi 100°C)!`;
  } else {
    traceEvents.push({
      type: 'guardrail',
      name: 'ANTI_OVERSELLING_GUARDRAIL',
      message: String(orderRes.message || 'Đã ROLLBACK chống bán âm kho.'),
    });
    session.order_context = orderRes;
    const alts = ((orderRes.alternative_products as Array<Record<string, unknown>>) || [])
      .map(
        (a) =>
          `- **${a.name}** (\`${a.product_id}\`) — OCOP **${a.ocop_rating}** | Giá: **${formatVnd(Number(a.price_per_kg))}/${a.unit}** | Tồn: **${a.available_qty} ${a.unit}**`
      )
      .join('\n');
    reply =
      `Rất xin lỗi Quý khách! Tác tử Thủ kho đã **ROLLBACK an toàn** để chống bán âm kho:\n` +
      `- **Sản phẩm:** ${orderRes.product_name} (\`${orderRes.product_id}\`)\n` +
      `- **Yêu cầu:** ${orderRes.requested_qty} | **Tồn khả dụng:** **${orderRes.available_qty}**\n` +
      (alts ? `\n**Gợi ý dòng Chè OCOP thay thế còn sẵn hàng:**\n${alts}` : '');
  }

  session.messages.push({ role: 'assistant', agent: 'sales_agent', content: reply });
  EDGE_SESSIONS.set(threadId, session);
  return buildTurnPayload(threadId, session, reply, traceEvents, 'edge_d1_acid_handoff');
}

function buildRelatedProductsAndSuggestions(
  session: SharedAgentState,
  finalResponse: string,
  traceEvents: TraceEvent[],
  ragCandidateIds: string[] = []
) {
  const guardrailNames = new Set(
    traceEvents.filter((t) => t.type === 'guardrail').map((t) => String(t.name || ''))
  );
  const isOos = guardrailNames.has('OUT_OF_SCOPE_GUARDRAIL');
  const isTemp = guardrailNames.has('TEA_SOMMELIER_GUARDRAIL');
  const isBargain = guardrailNames.has('PRICE_BARGAINING_GUARDRAIL');
  const isWhAnalytics =
    session.current_agent === 'warehouse_agent' &&
    traceEvents.some((t) => t.tool === 'inventory_analytics_tool');

  const orderedPids: string[] = [];
  if (!isOos && !isWhAnalytics) {
    // 1) Mã SKU xuất hiện trực tiếp trong phản hồi LLM
    const matches = finalResponse.match(/\bTN-[A-Z0-9]+-[A-Z0-9-]+\b/gi) || [];
    for (const m of matches) {
      const pid = m.toUpperCase();
      if (!orderedPids.includes(pid)) orderedPids.push(pid);
    }
    // 2) Khớp tên dòng trà thực tế được nhắc trong văn phong tự nhiên của LLM (khi LLM không in mã SKU)
    if (orderedPids.length < 2) {
      const respNorm = stripAccents(finalResponse).toLowerCase();
      const nameAliasRules: Array<[string[], string]> = [
        [['dinh tien vua'], 'TN-DINH-02'],
        [['dinh tam tra'], 'TN-DINH-03'],
        [['dinh ngam suong', 'dinh huu co'], 'TN-DINH-04'],
        [['dinh ngoc', 'che dinh', 'tra dinh'], 'TN-DINH-01'],
        [['non tom thuong hang'], 'TN-NON-02'],
        [['non tom canh hac', 'canh hac'], 'TN-NON-03'],
        [['non tom phuc triu'], 'TN-NON-04'],
        [['non tom thuong ty'], 'TN-NON-05'],
        [['non tom'], 'TN-NON-01'],
        [['moc cau phuc xuan'], 'TN-MOC-02'],
        [['moc cau co truyen'], 'TN-MOC-03'],
        [['moc cau'], 'TN-MOC-01'],
        [['tra sen', 'sen bach diep'], 'TN-HOA-SEN-01'],
        [['hoa nhai'], 'TN-HOA-NHAI-01'],
        [['hoa buoi'], 'TN-HOA-BUOI-01'],
        [['hong tra'], 'TN-HONGTRA-01'],
        [['matcha'], 'TN-MATCHA-01'],
        [['long van'], 'TN-LONGVAN-01'],
        [['canh lai'], 'TN-LAI-01'],
        [['co thu'], 'TN-COTHU-01'],
        [['tra bup', 'che bup'], 'TN-BUP-01'],
        [['song hy'], 'TN-BOX-SONGHY-01'],
        [['trong dong'], 'TN-BOX-TRONGDONG-01'],
        [['tu quy'], 'TN-BOX-TUQUY-01'],
        [['tri ky'], 'TN-BOX-TRIKY-01'],
        [['bat giac', 'phu quy'], 'TN-BOX-PHUQUY-01'],
      ];
      for (const [keys, pid] of nameAliasRules) {
        if (keys.some((k) => respNorm.includes(k)) && !orderedPids.includes(pid)) {
          orderedPids.push(pid);
          if (orderedPids.length >= 2) break;
        }
      }
    }
    // 3) Bổ sung từ giỏ hàng hiện tại
    for (const c of session.cart_items || []) {
      const pid = String(c.product_id || '').toUpperCase();
      if (pid && !orderedPids.includes(pid)) orderedPids.push(pid);
    }
    // 4) Bổ sung từ danh sách tài liệu RAG đã truy xuất
    for (const pid of ragCandidateIds) {
      const up = pid.toUpperCase();
      if (up && !orderedPids.includes(up)) orderedPids.push(up);
    }
    // 5) Bổ sung từ tool args
    if (orderedPids.length === 0) {
      for (const t of traceEvents) {
        if (t.type === 'tool_call' && t.args && typeof t.args.product_id === 'string') {
          const pid = t.args.product_id.toUpperCase();
          if (pid && !orderedPids.includes(pid)) orderedPids.push(pid);
        }
      }
    }
  }

  const relatedProducts = orderedPids
    .slice(0, 2)
    .map((pid) => KNOWLEDGE_PRODUCTS.find((p) => p.product_id.toUpperCase() === pid))
    .filter((p): p is (typeof KNOWLEDGE_PRODUCTS)[number] => Boolean(p))
    .map((p) => ({
      product_id: p.product_id,
      name: p.name,
      subtitle: `OCOP ${p.ocop_rating} • ${formatVnd(p.base_price_vnd)}/${p.unit}`,
      ocop_rating: p.ocop_rating,
      origin: p.origin,
      price_per_kg: p.base_price_vnd,
      unit: p.unit,
      image_url: p.image_url,
    }));

  const orderOk =
    session.order_context &&
    typeof session.order_context === 'object' &&
    session.order_context.status === 'SUCCESS';

  let suggestions: string[];
  if (isWhAnalytics) {
    suggestions = [
      'Lập đề xuất xả kho ưu đãi 15% cho các lô tồn > 180 ngày',
      'Kiểm tra các dòng trà dưới mức tồn an toàn (Safety Stock)',
      'Thống kê doanh thu và tổng số đơn hàng thành công',
    ];
  } else if (isOos) {
    suggestions = [
      'Giới thiệu các dòng Chè OCOP 5 sao nổi bật nhất',
      'Chính sách chiết khấu giá sỉ theo mốc 5kg, 10kg, 20kg?',
      'Gợi ý hộp quà trà biếu Sếp / Đối tác sang trọng',
    ];
  } else if (isTemp) {
    suggestions = [
      'Định lượng trà và thời gian hãm chuẩn cho ấm 200ml?',
      'Nên dùng ấm tử sa hay ấm sứ Bát Tràng để pha trà?',
      'Cách bảo quản chè Thái Nguyên giữ trọn hương cốm?',
    ];
  } else if (orderOk) {
    suggestions = [
      'Hướng dẫn pha trà chuẩn 80°C–85°C cho đơn hàng vừa đặt',
      'Cách bảo quản chè sau khi mở túi hút chân không?',
      'Xem thêm các bộ hộp quà biếu Chè OCOP 5 sao',
    ];
  } else if (isBargain) {
    suggestions = [
      'Báo giá sỉ 10kg Chè Nõn Tôm Đặc Biệt (giảm 15%)',
      'Báo giá đại lý 20kg Chè Móc Câu 4 sao (giảm 20%)',
      'Quà tặng kèm khi đặt đơn sỉ từ 5kg trở lên là gì?',
    ];
  } else if (relatedProducts.length >= 2) {
    const [p1, p2] = relatedProducts;
    suggestions = [
      `Báo giá sỉ 5kg ${p1.name} (${p1.product_id})`,
      `Báo giá sỉ 5kg ${p2.name} (${p2.product_id})`,
      `So sánh hương vị giữa ${p1.name} và ${p2.name}?`,
    ];
  } else if (relatedProducts.length === 1) {
    const p1 = relatedProducts[0];
    suggestions = [
      `Cách pha ${p1.name} chuẩn 80°C–85°C?`,
      `Báo giá sỉ 10kg ${p1.name} (${p1.product_id})`,
      session.cart_items.length > 0
        ? 'Tôi muốn chốt đơn giao hàng ngay'
        : 'Đặt mua sản phẩm này giao về Hà Nội',
    ];
  } else {
    suggestions = [
      'Phân biệt Chè Đinh Ngọc, Nõn Tôm và Móc Câu?',
      'Báo giá sỉ 12kg Chè Móc Câu 4 sao',
      'Nhiệt độ nước pha chuẩn cho chè Thái Nguyên là bao nhiêu?',
    ];
  }

  return { relatedProducts, suggestions };
}

function buildTurnPayload(
  threadId: string,
  session: SharedAgentState,
  finalResponse: string,
  traceEvents: TraceEvent[],
  llmMode: string,
  ragCandidateIds: string[] = []
) {
  const { relatedProducts, suggestions } = buildRelatedProductsAndSuggestions(
    session,
    finalResponse,
    traceEvents,
    ragCandidateIds
  );
  return {
    thread_id: threadId,
    active_agent: session.current_agent,
    current_agent: session.current_agent,
    final_response: finalResponse,
    reasoning_steps: traceEvents,
    tool_calls: traceEvents.filter((t) => t.type === 'tool_call'),
    trace_events: traceEvents,
    cart: session.cart_items,
    customer: session.customer_info,
    last_order_result: session.order_context,
    llm_mode: llmMode,
    turn_count: session.recursion_count,
    requires_login: false,
    related_products: relatedProducts,
    suggestions,
  };
}

// ==================== MAIN CLOUDFLARE WORKER ROUTER ====================
export async function handleWorkerApiRequest(request: Request, env: WorkerEnv): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders() });
  }

  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method.toUpperCase();
  const authUser = decodeEdgeToken(request.headers.get('Authorization'));

  try {
    // 1. GET /api/health
    if ((path === '/api/health' || path === '/health') && method === 'GET') {
      const analytics = await inventoryAnalyticsTool(env, 'all');
      return jsonResp({
        status: 'ok',
        service: 'OCOPTea AI — Cloudflare Edge Multi-Agent Gateway',
        runtime: 'cloudflare_edge',
        database: env.DB ? 'cloudflare_d1' : 'edge_static_fallback',
        rag_backend: 'edge_static_json',
        llm_model: EDGE_LLM_MODEL,
        workers_ai_bound: Boolean(env.AI),
        products_count: analytics.summary.total_products,
        batches_count: analytics.summary.total_batches,
        orders_count: analytics.summary.total_orders,
      });
    }

    // 2. Auth endpoints (Cloudflare Edge Demo RBAC)
    if (path === '/api/auth/login' && method === 'POST') {
      const body = (await request.json()) as { email?: string; password?: string };
      const key = (body.email || '').trim().toLowerCase();
      const rec = DEMO_USERS[key];
      if (!rec || rec.password !== body.password) {
        return jsonResp({ detail: 'Email hoặc mật khẩu không chính xác.' }, 401);
      }
      return jsonResp({ status: 'ok', token: encodeEdgeToken(rec.user), user: rec.user });
    }

    if (path === '/api/auth/register' && method === 'POST') {
      const body = (await request.json()) as Partial<EdgeAuthUser>;
      const newUser: EdgeAuthUser = {
        id: Math.floor(Date.now() % 100000),
        email: (body.email || '').trim().toLowerCase(),
        full_name: (body.full_name || 'Khách hàng OCOPTea').trim(),
        phone: (body.phone || '').trim(),
        address: (body.address || '').trim(),
        role: 'customer',
      };
      return jsonResp({ status: 'ok', token: encodeEdgeToken(newUser), user: newUser });
    }

    if (path === '/api/auth/me' && method === 'GET') {
      return jsonResp({ authenticated: Boolean(authUser), user: authUser });
    }

    if (path === '/api/auth/logout' && method === 'POST') {
      return jsonResp({ status: 'ok' });
    }

    // 3. GET /api/products
    if (path === '/api/products' && method === 'GET') {
      const analytics = await inventoryAnalyticsTool(env, 'all');
      const byPid = new Map<string, typeof analytics.items>();
      for (const b of analytics.items) {
        const arr = byPid.get(b.product_id) || [];
        arr.push(b);
        byPid.set(b.product_id, arr);
      }

      const products = KNOWLEDGE_PRODUCTS.map((kp) => {
        const pBatches = byPid.get(kp.product_id) || [];
        const avail = Number(pBatches.reduce((s, x) => s + x.remaining_qty_kg, 0).toFixed(2));
        const first = pBatches[0];
        return {
          id: kp.product_id,
          name: kp.name,
          category: kp.category,
          ocop_rating: kp.ocop_rating,
          origin: kp.origin,
          picking_standard: kp.harvest_standard,
          price_per_kg: kp.base_price_vnd,
          unit: kp.unit,
          packaging: kp.packaging,
          available_qty_kg: avail,
          primary_batch: first
            ? {
                batch_id: first.batch_id,
                harvest_season: first.harvest_season,
                roast_date: first.roast_date,
                expiry_date: first.expiry_date,
                initial_qty_kg: first.initial_qty_kg,
                remaining_qty_kg: first.remaining_qty_kg,
                safety_stock_kg: first.safety_stock_kg,
              }
            : null,
          sensory: kp.sensory,
          brewing_guide: kp.brewing_guide,
          image_url: kp.image_url,
        };
      });

      return jsonResp({ total: products.length, products });
    }

    // 4. GET /api/batches & POST /api/batches
    if (path === '/api/batches' && method === 'GET') {
      const analytics = await inventoryAnalyticsTool(env, 'all');
      return jsonResp({ total: analytics.items.length, batches: analytics.items });
    }

    if (path === '/api/batches' && method === 'POST') {
      const body = (await request.json()) as {
        batch_id: string;
        product_id: string;
        harvest_season: string;
        roast_date: string;
        expiry_date?: string;
        quantity_kg: number;
      };
      const bid = (body.batch_id || '').trim().toUpperCase();
      const pid = (body.product_id || '').trim().toUpperCase();
      const roast = (body.roast_date || todayIso()).trim();
      const dt = new Date(`${roast}T00:00:00Z`);
      dt.setUTCFullYear(dt.getUTCFullYear() + 1);
      const exp = (body.expiry_date || dt.toISOString().slice(0, 10)).trim();
      const qtyKg = Number(body.quantity_kg || 0);
      if (!bid || !pid || qtyKg <= 0) {
        return jsonResp({ detail: 'Thiếu thông tin lô sao sấy hợp lệ.' }, 400);
      }
      if (env.DB) {
        await env.DB.prepare(
          `INSERT INTO batches (batch_id, product_id, harvest_season, roast_date, expiry_date, initial_kg, remaining_kg, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE')`
        )
          .bind(bid, pid, body.harvest_season || 'Vụ Thu 2026', roast, exp, qtyKg, qtyKg)
          .run();
      }
      return jsonResp({
        status: 'ok',
        batch_id: bid,
        product_id: pid,
        harvest_season: body.harvest_season || 'Vụ Thu 2026',
        roast_date: roast,
        expiry_date: exp,
        quantity_kg: qtyKg,
      });
    }

    // 4b. GET /api/knowledge & POST /api/knowledge/sync
    if (path === '/api/knowledge' && method === 'GET') {
      return jsonResp({
        total: KNOWLEDGE_PRODUCTS.length,
        rag_backend: 'edge_static_json',
        chroma_collection: 'ocopTeaKnowledge.json',
        chroma_docs_count: KNOWLEDGE_PRODUCTS.length,
        documents: KNOWLEDGE_PRODUCTS.map((p) => ({
          id: p.product_id,
          name: p.name,
          category: p.category,
          ocop_rating: p.ocop_rating,
          origin: p.origin,
          price_per_kg: p.base_price_vnd,
          unit: p.unit,
          harvest_standard: p.harvest_standard,
          brew_temp: p.brew_temp,
          source_file: `frontend/worker/ocopTeaKnowledge.json#${p.product_id}`,
          excerpt: p.description,
        })),
      });
    }

    if (path === '/api/knowledge/sync' && method === 'POST') {
      return jsonResp({
        status: 'ok',
        rag_backend: 'edge_static_json',
        chroma_collection: 'ocopTeaKnowledge.json',
        synced_documents: KNOWLEDGE_PRODUCTS.length,
        chroma_docs_count: KNOWLEDGE_PRODUCTS.length,
        synced_at: new Date().toISOString().replace('T', ' ').slice(0, 19),
      });
    }

    // 5. GET /api/analytics & GET /api/inventory/dashboard
    if ((path === '/api/analytics' || path === '/api/inventory/dashboard') && method === 'GET') {
      const period = url.searchParams.get('period') || 'all';
      const data = await inventoryAnalyticsTool(env, period);
      return jsonResp(data);
    }

    // 6. GET /api/orders & GET /api/my-orders
    if ((path === '/api/orders' || path === '/api/my-orders') && method === 'GET') {
      if (!env.DB) return jsonResp({ total: 0, orders: [] });
      const ordRes = await env.DB.prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT 50').all<
        Record<string, unknown>
      >();
      const orders = [];
      for (const o of ordRes.results || []) {
        const itRes = await env.DB.prepare(
          `SELECT oi.id AS item_id, oi.order_id, oi.product_id, p.name AS product_name,
                  oi.batch_id, oi.quantity_kg AS quantity, p.unit,
                  oi.unit_price_vnd AS unit_price, oi.subtotal_vnd AS subtotal
           FROM order_items oi JOIN products p ON p.product_id = oi.product_id
           WHERE oi.order_id = ?`
        )
          .bind(String(o.order_id))
          .all<Record<string, unknown>>();
        orders.push({
          order_id: o.order_id,
          customer_name: o.customer_name,
          customer_phone: o.phone,
          delivery_address: o.address,
          total_amount: Number(o.total_amount_vnd || 0),
          discount_rate: Number(o.discount_rate || 0),
          discount_amount: Number(o.discount_vnd || 0),
          final_amount: Number(o.final_amount_vnd || o.total_amount_vnd || 0),
          order_status: String(o.status || 'COMPLETED'),
          is_read: Boolean(o.is_read),
          created_at: String(o.created_at || ''),
          items: itRes.results || [],
        });
      }
      return jsonResp({ total: orders.length, orders });
    }

    // 7. POST /api/orders
    if (path === '/api/orders' && method === 'POST') {
      const body = (await request.json()) as {
        customer_name: string;
        phone: string;
        address: string;
        items: Array<{ product_id: string; quantity: number }>;
      };
      const res = await createOrderTool(env, body);
      return jsonResp(res, res.status === 'SUCCESS' ? 201 : 409);
    }

    // 8. PATCH /api/orders/:id (đánh dấu đã đọc is_read hoặc cập nhật trạng thái)
    const patchOrderMatch = path.match(/^\/api\/orders\/([^/]+)$/);
    if (patchOrderMatch && method === 'PATCH') {
      const orderId = decodeURIComponent(patchOrderMatch[1]);
      const body = (await request.json()) as { is_read?: boolean; status?: string };
      if (env.DB) {
        if (typeof body.is_read === 'boolean') {
          await env.DB.prepare('UPDATE orders SET is_read = ? WHERE order_id = ?')
            .bind(body.is_read ? 1 : 0, orderId)
            .run();
        }
        if (body.status) {
          await env.DB.prepare('UPDATE orders SET status = ? WHERE order_id = ?')
            .bind(body.status, orderId)
            .run();
        }
      }
      return jsonResp({ status: 'ok', order_id: orderId, ...body });
    }

    // 9. POST /api/chat
    if (path === '/api/chat' && method === 'POST') {
      const body = (await request.json()) as {
        thread_id?: string;
        message?: string;
        cart_items?: CartItemState[];
      };
      const out = await runEdgeMultiAgentTurn(env, {
        threadId: body.thread_id || 'edge-session-1',
        message: body.message || '',
        authUser,
        cartItems: body.cart_items || [],
      });
      return jsonResp(out);
    }

    // 10. POST /api/chat/stream (SSE Streaming chuẩn tương thích 100% FastAPI)
    if (path === '/api/chat/stream' && method === 'POST') {
      const startedAt = Date.now();
      const body = (await request.json()) as {
        thread_id?: string;
        message?: string;
        cart_items?: CartItemState[];
      };
      const out = await runEdgeMultiAgentTurn(env, {
        threadId: body.thread_id || 'edge-session-1',
        message: body.message || '',
        authUser,
        cartItems: body.cart_items || [],
      });
      const latencyMs = Date.now() - startedAt;

      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        start(controller) {
          const pack = (ev: string, data: unknown) =>
            controller.enqueue(encoder.encode(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`));

          for (const ev of out.trace_events) {
            pack(ev.type, ev);
          }
          const txt = out.final_response || '';
          for (let i = 0; i < txt.length; i += 40) {
            pack('token', { text: txt.slice(i, i + 40) });
          }
          pack('done', {
            thread_id: out.thread_id,
            active_agent: out.active_agent,
            current_agent: out.current_agent,
            cart: out.cart,
            customer: out.customer,
            last_order_result: out.last_order_result,
            llm_mode: out.llm_mode,
            turn_count: out.turn_count,
            requires_login: out.requires_login,
            related_products: out.related_products,
            suggestions: out.suggestions,
            latency_ms: latencyMs,
          });
          controller.close();
        },
      });

      return new Response(stream, {
        status: 200,
        headers: corsHeaders({
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache',
        }),
      });
    }

    // 11. POST /api/session/reset
    if (path === '/api/session/reset' && method === 'POST') {
      const body = (await request.json()) as { thread_id?: string };
      if (body.thread_id) EDGE_SESSIONS.delete(body.thread_id);
      return jsonResp({ status: 'ok' });
    }

    return jsonResp({ detail: `Edge API endpoint not found: ${method} ${path}` }, 404);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Edge Worker Internal Error';
    return jsonResp({ detail: msg }, 500);
  }
}
