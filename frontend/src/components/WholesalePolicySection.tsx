import React, { useMemo, useState } from 'react';
import { Calculator, Gift, ShieldCheck, Sparkles, ArrowRight } from 'lucide-react';
import type { TeaProduct } from '../types';
import { formatVnd } from '../services/api';

interface WholesalePolicySectionProps {
  products: TeaProduct[];
  onAskAgent: (prompt: string) => void;
}

const TIERS = [
  {
    range: 'Dưới 5kg',
    discount: '0%',
    rate: 0,
    badge: 'MUA LẺ TIÊU CHUẨN',
    gift: 'Túi hút chân không tiêu chuẩn + Thiệp hướng dẫn pha trà nghệ nhân',
    highlight: false,
  },
  {
    range: 'Từ 5kg – dưới 10kg',
    discount: 'Giảm 10%',
    rate: 0.1,
    badge: 'ƯU ĐÃI SỈ CẤP 1',
    gift: 'Miễn phí vận chuyển toàn quốc + Túi xách quà biếu cao cấp',
    highlight: false,
  },
  {
    range: 'Từ 10kg – dưới 20kg',
    discount: 'Giảm 15%',
    rate: 0.15,
    badge: 'PHỔ BIẾN • QUÀ BIẾU DN',
    gift: 'Miễn phí vận chuyển + Tặng ấm pha trà gốm Bát Tràng cao cấp (350.000đ)',
    highlight: true,
  },
  {
    range: 'Từ 20kg trở lên',
    discount: 'Giảm 20%',
    rate: 0.2,
    badge: 'ĐẠI LÝ CẤP 1',
    gift: 'Mức giá phân phối đại lý cấp 1 + Tặng bộ ấm chén Tử Sa cao cấp',
    highlight: false,
  },
];

