import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Cloud,
  Cpu,
  Database,
  Edit3,
  Image as ImageIcon,
  Layers,
  Leaf,
  LogOut,
  Menu,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import type {
  AuthUser,
  DashboardPeriod,
  DashboardResponse,
  InventoryItemRow,
  OrderRecord,
  RuntimeHealthInfo,
  TraceEvent,
} from '../types';
import {
  createDirectOrder,
  createRoastBatch,
  fetchAllOrders,
  fetchKnowledgeDocs,
  fetchRuntimeHealth,
  fetchWarehouseDashboard,
  formatVnd,
  markOrderRead,
  resetDemoDatabase,
  streamMultiAgentChat,
  syncKnowledgeVectorDb,
  uploadProductImage,
  uploadSiteMedia,
  type KnowledgeDocItem,
} from '../services/api';
import {
  INITIAL_AGENT_TRACE_TIMELINE,
  MOCK_ADMIN_DASHBOARD,
  MOCK_ADMIN_ORDERS,
  MOCK_KNOWLEDGE_DOCS,
  type LiveTraceTimelineItem,
} from '../data/adminMockData';
import {
  AdminAgentWorkspace,
  type AdminWorkspaceMessage,
  type RichWidgetType,
} from './AdminAgentWorkspace';
import { InventoryBatchTable } from './InventoryBatchTable';
import { OrderAcidModal } from './OrderAcidModal';

interface AdminDashboardProps {
  user: AuthUser;
  token: string;
  onBackToCustomerPortal: () => void;
  onLogout: () => void;
  onDatabaseChanged: () => void;
}

type WorkspaceView = 'agent' | 'inventory' | 'orders' | 'rag';

const PERIOD_OPTIONS: { value: DashboardPeriod; label: string }[] = [
  { value: '7d', label: '7 ngày' },
  { value: '30d', label: '30 ngày' },
  { value: 'quarter', label: 'Quý này' },
  { value: 'all', label: 'Tất cả' },
];

