import { ServicePromoBubble } from "@/components/bruno/ServicePromoBubble";
import { ProfileSkeleton } from "@/components/bruno/Skeletons";
import { OfficialBadge } from "@/components/OfficialBadge";
import { RankingBadge } from "@/components/octo/RankingBadge";
import { RankingBadgeShare } from "@/components/octo/RankingBadgeShare";
import { RankingHistoryStrip } from "@/components/octo/RankingHistoryStrip";
import MyServiceOrders from "@/components/bruno/MyServiceOrders";
import { EmailVerifyBanner } from "@/components/bruno/EmailVerifyBanner";
import React, { useState, useEffect, useCallback, useRef } from "react";
import ShareImageSheet from "@/components/bruno/ShareImageSheet";
import ScheduledStories from "@/components/bruno/ScheduledStories";
import { BrunoHeaderMark } from "@/components/bruno/BrunoLogo";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { SeriesList } from "@/components/series/SeriesList";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { CardRowActions } from "@/components/cards/CardRowActions";
import { cardTypeLabel } from "@/lib/cardDesign";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { useFeatures } from "@/hooks/useFeatures";
import { Input } from "@/components/ui/input";
import PostCard from "@/components/PostCard";
import CardPreviewModal from "@/components/CardPreviewModal";
import DraggableList from "@/components/DraggableList";
import { PointsWidget } from "@/components/PointsSystem";
import QuickStoryButton from "@/components/bruno/QuickStoryButton";
import { CommunityManageSheet } from "@/components/community/CommunityManageSheet";
import { TopFansStrip } from "@/components/community/TopFansStrip";
import { HiveQuickCard } from "@/components/hive/HiveQuickCard";
import { Users as UsersIcon } from "lucide-react";
import { ShoppingBag } from "lucide-react";
import { ChevronDown, Coins } from "lucide-react";
import BrunoAvatar from "@/components/bruno/BrunoAvatar";
import HighlightsSection from "@/components/bruno/HighlightsSection";
import AvatarSourceSheet from "@/components/profile/AvatarSourceSheet";
import { useBrunoCamera } from "@/contexts/BrunoCameraContext";
import BrunoStoryViewer from "@/components/bruno/LazyBrunoStoryViewer";
import LikesModal from "@/components/bruno/LikesModal";
import MyLikedPostsModal from "@/components/bruno/MyLikedPostsModal";
import useActiveStories from "@/hooks/useActiveStories";
import { useLanguage, dateLocale } from "@/contexts/LanguageContext";
import { useTour } from "@/components/WelcomeTour";
import DndSettings from "@/components/DndSettings";
import ContinueWatchingRow from "@/components/reels/ContinueWatchingRow";
import ProfileTabs from "@/components/profile/ProfileTabs";
import SeriesHighlights from "@/components/series/SeriesHighlights";
import axios from "axios";
import { 
  ArrowLeft,
  Settings,
  Search,
  Sparkles,
  Clock,
  Edit3,
  Grid3X3,
  Bookmark,
  Film,
  CreditCard,
  Share2,
  MapPin,
  Link as LinkIcon,
  Calendar,
  LogOut,
  Camera,
  Check,
  X,
  Loader2,
  Trophy,
  Bell,
  HelpCircle,
  Globe,
  ChevronRight,
  User,
  Mail,
  Phone,
  Shield,
  Palette,
  Moon,
  Sun,
  FileText,
  FolderOpen,
  Plus,
  Eye,
  QrCode,
  Nfc,
  Wallet,
  List as ListIcon,
  Scale,
  TrendingUp,
  LayoutGrid,
  ArrowUpDown,
  Heart, ImageDown , Receipt, ListVideo, Layers } from "lucide-react";
import { t as __t, getLanguage } from "@/contexts/LanguageContext";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { shareContent, shareUrlFor } from "@/lib/share";

const API = process.env.REACT_APP_BACKEND_URL + '/api';

/** Etiqueta «Borrador · fecha» (tarjeta nunca publicada o publicada con cambios sin publicar). */
const DraftBadge = ({ card, className = "" }) => (card.is_draft || card.has_draft) ? (
  <span className={`rounded-full bg-amber-500 text-white text-[8px] font-bold px-1.5 py-0.5 shrink-0 ${className}`} data-testid={`card-draft-badge-${card.id}`} title={card.has_draft && !card.is_draft ? __t("Cambios sin publicar") : undefined}>
    {card.verification_status === "por_verificar" ? __t("Por verificar") : __t("Borrador")} · {new Date(card.draft_updated_at || card.updated_at).toLocaleDateString([], { day: "2-digit", month: "short" })}
  </span>
) : null;

