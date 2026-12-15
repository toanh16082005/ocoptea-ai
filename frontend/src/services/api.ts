import type {
  AuthUser,
  CartItem,
  DashboardPeriod,
  DashboardResponse,
  OrderRecord,
  RelatedProductCard,
  RuntimeHealthInfo,
  TeaProduct,
  TraceEvent,
} from '../types';

/**
 * Dual-Runtime API Base Resolver:
 * - Ở môi trường Local (`localhost` / `127.0.0.1`), nếu đang chạy Vite Preview/Dev khác cổng 8000,
 *   tự động ưu tiên Python FastAPI (`http://127.0.0.1:8000`) nếu khả dụng; ngược lại dùng relative `/api/*`.
 * - Ở môi trường Cloud Live (`*.pages.dev` hoặc tên miền thật), dùng trực tiếp Cloudflare Pages Functions (`/api/*`).
 */
let _cachedApiBase: string | null = null;

export function getApiBaseSync(): string {
  if (_cachedApiBase !== null) return _cachedApiBase;
  if (typeof window === 'undefined') return '';
  const { hostname, port } = window.location;
  const isLocal = hostname === 'localhost' || hostname === '127.0.0.1';
  if (isLocal && port && port !== '8000' && port !== '5173') {
    return 'http://127.0.0.1:8000';
  }
  return '';
}

export function apiUrl(path: string): string {
  return `${getApiBaseSync()}${path}`;
}

export async function fetchRuntimeHealth(): Promise<RuntimeHealthInfo | null> {
  const isLocal =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  const candidates = isLocal && window.location.port !== '8000'
    ? ['http://127.0.0.1:8000', '']
    : [''];

  for (const base of candidates) {
    try {
      const res = await fetch(`${base}/api/health`);
      if (res.ok) {
        _cachedApiBase = base;
        return (await res.json()) as RuntimeHealthInfo;
      }
    } catch {
      // Thử runtime kế tiếp (ví dụ fallback sang Cloudflare Pages Functions)
    }
  }
  return null;
}

export async function markOrderRead(
  token: string,
  orderId: string,
  isRead = true
): Promise<void> {
  const res = await fetch(apiUrl(`/api/orders/${encodeURIComponent(orderId)}`), {
    method: 'PATCH',
    headers: buildAuthHeaders(token),
    body: JSON.stringify({ is_read: isRead }),
  });
  if (!res.ok) throw new Error('Không thể cập nhật trạng thái đã đọc.');
}

export function formatVnd(amount: number | undefined | null): string {
  return `${Math.round(Number(amount || 0)).toLocaleString('vi-VN')}đ`;
}

export function buildAuthHeaders(token: string): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

export async function fetchProducts(): Promise<TeaProduct[]> {
  const res = await fetch(apiUrl('/api/products'));
  if (!res.ok) throw new Error('Không thể tải danh mục sản phẩm OCOP');
  const data = await res.json();
  return data.products || [];
}

export async function fetchAuthMe(token: string): Promise<AuthUser | null> {
  if (!token) return null;
  const res = await fetch(apiUrl('/api/auth/me'), { headers: buildAuthHeaders(token) });
  if (!res.ok) return null;
  const data = await res.json();
  return data.authenticated ? data.user : null;
}

