import React, { useEffect, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Leaf, Lock, ShieldCheck, X } from 'lucide-react';
import type { AuthUser } from '../types';
import { loginApi, registerCustomerApi } from '../services/api';

interface CustomerAuthModalProps {
  open: boolean;
  reason: string;
  initialMode?: 'customer' | 'coop_admin';
  onClose: () => void;
  onSuccess: (token: string, user: AuthUser) => void;
}

export const CustomerAuthModal: React.FC<CustomerAuthModalProps> = ({
  open,
  reason,
  initialMode = 'customer',
  onClose,
  onSuccess,
}) => {
  const [portalMode, setPortalMode] = useState<'customer' | 'coop_admin'>(initialMode);
  const [tab, setTab] = useState<'login' | 'register'>('login');

  useEffect(() => {
    if (open) {
      setPortalMode(initialMode);
    }
  }, [open, initialMode]);

  // Form states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showAdminPw, setShowAdminPw] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const resetFields = () => {
    setEmail('');
    setPassword('');
    setError('');
  };

  const handleClose = () => {
    setPortalMode('customer');
    setTab('login');
    setError('');
    onClose();
  };

  const handleCustomerLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await loginApi(email, password);
      onSuccess(res.token, res.user);
      handleClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await loginApi(email, password);
      if (res.user.role !== 'coop_admin') {
        setError('Tài khoản này thuộc nhóm Khách hàng, không có quyền Quản trị Kho HTX.');
        return;
      }
      onSuccess(res.token, res.user);
      handleClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sai tài khoản hoặc mật khẩu quản trị.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await registerCustomerApi({
        full_name: fullName,
        email,
        password,
        phone,
        address,
      });
      onSuccess(res.token, res.user);
      handleClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng ký thất bại.');
    } finally {
      setLoading(false);
    }
  };

  // ==================== CHẾ ĐỘ 2: ĐĂNG NHẬP QUẢN TRỊ HỢP TÁC XÃ ====================
  if (portalMode === 'coop_admin') {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#080E18]/80 p-4 backdrop-blur-sm">
        <div className="relative w-full max-w-md rounded-2xl border border-[#233146] bg-[#141E2E] p-7 text-slate-100 shadow-2xl">
          <button
            onClick={handleClose}
            aria-label="Đóng"
            className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full border border-[#2A3B55] bg-white/5 text-slate-300 hover:bg-white/15 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="mb-4 flex justify-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 font-mono text-[10.5px] font-semibold tracking-wider text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              OCOPTEA OPERATIONS PORTAL
            </span>
          </div>

          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
            <Lock className="h-5 w-5" />
          </div>

          <h3 className="text-center font-serif text-xl font-bold text-white">
            Đăng nhập Quản trị Hợp tác xã
          </h3>
          <p className="mt-1.5 text-center text-xs leading-relaxed text-slate-400">
            Khu vực nội bộ quản trị 28 mẻ sao sấy FEFO, cảnh báo lô tồn &gt; 180 ngày và tương tác
            trực tiếp với Warehouse Agent.
          </p>

          <form onSubmit={handleAdminLogin} className="mt-5 space-y-3.5">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                Email quản trị HTX
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="htx@ocoptea.vn"
                className="w-full rounded-xl border border-[#233146] bg-[#0F1724] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#16C462]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-300">Mật khẩu</label>
              <div className="relative">
                <input
                  type={showAdminPw ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-[#233146] bg-[#0F1724] py-2.5 pr-10 pl-3.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#16C462]"
                />
                <button
                  type="button"
                  onClick={() => setShowAdminPw((v) => !v)}
                  className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  {showAdminPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-red-500/35 bg-red-500/15 px-3 py-2 text-xs text-red-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#16C462] py-2.5 text-sm font-bold text-[#052E16] transition-colors hover:bg-[#12A853] disabled:opacity-60"
            >
              {loading ? 'Đang xác thực...' : 'Đăng nhập Quản trị Kho FEFO →'}
            </button>
          </form>

          <button
            type="button"
            onClick={() => {
              setEmail('htx@ocoptea.vn');
              setPassword('admin123');
              setError('');
            }}
            className="mt-4 w-full rounded-xl border border-dashed border-[#2A3B55] bg-white/[0.03] px-3 py-2.5 text-xs text-slate-300 transition-colors hover:border-[#16C462] hover:text-white"
          >
            ⚡ Điền nhanh Chủ HTX: <code className="text-emerald-300">htx@ocoptea.vn</code> /{' '}
            <code className="text-emerald-300">admin123</code>
          </button>

          <div className="mt-4 border-t border-[#233146] pt-3 text-center">
            <button
              type="button"
              onClick={() => {
                setPortalMode('customer');
                resetFields();
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Quay lại Đăng nhập Khách hàng
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==================== CHẾ ĐỘ 1: TÀI KHOẢN KHÁCH HÀNG OCOPTEA ====================
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="relative w-full max-w-md rounded-2xl border border-[#E7E2D8] bg-white p-6 shadow-2xl">
        <button
          onClick={handleClose}
          aria-label="Đóng"
          className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full border border-[#E2DCD1] bg-[#FAF8F5] text-[#4A4740] hover:bg-[#1A1A1A] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-4 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#143625] text-[#C8963E]">
            <Leaf className="h-5 w-5" />
          </span>
          <div>
            <h3 className="font-serif text-lg font-bold text-[#1A1A1A]">
              Tài khoản Khách hàng OCOPTea
            </h3>
            <p className="text-xs text-[#6B665C]">
              {reason || 'Đăng nhập để đặt đơn hàng trừ kho FEFO và theo dõi vận chuyển.'}
            </p>
          </div>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-[#FAF8F5] p-1">
          <button
            type="button"
            onClick={() => {
              setTab('login');
              setError('');
            }}
            className={`rounded-lg py-2 text-xs font-bold ${
              tab === 'login' ? 'bg-white text-[#1A1A1A] shadow-2xs' : 'text-[#6B665C]'
            }`}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('register');
              setError('');
            }}
            className={`rounded-lg py-2 text-xs font-bold ${
              tab === 'register' ? 'bg-white text-[#1A1A1A] shadow-2xs' : 'text-[#6B665C]'
            }`}
          >
            Đăng ký mới
          </button>
        </div>

        {tab === 'login' ? (
          <form onSubmit={handleCustomerLogin} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#4A4740]">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="khachhang@ocoptea.vn"
                className="w-full rounded-xl border border-[#E2DCD1] bg-[#FAF8F5] px-3.5 py-2.5 text-sm outline-none focus:border-[#143625] focus:bg-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#4A4740]">Mật khẩu</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu..."
                className="w-full rounded-xl border border-[#E2DCD1] bg-[#FAF8F5] px-3.5 py-2.5 text-sm outline-none focus:border-[#143625] focus:bg-white"
              />
            </div>
            {error && (
              <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>
            )}
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#1A1A1A] py-2.5 text-sm font-bold text-white hover:bg-[#143625] disabled:opacity-60"
            >
              {loading ? 'Đang đăng nhập...' : 'Đăng nhập Khách hàng →'}
            </button>

            <div className="border-t border-dashed border-[#E2DCD1] pt-3">
              <button
                type="button"
                onClick={() => {
                  setEmail('khachhang@ocoptea.vn');
                  setPassword('123456');
                  setError('');
                }}
                className="flex w-full items-center justify-between rounded-xl border border-[#E2DCD1] bg-[#FAF8F5] px-3 py-2 text-xs hover:border-[#C8963E]"
              >
                <span className="font-semibold text-[#143625]">🛍️ Điền nhanh Khách hàng mẫu</span>
                <code className="text-[11px] text-[#6B665C]">khachhang@ocoptea.vn / 123456</code>
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="space-y-2.5">
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Họ và tên người nhận"
              className="w-full rounded-xl border border-[#E2DCD1] bg-[#FAF8F5] px-3.5 py-2 text-sm outline-none focus:border-[#143625]"
            />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email của bạn"
              className="w-full rounded-xl border border-[#E2DCD1] bg-[#FAF8F5] px-3.5 py-2 text-sm outline-none focus:border-[#143625]"
            />
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mật khẩu (tối thiểu 6 ký tự)"
              className="w-full rounded-xl border border-[#E2DCD1] bg-[#FAF8F5] px-3.5 py-2 text-sm outline-none focus:border-[#143625]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Số điện thoại"
                className="w-full rounded-xl border border-[#E2DCD1] bg-[#FAF8F5] px-3.5 py-2 text-sm outline-none focus:border-[#143625]"
              />
              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Địa chỉ giao hàng"
                className="w-full rounded-xl border border-[#E2DCD1] bg-[#FAF8F5] px-3.5 py-2 text-sm outline-none focus:border-[#143625]"
              />
            </div>
            {error && (
              <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>
            )}
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#143625] py-2.5 text-sm font-bold text-white hover:bg-[#1A1A1A]"
            >
              {loading ? 'Đang tạo tài khoản...' : 'Đăng ký & Đăng nhập ngay'}
            </button>
          </form>
        )}

        {/* Footer ngăn cách tinh tế + Liên kết chuyển sang Đăng nhập Quản trị HTX */}
        <div className="mt-4 border-t border-[#EAE5DC] pt-3.5 text-center">
          <button
            type="button"
            onClick={() => {
              setPortalMode('coop_admin');
              resetFields();
            }}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#E5D3B3] bg-[#FAF2E3]/70 px-3 py-2.5 text-xs font-bold text-[#143625] transition-colors hover:border-[#C8963E] hover:bg-[#FAF2E3]"
          >
            🔐 Đăng nhập với tư cách Quản trị HTX (Quản trị Kho FEFO) →
          </button>
        </div>
      </div>
    </div>
  );
};
