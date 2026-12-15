import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bot,
  ChevronDown,
  ChevronRight,
  Send,
  Terminal,
  Wrench,
} from 'lucide-react';
import type { ChatMessage, TraceEvent } from '../types';
import type { LiveTraceTimelineItem } from '../data/adminMockData';
import { AgentTraceViewer } from './AgentTraceViewer';

interface WarehouseAgentPanelProps {
  messages: ChatMessage[];
  streaming: boolean;
  timeline: LiveTraceTimelineItem[];
  activeTraceNode: 'user' | 'sales_agent' | 'warehouse_agent' | 'tools_node';
  onSendPrompt: (prompt: string) => void;
}

const QUICK_PROMPT_CHIPS = [
  { icon: '🔍', label: 'Rà soát lô lưu kho > 180 ngày', prompt: 'Kiểm tra các lô chè tồn quá 6 tháng (> 180 ngày) và đề xuất xả hàng FEFO' },
  { icon: '📊', label: 'Báo cáo doanh thu & xuất nhập tồn', prompt: 'Thống kê doanh thu và tổng hợp báo cáo xuất nhập tồn kho HTX hôm nay' },
  { icon: '⚠️', label: 'Kiểm tra sản phẩm dưới Safety Stock', prompt: 'Lên kế hoạch sao sấy bổ sung cho các sản phẩm dưới mức tồn an toàn Safety Stock' },
];