export async function loginApi(
  email: string,
  password: string
): Promise<{ token: string; user: AuthUser }> {
  const res = await fetch(apiUrl('/api/auth/login'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || 'Đăng nhập thất bại.');
  return { token: data.token, user: data.user };
}

export async function registerCustomerApi(payload: {
  full_name: string;
  email: string;
  password: string;
  phone: string;
  address: string;
}): Promise<{ token: string; user: AuthUser }> {
  const res = await fetch(apiUrl('/api/auth/register'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || 'Đăng ký thất bại.');
  return { token: data.token, user: data.user };
}

export async function logoutApi(token: string): Promise<void> {
  if (!token) return;
  await fetch(apiUrl('/api/auth/logout'), {
    method: 'POST',
    headers: buildAuthHeaders(token),
  }).catch(() => { });
}

export async function fetchMyOrders(token: string): Promise<OrderRecord[]> {
  const res = await fetch(apiUrl('/api/my-orders'), { headers: buildAuthHeaders(token) });
  if (!res.ok) throw new Error('Vui lòng đăng nhập để xem đơn hàng.');
  const data = await res.json();
  return data.orders || [];
}

export async function fetchWarehouseDashboard(
  token: string,
  period: DashboardPeriod = 'all'
): Promise<DashboardResponse> {
  const res = await fetch(apiUrl(`/api/analytics?period=${encodeURIComponent(period)}`), {
    headers: buildAuthHeaders(token),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || 'Cần quyền Quản trị Hợp tác xã.');
  return data;
}

export async function fetchAllOrders(token: string): Promise<OrderRecord[]> {
  const res = await fetch(apiUrl('/api/orders'), { headers: buildAuthHeaders(token) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || 'Cần quyền Quản trị Hợp tác xã.');
  return data.orders || [];
}

export async function resetDemoDatabase(token: string): Promise<void> {
  const res = await fetch(apiUrl('/api/demo/reset-db'), {
    method: 'POST',
    headers: buildAuthHeaders(token),
  });
  if (!res.ok) throw new Error('Không thể khôi phục dữ liệu mẫu.');
}

export async function uploadProductImage(
  token: string,
  productId: string,
  imageBase64: string
): Promise<{ product_id: string; product_name: string; image_url: string; size_kb: number }> {
  const res = await fetch(apiUrl(`/api/products/${encodeURIComponent(productId)}/image`), {
    method: 'POST',
    headers: buildAuthHeaders(token),
    body: JSON.stringify({ image_base64: imageBase64 }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || 'Không thể lưu ảnh vào cơ sở dữ liệu.');
  return data;
}

export async function uploadSiteMedia(
  token: string,
  mediaKey: string,
  imageBase64: string
): Promise<{ media_key: string; image_url: string; size_kb: number }> {
  const res = await fetch(apiUrl(`/api/media/${encodeURIComponent(mediaKey)}`), {
    method: 'POST',
    headers: buildAuthHeaders(token),
    body: JSON.stringify({ image_base64: imageBase64 }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || 'Không thể lưu ảnh hệ thống vào cơ sở dữ liệu.');
  return data;
}

export async function resetChatSession(threadId: string, token: string): Promise<void> {
  await fetch(apiUrl('/api/session/reset'), {
    method: 'POST',
    headers: buildAuthHeaders(token),
    body: JSON.stringify({ thread_id: threadId }),
  });
}

export async function createRoastBatch(
  token: string,
  payload: {
    batch_id: string;
    product_id: string;
    harvest_season: string;
    roast_date: string;
    quantity_kg: number;
  }
): Promise<Record<string, unknown>> {
  const res = await fetch(apiUrl('/api/batches'), {
    method: 'POST',
    headers: buildAuthHeaders(token),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || 'Không thể nhập mẻ sao sấy mới.');
  return data;
}

export async function createDirectOrder(
  token: string,
  payload: {
    customer_name: string;
    phone: string;
    address: string;
    items: Array<{ product_id: string; quantity: number }>;
  }
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const res = await fetch(apiUrl('/api/orders'), {
    method: 'POST',
    headers: buildAuthHeaders(token),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

export interface KnowledgeDocItem {
  id: string;
  name: string;
  category: string;
  ocop_rating: string;
  origin: string;
  price_per_kg: number;
  unit: string;
  harvest_standard?: string;
  brew_temp?: string;
  source_file: string;
  excerpt: string;
}

export async function fetchKnowledgeDocs(): Promise<{
  rag_backend?: string;
  chroma_collection?: string;
  chroma_docs_count?: number;
  documents: KnowledgeDocItem[];
}> {
  const res = await fetch(apiUrl('/api/knowledge'));
  if (!res.ok) throw new Error('Không thể tải kho tri thức RAG.');
  return await res.json();
}

export async function syncKnowledgeVectorDb(
  token: string
): Promise<{ synced_documents: number; chroma_collection?: string; synced_at?: string }> {
  const res = await fetch(apiUrl('/api/knowledge/sync'), {
    method: 'POST',
    headers: buildAuthHeaders(token),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || 'Không thể đồng bộ Vector DB.');
  return data;
}

export interface StreamDonePayload {
  thread_id: string;
  current_agent: 'sales_agent' | 'warehouse_agent';
  cart: CartItem[];
  customer: Record<string, string> | null;
  last_order_result: Record<string, unknown> | null;
  llm_mode: string;
  turn_count: number;
  requires_login: boolean;
  related_products?: RelatedProductCard[];
  suggestions?: string[];
  latency_ms?: number;
}

export async function streamMultiAgentChat(params: {
  threadId: string;
  message: string;
  token: string;
  userRole: string;
  cartItems: CartItem[];
  onTrace: (event: TraceEvent) => void;
  onAgentSwitch: (agent: 'sales_agent' | 'warehouse_agent') => void;
  onToken: (chunk: string) => void;
  onDone: (payload: StreamDonePayload) => void;
}): Promise<void> {
  const resp = await fetch(apiUrl('/api/chat/stream'), {
    method: 'POST',
    headers: buildAuthHeaders(params.token),
    body: JSON.stringify({
      thread_id: params.threadId,
      message: params.message,
      user_role: params.userRole,
      cart_items: params.cartItems,
    }),
  });
  if (!resp.ok || !resp.body) {
    throw new Error(`Lỗi kết nối máy chủ (HTTP ${resp.status})`);
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split('\n\n');
    buffer = frames.pop() || '';

    for (const frame of frames) {
      let evName = 'message';
      let dataStr = '';
      for (const line of frame.split('\n')) {
        if (line.startsWith('event:')) evName = line.slice(6).trim();
        if (line.startsWith('data:')) dataStr += line.slice(5).trim();
      }
      if (!dataStr) continue;
      const data = JSON.parse(dataStr);

      if (evName === 'agent_status') {
        if (data.agent === 'warehouse_agent' || data.agent === 'sales_agent') {
          params.onAgentSwitch(data.agent);
        }
        params.onTrace({ type: 'agent_status', ...data });
      } else if (evName === 'tool_call') {
        params.onTrace({ type: 'tool_call', ...data });
      } else if (evName === 'guardrail') {
        params.onTrace({ type: 'guardrail', ...data });
      } else if (evName === 'handoff') {
        if (data.to === 'warehouse_agent' || data.to === 'sales_agent') {
          params.onAgentSwitch(data.to);
        }
        params.onTrace({ type: 'handoff', ...data });
      } else if (evName === 'token') {
        params.onToken(data.text || '');
      } else if (evName === 'done') {
        params.onDone(data as StreamDonePayload);
      }
    }
  }
}