export const WholesalePolicySection: React.FC<WholesalePolicySectionProps> = ({
  products,
  onAskAgent,
}) => {
  const [selectedId, setSelectedId] = useState('TN-NON-01');
  const [qty, setQty] = useState(12);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedId) || products[0],
    [products, selectedId]
  );

  const calc = useMemo(() => {
    const price = selectedProduct?.price_per_kg || 900000;
    const rate = qty >= 20 ? 0.2 : qty >= 10 ? 0.15 : qty >= 5 ? 0.1 : 0;
    const gross = price * qty;
    const disc = gross * rate;
    const net = gross - disc;
    const gift =
      qty >= 20
        ? TIERS[3].gift
        : qty >= 10
        ? TIERS[2].gift
        : qty >= 5
        ? TIERS[1].gift
        : TIERS[0].gift;
    return { price, rate, gross, disc, net, gift };
  }, [selectedProduct, qty]);

  return (
    <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#C8963E]">
            PRICE BARGAINING GUARDRAIL • KHÓA KHUNG GIÁ NIÊM YẾT
          </p>
          <h2 className="mt-1 font-serif text-3xl font-bold text-[#1A1A1A] sm:text-[34px]">
            Chính sách Chiết khấu Giá sỉ Bậc thang
          </h2>
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-[#D4E6DC] bg-[#ECFDF3] px-3.5 py-1.5 text-xs font-semibold text-[#143625]">
          <ShieldCheck className="h-4 w-4 text-[#143625]" />
          Áp dụng minh bạch tự động bởi Sales Agent
        </div>
      </div>

      {/* 4 Thẻ bậc chiết khấu */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {TIERS.map((t) => (
          <div
            key={t.range}
            className={`flex flex-col rounded-2xl border p-6 transition-all ${
              t.highlight
                ? 'border-[#C8963E] bg-[#143625] text-white shadow-lg'
                : 'border-[#E7E2D8] bg-white text-[#1A1A1A]'
            }`}
          >
            <span
              className={`w-fit rounded-full px-2.5 py-1 text-[10px] font-bold tracking-wider ${
                t.highlight
                  ? 'bg-[#C8963E] text-[#1A1A1A]'
                  : 'bg-[#FAF2E3] text-[#9A6B27]'
              }`}
            >
              {t.badge}
            </span>
            <div className="mt-4 font-serif text-3xl font-bold">{t.discount}</div>
            <div
              className={`mt-1 text-sm font-semibold ${
                t.highlight ? 'text-[#F5D693]' : 'text-[#143625]'
              }`}
            >
              {t.range}
            </div>
            <div
              className={`mt-4 flex flex-1 items-start gap-2 border-t pt-4 text-xs leading-relaxed ${
                t.highlight
                  ? 'border-white/15 text-[#E5E3DC]'
                  : 'border-[#F0ECE4] text-[#5A554B]'
              }`}
            >
              <Gift className="mt-0.5 h-4 w-4 shrink-0 text-[#C8963E]" />
              <span>{t.gift}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Công cụ Tính giá sỉ & Kiểm kho trực quan */}
      <div className="mt-10 grid grid-cols-1 gap-6 rounded-2xl border border-[#E7E2D8] bg-white p-6 shadow-xs lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="flex items-center gap-2 text-sm font-bold text-[#143625]">
            <Calculator className="h-4 w-4 text-[#C8963E]" />
            Bộ tính nhanh Giá sỉ &amp; Tồn kho Thực tế
          </div>
          <p className="mt-1 text-xs text-[#6B665C]">
            Chọn dòng trà OCOP và khối lượng để xem ngay mức chiết khấu bậc thang, tồn kho khả dụng
            và nhờ AI kiểm tra lô FEFO.
          </p>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#4A4740]">
                Chọn dòng Trà OCOP Thái Nguyên
              </label>
              <select
                value={selectedProduct?.id || ''}
                onChange={(e) => setSelectedId(e.target.value)}
                className="w-full rounded-xl border border-[#E2DCD1] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#1A1A1A] outline-none focus:border-[#143625]"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id} — {p.name} ({formatVnd(p.price_per_kg)}/{p.unit})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#4A4740]">
                Số lượng đặt dự kiến ({selectedProduct?.unit || 'kg'})
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={200}
                  step={1}
                  value={qty}
                  onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}
                  className="w-28 rounded-xl border border-[#E2DCD1] bg-[#FAF8F5] px-3.5 py-2.5 text-sm font-bold text-[#143625] outline-none focus:border-[#143625]"
                />
                <div className="flex gap-1.5">
                  {[5, 10, 15, 20].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setQty(preset)}
                      className={`rounded-lg border px-2.5 py-2 text-xs font-bold ${
                        qty === preset
                          ? 'border-[#143625] bg-[#143625] text-white'
                          : 'border-[#E2DCD1] bg-white text-[#4A4740] hover:border-[#C8963E]'
                      }`}
                    >
                      {preset}kg
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {selectedProduct && (
            <div className="mt-4 rounded-xl bg-[#FAF8F5] p-3.5 text-xs text-[#4A4740]">
              Tình trạng kho hiện tại:{' '}
              <strong
                className={
                  selectedProduct.available_qty_kg >= qty ? 'text-[#143625]' : 'text-red-700'
                }
              >
                Còn {selectedProduct.available_qty_kg} {selectedProduct.unit}
              </strong>{' '}
              (Lô FEFO: <code>{selectedProduct.primary_batch?.batch_id}</code>, HSD:{' '}
              <code>{selectedProduct.primary_batch?.expiry_date}</code>)
            </div>
          )}
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-[#E7E2D8] bg-[#FAF8F5] p-5 lg:col-span-5">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#C8963E]">
              Dự toán báo giá sỉ
            </div>
            <div className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between text-[#5A554B]">
                <span>Tạm tính ({qty} × {formatVnd(calc.price)})</span>
                <span>{formatVnd(calc.gross)}</span>
              </div>
              <div className="flex justify-between font-semibold text-[#143625]">
                <span>Chiết khấu ({Math.round(calc.rate * 100)}%)</span>
                <span>-{formatVnd(calc.disc)}</span>
              </div>
              <div className="flex justify-between border-t border-[#E2DCD1] pt-2.5 text-lg font-bold text-[#1A1A1A]">
                <span>Thành tiền</span>
                <span className="text-[#143625]">{formatVnd(calc.net)}</span>
              </div>
            </div>
            <p className="mt-3 text-xs text-[#6B665C]">🎁 {calc.gift}</p>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <button
              onClick={() =>
                selectedProduct &&
                onAskAgent(
                  `Báo giá sỉ ${qty} ${selectedProduct.unit} ${selectedProduct.name} (${selectedProduct.id}) và kiểm tra tồn kho`
                )
              }
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1A1A1A] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#143625]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#C8963E]" />
              Hỏi AI xác nhận báo giá
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
