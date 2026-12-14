import ServiceRedirect from "@/components/bruno/ServicePromoBubble";
import AppErrorBoundary from "@/components/AppErrorBoundary";
import React, { Suspense, useEffect } from "react";
import axios from "axios";
import { lazyPage } from "@/lib/lazyPage";
import BrunoLoader from "@/components/bruno/BrunoLoader";
import { BrowserRouter, MemoryRouter, Routes, Route, useLocation, useNavigate, useNavigationType, Navigate, useParams } from "react-router-dom";
import { ThemeProvider, useTheme } from "@/contexts/ThemeProvider";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import RequireUsername from "@/components/auth/RequireUsername";
import { LanguageProvider, LanguageRemount, applyNativeDeviceLanguage } from "@/contexts/LanguageContext";
import LanguageProfileSync from "@/components/i18n/LanguageProfileSync";
import { NotificationProvider } from "@/contexts/NotificationContext";
import { TourProvider, TourOverlay } from "@/components/WelcomeTour";
import { NavScrollProvider } from "@/contexts/NavScrollContext";
import { Toaster } from "sonner";
import { BrunoCameraProvider } from "@/contexts/BrunoCameraContext";
import RealtimeNotificationProvider from "@/contexts/RealtimeNotificationContext";
import StoryActivityProvider from "@/contexts/StoryActivityContext";
import { I18nProvider } from "@/contexts/I18nContext";
import NativeBootstrap from "@/native/NativeBootstrap";
import { KeyboardViewportManager } from "@/hooks/useVisualViewportHeight";
import CardReminderBanner from "@/components/CardReminderBanner";

// Components
import FloatingBubbles from "@/components/FloatingBubbles";
import FloatingChatBubble from "@/components/FloatingChatBubble";
import ShareSheetHost from "@/components/bruno/ShareSheetHost";
import SheetDragGestures from "@/components/SheetDragGestures";
import CallOrchestrator from "@/components/CallOrchestrator";
import AlgorithmSheet from "@/components/discover/AlgorithmSheet";

// Remount chat + call orchestration whenever the signed-in account changes so no state leaks between accounts.
// Enlaces compartidos /reels/<id> → el mismo reel por ?id= (sin activar el modo de video largo)
const ReelDeepLink = () => { const { reelId } = useParams(); return <Navigate to={`/reels?id=${encodeURIComponent(reelId)}`} replace />; };

const AccountScoped = () => {
  const { user } = useAuth();
  return (
    <React.Fragment key={user?.id || "anon"}>
      <FloatingChatBubble />
      <ShareSheetHost />
      <CallOrchestrator />
      <AlgorithmSheet />
      <AccentSync />
      <ReferralClaim />
    </React.Fragment>
  );
};
import PWAInstallPrompt from "@/components/bruno/PWAInstallPrompt";
import PictureInPicture from "@/components/PictureInPicture";
import CameraFloatingButton from "@/components/CameraFloatingButton";
import ProtectedRoute from "@/components/ProtectedRoute";
import MobileBottomNav from "@/components/MobileBottomNav";
import UploadChip from "@/components/bruno/UploadChip";
import FloatingBackButton from "@/components/FloatingBackButton";

