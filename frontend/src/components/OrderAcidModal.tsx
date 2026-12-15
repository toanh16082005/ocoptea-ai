import React from 'react';
import { Check, CheckCircle2, Layers, MapPin, Phone, ShieldCheck, User, X } from 'lucide-react';
import type { OrderRecord } from '../types';
import { formatVnd } from '../services/api';

interface OrderAcidModalProps {
  order: OrderRecord | null;
  onClose: () => void;
  onMarkRead: (orderId: string) => Promise<void>;
}

export const OrderAcidModal: React.FC<OrderAcidModalProps> = ({ order, onClose, onMarkRead }) => {
  if (!order) return null;

  const totalQty = order.items.reduce((s, it) => s + Number(it.quantity || 0), 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-end bg-black/45 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-lg flex-col border-l border-[#E2E8E4] bg-white shadow-2xl">
        {/* Header Drawer */}
        <div className="flex items-start justify-between bg-[#1B4332] px-5 py-4 text-white">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-base font-bold">{order.order_id}</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-200">
                <ShieldCheck className="h-3 w-3" />
                ACID Transaction Committed
              </span>
            </div>
            <p className="mt-1 text-[11px] text-emerald-100/80">
              Thời điểm chốt đơn: {order.created_at} • Minh bạch bóc tách lô FEFO (`order_items`)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-white/80 hover:bg-white/15"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Nội dung Drawer */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5 text-xs">
          {/* Thông tin khách hàng */}
          <div className="rounded-xl border border-[#E2E8E4] bg-[#F8FAF8] p-4">
            <h4 className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-[#526058]">
              Thông tin người nhận hàng
            </h4>
            <div className="space-y-1.5 text-[#152A20]">
              <div className="flex items-center gap-2">
                <User className="h-3.5 w-3.5 text-[#2D6A4F]" />
                <strong>{order.customer_name}</strong>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="h-3.5 w-3.5 text-[#2D6A4F]" />
                <span className="font-mono">{order.customer_phone}</span>
              </div>
              <div className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2D6A4F]" />
                <span>{order.delivery_address}</span>
              </div>
            </div>
          </div>

          {/* Bóc tách chi tiết các mẻ sao đã trừ theo nguyên tắc FEFO */}
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <h4 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#1B4332]">
                <Layers className="h-3.5 w-3.5" />
                Bóc tách Trừ kho theo Mẻ sao sấy (FEFO Breakdown)
              </h4>
              <span className="rounded-full bg-[#EDF4EF] px-2 py-0.5 text-[10.5px] font-bold text-[#1B4332]">
                {order.items.length} lô đã khấu trừ
              </span>
            </div>

            <div className="space-y-2.5">
              {order.items.map((it, idx) => (
                <div
                  key={`${it.item_id}-${idx}`}
                  className="rounded-xl border border-[#DCE6DF] bg-white p-3.5 shadow-2xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-[#152A20]">{it.product_name}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <code className="rounded bg-[#1B4332] px-2 py-0.5 font-mono text-[10.5px] font-bold text-white">
                          {it.batch_id}
                        </code>
                        <span className="font-mono text-[10.5px] text-[#526058]">
                          ({it.product_id})
                        </span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-[#1B4332]">
                        Trừ {it.quantity} {it.unit}
                      </div>
                      <div className="text-[10.5px] text-[#6B7B72]">
                        × {formatVnd(it.unit_price)}
                      </div>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center justify-between border-t border-[#F0F4F1] pt-2 text-[11px]">
                    <span className="text-[#2D6A4F]">✓ Khấu trừ theo thứ tự HSD tăng dần (FEFO)</span>
                    <strong className="text-[#152A20]">{formatVnd(it.subtotal)}</strong>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Tổng hợp tài chính & Chiết khấu sỉ */}
          <div className="rounded-xl border border-[#E2E8E4] bg-[#F8FAF8] p-4">
            <div className="space-y-1.5">
              <div className="flex justify-between text-[#526058]">
                <span>Tổng khối lượng đặt mua:</span>
                <strong>{totalQty} kg/hộp</strong>
              </div>
              <div className="flex justify-between text-[#526058]">
                <span>Tạm tính giá niêm yết:</span>
                <span>{formatVnd(order.total_amount)}</span>
              </div>
              <div className="flex justify-between text-[#D97706]">
                <span>Chiết khấu giá sỉ bậc thang ({Math.round(order.discount_rate * 100)}%):</span>
                <strong>-{formatVnd(order.discount_amount)}</strong>
              </div>
              <div className="flex justify-between border-t border-[#DCE6DF] pt-2 text-sm font-bold text-[#1B4332]">
                <span>Tổng thanh toán (COMMIT):</span>
                <span>{formatVnd(order.final_amount)}</span>
              </div>
            </div>
          </div>

          {/* Xác nhận ACID */}
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2D6A4F]" />
            <div>
              <div className="font-bold">Cam kết Toàn vẹn Giao dịch (ACID Transaction Committed)</div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-emerald-800">
                Toàn bộ thao tác kiểm tra tồn kho, trừ lô FEFO trên bảng <code>batches</code> và ghi nhận{' '}
                <code>orders</code> / <code>order_items</code> đã hoàn tất trong 1 giao dịch nguyên tử duy nhất (Overselling = 0).
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[#E2E8E4] bg-[#F8FAF8] px-5 py-3.5">
          {order.is_read ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2D6A4F]">
              <Check className="h-4 w-4" /> Đơn hàng đã được HTX tiếp nhận
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onMarkRead(order.order_id)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B4332] px-4 py-2 text-xs font-bold text-white hover:bg-[#2D6A4F]"
            >
              <Check className="h-3.5 w-3.5" />
              Đánh dấu đã đọc (`is_read = true`)
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#E2E8E4] bg-white px-4 py-2 text-xs font-semibold text-[#3B4A41] hover:bg-[#F3F7F4]"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
