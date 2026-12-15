import React, { useState } from 'react';
import { Leaf, ShoppingCart, Menu, X, LogOut, User as UserIcon, Sparkles } from 'lucide-react';
import type { ActiveTab, AuthUser } from '../types';

interface NavbarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  selectedOcop: string;
  onSelectOcop: (rating: string) => void;
  user: AuthUser | null;
  cartCount: number;
  onOpenOrderAction: () => void;
  onOpenCustomerAuth: () => void;
  onLogout: () => void;
}

const OCOP_FILTERS = [
  { label: '3★', value: '3 sao' },
  { label: '4★', value: '4 sao' },
  { label: '5★', value: '5 sao' },
];

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onSelectTab,
  selectedOcop,
  onSelectOcop,
  user,
  cartCount,
  onOpenOrderAction,
  onOpenCustomerAuth,
  onLogout,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: { id: ActiveTab; label: string; highlight?: boolean }[] = [
    { id: 'home', label: 'Trang chủ' },
    { id: 'catalog', label: 'Danh mục Trà OCOP' },
    { id: 'wholesale', label: 'Chính sách Giá sỉ' },
    { id: 'assistant', label: 'Trợ lý Trà AI', highlight: true },
  ];

  if (user) {
    navItems.push({ id: 'my-orders', label: 'Đơn của tôi' });
  }

  const handleOcopClick = (val: string) => {
    const next = selectedOcop === val ? 'ALL' : val;
    onSelectOcop(next);
    if (activeTab !== 'catalog') {
      onSelectTab('catalog');
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#E2E8DF] bg-[#F6F7F2]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-[1440px] items-center justify-between gap-3 px-4 lg:px-8">
        {/* Logo thương hiệu: font-serif sang trọng, căn giữa thoáng trong h-16 */}
        <button
          onClick={() => onSelectTab('home')}
          className="flex shrink-0 items-center gap-3 text-left transition-opacity hover:opacity-90"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#1B4332] to-[#2D6A4F] text-white shadow-xs">
            <Leaf className="h-5 w-5" />
          </span>
          <span className="flex flex-col justify-center gap-1 whitespace-nowrap">
            <span className="font-serif text-[17px] font-bold leading-none text-[#18261E]">
              Chè OCOP Thái Nguyên
            </span>
            <span className="hidden text-[10px] font-medium uppercase leading-none tracking-wider text-[#526358] xl:block">
              ĐẶC SẢN TRÀ TÂN CƯƠNG • CHUẨN OCOP 3–5 SAO
            </span>
          </span>
        </button>

        {/* Menu điều hướng chính — 1 hàng duy nhất, không xuống dòng */}
        <nav
          className="hidden items-center gap-4 lg:flex xl:gap-6"
          aria-label="Điều hướng chính"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            if (item.highlight) {
              return (
                <button
                  key={item.id}
                  onClick={() => onSelectTab(item.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13.5px] font-medium transition-all ${
                    isActive
                      ? 'bg-[#1B4332] text-white shadow-xs'
                      : 'border border-[#1B4332]/25 bg-[#F2F8F4] text-[#1B4332] hover:border-[#1B4332] hover:bg-[#1B4332] hover:text-white'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            }
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`relative shrink-0 whitespace-nowrap py-2 text-[13.5px] transition-colors ${
                  isActive
                    ? 'font-semibold text-[#1B4332]'
                    : 'font-medium text-[#526358] hover:text-[#1B4332]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute right-0 bottom-0 left-0 h-[2px] rounded-full bg-[#1B4332]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Cụm hành động phải */}
        <div className="hidden shrink-0 items-center gap-2 lg:flex">
          <div
            className="hidden items-center rounded-lg border border-[#E2E8DF] bg-white p-0.5 shadow-2xs xl:flex"
            title="Lọc nhanh theo chuẩn sao OCOP"
          >
            {OCOP_FILTERS.map((f) => {
              const active = selectedOcop === f.value;
              return (
                <button
                  key={f.value}
                  onClick={() => handleOcopClick(f.value)}
                  className={`whitespace-nowrap rounded-md px-2 py-1 text-[11.5px] font-semibold transition-all ${
                    active
                      ? 'border border-[#FDE68A] bg-[#FEF9EC] text-[#92400E] shadow-2xs'
                      : 'text-[#526358] hover:bg-[#F6F7F2] hover:text-[#1B4332]'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          {user ? (
            <div className="flex shrink-0 items-center gap-1.5 rounded-full border border-[#E2DCD1] bg-white py-1 pr-2.5 pl-1.5 text-xs">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1B4332] text-[10px] font-bold text-white">
                {user.full_name.slice(0, 1).toUpperCase()}
              </span>
              <span className="max-w-[96px] truncate whitespace-nowrap font-semibold text-[#1A1A1A]">
                {user.full_name}
              </span>
              <button
                onClick={onLogout}
                className="ml-0.5 shrink-0 text-[#9B2C2C] hover:opacity-75"
                title="Đăng xuất"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              onClick={onOpenCustomerAuth}
              className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#DCE4DD] bg-white px-3 py-2 text-xs font-medium text-[#1F2937] transition-colors hover:border-[#1B4332] hover:text-[#1B4332]"
            >
              <UserIcon className="h-3.5 w-3.5 text-[#1B4332]" />
              <span>Đăng nhập</span>
            </button>
          )}

          <button
            onClick={onOpenOrderAction}
            className="relative inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#1B4332] to-[#2D6A4F] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-all hover:brightness-105"
          >
            <ShoppingCart className="h-3.5 w-3.5 shrink-0 text-white" />
            <span>Đặt hàng / Báo giá sỉ</span>
            {cartCount > 0 && (
              <span className="ml-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-white px-1 text-[10px] font-bold text-[#1B4332]">
                {cartCount}
              </span>
            )}
          </button>
        </div>

        <button
          onClick={() => setMobileOpen((v) => !v)}
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#E2DCD1] bg-white text-[#1A1A1A] lg:hidden"
          aria-label="Mở menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-[#E7E2D8] bg-[#FAF8F5] px-4 py-4 lg:hidden">
          <div className="flex flex-col gap-1.5">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  onSelectTab(item.id);
                  setMobileOpen(false);
                }}
                className={`flex items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-semibold ${
                  activeTab === item.id
                    ? 'bg-[#1B4332] text-white'
                    : item.highlight
                    ? 'border border-[#D97706]/40 bg-[#FAF2E3] text-[#1B4332]'
                    : 'text-[#1A1A1A] hover:bg-white'
                }`}
              >
                {item.highlight && <Sparkles className="h-4 w-4 text-[#D97706]" />}
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E7E2D8] pt-3">
            {OCOP_FILTERS.map((f) => (
              <button
                key={f.value}
                onClick={() => {
                  handleOcopClick(f.value);
                  setMobileOpen(false);
                }}
                className={`rounded-lg border px-3 py-1.5 text-xs font-bold ${
                  selectedOcop === f.value
                    ? 'border-[#1B4332] bg-[#1B4332] text-[#F5D693]'
                    : 'border-[#E2DCD1] bg-white text-[#1A1A1A]'
                }`}
              >
                OCOP {f.label}
              </button>
            ))}
          </div>

          <div className="mt-3 flex gap-2">
            {user ? (
              <button
                onClick={() => {
                  onLogout();
                  setMobileOpen(false);
                }}
                className="flex-1 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-700"
              >
                Đăng xuất ({user.full_name})
              </button>
            ) : (
              <button
                onClick={() => {
                  onOpenCustomerAuth();
                  setMobileOpen(false);
                }}
                className="flex-1 rounded-xl border border-[#E2DCD1] bg-white px-3 py-2.5 text-xs font-semibold text-[#1A1A1A]"
              >
                Đăng nhập Khách hàng
              </button>
            )}
            <button
              onClick={() => {
                onOpenOrderAction();
                setMobileOpen(false);
              }}
              className="flex-1 rounded-xl bg-[#1A1A1A] px-3 py-2.5 text-xs font-semibold text-white"
            >
              🛒 Đặt hàng / Báo giá
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