// Pages
const LandingPage = lazyPage(() => import("@/pages/LandingPage"));
import LoginPage from "@/pages/LoginPage";
const RegisterPage = lazyPage(() => import("@/pages/RegisterPage"));
const SsoAuthorizePage = lazyPage(() => import("@/pages/SsoAuthorizePage"));
import AuthCallback from "@/pages/AuthCallback";
import AccountDeletedPage from "@/pages/AccountDeletedPage";
const Dashboard = lazyPage(() => import("@/pages/Dashboard"));
const CardBuilderPage = lazyPage(() => import("@/pages/CardBuilderPage"));
const ServiceOrderPage = lazyPage(() => import("@/pages/service/ServiceOrderPage"));
const ServicePaymentReturnPage = lazyPage(() => import("@/pages/service/ServicePaymentReturnPage"));
const PlanPaymentReturnPage = lazyPage(() => import("@/pages/service/PlanPaymentReturnPage"));
const PlanFormPage = lazyPage(() => import("@/pages/service/PlanFormPage"));
const ServiceReviewPage = lazyPage(() => import("@/pages/service/ServiceReviewPage"));
const AdminOrdersPage = lazyPage(() => import("@/pages/service/AdminOrdersPage"));
const AdminOrderDetailPage = lazyPage(() => import("@/pages/service/AdminOrderDetailPage"));
const AdvisorsPage = lazyPage(() => import("@/pages/packages/AdvisorsPage"));
const MyEventsPage = lazyPage(() => import("@/pages/events/MyEventsPage"));
const EventManagePage = lazyPage(() => import("@/pages/events/EventManagePage"));
const EventPublicPage = lazyPage(() => import("@/pages/events/EventPublicPage"));
const InvitationPage = lazyPage(() => import("@/pages/events/InvitationPage"));
const EventPayReturnPage = lazyPage(() => import("@/pages/events/EventPayReturnPage"));
const CommerceAdminPage = lazyPage(() => import("@/pages/admin/CommerceAdminPage"));
const PackageEditorPage = lazyPage(() => import("@/pages/packages/PackageEditorPage"));
const PackageClaimPage = lazyPage(() => import("@/pages/packages/PackageClaimPage"));
const PackagePaymentReturnPage = lazyPage(() => import("@/pages/packages/PackagePaymentReturnPage"));
const ViewCardPage = lazyPage(() => import("@/pages/ViewCardPage"));
const CardInvitesPage = lazyPage(() => import("@/pages/CardInvitesPage"));
const EventPublishPage = lazyPage(() => import("@/pages/EventPublishPage"));
const QRCodePage = lazyPage(() => import("@/pages/QRCodePage"));
const SubcardValidatePage = lazyPage(() => import("@/pages/SubcardValidatePage"));
const MySubcardsPage = lazyPage(() => import("@/pages/MySubcardsPage"));
const CardTransferPage = lazyPage(() => import("@/pages/CardTransferPage"));
const TransferReceivePage = lazyPage(() => import("@/pages/TransferReceivePage"));
const ReceiveCardPage = lazyPage(() => import("@/pages/ReceiveCardPage"));
const InboxSendPage = lazyPage(() => import("@/pages/InboxSendPage"));
const ReceivedCardsPage = lazyPage(() => import("@/pages/ReceivedCardsPage"));
const OctoWalletPage = lazyPage(() => import("@/pages/OctoWalletPage"));
const OctoCoinsPage = lazyPage(() => import("@/pages/OctoCoinsPage"));
const OctoTermsPage = lazyPage(() => import("@/pages/OctoTermsPage"));
const AdminOctoPage = lazyPage(() => import("@/pages/AdminOctoPage"));
const MyGiftsPage = lazyPage(() => import("@/pages/MyGiftsPage"));
const RankingPage = lazyPage(() => import("@/pages/RankingPage"));
const ActivateNFCPage = lazyPage(() => import("@/pages/ActivateNFCPage"));
const NFCWritePage = lazyPage(() => import("@/pages/NFCWritePage"));
const NFCRedirectPage = lazyPage(() => import("@/pages/NFCRedirectPage"));
const NFCManagerPage = lazyPage(() => import("@/pages/NFCManagerPage"));
const PiupManagerPage = lazyPage(() => import("@/pages/PiupManagerPage"));
const ContactPage = lazyPage(() => import("@/pages/ContactPage"));
const HelpPage = lazyPage(() => import("@/pages/HelpPage"));
const PricingPage = lazyPage(() => import("@/pages/PricingPage"));
const ComposePage = lazyPage(() => import("@/pages/ComposePage"));
const PostDetailPage = lazyPage(() => import("@/pages/PostDetailPage"));
const SoundPage = lazyPage(() => import("@/pages/SoundPage"));
// Enlace de demostración (REACT_APP_DEMO=1): rutas en memoria, porque la página de demo no controla la barra de direcciones
// La demo guarda su recorrido: si la página se recarga, vuelves a la misma pantalla y «atrás» sigue funcionando.
const DEMO_STACK = "bruno_demo_stack";
const demoStack = () => { try { const s = JSON.parse(sessionStorage.getItem(DEMO_STACK) || "null"); return Array.isArray(s) && s.length ? s.slice(-30) : ["/mall"]; } catch { return ["/mall"]; } };
const RouterShell = process.env.REACT_APP_DEMO === "1" ? ({ children }) => { const st = demoStack(); return <MemoryRouter initialEntries={st} initialIndex={st.length - 1}>{children}</MemoryRouter>; } : BrowserRouter;
const MapPage = lazyPage(() => import("@/pages/MapPage"));
const MapPageGoogle = lazyPage(() => import("@/pages/MapPageGoogle"));
const StorePage = lazyPage(() => import("@/pages/StorePage"));
const ChatPage = lazyPage(() => import("@/pages/ChatPage"));
const UserProfilePage = lazyPage(() => import("@/pages/UserProfilePage"));
const MyProfilePage = lazyPage(() => import("@/pages/MyProfilePage"));
const PointsPage = lazyPage(() => import("@/pages/PointsPage"));
const BrunoWebsite = lazyPage(() => import("@/pages/BrunoWebsite"));
const MallPage = lazyPage(() => import("@/pages/MallHomePage"));
const MallAislePage = lazyPage(() => import("@/pages/MallAislePage"));
const MallFloorPage = lazyPage(() => import("@/pages/MallFloorPage"));
const MallStorePage = lazyPage(() => import("@/pages/MallStorePage"));
const StoreEditorPage = lazyPage(() => import("@/pages/StoreEditorPage"));
const MyStoresPage = lazyPage(() => import("@/pages/MyStoresPage"));
const StoresDirectoryPage = lazyPage(() => import("@/pages/StoresDirectoryPage"));
const MallCardPage = lazyPage(() => import("@/pages/MallCardPage"));
const MallStoreCardPage = lazyPage(() => import("@/pages/MallStoreCardPage"));
const StoreDesignPage = lazyPage(() => import("@/pages/StoreDesignPage"));
const StoreSpacePage = lazyPage(() => import("@/pages/StoreSpacePage"));
const BookPage = lazyPage(() => import("@/pages/BookPage"));
const BookPubPage = lazyPage(() => import("@/pages/BookPubPage"));
const BookReaderPage = lazyPage(() => import("@/pages/BookReaderPage"));
const BookEditorPage = lazyPage(() => import("@/pages/BookEditorPage"));
const BookCheckoutPage = lazyPage(() => import("@/pages/BookCheckoutPage"));
const BookReviewsPage = lazyPage(() => import("@/pages/BookCommunityPages").then((m) => ({ default: m.BookReviewsPage })));
const BookWriteReviewPage = lazyPage(() => import("@/pages/BookCommunityPages").then((m) => ({ default: m.BookWriteReviewPage })));
const BookCommentsPage = lazyPage(() => import("@/pages/BookCommunityPages").then((m) => ({ default: m.BookCommentsPage })));
const BookReplyPage = lazyPage(() => import("@/pages/BookCommunityPages").then((m) => ({ default: m.BookReplyPage })));
const BookReportPage = lazyPage(() => import("@/pages/BookCommunityPages").then((m) => ({ default: m.BookReportPage })));
const BookUpdatesPage = lazyPage(() => import("@/pages/BookCommunityPages").then((m) => ({ default: m.BookUpdatesPage })));
const BookBrowsePage = lazyPage(() => import("@/pages/BookCommunityPages").then((m) => ({ default: m.BookBrowsePage })));
const BookEarningsPage = lazyPage(() => import("@/pages/BookCommunityPages").then((m) => ({ default: m.BookEarningsPage })));
const BookTermsPage = lazyPage(() => import("@/pages/BookCommunityPages").then((m) => ({ default: m.BookTermsPage })));
const BookModerationPage = lazyPage(() => import("@/pages/BookCommunityPages").then((m) => ({ default: m.BookModerationPage })));
const BookPublishedPage = lazyPage(() => import("@/pages/BookCommunityPages").then((m) => ({ default: m.BookPublishedPage })));
const AdminMallPage = lazyPage(() => import("@/pages/AdminMallPage"));
const StoreSalesPage = lazyPage(() => import("@/pages/StoreSalesPage"));
const StoreCustomersPage = lazyPage(() => import("@/pages/StoreCustomersPage"));
const DiscoverPage = lazyPage(() => import("@/pages/DiscoverPage"));

