import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  MessageSquare,
  RotateCcw,
  Send,
  Sparkles,
  Wrench,
  X,
  Lock,
  ShoppingCart,
} from 'lucide-react';
import type { AuthUser, CartItem, ChatMessage, TraceEvent } from '../types';
import { formatVnd, resetChatSession, streamMultiAgentChat } from '../services/api';

interface MultiAgentChatWidgetProps {
  isOpen: boolean;
  onToggleOpen: (open: boolean) => void;
  pendingPrompt: string | null;
  onConsumePendingPrompt: () => void;
  threadId: string;
  token: string;
  user: AuthUser | null;
  cart: CartItem[];
  onCartUpdate: (cart: CartItem[]) => void;
  onOrderCompleted: () => void;
  onRequireLogin: (reason: string) => void;
}

const QUICK_PROMPTS = [
  'Phân biệt Chè Đinh và Nõn Tôm?',
  'Báo giá sỉ 12kg Chè Móc Câu 4 sao',
  'Đặt 5kg Nõn Tôm giao về Hà Nội',
  'Pha trà bằng nước sôi 100°C có được không?',
];

function renderSimpleMarkdown(md: string): string {
  if (!md) return '';
  let html = md.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  html = html.replace(
    /^&gt;\s?(.*)$/gm,
    '<blockquote class="my-2 border-l-2 border-[#C8963E] bg-[#FAF2E3] px-3 py-1.5 text-[12px] text-[#5B4118] rounded-r">$1</blockquote>'
  );
  html = html.replace(
    /^###\s+(.*)$/gm,
    '<h4 class="mt-2 mb-1 font-serif text-[14px] font-bold text-[#143625]">$1</h4>'
  );
  html = html.replace(
    /`([^`]+)`/g,
    '<code class="rounded bg-[#143625]/10 px-1 py-0.5 text-[11.5px] font-semibold text-[#143625]">$1</code>'
  );
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  html = html.replace(/^\s*-\s+(.*)$/gm, '<li class="ml-4 list-disc">$1</li>');
  html = html.replace(/\n/g, '<br />');
  return html;
}

const TraceCollapsible: React.FC<{ traces: TraceEvent[] }> = ({ traces }) => {
  const [expanded, setExpanded] = useState(false);
  if (!traces.length) return null;

  const toolsUsed = traces.filter((t) => t.type === 'tool_call').map((t) => t.tool);
  const hasHandoff = traces.some((t) => t.type === 'handoff');

  return (
    <div className="mb-2 rounded-xl border border-dashed border-[#D8D1C4] bg-white/90 text-[11px]">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between px-2.5 py-1.5 text-left font-semibold text-[#5A554B] hover:text-[#143625]"
      >
        <span className="flex items-center gap-1.5 truncate">
          <Wrench className="h-3 w-3 shrink-0 text-[#C8963E]" />
          <span>
            {toolsUsed.length > 0
              ? `Suy luận & ${toolsUsed.length} công cụ (${toolsUsed.join(', ')})`
              : `Tiến trình suy luận (${traces.length} bước)`}
            {hasHandoff ? ' • Handoff' : ''}
          </span>
        </span>
        {expanded ? (
          <ChevronDown className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 shrink-0" />
        )}
      </button>

      {expanded && (
        <div className="space-y-1 border-t border-[#EFECE6] px-2.5 py-2">
          {traces.map((t, idx) => {
            if (t.type === 'tool_call') {
              return (
                <div
                  key={idx}
                  className="rounded-md border-l-2 border-blue-500 bg-blue-50/70 px-2 py-1 text-blue-950"
                >
                  🛠️ <code>{t.tool}</code> → {t.summary}
                </div>
              );
            }
            if (t.type === 'handoff') {
              return (
                <div
                  key={idx}
                  className="rounded-md border-l-2 border-orange-500 bg-orange-50 px-2 py-1 font-semibold text-orange-900"
                >
                  🔀 AGENT HANDOFF: <code>{t.from}</code> → <code>{t.to}</code>
                </div>
              );
            }
            if (t.type === 'guardrail') {
              return (
                <div
                  key={idx}
                  className="rounded-md border-l-2 border-amber-600 bg-amber-50 px-2 py-1 font-semibold text-amber-900"
                >
                  🛡️ [{t.name}] {t.message}
                </div>
              );
            }
            return (
              <div
                key={idx}
                className="rounded-md border-l-2 border-emerald-700 bg-[#FAF8F5] px-2 py-1 text-[#3F3C36]"
              >
                🤖 <strong>{t.agent}:</strong> {t.message}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const MultiAgentChatWidget: React.FC<MultiAgentChatWidgetProps> = ({
  isOpen,
  onToggleOpen,
  pendingPrompt,
  onConsumePendingPrompt,
  threadId,
  token,
  user,
  cart,
  onCartUpdate,
  onOrderCompleted,
  onRequireLogin,
}) => {
  const [activeAgent, setActiveAgent] = useState<'sales_agent' | 'warehouse_agent'>('sales_agent');
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      agent: 'sales_agent',
      content:
        'Xin kính chào Quý khách! Tôi là **Trợ lý Đa tác tử Chè OCOP Thái Nguyên**.\n\nBạn có thể hỏi đáp miễn phí về 28 dòng trà, nhiệt độ pha chuẩn `80°C–85°C` và tính giá sỉ bậc thang (10% / 15% / 20%). Để **chốt đơn trừ kho FEFO**, hãy đăng nhập tài khoản Khách hàng nhé!',
      timestamp: 'Sẵn sàng',
    },
  ]);

  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isOpen]);

  const sendMessage = async (text: string) => {
    const clean = text.trim();
    if (!clean || streaming) return;
    setStreaming(true);
    setInput('');
    setActiveAgent('sales_agent');

    const now = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const botId = `bot-${Date.now()}`;

    setMessages((prev) => [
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
          setActiveAgent(ag);
          setMessages((prev) => prev.map((m) => (m.id === botId ? { ...m, agent: ag } : m)));
        },
        onTrace: (ev) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === botId ? { ...m, traces: [...(m.traces || []), ev] } : m))
          );
        },
        onToken: (chunk) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === botId ? { ...m, content: m.content + chunk } : m))
          );
        },
        onDone: (payload) => {
          const orderSucceeded =
            payload.last_order_result && payload.last_order_result.status === 'SUCCESS';
          if (orderSucceeded) {
            onCartUpdate([]);
            onOrderCompleted();
          } else {
            onCartUpdate(payload.cart || []);
          }
          setActiveAgent(payload.current_agent || 'sales_agent');
          if (payload.requires_login) {
            setMessages((prev) =>
              prev.map((m) => (m.id === botId ? { ...m, requiresLogin: true } : m))
            );
          }
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi kết nối FastAPI';
      setMessages((prev) =>
        prev.map((m) => (m.id === botId ? { ...m, content: `⚠️ ${msg}` } : m))
      );
    } finally {
      setStreaming(false);
    }
  };

  // Tự động gửi câu hỏi nếu người dùng bấm nút từ thẻ sản phẩm / bộ tính giá sỉ
  useEffect(() => {
    if (pendingPrompt && isOpen && !streaming) {
      const p = pendingPrompt;
      onConsumePendingPrompt();
      sendMessage(p);
    }
  }, [pendingPrompt, isOpen]);

  const handleReset = async () => {
    await resetChatSession(threadId, token);
    onCartUpdate([]);
    setActiveAgent('sales_agent');
    setMessages([
      {
        id: `reset-${Date.now()}`,
        role: 'assistant',
        agent: 'sales_agent',
        content: 'Đã làm mới phiên hội thoại. Quý khách cần tư vấn phẩm trà hay báo giá sỉ nào ạ?',
        timestamp: 'Vừa xong',
      },
    ]);
  };

  return (
    <div className="fixed right-5 bottom-5 z-50 flex flex-col items-end">
      {/* Cửa sổ Chat khi mở */}
      {isOpen && (
        <div className="mb-3 flex h-[min(600px,calc(100vh-110px))] w-[min(420px,calc(100vw-28px))] flex-col overflow-hidden rounded-2xl border border-[#DDD6C9] bg-white shadow-2xl">
          {/* Header với Badge Agent động */}
          <div className="flex items-center justify-between bg-[#143625] px-4 py-3 text-white">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-serif text-sm font-bold">OCOPTea Multi-Agent</span>
              </div>
              <div className="mt-1 flex items-center gap-1.5">
                {activeAgent === 'warehouse_agent' ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/20 px-2 py-0.5 text-[10.5px] font-bold text-orange-200">
                    🟠 Warehouse Agent (Thủ kho FEFO)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2 py-0.5 text-[10.5px] font-bold text-emerald-200">
                    🟢 Sales Agent (Tea Sommelier)
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={handleReset}
                title="Làm mới hội thoại"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white hover:bg-white/20"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => onToggleOpen(false)}
                title="Thu gọn"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Gợi ý câu hỏi nhanh (Quick Prompts) */}
          <div className="flex flex-wrap gap-1.5 border-b border-[#EFECE6] bg-[#FAF8F5] px-3 py-2">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                disabled={streaming}
                onClick={() => sendMessage(q)}
                className="rounded-full border border-[#E2DCD1] bg-white px-2.5 py-1 text-[11px] font-medium text-[#3F3C36] transition-colors hover:border-[#C8963E] hover:text-[#143625] disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Danh sách tin nhắn */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-[#FDFCFA] p-3.5 text-[13px]">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                {m.role === 'user' ? (
                  <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-[#1A1A1A] px-3.5 py-2.5 text-white">
                    {m.content}
                  </div>
                ) : (
                  <div className="w-full max-w-[96%] rounded-2xl rounded-bl-sm border border-[#E7E2D8] bg-[#FAF8F5] p-3 text-[#1A1A1A]">
                    <div className="mb-1.5 flex items-center justify-between text-[10.5px]">
                      <span
                        className={`font-bold ${m.agent === 'warehouse_agent' ? 'text-orange-700' : 'text-[#143625]'
                          }`}
                      >
                        {m.agent === 'warehouse_agent'
                          ? '🟠 Warehouse Agent (Thủ kho FEFO)'
                          : '🟢 Sales Agent (Tea Sommelier)'}
                      </span>
                      <span className="text-[#8A8478]">{m.timestamp}</span>
                    </div>

                    {m.traces && m.traces.length > 0 && <TraceCollapsible traces={m.traces} />}

                    <div
                      className="leading-relaxed text-[#262420]"
                      dangerouslySetInnerHTML={{
                        __html: m.content
                          ? renderSimpleMarkdown(m.content)
                          : '<span class="text-[#8A8478]">Đang suy luận...</span>',
                      }}
                    />

                    {m.requiresLogin && (
                      <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-[#C8963E] bg-white p-2.5">
                        <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[#7D531B]">
                          <Lock className="h-3.5 w-3.5 text-[#C8963E]" />
                          Đăng nhập để chốt đơn FEFO
                        </span>
                        <button
                          onClick={() =>
                            onRequireLogin(
                              'Đăng nhập tài khoản Khách hàng để hoàn tất đặt đơn trừ kho FEFO.'
                            )
                          }
                          className="rounded-lg bg-[#1A1A1A] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#143625]"
                        >
                          Đăng nhập →
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
            <div ref={endRef} />
          </div>

          {/* Thanh tóm tắt Shared Cart State nếu có */}
          {cart.length > 0 && (
            <div className="flex items-center justify-between border-t border-[#E5D3B3] bg-[#FAF2E3] px-3.5 py-2 text-[11.5px] text-[#7D531B]">
              <span className="flex items-center gap-1.5 truncate">
                <ShoppingCart className="h-3.5 w-3.5 shrink-0 text-[#C8963E]" />
                <strong>{cart[0].product_id}</strong> × {cart[0].quantity_kg} •{' '}
                <strong>{formatVnd(cart[0].subtotal)}</strong>
              </span>
              {!user && (
                <button
                  onClick={() => onRequireLogin('Đăng nhập để chốt đơn cho giỏ hàng tạm của bạn.')}
                  className="shrink-0 font-bold underline"
                >
                  Đăng nhập chốt đơn
                </button>
              )}
            </div>
          )}

          {/* Ô nhập chat */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="flex items-center gap-2 border-t border-[#E7E2D8] bg-white p-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Hỏi về trà OCOP, cách pha, giá sỉ, chốt đơn..."
              disabled={streaming}
              className="flex-1 rounded-xl border border-[#E2DCD1] bg-[#FAF8F5] px-3.5 py-2 text-xs text-[#1A1A1A] outline-none focus:border-[#143625] focus:bg-white"
            />
            <button
              type="submit"
              disabled={streaming || !input.trim()}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1A1A1A] text-white transition-colors hover:bg-[#143625] disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}

      {/* Nút kích hoạt cố định góc dưới phải (#1A1A1A, viền mỏng) */}
      <button
        onClick={() => onToggleOpen(!isOpen)}
        className="inline-flex items-center gap-2.5 rounded-full border border-[#C8963E]/45 bg-[#1A1A1A] px-5 py-3 text-sm font-semibold text-white shadow-xl transition-all hover:-translate-y-0.5 hover:bg-[#143625]"
      >
        <MessageSquare className="h-4 w-4 text-[#C8963E]" />
        <span>Tư vấn Trà &amp; Chốt đơn AI</span>
        <Sparkles className="h-4 w-4 text-[#F5D693]" />
      </button>
    </div>
  );
};
