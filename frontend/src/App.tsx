import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { ActiveTab, AuthUser, CartItem, OrderRecord, TeaProduct } from './types';
import {
  fetchAuthMe,
  fetchMyOrders,
  fetchProducts,
  fetchRuntimeHealth,
  formatVnd,
  logoutApi,
} from './services/api';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { ProductCatalog } from './components/ProductCatalog';
import { WholesalePolicySection } from './components/WholesalePolicySection';
import { WarehouseDashboard } from './components/WarehouseDashboard';
import { MultiAgentChatWidget } from './components/MultiAgentChatWidget';
import { CustomerAuthModal } from './components/AuthModals';

function getOrCreateThreadId(): string {
  const existing = sessionStorage.getItem('ocoptea_thread_id');
  if (existing) return existing;
  const fresh = `ocoptea-session-${Math.random().toString(36).slice(2, 10)}`;
  sessionStorage.setItem('ocoptea_thread_id', fresh);
  return fresh;
}

export default function App() {
  const [threadId] = useState<string>(() => getOrCreateThreadId());
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [showCoopDashboard, setShowCoopDashboard] = useState(false);

  const [products, setProducts] = useState<TeaProduct[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedOcop, setSelectedOcop] = useState('ALL');

  const [token, setToken] = useState<string>(() => localStorage.getItem('ocoptea_token') || '');
  const [user, setUser] = useState<AuthUser | null>(null);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [myOrders, setMyOrders] = useState<OrderRecord[]>([]);

  const [chatOpen, setChatOpen] = useState(false);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'customer' | 'coop_admin'>('customer');
  const [authReason, setAuthReason] = useState('');

  const loadProducts = async () => {
    try {
      const list = await fetchProducts();
      setProducts(list);
    } catch (e) {
      console.error(e);
    }
  };

  const loadCustomerOrders = async (tok: string) => {
    if (!tok) return;
    try {
      const list = await fetchMyOrders(tok);
      setMyOrders(list);
    } catch {
      setMyOrders([]);
    }
  };

  useEffect(() => {
    fetchRuntimeHealth().finally(() => {
      loadProducts();
    });
  }, []);

  // Hỗ trợ Hash Route `#/admin` chuẩn Dual-Runtime giống Smart Museum
  useEffect(() => {
    const syncHash = () => {
      if (window.location.hash === '#/admin') {
        if (user?.role === 'coop_admin') {
          setShowCoopDashboard(true);
        } else {
          setAuthModalMode('coop_admin');
          setAuthReason('Vui lòng đăng nhập tài khoản Quản trị HTX để mở Dashboard Kho FEFO (#/admin).');
          setAuthModalOpen(true);
        }
      }
    };
    syncHash();
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, [user]);

  useEffect(() => {
    if (!token) {
      setUser(null);
      setShowCoopDashboard(false);
      return;
    }
    fetchAuthMe(token).then((u) => {
      if (u) {
        setUser(u);
        if (u.role === 'coop_admin') {
          setShowCoopDashboard(true);
        } else {
          loadCustomerOrders(token);
        }
      } else {
        setToken('');
        localStorage.removeItem('ocoptea_token');
        setUser(null);
        setShowCoopDashboard(false);
      }
    });
  }, [token]);

  const handleAuthSuccess = (newToken: string, newUser: AuthUser) => {
    setToken(newToken);
    setUser(newUser);
    localStorage.setItem('ocoptea_token', newToken);
    if (newUser.role === 'coop_admin') {
      // Tự động điều hướng ngay vào Dashboard Quản trị Kho FEFO (#/admin)
      setShowCoopDashboard(true);
      if (window.location.hash !== '#/admin') window.location.hash = '#/admin';
      window.scrollTo({ top: 0 });
    } else {
      setShowCoopDashboard(false);
      if (window.location.hash === '#/admin') window.location.hash = '#/';
      loadCustomerOrders(newToken);
    }
  };

  const handleLogout = async () => {
    await logoutApi(token);
    setToken('');
    setUser(null);
    setMyOrders([]);
    setShowCoopDashboard(false);
    localStorage.removeItem('ocoptea_token');
    if (activeTab === 'my-orders') setActiveTab('home');
  };

  const handleAskAgent = (prompt: string) => {
    setPendingPrompt(prompt);
    setChatOpen(true);
  };

  const handleRequireLogin = (reason: string) => {
    setAuthModalMode('customer');
    setAuthReason(reason);
    setAuthModalOpen(true);
  };

  const handleSelectTab = (tab: ActiveTab) => {
    setActiveTab(tab);
    if (tab === 'my-orders' && token) loadCustomerOrders(token);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // CHỈ HIỂN THỊ DASHBOARD QUẢN TRỊ KHO FEFO KHI ĐÃ ĐĂNG NHẬP QUYỀN QUẢN TRỊ HTX
  if (showCoopDashboard && user?.role === 'coop_admin') {
    return (
      <WarehouseDashboard
        user={user}
        token={token}
        onBackToCustomerPortal={() => {
          setShowCoopDashboard(false);
          if (window.location.hash === '#/admin') window.location.hash = '#/';
          window.scrollTo({ top: 0 });
        }}
        onLogout={handleLogout}
        onDatabaseChanged={loadProducts}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1A1A1A]">
      <Navbar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        selectedOcop={selectedOcop}
        onSelectOcop={setSelectedOcop}
        user={user}
        cartCount={cart.length}
        onOpenOrderAction={() => setChatOpen(true)}
        onOpenCustomerAuth={() => handleRequireLogin('')}
        onLogout={handleLogout}
        onOpenCoopDashboard={() => {
          setShowCoopDashboard(true);
          window.location.hash = '#/admin';
        }}
      />

      <main>
        {activeTab === 'home' && (
          <>
            <HeroSection
              onNavigate={handleSelectTab}
              onSelectCategory={(cat) => setSelectedCategory(cat)}
            />
            <ProductCatalog
              products={products}
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              selectedOcop={selectedOcop}
              onSelectOcop={setSelectedOcop}
              user={user}
              onAskAgent={handleAskAgent}
              onRequireLogin={handleRequireLogin}
              compact
              onViewAll={() => handleSelectTab('catalog')}
            />
            <div className="border-t border-[#E7E2D8] bg-white/60">
              <WholesalePolicySection products={products} onAskAgent={handleAskAgent} />
            </div>
          </>
        )}

        {activeTab === 'catalog' && (
          <ProductCatalog
            products={products}
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            selectedOcop={selectedOcop}
            onSelectOcop={setSelectedOcop}
            user={user}
            onAskAgent={handleAskAgent}
            onRequireLogin={handleRequireLogin}
          />
        )}

        {activeTab === 'wholesale' && (
          <WholesalePolicySection products={products} onAskAgent={handleAskAgent} />
        )}

        {activeTab === 'my-orders' && user && (
          <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
            <div className="mb-6 flex items-end justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#C8963E]">
                  TÀI KHOẢN KHÁCH HÀNG • {user.full_name}
                </p>
                <h2 className="mt-1 font-serif text-3xl font-bold text-[#1A1A1A]">
                  Lịch sử Đơn hàng của tôi (FEFO ACID)
                </h2>
              </div>
              <button
                onClick={() => loadCustomerOrders(token)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2DCD1] bg-white px-3.5 py-2 text-xs font-semibold text-[#143625]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Làm mới
              </button>
            </div>

            <div className="overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white p-5 shadow-2xs">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-[#FAF8F5] text-[11px] uppercase text-[#6B665C]">
                    <tr>
                      <th className="px-3 py-2.5">Mã Đơn</th>
                      <th className="px-3 py-2.5">Thời gian</th>
                      <th className="px-3 py-2.5">Địa chỉ nhận hàng</th>
                      <th className="px-3 py-2.5">Sản phẩm &amp; Lô FEFO đã xuất</th>
                      <th className="px-3 py-2.5">Chiết khấu</th>
                      <th className="px-3 py-2.5">Tổng thanh toán</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0ECE4]">
                    {myOrders.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-[#7A7469]">
                          Bạn chưa có đơn hàng nào. Hãy bấm nút{' '}
                          <strong>Tư vấn Trà &amp; Chốt đơn AI ✨</strong> ở góc dưới phải để đặt
                          thử!
                        </td>
                      </tr>
                    ) : (
                      myOrders.map((o) => (
                        <tr key={o.order_id} className="hover:bg-[#FAF8F5]/70">
                          <td className="px-3 py-2.5 font-mono font-bold text-[#143625]">
                            {o.order_id}
                          </td>
                          <td className="px-3 py-2.5 text-[#5A554B]">{o.created_at}</td>
                          <td className="px-3 py-2.5 text-[#3F3C36]">{o.delivery_address}</td>
                          <td className="px-3 py-2.5">
                            {o.items.map((it) => (
                              <div key={it.item_id}>
                                <code className="text-[#143625]">{it.batch_id}</code> —{' '}
                                {it.product_name} (
                                <strong>
                                  {it.quantity} {it.unit}
                                </strong>
                                )
                              </div>
                            ))}
                          </td>
                          <td className="px-3 py-2.5 text-[#9A6B27]">
                            {Math.round(o.discount_rate * 100)}% (-{formatVnd(o.discount_amount)})
                          </td>
                          <td className="px-3 py-2.5 font-bold text-[#143625]">
                            {formatVnd(o.final_amount)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="mt-12 border-t border-[#E7E2D8] bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-7 text-xs text-[#6B665C] sm:px-6 lg:px-8">
          <div>
            <strong className="font-serif text-sm text-[#143625]">
              Chè OCOP Thái Nguyên — OCOPTea AI
            </strong>
            <p className="mt-1">
              Đồ án Tốt nghiệp ICTU • Hệ thống Đa tác tử Tư vấn Thương mại &amp; Kho vận FEFO ACID
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href="/docs"
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border border-[#E2DCD1] bg-[#FAF8F5] px-3 py-1.5 font-semibold text-[#143625] hover:border-[#C8963E]"
            >
              📘 Swagger API
            </a>
          </div>
        </div>
      </footer>

      <MultiAgentChatWidget
        isOpen={chatOpen}
        onToggleOpen={setChatOpen}
        pendingPrompt={pendingPrompt}
        onConsumePendingPrompt={() => setPendingPrompt(null)}
        threadId={threadId}
        token={token}
        user={user}
        cart={cart}
        onCartUpdate={setCart}
        onOrderCompleted={() => {
          loadProducts();
          if (token) loadCustomerOrders(token);
        }}
        onRequireLogin={handleRequireLogin}
      />

      <CustomerAuthModal
        open={authModalOpen}
        reason={authReason}
        initialMode={authModalMode}
        onClose={() => {
          setAuthModalOpen(false);
          if (window.location.hash === '#/admin' && user?.role !== 'coop_admin') {
            window.location.hash = '#/';
          }
        }}
        onSuccess={handleAuthSuccess}
      />
    </div>
  );
}
