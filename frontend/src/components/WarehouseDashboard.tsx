import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Bot,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Cloud,
  Cpu,
  Flame,
  Image as ImageIcon,
  Leaf,
  LogOut,
  Package,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Tag,
  Terminal,
  TrendingUp,
} from 'lucide-react';
import type {
  AuthUser,
  ChatMessage,
  DashboardPeriod,
  DashboardResponse,
  InventoryItemRow,
  OrderRecord,
  RuntimeHealthInfo,
  TraceEvent,
} from '../types';
import {
  fetchAllOrders,
  fetchRuntimeHealth,
  fetchWarehouseDashboard,
  formatVnd,
  markOrderRead,
  resetDemoDatabase,
  streamMultiAgentChat,
  uploadProductImage,
  uploadSiteMedia,
} from '../services/api';

interface WarehouseDashboardProps {
  user: AuthUser;
  token: string;
  onBackToCustomerPortal: () => void;
  onLogout: () => void;
  onDatabaseChanged: () => void;
}

type BatchFilterMode = 'ALL' | 'AGING_180D' | 'LOW_STOCK';

const PERIOD_OPTIONS: { value: DashboardPeriod; label: string }[] = [
  { value: '7d', label: '7 ngày qua' },
  { value: '30d', label: '30 ngày qua' },
  { value: 'quarter', label: 'Quý này' },
  { value: 'all', label: 'Tất cả' },
];

const CATEGORY_IMG: Record<string, string> = {
  'Chè Thượng Hạng & Đỉnh Cao': '/assets/images/tea-thuong-hang.jpg',
  'Chè Đặc Sản Truyền Thống': '/assets/images/tea-truyen-thong.jpg',
  'Trà Ướp Hoa Tự Nhiên & Biến Tấu': '/assets/images/tea-uop-hoa.jpg',
  'Bộ Hộp Quà Biếu Cao Cấp': '/assets/images/tea-hop-qua.jpg',
};

const WAREHOUSE_QUICK_PROMPTS = [
  'Kiểm tra các lô chè tồn quá 6 tháng',
  'Thống kê doanh thu và tồn kho dưới mức an toàn',
  'Đề xuất phương án xả hàng ưu đãi các lô Vụ Xuân',
  'Lập báo cáo tổng hợp kho HTX hôm nay',
];

function formatOcopStars(rating: string): string {
  const m = rating.match(/(\d)/);
  return m ? `${m[1]}★ OCOP` : rating;
}

