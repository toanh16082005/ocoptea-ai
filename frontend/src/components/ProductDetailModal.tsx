import React from 'react';
import {
  Award,
  CheckCircle2,
  MapPin,
  Package,
  ShoppingBag,
  Sparkles,
  Thermometer,
  Timer,
  X,
} from 'lucide-react';
import type { TeaProduct } from '../types';
import { apiUrl, formatVnd } from '../services/api';

interface ProductDetailModalProps {
  product: TeaProduct | null;
  onClose: () => void;
  onAskPrice: (product: TeaProduct) => void;
  onOrderNow: (product: TeaProduct) => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  onClose,
  onAskPrice,
  onOrderNow,
}) => {
  if (!product) return null;

  const imgSrc = product.image_url?.startsWith('/api/')
    ? apiUrl(product.image_url)
    : product.image_url || `/assets/images/products/${product.id}.jpg`;

  const outOfStock = (product.available_qty_kg || 0) <= 0;
  const guide = product.brewing_guide || {};

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#DDD6C9] bg-[#FAF8F5] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E7E2D8] bg-white px-5 py-3.5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#F2F8F4] px-2.5 py-0.5 text-[11.5px] font-medium text-[#1B4332]">
              <Award className="h-3.5 w-3.5 text-[#1B4332]" />
              OCOP {product.ocop_rating}
            </span>
            <code className="rounded bg-[#F3F6F3] px-2 py-0.5 text-[11px] font-medium text-[#4B5563]">
              {product.id}
            </code>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết sản phẩm"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2DCD1] bg-[#FAF8F5] text-[#5A554B] hover:bg-[#143625] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-[200px_1fr]">
            <div className="relative h-48 overflow-hidden rounded-xl border border-[#E7E2D8] bg-white sm:h-52">
              <img
                src={imgSrc}
                alt={product.name}
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = '/assets/images/tea-thuong-hang.jpg';
                }}
                className="h-full w-full object-cover"
              />
              <span
                className={`absolute right-2 bottom-2 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold shadow ${
                  outOfStock
                    ? 'bg-red-600 text-white'
                    : 'bg-[#143625]/90 text-emerald-100'
                }`}
              >
                {outOfStock
                  ? 'Tạm hết hàng'
                  : `Còn ${product.available_qty_kg} ${product.unit}`}
              </span>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-medium text-[#4B5563]">{product.category}</p>
              <h3 className="font-sans text-xl font-semibold leading-snug text-[#1B4332]">
                {product.name}
              </h3>

              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-semibold text-[#1B4332]">
                  {formatVnd(product.price_per_kg)}
                </span>
                <span className="text-xs text-[#4B5563]">/ {product.unit}</span>
              </div>

              <div className="space-y-1.5 text-xs text-[#3F3C36]">
                <div className="flex items-start gap-1.5">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C8963E]" />
                  <span>
                    <strong>Vùng nguyên liệu:</strong> {product.origin}
                  </span>
                </div>
                <div className="flex items-start gap-1.5">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#143625]" />
                  <span>
                    <strong>Quy chuẩn hái:</strong> {product.picking_standard}
                  </span>
                </div>
                {product.primary_batch && (
                  <div className="flex items-start gap-1.5">
                    <Package className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1B4332]" />
                    <span>
                      <strong>Mùa vụ &amp; Tình trạng:</strong>{' '}
                      {product.primary_batch.harvest_season} •{' '}
                      <strong className={outOfStock ? 'text-red-700' : 'text-[#1B4332]'}>
                        {outOfStock ? 'Tạm hết hàng' : 'Còn hàng sẵn sàng giao'}
                      </strong>
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Cảm quan hương vị */}
          {product.sensory && (
            <div className="rounded-xl border border-[#E7E2D8] bg-white p-3.5">
              <h4 className="mb-1 text-xs font-bold uppercase tracking-wider text-[#143625]">
                Đặc trưng cảm quan &amp; Hương vị
              </h4>
              <p className="text-xs leading-relaxed text-[#3F3C36]">{product.sensory}</p>
            </div>
          )}

          {/* Hướng dẫn pha chuẩn Nghệ nhân */}
          <div className="rounded-xl border border-[#F3E8C8] bg-[#FEFCE8] p-3.5">
            <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#92400E]">
              <Thermometer className="h-3.5 w-3.5 text-[#92400E]" />
              Lưu ý nhiệt độ pha chuẩn Nghệ nhân (Chống cháy trà)
            </h4>
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-lg border border-[#F3E8C8] bg-white/90 p-2">
                <div className="text-[11px] text-[#4B5563]">Nhiệt độ nước</div>
                <div className="mt-0.5 font-semibold text-[#92400E]">
                  {guide.water_temp_celsius || '80°C – 85°C'}
                </div>
              </div>
              <div className="rounded-lg border border-[#F3E8C8] bg-white/90 p-2">
                <div className="text-[11px] text-[#4B5563]">Định lượng</div>
                <div className="mt-0.5 font-semibold text-[#1F2937]">
                  {guide.tea_amount_grams || 7}g / {guide.water_volume_ml || 200}ml
                </div>
              </div>
              <div className="rounded-lg border border-[#F3E8C8] bg-white/90 p-2">
                <div className="flex items-center justify-center gap-1 text-[11px] text-[#4B5563]">
                  <Timer className="h-3 w-3" /> Thời gian hãm
                </div>
                <div className="mt-0.5 font-semibold text-[#1F2937]">
                  {guide.steeping_seconds || 35} giây
                </div>
              </div>
            </div>
            {guide.warning && (
              <p className="mt-2 text-xs text-[#92400E]">
                <strong className="font-semibold">Lưu ý:</strong> {guide.warning}
              </p>
            )}
          </div>

          {/* Chiết khấu sỉ & quy cách */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E7E2D8] bg-white px-3.5 py-2.5 text-[11.5px] text-[#4A463F]">
            <span>
              <strong>Ưu đãi sỉ bậc thang:</strong> ≥5 {product.unit} giảm <strong>10%</strong> • ≥10{' '}
              {product.unit} giảm <strong>15%</strong> • ≥20 {product.unit} giảm <strong>20%</strong>
            </span>
          </div>
        </div>

        {/* Footer CTA */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#E7E2D8] bg-white px-5 py-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              onAskPrice(product);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#143625] bg-white px-4 py-2 text-xs font-bold text-[#143625] hover:bg-[#F2F7F4]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#C8963E]" />
            Hỏi AI báo giá sỉ 10 {product.unit}
          </button>
          <button
            type="button"
            disabled={outOfStock}
            onClick={() => {
              onClose();
              onOrderNow(product);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#143625] px-4 py-2 text-xs font-bold text-white hover:bg-[#1E4F37] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ShoppingBag className="h-3.5 w-3.5 text-[#F5D693]" />
            {outOfStock ? 'Tạm hết hàng' : 'Đặt mua qua AI ngay'}
          </button>
        </div>
      </div>
    </div>
  );
};
