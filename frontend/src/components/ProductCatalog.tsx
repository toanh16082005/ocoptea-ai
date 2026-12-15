import React, { useMemo, useState } from 'react';
import {
  Search,
  Sparkles,
  ShoppingBag,
  Lock,
  Eye,
  X,
  Thermometer,
  PackageCheck,
  Award,
} from 'lucide-react';
import type { AuthUser, TeaProduct } from '../types';
import { formatVnd } from '../services/api';

interface ProductCatalogProps {
  products: TeaProduct[];
  selectedCategory: string;
  onSelectCategory: (cat: string) => void;
  selectedOcop: string;
  onSelectOcop: (ocop: string) => void;
  user: AuthUser | null;
  onAskAgent: (prompt: string) => void;
  onRequireLogin: (reason: string) => void;
  compact?: boolean;
  onViewAll?: () => void;
}

const CATEGORIES = [
  { label: 'Tất cả (28)', value: 'ALL' },
  { label: 'Chè Thượng Hạng & Đỉnh Cao', value: 'Chè Thượng Hạng & Đỉnh Cao' },
  { label: 'Chè Đặc Sản Truyền Thống', value: 'Chè Đặc Sản Truyền Thống' },
  { label: 'Trà Ướp Hoa Tự Nhiên', value: 'Trà Ướp Hoa Tự Nhiên & Biến Tấu' },
  { label: 'Bộ Hộp Quà Biếu Cao Cấp', value: 'Bộ Hộp Quà Biếu Cao Cấp' },
];

