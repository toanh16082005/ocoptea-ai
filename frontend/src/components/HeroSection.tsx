import React from 'react';
import { ArrowRight, Sparkles, Thermometer, Tag, MapPin, Leaf } from 'lucide-react';
import type { ActiveTab } from '../types';

interface HeroSectionProps {
  onNavigate: (tab: ActiveTab) => void;
  onSelectCategory: (category: string) => void;
}

const HERITAGE_ZONES = [
  {
    kicker: 'PHÂN KHU A • OCOP 5 SAO',
    title: 'Chè Thượng Hạng & Đỉnh Cao',
    sub: 'Chè Đinh Ngọc, Đinh Tiến Vua & Nõn Tôm Tân Cương',
    desc: 'Tuyển chọn nghiêm ngặt 1 tôm ngậm sương sớm từ những đồi chè trung du cổ; nước xanh vàng sánh mật ong, hương cốm non thanh tao và hậu ngọt sâu...',
    category: 'Chè Thượng Hạng & Đỉnh Cao',
    image: '/api/media/cat_thuong_hang',
    fallbackImage: '/assets/images/tea-thuong-hang.jpg',
  },
  {
    kicker: 'PHÂN KHU B • TỨ ĐẠI DANH TRÀ',
    title: 'Chè Đặc Sản Truyền Thống',
    sub: 'Móc Câu Tân Cương, La Bằng, Trại Cài & Khe Cốc',
    desc: 'Hội tụ tinh hoa bốn vùng nguyên liệu nổi tiếng nhất Thái Nguyên; sao tay chảo gang chuẩn nghệ nhân giúp giữ trọn vị tiền chát dịu, bền nước...',
    category: 'Chè Đặc Sản Truyền Thống',
    image: '/api/media/cat_truyen_thong',
    fallbackImage: '/assets/images/tea-truyen-thong.jpg',
  },
  {
    kicker: 'PHÂN KHU C • HƯƠNG TỰ NHIÊN',
    title: 'Trà Ướp Hoa & Biến Tấu',
    sub: 'Trà Ướp Hoa Sen, Hoa Nhài, Hoa Bưởi & Hồng Trà',
    desc: 'Ủ hương hoàn toàn tự nhiên cùng gạo sen Tây Hồ và hoa nhài sớm mai qua nhiều lượt, không hương liệu hóa học — thanh tao, dịu nhẹ và thư thái...',
    category: 'Trà Ướp Hoa Tự Nhiên & Biến Tấu',
    image: '/api/media/cat_uop_hoa',
    fallbackImage: '/assets/images/tea-uop-hoa.jpg',
  },
  {
    kicker: 'PHÂN KHU D • QUÀ BIẾU DOANH NGHIỆP',
    title: 'Bộ Hộp Quà Biếu Cao Cấp',
    sub: 'Phú Quý, Song Hỷ, Tri Kỷ, Trống Đồng & Tứ Quý',
    desc: 'Hộp gỗ sơn mài sang trọng đính kèm chứng nhận OCOP 4–5 sao, thích hợp làm quà tặng đối tác dịp lễ Tết; áp dụng chiết khấu sỉ lên đến 20%...',
    category: 'Bộ Hộp Quà Biếu Cao Cấp',
    image: '/api/media/cat_hop_qua',
    fallbackImage: '/assets/images/tea-hop-qua.jpg',
  },
];