const MyProfilePage = () => {
  const navigate = useNavigate();
  const { user, token, logout } = useAuth();
  
  const [profile, setProfile] = useState(null);
  const [posts, setPosts] = useState([]);
  const [avatarSheet, setAvatarSheet] = useState(false);
  const { open: openCamera } = useBrunoCamera();
  // la foto elegida (galería, tus fotos o cámara) va al editor de foto de perfil (recorte y zoom) y se guarda allí
  const toAvatarEditor = (file) => { setAvatarSheet(false); if (file) navigate("/edit-profile", { state: { avatarFile: file } }); };
  const pickAvatarUrl = async (u) => {
    try { const b = await (await fetch(u)).blob(); toAvatarEditor(new File([b], "avatar.jpg", { type: b.type || "image/jpeg" })); }
    catch { setAvatarSheet(false); navigate("/edit-profile"); }
  };
  const avatarCamera = () => { setAvatarSheet(false); openCamera({ mode: "photo", surface: "bcard", onCapture: (file) => toAvatarEditor(file) }); };
  const [cards, setCards] = useState([]);
  const [savedPosts, setSavedPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const routeLoc = useLocation();
  const [activeTab, setActiveTab] = useState(() => new URLSearchParams(routeLoc.search || window.location.search).get("tab") || "reels");
  // El botón B-Card del menú abre directo la sección de tarjetas (?tab=cards), también si el perfil ya estaba abierto
  useEffect(() => { const t = new URLSearchParams(routeLoc.search).get("tab"); if (t) setActiveTab(t); }, [routeLoc.search]);
  const [isEditing, setIsEditing] = useState(false);
  const [editData, setEditData] = useState({});
  const [saving, setSaving] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const { language } = useLanguage();
  const { startTour } = useTour();
  const [exploreCards, setExploreCards] = useState([]);
  const [cardViewMode, setCardViewMode] = useState("grid");
  const [showFollowers, setShowFollowers] = useState(null);
  const [followersList, setFollowersList] = useState([]);
  const [followingList, setFollowingList] = useState([]);
  const [showLikes, setShowLikes] = useState(false);
  const [showMyLiked, setShowMyLiked] = useState(false);
  const [likesCount, setLikesCount] = useState(0);
  const [myLikedCount, setMyLikedCount] = useState(0);
  const [albums, setAlbums] = useState([]);

  // Active stories ring + viewer
  const activeStoriesIds = user?.id ? [user.id] : [];
  const { activeMap, openStories, closeStories, openedStories } = useActiveStories(activeStoriesIds, { enabled: !!user?.id });
  const hasActiveStory = !!(user?.id && activeMap[user.id]);
  const [previewCard, setPreviewCard] = useState(null);
  const [reorderMode, setReorderMode] = useState(false);
  const [reorderSaving, setReorderSaving] = useState(false);
  const longPressRef = useRef(null);
  const pressStartTime = useRef(0);

  const handleCardPress = (card) => {
    pressStartTime.current = Date.now();
    longPressRef.current = setTimeout(() => setPreviewCard(card), 500);
  };
  const handleCardRelease = (card) => {
    clearTimeout(longPressRef.current);
    if (Date.now() - pressStartTime.current < 500 && !previewCard) navigate(card.is_draft || card.has_draft ? `/cards/${card.id}/edit` : `/c/${card.id}`);
  };
  const [listLoading, setListLoading] = useState(false);
  const features = useFeatures();

  // Fetch profile data
  const fetchProfile = useCallback(async () => {
    if (!token || !user) return;
    try {
      const response = await axios.get(`${API}/users/${user.id}/profile`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setProfile(response.data);
      setEditData({
        name: response.data.name || '',
        bio: response.data.bio || '',
        location: response.data.location || '',
        website: response.data.website || '',
        phone: response.data.phone || ''
      });
    } catch (error) {
      // error handled
      // Create basic profile from user data
      setProfile({
        ...user,
        followers_count: 0,
        following_count: 0,
        posts_count: 0
      });
    }
  }, [token, user]);

  // Fetch user's posts
  const fetchPosts = useCallback(async () => {
    if (!token || !user) return;
    try {
      const response = await axios.get(`${API}/users/${user.id}/posts?limit=500`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      // Normalize every media shape (media[], attachments[], legacy image_url/video_url)
      setPosts((response.data || []).map((p) => {
        const m = (p.media || [])[0] || {};
        const a = (p.attachments || [])[0] || {};
        const url = m.url || m.secure_url || a.url || p.media_url || p.image_url || p.video_url || null;
        const isVideo = m.type === "video" || a.type === "video" || p.post_type === "video" || !!p.video_url || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(url || "");
        return {
          ...p,
          video_url: isVideo ? (p.video_url || url) : null,
          image_url: !isVideo ? (p.image_url || url) : p.image_url || null,
          thumbnail_url: p.thumbnail_url || m.poster_url || a.poster_url || (!isVideo ? url : null),
          media_count: (p.media || p.attachments || []).length,
        };
      }));
    } catch (error) {
      // error handled
    }
  }, [token, user]);

  // Fetch user's cards
  const fetchCards = useCallback(async () => {
    if (!token) return;
    try {
      // todas las tarjetas del usuario (el servidor pagina a 50 por defecto): sin esto no se ven ni cuentan las que pasan de 50
      const all = [];
      for (let skip = 0; skip < 2000; skip += 200) {
        const response = await axios.get(`${API}/cards`, { params: { skip, limit: 200 }, headers: { Authorization: `Bearer ${token}` } });
        all.push(...response.data);
        if (response.data.length < 200) break;
      }
      setCards(all);
    } catch (error) {
      // error handled
    }
  }, [token]);

  // Fetch likes RECEIVED count (for the "Likes" stat on profile)
  const fetchLikesCount = useCallback(async () => {
    if (!token) return;
    try {
      const [received, given] = await Promise.all([
        axios.get(`${API}/users/me/likes-received`, { headers: { Authorization: `Bearer ${token}` } }),
        axios.get(`${API}/users/me/liked-posts`, { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      setLikesCount(received.data?.total_likes || 0);
      setMyLikedCount(given.data?.total_likes || 0);
    } catch (error) {
      setLikesCount(0);
      setMyLikedCount(0);
    }
  }, [token]);

  // Fetch explore (all public) cards
  const fetchExploreCards = useCallback(async () => {
    try {
      const response = await axios.get(`${API}/cards/explore?limit=20`);
      setExploreCards(response.data || []);
    } catch (error) {
      // error handled
    }
  }, []);

  const fetchAlbums = useCallback(async () => {
    if (!token) return;
    try {
      const response = await axios.get(`${API}/albums`, { headers: { Authorization: `Bearer ${token}` } });
      setAlbums(response.data || []);
    } catch (error) {
      // error handled
    }
  }, [token]);

  const handleDeleteCard = async (card) => {
    const cardId = typeof card === "string" ? card : card.id;
    try {
      await axios.delete(`${API}/cards/${cardId}`, { headers: { Authorization: `Bearer ${token}` } });
      setCards(prev => prev.filter(c => c.id !== cardId));
      brunoToast.success(__t("Tarjeta eliminada"));
    } catch (err) {
      brunoToast.error(err?.response?.data?.detail || __t("No se pudo eliminar la tarjeta"));
    }
  };

  const handleShareProfile = async () => {
    await shareContent({ title: profile?.name || user.name, text: __t("Mi perfil en BRUNO"), url: shareUrlFor.profile(user.id), kind: "profile" });
  };

  const [profileShareSheet, setProfileShareSheet] = useState(false);

  const [communityOpen, setCommunityOpen] = useState(false);
  const renderProfileImage = async ({ format = "story", bgColor, phrase, withRef } = {}) => {
    const { renderCardImage } = await import("@/lib/cardShareImage");
    const p = profile || user;
    const base = `${window.location.origin}/profile/${user.id}`;
    const link = withRef ? withRef(base) : base;
    const blob = await renderCardImage({
        title: p.name || p.display_name || user.name, subtitle: p.username ? `@${p.username}` : "Perfil BRUNO", description: p.bio || "",
        avatar_url: p.avatar_url, banner_url: p.banner_url || p.cover_url, background_color: "#FF7000", text_color: "#FFFFFF", footer_text: "Sígueme en BRUNO · brunocard.com",
    }, { url: link, format, bgColor, phrase });
    return { blob, name: `bruno-${(p.name || user.name || "perfil").replace(/[^\w-]+/g, "_")}-${format}.png`, text: `Mi perfil en BRUNO`, link, label: p.name || user.name, targetId: user.id };
  };

  const handleShareCard = async (card) => {
    if (card.is_draft) { brunoToast.error(__t("Publica la tarjeta antes de compartirla")); return; }
    await shareContent({ title: card.title, text: card.subtitle || "", url: shareUrlFor.card(card.id), kind: "card" });
  };

  const handleReorder = async (newCards) => {
    setCards(newCards);
    setReorderSaving(true);
    try {
      await axios.put(`${API}/cards/reorder`, { card_ids: newCards.map(c => c.id) }, {
        headers: { Authorization: `Bearer ${token}` }
      });
    } catch (err) {
      fetchCards();
    } finally {
      setReorderSaving(false);
    }
  };

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      await Promise.all([fetchProfile(), fetchPosts(), fetchCards(), fetchExploreCards(), fetchAlbums(), fetchLikesCount()]);
      setLoading(false);
    };
    
    if (user && token) {
      loadData();
    }
  }, [fetchProfile, fetchPosts, fetchCards, fetchExploreCards, fetchAlbums, fetchLikesCount, user, token]);

  // Handle profile update
  const handleSaveProfile = async () => {
    if (!token) return;
    setSaving(true);
    try {
      await axios.put(`${API}/users/${user.id}/profile`, editData, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setProfile(prev => ({ ...prev, ...editData }));
      setIsEditing(false);
    } catch (error) {
      // error handled
    } finally {
      setSaving(false);
    }
  };

  // Handle logout
  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  // Load followers/following list
  const loadFollowersList = async (type) => {
    if (!user) return;
    setShowFollowers(type);
    setListLoading(true);
    try {
      const res = await axios.get(`${API}/users/${user.id}/${type}`);
      if (type === "followers") setFollowersList(res.data);
      else setFollowingList(res.data);
    } catch (e) {
      // error handled
    } finally {
      setListLoading(false);
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <p className="text-muted-foreground mb-4">{__t("Inicia sesión para ver tu perfil")}</p>
          <Link to="/login">
            <Button>{__t("Iniciar Sesión")}</Button>
          </Link>
        </div>
      </div>
    );
  }

  if (loading && !profile) {
    return <ProfileSkeleton />;
  }

  const reels = posts.filter(p => p.video_url || p.media_type === 'video' || p.post_type === 'video');

  return (
    <div className="min-h-screen bg-background profile-shell">
      {/* Header */}
      <div className="sticky top-0 z-30 bg-background/95 backdrop-blur border-b">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <Link to="/feed">
              <Button variant="ghost" size="icon" className="rounded-full">
                <ArrowLeft className="w-5 h-5" />
              </Button>
            </Link>
            <h1 className="text-lg font-bold flex items-center gap-2"><BrunoHeaderMark className="h-5" />{profile?.name || user.name}</h1>
          </div>
          <div className="flex items-center gap-2">
            <Button 
              variant="ghost" 
              size="icon" 
              className="rounded-full"
              onClick={() => setShowSettings(!showSettings)}
              data-testid="profile-settings-btn"
              aria-label={__t("Abrir ajustes")}
            >
              <Settings className="w-5 h-5" />
            </Button>
          </div>
        </div>
      </div>

      {/* Settings Panel */}
      {showSettings && (
        <div className="fixed inset-0 z-50 bg-black/50" onClick={() => setShowSettings(false)}>
          <div 
            className="absolute right-0 top-0 bottom-0 w-80 bg-card shadow-xl animate-in slide-in-from-right"
            onClick={e => e.stopPropagation()}
          >
            <div className="p-4 border-b flex items-center justify-between">
              <h2 className="font-bold">{__t("Configuracion")}</h2>
              <Button variant="ghost" size="icon" onClick={() => setShowSettings(false)}>
                <X className="w-5 h-5" />
              </Button>
            </div>
            
            <div className="p-2">
              <Link to="/settings" onClick={() => setShowSettings(false)}>
                <button className="w-full flex items-center gap-3 p-3 rounded-lg hover:bg-muted transition-colors">
                  <Settings className="w-5 h-5 text-primary" />
                  <span className="flex-1 text-left font-medium">{__t("Configuracion completa")}</span>
                  <ChevronRight className="w-4 h-4 text-muted-foreground" />
                </button>
              </Link>
              
              <Link to="/points" onClick={() => setShowSettings(false)}>
                <button className="w-full flex items-center gap-3 p-3 rounded-lg hover:bg-muted transition-colors">
                  <Trophy className="w-5 h-5 text-yellow-500" />
                  <span className="flex-1 text-left">{__t("Mis Puntos")}</span>
                  <ChevronRight className="w-4 h-4 text-muted-foreground" />
                </button>
              </Link>

              <Link to="/saved" onClick={() => setShowSettings(false)}>
                <button className="w-full flex items-center gap-3 p-3 rounded-lg hover:bg-muted transition-colors">
                  <Bookmark className="w-5 h-5 text-blue-500" />
                  <span className="flex-1 text-left">{__t("Posts Guardados")}</span>
                  <ChevronRight className="w-4 h-4 text-muted-foreground" />
                </button>
              </Link>

              <Link to="/analytics" onClick={() => setShowSettings(false)}>
                <button className="w-full flex items-center gap-3 p-3 rounded-lg hover:bg-muted transition-colors">
                  <TrendingUp className="w-5 h-5 text-green-500" />
                  <span className="flex-1 text-left">{__t("Analytics")}</span>
                  <ChevronRight className="w-4 h-4 text-muted-foreground" />
                </button>
              </Link>
              
              <Link to="/nfc/manage" onClick={() => setShowSettings(false)}>
                <button className="w-full flex items-center gap-3 p-3 rounded-lg hover:bg-muted transition-colors">
                  <CreditCard className="w-5 h-5 text-indigo-500" />
                  <span className="flex-1 text-left">{__t("NFC Manager")}</span>
                  <ChevronRight className="w-4 h-4 text-muted-foreground" />
                </button>
              </Link>
              
              <Link to="/map?explore=1" onClick={() => setShowSettings(false)} data-testid="profile-explore-cards-link">
                <button className="w-full flex items-center gap-3 p-3 rounded-lg hover:bg-muted transition-colors">
                  <Search className="w-5 h-5 text-sky-500" />
                  <span className="flex-1 text-left">{__t("Explorar tarjetas")}</span>
                  <ChevronRight className="w-4 h-4 text-muted-foreground" />
                </button>
              </Link>

              <div className="w-full flex items-center gap-3 p-3 rounded-lg" data-testid="profile-language-toggle">
                <Globe className="w-5 h-5 text-emerald-500" />
                <span className="flex-1 text-left">{__t("Idioma")}</span>
                <LanguageSwitcher variant="pill" />
              </div>

              <button onClick={() => { setShowSettings(false); startTour(); }} className="w-full flex items-center gap-3 p-3 rounded-lg hover:bg-muted transition-colors" data-testid="profile-start-tour">
                <Sparkles className="w-5 h-5 text-amber-500" />
                <span className="flex-1 text-left">{__t("Tour de bienvenida")}</span>
                <ChevronRight className="w-4 h-4 text-muted-foreground" />
              </button>

              <DndSettings token={token} />

              <Link to="/website" onClick={() => setShowSettings(false)} data-testid="profile-website-link">
                <button className="w-full flex items-center gap-3 p-3 rounded-lg hover:bg-muted transition-colors">
                  <Globe className="w-5 h-5 text-orange-500" />
                  <span className="flex-1 text-left">{__t("Sitio Web BRUNO")}</span>
                  <ChevronRight className="w-4 h-4 text-muted-foreground" />
                </button>
              </Link>

              <div className="my-2 border-t" />

              <button
                onClick={() => { logout(); navigate("/login"); }}
                className="w-full flex items-center gap-3 p-3 rounded-lg hover:bg-destructive/10 transition-colors text-destructive"
              >
                <LogOut className="w-5 h-5" />
                <span className="flex-1 text-left">{__t("Cerrar sesion")}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Profile Header */}
      <div className="px-4 py-6">
        <div className="flex items-start gap-4">
          {/* Avatar with story ring (auto-detects active stories via context) */}
          <div className="relative" data-testid="my-profile-avatar-wrapper">
            <BrunoAvatar
              userId={user?.id}
              src={profile?.avatar_url}
              name={profile?.name || user?.name || user?.email}
              size={96}
              thickness={3}
              testId="my-profile-story-ring"
              tapMenu
            />
            <button
              type="button"
              onClick={() => setAvatarSheet(true)}
              className="absolute bottom-0 right-0 w-8 h-8 bg-primary rounded-full flex items-center justify-center border-2 border-background z-10"
              data-testid="my-profile-avatar-edit-btn"
              aria-label={__t("Editar avatar")}
            >
              <Camera className="w-4 h-4 text-white" />
            </button>
          </div>

          {/* Stats */}
          <div className="flex-1">
            <div className="grid grid-cols-4 gap-0 mb-4">
              <div className="text-center min-w-0">
                <p className="text-xl font-bold">{posts.length}</p>
                <p className="text-[11px] sm:text-xs text-muted-foreground truncate tracking-tight">{__t("Posts")}</p>
              </div>
              <button className="text-center min-w-0 hover:opacity-70 transition-opacity" onClick={() => loadFollowersList("followers")} data-testid="my-followers-count">
                <p className="text-xl font-bold">{profile?.followers_count || 0}</p>
                <p className="text-[11px] sm:text-xs text-muted-foreground truncate tracking-tight">{__t("Seguidores")}</p>
              </button>
              <button className="text-center min-w-0 hover:opacity-70 transition-opacity" onClick={() => loadFollowersList("following")} data-testid="my-following-count">
                <p className="text-xl font-bold">{profile?.following_count || 0}</p>
                <p className="text-[11px] sm:text-xs text-muted-foreground truncate tracking-tight">{__t("Siguiendo")}</p>
              </button>
              <button className="text-center min-w-0 hover:opacity-70 transition-opacity" onClick={() => setShowLikes(true)} data-testid="my-likes-count">
                <p className="text-xl font-bold text-orange-500">{likesCount}</p>
                <p className="text-[11px] sm:text-xs text-muted-foreground truncate tracking-tight">{__t("Likes")}</p>
              </button>
            </div>
          </div>
        </div>

        {/* Name and Bio */}
        {isEditing ? (
          <div className="mt-4 space-y-3">
            <Input
              value={editData.name}
              onChange={(e) => setEditData({ ...editData, name: e.target.value })}
              placeholder={__t("Nombre")}
              className="font-bold"
            />
            <Input
              value={editData.bio}
              onChange={(e) => setEditData({ ...editData, bio: e.target.value })}
              placeholder={__t("Biografía")}
            />
            <Input
              value={editData.location}
              onChange={(e) => setEditData({ ...editData, location: e.target.value })}
              placeholder={__t("Ubicación")}
            />
            <Input
              value={editData.website}
              onChange={(e) => setEditData({ ...editData, website: e.target.value })}
              placeholder={__t("Sitio web")}
            />
            <div className="flex gap-2">
              <Button onClick={handleSaveProfile} disabled={saving} className="flex-1">
                {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Check className="w-4 h-4 mr-2" />}
                {__t("Guardar")}
              </Button>
              <Button variant="outline" onClick={() => setIsEditing(false)}>
                <X className="w-4 h-4" />
              </Button>
            </div>
          </div>
        ) : (
          <div className="mt-4">
            <h2 className="font-bold text-lg flex items-center gap-2 flex-wrap" data-testid="my-profile-name">{profile?.name || user.name}<OfficialBadge show={profile?.is_official || user?.is_official} /><RankingBadge badge={profile?.ranking_badge} /><RankingBadgeShare badge={profile?.ranking_badge} profile={profile} /></h2>
            {profile?.bio && <p className="text-sm text-muted-foreground mt-1">{profile.bio}</p>}
            <RankingHistoryStrip userId={user?.id} />
            <TopFansStrip userId={user?.id} className="mt-3" />
            
            <div className="flex flex-wrap gap-3 mt-3 text-sm text-muted-foreground">
              {profile?.location && (
                <span className="flex items-center gap-1">
                  <MapPin className="w-4 h-4" />
                  {profile.location}
                </span>
              )}
              {profile?.website && (
                <a href={profile.website} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-primary">
                  <LinkIcon className="w-4 h-4" />
                  {profile.website.replace(/^https?:\/\//, '')}
                </a>
              )}
              <span className="flex items-center gap-1">
                <Calendar className="w-4 h-4" />
                {__t("Se unió en")} {new Date(user.created_at).toLocaleDateString(dateLocale(), { month: 'long', year: 'numeric' })}
              </span>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        {!isEditing && (
          <div className="flex flex-wrap items-center gap-2 mt-4" data-testid="profile-actions">
            {/* Fila 1 (móvil): Editar perfil + Grupos · Fila 2: acciones rápidas en burbujas. En pantallas anchas todo cabe en una línea. */}
            <Button 
              variant="outline" 
              className="flex-1 min-w-[150px] order-1"
              onClick={() => setIsEditing(true)}
            >
              <Edit3 className="w-4 h-4 mr-2" />
              {__t("Editar perfil")}
            </Button>
            <div className="order-3 sm:order-2 w-full sm:w-auto flex flex-wrap items-center justify-center min-[420px]:justify-between sm:justify-start gap-2">
            <Button 
              variant="outline" 
              size="icon"
              onClick={() => navigate("/nfc/manage")}
              title={__t("NFC PIUP Manager")}
              data-testid="nfc-manager-btn"
            >
              <CreditCard className="w-4 h-4" />
            </Button>
            <Button variant="outline" size="icon" onClick={handleShareProfile} title={__t("Compartir perfil")} data-testid="profile-share-btn">
              <Share2 className="w-4 h-4" />
            </Button>
            <Button variant="outline" size="icon" onClick={() => navigate("/octo")} title={__t("Octo Coins · tu billetera BRUNO")} aria-label={__t("Octo Coins · tu billetera BRUNO")} data-testid="profile-purchases-btn" className="border-[#D4A017]/50 text-[#D4A017]">
              <Coins className="w-4 h-4" />
            </Button>
            <Button variant="outline" size="icon" onClick={() => setProfileShareSheet(true)} title={__t("Imagen para redes")} data-testid="profile-share-image-btn" className="border-primary/40 text-primary">
              <ImageDown className="w-4 h-4" />
            </Button>
            <ShareImageSheet open={profileShareSheet} onClose={() => setProfileShareSheet(false)} title={__t("Imagen de tu perfil")} defaultColor="#FF7000" defaultPhrase={(profile || user)?.bio || ""} render={renderProfileImage} kind="profile" />
            <QuickStoryButton variant="icon" testId="profile-quick-story" />
            <PointsWidget variant="icon" />
            <HiveQuickCard variant="icon" />
            <Button variant="outline" size="icon" onClick={() => setCommunityOpen(true)} title={__t("Mi comunidad: amigos cercanos y bloqueados")} data-testid="profile-community-btn">
              <UsersIcon className="w-4 h-4" />
            </Button>
            </div>
            <Button variant="outline" size="default" className="rounded-full order-2 sm:order-3" onClick={() => navigate("/grupos")} data-testid="profile-groups-btn">
              <UsersIcon className="w-4 h-4 mr-1" /> {__t("Grupos")}
            </Button>
            <Button variant="outline" size="default" className="rounded-full order-2 sm:order-3" onClick={() => navigate("/mall/mine")} data-testid="profile-my-bmall-btn">
              <ShoppingBag className="w-4 h-4 mr-1" /> {__t("Mi B-Mall")}
            </Button>
            <CommunityManageSheet open={communityOpen} onClose={() => setCommunityOpen(false)} />
          </div>
        )}

        {/* Puntos y HIVE ahora viven como botones redondos en la fila de iconos (ahorra espacio) */}
      </div>

      <div className="px-4 pt-3 empty:hidden"><EmailVerifyBanner /></div>

      {/* Saved Stories / Highlights */}
      <HighlightsSection
        userId={user?.id}
        isOwner
        userName={profile?.name || user?.name || ""}
        avatarUrl={profile?.avatar_url || ""}
      />

      {avatarSheet && <AvatarSourceSheet posts={posts} onPickFile={toAvatarEditor} onPickUrl={pickAvatarUrl} onCamera={avatarCamera} onClose={() => setAvatarSheet(false)} />}
      <ScheduledStories />
      <SeriesHighlights userId={user?.id} token={token} />

      {/* Tabs */}
      <ProfileTabs active={activeTab} onChange={setActiveTab} tabs={[
        { id: "posts", icon: Grid3X3, label: __t("Posts") },
        { id: "reels", icon: Film, label: __t("Reels") },
        { id: "cards", icon: CreditCard, label: __t("Tarjetas") },
        { id: "saved", icon: Bookmark, label: __t("Guardados") },
        { id: "albums", icon: FolderOpen, label: __t("Álbumes") },
        { id: "series", icon: ListVideo, label: __t("B-Series") },
      ]} />

      {/* Tab Content */}
      <div className="p-4 relative" data-testid="profile-tab-content">
        <img src="/brand/logo-v-gray.png" alt="" aria-hidden className="pointer-events-none select-none absolute left-1/2 top-24 -translate-x-1/2 w-52 max-w-[60%] opacity-[0.045] dark:opacity-[0.07]" data-testid="profile-watermark" />
        {/* Posts Grid */}
        {activeTab === "posts" && (
          posts.length === 0 ? (
            <div className="text-center py-12">
              <img src="/brand/logo-h-orange.png" alt="BRUNO" className="h-7 mx-auto mb-4 opacity-80" data-testid="profile-empty-logo" />
              <Grid3X3 className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground">{__t("No hay publicaciones aún")}</p>
              <Link to="/compose">
                <Button className="mt-4">{__t("Crear publicación")}</Button>
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1">
              {posts.map(post => (
                <Link key={post.id} to={(post.video_url || (post.media || []).some((m) => m?.type === "video")) && !(post.media || []).some((m) => m && m.type !== "video") ? `/reels?id=${post.id}` : `/post/${post.id}`} data-testid={`profile-post-${post.id}`}>
                  <div className="aspect-square bg-muted rounded-lg overflow-hidden relative no-glass">
                    {(post.media || []).length > 1 && <span className="absolute top-1 right-1 z-10 rounded-full bg-black/60 text-white text-[9px] font-semibold px-1.5 py-0.5 inline-flex items-center gap-0.5" data-testid={`profile-post-group-${post.id}`}><Layers className="w-2.5 h-2.5" />{post.media.length}</span>}
                    {post.visibility === "scheduled" && (
                      <span className="absolute top-1 left-1 z-10 rounded-full bg-amber-500 text-white text-[9px] font-semibold px-1.5 py-0.5 inline-flex items-center gap-0.5" data-testid={`profile-post-scheduled-${post.id}`}>
                        <Clock className="w-2.5 h-2.5" /> {__t("Programado")}
                      </span>
                    )}
                    {post.thumbnail_url || post.image_url ? (
                      <img src={post.thumbnail_url || post.image_url} alt="" className="w-full h-full object-cover" />
                    ) : post.video_url ? (
                      <video src={post.video_url} muted playsInline preload="metadata" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center p-2 bg-gradient-to-br from-primary/10 to-primary/5">
                        <p className="text-xs line-clamp-4 text-center">{post.content}</p>
                      </div>
                    )}
                    {post.video_url && <Film className="absolute top-1 right-1 w-3.5 h-3.5 text-white drop-shadow" />}
                    {post.media_count > 1 && <Grid3X3 className="absolute top-1 right-1 w-3.5 h-3.5 text-white drop-shadow" />}
                    {post.visibility && post.visibility !== "public" && (
                      <span className="absolute bottom-1 left-1 text-[9px] px-1.5 py-0.5 rounded-full bg-black/60 text-white">{post.visibility === "followers" ? __t("Seguidores") : __t("Privado")}</span>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          )
        )}

        {/* Reels Grid */}
        {activeTab === "reels" && <ContinueWatchingRow token={token} variant="profile" />}
        {activeTab === "reels" && (
          reels.length === 0 ? (
            <div className="text-center py-12">
              <img src="/brand/logo-h-orange.png" alt="BRUNO" className="h-7 mx-auto mb-4 opacity-80" />
              <Film className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground">{__t("No hay reels aún")}</p>
              <Button className="mt-4" onClick={() => navigate("/camera")} data-testid="profile-create-reel">{__t("Crear reel")}</Button>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1">
              {reels.map(reel => (
                <Link key={reel.id} to={`/reels?id=${reel.id}`}>
                  <div className="aspect-[9/16] bg-black rounded-lg overflow-hidden relative">
                    {reel.visibility === "scheduled" && (
                      <span className="absolute top-1 left-1 z-10 rounded-full bg-amber-500 text-white text-[9px] font-semibold px-1.5 py-0.5 inline-flex items-center gap-0.5" data-testid={`profile-post-scheduled-${reel.id}`}>
                        <Clock className="w-2.5 h-2.5" /> {__t("Programado")}
                      </span>
                    )}
                    {reel.thumbnail_url ? (
                      <img src={reel.thumbnail_url} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <video src={reel.video_url} muted playsInline preload="metadata" className="w-full h-full object-cover" />
                    )}
                    {reel.visibility && reel.visibility !== "public" && (
                      <span className="absolute top-1 left-1 text-[9px] px-1.5 py-0.5 rounded-full bg-black/60 text-white">{reel.visibility === "followers" ? __t("Seguidores") : __t("Privado")}</span>
                    )}
                    <div className="absolute bottom-1 left-1 flex items-center gap-1 text-white text-xs">
                      <Film className="w-3 h-3" />
                      {reel.views_count || 0}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )
        )}

        {/* Cards - Full Dashboard Panel */}
        {activeTab === "cards" && (
          <div className="space-y-4">
            {/* Stats Row */}
            <div className="grid grid-cols-3 gap-3">
              <div className="glass-card rounded-xl p-3 text-center">
                <p className="text-2xl font-bold">{cards.length}</p>
                <p className="text-[10px] text-muted-foreground">{__t("Tarjetas")}</p>
              </div>
              <div className="glass-card rounded-xl p-3 text-center">
                <p className="text-2xl font-bold">{cards.reduce((a, c) => a + (c.views || 0), 0)}</p>
                <p className="text-[10px] text-muted-foreground">{__t("Vistas")}</p>
              </div>
              <div className="glass-card rounded-xl p-3 text-center">
                <p className="text-2xl font-bold" data-testid="cards-public-count">{cards.filter(c => c.is_public && !c.is_draft).length}</p>
                <p className="text-[10px] text-muted-foreground">{__t("Publicas")}</p>
              </div>
            </div>

            {/* Actions Bar */}
            <MyServiceOrders />
            {/* Una sola línea: la acción principal con texto; las demás muestran su nombre solo si cabe (si no, quedan como ícono). */}
            <div className="cards-actions" data-testid="cards-actions">
              <Button size="sm" onClick={() => navigate("/cards/new")} className="rounded-full ca-main" data-testid="create-card-btn">
                <Plus className="w-3.5 h-3.5" />
                <span className="ca-label-main">{__t("Nueva Tarjeta")}</span>
                <span className="ca-label-short">{__t("Nueva")}</span>
              </Button>
              {features.antesala && (
                <Button size="sm" variant="outline" onClick={() => { const a = cards.find((c) => c.card_type === "antesala"); navigate(a ? `/cards/${a.id}/edit` : "/cards/new?type=antesala"); }} className="rounded-full ca-btn" title={__t("Varias tarjetas en un solo enlace y QR")} aria-label={cards.some((c) => c.card_type === "antesala") ? __t("Mi Antesala") : __t("Antesala")} data-testid="antesala-entry-btn">
                  <Layers className="w-3.5 h-3.5" />
                  <span className="ca-label">{cards.some((c) => c.card_type === "antesala") ? __t("Mi Antesala") : __t("Antesala")}</span>
                </Button>
              )}
              <ServicePromoBubble variant="icon" from="/my-profile?tab=cards" className="ca-promo" />
              <Button size="sm" variant="outline" onClick={() => navigate("/nfc/manage")} className="rounded-full ca-btn" title="NFC" aria-label="NFC">
                <Nfc className="w-3.5 h-3.5" />
                <span className="ca-label">NFC</span>
              </Button>
              <Button size="sm" variant="outline" onClick={() => navigate("/wallet")} className="rounded-full ca-btn" title={__t("Recibidas")} aria-label={__t("Recibidas")} data-testid="received-cards-btn">
                <Wallet className="w-3.5 h-3.5" />
                <span className="ca-label">{__t("Recibidas")}</span>
              </Button>
              <Button
                size="sm"
                variant={reorderMode ? "default" : "outline"}
                onClick={() => { setReorderMode(!reorderMode); if (!reorderMode) setCardViewMode("list"); }}
                className="rounded-full ca-btn"
                title={reorderMode ? __t("Listo") : __t("Ordenar")}
                aria-label={reorderMode ? __t("Listo") : __t("Ordenar")}
                data-testid="reorder-cards-btn"
              >
                {reorderSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowUpDown className="w-3.5 h-3.5" />}
                <span className="ca-label">{reorderMode ? __t("Listo") : __t("Ordenar")}</span>
              </Button>
              <CardViewMenu mode={cardViewMode} onChange={setCardViewMode} />
            </div>

            {/* Inspírate con ejemplos (separado de las tarjetas propias) */}
            <Link to="/cards/examples" className="mb-5 flex items-center gap-3 rounded-2xl border border-border/40 bg-card/40 backdrop-blur-md p-3 hover:bg-card/70 transition-colors" data-testid="cards-examples-section">
              <span className="w-10 h-10 rounded-xl bg-primary/10 text-primary grid place-items-center shrink-0"><Sparkles className="w-5 h-5" /></span>
              <span className="min-w-0 flex-1"><span className="block text-sm font-bold">{__t("Inspírate con ejemplos")}</span><span className="block text-xs text-muted-foreground truncate">{__t("Explora tarjetas completas y elige cómo quieres presentarte.")}</span></span>
              <span className="text-xs font-semibold text-primary shrink-0 inline-flex items-center" data-testid="cards-examples-all">{__t("Ver ejemplos")}<ChevronRight className="w-4 h-4" /></span>
            </Link>
            <p className="text-xs font-semibold text-muted-foreground mb-2">{__t("Mis tarjetas")}</p>

            {/* Cards Display */}
            {cards.length === 0 ? (
              <div className="text-center py-12">
                <CreditCard className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
                <p className="text-muted-foreground">{__t("No tienes tarjetas aun")}</p>
                <Button className="mt-4 rounded-full" onClick={() => navigate("/cards/new")}>
                  <Plus className="w-4 h-4 mr-2" />
                  {__t("Crear tarjeta")}
                </Button>
              </div>
            ) : cardViewMode === "compact" ? (
              /* Compact: 3 cols, smallest */
              <div className="grid grid-cols-3 gap-2">
                {cards.map(card => (
                  <div key={card.id}
                    className="glass-card rounded-xl overflow-hidden cursor-pointer active:scale-[0.96] transition-all"
                    onPointerDown={() => handleCardPress(card)}
                    onPointerUp={() => handleCardRelease(card)}
                    onPointerLeave={() => clearTimeout(longPressRef.current)}
                    data-testid={`profile-compact-card-${card.id}`}
                  >
                    <div className="h-16 relative" style={{ background: card.banner_url ? undefined : `linear-gradient(135deg, ${card.background_color || '#f97316'}, ${card.background_color || '#ea580c'}dd)` }}>
                      {card.banner_url && <img src={card.banner_url} alt="" className="absolute inset-0 w-full h-full object-cover" />}
                      <DraftBadge card={card} className="absolute top-1 left-1 max-w-[92%]" />
                    </div>
                    <div className="p-2">
                      <h4 className="text-[10px] font-bold truncate">{card.title || (card.is_draft ? __t("Sin título") : __t("Tarjeta"))}</h4>
                      <div className="flex items-center justify-between mt-1">
                        <span className="text-[8px] text-muted-foreground flex items-center gap-0.5"><Eye className="w-2 h-2" />{card.views || 0}</span>
                        <CardRowActions card={card} size="xs" onEdit={(c) => navigate(`/cards/${c.id}/edit`)} onShare={handleShareCard} onDelete={handleDeleteCard} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : cardViewMode === "grid" ? (
              /* Grid: 2 cols, medium */
              <div className="grid grid-cols-2 gap-3">
                {cards.map(card => (
                  <div key={card.id}
                    className="glass-card rounded-xl overflow-hidden cursor-pointer active:scale-[0.97] transition-all hover:shadow-lg"
                    onPointerDown={() => handleCardPress(card)}
                    onPointerUp={() => handleCardRelease(card)}
                    onPointerLeave={() => clearTimeout(longPressRef.current)}
                    data-testid={`profile-grid-card-${card.id}`}
                  >
                    <div className="h-24 relative overflow-hidden rounded-t-xl" style={{ backgroundColor: card.background_color || '#f97316' }}>
                      {card.banner_url ? (
                        <img src={card.banner_url} alt="" className="absolute inset-0 w-full h-full object-cover" />
                      ) : (
                        <div className="absolute inset-0" style={{ background: `linear-gradient(135deg, ${card.background_color || '#f97316'}, ${card.background_color || '#ea580c'}dd)` }} />
                      )}
                      <div className="absolute top-2 left-2 flex items-center gap-1 max-w-[94%]">
                        <span className="px-1.5 py-0.5 rounded-full text-[9px] font-medium text-white bg-black/40" data-testid={`card-type-label-${card.id}`}>{__t(cardTypeLabel(card.card_type))}</span>
                        <DraftBadge card={card} className="truncate" />
                      </div>
                    </div>
                    <div className="p-2.5">
                      <h3 className="font-bold text-xs truncate">{card.title}</h3>
                      {card.subtitle && <p className="text-[10px] text-muted-foreground truncate">{card.subtitle}</p>}
                      <div className="flex items-center justify-between mt-2">
                        <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                          <span className="flex items-center gap-0.5"><Eye className="w-2.5 h-2.5" />{card.views || 0}</span>
                          <span className={card.is_public ? "text-green-500" : "text-yellow-500"}>{card.is_public ? __t("Pub") : __t("Priv")}</span>
                        </div>
                        <CardRowActions card={card} onEdit={(c) => navigate(`/cards/${c.id}/edit`)} onShare={handleShareCard} onDelete={handleDeleteCard} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              /* List: compact rows — with drag-to-reorder support */
              reorderMode ? (
                <DraggableList
                  items={cards}
                  onReorder={handleReorder}
                  keyExtractor={(card) => card.id}
                  className="space-y-2"
                  renderItem={(card) => (
                    <div
                      className="glass-card rounded-xl p-2.5 flex items-center gap-2.5 transition-all"
                      data-testid={`profile-list-card-${card.id}`}
                    >
                      {card.avatar_url ? (
                        <div className="w-10 h-10 rounded-lg overflow-hidden flex-shrink-0">
                          <img src={card.avatar_url} alt="" className="w-full h-full object-cover" />
                        </div>
                      ) : (
                        <div className="w-10 h-10 rounded-lg flex items-center justify-center text-white font-bold text-sm flex-shrink-0"
                          style={{ backgroundColor: card.background_color || '#f97316' }}>
                          {card.title?.charAt(0) || "?"}
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <h3 className="font-bold text-xs truncate flex items-center gap-1.5">{card.title}<DraftBadge card={card} /></h3>
                        <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                          <span data-testid={`card-type-label-${card.id}`}>{__t(cardTypeLabel(card.card_type))}</span>
                          <span><Eye className="w-2.5 h-2.5 inline" /> {card.views || 0}</span>
                          <span className={card.is_public ? "text-green-500" : "text-yellow-500"}>{card.is_public ? __t("Pub") : __t("Priv")}</span>
                        </div>
                      </div>
                    </div>
                  )}
                />
              ) : (
                <div className="space-y-2">
                  {cards.map(card => (
                    <div key={card.id}
                      className="glass-card rounded-xl p-2.5 flex items-center gap-2.5 cursor-pointer active:bg-muted/50 transition-all"
                      onPointerDown={() => handleCardPress(card)}
                      onPointerUp={() => handleCardRelease(card)}
                      onPointerLeave={() => clearTimeout(longPressRef.current)}
                      data-testid={`profile-list-card-${card.id}`}
                    >
                      {card.avatar_url ? (
                        <div className="w-10 h-10 rounded-lg overflow-hidden flex-shrink-0">
                          <img src={card.avatar_url} alt="" className="w-full h-full object-cover" />
                        </div>
                      ) : (
                        <div className="w-10 h-10 rounded-lg flex items-center justify-center text-white font-bold text-sm flex-shrink-0"
                          style={{ backgroundColor: card.background_color || '#f97316' }}>
                          {card.title?.charAt(0) || "?"}
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <h3 className="font-bold text-xs truncate flex items-center gap-1.5">{card.title}<DraftBadge card={card} /></h3>
                        <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                          <span data-testid={`card-type-label-${card.id}`}>{__t(cardTypeLabel(card.card_type))}</span>
                          <span><Eye className="w-2.5 h-2.5 inline" /> {card.views || 0}</span>
                          <span className={card.is_public ? "text-green-500" : "text-yellow-500"}>{card.is_public ? __t("Pub") : __t("Priv")}</span>
                        </div>
                      </div>
                      <CardRowActions card={card} size="lg" onEdit={(c) => navigate(`/cards/${c.id}/edit`)} onShare={handleShareCard} onDelete={handleDeleteCard} />
                    </div>
                  ))}
                </div>
              )
            )}

            {/* Card Preview Modal */}
            <CardPreviewModal card={previewCard} isOpen={!!previewCard} onClose={() => setPreviewCard(null)} />
          </div>
        )}

        {/* Saved */}
        {activeTab === "saved" && (
          <div className="text-center py-12">
            <Bookmark className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground">{__t("No hay posts guardados")}</p>
          </div>
        )}

        {/* Albums */}
        {activeTab === "series" && <SeriesList userId={user?.id} token={token} own />}
        {activeTab === "albums" && (
          <div data-testid="albums-tab-content">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-sm">{albums.length} album{albums.length !== 1 ? 'es' : ''}</h3>
              <Button size="sm" variant="outline" onClick={() => navigate("/albums")} data-testid="manage-albums-btn">
                <Plus className="w-3.5 h-3.5 mr-1" />
                {__t("Gestionar")}
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {/* Pinned virtual album: "Me gusta" (posts the user liked) */}
              <button
                onClick={() => setShowMyLiked(true)}
                className="group relative aspect-square rounded-xl overflow-hidden bg-gradient-to-br from-pink-500 via-orange-500 to-rose-500 border border-orange-200 hover:shadow-lg hover:shadow-orange-500/30 transition-all"
                data-testid="album-card-me-gusta"
              >
                <div className="absolute inset-0 grid place-items-center">
                  <div className="grid place-items-center w-16 h-16 rounded-full bg-white/20 backdrop-blur-sm group-hover:scale-110 transition-transform">
                    <Heart className="w-8 h-8 text-white fill-white drop-shadow" />
                  </div>
                </div>
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-3 pt-8 text-left">
                  <div className="flex items-center gap-1.5">
                    <Heart className="w-3 h-3 text-white/80 fill-white/80" />
                    <span className="text-white text-sm font-bold truncate">{__t("Me gusta")}</span>
                  </div>
                  <span className="text-white/80 text-[10px]">{myLikedCount} publicaci{myLikedCount === 1 ? "ón" : "ones"}</span>
                </div>
                <div className="absolute top-2 right-2 px-1.5 py-0.5 rounded-full bg-white/30 backdrop-blur-sm">
                  <span className="text-[9px] font-bold text-white tracking-wider">{__t("AUTO")}</span>
                </div>
              </button>

              {albums.length === 0 && (
                <button
                  onClick={() => navigate("/albums")}
                  className="aspect-square rounded-xl border-2 border-dashed border-orange-300 bg-orange-50/30 hover:bg-orange-50 hover:border-orange-400 transition-colors grid place-items-center"
                  data-testid="album-create-empty"
                >
                  <div className="text-center px-3">
                    <Plus className="w-7 h-7 text-orange-500 mx-auto mb-1.5" />
                    <p className="text-xs font-semibold text-orange-700">{__t("Crear álbum")}</p>
                  </div>
                </button>
              )}

              {albums.map((album) => (
                <button
                  key={album.id}
                  onClick={() => navigate(`/albums?open=${album.id}`)}
                  className="group relative aspect-square rounded-xl overflow-hidden bg-muted border hover:shadow-lg transition-all"
                  data-testid={`album-card-${album.id}`}
                >
                  {album.photos?.length > 0 ? (
                    <img src={album.photos[0].url} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-muted">
                      <FolderOpen className="w-8 h-8 text-muted-foreground" />
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-3 pt-8">
                    <div className="flex items-center gap-1.5">
                      {album.is_public ? (
                        <Globe className="w-3 h-3 text-white/70" />
                      ) : (
                        <Shield className="w-3 h-3 text-white/70" />
                      )}
                      <span className="text-white text-sm font-semibold truncate">{album.name}</span>
                    </div>
                    <span className="text-white/60 text-[10px]">{album.photos?.length || 0} fotos</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Followers/Following Modal */}
      {showFollowers && (
        <div className="fixed inset-0 z-[60] bg-black/50 flex items-end sm:items-center justify-center" onClick={() => setShowFollowers(null)}>
          <div className="bg-card w-full max-w-md rounded-t-2xl sm:rounded-2xl max-h-[70vh] flex flex-col animate-in slide-in-from-bottom" onClick={e => e.stopPropagation()} data-testid="followers-modal">
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="font-bold">{showFollowers === "followers" ? __t("Seguidores") : __t("Siguiendo")}</h3>
              <Button variant="ghost" size="icon" onClick={() => setShowFollowers(null)}>
                <X className="w-5 h-5" />
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto p-2">
              {listLoading ? (
                <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
              ) : (
                (showFollowers === "followers" ? followersList : followingList).length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground text-sm">
                    {showFollowers === "followers" ? __t("Aun no tienes seguidores") : __t("No sigues a nadie")}
                  </div>
                ) : (
                  (showFollowers === "followers" ? followersList : followingList).map(u => (
                    <Link
                      key={u.id}
                      to={`/profile/${u.id}`}
                      onClick={() => setShowFollowers(null)}
                      className="flex items-center gap-3 p-3 rounded-xl hover:bg-muted transition-colors"
                    >
                      {u.avatar_url ? (
                        <img src={u.avatar_url} alt="" className="w-10 h-10 rounded-full object-cover" />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold">
                          {(u.name || "U")[0].toUpperCase()}
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-sm truncate">{u.name || "Usuario"}</p>
                        {u.bio && <p className="text-xs text-muted-foreground truncate">{u.bio}</p>}
                      </div>
                    </Link>
                  ))
                )
              )}
            </div>
          </div>
        </div>
      )}

      {/* Active 24h story viewer (opens from clicking the story ring around avatar) */}
      {openedStories && (
        <BrunoStoryViewer
          userStories={openedStories}
          allUsers={[]}
          onClose={closeStories}
        />
      )}

      {/* Likes modal — shows people who LIKED MY posts, grouped by liker */}
      <LikesModal open={showLikes} onClose={() => setShowLikes(false)} />

      {/* "Me gusta" virtual album — posts the user has liked, grouped by author */}
      <MyLikedPostsModal open={showMyLiked} onClose={() => setShowMyLiked(false)} />
    </div>
  );
};

export default MyProfilePage;

/** Botón «Vista» que abre un mini menú para elegir cómo se ven tus B-Cards (no se sale de la pantalla). */
function CardViewMenu({ mode, onChange }) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const ref = useRef(null);
  const toggle = () => {
    const r = ref.current?.getBoundingClientRect();
    // abre hacia arriba si abajo no cabe (la barra inferior tapa ~90 px)
    if (r) setUp(r.bottom + 220 > window.innerHeight - 90 && r.top > 240);
    setOpen((v) => !v);
  };
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  const opts = [
    { id: "compact", Icon: LayoutGrid, label: __t("Compacta"), hint: __t("3 por fila, más pequeñas") },
    { id: "grid", Icon: Grid3X3, label: __t("Cuadrícula"), hint: __t("2 por fila") },
    { id: "list", Icon: ListIcon, label: __t("Lista"), hint: __t("Una debajo de otra, con detalles") },
  ];
  const cur = opts.find((o) => o.id === mode) || opts[1];
  return (
    <div className="relative ml-auto shrink-0" ref={ref}>
      <Button size="sm" variant="outline" className="rounded-full ca-btn" onClick={toggle} aria-haspopup="menu" aria-expanded={open} aria-label={__t("Cómo ver tus B-Cards")} title={__t("Cómo ver tus B-Cards")} data-testid="cards-view-menu-btn">
        <cur.Icon className="w-3.5 h-3.5" />
        <span className="ca-label">{__t("Vista")}</span>
        <ChevronDown className={`ca-label w-3.5 h-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
      </Button>
      {open && (
        <div role="menu" className={`absolute right-0 ${up ? "bottom-full mb-2" : "top-full mt-2"} z-[60] w-60 max-w-[calc(100vw-2rem)] rounded-2xl border border-border/60 bg-card/95 backdrop-blur-xl shadow-xl p-1.5`} data-testid="cards-view-menu">
          <p className="px-2.5 pt-1.5 pb-1 text-[11px] font-semibold text-muted-foreground">{__t("Cómo ver tus B-Cards")}</p>
          {opts.map(({ id, Icon, label, hint }) => (
            <button key={id} type="button" role="menuitemradio" aria-checked={mode === id} onClick={() => { onChange(id); setOpen(false); }}
              className={`w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${mode === id ? "bg-primary/10 text-primary" : "hover:bg-muted"}`} data-testid={`profile-view-${id}`}>
              <Icon className="w-4 h-4 shrink-0" />
              <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{label}</span><span className="block text-[11px] text-muted-foreground truncate">{hint}</span></span>
              {mode === id && <Check className="w-4 h-4 shrink-0" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
