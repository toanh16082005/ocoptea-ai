import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Award,
  CheckCircle2,
  Gift,
  Lock,
  PackageCheck,
  RotateCcw,
  Send,
  ShoppingBag,
  ShoppingCart,
  Star,
} from 'lucide-react';
import type {
  AuthUser,
  CartItem,
  ChatMessage,
  RelatedProductCard,
  TeaProduct,
  TraceEvent,
} from '../types';
import { apiUrl, formatVnd, resetChatSession, streamMultiAgentChat } from '../services/api';

interface TeaAssistantPageProps {
  threadId: string;
  token: string;
  user: AuthUser | null;
  cart: CartItem[];
  products: TeaProduct[];
  messages: ChatMessage[];
  activeAgent: 'sales_agent' | 'warehouse_agent';
  lastOrderResult: Record<string, unknown> | null;
  pendingPrompt: string | null;
  onConsumePendingPrompt: () => void;
  onMessagesChange: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  onActiveAgentChange: (agent: 'sales_agent' | 'warehouse_agent') => void;
  onLastOrderResultChange: (res: Record<string, unknown> | null) => void;
  onInspectProduct: (productId: string) => void;
  onCartUpdate: (cart: CartItem[]) => void;
  onOrderCompleted: () => void;
  onRequireLogin: (reason: string) => void;
}

export const INITIAL_ASSISTANT_SUGGESTIONS = [
  'Phân biệt Chè Đinh Ngọc và Chè Nõn Tôm?',
  'Nhiệt độ nước pha chuẩn cho chè Thái Nguyên?',
  'Báo giá sỉ 10kg Chè Móc Câu 4 sao',
];

const WHOLESALE_TIERS = [
  { min: 5, label: '5kg', percent: 10 },
  { min: 10, label: '10kg', percent: 15 },
  { min: 20, label: '20kg', percent: 20 },
];

interface ParsedAssistantContent {
  cleanMarkdown: string;
  hasVerifiedOcopSource: boolean;
}

/**
 * Làm sạch đường dẫn file nội bộ và thuật ngữ kỹ thuật để văn phong tự nhiên, tinh tế.
 */
function parseAssistantContent(
  md: string,
  traces?: TraceEvent[],
  relatedProducts?: RelatedProductCard[]
): ParsedAssistantContent {
  if (!md) {
    return { cleanMarkdown: '', hasVerifiedOcopSource: false };
  }

  const hasFileSource = /data\/knowledge_docs\/[^\s`)\]'"]+\.md/i.test(md);
  const usedKnowledge =
    hasFileSource ||
    (traces || []).some(
      (t) => t.type === 'tool_call' && t.tool === 'search_thai_nguyen_tea_knowledge_tool'
    );

  const cleaned = md
    .replace(
      /^[ \t]*[-*•]?[ \t]*\*?\*?Nguồn(?:\s+tài\s+liệu|\s+tri\s+thức)?\*?\*?\s*:?\s*`?data\/knowledge_docs\/[^\n]+$/gim,
      ''
    )
    .replace(/\s*\(\s*Nguồn[^)]*data\/knowledge_docs\/[^)]*\)/gi, '')
    .replace(/`?data\/knowledge_docs\/[^\s`)\]'"]+\.md`?/gi, '')
    .replace(/\(Tea Sommelier Guardrail\)/gi, '')
    .replace(/\(Cloudflare D1 ACID \+ FEFO\)/gi, '')
    .replace(/\(SQLite ACID \+ FEFO\)/gi, '')
    .replace(/\(ACID Transaction\)/gi, '')
    .replace(
      /kích hoạt\s+\*\*Warehouse Agent\*\*\s+trừ kho FEFO tự động/gi,
      'để HTX xác nhận và đóng gói mẻ trà mới nhất gửi đến Quý khách'
    )
    .replace(
      /Tác tử Thủ kho đã \*\*ROLLBACK an toàn\*\* để chống bán âm kho/gi,
      'Hiện số lượng trà sẵn có chưa đủ cho đơn hàng này'
    )
    .replace(
      /\*\*Chi tiết Lô sao sấy \(Batch ID\) đã xuất FEFO:\*\*/gi,
      '**Chi tiết sản phẩm đã xác nhận:**'
    )
    .replace(/\bWarehouse Agent\b/gi, 'Bộ phận đóng gói HTX')
    .replace(/\bSales Agent\b/gi, 'Nghệ nhân Trà')
    .replace(/\bAgent Handoff\b/gi, 'chuyển xác nhận đơn hàng')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return {
    cleanMarkdown: cleaned,
    hasVerifiedOcopSource: usedKnowledge || (relatedProducts?.length || 0) > 0,
  };
}