function renderMarkdown(md: string): string {
  if (!md) return '';
  let html = md.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  html = html.replace(
    /^&gt;\s?(.*)$/gm,
    '<blockquote class="my-1.5 border-l-2 border-[#D97706] bg-amber-50/70 px-2.5 py-1 text-[11px] text-[#78350F] rounded-r">$1</blockquote>'
  );
  html = html.replace(
    /^###\s+(.*)$/gm,
    '<h4 class="mt-2 mb-1 font-serif text-[13px] font-bold text-[#1B4332]">$1</h4>'
  );
  html = html.replace(
    /`([^`]+)`/g,
    '<code class="rounded bg-[#1B4332]/10 px-1 py-0.5 text-[10.5px] font-semibold text-[#1B4332]">$1</code>'
  );
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  html = html.replace(/^\s*-\s+(.*)$/gm, '<li class="ml-4 list-disc">$1</li>');
  html = html.replace(/\n/g, '<br />');
  return html;
}

const ToolExecutionCard: React.FC<{ traces: TraceEvent[] }> = ({ traces }) => {
  const [open, setOpen] = useState(false);
  const toolCalls = traces.filter((t) => t.type === 'tool_call');
  if (toolCalls.length === 0) return null;

  return (
    <div className="mb-2 overflow-hidden rounded-xl border border-[#DCE6DF] bg-[#F1F6F3]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-2.5 py-1.5 text-left text-[10.5px] font-bold text-[#1B4332] hover:bg-[#E7F0EA]"
      >
        <span className="flex items-center gap-1.5">
          <Wrench className="h-3 w-3 text-[#2D6A4F]" />
          Đã gọi {toolCalls.map((t) => t.tool).join(', ')}
        </span>
        {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
      </button>
      {open && (
        <div className="space-y-1.5 border-t border-[#DCE6DF] bg-[#152A20] p-2.5 font-mono text-[10px] text-emerald-100">
          {toolCalls.map((tc, i) => (
            <div key={i} className="space-y-1">
              <div className="font-bold text-amber-300">Tool: {tc.tool}</div>
              <div>Input: {JSON.stringify(tc.args || {})}</div>
              <div className="text-emerald-300">Output: {tc.summary || 'OK'}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const WarehouseAgentPanel: React.FC<WarehouseAgentPanelProps> = ({
  messages,
  streaming,
  timeline,
  activeTraceNode,
  onSendPrompt,
}) => {
  const [subTab, setSubTab] = useState<'chat' | 'trace'>('chat');
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (subTab === 'chat') {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, subTab]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = input.trim();
    if (!clean || streaming) return;
    setInput('');
    onSendPrompt(clean);
  };

  return (
    <aside className="flex h-[740px] flex-col overflow-hidden rounded-2xl border border-[#E2E8E4] bg-white shadow-sm xl:sticky xl:top-20">
      {/* Header Panel Cột Phải */}
      <div className="bg-[#1B4332] px-4 py-3.5 text-white">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-300/35 bg-amber-400/20 text-amber-200">
              <Bot className="h-5 w-5" />
            </span>
            <div>
              <div className="text-xs font-bold">Smart Warehouse Agent</div>
              <div className="text-[10.5px] text-emerald-200">
                Thủ kho AI • ACID R/W &amp; Live Trace
              </div>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-300" />
            Active
          </span>
        </div>

        {/* 2 Tab con chuyển đổi nhanh: Chat vs Live StateGraph Trace */}
        <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl bg-black/25 p-1 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setSubTab('chat')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition-all ${
              subTab === 'chat'
                ? 'bg-white text-[#1B4332] shadow-xs'
                : 'text-emerald-100/85 hover:bg-white/10'
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
            Chat Thủ kho AI
          </button>
          <button
            type="button"
            onClick={() => setSubTab('trace')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition-all ${
              subTab === 'trace'
                ? 'bg-white text-[#1B4332] shadow-xs'
                : 'text-emerald-100/85 hover:bg-white/10'
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            Live StateGraph ({timeline.length})
          </button>
        </div>
      </div>

      {subTab === 'trace' ? (
        <AgentTraceViewer timeline={timeline} activeNode={activeTraceNode} />
      ) : (
        <>
          {/* 3 Quick Prompt Chips */}
          <div className="border-b border-[#E2E8E4] bg-[#F8FAF8] px-3 py-2.5">
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROMPT_CHIPS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  disabled={streaming}
                  onClick={() => onSendPrompt(chip.prompt)}
                  className="rounded-lg border border-[#DCE6DF] bg-white px-2.5 py-1 text-left text-[11px] font-semibold text-[#1B4332] transition-colors hover:border-[#2D6A4F] hover:bg-[#EDF4EF] disabled:opacity-50"
                >
                  {chip.icon} {chip.label}
                </button>
              ))}
            </div>
          </div>

          {/* Luồng tin nhắn SSE + Tool Execution Card */}
          <div className="flex-1 space-y-3 overflow-y-auto p-3.5 text-xs">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`rounded-xl p-3 leading-relaxed ${
                  m.role === 'user'
                    ? 'ml-6 bg-[#1B4332] text-white'
                    : 'border border-[#E2E8E4] bg-[#F8FAF8] text-[#152A20]'
                }`}
              >
                {m.role === 'assistant' && m.traces && m.traces.length > 0 && (
                  <ToolExecutionCard traces={m.traces} />
                )}
                <div
                  dangerouslySetInnerHTML={{
                    __html: m.content
                      ? renderMarkdown(m.content)
                      : '<span class="text-[#6B7B72]">Đang thực thi inventory_analytics_tool...</span>',
                  }}
                />
                <div
                  className={`mt-1.5 text-right text-[10px] ${
                    m.role === 'user' ? 'text-emerald-200/75' : 'text-[#6B7B72]'
                  }`}
                >
                  {m.timestamp}
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </div>

          {/* Ô nhập lệnh */}
          <form onSubmit={handleSubmit} className="flex gap-2 border-t border-[#E2E8E4] bg-white p-2.5">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Hỏi Thủ kho AI (vd: rà lô > 180 ngày)..."
              disabled={streaming}
              className="flex-1 rounded-xl border border-[#E2E8E4] bg-[#F8FAF8] px-3 py-2 text-xs outline-none focus:border-[#1B4332] focus:bg-white"
            />
            <button
              type="submit"
              disabled={streaming || !input.trim()}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1B4332] text-white transition-colors hover:bg-[#2D6A4F] disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </>
      )}
    </aside>
  );
};