/** /marketplace/... sigue funcionando: redirige a la ruta equivalente del MALL conservando la query (p. ej. ?tab=piup). */
const LegacyMarketplaceRedirect = () => {
  const loc = useLocation();
  const rest = loc.pathname.replace(/^\/marketplace\/?/, "");
  const fixed = ["", "piup", "new", "my-products", "cart"];
  let to;
  if (fixed.includes(rest)) to = `/mall${rest ? `/${rest}` : ""}`;
  else if (/^[^/]+\/edit$/.test(rest)) to = `/mall/p/${rest}`;
  else to = `/mall/p/${rest}`;
  return <Navigate to={`${to}${loc.search}`} replace />;
};
const ProductDetailPage = lazyPage(() => import("@/pages/ProductDetailPage"));
const CartPage = lazyPage(() => import("@/pages/CartPage"));
const MyMallPage = lazyPage(() => import("@/pages/MyMallPage"));
const ProductScanPage = lazyPage(() => import("@/pages/ProductScanPage"));
const MyProductsPage = lazyPage(() => import("@/pages/MyProductsPage"));
const NewProductPage = lazyPage(() => import("@/pages/NewProductPage"));
const NotificationSettingsPage = lazyPage(() => import("@/pages/NotificationSettingsPage"));
const AnalyticsPage = lazyPage(() => import("@/pages/AnalyticsPage"));
const BrunoCameraPage = lazyPage(() => import("@/pages/BrunoCameraPage"));
const LiveSummaryPage = lazyPage(() => import("@/pages/LiveSummaryPage"));
const PrivacyPolicyPage = lazyPage(() => import("@/pages/PrivacyPolicyPage"));
const TermsOfServicePage = lazyPage(() => import("@/pages/TermsOfServicePage"));
const DeleteAccountPage = lazyPage(() => import("@/pages/DeleteAccountPage"));
const CookiePolicyPage = lazyPage(() => import("@/pages/CookiePolicyPage"));
const LegalHubPage = lazyPage(() => import("@/pages/LegalHubPage"));
const MarketplacePiupPage = lazyPage(() => import("@/pages/MarketplacePiupPage"));
const ForgotPasswordPage = lazyPage(() => import("@/pages/PasswordRecoveryPages").then((m) => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = lazyPage(() => import("@/pages/PasswordRecoveryPages").then((m) => ({ default: m.ResetPasswordPage })));
const VerifyEmailPage = lazyPage(() => import("@/pages/PasswordRecoveryPages").then((m) => ({ default: m.VerifyEmailPage })));
const AdminPiupPage = lazyPage(() => import("@/pages/AdminPiupPage"));
const AdminPerformancePage = lazyPage(() => import("@/pages/AdminPerformancePage"));
const CommunityGuidelinesPage = lazyPage(() => import("@/pages/CommunityGuidelinesPage"));
const DataRightsPage = lazyPage(() => import("@/pages/DataRightsPage"));
const LivesListPage = lazyPage(() => import("@/pages/LivesListPage"));
const LiveViewerPage = lazyPage(() => import("@/pages/LiveViewerPage"));
const StartLivePage = lazyPage(() => import("@/pages/StartLivePage"));
import ReelsPage from "@/pages/ReelsPage";
const MonetizationPage = lazyPage(() => import("@/pages/MonetizationPage"));
const AlbumsPage = lazyPage(() => import("@/pages/AlbumsPage"));
const CardAnalyticsPage = lazyPage(() => import("@/pages/CardAnalyticsPage"));
const PremiumPage = lazyPage(() => import("@/pages/PremiumPage"));
const PaymentResultPage = lazyPage(() => import("@/pages/PaymentResultPage"));
const MyEarningsPage = lazyPage(() => import("@/pages/MyEarningsPage"));
const MyPurchasesPage = lazyPage(() => import("@/pages/MyPurchasesPage"));
const AdminReportsPage = lazyPage(() => import("@/pages/AdminReportsPage"));
const AdminCommunityPage = lazyPage(() => import("@/pages/AdminCommunityPage"));
const GroupPage = lazyPage(() => import("@/pages/GroupPage"));
const MyGroupsPage = lazyPage(() => import("@/pages/MyGroupsPage"));
const AdminUserModerationPage = lazyPage(() => import("@/pages/AdminUserModerationPage"));
const SearchPage = lazyPage(() => import("@/pages/SearchPage"));
const SeriesPage = lazyPage(() => import("@/pages/SeriesPage"));
const CardExamplesPage = lazyPage(() => import("@/pages/CardExamplesPage"));
const CardExampleViewerPage = lazyPage(() => import("@/pages/CardExampleViewerPage"));
const CouponLandingPage = lazyPage(() => import("@/pages/CouponLandingPage"));
const AdminMoneyPage = lazyPage(() => import("@/pages/AdminMoneyPage"));
const HashtagPage = lazyPage(() => import("@/pages/HashtagPage"));
const UsernameRedirect = lazyPage(() => import("@/pages/UsernameRedirect"));
const AtHandleRoute = lazyPage(() => import("@/pages/UsernameRedirect").then((m) => ({ default: m.AtHandleRoute })));
const ShortLinkRoute = lazyPage(() => import("@/pages/UsernameRedirect").then((m) => ({ default: m.ShortLinkRoute })));
const ChooseUsernamePage = lazyPage(() => import("@/pages/ChooseUsernamePage"));
const PhonePage = lazyPage(() => import("@/pages/PhonePage"));
const StoryPage = lazyPage(() => import("@/pages/StoryPage"));
const SavedPostsPage = lazyPage(() => import("@/pages/SavedPostsPage"));
const SettingsPage = lazyPage(() => import("@/pages/SettingsPage"));
const PartnerDashboardPage = lazyPage(() => import("@/pages/PartnerDashboardPage"));
const BrunoUIKitPage = lazyPage(() => import("@/pages/BrunoUIKitPage"));
const WelcomePage = lazyPage(() => import("@/pages/WelcomePage"));
const EditProfilePage = lazyPage(() => import("@/pages/EditProfilePage"));
const ChangePasswordPage = lazyPage(() => import("@/pages/ChangePasswordPage"));
const BlockedUsersPage = lazyPage(() => import("@/pages/BlockedUsersPage"));
const DevicesPage = lazyPage(() => import("@/pages/DevicesPage"));
const NotificationsPage = lazyPage(() => import("@/pages/NotificationsPage"));
const GamerPage = lazyPage(() => import("@/pages/GamerPage"));
const GamerArcadePage = lazyPage(() => import("@/pages/GamerArcadePage"));
const GamerGamePage = lazyPage(() => import("@/pages/GamerDetailPages").then((m) => ({ default: m.GamerGamePage })));
const GamerCommunityPage = lazyPage(() => import("@/pages/GamerDetailPages").then((m) => ({ default: m.GamerCommunityPage })));
const GamerJoinPage = lazyPage(() => import("@/pages/GamerDetailPages").then((m) => ({ default: m.GamerJoinPage })));

// Sincroniza el color de acento guardado en la cuenta (entre dispositivos) al iniciar sesión.
function AccentSync() {
  const { token } = useAuth();
  const { setAccent } = useTheme();
  React.useEffect(() => {
    if (!token) return;
    axios.get(`${process.env.REACT_APP_BACKEND_URL}/api/settings/preferences`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => { if (r.data?.accent_color) setAccent(r.data.accent_color); }).catch(() => {});
  }, [token, setAccent]);
  return null;
}

// OCTO: captura ?ref=@usuario al llegar y, una vez con sesión, vincula al referidor (una sola vez; el +50 B llega al verificar el correo).
function ReferralClaim() {
  const { token } = useAuth();
  React.useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get("ref");
    if (ref) localStorage.setItem("bruno_ref", ref.replace(/^@/, ""));
  }, []);
  React.useEffect(() => {
    const saved = localStorage.getItem("bruno_ref");
    if (!token || !saved) return;
    axios.post(`${process.env.REACT_APP_BACKEND_URL}/api/octo/referral/claim`, { ref: saved }, { headers: { Authorization: `Bearer ${token}` } })
      .catch(() => {}).finally(() => localStorage.removeItem("bruno_ref"));
  }, [token]);
  return null;
}

