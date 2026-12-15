import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  ChevronDown,
  ChevronRight,
  Clock,
  Flame,
  Plus,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import type { InventoryItemRow } from '../types';
import { formatVnd } from '../services/api';

interface InventoryBatchTableProps {
  batches: InventoryItemRow[];
  fefoThresholdDays: number;
  streamingAgent: boolean;
  uploadingProductId: string | null;
  onRequestClearanceAI: (batch: InventoryItemRow) => void;
  onRequestRoastPlanAI: (batch: InventoryItemRow) => void;
  onTriggerImageUpload: (productId: string, productName: string) => void;
  onAddBatch: (payload: {
    batch_id: string;
    product_id: string;
    harvest_season: string;
    roast_date: string;
    quantity_kg: number;
  }) => Promise<void>;
}

interface GroupedProductStock {
  product_id: string;
  name: string;
  category: string;
  ocop_rating: string;
  origin: string;
  price_per_kg: number;
  unit: string;
  image_url: string;
  image_size_kb?: number;
  total_remaining_kg: number;
  safety_stock_kg: number;
  has_aging_180: boolean;
  has_near_aging: boolean;
  is_low_stock: boolean;
  batches: InventoryItemRow[];
}

type FilterPill = 'ALL' | 'AGING_180' | 'NEAR_180' | 'LOW_STOCK';

function getAgeSignal(days: number, threshold = 180) {
  if (days > threshold) {
    return {
      level: 'red' as const,
      label: 'Cảnh báo giảm hương vị — Cần xả kho',
      cls: 'border-red-200 bg-red-50 text-[#DC2626]',
      dot: 'bg-[#DC2626]',
    };
  }
  if (days >= 120) {
    return {
      level: 'amber' as const,
      label: 'Sắp chạm ngưỡng lưu kho',
      cls: 'border-amber-200 bg-amber-50 text-[#D97706]',
      dot: 'bg-[#D97706]',
    };
  }
  return {
    level: 'green' as const,
    label: 'Hương cốm non tối ưu',
    cls: 'border-emerald-200 bg-emerald-50 text-[#1B4332]',
    dot: 'bg-[#2D6A4F]',
  };
}