export const HeroSection: React.FC<HeroSectionProps> = ({ onNavigate, onSelectCategory }) => {
  return (
    <div>
      <section className="relative flex min-h-[600px] items-center overflow-hidden bg-[#102218]">
        <img
          src="/api/media/hero_banner"
          onError={(e) => {
            e.currentTarget.src = '/assets/images/hero-tea-hills.jpg';
          }}
          alt="Đồi chè Tân Cương Thái Nguyên trong sương sớm"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B1C13]/92 via-[#0F2419]/75 to-[#0F2419]/35" />

        <div className="relative z-10 mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#C8963E]/45 bg-[#143625]/70 px-4 py-1.5 text-[11px] font-bold tracking-[0.12em] text-[#F5D693] backdrop-blur-sm">
            <Leaf className="h-3.5 w-3.5 text-[#C8963E]" />
            <span>ĐẶC SẢN QUỐC GIA • CHUẨN OCOP 3 - 5 SAO THÁI NGUYÊN</span>
          </div>

          <h1 className="max-w-3xl font-serif text-4xl font-bold leading-[1.14] tracking-tight text-white drop-shadow-sm sm:text-5xl lg:text-[56px]">
            Tinh hoa Đệ nhất Danh trà Thái Nguyên — Chuẩn OCOP 3–5 Sao
          </h1>

          <p className="mt-5 max-w-2xl text-[15.5px] leading-relaxed text-[#E7E5DF] sm:text-base">
            Khám phá 28 dòng{' '}
            <strong className="font-semibold text-white">Chè Đinh Ngọc, Nõn Tôm, Móc Câu</strong>{' '}
            và bộ hộp quà biếu thượng hạng chuẩn hái 1 tôm 1 lá; tư vấn nhiệt độ pha{' '}
            <strong className="font-semibold text-[#F5D693]">80°C–85°C</strong> giữ trọn hương cốm
            non cùng ưu đãi chiết khấu sỉ bậc thang lên tới{' '}
            <strong className="font-semibold text-white">20%</strong>.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button
              onClick={() => onNavigate('catalog')}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3.5 text-sm font-bold text-[#1A1A1A] shadow-md transition-all hover:-translate-y-0.5 hover:bg-[#FAF8F5]"
            >
              <span>Khám phá Trà OCOP</span>
              <ArrowRight className="h-4 w-4" />
            </button>

            <button
              onClick={() => onNavigate('assistant')}
              className="inline-flex items-center gap-2 rounded-xl border border-[#D97706]/75 bg-[#D97706]/25 px-6 py-3.5 text-sm font-semibold text-[#FCE3AC] backdrop-blur-sm transition-all hover:-translate-y-0.5 hover:bg-[#D97706]/40"
            >
              <Sparkles className="h-4 w-4 text-[#F5D693]" />
              <span>Trò chuyện cùng Chuyên gia Trà AI</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-12 grid max-w-4xl grid-cols-1 gap-5 border-t border-white/15 pt-6 sm:grid-cols-3">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#C8963E]/20 text-[#F5D693]">
                <Thermometer className="h-4 w-4" />
              </span>
              <div className="text-xs leading-relaxed text-[#E2DFD7]">
                <strong className="block font-semibold text-white">
                  Nhiệt độ pha chuẩn: 80°C – 85°C
                </strong>
                Chống cháy trà, giữ trọn hương cốm non
              </div>
            </div>

            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#C8963E]/20 text-[#F5D693]">
                <Tag className="h-4 w-4" />
              </span>
              <div className="text-xs leading-relaxed text-[#E2DFD7]">
                <strong className="block font-semibold text-white">Ưu đãi sỉ bậc thang:</strong>
                Giảm 10% (≥5kg) • 15% (≥10kg) • 20% (≥20kg)
              </div>
            </div>

            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#C8963E]/20 text-[#F5D693]">
                <MapPin className="h-4 w-4" />
              </span>
              <div className="text-xs leading-relaxed text-[#E2DFD7]">
                <strong className="block font-semibold text-white">Vùng nguyên liệu:</strong>
                Tân Cương, La Bằng, Trại Cài - Thái Nguyên
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1440px] px-4 py-14 lg:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#4B5563]">
              Không gian di sản Trà Thái Nguyên
            </p>
            <h2 className="mt-1 font-sans text-2xl font-bold tracking-tight text-[#1F2937] sm:text-3xl">
              Bốn Phân khu Phẩm trà Chính
            </h2>
          </div>
          <button
            onClick={() => onNavigate('catalog')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1B4332] transition-opacity hover:opacity-80"
          >
            <span>Xem toàn bộ 28 sản phẩm OCOP</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {HERITAGE_ZONES.map((z) => (
            <article
              key={z.category}
              onClick={() => {
                onSelectCategory(z.category);
                onNavigate('catalog');
              }}
              className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-[#E5ECE6] bg-white shadow-2xs transition-all duration-200 hover:-translate-y-1 hover:shadow-md"
            >
              <div className="aspect-[16/10] overflow-hidden bg-[#1B4332]">
                <img
                  src={z.image}
                  onError={(e) => {
                    e.currentTarget.src = z.fallbackImage;
                  }}
                  alt={z.title}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              </div>
              <div className="flex flex-1 flex-col p-5">
                <span className="text-[11px] font-semibold tracking-[0.08em] text-[#4B5563]">
                  {z.kicker}
                </span>
                <h3 className="mt-1.5 font-sans text-lg font-semibold text-[#1B4332]">
                  {z.title}
                </h3>
                <p className="mt-1 text-xs font-medium text-[#4B5563]">{z.sub}</p>
                <p className="mt-3 flex-1 text-[13.5px] leading-relaxed text-[#4B5563]">{z.desc}</p>
                <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B4332]">
                  Khám phá phân khu <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
};
