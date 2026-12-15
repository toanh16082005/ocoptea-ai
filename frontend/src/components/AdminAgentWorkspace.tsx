import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Command,
  Flame,
  GitBranch,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Tag,
  Wrench,
} from 'lucide-react';
import type { DashboardResponse, InventoryItemRow, TraceEvent } from '../types';
import type { LiveTraceTimelineItem } from '../data/adminMockData';
import { formatVnd } from '../services/api';
import { AgentTraceViewer } from './AgentTraceViewer';

export type RichWidgetType =
  | 'aging_fefo_table'
  | 'revenue_chart'
  | 'low_stock_table'
  | 'acid_handoff_card'
  | null;

export interface AdminWorkspaceMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  traces?: TraceEvent[];
  widgetType?: RichWidgetType;
  acidSimulation?: {
    orderId: string;
    productId: string;
    productName: string;
    requestedQty: number;
    status: 'COMMIT' | 'ROLLBACK';
    deductedBatches: Array<{ batch_id: string; deducted_qty: number; remaining_after: number }>;
    finalAmount?: number;
    discountPercent?: number;
  };
}

interface AdminAgentWorkspaceProps {
  dashboard: DashboardResponse;
  messages: AdminWorkspaceMessage[];
  agentPhase: 'ready' | 'handoff' | 'querying';
  streaming: boolean;
  timeline: LiveTraceTimelineItem[];
  activeTraceNode: 'user' | 'sales_agent' | 'warehouse_agent' | 'tools_node';
  discountedBatches: Record<string, boolean>;
  roastScheduledProducts: Record<string, boolean>;
  onSendCommand: (prompt: string, forcedWidget?: RichWidgetType) => void;
  onSimulateHandoff: () => void;
  onApplyClearanceDiscount: (batch: InventoryItemRow) => void;
  onScheduleRoast: (batch: InventoryItemRow) => void;
  onResetChat: () => void;
}

const SLASH_COMMANDS = [
  {
    cmd: '/kiemkho',
    label: 'Rà soát toàn bộ kho & cảnh báo FEFO',
    prompt: 'Kiểm tra các lô chè tồn quá 6 tháng (> 180 ngày) và cảnh báo FEFO',
    widget: 'aging_fefo_table' as RichWidgetType,
  },
  {
    cmd: '/xahang',
    label: 'Lập danh sách lô > 180 ngày đề xuất xả kho 15%',
    prompt: 'Tạo đề xuất xả hàng ưu đãi 15% cho các lô chè lưu kho vượt quá 180 ngày',
    widget: 'aging_fefo_table' as RichWidgetType,
  },
  {
    cmd: '/doanhthu',
    label: 'Báo cáo doanh thu & xuất nhập tồn HTX',
    prompt: 'Thống kê doanh thu và tổng hợp xuất nhập tồn kho HTX hôm nay',
    widget: 'revenue_chart' as RichWidgetType,
  },
  {
    cmd: '/safetystock',
    label: 'Kiểm tra các dòng trà dưới mức tồn an toàn',
    prompt: 'Kiểm tra các sản phẩm dưới mức tồn an toàn Safety Stock và lên kế hoạch sao sấy',
    widget: 'low_stock_table' as RichWidgetType,
  },
  {
    cmd: '/handoff',
    label: 'Mô phỏng Agent Handoff chốt đơn FEFO ACID',
    prompt: '__SIMULATE_HANDOFF__',
    widget: 'acid_handoff_card' as RichWidgetType,
  },
];