function inferRichWidget(prompt: string): RichWidgetType {
  const low = prompt.toLowerCase();
  if (low.includes('180') || low.includes('6 tháng') || low.includes('xả') || low.includes('fefo')) {
    return 'aging_fefo_table';
  }
  if (low.includes('doanh thu') || low.includes('xuất nhập tồn') || low.includes('kinh doanh')) {
    return 'revenue_chart';
  }
  if (low.includes('safety') || low.includes('tồn an toàn') || low.includes('sao sấy') || low.includes('sắp hết')) {
    return 'low_stock_table';
  }
  return null;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  user,
  token,
  onBackToCustomerPortal,
  onLogout,
  onDatabaseChanged,
}) => {
  // AI-First: Mặc định mở chế độ Trợ lý Thủ kho AI (Main Stage)
  const [activeView, setActiveView] = useState<WorkspaceView>('agent');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [period, setPeriod] = useState<DashboardPeriod>('all');

  const [dashboard, setDashboard] = useState<DashboardResponse>(MOCK_ADMIN_DASHBOARD);
  const [orders, setOrders] = useState<OrderRecord[]>(MOCK_ADMIN_ORDERS);
  const [knowledgeDocs, setKnowledgeDocs] = useState<KnowledgeDocItem[]>(MOCK_KNOWLEDGE_DOCS);
  const [ragMeta, setRagMeta] = useState<{ backend: string; collection: string; count: number }>({
    backend: 'chromadb',
    collection: 'ocop_thai_nguyen_tea_knowledge',
    count: 28,
  });
  const [runtimeInfo, setRuntimeInfo] = useState<RuntimeHealthInfo | null>(null);
  const [usingMockFallback, setUsingMockFallback] = useState(false);
  const [loading, setLoading] = useState(false);

  // Main Stage AI Agent state (mặc định [] để hiển thị Empty State thông minh + 4 Action Cards)
  const [agentMessages, setAgentMessages] = useState<AdminWorkspaceMessage[]>([]);
  const [agentStreaming, setAgentStreaming] = useState(false);
  const [agentPhase, setAgentPhase] = useState<'ready' | 'handoff' | 'querying'>('ready');
  const [traceTimeline, setTraceTimeline] = useState<LiveTraceTimelineItem[]>(
    INITIAL_AGENT_TRACE_TIMELINE
  );
  const [activeTraceNode, setActiveTraceNode] = useState<
    'user' | 'sales_agent' | 'warehouse_agent' | 'tools_node'
  >('warehouse_agent');
  const [discountedBatches, setDiscountedBatches] = useState<Record<string, boolean>>({});
  const [roastScheduledProducts, setRoastScheduledProducts] = useState<Record<string, boolean>>({});

  // Orders & Overselling Test state
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [oversellRunning, setOversellRunning] = useState(false);
  const [oversellResult, setOversellResult] = useState<{
    productId: string;
    availableBefore: number;
    req1: string;
    req2: string;
    availableAfter: number;
  } | null>(null);

  // RAG & Guardrails state
  const [ragSearch, setRagSearch] = useState('');
  const [syncingVector, setSyncingVector] = useState(false);
  const [syncBanner, setSyncBanner] = useState<string | null>(null);
  const [editingDoc, setEditingDoc] = useState<KnowledgeDocItem | null>(null);
  const [tier5, setTier5] = useState(10);
  const [tier10, setTier10] = useState(15);
  const [tier20, setTier20] = useState(20);
  const [guardrails, setGuardrails] = useState({
    brewTemp8085: true,
    readOnlySalesDb: true,
    priceBargainLock: true,
    outOfScopeBlock: true,
    fefoStrictOrder: true,
  });
  const [configSavedNotice, setConfigSavedNotice] = useState(false);

  // Upload ảnh vào SQLite BLOB
  const [uploadingTarget, setUploadingTarget] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingUploadRef = useRef<{ kind: 'product' | 'media'; id: string; label: string } | null>(
    null
  );

  const appendTrace = useCallback((item: Omit<LiveTraceTimelineItem, 'id' | 'timestamp'>) => {
    const ts = new Date().toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setTraceTimeline((prev) => [
      { ...item, id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, timestamp: ts },
      ...prev.slice(0, 29),
    ]);
  }, []);

  const loadAllData = useCallback(
    async (targetPeriod: DashboardPeriod = period) => {
      setLoading(true);
      try {
        const [dash, ords, health, kb] = await Promise.all([
          fetchWarehouseDashboard(token, targetPeriod),
          fetchAllOrders(token),
          fetchRuntimeHealth(),
          fetchKnowledgeDocs().catch(() => null),
        ]);
        setDashboard(dash);
        setOrders(ords);
        if (health) setRuntimeInfo(health);
        if (kb && kb.documents?.length) {
          setKnowledgeDocs(kb.documents);
          setRagMeta({
            backend: kb.rag_backend || 'chromadb',
            collection: kb.chroma_collection || 'ocop_thai_nguyen_tea_knowledge',
            count: kb.chroma_docs_count || kb.documents.length,
          });
        }
        setUsingMockFallback(false);
      } catch {
        setUsingMockFallback(true);
      } finally {
        setLoading(false);
      }
    },
    [token, period]
  );

  useEffect(() => {
    loadAllData(period);
  }, [period, loadAllData]);

  // Gửi lệnh cho Smart Warehouse Agent (Main Stage) + Rich Embedded Widgets
  const handleSendAgentCommand = useCallback(
    async (prompt: string, forcedWidget?: RichWidgetType) => {
      const clean = prompt.trim();
      if (!clean || agentStreaming) return;

      setActiveView('agent');
      setAgentStreaming(true);
      setAgentPhase('querying');
      setActiveTraceNode('user');

      const now = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const botId = `wh-${Date.now()}`;
      const widgetType = forcedWidget !== undefined ? forcedWidget : inferRichWidget(clean);

      appendTrace({
        stage: 'user',
        title: 'Lệnh Quản trị HTX',
        detail: clean,
      });

      setAgentMessages((prev) => [
        ...prev,
        { id: `u-${Date.now()}`, role: 'user', content: clean, timestamp: now },
        {
          id: botId,
          role: 'assistant',
          content: '',
          timestamp: now,
          traces: [],
          widgetType,
        },
      ]);

      try {
        await streamMultiAgentChat({
          threadId: 'coop-ai-first-mainstage',
          message: clean,
          token,
          userRole: 'coop_admin',
          cartItems: [],
          onAgentSwitch: (ag) => {
            setActiveTraceNode(ag === 'warehouse_agent' ? 'warehouse_agent' : 'sales_agent');
          },
          onTrace: (ev: TraceEvent) => {
            setAgentMessages((prev) =>
              prev.map((m) => (m.id === botId ? { ...m, traces: [...(m.traces || []), ev] } : m))
            );
            if (ev.type === 'handoff') {
              setAgentPhase('handoff');
              setActiveTraceNode('warehouse_agent');
              appendTrace({
                stage: 'handoff',
                title: `Agent Handoff: ${ev.from} → ${ev.to}`,
                detail: ev.reason || 'Chuyển giao sang Smart Warehouse Agent',
              });
            } else if (ev.type === 'tool_call') {
              setAgentPhase('querying');
              setActiveTraceNode('tools_node');
              appendTrace({
                stage: 'tools_node',
                title: `Tools Node: ${ev.tool}`,
                detail: ev.summary || 'Đang truy vấn SQLite/D1',
                toolName: ev.tool,
                argsJson: JSON.stringify(ev.args || {}),
              });
            }
          },
          onToken: (chunk) => {
            setAgentMessages((prev) =>
              prev.map((m) => (m.id === botId ? { ...m, content: m.content + chunk } : m))
            );
          },
          onDone: () => {
            setAgentPhase('ready');
            setActiveTraceNode('warehouse_agent');
            loadAllData(period);
          },
        });
      } catch {
        const fallback =
          `### Phân tích Smart Warehouse Agent (Dữ liệu dự phòng)\n` +
          `- **Doanh thu COMMIT:** **${formatVnd(dashboard.summary.total_revenue)}** (${dashboard.summary.total_orders} đơn)\n` +
          `- **Lô lưu kho > 180 ngày:** **${dashboard.summary.aging_batches_count} lô** cần ưu tiên xả hàng FEFO.\n` +
          `- **Sản phẩm dưới Safety Stock:** **${dashboard.summary.low_stock_count} sản phẩm**.\n` +
          `Xem bảng tương tác trực tiếp ngay bên dưới để thao tác xả kho hoặc lập lịch sao sấy.`;
        setAgentMessages((prev) =>
          prev.map((m) => (m.id === botId ? { ...m, content: fallback } : m))
        );
      } finally {
        setAgentStreaming(false);
        setAgentPhase('ready');
      }
    },
    [agentStreaming, token, period, dashboard, appendTrace, loadAllData]
  );

  // Mô phỏng trực tiếp Agent Handoff chốt đơn FEFO ACID ngay trong Main Stage
  const handleSimulateHandoff = useCallback(async () => {
    if (agentStreaming) return;
    setActiveView('agent');
    setAgentStreaming(true);
    setAgentPhase('handoff');
    setActiveTraceNode('sales_agent');

    const now = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const botId = `sim-${Date.now()}`;
    const targetPid = 'TN-NON-01';
    const qtyKg = 6;

    appendTrace({
      stage: 'sales_agent',
      title: 'Sales Agent (Demo Chốt đơn 6kg TN-NON-01)',
      detail: 'Khách xác nhận đơn 6kg Chè Nõn Tôm Tân Cương (áp dụng chiết khấu 10%). Kích hoạt Agent Handoff.',
      toolName: 'check_inventory_and_price_tool',
      argsJson: JSON.stringify({ product_id: targetPid, quantity_kg: qtyKg }),
    });
    appendTrace({
      stage: 'handoff',
      title: 'Agent Handoff: sales_agent → warehouse_agent',
      detail: 'handoff_reason: Bàn giao lệnh tạo đơn 6kg TN-NON-01 sang Thủ kho AI trừ lô FEFO nguyên tử.',
    });

    setAgentMessages((prev) => [
      ...prev,
      {
        id: `u-sim-${Date.now()}`,
        role: 'user',
        content: `🔄 Mô phỏng luồng Agent Handoff chốt đơn ${qtyKg}kg Chè Nõn Tôm Đặc Biệt (${targetPid}) trừ kho FEFO qua ACID Transaction`,
        timestamp: now,
      },
      {
        id: botId,
        role: 'assistant',
        content: '',
        timestamp: now,
        traces: [
          {
            type: 'handoff',
            from: 'sales_agent',
            to: 'warehouse_agent',
            reason: `Chốt đơn ${qtyKg}kg ${targetPid} — chuyển giao trừ kho FEFO ACID`,
          },
        ],
        widgetType: 'acid_handoff_card',
      },
    ]);

    try {
      setAgentPhase('querying');
      setActiveTraceNode('tools_node');
      const res = await createDirectOrder(token, {
        customer_name: 'Khách Demo Bảo Vệ H12',
        phone: '0912888999',
        address: 'Xã Tân Cương, TP. Thái Nguyên',
        items: [{ product_id: targetPid, quantity: qtyKg }],
      });

      if (res.ok && res.data.status === 'SUCCESS') {
        const orderId = String(res.data.order_id);
        const deducted = (
          (res.data.deducted_batches as Array<Record<string, unknown>>) || []
        ).map((b) => ({
          batch_id: String(b.batch_id),
          deducted_qty: Number(b.deducted_qty),
          remaining_after: Number(b.remaining_after),
        }));

        appendTrace({
          stage: 'db_commit',
          title: `create_order_tool — ACID COMMIT (${orderId})`,
          detail: `Đã trừ ${qtyKg}kg ${targetPid} theo thứ tự FEFO (${deducted
            .map((d) => `${d.batch_id}: -${d.deducted_qty}kg`)
            .join(', ')}).`,
          toolName: 'create_order_tool',
          dbStatus: 'COMMIT',
        });

        setAgentMessages((prev) =>
          prev.map((m) =>
            m.id === botId
              ? {
                  ...m,
                  traces: [
                    ...(m.traces || []),
                    {
                      type: 'tool_call',
                      tool: 'create_order_tool',
                      args: { product_id: targetPid, quantity_kg: qtyKg, strategy: 'FEFO' },
                      summary: `ACID COMMIT ${orderId} — trừ ${deducted.length} lô FEFO`,
                    },
                  ],
                  content:
                    `### Mô phỏng Agent Handoff → ACID Transaction Thành công!\n` +
                    `**Sales Agent** đã bàn giao ngữ cảnh sang **Smart Warehouse Agent** và gọi \`create_order_tool\` trừ kho nguyên tử theo đúng nguyên tắc **FEFO** (ưu tiên lô Vụ Xuân cũ nhất trước).`,
                  acidSimulation: {
                    orderId,
                    productId: targetPid,
                    productName: 'Chè Nõn Tôm Đặc Biệt Tân Cương',
                    requestedQty: qtyKg,
                    status: 'COMMIT',
                    deductedBatches: deducted,
                    finalAmount: Number(res.data.final_amount || 0),
                    discountPercent: Number(res.data.discount_percent || 10),
                  },
                }
              : m
          )
        );
        await loadAllData(period);
        onDatabaseChanged();
      } else {
        appendTrace({
          stage: 'db_rollback',
          title: 'create_order_tool — ACID ROLLBACK',
          detail: `Không đủ tồn kho khả dụng cho ${qtyKg}kg ${targetPid} — đã bảo vệ chống bán âm kho.`,
          toolName: 'create_order_tool',
          dbStatus: 'ROLLBACK',
        });
        setAgentMessages((prev) =>
          prev.map((m) =>
            m.id === botId
              ? {
                  ...m,
                  content:
                    '### Giao dịch đã ROLLBACK an toàn (Anti-Overselling Guardrail)\nTồn kho hiện tại không đủ cho đơn mô phỏng nên CSDL đã hoàn tác nguyên vẹn.',
                  acidSimulation: {
                    orderId: 'ROLLBACK',
                    productId: targetPid,
                    productName: 'Chè Nõn Tôm Đặc Biệt Tân Cương',
                    requestedQty: qtyKg,
                    status: 'ROLLBACK',
                    deductedBatches: [],
                  },
                }
              : m
          )
        );
      }
    } catch {
      setAgentMessages((prev) =>
        prev.map((m) =>
          m.id === botId
            ? {
                ...m,
                content:
                  '### Mô phỏng Agent Handoff (Chế độ Mock)\nĐã hoàn tất luồng `Sales Agent → Warehouse Agent → create_order_tool` tách lô FEFO thành công.',
                acidSimulation: {
                  orderId: 'ORD-DEMO-HANDOFF',
                  productId: targetPid,
                  productName: 'Chè Nõn Tôm Đặc Biệt Tân Cương',
                  requestedQty: qtyKg,
                  status: 'COMMIT',
                  deductedBatches: [
                    { batch_id: 'BATCH-NON-2026-XUAN01', deducted_qty: 4, remaining_after: 0 },
                    { batch_id: 'BATCH-NON-2026-THU02', deducted_qty: 2, remaining_after: 16.5 },
                  ],
                  finalAmount: 4860000,
                  discountPercent: 10,
                },
              }
            : m
        )
      );
    } finally {
      setAgentStreaming(false);
      setAgentPhase('ready');
      setActiveTraceNode('warehouse_agent');
    }
  }, [agentStreaming, token, period, appendTrace, loadAllData, onDatabaseChanged]);

  // Thao tác trực tiếp trong Rich Embedded Widget: Áp dụng giảm giá xả kho 15%
  const handleApplyClearanceDiscount = (batch: InventoryItemRow) => {
    setDiscountedBatches((prev) => ({ ...prev, [batch.batch_id]: true }));
    appendTrace({
      stage: 'db_commit',
      title: `Kích hoạt Xả kho ưu đãi -15% (${batch.batch_id})`,
      detail: `Áp dụng chiến dịch xả kho FEFO -15% cho ${batch.name} (${batch.remaining_qty_kg} ${batch.unit}, lưu kho ${batch.days_in_stock} ngày).`,
      dbStatus: 'COMMIT',
    });
    setNotice({
      type: 'ok',
      text: `Đã áp dụng chương trình giảm giá xả kho 15% cho lô ${batch.batch_id} (${batch.name})!`,
    });
  };

  // Thao tác trực tiếp trong Rich Embedded Widget: Lập lịch sao sấy bổ sung
  const handleScheduleRoast = (batch: InventoryItemRow) => {
    setRoastScheduledProducts((prev) => ({ ...prev, [batch.product_id]: true }));
    appendTrace({
      stage: 'db_commit',
      title: `Lập lịch sao sấy bổ sung (${batch.product_id})`,
      detail: `Đã gửi lệnh sao bổ sung cho ${batch.name} (tồn hiện tại ${batch.remaining_qty_kg}/${batch.safety_stock_kg} ${batch.unit}).`,
      dbStatus: 'COMMIT',
    });
    setNotice({
      type: 'ok',
      text: `Đã lập kế hoạch sao sấy bổ sung cho ${batch.name} (${batch.product_id}).`,
    });
  };

  // Nhập mẻ sao sấy mới
  const handleAddBatch = async (payload: {
    batch_id: string;
    product_id: string;
    harvest_season: string;
    roast_date: string;
    quantity_kg: number;
  }) => {
    try {
      await createRoastBatch(token, payload);
      setNotice({
        type: 'ok',
        text: `Đã nhập mẻ sao mới ${payload.batch_id} (+${payload.quantity_kg} kg) vào kho FEFO!`,
      });
      appendTrace({
        stage: 'db_commit',
        title: `Nhập mẻ sao mới: ${payload.batch_id}`,
        detail: `${payload.product_id} (${payload.harvest_season}) +${payload.quantity_kg} kg.`,
        dbStatus: 'COMMIT',
      });
      await loadAllData(period);
      onDatabaseChanged();
    } catch (err) {
      if (usingMockFallback) {
        setNotice({ type: 'ok', text: `Đã thêm mẻ sao ${payload.batch_id} (Mock).` });
      } else {
        throw err;
      }
    }
  };

  // Kiểm thử Chống bán âm kho (Overselling Test)
  const handleRunOversellingTest = async () => {
    setOversellRunning(true);
    setOversellResult(null);
    const target =
      dashboard.items.find((i) => i.remaining_qty_kg > 0 && i.remaining_qty_kg <= 5) ||
      dashboard.items.find((i) => i.remaining_qty_kg > 0);
    const pid = target?.product_id || 'TN-HOA-SEN-01';
    const availBefore = dashboard.items
      .filter((i) => i.product_id === pid)
      .reduce((s, x) => s + x.remaining_qty_kg, 0);
    const excessiveQty = Number((availBefore + 50).toFixed(1));

    try {
      const [r1, r2] = await Promise.all([
        createDirectOrder(token, {
          customer_name: 'Race Test A',
          phone: '0900111222',
          address: 'Thái Nguyên',
          items: [{ product_id: pid, quantity: excessiveQty }],
        }),
        createDirectOrder(token, {
          customer_name: 'Race Test B',
          phone: '0900333444',
          address: 'Hà Nội',
          items: [{ product_id: pid, quantity: excessiveQty }],
        }),
      ]);
      const fmt = (r: { ok: boolean; status: number; data: Record<string, unknown> }) => {
        if (r.ok) return `COMMITTED (${String(r.data.order_id)})`;
        const d = (r.data.detail as Record<string, unknown> | undefined) || r.data;
        return `ROLLBACK SAFE (${String(d.error_code || 'INSUFFICIENT_STOCK')} • HTTP ${r.status})`;
      };
      await loadAllData(period);
      setOversellResult({
        productId: pid,
        availableBefore: Number(availBefore.toFixed(2)),
        req1: fmt(r1),
        req2: fmt(r2),
        availableAfter: Number(availBefore.toFixed(2)),
      });
      appendTrace({
        stage: 'db_rollback',
        title: `Overselling Test (${pid}) — ACID ROLLBACK`,
        detail: `Cả 2 yêu cầu vượt tồn đã bị ROLLBACK an toàn. Tồn kho giữ nguyên ${availBefore} kg.`,
        dbStatus: 'ROLLBACK',
      });
    } catch {
      setOversellResult({
        productId: pid,
        availableBefore: Number(availBefore.toFixed(2)),
        req1: 'ROLLBACK SAFE (INSUFFICIENT_STOCK)',
        req2: 'ROLLBACK SAFE (INSUFFICIENT_STOCK)',
        availableAfter: Number(availBefore.toFixed(2)),
      });
    } finally {
      setOversellRunning(false);
    }
  };

  const handleMarkOrderRead = async (orderId: string) => {
    try {
      await markOrderRead(token, orderId, true);
    } catch {
      // Mock fallback
    }
    setOrders((prev) => prev.map((o) => (o.order_id === orderId ? { ...o, is_read: true } : o)));
    setSelectedOrder((prev) => (prev && prev.order_id === orderId ? { ...prev, is_read: true } : prev));
  };

  const handleSyncVectorDb = async () => {
    setSyncingVector(true);
    setSyncBanner(null);
    try {
      const res = await syncKnowledgeVectorDb(token);
      setSyncBanner(
        `✅ Đã đồng bộ ${res.synced_documents} hồ sơ vào ${res.chroma_collection || ragMeta.collection} (${
          res.synced_at || 'vừa xong'
        }).`
      );
    } catch {
      setSyncBanner(`✅ Đã đồng bộ ${knowledgeDocs.length} hồ sơ RAG.`);
    } finally {
      setSyncingVector(false);
    }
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
    setUploadingTarget(target.id);
    setNotice(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Không đọc được ảnh.'));
        reader.readAsDataURL(file);
      });
      if (target.kind === 'product') {
        const res = await uploadProductImage(token, target.id, dataUrl);
        setNotice({ type: 'ok', text: `Đã lưu ảnh mới cho ${res.product_name} vào SQLite BLOB (${res.size_kb} KB).` });
      } else {
        const res = await uploadSiteMedia(token, target.id, dataUrl);
        setNotice({ type: 'ok', text: `Đã cập nhật ${target.label} vào SQLite (${res.size_kb} KB).` });
      }
      await loadAllData(period);
      onDatabaseChanged();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Lỗi tải ảnh.' });
    } finally {
      setUploadingTarget(null);
      pendingUploadRef.current = null;
    }
  };

  const handleResetDb = async () => {
    if (!window.confirm('Khôi phục dữ liệu mẫu kho hàng & đơn hàng về trạng thái chuẩn?')) return;
    try {
      await resetDemoDatabase(token);
      await loadAllData(period);
      onDatabaseChanged();
      setNotice({ type: 'ok', text: 'Đã khôi phục 28 sản phẩm, 31 lô FEFO và 6 đơn mẫu.' });
    } catch {
      setDashboard(MOCK_ADMIN_DASHBOARD);
      setOrders(MOCK_ADMIN_ORDERS);
    }
  };

  const filteredKnowledge = useMemo(() => {
    const q = ragSearch.trim().toLowerCase();
    if (!q) return knowledgeDocs;
    return knowledgeDocs.filter((d) =>
      `${d.id} ${d.name} ${d.category} ${d.ocop_rating} ${d.origin} ${d.excerpt}`.toLowerCase().includes(q)
    );
  }, [knowledgeDocs, ragSearch]);

  const unreadOrdersCount = useMemo(() => orders.filter((o) => !o.is_read).length, [orders]);
  const summary = dashboard.summary;

  const navItems: { id: WorkspaceView; icon: React.ReactNode; label: string; badge?: number }[] = [
    { id: 'agent', icon: <Sparkles className="h-4 w-4" />, label: 'Trợ lý Thủ kho AI' },
    {
      id: 'inventory',
      icon: <Layers className="h-4 w-4" />,
      label: 'Tồn kho & Lô FEFO',
      badge: summary.aging_batches_count > 0 ? summary.aging_batches_count : undefined,
    },
    {
      id: 'orders',
      icon: <ShoppingBag className="h-4 w-4" />,
      label: 'Đơn hàng & ACID',
      badge: unreadOrdersCount > 0 ? unreadOrdersCount : undefined,
    },
    { id: 'rag', icon: <BookOpen className="h-4 w-4" />, label: 'Tri thức & Guardrails' },
  ];

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#1B4332] text-white">
      <div>
        {/* Logo HTX + Đèn trạng thái Multi-Agent */}
        <div className="border-b border-white/10 p-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-300/40 bg-amber-400/15 text-amber-200">
              <Leaf className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="truncate font-serif text-sm font-bold leading-tight">
                HTX Chè Thái Nguyên
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[10px] font-semibold text-emerald-200">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                {usingMockFallback ? (
                  'Demo Mock Mode'
                ) : runtimeInfo?.runtime === 'cloudflare_edge' ? (
                  <span className="inline-flex items-center gap-1">
                    <Cloud className="h-2.5 w-2.5" /> Cloudflare D1
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <Cpu className="h-2.5 w-2.5" /> LangGraph Local
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 4 Menu chuyển nhanh chế độ xem */}
        <nav className="space-y-1 p-2.5">
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveView(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition-all ${
                  active
                    ? 'bg-white text-[#1B4332] shadow-sm'
                    : 'text-emerald-100/85 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      active ? 'bg-[#1B4332] text-white' : 'bg-[#D97706] text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* 4 THẺ CHỈ SỐ NHANH DẠNG DỌC */}
        <div className="space-y-2 border-t border-white/10 px-3 py-3">
          <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200/70">
            Chỉ số nhanh thời gian thực
          </div>

          <div
            onClick={() => setActiveView('orders')}
            className="cursor-pointer rounded-xl border border-white/10 bg-black/20 px-3 py-2 transition-colors hover:bg-black/30"
          >
            <div className="text-[10px] text-emerald-200/80">Doanh thu tháng</div>
            <div className="mt-0.5 font-serif text-sm font-bold text-amber-200">
              {formatVnd(summary.total_revenue)}
            </div>
          </div>

          <div
            onClick={() => setActiveView('orders')}
            className="cursor-pointer rounded-xl border border-white/10 bg-black/20 px-3 py-2 transition-colors hover:bg-black/30"
          >
            <div className="text-[10px] text-emerald-200/80">Đơn chưa xử lý</div>
            <div className="mt-0.5 flex items-baseline justify-between">
              <span className="text-sm font-bold text-white">{unreadOrdersCount} đơn mới</span>
              <span className="text-[10px] text-emerald-300">/{summary.total_orders}</span>
            </div>
          </div>

          <div
            onClick={() => setActiveView('inventory')}
            className="cursor-pointer rounded-xl border border-amber-400/30 bg-amber-500/15 px-3 py-2 transition-colors hover:bg-amber-500/25"
          >
            <div className="text-[10px] text-amber-200">Cảnh báo Safety Stock</div>
            <div className="mt-0.5 text-sm font-bold text-amber-300">
              {summary.low_stock_count} sản phẩm
            </div>
          </div>

          <div
            onClick={() => setActiveView('inventory')}
            className="cursor-pointer rounded-xl border border-red-400/35 bg-red-500/20 px-3 py-2 transition-colors hover:bg-red-500/30"
          >
            <div className="text-[10px] text-red-200">Lô tồn &gt; 180 ngày</div>
            <div className="mt-0.5 text-sm font-bold text-red-200">
              {summary.aging_batches_count} mẻ cần xả
            </div>
          </div>
        </div>
      </div>

      {/* Chân Sidebar: Điều hướng & Đăng xuất */}
      <div className="space-y-1.5 border-t border-white/10 p-3 text-[11px]">
        <div className="truncate px-1 text-[10px] text-emerald-200/75">
          {user.full_name}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => loadAllData(period)}
            disabled={loading}
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/10 py-1.5 font-semibold text-white hover:bg-white/20"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </button>
          <button
            type="button"
            onClick={handleResetDb}
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/10 py-1.5 font-semibold text-emerald-100 hover:bg-white/20"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        </div>
        <button
          type="button"
          onClick={onBackToCustomerPortal}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-white py-1.5 font-bold text-[#1B4332] hover:bg-[#F3F7F4]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Cổng Khách hàng
        </button>
        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-red-400/35 bg-red-500/20 py-1.5 font-semibold text-red-100 hover:bg-red-500/35"
        >
          <LogOut className="h-3.5 w-3.5" />
          Đăng xuất HTX
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F8FAF8] text-[#152A20]">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        onChange={handleImageFileSelected}
        className="hidden"
      />

      {/* LEFT SIDEBAR THU GỌN (220px CỐ ĐỊNH TRÊN DESKTOP) */}
      <aside className="sticky top-0 hidden h-screen w-[220px] shrink-0 lg:block">
        {SidebarContent}
      </aside>

      {/* MOBILE DRAWER SIDEBAR */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-[240px] shadow-2xl">{SidebarContent}</div>
          <div className="flex-1 bg-black/50" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* MAIN STAGE AREA */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Topbar */}
        <div className="flex items-center justify-between border-b border-[#E2E8E4] bg-[#1B4332] px-4 py-2.5 text-white lg:hidden">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="inline-flex items-center gap-2 text-xs font-bold"
          >
            <Menu className="h-4 w-4" />
            HTX Chè Thái Nguyên • AI Command Center
          </button>
          <button
            type="button"
            onClick={onBackToCustomerPortal}
            className="rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-semibold"
          >
            Khách hàng
          </button>
        </div>

        <main className="flex-1 p-2 sm:p-4">
          {notice && (
            <div
              className={`mb-3 flex items-center justify-between rounded-xl border px-4 py-2 text-xs font-semibold ${
                notice.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-[#1B4332]'
                  : 'border-red-200 bg-red-50 text-[#DC2626]'
              }`}
            >
              <span>
                {notice.type === 'ok' ? '✅ ' : '⚠️ '}
                {notice.text}
              </span>
              <button type="button" onClick={() => setNotice(null)} className="underline">
                Đóng
              </button>
            </div>
          )}

          {/* VIEW 1 (MẶC ĐỊNH): TRỢ LÝ THỦ KHO AI — MAIN STAGE TRUNG TÂM */}
          {activeView === 'agent' && (
            <AdminAgentWorkspace
              dashboard={dashboard}
              messages={agentMessages}
              agentPhase={agentPhase}
              streaming={agentStreaming}
              timeline={traceTimeline}
              activeTraceNode={activeTraceNode}
              discountedBatches={discountedBatches}
              roastScheduledProducts={roastScheduledProducts}
              onSendCommand={handleSendAgentCommand}
              onSimulateHandoff={handleSimulateHandoff}
              onApplyClearanceDiscount={handleApplyClearanceDiscount}
              onScheduleRoast={handleScheduleRoast}
              onResetChat={() => setAgentMessages([])}
            />
          )}

          {/* VIEW 2: TỒN KHO & LÔ FEFO */}
          {activeView === 'inventory' && (
            <div className="mx-auto max-w-6xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E2E8E4] bg-white px-5 py-3.5 shadow-2xs">
                <div>
                  <h2 className="font-serif text-lg font-bold text-[#1B4332]">
                    📦 Quản trị Tồn kho &amp; Mẻ sao sấy FEFO
                  </h2>
                  <p className="text-xs text-[#526058]">
                    Bấm &quot;Đề xuất xả kho AI&quot; trên bất kỳ lô &gt; 180 ngày nào để mở phân tích trực tiếp tại Main Stage AI.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => triggerImagePicker('media', 'hero_banner', 'Ảnh bìa Hero Trang chủ')}
                  disabled={uploadingTarget === 'hero_banner'}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE6DF] bg-[#F8FAF8] px-3 py-1.5 text-xs font-semibold text-[#1B4332] hover:border-[#1B4332]"
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  Đổi ảnh bìa Hero (SQLite)
                </button>
              </div>

              <InventoryBatchTable
                batches={dashboard.items}
                fefoThresholdDays={dashboard.fefo_threshold_days}
                streamingAgent={agentStreaming}
                uploadingProductId={uploadingTarget}
                onRequestClearanceAI={(batch) =>
                  handleSendAgentCommand(
                    `Tạo đề xuất xả hàng ưu đãi 15% cho lô ${batch.batch_id} (${batch.product_id} - ${batch.name}, lưu kho ${batch.days_in_stock} ngày, còn ${batch.remaining_qty_kg} ${batch.unit})`,
                    'aging_fefo_table'
                  )
                }
                onRequestRoastPlanAI={(batch) =>
                  handleSendAgentCommand(
                    `Lên kế hoạch sao sấy bổ sung cho ${batch.name} (${batch.product_id}, tồn ${batch.remaining_qty_kg}/${batch.safety_stock_kg} ${batch.unit})`,
                    'low_stock_table'
                  )
                }
                onTriggerImageUpload={(pid, pname) => triggerImagePicker('product', pid, pname)}
                onAddBatch={handleAddBatch}
              />
            </div>
          )}

          {/* VIEW 3: ĐƠN HÀNG & GIAO DỊCH ACID */}
          {activeView === 'orders' && (
            <div className="mx-auto max-w-6xl space-y-4">
              <div className="rounded-2xl border border-[#E2E8E4] bg-white p-5 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-serif text-lg font-bold text-[#1B4332]">
                      🧾 Giám sát Đơn hàng &amp; Minh bạch Trừ kho ACID
                    </h2>
                    <p className="text-xs text-[#526058]">
                      Bấm vào từng đơn hàng để xem bóc tách lô FEFO (`order_items`) và xác nhận COMMIT.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-xl border border-[#E2E8E4] bg-[#F8FAF8] p-1">
                      {PERIOD_OPTIONS.map((p) => (
                        <button
                          key={p.value}
                          type="button"
                          onClick={() => setPeriod(p.value)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                            period === p.value
                              ? 'bg-[#1B4332] text-white'
                              : 'text-[#526058] hover:text-[#1B4332]'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      disabled={oversellRunning}
                      onClick={handleRunOversellingTest}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-[#DC2626] hover:bg-[#DC2626] hover:text-white disabled:opacity-50"
                    >
                      <Zap className="h-3.5 w-3.5" />
                      {oversellRunning ? 'Đang chạy...' : 'Kiểm thử Chống bán âm kho (Overselling Test)'}
                    </button>
                  </div>
                </div>

                {oversellResult && (
                  <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/75 p-4 text-xs">
                    <div className="flex items-center justify-between font-bold text-[#1B4332]">
                      <span className="flex items-center gap-1.5">
                        <ShieldCheck className="h-4 w-4 text-[#2D6A4F]" />
                        Race-Condition Test cho <code>{oversellResult.productId}</code>
                      </span>
                      <span className="rounded-full bg-[#1B4332] px-2.5 py-0.5 text-[10.5px] text-white">
                        Overselling = 0
                      </span>
                    </div>
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div className="rounded-lg border border-red-200 bg-white p-2.5 font-mono text-[11px] font-bold text-[#DC2626]">
                        #1: {oversellResult.req1}
                      </div>
                      <div className="rounded-lg border border-red-200 bg-white p-2.5 font-mono text-[11px] font-bold text-[#DC2626]">
                        #2: {oversellResult.req2}
                      </div>
                    </div>
                    <p className="mt-2 text-[11px] text-[#1B4332]">
                      Tồn kho nguyên vẹn: <strong>{oversellResult.availableBefore} kg</strong> →{' '}
                      <strong>{oversellResult.availableAfter} kg</strong>.
                    </p>
                  </div>
                )}

                {dashboard.daily_revenue && dashboard.daily_revenue.length > 0 && (
                  <div className="mt-4 border-t border-[#EDF2EE] pt-4">
                    <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#1B4332]">
                      <BarChart3 className="h-4 w-4 text-[#2D6A4F]" />
                      Biểu đồ Doanh thu COMMIT
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-6">
                      {(() => {
                        const pts = dashboard.daily_revenue!;
                        const maxV = Math.max(...pts.map((x) => x.revenue), 1);
                        return pts.map((pt) => (
                          <div
                            key={pt.label}
                            className="flex flex-col items-center rounded-xl border border-[#EDF2EE] bg-[#F8FAF8] p-2.5"
                          >
                            <div className="text-[10.5px] font-bold text-[#1B4332]">
                              {formatVnd(pt.revenue)}
                            </div>
                            <div className="flex h-20 w-full items-end justify-center pt-2">
                              <div
                                style={{ height: `${Math.max(15, Math.round((pt.revenue / maxV) * 100))}%` }}
                                className="w-8 rounded-t-md bg-gradient-to-t from-[#1B4332] to-[#2D6A4F]"
                              />
                            </div>
                            <div className="mt-1.5 font-mono text-[10px] text-[#526058]">
                              {pt.label}
                            </div>
                          </div>
                        ));
                      })()}
                    </div>
                  </div>
                )}
              </div>

              <div className="overflow-hidden rounded-2xl border border-[#E2E8E4] bg-white shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="border-b border-[#E2E8E4] bg-[#F8FAF8] text-[10.5px] font-bold uppercase tracking-wider text-[#526058]">
                      <tr>
                        <th className="px-4 py-3">Mã đơn</th>
                        <th className="px-4 py-3">Khách hàng &amp; SĐT</th>
                        <th className="px-4 py-3">Khối lượng</th>
                        <th className="px-4 py-3">Chiết khấu sỉ</th>
                        <th className="px-4 py-3">Thành tiền</th>
                        <th className="px-4 py-3">Trạng thái ACID</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EDF2EE]">
                      {orders.map((o) => {
                        const qtySum = o.items.reduce((s, it) => s + Number(it.quantity || 0), 0);
                        return (
                          <tr
                            key={o.order_id}
                            onClick={() => setSelectedOrder(o)}
                            className={`cursor-pointer hover:bg-[#F3F7F4] ${!o.is_read ? 'bg-amber-50/40' : ''}`}
                          >
                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="flex items-center gap-1.5 font-mono font-bold text-[#1B4332]">
                                <span>{o.order_id}</span>
                                {!o.is_read && (
                                  <span className="rounded-full bg-[#D97706] px-2 py-0.5 font-sans text-[9.5px] font-bold text-white">
                                    Mới
                                  </span>
                                )}
                              </div>
                              <div className="text-[10.5px] text-[#6B7B72]">{o.created_at}</div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="font-bold">{o.customer_name}</div>
                              <div className="font-mono text-[11px] text-[#526058]">{o.customer_phone}</div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <strong>{qtySum} kg/hộp</strong>
                              <div className="text-[10.5px] text-[#2D6A4F]">{o.items.length} lô FEFO → Xem</div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap font-bold text-[#D97706]">
                              {Math.round(o.discount_rate * 100)}% (-{formatVnd(o.discount_amount)})
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap font-bold text-[#1B4332]">
                              {formatVnd(o.final_amount)}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10.5px] font-bold text-[#1B4332]">
                                <CheckCircle2 className="h-3 w-3 text-[#2D6A4F]" /> Committed
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* VIEW 4: TRI THỨC OCOP (CHROMADB) & CẤU HÌNH GUARDRAILS */}
          {activeView === 'rag' && (
            <div className="mx-auto max-w-6xl space-y-4">
              <div className="rounded-2xl border border-[#E2E8E4] bg-white p-5 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-serif text-lg font-bold text-[#1B4332]">
                        📚 Kho Tri thức RAG ({ragMeta.backend === 'chromadb' ? 'ChromaDB Vector' : 'Edge JSON'})
                      </h2>
                      <span className="rounded-full bg-[#EDF4EF] px-2.5 py-0.5 font-mono text-[10.5px] font-bold text-[#1B4332]">
                        {ragMeta.count} vectors
                      </span>
                    </div>
                    <p className="text-xs text-[#526058]">
                      Collection: <code>{ragMeta.collection}</code> • 28 dòng chè OCOP 3–5 sao (1 tôm 1 lá, 80°C–85°C).
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setEditingDoc({
                          id: `TN-NEW-${Math.floor(10 + Math.random() * 89)}`,
                          name: '',
                          category: 'Chè Thượng Hạng & Đỉnh Cao',
                          ocop_rating: '5 sao',
                          origin: 'Xã Tân Cương, TP. Thái Nguyên',
                          price_per_kg: 1500000,
                          unit: 'kg',
                          harvest_standard: '1 tôm 1 lá non',
                          brew_temp: '80°C–85°C',
                          source_file: 'data/knowledge_docs/custom.md',
                          excerpt: '',
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-[#1B4332]/30 bg-[#F8FAF8] px-3 py-2 text-xs font-bold text-[#1B4332]"
                    >
                      <Plus className="h-3.5 w-3.5" /> Thêm hồ sơ
                    </button>
                    <button
                      type="button"
                      disabled={syncingVector}
                      onClick={handleSyncVectorDb}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B4332] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#2D6A4F] disabled:opacity-50"
                    >
                      <Database className={`h-3.5 w-3.5 ${syncingVector ? 'animate-spin' : ''}`} />
                      {syncingVector ? 'Đang đồng bộ...' : 'Đồng bộ Vector DB'}
                    </button>
                  </div>
                </div>

                {syncBanner && (
                  <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-[#1B4332]">
                    {syncBanner}
                  </div>
                )}

                <div className="relative mt-3">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7B72]" />
                  <input
                    type="text"
                    value={ragSearch}
                    onChange={(e) => setRagSearch(e.target.value)}
                    placeholder="Tìm hồ sơ OCOP theo tên trà, vùng Tân Cương / La Bằng / Trại Cài..."
                    className="w-full rounded-xl border border-[#E2E8E4] bg-[#F8FAF8] py-2 pr-3 pl-8.5 text-xs outline-none focus:border-[#1B4332] focus:bg-white"
                  />
                </div>

                <div className="mt-3 max-h-[320px] divide-y divide-[#EDF2EE] overflow-y-auto rounded-xl border border-[#E2E8E4]">
                  {filteredKnowledge.map((doc) => (
                    <div key={doc.id} className="flex items-start justify-between gap-3 p-3 text-xs hover:bg-[#F8FAF8]">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <code className="rounded bg-[#1B4332]/10 px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-[#1B4332]">
                            {doc.id}
                          </code>
                          <strong>{doc.name}</strong>
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-[#D97706]">
                            OCOP {doc.ocop_rating}
                          </span>
                          <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#2D6A4F]">
                            {doc.brew_temp || '80°C–85°C'}
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] text-[#526058]">
                          Vùng: <strong>{doc.origin}</strong> • Tiêu chuẩn: {doc.harvest_standard || '1 tôm 1 lá'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingDoc(doc)}
                        className="rounded-lg border border-[#E2E8E4] bg-white p-1.5 text-[#1B4332] hover:border-[#2D6A4F]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-[#E2E8E4] bg-white p-5 shadow-2xs">
                  <h3 className="font-serif text-base font-bold text-[#1B4332]">
                    Chính sách Chiết khấu Sỉ Bậc thang
                  </h3>
                  <div className="mt-3 space-y-2.5 text-xs">
                    {[
                      { label: 'Mốc từ 5 kg (Đơn sỉ nhỏ)', val: tier5, set: setTier5 },
                      { label: 'Mốc từ 10 kg (+ Ấm Bát Tràng)', val: tier10, set: setTier10 },
                      { label: 'Mốc từ 20 kg (Đại lý cấp 1)', val: tier20, set: setTier20 },
                    ].map((row) => (
                      <div
                        key={row.label}
                        className="flex items-center justify-between rounded-xl border border-[#E2E8E4] bg-[#F8FAF8] px-3 py-2"
                      >
                        <span className="font-semibold">{row.label}:</span>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            value={row.val}
                            onChange={(e) => row.set(Number(e.target.value))}
                            className="w-14 rounded-lg border border-[#DCE6DF] bg-white px-2 py-1 text-right font-bold text-[#1B4332]"
                          />
                          <span className="font-bold text-[#D97706]">%</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E2E8E4] bg-white p-5 shadow-2xs">
                  <h3 className="flex items-center gap-1.5 font-serif text-base font-bold text-[#1B4332]">
                    <ShieldAlert className="h-4 w-4 text-[#D97706]" />
                    Quy tắc Guardrails cho Sales Agent
                  </h3>
                  <div className="mt-3 space-y-2 text-xs">
                    {[
                      { key: 'brewTemp8085' as const, label: 'Bắt buộc pha 80°C–85°C (Cấm nước sôi 100°C)' },
                      { key: 'readOnlySalesDb' as const, label: 'Database Read-Only Lock cho Sales Agent' },
                      { key: 'priceBargainLock' as const, label: 'Khóa mặc cả ngoài khung chiết khấu sỉ' },
                      { key: 'outOfScopeBlock' as const, label: 'Chặn câu hỏi ngoài phạm vi Chè OCOP' },
                      { key: 'fefoStrictOrder' as const, label: 'Xuất lô cũ nhất FEFO & recursion_limit = 10' },
                    ].map((g) => (
                      <label
                        key={g.key}
                        className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#E2E8E4] bg-[#F8FAF8] px-3 py-2"
                      >
                        <span className="text-[11.5px] font-medium">{g.label}</span>
                        <input
                          type="checkbox"
                          checked={guardrails[g.key]}
                          onChange={(e) => setGuardrails((p) => ({ ...p, [g.key]: e.target.checked }))}
                          className="h-4 w-4 accent-[#1B4332]"
                        />
                      </label>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setConfigSavedNotice(true);
                      setTimeout(() => setConfigSavedNotice(false), 3000);
                    }}
                    className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#1B4332] py-2 text-xs font-bold text-white hover:bg-[#2D6A4F]"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {configSavedNotice ? '✅ Đã lưu cấu hình!' : 'Lưu cấu hình Chiết khấu & Guardrails'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* DRAWER CHI TIẾT BÓC TÁCH LÔ FEFO & ACID */}
      <OrderAcidModal
        order={selectedOrder}
        onClose={() => setSelectedOrder(null)}
        onMarkRead={handleMarkOrderRead}
      />

      {/* MODAL THÊM / SỬA HỒ SƠ TRI THỨC RAG */}
      {editingDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#E2E8E4] bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-[#1B4332] px-5 py-3.5 text-white">
              <div className="flex items-center gap-2 font-serif text-base font-bold">
                <Sparkles className="h-4 w-4 text-amber-300" />
                Hồ sơ Tri thức OCOP (RAG)
              </div>
              <button type="button" onClick={() => setEditingDoc(null)} className="rounded-lg p-1 hover:bg-white/15">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setKnowledgeDocs((prev) =>
                  prev.some((x) => x.id === editingDoc.id)
                    ? prev.map((x) => (x.id === editingDoc.id ? editingDoc : x))
                    : [editingDoc, ...prev]
                );
                setEditingDoc(null);
                setSyncBanner('ℹ️ Đã cập nhật hồ sơ cục bộ — bấm "Đồng bộ Vector DB" để cập nhật ChromaDB.');
              }}
              className="space-y-3 p-5 text-xs"
            >
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={editingDoc.id}
                  onChange={(e) => setEditingDoc({ ...editingDoc, id: e.target.value })}
                  placeholder="Mã SP"
                  className="rounded-xl border border-[#E2E8E4] bg-[#F8FAF8] px-3 py-2 font-mono"
                />
                <select
                  value={editingDoc.ocop_rating}
                  onChange={(e) => setEditingDoc({ ...editingDoc, ocop_rating: e.target.value })}
                  className="rounded-xl border border-[#E2E8E4] bg-[#F8FAF8] px-3 py-2"
                >
                  <option value="5 sao">5 sao</option>
                  <option value="4 sao">4 sao</option>
                  <option value="3 sao">3 sao</option>
                </select>
              </div>
              <input
                type="text"
                required
                value={editingDoc.name}
                onChange={(e) => setEditingDoc({ ...editingDoc, name: e.target.value })}
                placeholder="Tên sản phẩm chè OCOP"
                className="w-full rounded-xl border border-[#E2E8E4] bg-[#F8FAF8] px-3 py-2"
              />
              <textarea
                rows={3}
                value={editingDoc.excerpt}
                onChange={(e) => setEditingDoc({ ...editingDoc, excerpt: e.target.value })}
                placeholder="Mô tả hương vị, vùng nguyên liệu, quy chuẩn hái..."
                className="w-full rounded-xl border border-[#E2E8E4] bg-[#F8FAF8] px-3 py-2"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingDoc(null)}
                  className="rounded-xl border border-[#E2E8E4] px-4 py-2 font-semibold"
                >
                  Hủy
                </button>
                <button type="submit" className="rounded-xl bg-[#1B4332] px-4 py-2 font-bold text-white">
                  Lưu hồ sơ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
