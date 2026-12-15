import React from 'react';
import { ArrowRight, CheckCircle2, Database, GitBranch, ShieldAlert, Wrench } from 'lucide-react';
import type { LiveTraceTimelineItem } from '../data/adminMockData';

interface AgentTraceViewerProps {
  timeline: LiveTraceTimelineItem[];
  activeNode: 'user' | 'sales_agent' | 'warehouse_agent' | 'tools_node';
}

export const AgentTraceViewer: React.FC<AgentTraceViewerProps> = ({ timeline, activeNode }) => {
  const nodeCls = (id: 'user' | 'sales_agent' | 'warehouse_agent' | 'tools_node') =>
    activeNode === id
      ? 'border-[#1B4332] bg-[#1B4332] text-white shadow-sm ring-2 ring-[#2D6A4F]/30'
      : 'border-[#DCE6DF] bg-white text-[#1B4332]';

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Sơ đồ LangGraph Directed StateGraph thu nhỏ */}
      <div className="border-b border-[#E2E8E4] bg-[#F4F8F5] p-3.5">
        <div className="mb-2 flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider text-[#526058]">
          <span className="flex items-center gap-1.5">
            <GitBranch className="h-3.5 w-3.5 text-[#1B4332]" />
            LangGraph Directed StateGraph
          </span>
          <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[9.5px] text-[#2D6A4F]">
            recursion_limit = 10
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-bold">
          <div className={`rounded-lg border px-2 py-1.5 ${nodeCls('user')}`}>[User]</div>
          <ArrowRight className="h-3 w-3 text-[#728278]" />
          <div className={`rounded-lg border px-2 py-1.5 ${nodeCls('sales_agent')}`}>[Sales Agent]</div>
          <div className="flex flex-col items-center">
            <span className="text-[8.5px] font-bold text-[#D97706]">Handoff</span>
            <ArrowRight className="h-3 w-3 text-[#D97706]" />
          </div>
          <div className={`rounded-lg border px-2 py-1.5 ${nodeCls('warehouse_agent')}`}>
            [Warehouse]
          </div>
          <ArrowRight className="h-3 w-3 text-[#728278]" />
          <div className={`rounded-lg border px-2 py-1.5 ${nodeCls('tools_node')}`}>[Tools Node]</div>
        </div>
      </div>

      {/* Timeline nhật ký suy luận thời gian thực */}
      <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5 text-xs">
        {timeline.map((item) => {
          const isRollback = item.stage === 'db_rollback' || item.dbStatus === 'ROLLBACK';
          const isCommit = item.stage === 'db_commit' || item.dbStatus === 'COMMIT';
          const isHandoff = item.stage === 'handoff';

          return (
            <div
              key={item.id}
              className={`relative rounded-xl border p-3 ${
                isRollback
                  ? 'border-red-200 bg-red-50/70'
                  : isCommit
                  ? 'border-emerald-200 bg-emerald-50/70'
                  : isHandoff
                  ? 'border-amber-200 bg-amber-50/70'
                  : 'border-[#E2E8E4] bg-[#F8FAF8]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-bold text-[#152A20]">
                  {isRollback ? (
                    <ShieldAlert className="h-3.5 w-3.5 text-[#DC2626]" />
                  ) : isCommit ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#2D6A4F]" />
                  ) : item.toolName ? (
                    <Wrench className="h-3.5 w-3.5 text-[#1B4332]" />
                  ) : (
                    <Database className="h-3.5 w-3.5 text-[#526058]" />
                  )}
                  <span className="text-[11.5px]">{item.title}</span>
                </div>
                <span className="font-mono text-[10px] text-[#6B7B72]">{item.timestamp}</span>
              </div>

              <p className="mt-1 text-[11px] leading-relaxed text-[#3B4A41]">{item.detail}</p>

              {(item.toolName || item.dbStatus) && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {item.toolName && (
                    <code className="rounded bg-[#1B4332]/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#1B4332]">
                      {item.toolName}
                    </code>
                  )}
                  {item.dbStatus && (
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                        item.dbStatus === 'COMMIT'
                          ? 'bg-[#2D6A4F] text-white'
                          : 'bg-[#DC2626] text-white'
                      }`}
                    >
                      DB {item.dbStatus}
                    </span>
                  )}
                </div>
              )}

              {item.argsJson && (
                <pre className="mt-1.5 overflow-x-auto rounded-lg bg-[#152A20] p-2 font-mono text-[9.5px] text-emerald-200">
                  {item.argsJson}
                </pre>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