function renderMarkdown(md: string): string {
  if (!md) return '';
  let html = md.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  html = html.replace(
    /^&gt;\s?(.*)$/gm,
    '<blockquote class="my-2 border-l-2 border-[#D97706] bg-amber-50/80 px-3 py-1.5 text-xs text-[#78350F] rounded-r-lg">$1</blockquote>'
  );
  html = html.replace(
    /^###\s+(.*)$/gm,
    '<h4 class="mt-2 mb-1.5 font-serif text-sm font-bold text-[#1B4332]">$1</h4>'
  );
  html = html.replace(
    /`([^`]+)`/g,
    '<code class="rounded bg-[#1B4332]/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#1B4332]">$1</code>'
  );
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  html = html.replace(/^\s*-\s+(.*)$/gm, '<li class="ml-4 list-disc">$1</li>');
  html = html.replace(/\n/g, '<br />');
  return html;
}

const ToolCallAccordion: React.FC<{ traces: TraceEvent[] }> = ({ traces }) => {
  const [open, setOpen] = useState(false);
  const calls = traces.filter((t) => t.type === 'tool_call' || t.type === 'handoff');
  if (calls.length === 0) return null;

  return (
    <div className="mb-3 overflow-hidden rounded-xl border border-[#DCE6DF] bg-[#F3F7F4]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-3 py-2 text-left text-[11px] font-bold text-[#1B4332] hover:bg-[#E7F0EA]"
      >
        <span className="flex items-center gap-1.5">
          <Wrench className="h-3.5 w-3.5 text-[#2D6A4F]" />
          Nhật ký thực thi:{' '}
          {calls
            .map((c) => (c.type === 'handoff' ? `Handoff(${c.from}→${c.to})` : c.tool))
            .join(' • ')}
        </span>
        {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
      </button>
      {open && (
        <div className="space-y-1.5 border-t border-[#DCE6DF] bg-[#152A20] p-3 font-mono text-[10.5px] text-emerald-100">
          {calls.map((c, idx) => (
            <div key={idx}>
              {c.type === 'handoff' ? (
                <div className="text-amber-300">
                  🔀 Handoff: {c.from} → {c.to} | {c.reason}
                </div>
              ) : (
                <div>
                  <span className="font-bold text-amber-300">🛠️ {c.tool}</span>{' '}
                  <span className="text-emerald-200/80">{JSON.stringify(c.args || {})}</span>
                  <div className="text-emerald-300">↳ {c.summary || 'Executed OK'}</div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const AdminAgentWorkspace: React.FC<AdminAgentWorkspaceProps> = ({
  dashboard,
  messages,
  agentPhase,
  streaming,
  timeline,
  activeTraceNode,
  discountedBatches,
  roastScheduledProducts,
  onSendCommand,
  onSimulateHandoff,
  onApplyClearanceDiscount,
  onScheduleRoast,
  onResetChat,
}) => {
  const [showLiveTrace, setShowLiveTrace] = useState(false);
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const agingBatches = useMemo(
    () =>
      dashboard.items
        .filter((b) => b.remaining_qty_kg > 0 && b.days_in_stock > dashboard.fefo_threshold_days)
        .sort((a, b) => b.days_in_stock - a.days_in_stock),
    [dashboard]
  );

  const lowStockBatches = useMemo(
    () =>
      dashboard.items.filter(
        (b) => b.remaining_qty_kg <= b.safety_stock_kg || b.status === 'LOW_STOCK' || b.status === 'OUT_OF_STOCK'
      ),
    [dashboard]
  );

  const slashSuggestions = useMemo(() => {
    if (!input.startsWith('/')) return [];
    const q = input.trim().toLowerCase();
    return SLASH_COMMANDS.filter((c) => c.cmd.startsWith(q) || c.label.toLowerCase().includes(q.slice(1)));
  }, [input]);

  const handleRunSlash = (item: (typeof SLASH_COMMANDS)[number]) => {
    setInput('');
    if (item.prompt === '__SIMULATE_HANDOFF__') {
      onSimulateHandoff();
    } else {
      onSendCommand(item.prompt, item.widget);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || streaming) return;
    if (trimmed.startsWith('/')) {
      const exact = SLASH_COMMANDS.find((c) => c.cmd === trimmed.toLowerCase());
      if (exact) {
        handleRunSlash(exact);
        return;
      }
    }
    setInput('');
    onSendCommand(trimmed);
  };

  const phaseBadge =
    agentPhase === 'handoff'
      ? {
          text: 'Đang nhận Agent Handoff',
          cls: 'border-amber-300 bg-amber-50 text-[#B45309]',
          dot: 'bg-[#D97706]',
        }
      : agentPhase === 'querying'
      ? {
          text: 'Đang truy vấn SQLite',
          cls: 'border-sky-300 bg-sky-50 text-sky-800',
          dot: 'bg-sky-500',
        }
      : {
          text: 'Sẵn sàng',
          cls: 'border-emerald-200 bg-emerald-50 text-[#1B4332]',
          dot: 'bg-[#2D6A4F]',
        };

  return (
    <div className="flex h-[calc(100vh-1rem)] flex-col overflow-hidden rounded-2xl border border-[#E2E8E4] bg-white shadow-2xs lg:h-[calc(100vh-2rem)]">
      {/* HEADER CỦA KHUNG CHÍNH (MAIN STAGE) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8E4] bg-white px-5 py-3.5">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1B4332] text-amber-300 shadow-xs">
            <Bot className="h-5 w-5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-serif text-base font-bold text-[#1B4332] sm:text-lg">
                Smart Warehouse Agent (Thủ kho Thông minh)
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold ${phaseBadge.cls}`}
              >
                <span className={`h-1.5 w-1.5 animate-pulse rounded-full ${phaseBadge.dot}`} />
                {phaseBadge.text}
              </span>
            </div>
            <p className="text-[11px] text-[#526058]">
              Trung tâm điều hành AI-First • Kết nối trực tiếp `inventory_analytics_tool` &amp; `create_order_tool` (FEFO ACID)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={onResetChat}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8E4] bg-[#F8FAF8] px-3 py-1.5 text-xs font-semibold text-[#3B4A41] hover:border-[#1B4332] hover:bg-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Phiên mới
            </button>
          )}

          {/* Nút bật/tắt Live Reasoning Trace ngay trên đầu khung chat */}
          <button
            type="button"
            onClick={() => setShowLiveTrace((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all ${
              showLiveTrace
                ? 'border-[#1B4332] bg-[#1B4332] text-white shadow-xs'
                : 'border-[#DCE6DF] bg-[#F3F7F4] text-[#1B4332] hover:border-[#1B4332]'
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            <span>
              {showLiveTrace ? 'Ẩn' : 'Hiển thị'} Luồng Suy luận StateGraph ({timeline.length})
            </span>
          </button>
        </div>
      </div>

      {/* THÂN KHUNG CHÍNH: HỘI THOẠI TRUNG TÂM + DRAWER LIVE STATEGRAPH TRACE (KHI BẬT) */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Khu vực hội thoại căn giữa max-w-4xl */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[#F8FAF8]">
          <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
            <div className="mx-auto max-w-4xl">
              {messages.length === 0 ? (
                /* MÀN HÌNH CHÀO MỪNG THÔNG MINH (EMPTY STATE) */
                <div className="py-4 sm:py-8">
                  <div className="mx-auto max-w-2xl text-center">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE6DF] bg-white px-3.5 py-1 text-[11px] font-bold text-[#1B4332] shadow-2xs">
                      <Sparkles className="h-3.5 w-3.5 text-[#D97706]" />
                      AI-FIRST WAREHOUSE COMMAND CENTER • OCOP THÁI NGUYÊN
                    </span>
                    <h1 className="mt-3 font-serif text-2xl font-bold text-[#1B4332] sm:text-3xl">
                      Xin chào Chủ nhiệm HTX — Kho chè hôm nay thế nào?
                    </h1>
                    <p className="mt-2.5 rounded-2xl border border-[#DCE6DF] bg-white px-4 py-3 text-xs leading-relaxed text-[#3B4A41] shadow-2xs sm:text-[13px]">
                      Trạng thái kho thời gian thực: Hiện có{' '}
                      <strong className="text-[#DC2626]">
                        {dashboard.summary.aging_batches_count} lô chè lưu kho vượt 180 ngày
                      </strong>
                      ,{' '}
                      <strong className="text-[#D97706]">
                        {dashboard.summary.low_stock_count} sản phẩm dưới mức tồn an toàn (Safety Stock)
                      </strong>{' '}
                      và tổng doanh thu đã COMMIT đạt{' '}
                      <strong className="text-[#1B4332]">
                        {formatVnd(dashboard.summary.total_revenue)}
                      </strong>{' '}
                      (Overselling = 0).
                    </p>
                  </div>

                  {/* 4 THẺ HÀNH ĐỘNG NHANH (ACTION CARDS) LỚN DỄ BẤM */}
                  <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <button
                      type="button"
                      disabled={streaming}
                      onClick={() =>
                        onSendCommand(
                          'Rà soát toàn bộ các lô chè lưu kho vượt quá 180 ngày (6 tháng) và đề xuất phương án xả hàng ưu đãi FEFO',
                          'aging_fefo_table'
                        )
                      }
                      className="group flex flex-col justify-between rounded-2xl border border-[#E2E8E4] bg-white p-4 text-left shadow-2xs transition-all hover:-translate-y-0.5 hover:border-[#DC2626]/60 hover:shadow-md"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-lg">
                          🔍
                        </span>
                        <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-[10.5px] font-bold text-[#DC2626]">
                          {dashboard.summary.aging_batches_count} lô &gt; 180 ngày
                        </span>
                      </div>
                      <div className="mt-3">
                        <div className="font-serif text-[15px] font-bold text-[#152A20] group-hover:text-[#DC2626]">
                          Rà soát lô lưu kho &gt; 180 ngày
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[#526058]">
                          Gọi <code>inventory_analytics_tool</code> để lập bảng xả hàng ưu đãi 15% bảo toàn hương cốm non.
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={streaming}
                      onClick={() =>
                        onSendCommand(
                          'Thống kê doanh thu, chiết khấu sỉ và tổng hợp xuất nhập tồn kho HTX theo thời gian thực',
                          'revenue_chart'
                        )
                      }
                      className="group flex flex-col justify-between rounded-2xl border border-[#E2E8E4] bg-white p-4 text-left shadow-2xs transition-all hover:-translate-y-0.5 hover:border-[#1B4332] hover:shadow-md"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-lg">
                          📊
                        </span>
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10.5px] font-bold text-[#1B4332]">
                          {formatVnd(dashboard.summary.total_revenue)}
                        </span>
                      </div>
                      <div className="mt-3">
                        <div className="font-serif text-[15px] font-bold text-[#152A20] group-hover:text-[#1B4332]">
                          Báo cáo doanh thu &amp; xuất nhập tồn
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[#526058]">
                          Tổng hợp số liệu kinh doanh theo tuần/tháng kèm biểu đồ doanh thu trực quan ngay trong khung chat.
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={streaming}
                      onClick={() =>
                        onSendCommand(
                          'Kiểm tra danh sách sản phẩm Chè Đinh, Nõn Tôm dưới mức tồn an toàn Safety Stock và lập kế hoạch sao sấy bổ sung',
                          'low_stock_table'
                        )
                      }
                      className="group flex flex-col justify-between rounded-2xl border border-[#E2E8E4] bg-white p-4 text-left shadow-2xs transition-all hover:-translate-y-0.5 hover:border-[#D97706] hover:shadow-md"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-lg">
                          ⚠️
                        </span>
                        <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10.5px] font-bold text-[#D97706]">
                          {dashboard.summary.low_stock_count} SP cảnh báo
                        </span>
                      </div>
                      <div className="mt-3">
                        <div className="font-serif text-[15px] font-bold text-[#152A20] group-hover:text-[#D97706]">
                          Cảnh báo sản phẩm dưới Safety Stock
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[#526058]">
                          Kiểm tra các dòng chè Đinh, Nõn Tôm, Trà Hoa sắp chạm ngưỡng tồn tối thiểu để lên lịch sao sấy.
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={streaming}
                      onClick={onSimulateHandoff}
                      className="group flex flex-col justify-between rounded-2xl border border-[#E2E8E4] bg-white p-4 text-left shadow-2xs transition-all hover:-translate-y-0.5 hover:border-[#2D6A4F] hover:shadow-md"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EDF4EF] text-lg">
                          🔄
                        </span>
                        <span className="rounded-full bg-[#1B4332] px-2.5 py-0.5 text-[10.5px] font-bold text-white">
                          Live Demo ACID
                        </span>
                      </div>
                      <div className="mt-3">
                        <div className="font-serif text-[15px] font-bold text-[#152A20] group-hover:text-[#1B4332]">
                          Mô phỏng luồng Agent Handoff chốt đơn
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[#526058]">
                          Demo trực tiếp chuyển giao Sales Agent → Warehouse Agent, trừ kho FEFO qua ACID Transaction thật.
                        </p>
                      </div>
                    </button>
                  </div>
                </div>
              ) : (
                /* LUỒNG HỘI THOẠI TRUNG TÂM KÈM RICH EMBEDDED WIDGETS */
                <div className="space-y-5">
                  {messages.map((m) => (
                    <div
                      key={m.id}
                      className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`rounded-2xl p-4 text-xs leading-relaxed shadow-2xs sm:text-[13px] ${
                          m.role === 'user'
                            ? 'max-w-[80%] bg-[#1B4332] text-white'
                            : 'w-full border border-[#E2E8E4] bg-white text-[#152A20]'
                        }`}
                      >
                        {m.role === 'assistant' && (
                          <div className="mb-2.5 flex items-center justify-between border-b border-[#EDF2EE] pb-2">
                            <span className="flex items-center gap-1.5 text-[11px] font-bold text-[#1B4332]">
                              <Bot className="h-3.5 w-3.5 text-[#2D6A4F]" />
                              Smart Warehouse Agent
                            </span>
                            <span className="font-mono text-[10px] text-[#6B7B72]">{m.timestamp}</span>
                          </div>
                        )}

                        {m.role === 'assistant' && m.traces && m.traces.length > 0 && (
                          <ToolCallAccordion traces={m.traces} />
                        )}

                        <div
                          dangerouslySetInnerHTML={{
                            __html: m.content
                              ? renderMarkdown(m.content)
                              : '<span class="text-[#6B7B72]">Đang truy vấn SQLite &amp; phân tích dữ liệu kho FEFO...</span>',
                          }}
                        />

                        {/* ===== RICH EMBEDDED WIDGET 1: BẢNG FEFO > 180 NGÀY + NÚT XẢ KHO 15% ===== */}
                        {m.role === 'assistant' && m.widgetType === 'aging_fefo_table' && agingBatches.length > 0 && (
                          <div className="mt-4 overflow-hidden rounded-xl border border-[#DCE6DF] bg-[#F8FAF8]">
                            <div className="flex items-center justify-between border-b border-[#DCE6DF] bg-[#EDF4EF] px-3.5 py-2">
                              <span className="flex items-center gap-1.5 text-[11px] font-bold text-[#1B4332]">
                                <Clock className="h-3.5 w-3.5 text-[#DC2626]" />
                                Bảng FEFO Trực tiếp: {agingBatches.length} lô lưu kho &gt; 180 ngày cần xả ưu đãi
                              </span>
                              <span className="rounded bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-[#DC2626]">
                                inventory_analytics_tool
                              </span>
                            </div>
                            <div className="overflow-x-auto">
                              <table className="w-full border-collapse text-left text-[11.5px]">
                                <thead className="bg-white text-[10px] uppercase text-[#526058]">
                                  <tr>
                                    <th className="px-3 py-2">Mã Lô (FEFO)</th>
                                    <th className="px-3 py-2">Sản phẩm OCOP</th>
                                    <th className="px-3 py-2">Tuổi lưu kho</th>
                                    <th className="px-3 py-2">Tồn còn</th>
                                    <th className="px-3 py-2">Thao tác nhanh</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-[#E7EFE9] bg-white">
                                  {agingBatches.slice(0, 6).map((b) => {
                                    const applied = Boolean(discountedBatches[b.batch_id]);
                                    return (
                                      <tr key={b.batch_id}>
                                        <td className="px-3 py-2 font-mono font-bold text-[#1B4332]">
                                          {b.batch_id}
                                        </td>
                                        <td className="px-3 py-2">
                                          <div className="font-semibold text-[#152A20]">{b.name}</div>
                                          <span className="text-[10px] text-[#6B7B72]">{b.harvest_season}</span>
                                        </td>
                                        <td className="px-3 py-2 whitespace-nowrap">
                                          <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10.5px] font-bold text-[#DC2626]">
                                            🔴 {b.days_in_stock} ngày
                                          </span>
                                        </td>
                                        <td className="px-3 py-2 whitespace-nowrap font-bold text-[#1B4332]">
                                          {b.remaining_qty_kg} {b.unit}
                                        </td>
                                        <td className="px-3 py-2 whitespace-nowrap">
                                          {applied ? (
                                            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-[10.5px] font-bold text-[#1B4332]">
                                              <CheckCircle2 className="h-3.5 w-3.5 text-[#2D6A4F]" />
                                              Đã áp dụng xả kho -15%
                                            </span>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={() => onApplyClearanceDiscount(b)}
                                              className="inline-flex items-center gap-1 rounded-lg bg-[#D97706] px-2.5 py-1 text-[10.5px] font-bold text-white transition-colors hover:bg-amber-700"
                                            >
                                              <Tag className="h-3 w-3" />
                                              Áp dụng giảm giá xả kho 15% cho lô này
                                            </button>
                                          )}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}

                        {/* ===== RICH EMBEDDED WIDGET 2: BIỂU ĐỒ DOANH THU MINI ===== */}
                        {m.role === 'assistant' && m.widgetType === 'revenue_chart' && (
                          <div className="mt-4 rounded-xl border border-[#DCE6DF] bg-[#F8FAF8] p-3.5">
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                              <span className="flex items-center gap-1.5 text-[11px] font-bold text-[#1B4332]">
                                <BarChart3 className="h-3.5 w-3.5 text-[#2D6A4F]" />
                                Biểu đồ Doanh thu COMMIT &amp; Chỉ số Xuất Nhập Tồn
                              </span>
                              <span className="font-serif text-sm font-bold text-[#1B4332]">
                                {formatVnd(dashboard.summary.total_revenue)}
                              </span>
                            </div>
                            <div className="mb-3 grid grid-cols-3 gap-2 text-center text-[11px]">
                              <div className="rounded-lg border border-[#E2E8E4] bg-white p-2">
                                <div className="text-[#6B7B72]">Đơn ACID</div>
                                <div className="font-bold text-[#1B4332]">{dashboard.summary.total_orders} đơn</div>
                              </div>
                              <div className="rounded-lg border border-[#E2E8E4] bg-white p-2">
                                <div className="text-[#6B7B72]">Tổng chiết khấu</div>
                                <div className="font-bold text-[#D97706]">
                                  {formatVnd(dashboard.summary.total_discount)}
                                </div>
                              </div>
                              <div className="rounded-lg border border-[#E2E8E4] bg-white p-2">
                                <div className="text-[#6B7B72]">Giá trị tồn kho</div>
                                <div className="font-bold text-[#1B4332]">
                                  {formatVnd(dashboard.summary.total_inventory_value)}
                                </div>
                              </div>
                            </div>
                            {dashboard.daily_revenue && dashboard.daily_revenue.length > 0 && (
                              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                                {(() => {
                                  const pts = dashboard.daily_revenue!;
                                  const maxV = Math.max(...pts.map((x) => x.revenue), 1);
                                  return pts.map((pt) => (
                                    <div
                                      key={pt.label}
                                      className="flex flex-col items-center rounded-lg border border-[#E2E8E4] bg-white p-2"
                                    >
                                      <div className="text-[9.5px] font-bold text-[#1B4332]">
                                        {Math.round(pt.revenue / 1000000)}tr
                                      </div>
                                      <div className="flex h-16 w-full items-end justify-center pt-1">
                                        <div
                                          style={{ height: `${Math.max(18, Math.round((pt.revenue / maxV) * 100))}%` }}
                                          className="w-6 rounded-t bg-gradient-to-t from-[#1B4332] to-[#2D6A4F]"
                                        />
                                      </div>
                                      <div className="mt-1 font-mono text-[9.5px] text-[#526058]">
                                        {pt.label.slice(5)}
                                      </div>
                                    </div>
                                  ));
                                })()}
                              </div>
                            )}
                          </div>
                        )}

                        {/* ===== RICH EMBEDDED WIDGET 3: BẢNG CẢNH BÁO SAFETY STOCK ===== */}
                        {m.role === 'assistant' && m.widgetType === 'low_stock_table' && lowStockBatches.length > 0 && (
                          <div className="mt-4 overflow-hidden rounded-xl border border-amber-200 bg-amber-50/40">
                            <div className="flex items-center justify-between border-b border-amber-200 bg-amber-50 px-3.5 py-2">
                              <span className="flex items-center gap-1.5 text-[11px] font-bold text-[#92400E]">
                                <AlertTriangle className="h-3.5 w-3.5 text-[#D97706]" />
                                Danh sách {lowStockBatches.length} lô dưới ngưỡng Safety Stock
                              </span>
                            </div>
                            <div className="divide-y divide-amber-100 bg-white">
                              {lowStockBatches.map((b) => {
                                const scheduled = Boolean(roastScheduledProducts[b.product_id]);
                                return (
                                  <div
                                    key={b.batch_id}
                                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-[11.5px]"
                                  >
                                    <div>
                                      <span className="font-bold text-[#152A20]">{b.name}</span>{' '}
                                      <code className="rounded bg-[#F3F7F4] px-1.5 py-0.5 text-[10px] text-[#1B4332]">
                                        {b.product_id}
                                      </code>
                                      <div className="text-[10.5px] text-[#526058]">
                                        Tồn: <strong className="text-[#DC2626]">{b.remaining_qty_kg}</strong> / An toàn:{' '}
                                        <strong>{b.safety_stock_kg} {b.unit}</strong>
                                      </div>
                                    </div>
                                    {scheduled ? (
                                      <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-[10.5px] font-bold text-[#1B4332]">
                                        <CheckCircle2 className="h-3.5 w-3.5" /> Đã lên lịch sao sấy
                                      </span>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => onScheduleRoast(b)}
                                        className="inline-flex items-center gap-1 rounded-lg bg-[#1B4332] px-2.5 py-1 text-[10.5px] font-bold text-white hover:bg-[#2D6A4F]"
                                      >
                                        <Flame className="h-3 w-3" /> Lập lịch sao bổ sung
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* ===== RICH EMBEDDED WIDGET 4: THẺ XÁC NHẬN ACID TRANSACTION COMMIT ===== */}
                        {m.role === 'assistant' && m.widgetType === 'acid_handoff_card' && m.acidSimulation && (
                          <div
                            className={`mt-4 rounded-xl border p-4 ${
                              m.acidSimulation.status === 'COMMIT'
                                ? 'border-emerald-200 bg-emerald-50/75'
                                : 'border-red-200 bg-red-50/75'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="flex items-center gap-1.5 text-xs font-bold text-[#1B4332]">
                                <ShieldCheck className="h-4 w-4 text-[#2D6A4F]" />
                                {m.acidSimulation.status === 'COMMIT'
                                  ? `ACID Transaction COMMIT — ${m.acidSimulation.orderId}`
                                  : 'ANTI-OVERSELLING ROLLBACK'}
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#1B4332] px-2.5 py-0.5 text-[10px] font-bold text-white">
                                <GitBranch className="h-3 w-3" />
                                Sales Agent <ArrowRight className="h-2.5 w-2.5" /> Warehouse Agent
                              </span>
                            </div>

                            <div className="mt-2.5 text-xs text-[#152A20]">
                              Sản phẩm: <strong>{m.acidSimulation.productName}</strong> (
                              <code>{m.acidSimulation.productId}</code>) ×{' '}
                              <strong>{m.acidSimulation.requestedQty} kg</strong>
                              {m.acidSimulation.finalAmount ? (
                                <>
                                  {' '}
                                  • Thanh toán:{' '}
                                  <strong className="text-[#1B4332]">
                                    {formatVnd(m.acidSimulation.finalAmount)}
                                  </strong>{' '}
                                  (giảm {m.acidSimulation.discountPercent || 0}%)
                                </>
                              ) : null}
                            </div>

                            {m.acidSimulation.deductedBatches.length > 0 && (
                              <div className="mt-2.5 space-y-1.5">
                                {m.acidSimulation.deductedBatches.map((db) => (
                                  <div
                                    key={db.batch_id}
                                    className="flex items-center justify-between rounded-lg border border-emerald-200 bg-white px-3 py-1.5 text-[11px]"
                                  >
                                    <span>
                                      Lô FEFO <code className="font-bold text-[#1B4332]">{db.batch_id}</code>
                                    </span>
                                    <span>
                                      Đã trừ <strong>{db.deducted_qty} kg</strong> → Còn lại:{' '}
                                      <strong className="text-[#2D6A4F]">{db.remaining_after} kg</strong>
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  <div ref={endRef} />
                </div>
              )}
            </div>
          </div>

          {/* THANH NHẬP LỆNH (COMMAND INPUT BAR) GHIM DƯỚI ĐÁY + SLASH COMMANDS (/) */}
          <div className="border-t border-[#E2E8E4] bg-white px-4 py-3 sm:px-8">
            <div className="relative mx-auto max-w-4xl">
              {/* Popup gợi ý lệnh Slash (/) */}
              {slashSuggestions.length > 0 && (
                <div className="absolute right-0 bottom-full left-0 z-20 mb-2 overflow-hidden rounded-2xl border border-[#DCE6DF] bg-white shadow-xl">
                  <div className="border-b border-[#EDF2EE] bg-[#F8FAF8] px-3.5 py-1.5 text-[10.5px] font-bold uppercase tracking-wider text-[#526058]">
                    Lệnh nhanh Slash Commands (/)
                  </div>
                  {slashSuggestions.map((s) => (
                    <button
                      key={s.cmd}
                      type="button"
                      onClick={() => handleRunSlash(s)}
                      className="flex w-full items-center justify-between px-3.5 py-2 text-left text-xs hover:bg-[#F3F7F4]"
                    >
                      <span className="font-mono font-bold text-[#1B4332]">{s.cmd}</span>
                      <span className="text-[#526058]">{s.label}</span>
                    </button>
                  ))}
                </div>
              )}

              {/* Thanh gợi ý nhanh phím Slash */}
              <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[10.5px] text-[#6B7B72]">
                <span className="inline-flex items-center gap-1 font-semibold text-[#1B4332]">
                  <Command className="h-3 w-3" /> Lệnh nhanh:
                </span>
                {SLASH_COMMANDS.map((s) => (
                  <button
                    key={s.cmd}
                    type="button"
                    disabled={streaming}
                    onClick={() => handleRunSlash(s)}
                    className="rounded-md border border-[#E2E8E4] bg-[#F8FAF8] px-2 py-0.5 font-mono font-semibold text-[#1B4332] hover:border-[#2D6A4F] hover:bg-[#EDF4EF] disabled:opacity-50"
                  >
                    {s.cmd}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSubmit} className="flex items-center gap-2">
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  disabled={streaming}
                  placeholder="Nhập yêu cầu cho Thủ kho AI hoặc gõ '/' để chọn lệnh nhanh (vd: /kiemkho, /xahang, /doanhthu, /handoff)..."
                  className="flex-1 rounded-xl border border-[#DCE6DF] bg-[#F8FAF8] px-4 py-2.5 text-xs outline-none transition-colors focus:border-[#1B4332] focus:bg-white sm:text-[13px]"
                />
                <button
                  type="submit"
                  disabled={streaming || !input.trim()}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#1B4332] px-4 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#2D6A4F] disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Gửi lệnh</span>
                </button>
              </form>
            </div>
          </div>
        </div>

        {/* PANEL LIVE REASONING TRACE (BẬT/TẮT NGAY TRÊN HEADER) */}
        {showLiveTrace && (
          <div className="hidden w-[340px] shrink-0 border-l border-[#E2E8E4] bg-white lg:block">
            <AgentTraceViewer timeline={timeline} activeNode={activeTraceNode} />
          </div>
        )}
      </div>
    </div>
  );
};