export const ProductCatalog: React.FC<ProductCatalogProps> = ({
  products,
  selectedCategory,
  onSelectCategory,
  selectedOcop,
  onSelectOcop,
  user,
  onAskAgent,
  onRequireLogin,
  compact = false,
  onViewAll,
}) => {
  const [search, setSearch] = useState('');
  const [detailProduct, setDetailProduct] = useState<TeaProduct | null>(null);
  const [orderQty, setOrderQty] = useState('5');
  const [orderName, setOrderName] = useState('');
  const [orderPhone, setOrderPhone] = useState('');
  const [orderAddress, setOrderAddress] = useState('');

  const filtered = useMemo(() => {
    if (compact) {
      const picks = ['TN-DINH-01', 'TN-NON-01', 'TN-MOC-01', 'TN-HOA-SEN-01', 'TN-BOX-PHUQUY-01', 'TN-DINH-02'];
      const picked = picks.map((id) => products.find((p) => p.id === id)).filter(Boolean) as TeaProduct[];
      return picked.length ? picked : products.slice(0, 6);
    }
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== 'ALL' && p.category !== selectedCategory) return false;
      if (selectedOcop !== 'ALL' && p.ocop_rating !== selectedOcop) return false;
      if (q) {
        const hay = `${p.id} ${p.name} ${p.origin} ${p.category} ${p.sensory}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [products, selectedCategory, selectedOcop, search, compact]);

  const openDetail = (p: TeaProduct) => {
    setDetailProduct(p);
    setOrderQty('5');
    setOrderName(user?.full_name || '');
    setOrderPhone(user?.phone || '');
    setOrderAddress(user?.address || '');
  };

  const handleOrderClick = (p: TeaProduct) => {
    if (!user) {
      onRequireLogin(
        `Khách vãng lai cần đăng nhập tài khoản Khách hàng để đặt đơn "${p.name}" và theo dõi giao hàng.`
      );
      return;
    }
    openDetail(p);
  };

  const handleSubmitOrderViaAgent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailProduct) return;
    if (!user) {
      setDetailProduct(null);
      onRequireLogin('Vui lòng đăng nhập tài khoản Khách hàng để chốt đơn trừ kho FEFO.');
      return;
    }
    const prompt = `Chốt đơn ${orderQty} ${detailProduct.unit} ${detailProduct.id} cho ${
      orderName || user.full_name
    }, SĐT ${orderPhone || user.phone}, địa chỉ ${orderAddress || user.address}`;
    setDetailProduct(null);
    onAskAgent(prompt);
  };

  return (
    <section className="mx-auto max-w-[1440px] px-4 py-10 lg:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#4B5563]">
            {compact ? 'Tuyển chọn Nghệ nhân' : 'Danh mục đặc sản Thái Nguyên'}
          </p>
          <h2 className="mt-1 font-sans text-2xl font-bold text-[#1F2937] sm:text-3xl">
            {compact ? 'Phẩm trà OCOP Tiêu biểu' : 'Danh mục 28 Dòng Trà OCOP 3–5 Sao'}
          </h2>
        </div>

        {compact && onViewAll ? (
          <button
            onClick={onViewAll}
            className="text-sm font-medium text-[#1B4332] hover:opacity-80"
          >
            Xem tất cả 28 sản phẩm →
          </button>
        ) : (
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-full border border-[#DCE4DD] bg-[#F2F8F4] px-3 py-1 font-medium text-[#1B4332]">
              ≥5kg: Giảm 10%
            </span>
            <span className="rounded-full border border-[#DCE4DD] bg-[#F2F8F4] px-3 py-1 font-medium text-[#1B4332]">
              ≥10kg: Giảm 15% + Ấm Bát Tràng
            </span>
            <span className="rounded-full border border-[#DCE4DD] bg-[#F2F8F4] px-3 py-1 font-medium text-[#1B4332]">
              ≥20kg: Giảm 20% Đại lý
            </span>
          </div>
        )}
      </div>

      {!compact && (
        <div className="mb-7 rounded-2xl border border-[#E7E2D8] bg-white p-4 shadow-2xs">
          <div className="mb-3 flex flex-wrap gap-2">
            {CATEGORIES.map((c) => {
              const active = selectedCategory === c.value;
              return (
                <button
                  key={c.value}
                  onClick={() => onSelectCategory(c.value)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all ${
                    active
                      ? 'border-[#143625] bg-[#143625] text-white'
                      : 'border-[#E2DCD1] bg-[#FAF8F5] text-[#4A4740] hover:border-[#143625]'
                  }`}
                >
                  {c.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[230px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#8A8478]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm tên chè, mã SP (TN-NON-01), vùng Tân Cương, La Bằng..."
                className="w-full rounded-xl border border-[#E2DCD1] bg-[#FAF8F5] py-2.5 pr-4 pl-10 text-sm text-[#1A1A1A] outline-none focus:border-[#143625] focus:bg-white"
              />
            </div>

            <select
              value={selectedOcop}
              onChange={(e) => onSelectOcop(e.target.value)}
              className="rounded-xl border border-[#E2DCD1] bg-[#FAF8F5] px-3.5 py-2.5 text-sm font-medium text-[#1A1A1A] outline-none focus:border-[#143625]"
            >
              <option value="ALL">Tất cả hạng OCOP</option>
              <option value="5 sao">⭐ OCOP 5 sao</option>
              <option value="4 sao">⭐ OCOP 4 sao</option>
              <option value="3 sao">⭐ OCOP 3 sao</option>
            </select>

            <span className="text-xs font-semibold text-[#6B665C]">
              Hiển thị {filtered.length} sản phẩm
            </span>
          </div>
        </div>
      )}

      {/* Lưới thẻ sản phẩm */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#E7E2D8] bg-white p-12 text-center text-sm text-[#6B665C]">
          Không tìm thấy phẩm trà nào khớp với bộ lọc hiện tại.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p) => (
            <article
              key={p.id}
              className="group flex flex-col overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-2xs transition-all duration-200 hover:-translate-y-1 hover:shadow-md"
            >
              <div
                onClick={() => openDetail(p)}
                className="relative aspect-[16/10] cursor-pointer overflow-hidden bg-[#143625]"
              >
                <img
                  src={p.image_url}
                  alt={p.name}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-[#1A1A1A]/85 px-2.5 py-1 text-[11px] font-bold text-[#F5D693] backdrop-blur-xs">
                  <Award className="h-3 w-3 text-[#C8963E]" /> OCOP {p.ocop_rating}
                </span>
                <span className="absolute top-3 right-3 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-[#143625]">
                  Còn {p.available_qty_kg} {p.unit}
                </span>
              </div>

              <div className="flex flex-1 flex-col p-5">
                <div className="mb-1 flex items-center justify-between text-[11px] text-[#7A7469]">
                  <code className="rounded bg-[#FAF8F5] px-1.5 py-0.5 font-semibold text-[#143625]">
                    {p.id}
                  </code>
                  <span>{p.origin.split(',')[0]}</span>
                </div>

                <h3
                  onClick={() => openDetail(p)}
                  className="cursor-pointer font-sans text-[16.5px] font-semibold leading-snug text-[#1B4332] hover:underline"
                >
                  {p.name}
                </h3>

                <p className="mt-2 line-clamp-2 flex-1 text-[13px] leading-relaxed text-[#4B5563]">
                  {p.sensory || p.picking_standard}
                </p>

                <div className="mt-4 flex items-baseline justify-between border-t border-[#EDF1ED] pt-3">
                  <span className="text-[17px] font-semibold text-[#1B4332]">
                    {formatVnd(p.price_per_kg)}
                  </span>
                  <span className="text-xs text-[#4B5563]">/ {p.unit}</span>
                </div>

                <div className="mt-3.5 grid grid-cols-2 gap-2">
                  <button
                    onClick={() =>
                      onAskAgent(
                        `Tư vấn chi tiết về ${p.name} (${p.id}), hương vị cảm quan và kỹ thuật pha chuẩn 80°C–85°C`
                      )
                    }
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E2DCD1] bg-[#FAF8F5] px-3 py-2 text-xs font-semibold text-[#143625] transition-colors hover:border-[#C8963E] hover:bg-[#FAF2E3]"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#C8963E]" />
                    Hỏi AI
                  </button>

                  <button
                    onClick={() => handleOrderClick(p)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1A1A1A] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#143625]"
                  >
                    {user ? (
                      <ShoppingBag className="h-3.5 w-3.5 text-[#C8963E]" />
                    ) : (
                      <Lock className="h-3.5 w-3.5 text-[#C8963E]" />
                    )}
                    Đặt đơn
                  </button>

                  <button
                    onClick={() => openDetail(p)}
                    className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#EFECE6] bg-white px-3 py-1.5 text-xs font-medium text-[#5A554B] hover:bg-[#FAF8F5] hover:text-[#1A1A1A]"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Xem chi tiết &amp; Hướng dẫn pha
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* MODAL CHI TIẾT PHẦM TRÀ & ĐẶT ĐƠN QUA MULTI-AGENT */}
      {detailProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[#E7E2D8] bg-white p-6 shadow-2xl">
            <button
              onClick={() => setDetailProduct(null)}
              className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full border border-[#E2DCD1] bg-[#FAF8F5] text-[#4A4740] hover:bg-[#1A1A1A] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="overflow-hidden rounded-xl border border-[#E7E2D8]">
                <img
                  src={detailProduct.image_url}
                  alt={detailProduct.name}
                  className="h-full w-full object-cover"
                />
              </div>

              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#143625] px-3 py-1 text-[11px] font-bold text-[#F5D693]">
                  ⭐ OCOP {detailProduct.ocop_rating} • {detailProduct.category}
                </span>
                <h3 className="mt-2 font-serif text-2xl font-bold text-[#1A1A1A]">
                  {detailProduct.name}
                </h3>
                <p className="mt-1 text-xs text-[#6B665C]">
                  Mã SP: <code className="font-semibold text-[#143625]">{detailProduct.id}</code> •{' '}
                  {detailProduct.origin}
                </p>

                <div className="mt-3 text-2xl font-bold text-[#143625]">
                  {formatVnd(detailProduct.price_per_kg)}{' '}
                  <span className="text-sm font-normal text-[#6B665C]">/ {detailProduct.unit}</span>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-[#3F3C36]">
                  <strong>Quy chuẩn thu hái:</strong> {detailProduct.picking_standard}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[#3F3C36]">
                  <strong>Đặc trưng cảm quan:</strong> {detailProduct.sensory}
                </p>
              </div>
            </div>

            {/* Rào chắn kỹ thuật pha trà */}
            <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-[#E7E2D8] bg-[#FAF8F5] p-3.5 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-[#143625]">
                  <Thermometer className="h-4 w-4 text-[#C8963E]" />
                  Kỹ thuật pha chuẩn Nghệ nhân (Guardrail)
                </div>
                <p className="mt-1.5 text-[#3F3C36]">
                  Định lượng: <strong>{detailProduct.brewing_guide?.tea_amount_grams || 8}g</strong> /{' '}
                  {detailProduct.brewing_guide?.water_volume_ml || 200}ml • Nhiệt độ:{' '}
                  <strong className="text-[#143625]">
                    {detailProduct.brewing_guide?.water_temp_celsius || '80°C - 85°C'}
                  </strong>{' '}
                  • Hãm {detailProduct.brewing_guide?.steeping_seconds || 40} giây.
                </p>
                <p className="mt-1 text-[11px] text-[#9A6B27]">
                  ⚠️ {detailProduct.brewing_guide?.warning || 'Tuyệt đối cấm nước sôi 100°C làm cháy chè.'}
                </p>
              </div>

              <div className="rounded-xl border border-[#E7E2D8] bg-[#FAF8F5] p-3.5 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-[#1B4332]">
                  <PackageCheck className="h-4 w-4 text-[#D97706]" />
                  Chất lượng mẻ trà &amp; Tình trạng giao hàng
                </div>
                <p className="mt-1.5 text-[#3F3C36]">
                  Mùa vụ thu hái:{' '}
                  <strong>{detailProduct.primary_batch?.harvest_season || 'Vụ mới nhất'}</strong>{' '}
                  — đóng gói hút chân không giữ trọn hương cốm non.
                </p>
                <p className="mt-1 text-[#3F3C36]">
                  Trạng thái:{' '}
                  <strong className={detailProduct.available_qty_kg > 0 ? 'text-[#1B4332]' : 'text-red-700'}>
                    {detailProduct.available_qty_kg > 0
                      ? 'Còn hàng sẵn sàng giao ngay'
                      : 'Tạm hết hàng'}
                  </strong>
                </p>
              </div>
            </div>

            {/* Khu vực Đặt đơn (Yêu cầu đăng nhập) */}
            {user ? (
              <form
                onSubmit={handleSubmitOrderViaAgent}
                className="mt-5 rounded-xl border border-[#C8963E]/45 bg-[#FAF8F5] p-4"
              >
                <div className="mb-3 text-sm font-bold text-[#143625]">
                  🛒 Chốt đơn trực tiếp qua Multi-Agent (Trừ kho FEFO ACID)
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    required
                    value={orderQty}
                    onChange={(e) => setOrderQty(e.target.value)}
                    placeholder={`Số lượng (${detailProduct.unit})`}
                    className="rounded-lg border border-[#E2DCD1] bg-white px-3 py-2 text-sm outline-none focus:border-[#143625]"
                  />
                  <input
                    type="text"
                    required
                    value={orderName}
                    onChange={(e) => setOrderName(e.target.value)}
                    placeholder="Họ tên người nhận"
                    className="rounded-lg border border-[#E2DCD1] bg-white px-3 py-2 text-sm outline-none focus:border-[#143625]"
                  />
                  <input
                    type="text"
                    required
                    value={orderPhone}
                    onChange={(e) => setOrderPhone(e.target.value)}
                    placeholder="Số điện thoại"
                    className="rounded-lg border border-[#E2DCD1] bg-white px-3 py-2 text-sm outline-none focus:border-[#143625]"
                  />
                  <input
                    type="text"
                    required
                    value={orderAddress}
                    onChange={(e) => setOrderAddress(e.target.value)}
                    placeholder="Địa chỉ giao hàng"
                    className="rounded-lg border border-[#E2DCD1] bg-white px-3 py-2 text-sm outline-none focus:border-[#143625]"
                  />
                </div>
                <div className="mt-3 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const p = detailProduct;
                      setDetailProduct(null);
                      onAskAgent(`Báo giá sỉ ${orderQty} ${p.unit} ${p.name} (${p.id})`);
                    }}
                    className="rounded-xl border border-[#E2DCD1] bg-white px-4 py-2 text-xs font-semibold text-[#1A1A1A] hover:bg-[#FAF8F5]"
                  >
                    Nhờ AI báo giá trước
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-[#143625] px-5 py-2 text-xs font-bold text-white hover:bg-[#1A1A1A]"
                  >
                    Gửi Multi-Agent chốt đơn ngay →
                  </button>
                </div>
              </form>
            ) : (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5D3B3] bg-[#FAF2E3] p-4">
                <div className="text-xs text-[#7D531B]">
                  <strong className="block text-sm">🔒 Tính năng Đặt đơn yêu cầu Đăng nhập</strong>
                  Khách vãng lai vẫn có thể hỏi đáp miễn phí với trợ lý AI về sản phẩm này.
                </div>
                <button
                  onClick={() => {
                    const name = detailProduct.name;
                    setDetailProduct(null);
                    onRequireLogin(`Đăng nhập tài khoản Khách hàng để đặt mua "${name}".`);
                  }}
                  className="rounded-xl bg-[#1A1A1A] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#143625]"
                >
                  Đăng nhập Khách hàng →
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