function AppRouter() {
  const location = useLocation();
  
  // Check URL fragment (not query params) for session_id
  // This runs synchronously during render to prevent race conditions
  if (location.hash?.includes('session_id=')) {
    return <AuthCallback />;
  }
  
  return (
    <Suspense fallback={<BrunoLoader />}>
    <RequireUsername>
    <Routes>
      {/* Public routes */}
      <Route path="/" element={<Navigate to="/reels" replace />} />
      <Route path="/choose-username" element={<ChooseUsernamePage />} />
      <Route path="/auth/apple/callback" element={<div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground" data-testid="apple-callback-page">Puedes cerrar esta ventana y volver a BRUNO.</div>} />
      <Route path="/settings/phone" element={<ProtectedRoute><PhonePage /></ProtectedRoute>} />
      <Route path="/stories/:storyId" element={<StoryPage />} />
      <Route path="/feed" element={<Navigate to="/reels" replace />} />
      <Route path="/compose" element={<ProtectedRoute><ComposePage /></ProtectedRoute>} />
      <Route path="/post/:postId" element={<PostDetailPage />} />
      <Route path="/sound/:postId" element={<SoundPage />} />
      <Route path="/landing" element={<LandingPage />} />
      <Route path="/website" element={<BrunoWebsite />} />
      <Route path="/servicios" element={<ServiceRedirect plan="HUB" />} />
      <Route path="/servicios/tarjeta-bruno" element={<ServiceRedirect />} />
      <Route path="/servicios/tienda-mall" element={<ServiceRedirect plan="B" />} />
      <Route path="/servicios/tienda-mall-3d" element={<ServiceRedirect plan="D" />} />
      <Route path="/servicios/bruno-total" element={<ServiceRedirect plan="C" />} />
      <Route path="/servicios/pago" element={<PlanPaymentReturnPage />} />
      <Route path="/servicios/formulario/:orderId" element={<PlanFormPage />} />
      <Route path="/pedido/revisar/:token" element={<ServiceReviewPage />} />
      <Route path="/pedido/:orderId/pago" element={<ServicePaymentReturnPage />} />
      <Route path="/pedido/:orderId" element={<ServiceOrderPage />} />
      <Route path="/admin/pedidos" element={<ProtectedRoute><AdminOrdersPage /></ProtectedRoute>} />
      <Route path="/admin/pedidos/:orderId" element={<ProtectedRoute><AdminOrderDetailPage /></ProtectedRoute>} />
      <Route path="/asesores" element={<ProtectedRoute><AdvisorsPage /></ProtectedRoute>} />
      <Route path="/events" element={<ProtectedRoute><MyEventsPage /></ProtectedRoute>} />
      <Route path="/events/:id/manage" element={<ProtectedRoute><EventManagePage /></ProtectedRoute>} />
      <Route path="/events/:id/pay" element={<ProtectedRoute><EventPayReturnPage /></ProtectedRoute>} />
      <Route path="/e/:id" element={<EventPublicPage />} />
      <Route path="/e/:id/i/:iid" element={<InvitationPage />} />
      <Route path="/admin/comercio" element={<ProtectedRoute><CommerceAdminPage /></ProtectedRoute>} />
      <Route path="/asesores/paquete/:packageId" element={<ProtectedRoute><PackageEditorPage /></ProtectedRoute>} />
      <Route path="/paquete/:packageId/pago" element={<PackagePaymentReturnPage />} />
      <Route path="/paquete/:token" element={<PackageClaimPage />} />
      <Route path="/bruno" element={<BrunoWebsite />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/cuenta-eliminada" element={<AccountDeletedPage />} />
      <Route path="/sso/authorize" element={<SsoAuthorizePage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/contact" element={<ContactPage />} />
      <Route path="/help" element={<HelpPage />} />
      <Route path="/pricing" element={<PricingPage />} />
      <Route path="/privacy" element={<PrivacyPolicyPage />} />
      <Route path="/terms" element={<TermsOfServicePage />} />
      <Route path="/cookies" element={<CookiePolicyPage />} />
      <Route path="/legal" element={<LegalHubPage />} />
      <Route path="/legal/community" element={<CommunityGuidelinesPage />} />
      <Route path="/legal/data-rights" element={<DataRightsPage />} />
      <Route path="/ui-kit" element={<BrunoUIKitPage />} />
      <Route path="/welcome" element={<WelcomePage />} />
      <Route path="/c/:cardId" element={<ViewCardPage />} />
      <Route path="/cupon/:couponId" element={<CouponLandingPage />} />
      <Route path="/purchases" element={<ProtectedRoute><MyPurchasesPage /></ProtectedRoute>} />
      <Route path="/my-purchases" element={<Navigate to="/purchases" replace />} />
      <Route path="/octo" element={<ProtectedRoute><OctoWalletPage /></ProtectedRoute>} />
      <Route path="/octocoins" element={<OctoCoinsPage />} />
      <Route path="/octo/terminos" element={<OctoTermsPage />} />
      <Route path="/octo/terms" element={<OctoTermsPage />} />
      <Route path="/my-gifts" element={<ProtectedRoute><MyGiftsPage /></ProtectedRoute>} />
      <Route path="/ranking" element={<ProtectedRoute><RankingPage /></ProtectedRoute>} />
      <Route path="/admin/octo" element={<ProtectedRoute><AdminOctoPage /></ProtectedRoute>} />
      <Route path="/t/:token" element={<TransferReceivePage />} />
      <Route path="/recibir" element={<ProtectedRoute><ReceiveCardPage /></ProtectedRoute>} />
      <Route path="/rx/:token" element={<ProtectedRoute><InboxSendPage /></ProtectedRoute>} />
      <Route path="/wallet" element={<ProtectedRoute><ReceivedCardsPage /></ProtectedRoute>} />
      <Route path="/cards/:cardId/publish" element={<ProtectedRoute><EventPublishPage /></ProtectedRoute>} />
      <Route path="/cards/:cardId/invites" element={<ProtectedRoute><CardInvitesPage /></ProtectedRoute>} />
      <Route path="/cards/:cardId/transfer" element={<ProtectedRoute><CardTransferPage /></ProtectedRoute>} />
      <Route path="/n/:nfcId" element={<NFCRedirectPage />} />
      <Route path="/mall" element={<MallPage />} />
      <Route path="/mall/piup" element={<MarketplacePiupPage />} />
      <Route path="/mall/stores" element={<StoresDirectoryPage />} />
      <Route path="/mall/floor/:floor" element={<MallFloorPage />} />
      <Route path="/mall/floor/:floor/:aisle" element={<MallAislePage />} />
      <Route path="/mall/store/new" element={<ProtectedRoute><StoreEditorPage /></ProtectedRoute>} />
      <Route path="/mall/store/:storeId/edit" element={<ProtectedRoute><StoreEditorPage /></ProtectedRoute>} />
      <Route path="/mall/store/:storeId/design" element={<ProtectedRoute><StoreDesignPage /></ProtectedRoute>} />
      <Route path="/mall/store/:storeId/space" element={<ProtectedRoute><StoreSpacePage /></ProtectedRoute>} />
      <Route path="/book" element={<BookPage />} />
      <Route path="/book/p/:pubId" element={<BookPubPage />} />
      <Route path="/book/read/:chapterId" element={<BookReaderPage />} />
      <Route path="/book/edit/:pubId" element={<ProtectedRoute><BookEditorPage /></ProtectedRoute>} />
      <Route path="/book/checkout/:pubId" element={<ProtectedRoute><BookCheckoutPage /></ProtectedRoute>} />
      <Route path="/book/browse" element={<BookBrowsePage />} />
      <Route path="/book/p/:pubId/reviews" element={<BookReviewsPage />} />
      <Route path="/book/p/:pubId/review" element={<ProtectedRoute><BookWriteReviewPage /></ProtectedRoute>} />
      <Route path="/book/comments/:chapterId" element={<BookCommentsPage />} />
      <Route path="/book/comments/:chapterId/reply/:commentId" element={<ProtectedRoute><BookReplyPage /></ProtectedRoute>} />
      <Route path="/book/report/:commentId" element={<ProtectedRoute><BookReportPage /></ProtectedRoute>} />
      <Route path="/book/updates" element={<ProtectedRoute><BookUpdatesPage /></ProtectedRoute>} />
      <Route path="/book/earnings" element={<ProtectedRoute><BookEarningsPage /></ProtectedRoute>} />
      <Route path="/book/terms" element={<BookTermsPage />} />
      <Route path="/book/moderation" element={<ProtectedRoute><BookModerationPage /></ProtectedRoute>} />
      <Route path="/book/published/:pubId" element={<ProtectedRoute><BookPublishedPage /></ProtectedRoute>} />
      <Route path="/mall/store/:storeId/sales" element={<ProtectedRoute><StoreSalesPage /></ProtectedRoute>} />
      <Route path="/mall/store/:storeId/clientes" element={<ProtectedRoute><StoreCustomersPage /></ProtectedRoute>} />
      <Route path="/mall/store/:storeId" element={<MallStorePage />} />
      <Route path="/mall/my-stores" element={<ProtectedRoute><MyStoresPage /></ProtectedRoute>} />
      <Route path="/mall/card/store/:storeId" element={<MallStoreCardPage />} />
      <Route path="/mall/card/:productId" element={<MallCardPage />} />
      <Route path="/admin/mall" element={<ProtectedRoute><AdminMallPage /></ProtectedRoute>} />
      <Route path="/mall/p/:productId" element={<ProductDetailPage />} />
      <Route path="/mall/p/:productId/edit" element={<ProtectedRoute><NewProductPage /></ProtectedRoute>} />
      {/* Rutas antiguas /marketplace/* → /mall/* (compatibilidad de enlaces compartidos) */}
      <Route path="/marketplace" element={<LegacyMarketplaceRedirect />} />
      <Route path="/marketplace/*" element={<LegacyMarketplaceRedirect />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/profile/:userId" element={<UserProfilePage />} />
      <Route path="/hashtag/:tag" element={<HashtagPage />} />
      <Route path="/u/:username" element={<UsernameRedirect />} />
      <Route path="/l/:code" element={<ShortLinkRoute />} />
      
      {/* Protected routes */}
      <Route path="/map" element={<ProtectedRoute><MapPage /></ProtectedRoute>} />
      <Route path="/map/classic" element={<ProtectedRoute><MapPageGoogle /></ProtectedRoute>} />
      <Route path="/store" element={<ProtectedRoute><StorePage /></ProtectedRoute>} />
      <Route path="/store/success" element={<ProtectedRoute><StorePage /></ProtectedRoute>} />
      <Route path="/store/cancel" element={<ProtectedRoute><StorePage /></ProtectedRoute>} />
      <Route path="/chat" element={<ProtectedRoute><ChatPage /></ProtectedRoute>} />
      <Route path="/chat/:chatId" element={<ProtectedRoute><ChatPage /></ProtectedRoute>} />
      <Route path="/my-profile" element={<ProtectedRoute><MyProfilePage /></ProtectedRoute>} />
      <Route path="/points" element={<ProtectedRoute><PointsPage /></ProtectedRoute>} />
      <Route path="/settings/notifications" element={<ProtectedRoute><NotificationSettingsPage /></ProtectedRoute>} />
      <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
      <Route path="/gamer" element={<GamerPage />} />
      <Route path="/gamer/arcade" element={<GamerArcadePage />} />
      <Route path="/gamer/game/:id" element={<GamerGamePage />} />
      <Route path="/gamer/c/:id" element={<GamerCommunityPage />} />
      <Route path="/gamer/join/:token" element={<GamerJoinPage />} />
      <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
      <Route path="/settings/blocked" element={<ProtectedRoute><BlockedUsersPage /></ProtectedRoute>} />
      <Route path="/settings/devices" element={<ProtectedRoute><DevicesPage /></ProtectedRoute>} />
      <Route path="/edit-profile" element={<ProtectedRoute><EditProfilePage /></ProtectedRoute>} />
      <Route path="/change-password" element={<ProtectedRoute><ChangePasswordPage /></ProtectedRoute>} />
      <Route path="/settings/change-password" element={<ProtectedRoute><ChangePasswordPage /></ProtectedRoute>} />
      <Route path="/analytics" element={<ProtectedRoute><CardAnalyticsPage /></ProtectedRoute>} />
      <Route path="/analytics/:cardId" element={<ProtectedRoute><CardAnalyticsPage /></ProtectedRoute>} />
      <Route path="/camera" element={<ProtectedRoute><BrunoCameraPage /></ProtectedRoute>} />
      <Route path="/mall/new" element={<ProtectedRoute><NewProductPage /></ProtectedRoute>} />
      <Route path="/mall/my-products" element={<ProtectedRoute><MyProductsPage /></ProtectedRoute>} />
      <Route path="/mall/cart" element={<ProtectedRoute><CartPage /></ProtectedRoute>} />
      <Route path="/mall/mine" element={<ProtectedRoute><MyMallPage /></ProtectedRoute>} />
      <Route path="/mall/scan/:productId" element={<ProtectedRoute><ProductScanPage /></ProtectedRoute>} />
      <Route path="/dashboard" element={<ProtectedRoute><Navigate to="/my-profile" replace /></ProtectedRoute>} />
      <Route path="/cards/examples" element={<CardExamplesPage />} />
      <Route path="/cards/examples/:type" element={<CardExampleViewerPage />} />
      <Route path="/cards/new" element={<ProtectedRoute><CardBuilderPage /></ProtectedRoute>} />
      <Route path="/validar" element={<ProtectedRoute><SubcardValidatePage /></ProtectedRoute>} />
      <Route path="/mis-subtarjetas" element={<ProtectedRoute><MySubcardsPage /></ProtectedRoute>} />
      <Route path="/cards/:cardId/edit" element={<ProtectedRoute><CardBuilderPage /></ProtectedRoute>} />
      <Route path="/cards/:cardId/qr" element={<ProtectedRoute><QRCodePage /></ProtectedRoute>} />
      <Route path="/nfc/activate" element={<ProtectedRoute><ActivateNFCPage /></ProtectedRoute>} />
      <Route path="/nfc/manage" element={<ProtectedRoute><NFCManagerPage /></ProtectedRoute>} />
      <Route path="/piup" element={<ProtectedRoute><PiupManagerPage /></ProtectedRoute>} />
      <Route path="/piup/:tab" element={<ProtectedRoute><PiupManagerPage /></ProtectedRoute>} />
      <Route path="/nfc/write" element={<ProtectedRoute><NFCWritePage /></ProtectedRoute>} />
      <Route path="/settings/delete-account" element={<ProtectedRoute><DeleteAccountPage /></ProtectedRoute>} />
      <Route path="/monetization" element={<ProtectedRoute><MonetizationPage /></ProtectedRoute>} />
      <Route path="/albums" element={<ProtectedRoute><AlbumsPage /></ProtectedRoute>} />
      <Route path="/saved" element={<ProtectedRoute><SavedPostsPage /></ProtectedRoute>} />
      <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
      <Route path="/premium" element={<ProtectedRoute><PremiumPage /></ProtectedRoute>} />
      <Route path="/partner-dashboard" element={<ProtectedRoute><PartnerDashboardPage /></ProtectedRoute>} />
      <Route path="/payment/success" element={<ProtectedRoute><PaymentResultPage /></ProtectedRoute>} />
      <Route path="/payment/cancel" element={<ProtectedRoute><PaymentResultPage cancelled /></ProtectedRoute>} />
      <Route path="/earnings" element={<ProtectedRoute><MyEarningsPage /></ProtectedRoute>} />
      <Route path="/admin/money" element={<ProtectedRoute><AdminMoneyPage /></ProtectedRoute>} />
      <Route path="/admin/piup" element={<ProtectedRoute><AdminPiupPage /></ProtectedRoute>} />
      <Route path="/admin/rendimiento" element={<ProtectedRoute><AdminPerformancePage /></ProtectedRoute>} />
      <Route path="/admin/reports" element={<ProtectedRoute><AdminReportsPage /></ProtectedRoute>} />
      <Route path="/admin/comunidad" element={<ProtectedRoute><AdminCommunityPage /></ProtectedRoute>} />
      <Route path="/g/:gid" element={<GroupPage />} />
      <Route path="/grupos" element={<ProtectedRoute><MyGroupsPage /></ProtectedRoute>} />
      <Route path="/admin/users/:userId/moderation" element={<ProtectedRoute><AdminUserModerationPage /></ProtectedRoute>} />
      <Route path="/admin/users" element={<ProtectedRoute><AdminUserModerationPage /></ProtectedRoute>} />
      <Route path="/search" element={<SearchPage />} />
      <Route path="/discover" element={<ProtectedRoute><DiscoverPage /></ProtectedRoute>} />
      <Route path="/reels" element={<ReelsPage />} />
      <Route path="/reels/:reelId" element={<ReelDeepLink />} />
      <Route path="/video/:videoId" element={<ReelsPage />} />
      <Route path="/series/:seriesId" element={<SeriesPage />} />
      <Route path="/profile/:userId/reels" element={<ReelsPage />} />
      <Route path="/lives" element={<ReelsPage />} />
      <Route path="/lives/start" element={<ProtectedRoute><StartLivePage /></ProtectedRoute>} />
      <Route path="/lives/:liveId/summary" element={<ProtectedRoute><LiveSummaryPage /></ProtectedRoute>} />
      <Route path="/lives/:liveId" element={<LiveViewerPage />} />
      
      {/* /@usuario → perfil (identidad OVC) */}
      <Route path="/:atHandle" element={<AtHandleRoute />} />
      {/* Fallback */}
      {/* Comunidad/grupos: los grupos viven como chats grupales en /chat (no hay módulo de comunidad construido) */}
      <Route path="/community" element={<Navigate to="/chat" replace />} />
      <Route path="/comunidad" element={<Navigate to="/chat" replace />} />
      <Route path="/groups" element={<Navigate to="/chat" replace />} />
      <Route path="*" element={<Navigate to="/reels" replace />} />
    </Routes>
    </RequireUsername>
    </Suspense>
  );
}

/** Puente de navegación: la red de seguridad (fuera del router) puede pedir «volver» sin recargar, y en la demo se guarda el recorrido. */
function NavBridge() {
  const loc = useLocation();
  const navigate = useNavigate();
  const type = useNavigationType();
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("bruno:route-changed", { detail: loc.pathname + loc.search }));
    if (process.env.REACT_APP_DEMO !== "1") return;
    try {
      const path = loc.pathname + loc.search;
      const st = JSON.parse(sessionStorage.getItem(DEMO_STACK) || "[]");
      if (type === "REPLACE" && st.length) st[st.length - 1] = path;
      else if (type === "POP" && st.length > 1 && st[st.length - 2] === path) st.pop();
      else if (st[st.length - 1] !== path) st.push(path);
      sessionStorage.setItem(DEMO_STACK, JSON.stringify(st.slice(-30)));
    } catch { /* sin almacenamiento */ }
  }, [loc.pathname, loc.search, type]);
  useEffect(() => {
    const back = () => { if (loc.key !== "default") navigate(-1); else navigate("/feed"); };
    window.addEventListener("bruno:nav-back", back);
    return () => window.removeEventListener("bruno:nav-back", back);
  }, [loc.key, navigate]);
  return null;
}

function App() {
  useEffect(() => { applyNativeDeviceLanguage(); }, []);
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AppErrorBoundary>
        <AuthProvider>
          <I18nProvider>
          <NotificationProvider>
            <RouterShell>
              <NavBridge />
              <NavScrollProvider>
              <TourProvider>
                <BrunoCameraProvider>
                <RealtimeNotificationProvider>
                <StoryActivityProvider>
                <LanguageRemount>
                <AppErrorBoundary inner><AppRouter /></AppErrorBoundary>
                <NativeBootstrap />
                <FloatingBubbles />
                <AccountScoped />
                <PictureInPicture />
                <CameraFloatingButton />
                <MobileBottomNav />
                <UploadChip />
                <FloatingBackButton />
                <TourOverlay />
                <KeyboardViewportManager />
                <SheetDragGestures />
                <CardReminderBanner />
                <PWAInstallPrompt />
                </LanguageRemount>
                <LanguageProfileSync />
                <Toaster
                  position="top-center"
                  expand
                  visibleToasts={5}
                  toastOptions={{
                    unstyled: true,
                    classNames: { toast: "w-full" },
                  }}
                />
                </StoryActivityProvider>
                </RealtimeNotificationProvider>
                </BrunoCameraProvider>
              </TourProvider>
              </NavScrollProvider>
            </RouterShell>
          </NotificationProvider>
          </I18nProvider>
        </AuthProvider>
        </AppErrorBoundary>
      </LanguageProvider>
    </ThemeProvider>
  );
}

export default App;