export const InventoryBatchTable: React.FC<InventoryBatchTableProps> = ({
  batches,
  fefoThresholdDays,
  streamingAgent,
  uploadingProductId,
  onRequestClearanceAI,
  onRequestRoastPlanAI,
  onTriggerImageUpload,
  onAddBatch,
}) => {
  const [search, setSearch] = useState('');
  const [filterPill, setFilterPill] = useState<FilterPill>('ALL');
  const [expandedProducts, setExpandedProducts] = useState<Record<string, boolean>>({
    'TN-NON-01': true,
    'TN-DINH-01': true,
  });

  // Modal Nhập mẻ sao sấy mới
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newProductId, setNewProductId] = useState('');
  const [newBatchId, setNewBatchId] = useState('');
  const [newSeason, setNewSeason] = useState('Vụ Thu 2026');
  const [newRoastDate, setNewRoastDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newQty, setNewQty] = useState('15');
  const [savingBatch, setSavingBatch] = useState(false);
  const [batchError, setBatchError] = useState('');

  // Gom nhóm các mẻ sao theo sản phẩm & tự động sắp xếp lô con theo thứ tự FEFO (cũ nhất trên cùng)
  const groupedProducts = useMemo<GroupedProductStock[]>(() => {
    const map = new Map<string, GroupedProductStock>();
    for (const b of batches) {
      let entry = map.get(b.product_id);
      if (!entry) {
        entry = {
          product_id: b.product_id,
          name: b.name,
          category: b.category,
          ocop_rating: b.ocop_rating,
          origin: b.origin,
          price_per_kg: b.price_per_kg,
          unit: b.unit,
          image_url: b.image_url || `/assets/images/products/${b.product_id}.jpg`,
          image_size_kb: b.image_size_kb,
          total_remaining_kg: 0,
          safety_stock_kg: b.safety_stock_kg,
          has_aging_180: false,
          has_near_aging: false,
          is_low_stock: false,
          batches: [],
        };
        map.set(b.product_id, entry);
      }
      entry.batches.push(b);
      entry.total_remaining_kg = Number((entry.total_remaining_kg + b.remaining_qty_kg).toFixed(2));
    }

    const list = Array.from(map.values()).map((g) => {
      g.batches.sort((a, b) => {
        const expCmp = a.expiry_date.localeCompare(b.expiry_date);
        return expCmp !== 0 ? expCmp : a.roast_date.localeCompare(b.roast_date);
      });
      g.has_aging_180 = g.batches.some((x) => x.remaining_qty_kg > 0 && x.days_in_stock > fefoThresholdDays);
      g.has_near_aging = g.batches.some(
        (x) => x.remaining_qty_kg > 0 && x.days_in_stock >= 120 && x.days_in_stock <= fefoThresholdDays
      );
      g.is_low_stock = g.total_remaining_kg <= g.safety_stock_kg;
      return g;
    });

    // Ưu tiên sản phẩm có cảnh báo lên đầu để chủ HTX dễ xử lý
    list.sort((a, b) => {
      const score = (x: GroupedProductStock) =>
        (x.has_aging_180 ? 4 : 0) + (x.is_low_stock ? 2 : 0) + (x.batches.length > 1 ? 1 : 0);
      return score(b) - score(a) || a.product_id.localeCompare(b.product_id);
    });
    return list;
  }, [batches, fefoThresholdDays]);

  const counts = useMemo(
    () => ({
      all: groupedProducts.length,
      aging: groupedProducts.filter((p) => p.has_aging_180).length,
      near: groupedProducts.filter((p) => p.has_near_aging && !p.has_aging_180).length,
      low: groupedProducts.filter((p) => p.is_low_stock).length,
    }),
    [groupedProducts]
  );

  const visibleProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return groupedProducts.filter((p) => {
      if (filterPill === 'AGING_180' && !p.has_aging_180) return false;
      if (filterPill === 'NEAR_180' && !p.has_near_aging) return false;
      if (filterPill === 'LOW_STOCK' && !p.is_low_stock) return false;
      if (q) {
        const hay = `${p.product_id} ${p.name} ${p.ocop_rating} ${p.batches
          .map((b) => `${b.batch_id} ${b.harvest_season}`)
          .join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [groupedProducts, filterPill, search]);

  const toggleExpand = (pid: string) => {
    setExpandedProducts((prev) => ({ ...prev, [pid]: !prev[pid] }));
  };

  const openAddBatchModal = (defaultPid?: string) => {
    const pid = defaultPid || groupedProducts[0]?.product_id || 'TN-NON-01';
    const short = pid.replace(/^TN-/, '').replace(/-/g, '');
    const suffix = Math.floor(10 + Math.random() * 89);
    setNewProductId(pid);
    setNewBatchId(`BATCH-${short}-2026-M${suffix}`);
    setNewSeason('Vụ Thu 2026');
    setNewRoastDate(new Date().toISOString().slice(0, 10));
    setNewQty('15');
    setBatchError('');
    setAddModalOpen(true);
  };

  const handleSubmitNewBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setBatchError('');
    const qtyNum = parseFloat(newQty);
    if (!newBatchId.trim() || !newProductId || !Number.isFinite(qtyNum) || qtyNum <= 0) {
      setBatchError('Vui lòng nhập đầy đủ mã lô, sản phẩm và khối lượng > 0.');
      return;
    }
    setSavingBatch(true);
    try {
      await onAddBatch({
        batch_id: newBatchId.trim().toUpperCase(),
        product_id: newProductId,
        harvest_season: newSeason,
        roast_date: newRoastDate,
        quantity_kg: qtyNum,
      });
      setExpandedProducts((prev) => ({ ...prev, [newProductId]: true }));
      setAddModalOpen(false);
    } catch (err) {
      setBatchError(err instanceof Error ? err.message : 'Lỗi nhập mẻ sao sấy.');
    } finally {
      setSavingBatch(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[#E2E8E4] bg-white shadow-2xs">
      {/* Thanh tìm kiếm, bộ lọc và nút Nhập mẻ sao mới */}
      <div className="border-b border-[#E2E8E4] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-lg font-bold text-[#1B4332]">
              Quản lý Tồn kho theo Mẻ sao sấy &amp; Thứ tự FEFO
            </h2>
            <p className="mt-0.5 text-xs text-[#526058]">
              Bấm vào từng dòng sản phẩm để mở rộng chi tiết các lô sao sấy (tự động xếp lô cũ nhất lên trên).
            </p>
          </div>
          <button
            type="button"
            onClick={() => openAddBatchModal()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B4332] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#2D6A4F]"
          >
            <Plus className="h-4 w-4" />
            Nhập mẻ sao sấy mới
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setFilterPill('ALL')}
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition-all ${
                filterPill === 'ALL'
                  ? 'border-[#1B4332] bg-[#1B4332] text-white'
                  : 'border-[#E2E8E4] bg-[#F8FAF8] text-[#3B4A41] hover:border-[#2D6A4F]'
              }`}
            >
              Tất cả ({counts.all})
            </button>
            <button
              type="button"
              onClick={() => setFilterPill('AGING_180')}
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition-all ${
                filterPill === 'AGING_180'
                  ? 'border-[#DC2626] bg-[#DC2626] text-white'
                  : 'border-red-200 bg-red-50 text-[#DC2626] hover:bg-red-100'
              }`}
            >
              🔴 Quá 180 ngày ({counts.aging})
            </button>
            <button
              type="button"
              onClick={() => setFilterPill('NEAR_180')}
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition-all ${
                filterPill === 'NEAR_180'
                  ? 'border-[#D97706] bg-[#D97706] text-white'
                  : 'border-amber-200 bg-amber-50 text-[#D97706] hover:bg-amber-100'
              }`}
            >
              🟡 120–180 ngày ({counts.near})
            </button>
            <button
              type="button"
              onClick={() => setFilterPill('LOW_STOCK')}
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition-all ${
                filterPill === 'LOW_STOCK'
                  ? 'border-[#D97706] bg-[#D97706] text-white'
                  : 'border-amber-200 bg-amber-50/70 text-[#92400E] hover:bg-amber-100'
              }`}
            >
              ⚠️ Dưới Safety Stock ({counts.low})
            </button>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7B72]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm mã SP, tên trà, Batch ID..."
              className="w-full rounded-xl border border-[#E2E8E4] bg-[#F8FAF8] py-1.5 pr-3 pl-8.5 text-xs outline-none focus:border-[#1B4332] focus:bg-white"
            />
          </div>
        </div>
      </div>

      {/* Bảng Sản phẩm có Expandable Rows cho từng mẻ FEFO */}
      <div className="max-h-[640px] overflow-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10 border-b border-[#E2E8E4] bg-[#F8FAF8] text-[10.5px] font-bold uppercase tracking-wider text-[#526058]">
            <tr>
              <th className="w-8 px-3 py-3" />
              <th className="px-3 py-3">Mã SP &amp; Sản phẩm Chè OCOP</th>
              <th className="px-3 py-3">Chuẩn OCOP</th>
              <th className="px-3 py-3">Tổng tồn khả dụng</th>
              <th className="px-3 py-3">Tồn an toàn</th>
              <th className="px-3 py-3">Trạng thái tồn kho</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EDF2EE]">
            {visibleProducts.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-sm text-[#6B7B72]">
                  Không tìm thấy dòng sản phẩm OCOP phù hợp bộ lọc.
                </td>
              </tr>
            ) : (
              visibleProducts.map((prod) => {
                const isExpanded = Boolean(expandedProducts[prod.product_id]);
                const firstActiveBatchId = prod.batches.find((b) => b.remaining_qty_kg > 0)?.batch_id;
                const stockPct = Math.min(
                  100,
                  Math.round(
                    (prod.total_remaining_kg / Math.max(prod.safety_stock_kg * 3, prod.total_remaining_kg, 1)) * 100
                  )
                );

                return (
                  <React.Fragment key={prod.product_id}>
                    <tr
                      onClick={() => toggleExpand(prod.product_id)}
                      className={`cursor-pointer transition-colors hover:bg-[#F3F7F4] ${
                        isExpanded ? 'bg-[#F8FAF8]' : 'bg-white'
                      }`}
                    >
                      <td className="px-3 py-3 text-[#2D6A4F]">
                        {isExpanded ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </td>

                      <td className="px-3 py-3">
                        <div className="flex items-center gap-3">
                          <div
                            className="flex shrink-0 flex-col items-center gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <img
                              src={prod.image_url}
                              alt={prod.name}
                              onError={(e) => {
                                e.currentTarget.src = '/assets/images/tea-thuong-hang.jpg';
                              }}
                              className="h-10 w-12 rounded-lg border border-[#E2E8E4] object-cover"
                            />
                            <button
                              type="button"
                              disabled={uploadingProductId === prod.product_id}
                              onClick={() => onTriggerImageUpload(prod.product_id, prod.name)}
                              className="inline-flex items-center gap-0.5 rounded border border-[#E2E8E4] bg-white px-1.5 py-0.5 text-[9.5px] font-semibold text-[#1B4332] hover:border-[#D97706] hover:bg-amber-50 disabled:opacity-50"
                            >
                              <Camera className="h-2.5 w-2.5" />
                              {uploadingProductId === prod.product_id ? '...' : 'Đổi ảnh'}
                            </button>
                          </div>
                          <div>
                            <div className="font-bold text-[#152A20]">{prod.name}</div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                              <code className="rounded bg-[#E8F1EC] px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-[#1B4332]">
                                {prod.product_id}
                              </code>
                              <span className="text-[11px] text-[#526058]">
                                {formatVnd(prod.price_per_kg)}/{prod.unit}
                              </span>
                              <span className="rounded-full bg-[#EEF3EF] px-2 py-0.5 text-[10px] font-semibold text-[#2D6A4F]">
                                {prod.batches.length} mẻ sao
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-[#D97706]">
                          <Star className="h-3 w-3 fill-[#D97706]" />
                          OCOP {prod.ocop_rating}
                        </span>
                      </td>

                      <td className="px-3 py-3">
                        <div className="min-w-[110px]">
                          <div className="font-bold text-[#1B4332]">
                            {prod.total_remaining_kg} {prod.unit}
                          </div>
                          <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-[#E6ECE8]">
                            <div
                              className={`h-full rounded-full ${
                                prod.total_remaining_kg <= 0
                                  ? 'bg-[#DC2626]'
                                  : prod.is_low_stock
                                  ? 'bg-[#D97706]'
                                  : 'bg-[#2D6A4F]'
                              }`}
                              style={{ width: `${stockPct}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-3 whitespace-nowrap font-semibold text-[#526058]">
                        {prod.safety_stock_kg} {prod.unit}
                      </td>

                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {prod.total_remaining_kg <= 0 ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[10.5px] font-bold text-[#DC2626]">
                              ⛔ Hết hàng tồn
                            </span>
                          ) : prod.is_low_stock ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[10.5px] font-bold text-[#D97706]">
                              <AlertTriangle className="h-3 w-3" /> Dưới Safety Stock
                            </span>
                          ) : prod.has_aging_180 ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[10.5px] font-bold text-[#DC2626]">
                              🔴 Có lô &gt; 180 ngày
                            </span>
                          ) : prod.has_near_aging ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[10.5px] font-bold text-[#D97706]">
                              🟡 Có lô 120–180 ngày
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10.5px] font-bold text-[#1B4332]">
                              🟢 Đạt chuẩn tồn kho
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>

                    {/* BẢNG CON MỞ RỘNG: CHI TIẾT MẺ SAO SẤY THEO THỨ TỰ FEFO */}
                    {isExpanded && (
                      <tr className="bg-[#F4F8F5]">
                        <td colSpan={6} className="px-4 py-3 sm:px-6">
                          <div className="overflow-hidden rounded-xl border border-[#DCE6DF] bg-white shadow-2xs">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF2EE] bg-[#EDF4EF] px-3.5 py-2">
                              <span className="text-[11px] font-bold text-[#1B4332]">
                                Chi tiết {prod.batches.length} mẻ sao sấy — Thứ tự xuất kho FEFO (Lô cũ nhất lên đầu)
                              </span>
                              <button
                                type="button"
                                onClick={() => openAddBatchModal(prod.product_id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#2D6A4F]/30 bg-white px-2 py-0.5 text-[10.5px] font-bold text-[#1B4332] hover:bg-[#1B4332] hover:text-white"
                              >
                                <Plus className="h-3 w-3" /> Thêm mẻ cho {prod.product_id}
                              </button>
                            </div>
                            <table className="w-full border-collapse text-left text-[11.5px]">
                              <thead className="bg-[#FAFDFB] text-[10px] uppercase text-[#5A6B61]">
                                <tr>
                                  <th className="px-3 py-2">Mã Lô (Batch ID)</th>
                                  <th className="px-3 py-2">Vụ thu hoạch</th>
                                  <th className="px-3 py-2">Ngày sao / Hạn dùng</th>
                                  <th className="px-3 py-2">Tuổi lưu kho</th>
                                  <th className="px-3 py-2">Tồn còn lại</th>
                                  <th className="px-3 py-2">Tín hiệu hương vị &amp; Hành động AI</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#F0F4F1]">
                                {prod.batches.map((b) => {
                                  const signal = getAgeSignal(b.days_in_stock, fefoThresholdDays);
                                  const isNextFefo = b.batch_id === firstActiveBatchId;
                                  return (
                                    <tr key={b.batch_id} className="hover:bg-[#F8FAF8]">
                                      <td className="px-3 py-2.5 whitespace-nowrap">
                                        <code className="font-mono font-bold text-[#1B4332]">
                                          {b.batch_id}
                                        </code>
                                        {isNextFefo && (
                                          <span className="ml-2 inline-flex items-center rounded-full bg-[#1B4332] px-2 py-0.5 text-[9.5px] font-bold text-white">
                                            Ưu tiên xuất tiếp theo
                                          </span>
                                        )}
                                      </td>
                                      <td className="px-3 py-2.5 whitespace-nowrap">
                                        <span
                                          className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                                            b.harvest_season.toLowerCase().includes('xuân')
                                              ? 'bg-emerald-50 text-[#1B4332]'
                                              : 'bg-amber-50 text-[#92400E]'
                                          }`}
                                        >
                                          {b.harvest_season}
                                        </span>
                                      </td>
                                      <td className="px-3 py-2.5 whitespace-nowrap text-[#4A5A51]">
                                        <div>Sao: {b.roast_date}</div>
                                        <div className="text-[10.5px] text-[#728278]">
                                          HSD: {b.expiry_date}
                                        </div>
                                      </td>
                                      <td className="px-3 py-2.5 whitespace-nowrap">
                                        <span className="inline-flex items-center gap-1 font-bold text-[#152A20]">
                                          <Clock className="h-3 w-3 text-[#526058]" />
                                          {b.days_in_stock} ngày
                                        </span>
                                      </td>
                                      <td className="px-3 py-2.5 whitespace-nowrap">
                                        <strong className="text-[#1B4332]">{b.remaining_qty_kg}</strong> /{' '}
                                        {b.initial_qty_kg} {b.unit}
                                      </td>
                                      <td className="px-3 py-2.5">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <span
                                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold ${signal.cls}`}
                                          >
                                            <span className={`h-1.5 w-1.5 rounded-full ${signal.dot}`} />
                                            {signal.label}
                                          </span>

                                          {b.remaining_qty_kg > 0 && b.days_in_stock > fefoThresholdDays && (
                                            <button
                                              type="button"
                                              disabled={streamingAgent}
                                              onClick={() => onRequestClearanceAI(b)}
                                              className="inline-flex items-center gap-1 rounded-lg bg-[#DC2626] px-2.5 py-1 text-[10.5px] font-bold text-white shadow-2xs transition-colors hover:bg-red-700 disabled:opacity-50"
                                            >
                                              <Sparkles className="h-3 w-3" />
                                              Đề xuất xả kho AI
                                            </button>
                                          )}

                                          {b.remaining_qty_kg <= b.safety_stock_kg && (
                                            <button
                                              type="button"
                                              disabled={streamingAgent}
                                              onClick={() => onRequestRoastPlanAI(b)}
                                              className="inline-flex items-center gap-1 rounded-lg border border-[#1B4332]/30 bg-[#EDF4EF] px-2 py-1 text-[10.5px] font-bold text-[#1B4332] hover:bg-[#1B4332] hover:text-white disabled:opacity-50"
                                            >
                                              <Flame className="h-3 w-3" />
                                              Lập lịch sao
                                            </button>
                                          )}
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* MODAL NHẬP MẺ SAO SẤY MỚI */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E2E8E4] bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-[#1B4332] px-5 py-4 text-white">
              <div>
                <h3 className="font-serif text-base font-bold">+ Nhập Mẻ Sao Sấy Mới (Batch FEFO)</h3>
                <p className="text-[11px] text-emerald-200">
                  Mẻ mới sẽ tự động xếp sau các mẻ cũ theo nguyên tắc FEFO.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="rounded-lg p-1 text-white/80 hover:bg-white/15"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitNewBatch} className="space-y-3.5 p-5 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-[#1B4332]">Sản phẩm Chè OCOP</label>
                <select
                  value={newProductId}
                  onChange={(e) => setNewProductId(e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8E4] bg-[#F8FAF8] px-3 py-2 outline-none focus:border-[#1B4332]"
                >
                  {groupedProducts.map((p) => (
                    <option key={p.product_id} value={p.product_id}>
                      {p.product_id} — {p.name} ({p.ocop_rating})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-[#1B4332]">Mã Lô (Batch ID)</label>
                  <input
                    type="text"
                    required
                    value={newBatchId}
                    onChange={(e) => setNewBatchId(e.target.value)}
                    placeholder="BATCH-NON-2026-M01"
                    className="w-full rounded-xl border border-[#E2E8E4] bg-[#F8FAF8] px-3 py-2 font-mono outline-none focus:border-[#1B4332]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#1B4332]">Vụ thu hoạch</label>
                  <select
                    value={newSeason}
                    onChange={(e) => setNewSeason(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8E4] bg-[#F8FAF8] px-3 py-2 outline-none focus:border-[#1B4332]"
                  >
                    <option value="Vụ Xuân 2026">Vụ Xuân 2026</option>
                    <option value="Vụ Hạ 2026">Vụ Hạ 2026</option>
                    <option value="Vụ Thu 2026">Vụ Thu 2026</option>
                    <option value="Vụ Đông 2026">Vụ Đông 2026</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-[#1B4332]">Ngày sao sấy</label>
                  <input
                    type="date"
                    required
                    value={newRoastDate}
                    onChange={(e) => setNewRoastDate(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8E4] bg-[#F8FAF8] px-3 py-2 outline-none focus:border-[#1B4332]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#1B4332]">Khối lượng nhập (kg/hộp)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    required
                    value={newQty}
                    onChange={(e) => setNewQty(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8E4] bg-[#F8FAF8] px-3 py-2 outline-none focus:border-[#1B4332]"
                  />
                </div>
              </div>

              {batchError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 font-semibold text-[#DC2626]">
                  ⚠️ {batchError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="rounded-xl border border-[#E2E8E4] px-4 py-2 font-semibold text-[#526058] hover:bg-[#F8FAF8]"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingBatch}
                  className="rounded-xl bg-[#1B4332] px-4 py-2 font-bold text-white hover:bg-[#2D6A4F] disabled:opacity-50"
                >
                  {savingBatch ? 'Đang lưu vào CSDL...' : 'Lưu mẻ sao vào kho'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