function renderMarkdown(md: string): string {
  if (!md) return '';
  let html = md.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  html = html.replace(
    /^&gt;\s?(.*)$/gm,
    '<blockquote class="my-1.5 border-l-2 border-[#C8963E] bg-[#FAF2E3] px-2.5 py-1 text-[11.5px] text-[#5B4118] rounded-r">$1</blockquote>'
  );
  html = html.replace(
    /^###\s+(.*)$/gm,
    '<h4 class="mt-2 mb-1 font-serif text-[13.5px] font-bold text-[#143625]">$1</h4>'
  );
  html = html.replace(
    /`([^`]+)`/g,
    '<code class="rounded bg-[#143625]/10 px-1 py-0.5 text-[11px] font-semibold text-[#143625]">$1</code>'
  );
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  html = html.replace(/^\s*-\s+(.*)$/gm, '<li class="ml-4 list-disc">$1</li>');
  html = html.replace(/\n/g, '<br />');
  return html;
}

export const WarehouseDashboard: React.FC<WarehouseDashboardProps> = ({
  user,
  token,
  onBackToCustomerPortal,
  onLogout,
  onDatabaseChanged,
}) => {
  const [period, setPeriod] = useState<DashboardPeriod>('all');
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<BatchFilterMode>('ALL');

  const [whMessages, setWhMessages] = useState<ChatMessage[]>([
    {
      id: 'wh-welcome',
      role: 'assistant',
      agent: 'warehouse_agent',
      content:
        'Xin chào Chủ nhiệm HTX! **Smart Warehouse Agent (Thủ kho Thông minh)** đã kết nối trực tiếp `inventory_analytics_tool` với CSDL SQLite (4 bảng: `products`, `batches`, `orders`, `order_items`).\nBạn có thể bấm các **nút hành động nhanh** trong bảng FEFO bên trái hoặc chọn lệnh phân tích phía trên để rà soát lô tồn > 180 ngày và tồn kho an toàn.',
      timestamp: 'Sẵn sàng',
    },
  ]);
  const [whInput, setWhInput] = useState('');
  const [whStreaming, setWhStreaming] = useState(false);
  const [runtimeInfo, setRuntimeInfo] = useState<RuntimeHealthInfo | null>(null);
  const [uploadingTarget, setUploadingTarget] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingUploadRef = useRef<{ kind: 'product' | 'media'; id: string; label: string } | null>(
    null
  );
  const whEndRef = useRef<HTMLDivElement>(null);
  const agentPanelRef = useRef<HTMLDivElement>(null);

  const loadData = useCallback(
    async (targetPeriod: DashboardPeriod = period) => {
      setLoading(true);
      try {
        const [dash, ords, health] = await Promise.all([
          fetchWarehouseDashboard(token, targetPeriod),
          fetchAllOrders(token),
          fetchRuntimeHealth(),
        ]);
        setDashboard(dash);
        setOrders(ords);
        if (health) setRuntimeInfo(health);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    },
    [token, period]
  );

  useEffect(() => {
    loadData(period);
  }, [period, loadData]);

  useEffect(() => {
    whEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [whMessages]);

  const fefoThreshold = dashboard?.fefo_threshold_days ?? 180;

  const filterCounts = useMemo(() => {
    const items = dashboard?.items || [];
    const aging = items.filter(
      (it) => it.remaining_qty_kg > 0 && it.days_in_stock >= fefoThreshold
    ).length;
    const lowStock = items.filter(
      (it) => it.remaining_qty_kg <= it.safety_stock_kg || it.status === 'LOW_STOCK' || it.status === 'OUT_OF_STOCK'
    ).length;
    return {
      all: items.length,
      aging,
      lowStock,
    };
  }, [dashboard, fefoThreshold]);

  const filteredBatches = useMemo(() => {
    const items = dashboard?.items || [];
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (filterMode === 'AGING_180D') {
        if (!(it.remaining_qty_kg > 0 && it.days_in_stock >= fefoThreshold)) return false;
      } else if (filterMode === 'LOW_STOCK') {
        if (
          !(
            it.remaining_qty_kg <= it.safety_stock_kg ||
            it.status === 'LOW_STOCK' ||
            it.status === 'OUT_OF_STOCK'
          )
        ) {
          return false;
        }
      }

      if (
        q &&
        !`${it.batch_id} ${it.product_id} ${it.name} ${it.harvest_season} ${it.ocop_rating}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [dashboard, search, filterMode, fefoThreshold]);

  const handleResetDb = async () => {
    if (!window.confirm('Khôi phục 28 sản phẩm & lô sao sấy về trạng thái mẫu ban đầu?')) return;
    await resetDemoDatabase(token);
    await loadData(period);
    onDatabaseChanged();
  };

  const triggerImagePicker = (kind: 'product' | 'media', id: string, label: string) => {
    pendingUploadRef.current = { kind, id, label };
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleImageFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const target = pendingUploadRef.current;
    if (!file || !target) return;

    if (file.size > 5 * 1024 * 1024) {
      setUploadNotice({
        type: 'err',
        text: 'Ảnh vượt quá 5MB. Vui lòng chọn file ảnh nhẹ hơn (.jpg, .png, .webp).',
      });
      return;
    }

    setUploadingTarget(target.id);
    setUploadNotice(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Không thể đọc file ảnh từ máy tính.'));
        reader.readAsDataURL(file);
      });

      if (target.kind === 'product') {
        const res = await uploadProductImage(token, target.id, dataUrl);
        setUploadNotice({
          type: 'ok',
          text: `Đã lưu ảnh mới cho "${res.product_name}" (${res.product_id}) trực tiếp vào CSDL SQLite (${res.size_kb} KB).`,
        });
      } else {
        const res = await uploadSiteMedia(token, target.id, dataUrl);
        setUploadNotice({
          type: 'ok',
          text: `Đã cập nhật "${target.label}" trực tiếp vào bảng site_media trong SQLite (${res.size_kb} KB).`,
        });
      }
      await loadData(period);
      onDatabaseChanged();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi tải ảnh vào SQLite.';
      setUploadNotice({ type: 'err', text: msg });
    } finally {
      setUploadingTarget(null);
      pendingUploadRef.current = null;
    }
  };

  const askWarehouseAgent = async (prompt: string, scrollToPanel = false) => {
    const clean = prompt.trim();
    if (!clean || whStreaming) return;

    if (scrollToPanel && window.innerWidth < 1024) {
      agentPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    setWhStreaming(true);
    setWhInput('');

    const now = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const botId = `wh-${Date.now()}`;

    setWhMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', content: clean, timestamp: now },
      {
        id: botId,
        role: 'assistant',
        agent: 'warehouse_agent',
        content: '',
        timestamp: now,
        traces: [],
      },
    ]);

    try {
      await streamMultiAgentChat({
        threadId: 'coop-warehouse-ops',
        message: clean,
        token,
        userRole: 'coop_admin',
        cartItems: [],
        onAgentSwitch: () => {},
        onTrace: (ev: TraceEvent) => {
          setWhMessages((prev) =>
            prev.map((m) => (m.id === botId ? { ...m, traces: [...(m.traces || []), ev] } : m))
          );
        },
        onToken: (chunk) => {
          setWhMessages((prev) =>
            prev.map((m) => (m.id === botId ? { ...m, content: m.content + chunk } : m))
          );
        },
        onDone: () => {
          loadData(period);
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi kết nối';
      setWhMessages((prev) =>
        prev.map((m) => (m.id === botId ? { ...m, content: `⚠️ ${msg}` } : m))
      );
    } finally {
      setWhStreaming(false);
    }
  };

  const handleClearanceAction = (row: InventoryItemRow) => {
    askWarehouseAgent(
      `Tạo đề xuất xả hàng ưu đãi cho lô ${row.batch_id} (${row.product_id} - ${row.name}, ${row.harvest_season}, đã lưu kho ${row.days_in_stock} ngày, còn ${row.remaining_qty_kg} ${row.unit})`,
      true
    );
  };

  const handleRoastPlanAction = (row: InventoryItemRow) => {
    askWarehouseAgent(
      `Lên kế hoạch sao sấy bổ sung cho ${row.name} (${row.product_id}, lô ${row.batch_id}, tồn hiện tại ${row.remaining_qty_kg}/${row.safety_stock_kg} ${row.unit} dưới mức tồn an toàn)`,
      true
    );
  };

  const summary = dashboard?.summary;
  const activePeriodLabel =
    PERIOD_OPTIONS.find((p) => p.value === period)?.label || 'Tất cả';

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1A1A1A]">
      {/* THANH HEADER TRÊN CÙNG CỦA DASHBOARD */}
      <header className="sticky top-0 z-40 border-b border-[#1E4A35] bg-[#143625] text-white shadow-md">
        <div className="mx-auto max-w-[1440px] px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Trái: Tiêu đề & Badge SQLite ACID */}
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#C8963E]/40 bg-[#C8963E]/15 text-[#F5D693]">
                <Leaf className="h-5 w-5" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-serif text-base font-bold leading-snug text-white sm:text-lg">
                    Dashboard Quản trị Kho FEFO &amp; Vận hành HTX Chè Thái Nguyên
                  </h1>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/35 bg-emerald-400/15 px-2.5 py-0.5 text-[10.5px] font-semibold tracking-wide text-emerald-200">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-300" />
                    {runtimeInfo?.runtime === 'cloudflare_edge' ? (
                      <>
                        <Cloud className="h-3 w-3" /> Cloudflare D1 Edge • Workers AI
                      </>
                    ) : (
                      <>
                        <Cpu className="h-3 w-3" /> Local FastAPI • LangGraph + ChromaDB + SQLite ACID
                      </>
                    )}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-emerald-100/75">
                  Quản trị viên HTX: <strong className="text-[#F5D693]">{user.full_name}</strong> ({user.email})
                  {dashboard?.generated_at ? ` • Cập nhật: ${dashboard.generated_at}` : ''}
                </p>
              </div>
            </div>

            {/* Phải: Bộ lọc thời gian + Điều hướng */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-xl border border-white/15 bg-black/20 p-1">
                <Calendar className="mr-1.5 ml-2 hidden h-3.5 w-3.5 text-[#F5D693] sm:inline" />
                {PERIOD_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => setPeriod(opt.value)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-all ${
                      period === opt.value
                        ? 'bg-[#C8963E] text-[#143625] shadow-xs'
                        : 'text-emerald-100/85 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <button
                onClick={onBackToCustomerPortal}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Quay về Cổng Khách hàng
              </button>

              <button
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-400/35 bg-red-500/20 px-3 py-1.5 text-xs font-semibold text-red-100 transition-colors hover:bg-red-500/35"
              >
                <LogOut className="h-3.5 w-3.5" />
                Đăng xuất HTX
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
        {/* Thanh công cụ phụ: Ngưỡng FEFO & nút Làm mới / Reset DB */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B665C]">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#E7E2D8] bg-white px-2.5 py-1 font-semibold text-[#143625]">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
              Kỳ thống kê: <span className="text-[#C8963E]">{activePeriodLabel}</span>
            </span>
            <span className="hidden text-[#9A9387] sm:inline">•</span>
            <span>
              Ngưỡng cảnh báo suy giảm hương cốm non:{' '}
              <strong className="text-[#1A1A1A]">&gt; {fefoThreshold} ngày (6 tháng)</strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handleImageFileSelected}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => triggerImagePicker('media', 'hero_banner', 'Ảnh nền Hero Trang chủ')}
              disabled={uploadingTarget === 'hero_banner'}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#C8963E]/50 bg-[#FAF2E3] px-3 py-1.5 text-xs font-semibold text-[#8A5A17] transition-colors hover:bg-[#C8963E] hover:text-white disabled:opacity-50"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              {uploadingTarget === 'hero_banner' ? 'Đang lưu...' : 'Đổi ảnh bìa Hero (SQLite)'}
            </button>
            <button
              onClick={() => loadData(period)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2DCD1] bg-white px-3 py-1.5 text-xs font-semibold text-[#143625] transition-colors hover:border-[#143625]/40 hover:bg-[#F5F1E9]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Làm mới SQLite
            </button>
            <button
              onClick={handleResetDb}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Khôi phục dữ liệu mẫu
            </button>
          </div>
        </div>

        {uploadNotice && (
          <div
            className={`mb-5 flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs font-semibold ${
              uploadNotice.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            <span>
              {uploadNotice.type === 'ok' ? '✅ ' : '⚠️ '}
              {uploadNotice.text}
            </span>
            <button
              type="button"
              onClick={() => setUploadNotice(null)}
              className="text-[11px] underline opacity-75 hover:opacity-100"
            >
              Đóng
            </button>
          </div>
        )}

        {/* HÀNG 1: 4 THẺ KPI THỐNG KÊ TỔNG QUAN (TỪ inventory_analytics_tool & SQL SUM/COUNT) */}
        <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {/* Thẻ 1: Tổng Doanh thu Thực tế */}
          <div className="relative overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white p-5 shadow-2xs transition-shadow hover:shadow-md">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-[#6B665C]">
                Tổng Doanh thu Thực tế
              </span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#143625]/10 text-[#143625]">
                <TrendingUp className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-2.5 font-serif text-2xl font-bold text-[#143625] sm:text-[26px]">
              {formatVnd(summary?.total_revenue)}
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[11.5px]">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                COMMIT ({activePeriodLabel})
              </span>
              <span className="text-[#7A7469]">
                Chiết khấu sỉ: <strong>{formatVnd(summary?.total_discount)}</strong>
              </span>
            </div>
            <p className="mt-1.5 border-t border-[#F2EFE8] pt-1.5 text-[11px] text-[#7A7469]">
              Tổng giá trị hàng tồn kho: <strong className="text-[#1A1A1A]">{formatVnd(summary?.total_inventory_value)}</strong>
            </p>
          </div>

          {/* Thẻ 2: Đơn hàng Thành công (ACID) */}
          <div className="relative overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white p-5 shadow-2xs transition-shadow hover:shadow-md">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-[#6B665C]">
                Đơn hàng Thành công (ACID)
              </span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-2.5 font-serif text-2xl font-bold text-[#1A1A1A] sm:text-[26px]">
              {summary?.total_orders ?? 0} <span className="font-sans text-sm font-semibold text-[#6B665C]">đơn hàng</span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11.5px]">
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-bold text-emerald-800">
                <ShieldCheck className="h-3 w-3" />
                Overselling = {summary?.overselling_count ?? 0}
              </span>
              <span className="text-[#7A7469]">Trừ kho nguyên tử FEFO</span>
            </div>
            <p className="mt-1.5 border-t border-[#F2EFE8] pt-1.5 text-[11px] text-[#7A7469]">
              Tổng tồn khả dụng:{' '}
              <strong className="text-[#143625]">
                {summary?.total_remaining_qty ?? 0} kg/hộp
              </strong>{' '}
              ({summary?.total_products ?? 28} dòng trà)
            </p>
          </div>

          {/* Thẻ 3: Cảnh báo Tồn An toàn (Safety Stock) */}
          <div
            onClick={() => setFilterMode(filterMode === 'LOW_STOCK' ? 'ALL' : 'LOW_STOCK')}
            className={`cursor-pointer rounded-2xl border border-[#E7E2D8] border-l-4 border-l-amber-500 bg-white p-5 shadow-2xs transition-all hover:shadow-md ${
              filterMode === 'LOW_STOCK' ? 'ring-2 ring-amber-400/60' : ''
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-amber-800">
                Cảnh báo Tồn An toàn (Safety Stock)
              </span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                <Package className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-2.5 font-serif text-2xl font-bold text-amber-800 sm:text-[26px]">
              {summary?.low_stock_count ?? 0}{' '}
              <span className="font-sans text-sm font-semibold text-amber-700/80">
                / {summary?.total_products ?? 28} dòng trà
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between text-[11.5px]">
              <span className="rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-800">
                Cần lên kế hoạch sao bổ sung
              </span>
            </div>
            <p className="mt-1.5 border-t border-[#F2EFE8] pt-1.5 text-[11px] text-[#7A7469]">
              Bấm vào thẻ để lọc nhanh các lô dưới ngưỡng an toàn
            </p>
          </div>

          {/* Thẻ 4: Lô Tồn kho > 180 Ngày (6 Tháng) */}
          <div
            onClick={() => setFilterMode(filterMode === 'AGING_180D' ? 'ALL' : 'AGING_180D')}
            className={`cursor-pointer rounded-2xl border border-[#E7E2D8] border-l-4 border-l-red-500 bg-white p-5 shadow-2xs transition-all hover:shadow-md ${
              filterMode === 'AGING_180D' ? 'ring-2 ring-red-400/60' : ''
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-red-700">
                Lô Tồn kho &gt; 180 Ngày (6 Tháng)
              </span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-red-600">
                <AlertTriangle className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-2.5 font-serif text-2xl font-bold text-red-700 sm:text-[26px]">
              {summary?.aging_batches_count ?? 0}{' '}
              <span className="font-sans text-sm font-semibold text-red-600/80">mẻ sao sấy</span>
            </div>
            <div className="mt-2 flex items-center justify-between text-[11.5px]">
              <span className="rounded-full bg-red-50 px-2 py-0.5 font-semibold text-red-700">
                Nguy cơ giảm hương cốm non
              </span>
            </div>
            <p className="mt-1.5 border-t border-[#F2EFE8] pt-1.5 text-[11px] text-[#7A7469]">
              Ưu tiên xuất FEFO &amp; đẩy mạnh xả hàng ưu đãi
            </p>
          </div>
        </section>

        {/* HÀNG 2: CỘT TRÁI 70% (BẢNG FEFO) + CỘT PHẢI 30% (SMART WAREHOUSE AGENT) */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-10">
          {/* CỘT TRÁI (70% -> 7/10): BẢNG GIÁM SÁT LÔ SAO SẤY THEO NGUYÊN TẮC FEFO */}
          <div className="flex flex-col rounded-2xl border border-[#E7E2D8] bg-white shadow-2xs lg:col-span-7">
            {/* Đầu bảng: Tiêu đề, ô tìm kiếm & nút lọc nhanh */}
            <div className="border-b border-[#EFECE6] p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-serif text-lg font-bold text-[#143625]">
                      Bảng Giám sát Lô sao sấy theo nguyên tắc FEFO
                    </h2>
                    <span className="rounded-full bg-[#FAF2E3] px-2.5 py-0.5 text-[10.5px] font-bold text-[#9A6B27]">
                      First Expired, First Out
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#6B665C]">
                    Tự động sắp xếp hạn tối ưu &amp; ngày sao sấy cũ nhất lên đầu (Bảng{' '}
                    <code className="rounded bg-[#FAF8F5] px-1 text-[#143625]">batches</code> JOIN{' '}
                    <code className="rounded bg-[#FAF8F5] px-1 text-[#143625]">products</code>).
                  </p>
                </div>

                {/* Ô tìm kiếm */}
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#8A8478]" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Tìm Mã Lô, tên trà, mã SP..."
                    className="w-full rounded-xl border border-[#E2DCD1] bg-[#FAF8F5] py-2 pr-3 pl-8.5 text-xs outline-none transition-colors focus:border-[#143625] focus:bg-white"
                  />
                </div>
              </div>

              {/* Cụm nút lọc nhanh dạng Pill */}
              <div className="mt-3.5 flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setFilterMode('ALL')}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-all ${
                    filterMode === 'ALL'
                      ? 'border-[#143625] bg-[#143625] text-white'
                      : 'border-[#E2DCD1] bg-[#FAF8F5] text-[#4A4740] hover:border-[#143625]/40'
                  }`}
                >
                  Tất cả lô
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10.5px] ${
                      filterMode === 'ALL' ? 'bg-white/20 text-white' : 'bg-[#E7E2D8] text-[#1A1A1A]'
                    }`}
                  >
                    {filterCounts.all}
                  </span>
                </button>

                <button
                  onClick={() => setFilterMode('AGING_180D')}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-all ${
                    filterMode === 'AGING_180D'
                      ? 'border-red-600 bg-red-600 text-white'
                      : 'border-red-200 bg-red-50/70 text-red-700 hover:bg-red-100/80'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" />
                  Lô tồn &gt; 180 ngày
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10.5px] ${
                      filterMode === 'AGING_180D'
                        ? 'bg-white/20 text-white'
                        : 'bg-red-200/80 text-red-900'
                    }`}
                  >
                    {filterCounts.aging}
                  </span>
                </button>

                <button
                  onClick={() => setFilterMode('LOW_STOCK')}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-all ${
                    filterMode === 'LOW_STOCK'
                      ? 'border-[#C8963E] bg-[#C8963E] text-white'
                      : 'border-amber-200 bg-amber-50/80 text-amber-800 hover:bg-amber-100'
                  }`}
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Dưới Safety Stock
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10.5px] ${
                      filterMode === 'LOW_STOCK'
                        ? 'bg-white/20 text-white'
                        : 'bg-amber-200/80 text-amber-900'
                    }`}
                  >
                    {filterCounts.lowStock}
                  </span>
                </button>
              </div>
            </div>

            {/* Bảng dữ liệu 6 cột chuẩn FEFO */}
            <div className="max-h-[600px] overflow-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 z-10 border-b border-[#E7E2D8] bg-[#FAF8F5] text-[10.5px] font-bold uppercase tracking-wider text-[#6B665C]">
                  <tr>
                    <th className="px-3.5 py-3">Mã Lô (Batch ID)</th>
                    <th className="px-3.5 py-3">Sản phẩm &amp; Chuẩn OCOP</th>
                    <th className="px-3.5 py-3">Vụ thu hoạch</th>
                    <th className="px-3.5 py-3">Ngày sao sấy &amp; Hạn tối ưu</th>
                    <th className="px-3.5 py-3">Tồn khả dụng (kg)</th>
                    <th className="px-3.5 py-3">Trạng thái &amp; Hành động</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0ECE4]">
                  {filteredBatches.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-sm text-[#7A7469]">
                        Không tìm thấy lô sao sấy nào khớp bộ lọc hiện tại.
                      </td>
                    </tr>
                  ) : (
                    filteredBatches.map((row) => {
                      const isAging = row.remaining_qty_kg > 0 && row.days_in_stock >= fefoThreshold;
                      const isNearAging =
                        row.remaining_qty_kg > 0 &&
                        row.days_in_stock >= 120 &&
                        row.days_in_stock < fefoThreshold;
                      const isLowStock =
                        row.remaining_qty_kg <= row.safety_stock_kg ||
                        row.status === 'LOW_STOCK' ||
                        row.status === 'OUT_OF_STOCK';
                      const isSpring = row.harvest_season.toLowerCase().includes('xuân');

                      const ratioPct = Math.min(
                        100,
                        Math.max(
                          0,
                          row.initial_qty_kg > 0
                            ? Math.round((row.remaining_qty_kg / row.initial_qty_kg) * 100)
                            : 0
                        )
                      );
                      const safetyPct = Math.min(
                        100,
                        Math.max(
                          0,
                          row.initial_qty_kg > 0
                            ? Math.round((row.safety_stock_kg / row.initial_qty_kg) * 100)
                            : 25
                        )
                      );

                      const barColor =
                        row.remaining_qty_kg <= 0
                          ? 'bg-red-600'
                          : isLowStock
                          ? 'bg-amber-500'
                          : isAging
                          ? 'bg-orange-500'
                          : 'bg-emerald-600';

                      return (
                        <tr
                          key={row.batch_id}
                          className={`align-top transition-colors hover:bg-[#FAF8F5]/90 ${
                            isAging ? 'bg-red-50/20' : isLowStock ? 'bg-amber-50/25' : ''
                          }`}
                        >
                          {/* Cột 1: Mã Lô (Batch ID) + Nhãn Ưu tiên xuất FEFO */}
                          <td className="px-3.5 py-3 whitespace-nowrap">
                            <code className="block font-mono text-[11px] font-bold text-[#143625]">
                              {row.batch_id}
                            </code>
                            {row.is_fefo_next && (
                              <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                                Ưu tiên xuất FEFO
                              </span>
                            )}
                          </td>

                          {/* Cột 2: Sản phẩm & Chuẩn OCOP (Ảnh BLOB từ SQLite + Nút Đổi ảnh) */}
                          <td className="px-3.5 py-3">
                            <div className="flex items-start gap-2.5">
                              <div className="flex shrink-0 flex-col items-center gap-1">
                                <img
                                  src={
                                    row.image_url ||
                                    CATEGORY_IMG[row.category] ||
                                    '/assets/images/tea-thuong-hang.jpg'
                                  }
                                  alt={row.name}
                                  className="mt-0.5 h-10 w-12 rounded-lg border border-[#E7E2D8] object-cover"
                                />
                                <button
                                  type="button"
                                  disabled={uploadingTarget === row.product_id}
                                  onClick={() =>
                                    triggerImagePicker('product', row.product_id, row.name)
                                  }
                                  title="Tải ảnh mới từ máy tính và lưu trực tiếp dạng BLOB vào SQLite"
                                  className="inline-flex items-center gap-0.5 rounded border border-[#E2DCD1] bg-[#FAF8F5] px-1.5 py-0.5 text-[9.5px] font-semibold text-[#143625] transition-colors hover:border-[#C8963E] hover:bg-[#FAF2E3] disabled:opacity-50"
                                >
                                  <Camera className="h-2.5 w-2.5" />
                                  {uploadingTarget === row.product_id ? '...' : 'Đổi ảnh'}
                                </button>
                              </div>
                              <div className="min-w-[145px]">
                                <div className="font-semibold leading-snug text-[#1A1A1A]">
                                  {row.name}
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                  <span className="rounded bg-[#FAF2E3] px-1.5 py-0.5 text-[10px] font-bold text-[#9A6B27]">
                                    {formatOcopStars(row.ocop_rating)}
                                  </span>
                                  <span className="font-mono text-[10px] text-[#7A7469]">
                                    {row.product_id}
                                  </span>
                                  {typeof row.image_size_kb === 'number' && row.image_size_kb > 0 && (
                                    <span className="rounded bg-emerald-50 px-1 py-0.5 text-[9.5px] font-medium text-emerald-700">
                                      DB {row.image_size_kb}KB
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Cột 3: Vụ thu hoạch */}
                          <td className="px-3.5 py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold ${
                                isSpring
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                  : 'border-amber-200 bg-amber-50 text-amber-800'
                              }`}
                            >
                              {isSpring ? '🌱' : '🍂'} {row.harvest_season}
                            </span>
                          </td>

                          {/* Cột 4: Ngày sao sấy & Hạn tối ưu */}
                          <td className="px-3.5 py-3 whitespace-nowrap">
                            <div className="text-[11px] text-[#4A4740]">
                              Sao: <strong className="text-[#1A1A1A]">{row.roast_date}</strong>
                            </div>
                            <div className="text-[11px] text-[#7A7469]">
                              Hạn tối ưu: {row.expiry_date}
                            </div>
                            <div
                              className={`mt-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-bold ${
                                isAging
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-[#F3EFE7] text-[#143625]'
                              }`}
                            >
                              <Clock className="h-3 w-3" />
                              {row.days_in_stock} ngày lưu kho
                            </div>
                          </td>

                          {/* Cột 5: Tồn khả dụng (kg) kèm Progress Bar so với Safety Stock */}
                          <td className="px-3.5 py-3">
                            <div className="min-w-[125px]">
                              <div className="flex items-baseline justify-between gap-1">
                                <span className="text-xs font-bold text-[#143625]">
                                  {row.remaining_qty_kg}{' '}
                                  <span className="font-normal text-[#6B665C]">
                                    / {row.initial_qty_kg} {row.unit}
                                  </span>
                                </span>
                                <span className="text-[10px] font-semibold text-[#7A7469]">
                                  {ratioPct}%
                                </span>
                              </div>
                              {/* Progress Bar + vạch ngưỡng Safety Stock */}
                              <div className="relative mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#ECE7DD]">
                                <div
                                  className={`h-full rounded-full transition-all ${barColor}`}
                                  style={{ width: `${ratioPct}%` }}
                                />
                                <div
                                  title={`Ngưỡng Safety Stock: ${row.safety_stock_kg} ${row.unit}`}
                                  className="absolute top-0 bottom-0 w-0.5 bg-[#1A1A1A]/75"
                                  style={{ left: `${safetyPct}%` }}
                                />
                              </div>
                              <div className="mt-1 flex items-center justify-between text-[10px] text-[#7A7469]">
                                <span>Safety Stock: {row.safety_stock_kg} {row.unit}</span>
                              </div>
                            </div>
                          </td>

                          {/* Cột 6: Trạng thái & Hành động */}
                          <td className="px-3.5 py-3">
                            <div className="flex min-w-[175px] flex-col items-start gap-1.5">
                              {isAging && (
                                <>
                                  <span className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-50 px-2.5 py-0.5 text-[10.5px] font-bold text-red-700">
                                    🔴 Quá 6 tháng - Nguy cơ giảm hương
                                  </span>
                                  <button
                                    type="button"
                                    disabled={whStreaming}
                                    onClick={() => handleClearanceAction(row)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-[#C8963E]/60 bg-[#FAF2E3] px-2.5 py-1 text-[10.5px] font-bold text-[#8A5A17] transition-colors hover:bg-[#C8963E] hover:text-white disabled:opacity-50"
                                  >
                                    <Tag className="h-3 w-3" />
                                    Tạo đề xuất xả hàng ưu đãi
                                  </button>
                                </>
                              )}

                              {isLowStock && (
                                <>
                                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[10.5px] font-bold text-amber-800">
                                    🟡 {row.remaining_qty_kg <= 0 ? 'Hết hàng tồn' : 'Dưới mức tồn an toàn'}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={whStreaming}
                                    onClick={() => handleRoastPlanAction(row)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-[#143625]/35 bg-[#143625]/5 px-2.5 py-1 text-[10.5px] font-bold text-[#143625] transition-colors hover:bg-[#143625] hover:text-white disabled:opacity-50"
                                  >
                                    <Flame className="h-3 w-3" />
                                    Lên kế hoạch sao sấy
                                  </button>
                                </>
                              )}

                              {!isAging && isNearAging && !isLowStock && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[10.5px] font-bold text-amber-800">
                                  🟡 Sắp tới hạn 180 ngày ({row.days_in_stock} ngày)
                                </span>
                              )}

                              {!isAging && !isNearAging && !isLowStock && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-800">
                                  🟢 Mới sao — Đạt chuẩn hương vị
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* CỘT PHẢI (30% -> 3/10): TRỢ LÝ THỦ KHO THÔNG MINH (SMART WAREHOUSE AGENT) */}
          <div
            ref={agentPanelRef}
            className="flex h-[715px] flex-col overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-2xs lg:col-span-3"
          >
            {/* Header Smart Warehouse Agent */}
            <div className="bg-[#143625] px-4 py-3.5 text-white">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-orange-300/35 bg-orange-400/20 text-orange-200">
                    <Bot className="h-4.5 w-4.5" />
                  </span>
                  <div>
                    <div className="text-xs font-bold text-white">
                      🟠 Smart Warehouse Agent
                    </div>
                    <div className="text-[10.5px] text-emerald-200/90">
                      Thủ kho Thông minh • SSE Streaming
                    </div>
                  </div>
                </div>
                <span className="rounded-full border border-emerald-300/30 bg-emerald-400/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                  Live
                </span>
              </div>

              <div className="mt-2.5 flex items-center gap-1.5 rounded-lg bg-black/25 px-2.5 py-1.5 font-mono text-[10px] text-[#F5D693]">
                <Terminal className="h-3 w-3 shrink-0" />
                <span className="truncate">tool: inventory_analytics_tool (ACID R/W)</span>
              </div>
            </div>

            {/* Các nút lệnh phân tích nhanh (Quick Prompts) cho Chủ HTX */}
            <div className="border-b border-[#EFECE6] bg-[#FAF8F5] px-3 py-2.5">
              <div className="mb-1.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#8A8478]">
                <Sparkles className="h-3 w-3 text-[#C8963E]" />
                Lệnh phân tích nhanh cho Chủ HTX
              </div>
              <div className="flex flex-wrap gap-1.5">
                {WAREHOUSE_QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={whStreaming}
                    onClick={() => askWarehouseAgent(q)}
                    className="rounded-lg border border-[#E2DCD1] bg-white px-2.5 py-1 text-left text-[11px] font-medium text-[#143625] transition-colors hover:border-[#C8963E] hover:bg-[#FAF2E3]/60 disabled:opacity-50"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            {/* Khung hội thoại SSE + Tool Trace Log */}
            <div className="flex-1 space-y-3 overflow-y-auto p-3.5 text-xs">
              {whMessages.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-xl p-3 leading-relaxed ${
                    m.role === 'user'
                      ? 'ml-6 bg-[#143625] text-white shadow-2xs'
                      : 'border border-[#E7E2D8] bg-[#FAF8F5] text-[#1A1A1A]'
                  }`}
                >
                  {m.traces && m.traces.length > 0 && (
                    <div className="mb-2 space-y-1 rounded-lg border border-[#E5DEC9] bg-[#F4EFE4] p-2 font-mono text-[10px] text-[#5B4118]">
                      {m.traces.map((t, i) => (
                        <div key={i} className="leading-snug">
                          {t.type === 'tool_call' && (
                            <div>
                              🛠️ <strong>{t.tool}</strong>: {t.summary || 'Đang truy vấn SQLite...'}
                            </div>
                          )}
                          {t.type === 'handoff' && (
                            <div>
                              🔀 Handoff: {t.from} → {t.to}
                            </div>
                          )}
                          {t.type === 'agent_status' && t.message && (
                            <div className="text-[#143625]">⚙️ {t.message}</div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  <div
                    dangerouslySetInnerHTML={{
                      __html: m.content
                        ? renderMarkdown(m.content)
                        : '<span class="text-[#8A8478]">Đang chạy inventory_analytics_tool trên SQLite...</span>',
                    }}
                  />
                  <div
                    className={`mt-1.5 text-right text-[10px] ${
                      m.role === 'user' ? 'text-emerald-200/75' : 'text-[#8A8478]'
                    }`}
                  >
                    {m.timestamp}
                  </div>
                </div>
              ))}
              <div ref={whEndRef} />
            </div>

            {/* Ô nhập lệnh cho Warehouse Agent */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                askWarehouseAgent(whInput);
              }}
              className="flex gap-2 border-t border-[#E7E2D8] bg-white p-2.5"
            >
              <input
                type="text"
                value={whInput}
                onChange={(e) => setWhInput(e.target.value)}
                placeholder="Hỏi Thủ kho AI (vd: lô tồn > 6 tháng)..."
                disabled={whStreaming}
                className="flex-1 rounded-xl border border-[#E2DCD1] bg-[#FAF8F5] px-3 py-2 text-xs outline-none focus:border-[#143625] focus:bg-white"
              />
              <button
                type="submit"
                disabled={whStreaming || !whInput.trim()}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#143625] text-white transition-colors hover:bg-[#1A1A1A] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        </section>

        {/* HÀNG 3A: BIỂU ĐỒ DOANH THU THỜI GIAN THỰC (SQLITE / CLOUDFLARE D1) */}
        <section className="mt-6 rounded-2xl border border-[#E7E2D8] bg-white p-5 shadow-2xs">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#143625]/10 text-[#143625]">
                <BarChart3 className="h-4 w-4" />
              </span>
              <div>
                <h2 className="font-serif text-lg font-bold text-[#143625]">
                  Biểu đồ Doanh thu Thực tế theo Ngày ({activePeriodLabel})
                </h2>
                <p className="text-xs text-[#6B665C]">
                  Tổng hợp trực tiếp từ các đơn hàng đã COMMIT trên{' '}
                  {runtimeInfo?.runtime === 'cloudflare_edge' ? 'Cloudflare D1' : 'SQLite Local'}.
                </p>
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-[#7A7469]">Tổng doanh thu kỳ chọn</div>
              <div className="font-serif text-lg font-bold text-[#143625]">
                {formatVnd(summary?.total_revenue)}
              </div>
            </div>
          </div>

          {dashboard?.daily_revenue && dashboard.daily_revenue.length > 0 ? (
            (() => {
              const pts = dashboard.daily_revenue!;
              const maxRev = Math.max(...pts.map((p) => p.revenue), 1);
              return (
                <div className="grid grid-cols-2 gap-3 pt-2 sm:grid-cols-3 md:grid-cols-6">
                  {pts.map((pt) => {
                    const hPct = Math.max(12, Math.round((pt.revenue / maxRev) * 100));
                    return (
                      <div
                        key={pt.label}
                        className="flex flex-col items-center rounded-xl border border-[#EFECE6] bg-[#FAF8F5] p-3"
                      >
                        <div className="mb-1 text-[11px] font-bold text-[#143625]">
                          {formatVnd(pt.revenue)}
                        </div>
                        <div className="flex h-28 w-full items-end justify-center px-3">
                          <div
                            style={{ height: `${hPct}%` }}
                            className="w-10 rounded-t-lg bg-gradient-to-t from-[#143625] to-[#C8963E] shadow-2xs transition-all"
                            title={`${pt.label}: ${formatVnd(pt.revenue)} (${pt.orders} đơn)`}
                          />
                        </div>
                        <div className="mt-2 font-mono text-[10.5px] font-semibold text-[#4A4740]">
                          {pt.label}
                        </div>
                        <div className="text-[10px] text-[#7A7469]">{pt.orders} đơn ACID</div>
                      </div>
                    );
                  })}
                </div>
              );
            })()
          ) : (
            <div className="rounded-xl border border-dashed border-[#E2DCD1] bg-[#FAF8F5] py-8 text-center text-xs text-[#7A7469]">
              Chưa có dữ liệu doanh thu trong khoảng thời gian &quot;{activePeriodLabel}&quot;.
            </div>
          )}
        </section>

        {/* HÀNG 3B: BẢNG LỊCH SỬ ĐƠN HÀNG ACID + ĐÁNH DẤU ĐÃ ĐỌC (is_read) */}
        <section className="mt-6 rounded-2xl border border-[#E7E2D8] bg-white p-5 shadow-2xs">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-lg font-bold text-[#143625]">
                Lịch sử Đơn hàng đã COMMIT (ACID Transactions)
              </h2>
              <p className="text-xs text-[#6B665C]">
                Theo dõi chi tiết các lô FEFO đã tự động khấu trừ và đánh dấu tiếp nhận đơn hàng.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {orders.filter((o) => !o.is_read).length > 0 && (
                <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">
                  🔔 {orders.filter((o) => !o.is_read).length} đơn mới chưa đọc
                </span>
              )}
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                {orders.length} đơn đã ghi nhận
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-[#E7E2D8] bg-[#FAF8F5] text-[10.5px] font-bold uppercase tracking-wider text-[#6B665C]">
                <tr>
                  <th className="px-3.5 py-2.5">Mã Đơn</th>
                  <th className="px-3.5 py-2.5">Khách hàng</th>
                  <th className="px-3.5 py-2.5">Địa chỉ giao</th>
                  <th className="px-3.5 py-2.5">Lô FEFO đã xuất</th>
                  <th className="px-3.5 py-2.5">Chiết khấu sỉ</th>
                  <th className="px-3.5 py-2.5">Tổng thanh toán</th>
                  <th className="px-3.5 py-2.5">Tiếp nhận</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0ECE4]">
                {orders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[#7A7469]">
                      Chưa có đơn hàng nào. Hãy bấm &quot;Quay về Cổng Khách hàng&quot; để đặt thử đơn
                      qua Trợ lý AI, sau đó quay lại đây xem tồn kho trừ tự động theo nguyên tắc FEFO!
                    </td>
                  </tr>
                ) : (
                  orders.map((o) => (
                    <tr
                      key={o.order_id}
                      className={`hover:bg-[#FAF8F5]/70 ${!o.is_read ? 'bg-amber-50/35' : ''}`}
                    >
                      <td className="px-3.5 py-3 font-mono font-bold text-[#143625]">
                        <div className="flex items-center gap-1.5">
                          <span>{o.order_id}</span>
                          {!o.is_read && (
                            <span className="rounded bg-amber-500 px-1.5 py-0.5 font-sans text-[9.5px] font-bold text-white">
                              MỚI
                            </span>
                          )}
                        </div>
                        <span className="block font-sans text-[10px] font-normal text-[#7A7469]">
                          {o.created_at}
                        </span>
                      </td>
                      <td className="px-3.5 py-3">
                        <strong>{o.customer_name}</strong>
                        <span className="block text-[#7A7469]">{o.customer_phone}</span>
                      </td>
                      <td className="px-3.5 py-3 text-[#4A4740]">{o.delivery_address}</td>
                      <td className="px-3.5 py-3">
                        {o.items.map((it) => (
                          <div key={it.item_id} className="mb-0.5">
                            <code className="rounded bg-[#143625]/10 px-1 py-0.5 font-mono text-[10.5px] font-bold text-[#143625]">
                              {it.batch_id}
                            </code>{' '}
                            — {it.product_name} (
                            <strong>
                              {it.quantity} {it.unit}
                            </strong>
                            )
                          </div>
                        ))}
                      </td>
                      <td className="px-3.5 py-3 font-medium text-[#9A6B27]">
                        {Math.round(o.discount_rate * 100)}% (-{formatVnd(o.discount_amount)})
                      </td>
                      <td className="px-3.5 py-3 font-bold text-[#143625]">
                        {formatVnd(o.final_amount)}
                      </td>
                      <td className="px-3.5 py-3 whitespace-nowrap">
                        {o.is_read ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10.5px] font-semibold text-emerald-700">
                            <Check className="h-3 w-3" /> Đã đọc
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={async () => {
                              await markOrderRead(token, o.order_id, true);
                              setOrders((prev) =>
                                prev.map((x) =>
                                  x.order_id === o.order_id ? { ...x, is_read: true } : x
                                )
                              );
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#143625]/30 bg-white px-2.5 py-1 text-[10.5px] font-semibold text-[#143625] hover:bg-[#143625] hover:text-white"
                          >
                            <Check className="h-3 w-3" /> Đánh dấu đã đọc
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
};
