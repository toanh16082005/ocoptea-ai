import React, { useState } from 'react';
import { Leaf, ShoppingCart, Menu, X, LogOut, User as UserIcon } from 'lucide-react';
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
  onOpenCoopDashboard?: () => void;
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
  onOpenCoopDashboard,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: { id: ActiveTab; label: string }[] = [
    { id: 'home', label: 'Trang chủ' },
    { id: 'catalog', label: 'Danh mục Trà OCOP' },
    { id: 'wholesale', label: 'Chính sách Giá sỉ' },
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
    <header className="sticky top-0 z-40 border-b border-[#E7E2D8] bg-[#FAF8F5]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <button
          onClick={() => onSelectTab('home')}
          className="flex items-center gap-3 text-left transition-opacity hover:opacity-90"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#143625] text-[#C8963E] shadow-sm">
            <Leaf className="h-5 w-5" />
          </span>
          <span>
            <span className="block font-serif text-[17px] font-bold leading-tight text-[#1A1A1A]">
              Chè OCOP Thái Nguyên
            </span>
            <span className="mt-0.5 block text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[#6B665C]">
              Hệ thống Đa tác tử Thương mại &amp; Kho vận
            </span>
          </span>
        </button>

        <nav className="hidden items-center gap-7 lg:flex" aria-label="Điều hướng chính">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`relative py-2 text-[14px] transition-colors ${isActive
                  ? 'font-semibold text-[#143625]'
                  : 'font-medium text-[#4A4740] hover:text-[#143625]'
                  }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute right-0 bottom-0 left-0 h-[2.5px] rounded-full bg-[#C8963E]" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2.5 lg:flex">
          <div
            className="flex items-center rounded-lg border border-[#E2DCD1] bg-white p-0.5 shadow-2xs"
            title="Lọc nhanh theo chuẩn sao OCOP"
          >
            {OCOP_FILTERS.map((f) => {
              const active = selectedOcop === f.value;
              return (
                <button
                  key={f.value}
                  onClick={() => handleOcopClick(f.value)}
                  className={`rounded-md px-2.5 py-1 text-xs font-bold transition-all ${active
                    ? 'bg-[#143625] text-[#F5D693] shadow-2xs'
                    : 'text-[#5A554B] hover:bg-[#FAF8F5] hover:text-[#143625]'
                    }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          {user ? (
            <div className="flex items-center gap-2 rounded-full border border-[#E2DCD1] bg-white py-1 pr-2.5 pl-1.5 text-xs">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#143625] text-[10px] font-bold text-white">
                {user.full_name.slice(0, 1).toUpperCase()}
              </span>
              <span className="max-w-[115px] truncate font-semibold text-[#1A1A1A]">
                {user.full_name}
              </span>
              {user.role === 'coop_admin' && onOpenCoopDashboard && (
                <button
                  onClick={onOpenCoopDashboard}
                  className="rounded-full bg-[#143625] px-2 py-0.5 text-[10.5px] font-bold text-[#F5D693] hover:opacity-90"
                  title="Quay lại Dashboard Quản trị Kho FEFO"
                >
                  Kho HTX
                </button>
              )}
              <button
                onClick={onLogout}
                className="ml-0.5 text-[#9B2C2C] hover:opacity-75"
                title="Đăng xuất"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              onClick={onOpenCustomerAuth}
              className="flex items-center gap-1.5 rounded-lg border border-[#E2DCD1] bg-white px-3 py-2 text-xs font-semibold text-[#1A1A1A] transition-colors hover:border-[#143625]"
            >
              <UserIcon className="h-3.5 w-3.5 text-[#C8963E]" />
              Đăng nhập
            </button>
          )}

          <button
            onClick={onOpenOrderAction}
            className="relative inline-flex items-center gap-2 rounded-xl bg-[#1A1A1A] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-all hover:bg-[#143625]"
          >
            <ShoppingCart className="h-3.5 w-3.5 text-[#C8963E]" />
            <span>Đặt hàng / Báo giá sỉ</span>
            {cartCount > 0 && (
              <span className="ml-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#C8963E] px-1 text-[10px] font-bold text-[#1A1A1A]">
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
                className={`rounded-lg px-3 py-2.5 text-left text-sm font-semibold ${activeTab === item.id
                  ? 'bg-[#143625] text-white'
                  : 'text-[#1A1A1A] hover:bg-white'
                  }`}
              >
                {item.label}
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
                className={`rounded-lg border px-3 py-1.5 text-xs font-bold ${selectedOcop === f.value
                  ? 'border-[#143625] bg-[#143625] text-[#F5D693]'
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
