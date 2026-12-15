import { useEffect, useState } from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';
import type { ActiveTab, AuthUser, CartItem, ChatMessage, OrderRecord, TeaProduct } from './types';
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
import { AdminDashboard } from './components/AdminDashboard';
import {
  INITIAL_ASSISTANT_SUGGESTIONS,
  TeaAssistantPage,
} from './components/TeaAssistantPage';
import { CustomerAuthModal } from './components/AuthModals';
import { ProductDetailModal } from './components/ProductDetailModal';

function getOrCreateThreadId(): string {
  const existing = sessionStorage.getItem('ocoptea_thread_id');
  if (existing) return existing;
  const fresh = `ocoptea-session-${Math.random().toString(36).slice(2, 10)}`;
  sessionStorage.setItem('ocoptea_thread_id', fresh);
  return fresh;
}

function tabFromHash(hash: string): ActiveTab | null {
  const clean = hash.replace(/^#/, '').replace(/\/+$/, '') || '/';
  if (clean === '/tu-van-ai' || clean === '/assistant') return 'assistant';
  if (clean === '/danh-muc' || clean === '/catalog') return 'catalog';
  if (clean === '/gia-si' || clean === '/wholesale') return 'wholesale';
  if (clean === '/don-hang' || clean === '/my-orders') return 'my-orders';
  if (clean === '/' || clean === '') return 'home';
  return null;
}

function hashForTab(tab: ActiveTab): string {
  if (tab === 'assistant') return '#/tu-van-ai';
  if (tab === 'catalog') return '#/danh-muc';
  if (tab === 'wholesale') return '#/gia-si';
  if (tab === 'my-orders') return '#/don-hang';
  return '#/';
}

export default function App() {
  const [threadId] = useState<string>(() => getOrCreateThreadId());
  const [activeTab, setActiveTab] = useState<ActiveTab>(
    () => tabFromHash(window.location.hash) || 'home'
  );
  const [showCoopDashboard, setShowCoopDashboard] = useState(false);

  const [products, setProducts] = useState<TeaProduct[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedOcop, setSelectedOcop] = useState('ALL');

  const [token, setToken] = useState<string>(() => localStorage.getItem('ocoptea_token') || '');
  const [user, setUser] = useState<AuthUser | null>(null);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [myOrders, setMyOrders] = useState<OrderRecord[]>([]);

  // State hội thoại được giữ xuyên suốt khi chuyển tab qua lại giữa #/tu-van-ai và Danh mục
  const [assistantMessages, setAssistantMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      agent: 'sales_agent',
      content:
        'Xin kính chào Quý khách! Tôi là **Nghệ nhân Trà OCOP Thái Nguyên**.\n\nTôi sẵn sàng đồng hành giúp bạn chọn đúng dòng trà trong 28 đặc sản OCOP 3–5 sao Tân Cương, hướng dẫn bí quyết pha chuẩn `80°C–85°C` giữ trọn hương cốm non, báo giá sỉ ưu đãi bậc thang (`5kg -10%`, `10kg -15%`, `20kg -20%`) và hỗ trợ đặt trà giao tận nơi.',
      timestamp: 'Sẵn sàng',
      suggestions: INITIAL_ASSISTANT_SUGGESTIONS,
    },
  ]);
  const [assistantAgent, setAssistantAgent] = useState<'sales_agent' | 'warehouse_agent'>(
    'sales_agent'
  );
  const [lastOrderResult, setLastOrderResult] = useState<Record<string, unknown> | null>(null);

  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [detailProduct, setDetailProduct] = useState<TeaProduct | null>(null);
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

  // Đồng bộ Hash Routing (#/, #/danh-muc, #/gia-si, #/tu-van-ai, #/assistant, #/admin)
  useEffect(() => {
    const syncHash = () => {
      const h = window.location.hash;
      if (h === '#/admin') {
        if (user?.role === 'coop_admin') {
          setShowCoopDashboard(true);
        } else {
          setAuthModalMode('coop_admin');
          setAuthReason('Vui lòng đăng nhập tài khoản Quản trị HTX để mở Dashboard Kho FEFO (#/admin).');
          setAuthModalOpen(true);
        }
        return;
      }
      setShowCoopDashboard(false);
      const parsed = tabFromHash(h);
      if (parsed) {
        if (parsed === 'my-orders' && !token) {
          setActiveTab('home');
        } else {
          setActiveTab(parsed);
        }
      }
    };
    syncHash();
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, [user, token]);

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
    if (activeTab === 'my-orders') {
      setActiveTab('home');
      window.location.hash = '#/';
    }
  };

  const handleSelectTab = (tab: ActiveTab) => {
    setActiveTab(tab);
    const nextHash = hashForTab(tab);
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    if (tab === 'my-orders' && token) loadCustomerOrders(token);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Khi bấm "Hỏi AI" ở Danh mục / Báo giá -> chuyển thẳng sang trang con #/tu-van-ai kèm ngữ cảnh
  const handleAskAgent = (prompt: string) => {
    setPendingPrompt(prompt);
    handleSelectTab('assistant');
  };

  const handleInspectProduct = (productId: string) => {
    const found = products.find((p) => p.id.toUpperCase() === productId.toUpperCase());
    if (found) {
      setDetailProduct(found);
    } else {
      handleSelectTab('catalog');
    }
  };

  const handleRequireLogin = (reason: string) => {
    setAuthModalMode('customer');
    setAuthReason(reason);
    setAuthModalOpen(true);
  };

  // CHỈ HIỂN THỊ TRUNG TÂM ĐIỀU HÀNH HTX (#/admin) KHI ĐÃ ĐĂNG NHẬP QUYỀN QUẢN TRỊ HTX
  if (showCoopDashboard && user?.role === 'coop_admin') {
    return (
      <AdminDashboard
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
    <div className="min-h-screen bg-[#F6F7F2] font-sans text-[#18261E]">
      <Navbar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        selectedOcop={selectedOcop}
        onSelectOcop={setSelectedOcop}
        user={user}
        cartCount={cart.length}
        onOpenOrderAction={() => handleSelectTab('assistant')}
        onOpenCustomerAuth={() => handleRequireLogin('')}
        onLogout={handleLogout}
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

        {activeTab === 'assistant' && (
          <TeaAssistantPage
            threadId={threadId}
            token={token}
            user={user}
            cart={cart}
            products={products}
            messages={assistantMessages}
            activeAgent={assistantAgent}
            lastOrderResult={lastOrderResult}
            pendingPrompt={pendingPrompt}
            onConsumePendingPrompt={() => setPendingPrompt(null)}
            onMessagesChange={setAssistantMessages}
            onActiveAgentChange={setAssistantAgent}
            onLastOrderResultChange={setLastOrderResult}
            onInspectProduct={handleInspectProduct}
            onCartUpdate={setCart}
            onOrderCompleted={() => {
              loadProducts();
              if (token) loadCustomerOrders(token);
            }}
            onRequireLogin={handleRequireLogin}
          />
        )}

        {activeTab === 'my-orders' && user && (
          <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
            <div className="mb-6 flex items-end justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#4B5563]">
                  Tài khoản khách hàng • {user.full_name}
                </p>
                <h2 className="mt-1 font-sans text-2xl font-bold text-[#1F2937] sm:text-3xl">
                  Lịch sử Đơn hàng của tôi
                </h2>
              </div>
              <button
                onClick={() => loadCustomerOrders(token)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2DCD1] bg-white px-3.5 py-2 text-xs font-semibold text-[#1B4332]"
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
                      <th className="px-3 py-2.5">Sản phẩm đã đặt</th>
                      <th className="px-3 py-2.5">Chiết khấu</th>
                      <th className="px-3 py-2.5">Tổng thanh toán</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0ECE4]">
                    {myOrders.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-[#7A7469]">
                          <p>Bạn chưa có đơn hàng nào.</p>
                          <button
                            type="button"
                            onClick={() => handleSelectTab('assistant')}
                            className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#1B4332] px-4 py-2 text-xs font-bold text-white hover:bg-[#143625]"
                          >
                            <Sparkles className="h-3.5 w-3.5 text-[#F5D693]" />
                            Trò chuyện cùng Trợ lý Trà AI để đặt hàng →
                          </button>
                        </td>
                      </tr>
                    ) : (
                      myOrders.map((o) => (
                        <tr key={o.order_id} className="hover:bg-[#FAF8F5]/70">
                          <td className="px-3 py-2.5 font-mono font-bold text-[#1B4332]">
                            {o.order_id}
                          </td>
                          <td className="px-3 py-2.5 text-[#5A554B]">{o.created_at}</td>
                          <td className="px-3 py-2.5 text-[#3F3C36]">{o.delivery_address}</td>
                          <td className="px-3 py-2.5">
                            {o.items.map((it) => (
                              <div key={it.item_id}>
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
                          <td className="px-3 py-2.5 font-bold text-[#1B4332]">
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

      {activeTab !== 'assistant' && (
        <footer className="mt-12 border-t border-[#E7E2D8] bg-white">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-7 text-xs text-[#6B665C] lg:px-8">
            <div>
              <strong className="font-sans text-sm font-semibold text-[#1B4332]">
                Chè OCOP Thái Nguyên — OCOPTea
              </strong>
              <p className="mt-1 text-[#4B5563]">
                Đặc sản Chè Tân Cương chuẩn OCOP 3–5 sao • Tư vấn thưởng trà &amp; quà biếu cùng Nghệ nhân Trà
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleSelectTab('assistant')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE4DD] bg-[#F7FAF7] px-3 py-1.5 font-medium text-[#1B4332] hover:border-[#1B4332]"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#1B4332]" />
                Trợ lý Trà AI
              </button>
            </div>
          </div>
        </footer>
      )}

      <ProductDetailModal
        product={detailProduct}
        onClose={() => setDetailProduct(null)}
        onAskPrice={(p) => handleAskAgent(`Báo giá sỉ 10 ${p.unit} ${p.name} (${p.id})`)}
        onOrderNow={(p) => {
          if (!user) {
            handleRequireLogin(`Vui lòng đăng nhập tài khoản Khách hàng để đặt mua ${p.name}.`);
            return;
          }
          handleAskAgent(`Tôi muốn đặt mua 2 ${p.unit} ${p.name} (${p.id})`);
        }}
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
