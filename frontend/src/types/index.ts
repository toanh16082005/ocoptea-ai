export type UserRole = 'customer' | 'coop_admin';

export interface AuthUser {
  id: number;
  email: string;
  full_name: string;
  phone: string;
  address: string;
  role: UserRole;
  created_at?: string;
}

export interface BrewingGuide {
  tea_amount_grams?: number;
  water_volume_ml?: number;
  water_temp_celsius?: string;
  steeping_seconds?: number;
  warning?: string;
}

export interface BatchInfo {
  batch_id: string;
  harvest_season: string;
  roast_date: string;
  expiry_date: string;
  initial_qty_kg: number;
  remaining_qty_kg: number;
  safety_stock_kg: number;
}

export interface TeaProduct {
  id: string;
  name: string;
  category: string;
  ocop_rating: '3 sao' | '4 sao' | '5 sao' | string;
  origin: string;
  picking_standard: string;
  price_per_kg: number;
  unit: string;
  packaging: string[];
  available_qty_kg: number;
  primary_batch?: BatchInfo | null;
  sensory: string;
  brewing_guide: BrewingGuide;
  image_url: string;
}

export interface CartItem {
  product_id: string;
  product_name?: string;
  quantity_kg: number;
  unit_price?: number;
  discount_rate?: number;
  discount_amount?: number;
  subtotal?: number;
}

export interface TraceEvent {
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

export interface RelatedProductCard {
  product_id: string;
  name: string;
  subtitle: string;
  ocop_rating: string;
  origin?: string;
  price_per_kg: number;
  unit: string;
  image_url: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  agent?: 'sales_agent' | 'warehouse_agent';
  content: string;
  timestamp: string;
  latencyMs?: number;
  traces?: TraceEvent[];
  requiresLogin?: boolean;
  orderResult?: Record<string, unknown> | null;
  relatedProducts?: RelatedProductCard[];
  suggestions?: string[];
}

export interface OrderItemDetail {
  item_id: number;
  order_id: string;
  product_id: string;
  product_name: string;
  batch_id: string;
  quantity: number;
  unit: string;
  unit_price: number;
  subtotal: number;
}

export interface OrderRecord {
  order_id: string;
  customer_name: string;
  customer_phone: string;
  delivery_address: string;
  total_amount: number;
  discount_rate: number;
  discount_amount: number;
  final_amount: number;
  order_status: string;
  is_read?: boolean;
  created_at: string;
  items: OrderItemDetail[];
}

export type DashboardPeriod = '7d' | '30d' | 'quarter' | 'all';

export interface InventoryItemRow {
  product_id: string;
  name: string;
  category: string;
  ocop_rating: string;
  origin: string;
  price_per_kg: number;
  unit: string;
  batch_id: string;
  harvest_season: string;
  roast_date: string;
  expiry_date: string;
  days_in_stock: number;
  days_to_expiry: number;
  initial_qty_kg: number;
  remaining_qty_kg: number;
  safety_stock_kg: number;
  status: 'AGING_180D' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'HEALTHY';
  is_fefo_next?: boolean;
  image_url?: string;
  image_size_kb?: number;
}

export interface DashboardSummary {
  total_products: number;
  total_remaining_qty: number;
  total_inventory_value: number;
  aging_batches_count: number;
  low_stock_count: number;
  total_orders: number;
  total_revenue: number;
  total_discount: number;
  overselling_count?: number;
}

export interface DailyRevenuePoint {
  label: string;
  revenue: number;
  orders: number;
}

export interface RuntimeHealthInfo {
  status: string;
  runtime: 'local_fastapi' | 'cloudflare_edge' | string;
  database?: string;
  rag_backend?: string;
  llm_model?: string;
  products_count?: number;
  batches_count?: number;
  orders_count?: number;
}

export interface DashboardResponse {
  period?: DashboardPeriod;
  summary: DashboardSummary;
  daily_revenue?: DailyRevenuePoint[];
  fefo_threshold_days: number;
  generated_at: string;
  items: InventoryItemRow[];
}

export type ActiveTab = 'home' | 'catalog' | 'wholesale' | 'assistant' | 'my-orders';