/**
 * Định dạng Markdown chuẩn cẩm nang thưởng trà cao cấp:
 * - Cỡ chữ 15.5px, leading-[1.7], đoạn văn tách nhịp space-y-3
 * - Danh sách chấm tròn xanh ngọc thoáng mắt space-y-2
 * - Tên trà OCOP, giá tiền, chiết khấu: Xanh ngọc lục bảo đậm (#1B4332)
 * - Nhiệt độ pha 80°C–85°C & chuẩn sao OCOP: Nền vàng cốm cực nhạt (#FEF9EC), viền #FDE68A, chữ #92400E
 */
function renderEditorialMarkdown(md: string): string {
  if (!md) return '';

  const formatInline = (line: string): string => {
    let out = line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    // Inline code spans
    out = out.replace(/`([^`]+)`/g, (_m, inner: string) => {
      if (/\d+\s*°\s*C/i.test(inner)) {
        return `<span class="inline-flex items-center rounded-md border border-[#FDE68A] bg-[#FEF9EC] px-1.5 py-0.5 text-[13.5px] font-semibold text-[#92400E]">${inner}</span>`;
      }
      return `<code class="rounded-md bg-[#EEF4EE] px-1.5 py-0.5 text-[13.5px] font-semibold text-[#1B4332]">${inner}</code>`;
    });

    // In đậm tinh tế — tránh đậm tràn lan cả câu dài (> 70 ký tự chỉ giữ font-medium)
    out = out.replace(/\*\*([^*]+)\*\*/g, (_m, inner: string) => {
      if (/(?:75|80|82|83|85|90|95|100)\s*°\s*C/i.test(inner)) {
        return `<span class="inline-flex items-center rounded-md border border-[#FDE68A] bg-[#FEF9EC] px-1.5 py-0.5 text-[14px] font-semibold text-[#92400E]">${inner}</span>`;
      }
      if (/^(?:OCOP\s*)?[345]\s*(?:sao|★)$/i.test(inner.trim())) {
        return `<span class="inline-flex items-center rounded-md border border-[#FDE68A] bg-[#FEF9EC] px-1.5 py-0.5 text-[13px] font-semibold text-[#92400E]">${inner}</span>`;
      }
      if (
        inner.length <= 68 &&
        /(?:Chè|Trà|Hồng Trà|Matcha|Hộp Quà|Set Trà|Đinh Ngọc|Nõn Tôm|Móc Câu|OCOP|\d[\d.,]*\s*(?:đ|VNĐ|%|kg|hộp)|-\d+%)/i.test(
          inner
        )
      ) {
        return `<strong class="font-semibold text-[#1B4332]">${inner}</strong>`;
      }
      if (inner.length > 72) {
        return `<span class="font-medium text-[#18261E]">${inner}</span>`;
      }
      return `<strong class="font-semibold text-[#18261E]">${inner}</strong>`;
    });

    // Nhấn nhẹ các mốc nhiệt độ đứng tự do
    out = out.replace(
      /(?<![\w>#-])((?:75|80|82|83|85|90|95|100)°C(?:\s*[–-]\s*(?:80|82|83|85|90|95)°C)?)/g,
      '<span class="inline-flex items-center rounded-md border border-[#FDE68A] bg-[#FEF9EC] px-1.5 py-0.5 text-[13.5px] font-semibold text-[#92400E]">$1</span>'
    );

    out = out.replace(/\*([^*]+)\*/g, '<em class="text-[#526358]">$1</em>');
    return out;
  };

  const blocks = md.split(/\n{2,}/);
  const htmlBlocks: string[] = [];

  for (const rawBlock of blocks) {
    const lines = rawBlock
      .split('\n')
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0);
    if (!lines.length) continue;

    // Nhóm danh sách gạch đầu dòng với chấm tròn màu xanh ngọc
    if (lines.every((l) => /^\s*-\s+/.test(l))) {
      const lis = lines
        .map((l) => {
          const content = l.replace(/^\s*-\s+/, '');
          return `<li class="flex items-start gap-2.5"><span class="mt-[10px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#2D6A4F]"></span><span class="flex-1">${formatInline(content)}</span></li>`;
        })
        .join('');
      htmlBlocks.push(`<ul class="space-y-2">${lis}</ul>`);
      continue;
    }

    // Xử lý hỗn hợp tiêu đề, blockquote, list và đoạn văn trong block
    const parts: string[] = [];
    let listAcc: string[] = [];
    const flushList = () => {
      if (listAcc.length > 0) {
        parts.push(`<ul class="space-y-2">${listAcc.join('')}</ul>`);
        listAcc = [];
      }
    };

    for (const line of lines) {
      if (/^\s*-\s+/.test(line)) {
        const content = line.replace(/^\s*-\s+/, '');
        listAcc.push(
          `<li class="flex items-start gap-2.5"><span class="mt-[10px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#2D6A4F]"></span><span class="flex-1">${formatInline(content)}</span></li>`
        );
      } else {
        flushList();
        if (/^###\s+/.test(line)) {
          parts.push(
            `<h4 class="font-sans text-[16px] font-semibold text-[#1B4332]">${formatInline(
              line.replace(/^###\s+/, '')
            )}</h4>`
          );
        } else if (/^>\s?/.test(line)) {
          parts.push(
            `<blockquote class="rounded-xl border border-[#FDE68A] bg-[#FEF9EC] px-4 py-2.5 text-[14px] leading-relaxed text-[#92400E]">${formatInline(
              line.replace(/^>\s?/, '')
            )}</blockquote>`
          );
        } else {
          parts.push(`<p>${formatInline(line)}</p>`);
        }
      }
    }
    flushList();
    htmlBlocks.push(parts.join(''));
  }

  return `<div class="space-y-3">${htmlBlocks.join('')}</div>`;
}

function resolveCardImage(card: RelatedProductCard): string {
  if (!card.image_url) return `/assets/images/products/${card.product_id}.jpg`;
  return card.image_url.startsWith('/api/') ? apiUrl(card.image_url) : card.image_url;
}

function deriveFallbackCardsAndSuggestions(
  replyText: string,
  catalog: TeaProduct[],
  cartItems: CartItem[]
): { cards: RelatedProductCard[]; suggestions: string[] } {
  const skuMatches = replyText.match(/\bTN-[A-Z0-9]+-[A-Z0-9-]+\b/gi) || [];
  const pidSet: string[] = [];
  for (const m of skuMatches) {
    const up = m.toUpperCase();
    if (!pidSet.includes(up)) pidSet.push(up);
  }
  for (const c of cartItems) {
    const up = String(c.product_id || '').toUpperCase();
    if (up && !pidSet.includes(up)) pidSet.push(up);
  }

  const cards: RelatedProductCard[] = pidSet
    .slice(0, 2)
    .map((pid) => catalog.find((p) => p.id.toUpperCase() === pid))
    .filter((p): p is TeaProduct => Boolean(p))
    .map((p) => ({
      product_id: p.id,
      name: p.name,
      subtitle: `OCOP ${p.ocop_rating} • ${formatVnd(p.price_per_kg)}/${p.unit}`,
      ocop_rating: p.ocop_rating,
      origin: p.origin,
      price_per_kg: p.price_per_kg,
      unit: p.unit,
      image_url: p.image_url,
    }));

  let suggestions: string[];
  if (cards.length >= 2) {
    suggestions = [
      `Báo giá sỉ 5kg ${cards[0].name} (${cards[0].product_id})`,
      `Báo giá sỉ 5kg ${cards[1].name} (${cards[1].product_id})`,
      `So sánh hương vị giữa ${cards[0].name} và ${cards[1].name}?`,
    ];
  } else if (cards.length === 1) {
    suggestions = [
      `Cách pha ${cards[0].name} chuẩn 80°C–85°C?`,
      `Báo giá sỉ 10kg ${cards[0].name} (${cards[0].product_id})`,
      cartItems.length > 0
        ? 'Tôi muốn xác nhận đặt giao hàng ngay'
        : 'Đặt mua sản phẩm này giao về Hà Nội',
    ];
  } else {
    suggestions = INITIAL_ASSISTANT_SUGGESTIONS;
  }

  return { cards, suggestions };
}

export const TeaAssistantPage: React.FC<TeaAssistantPageProps> = ({
  threadId,
  token,
  user,
  cart,
  products,
  messages,
  lastOrderResult,
  pendingPrompt,
  onConsumePendingPrompt,
  onMessagesChange,
  onActiveAgentChange,
  onLastOrderResultChange,
  onInspectProduct,
  onCartUpdate,
  onOrderCompleted,
  onRequireLogin,
}) => {
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async (text: string) => {
    const clean = text.trim();
    if (!clean || streaming) return;
    setStreaming(true);
    setInput('');
    onActiveAgentChange('sales_agent');

    const now = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const botId = `bot-${Date.now()}`;
    let accumulatedContent = '';

    onMessagesChange((prev) => [
      ...prev,
      { id: `usr-${Date.now()}`, role: 'user', content: clean, timestamp: now },
      {
        id: botId,
        role: 'assistant',
        agent: 'sales_agent',
        content: '',
        timestamp: now,
        traces: [],
      },
    ]);

    try {
      await streamMultiAgentChat({
        threadId,
        message: clean,
        token,
        userRole: user?.role || 'guest',
        cartItems: cart,
        onAgentSwitch: (ag) => {
          onActiveAgentChange(ag);
          onMessagesChange((prev) => prev.map((m) => (m.id === botId ? { ...m, agent: ag } : m)));
        },
        onTrace: (ev) => {
          onMessagesChange((prev) =>
            prev.map((m) => (m.id === botId ? { ...m, traces: [...(m.traces || []), ev] } : m))
          );
        },
        onToken: (chunk) => {
          accumulatedContent += chunk;
          onMessagesChange((prev) =>
            prev.map((m) => (m.id === botId ? { ...m, content: m.content + chunk } : m))
          );
        },
        onDone: (payload) => {
          const orderSucceeded =
            payload.last_order_result && payload.last_order_result.status === 'SUCCESS';
          const nextCart = orderSucceeded ? [] : payload.cart || [];
          if (payload.last_order_result) {
            onLastOrderResultChange(payload.last_order_result);
          }
          if (orderSucceeded) {
            onCartUpdate([]);
            onOrderCompleted();
          } else {
            onCartUpdate(nextCart);
          }
          onActiveAgentChange(payload.current_agent || 'sales_agent');

          const fallback = deriveFallbackCardsAndSuggestions(
            accumulatedContent,
            products,
            nextCart
          );
          const relatedProducts =
            payload.related_products !== undefined ? payload.related_products : fallback.cards;
          const suggestions =
            payload.suggestions && payload.suggestions.length > 0
              ? payload.suggestions
              : fallback.suggestions;

          onMessagesChange((prev) =>
            prev.map((m) =>
              m.id === botId
                ? {
                    ...m,
                    requiresLogin: payload.requires_login || m.requiresLogin,
                    relatedProducts,
                    suggestions,
                  }
                : m
            )
          );
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể kết nối đến hệ thống tư vấn';
      onMessagesChange((prev) =>
        prev.map((m) =>
          m.id === botId ? { ...m, content: `Rất tiếc, đã xảy ra sự cố kết nối: ${msg}` } : m
        )
      );
    } finally {
      setStreaming(false);
    }
  };

  useEffect(() => {
    if (pendingPrompt && !streaming) {
      const p = pendingPrompt;
      onConsumePendingPrompt();
      sendMessage(p);
    }
  }, [pendingPrompt]);

  const handleReset = async () => {
    await resetChatSession(threadId, token);
    onCartUpdate([]);
    onLastOrderResultChange(null);
    onActiveAgentChange('sales_agent');
    onMessagesChange([
      {
        id: `reset-${Date.now()}`,
        role: 'assistant',
        agent: 'sales_agent',
        content:
          'Xin kính chào Quý khách! Tôi là **Nghệ nhân Trà OCOP Thái Nguyên**.\n\nBạn đang tìm dòng trà Tân Cương để thưởng trà hằng ngày, làm quà biếu sang trọng hay cần báo giá sỉ ưu đãi (`5kg -10%`, `10kg -15%`, `20kg -20%`) ạ?',
        timestamp: 'Sẵn sàng',
        suggestions: INITIAL_ASSISTANT_SUGGESTIONS,
      },
    ]);
  };

  const cartSummary = useMemo(() => {
    const totalQty = cart.reduce((s, c) => s + Number(c.quantity_kg || 0), 0);
    const gross = cart.reduce(
      (s, c) => s + Number(c.unit_price || 0) * Number(c.quantity_kg || 0),
      0
    );
    const rate = totalQty >= 20 ? 0.2 : totalQty >= 10 ? 0.15 : totalQty >= 5 ? 0.1 : 0;
    const discountAmount =
      cart.reduce((s, c) => s + Number(c.discount_amount || 0), 0) || Math.round(gross * rate);
    const net =
      cart.reduce((s, c) => s + Number(c.subtotal || 0), 0) || Math.max(0, gross - discountAmount);
    const gift =
      totalQty >= 20
        ? 'Ưu đãi đại lý cấp 1 + Tặng bộ ấm chén Tử Sa cao cấp'
        : totalQty >= 10
        ? 'Miễn phí vận chuyển + Tặng ấm pha trà gốm Bát Tràng (350.000đ)'
        : totalQty >= 5
        ? 'Miễn phí vận chuyển toàn quốc + Túi quà biếu cao cấp'
        : 'Túi hút chân không + Thiệp hướng dẫn pha trà nghệ nhân';
    return { totalQty, gross, rate, discountAmount, net, gift };
  }, [cart]);

  const discussedProducts = useMemo(() => {
    const map = new Map<string, RelatedProductCard>();
    for (let i = messages.length - 1; i >= 0; i--) {
      for (const card of messages[i].relatedProducts || []) {
        if (!map.has(card.product_id)) {
          map.set(card.product_id, card);
        }
      }
    }
    return Array.from(map.values()).slice(0, 3);
  }, [messages]);

  const orderSucceeded = Boolean(
    lastOrderResult && typeof lastOrderResult === 'object' && lastOrderResult.status === 'SUCCESS'
  );
  const lastAssistantId = [...messages].reverse().find((m) => m.role === 'assistant')?.id;

  return (
    <section className="relative min-h-[calc(100vh-64px)] w-full overflow-hidden bg-[#F6F7F2] font-sans text-[#18261E]">
      {/* Họa tiết giấy dó & vân đồi chè siêu mờ dịu mắt */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.035]"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg width='160' height='160' viewBox='0 0 160 160' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' stroke='%231B4332' stroke-width='1'%3E%3Cpath d='M0 80 Q 40 50, 80 80 T 160 80'/%3E%3Cpath d='M0 120 Q 40 90, 80 120 T 160 120'/%3E%3Cpath d='M36 46 C 42 28, 62 24, 68 38 C 56 48, 44 50, 36 46 Z'/%3E%3C/g%3E%3C/svg%3E")`,
          backgroundSize: '180px 180px',
        }}
      />

      <div className="relative z-10 mx-auto w-full max-w-[1440px] px-4 py-4 lg:px-8">
        {/* Bố cục 2 cột tràn màn hình 70% / 30% */}
        <div className="grid grid-cols-1 gap-5 lg:h-[calc(100vh-96px)] lg:min-h-[620px] lg:grid-cols-[minmax(0,70%)_minmax(320px,30%)]">
          {/* ==================== CỘT TRÁI (70%): KHUNG HỘI THOẠI SẠCH SẼ, THOÁNG ĐÃNG ==================== */}
          <div className="flex h-[680px] flex-col overflow-hidden rounded-2xl border border-[#E2E8DF] bg-white shadow-[0_4px_20px_-4px_rgba(20,54,40,0.06)] lg:h-full">
            {/* Header khung chat gọn gàng — không còn thanh mẹo pha vàng hay thanh gợi ý phía dưới */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8DF] bg-white px-6 py-4">
              <div>
                <h1 className="font-serif text-[25px] font-bold leading-tight text-[#1B4332] sm:text-[27px]">
                  Trò chuyện cùng Nghệ nhân Trà
                </h1>
                <p className="mt-1 text-[13px] text-[#526358]">
                  Tư vấn 28 dòng Chè OCOP 3–5 sao Tân Cương, bí quyết pha chuẩn vị và báo giá ưu đãi
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4E6DC] bg-[#F2F8F4] px-3 py-1.5 text-xs font-medium text-[#1B4332]">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  Chuyên gia Trà OCOP • Trực tuyến
                </span>
                <button
                  type="button"
                  onClick={handleReset}
                  title="Tạo phiên hội thoại mới"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8DF] bg-[#F6F7F2] px-3 py-1.5 text-xs font-medium text-[#526358] transition-colors hover:border-[#1B4332] hover:bg-white hover:text-[#1B4332]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Tạo phiên mới</span>
                </button>
              </div>
            </div>

            {/* Vùng hội thoại tràn rộng toàn bộ không gian — typography 15.5px, leading-[1.7] */}
            <div className="flex-1 space-y-5 overflow-y-auto bg-[#FCFDFB] px-6 py-6">
              {messages.map((m) => {
                const isLatestAssistant = m.id === lastAssistantId && !streaming;
                const parsed =
                  m.role === 'assistant'
                    ? parseAssistantContent(m.content, m.traces, m.relatedProducts)
                    : null;

                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    {m.role === 'user' ? (
                      <div className="max-w-[76%] rounded-2xl rounded-br-sm bg-[#1B4332] px-4 py-3 text-[15.5px] leading-[1.7] text-[#F9FAF8] shadow-xs">
                        {m.content}
                      </div>
                    ) : (
                      <div className="w-full max-w-[90%]">
                        <div className="rounded-2xl rounded-bl-sm border border-[#DFE6DC] bg-[#FAFBF8] p-5 text-[#18261E] shadow-[0_2px_10px_-4px_rgba(20,54,40,0.05)]">
                          <div className="mb-2.5 flex items-center justify-between text-xs">
                            <span className="font-semibold text-[#1B4332]">Nghệ nhân Trà OCOP</span>
                            <span className="text-[#526358]">{m.timestamp}</span>
                          </div>

                          <div
                            className="text-[15.5px] leading-[1.7] text-[#18261E]"
                            dangerouslySetInnerHTML={{
                              __html: parsed?.cleanMarkdown
                                ? renderEditorialMarkdown(parsed.cleanMarkdown)
                                : m.content
                                ? renderEditorialMarkdown(m.content)
                                : '<span class="text-[#526358]">Nghệ nhân đang trả lời...</span>',
                            }}
                          />

                          {/* Thẻ sản phẩm OCOP đính kèm sang trọng */}
                          {m.relatedProducts && m.relatedProducts.length > 0 && (
                            <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#E6ECE3] pt-4 sm:grid-cols-2">
                              {m.relatedProducts.map((card) => (
                                <div
                                  key={card.product_id}
                                  className="flex items-center gap-3.5 rounded-xl border border-[#E2E8DF] bg-white p-3 shadow-[0_2px_8px_-3px_rgba(20,54,40,0.05)] transition-all hover:border-[#1B4332]/40"
                                >
                                  <img
                                    src={resolveCardImage(card)}
                                    alt={card.name}
                                    onError={(e) => {
                                      (e.currentTarget as HTMLImageElement).src =
                                        '/assets/images/tea-thuong-hang.jpg';
                                    }}
                                    className="h-14 w-14 shrink-0 rounded-xl border border-[#E2E8DF] bg-[#F6F7F2] object-cover"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="truncate text-[14px] font-bold text-[#1B4332]">
                                      {card.name}
                                    </div>
                                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                      <span className="inline-flex items-center gap-0.5 rounded-md border border-[#FDE68A] bg-[#FEF9EC] px-1.5 py-0.5 text-[11px] font-semibold text-[#92400E]">
                                        <Star className="h-2.5 w-2.5 fill-[#D97706] text-[#D97706]" />
                                        OCOP {card.ocop_rating}
                                      </span>
                                      <span className="text-[12.5px] font-bold text-[#18261E]">
                                        {formatVnd(card.price_per_kg)}
                                        <span className="font-normal text-[#526358]">
                                          /{card.unit}
                                        </span>
                                      </span>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => onInspectProduct(card.product_id)}
                                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#1B4332]/35 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1B4332] transition-colors hover:border-[#1B4332] hover:bg-[#1B4332] hover:text-white"
                                  >
                                    <span>Xem chi tiết</span>
                                    <ArrowUpRight className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Dòng xác thực nguồn nhẹ nhàng */}
                          {parsed?.hasVerifiedOcopSource && (
                            <div className="mt-3.5 flex items-center gap-1.5 text-xs text-[#526358]">
                              <Award className="h-3.5 w-3.5 text-[#1B4332]/80" />
                              <span>Đã xác thực theo Hồ sơ OCOP Thái Nguyên</span>
                            </div>
                          )}

                          {m.requiresLogin && (
                            <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#D4E6DC] bg-white p-3.5">
                              <span className="flex items-center gap-2 text-[13.5px] font-medium text-[#18261E]">
                                <Lock className="h-4 w-4 text-[#1B4332]" />
                                Đăng nhập tài khoản Khách hàng để hoàn tất đặt trà
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  onRequireLogin(
                                    'Đăng nhập tài khoản Khách hàng để đặt trà và theo dõi giao hàng.'
                                  )
                                }
                                className="rounded-lg bg-gradient-to-r from-[#1B4332] to-[#2D6A4F] px-4 py-1.5 text-xs font-semibold text-white hover:brightness-105"
                              >
                                Đăng nhập →
                              </button>
                            </div>
                          )}
                        </div>

                        {/* 3 Chip câu hỏi gợi ý tiếp theo ngay dưới bong bóng AI mới nhất */}
                        {isLatestAssistant && m.suggestions && m.suggestions.length > 0 && (
                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            {m.suggestions.slice(0, 3).map((sug) => (
                              <button
                                key={sug}
                                type="button"
                                disabled={streaming}
                                onClick={() => sendMessage(sug)}
                                className="rounded-full border border-[#DCE4D9] bg-white px-3.5 py-1.5 text-left text-[12.5px] font-medium text-[#18261E] shadow-[0_1px_2px_rgba(20,54,40,0.03)] transition-colors hover:border-[#1B4332] hover:bg-[#F2F8F4] hover:text-[#1B4332] disabled:opacity-50"
                              >
                                {sug}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              <div ref={endRef} />
            </div>

            {/* Thanh nhập liệu */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage(input);
              }}
              className="flex items-center gap-3 border-t border-[#E2E8DF] bg-white px-5 py-3.5"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Nhập câu hỏi về dòng trà OCOP, cách pha chuẩn 80°C–85°C, giá sỉ hoặc đặt hàng..."
                disabled={streaming}
                className="flex-1 rounded-xl border border-[#DCE4D9] bg-[#F6F7F2] px-4 py-2.5 text-[14.5px] text-[#18261E] placeholder:text-[#526358] outline-none transition-colors focus:border-[#1B4332] focus:bg-white"
              />
              <button
                type="submit"
                disabled={streaming || !input.trim()}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#1B4332] to-[#2D6A4F] px-5 text-[13.5px] font-semibold text-white shadow-xs transition-all hover:brightness-105 disabled:opacity-50"
              >
                <span>Gửi</span>
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>

          {/* ==================== CỘT PHẢI (30%): GIỎ HÀNG & ƯU ĐÃI CỦA BẠN ==================== */}
          <aside className="flex flex-col gap-4 overflow-y-auto pr-0.5">
            {/* Card 1: Giỏ hàng & Ưu đãi của bạn */}
            <div className="rounded-2xl border border-[#E2E8DF] bg-white p-5 shadow-[0_4px_20px_-4px_rgba(20,54,40,0.06)]">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-[16px] font-bold text-[#18261E]">
                  <ShoppingCart className="h-4 w-4 text-[#1B4332]" />
                  Giỏ hàng &amp; Ưu đãi của bạn
                </h2>
                {cart.length > 0 && (
                  <span className="shrink-0 rounded-full border border-[#D4E6DC] bg-[#F2F8F4] px-2.5 py-0.5 text-xs font-semibold text-[#1B4332]">
                    {cartSummary.totalQty} kg/hộp
                  </span>
                )}
              </div>

              {cart.length > 0 ? (
                <div className="mt-4 space-y-4">
                  <div className="space-y-2.5">
                    {cart.map((item, idx) => (
                      <div
                        key={`${item.product_id}-${idx}`}
                        className="rounded-xl border border-[#E2E8DF] bg-[#FAFBF8] p-3.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[14px] font-bold text-[#1B4332]">
                              {item.product_name || item.product_id}
                            </div>
                            <div className="mt-1 text-xs text-[#526358]">
                              Số lượng:{' '}
                              <strong className="font-semibold text-[#18261E]">
                                {item.quantity_kg}
                              </strong>
                            </div>
                          </div>
                          <span className="shrink-0 text-[14.5px] font-bold text-[#1B4332]">
                            {formatVnd(item.subtotal)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* 3 mốc ưu đãi chiết khấu sỉ */}
                  <div className="rounded-xl border border-[#E2E8DF] bg-[#F6F7F2] p-3.5">
                    <div className="mb-2.5 flex items-center justify-between text-xs">
                      <span className="font-medium text-[#526358]">Ưu đãi sỉ bậc thang</span>
                      <span className="font-semibold text-[#1B4332]">
                        {cartSummary.rate > 0
                          ? `Đang giảm -${Math.round(cartSummary.rate * 100)}%`
                          : 'Giá lẻ niêm yết'}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center text-xs">
                      {WHOLESALE_TIERS.map((t) => {
                        const reached = cartSummary.totalQty >= t.min;
                        return (
                          <div
                            key={t.label}
                            className={`rounded-lg border px-2 py-2 transition-colors ${
                              reached
                                ? 'border-[#1B4332] bg-[#1B4332] text-[#F9FAF8]'
                                : 'border-[#E2E8DF] bg-white text-[#526358]'
                            }`}
                          >
                            <div className="font-semibold">≥{t.label}</div>
                            <div
                              className={`text-[11px] font-semibold ${
                                reached ? 'text-emerald-200' : 'text-[#1B4332]'
                              }`}
                            >
                              -{t.percent}%
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Chi tiết tạm tính & thành tiền */}
                  <div className="space-y-2 border-t border-[#E6ECE3] pt-3.5 text-[13.5px]">
                    <div className="flex justify-between text-[#526358]">
                      <span>Tạm tính</span>
                      <span className="font-medium text-[#18261E]">{formatVnd(cartSummary.gross)}</span>
                    </div>
                    <div className="flex justify-between font-semibold text-[#1B4332]">
                      <span>Chiết khấu ({Math.round(cartSummary.rate * 100)}%)</span>
                      <span>-{formatVnd(cartSummary.discountAmount)}</span>
                    </div>
                    <div className="flex justify-between border-t border-[#E6ECE3] pt-2.5 text-[16.5px] font-bold text-[#18261E]">
                      <span>Tổng thành tiền</span>
                      <span className="text-[#1B4332]">{formatVnd(cartSummary.net)}</span>
                    </div>
                    <p className="flex items-start gap-2 rounded-xl border border-[#FDE68A]/70 bg-[#FEF9EC] p-2.5 text-xs leading-relaxed text-[#92400E]">
                      <Gift className="mt-0.5 h-4 w-4 shrink-0 text-[#92400E]" />
                      <span>{cartSummary.gift}</span>
                    </p>
                  </div>

                  {/* Nút Đặt trà nổi bật với chuyển sắc xanh trà & đổ bóng tinh tế */}
                  {user ? (
                    <button
                      type="button"
                      disabled={streaming}
                      onClick={() =>
                        sendMessage(
                          `Xác nhận đặt đơn giao cho ${user.full_name}, SĐT ${user.phone}, địa chỉ ${user.address}`
                        )
                      }
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1B4332] to-[#2D6A4F] px-4 py-3 text-[13.5px] font-semibold text-white shadow-[0_6px_16px_-4px_rgba(27,67,50,0.35)] transition-all hover:-translate-y-0.5 hover:brightness-105 disabled:opacity-50"
                    >
                      <span>Đặt trà ngay về địa chỉ của tôi</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        onRequireLogin('Đăng nhập tài khoản Khách hàng để đặt trà cho giỏ hàng này.')
                      }
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1B4332] to-[#2D6A4F] px-4 py-3 text-[13.5px] font-semibold text-white shadow-[0_6px_16px_-4px_rgba(27,67,50,0.35)] transition-all hover:-translate-y-0.5 hover:brightness-105"
                    >
                      <Lock className="h-4 w-4" />
                      <span>Đăng nhập để đặt trà</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="mt-3.5 space-y-4">
                  <p className="rounded-xl bg-[#F6F7F2] p-3.5 text-[13.5px] leading-relaxed text-[#526358]">
                    Chưa có dòng trà nào được chọn. Khi bạn hỏi báo giá hoặc chọn số lượng, mức
                    chiết khấu sỉ và quà tặng đi kèm sẽ tự động hiển thị tại đây.
                  </p>

                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    {WHOLESALE_TIERS.map((t) => (
                      <div
                        key={t.label}
                        className="rounded-lg border border-[#E2E8DF] bg-[#FAFBF8] px-2 py-2.5"
                      >
                        <div className="font-semibold text-[#18261E]">≥{t.label}</div>
                        <div className="mt-0.5 font-bold text-[#1B4332]">-{t.percent}%</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Card 2: Xác nhận đơn hàng thành công */}
            {orderSucceeded && lastOrderResult && (
              <div className="rounded-2xl border border-[#C7DFCE] bg-[#F2F8F4] p-5 shadow-[0_4px_20px_-4px_rgba(20,54,40,0.06)]">
                <div className="flex items-center gap-2 text-[14.5px] font-bold text-[#1B4332]">
                  <CheckCircle2 className="h-4 w-4 text-[#1B4332]" />
                  Đặt hàng thành công
                </div>
                <div className="mt-2.5 space-y-1.5 text-[13.5px] text-[#526358]">
                  <div>
                    Mã đơn hàng:{' '}
                    <span className="font-semibold text-[#18261E]">
                      {String(lastOrderResult.order_id || '')}
                    </span>
                  </div>
                  <div>
                    Người nhận:{' '}
                    <span className="font-semibold text-[#18261E]">
                      {String(lastOrderResult.customer_name || '')}
                    </span>
                  </div>
                  <div>
                    Tổng thanh toán:{' '}
                    <span className="font-bold text-[#1B4332]">
                      {formatVnd(Number(lastOrderResult.final_amount || 0))}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 pt-1 text-xs font-medium text-[#1B4332]">
                    <PackageCheck className="h-4 w-4 shrink-0" />
                    <span>HTX đang đóng gói mẻ trà mới sao gửi đến bạn</span>
                  </div>
                </div>
              </div>
            )}

            {/* Card 3: Dòng trà đang quan tâm */}
            {discussedProducts.length > 0 && (
              <div className="rounded-2xl border border-[#E2E8DF] bg-white p-5 shadow-[0_4px_20px_-4px_rgba(20,54,40,0.06)]">
                <div className="mb-3 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#526358]">
                  <ShoppingBag className="h-3.5 w-3.5 text-[#1B4332]" />
                  Dòng trà đang quan tâm
                </div>
                <div className="space-y-2.5">
                  {discussedProducts.map((p) => (
                    <div
                      key={p.product_id}
                      className="flex items-center gap-2.5 rounded-xl border border-[#E2E8DF] bg-[#FAFBF8] p-2.5"
                    >
                      <img
                        src={resolveCardImage(p)}
                        alt={p.name}
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src =
                            '/assets/images/tea-thuong-hang.jpg';
                        }}
                        className="h-11 w-11 shrink-0 rounded-xl object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => onInspectProduct(p.product_id)}
                          className="block truncate text-left text-[13px] font-bold text-[#1B4332] hover:underline"
                        >
                          {p.name}
                        </button>
                        <div className="truncate text-xs text-[#526358]">{p.subtitle}</div>
                      </div>
                      <button
                        type="button"
                        disabled={streaming}
                        onClick={() => sendMessage(`Báo giá sỉ 10kg ${p.name} (${p.product_id})`)}
                        className="shrink-0 rounded-lg border border-[#1B4332]/30 bg-white px-2.5 py-1 text-xs font-semibold text-[#1B4332] transition-colors hover:border-[#1B4332] hover:bg-[#1B4332] hover:text-white"
                      >
                        Giá 10kg
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
    </section>
  );
};
