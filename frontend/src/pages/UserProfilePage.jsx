import React, { useState, useEffect, useCallback } from "react";
import { ProfileSkeleton } from "@/components/bruno/Skeletons";
import { OfficialBadge } from "@/components/OfficialBadge";
import { RankingBadge } from "@/components/octo/RankingBadge";
import { RankingHistoryStrip } from "@/components/octo/RankingHistoryStrip";
import { useShareHit } from "@/lib/shareStats";
import { useParams, Link, useNavigate } from "react-router-dom";
import { SeriesList } from "@/components/series/SeriesList";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import PostCard from "@/components/PostCard";
import axios from "axios";
import { 
  Film,
  ArrowLeft, 
  MapPin, 
  Link as LinkIcon, 
  Calendar,
  MessageCircle,
  UserPlus,
  UserCheck,
  UserMinus,
  Grid3X3,
  Bookmark,
  Settings,
  Loader2,
  Mail,
  MoreHorizontal,
  ShieldOff,
  ShieldAlert,
  Flag,
  X,
  CreditCard,
  Eye,
  Minimize2,
  Phone,
  Video, ListVideo } from "lucide-react";
import { useNavScroll } from "@/contexts/NavScrollContext";
import LocationShareSheet from "@/components/bruno/LocationShareSheet";
import SeriesHighlights from "@/components/series/SeriesHighlights";
import ProfileTabs from "@/components/profile/ProfileTabs";
import { t as __t, getLanguage, dateLocale } from "@/contexts/LanguageContext";
import { HiveLogo } from "@/components/hive/HiveLogo";
import { openHiveChatWith } from "@/lib/hive";
import { CommunityPanel } from "@/components/community/CommunityPanel";
import { TopFansStrip } from "@/components/community/TopFansStrip";
import { GroupsStrip } from "@/components/community/GroupsStrip";
import ReportContentModal from "@/components/ReportContentModal";
import BrunoAvatar from "@/components/bruno/BrunoAvatar";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

const UserProfilePage = () => {
  const { userId } = useParams();
  const navigate = useNavigate();
  const { user: currentUser, token } = useAuth();
  const { addMinimizedItem } = useNavScroll();
  
  const [profile, setProfile] = useState(null);
  const [posts, setPosts] = useState([]);
  const [cards, setCards] = useState([]);
  const [loading, setLoading] = useState(true);
  useShareHit("profile");
  const [activeTab, setActiveTab] = useState(() => { const t = new URLSearchParams(window.location.search).get("tab"); return ["posts", "media", "cards", "series"].includes(t) ? t : "media"; });
  const [isFollowing, setIsFollowing] = useState(false);
  const [isBlocked, setIsBlocked] = useState(false);
  const [blockedByThem, setBlockedByThem] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [followLoading, setFollowLoading] = useState(false);
  const [blockLoading, setBlockLoading] = useState(false);
  const [locShareOpen, setLocShareOpen] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showFollowers, setShowFollowers] = useState(null); // 'followers' | 'following' | null
  const [followersList, setFollowersList] = useState([]);
  const [followingList, setFollowingList] = useState([]);
  const [listLoading, setListLoading] = useState(false);

  const isOwnProfile = currentUser?.id === userId;

  const fetchProfile = useCallback(async () => {
    try {
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const response = await axios.get(`${API}/users/${userId}/profile`, { headers });
      setProfile(response.data);
      setIsFollowing(response.data.is_following || false);
      setIsBlocked(response.data.is_blocked_by_me || false);
      setBlockedByThem(response.data.is_blocked_by_them || false);
    } catch (error) {
      console.warn("UserProfilePage: fetchProfile failed", error);
    }
  }, [userId, token]);

  const fetchUserPosts = useCallback(async () => {
    try {
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const response = await axios.get(`${API}/users/${userId}/posts`, { headers });
      const d = response.data;
      setPosts(Array.isArray(d) ? d : (Array.isArray(d?.posts) ? d.posts : Array.isArray(d?.items) ? d.items : []));
    } catch (error) {
      console.warn("UserProfilePage: fetchUserPosts failed", error);
    }
  }, [userId, token]);

  const fetchUserCards = useCallback(async () => {
    try {
      // Siempre las tarjetas PÚBLICAS del perfil visitado (nunca las del visitante vía cookie de sesión).
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const response = await axios.get(`${API}/users/${userId}/cards`, { headers });
      setCards(Array.isArray(response.data) ? response.data.filter(c => c.user_id === userId && c.is_public && !c.is_draft) : []);
    } catch (error) {
      setCards([]);
    }
  }, [userId, token]);

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      await Promise.all([fetchProfile(), fetchUserPosts(), fetchUserCards()]);
      setLoading(false);
    };
    loadData();
  }, [fetchProfile, fetchUserPosts, fetchUserCards]);

  // Redirect to own profile
  useEffect(() => {
    if (isOwnProfile) navigate("/my-profile", { replace: true });
  }, [isOwnProfile, navigate]);

  const handleFollow = async () => {
    if (!token) { navigate("/login"); return; }
    setFollowLoading(true);
    try {
      const res = await axios.post(`${API}/users/${userId}/follow`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setIsFollowing(res.data.following);
      setProfile(prev => ({
        ...prev,
        followers_count: res.data.following ? prev.followers_count + 1 : prev.followers_count - 1
      }));
      fetchUserPosts();
    } catch (error) {
      const d = error?.response?.data?.detail;
      const { brunoToast } = await import("@/components/bruno/BrunoToast");
      brunoToast.error((typeof d === "string" ? d : d?.message) || __t("No se pudo seguir"));
    } finally {
      setFollowLoading(false);
    }
  };

  const handleBlock = async () => {
    if (!token) { navigate("/login"); return; }
    setBlockLoading(true);
    try {
      const res = await axios.post(`${API}/users/${userId}/block`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setIsBlocked(res.data.blocked);
      if (res.data.blocked) setIsFollowing(false);
      setShowMenu(false);
    } catch (error) {
      console.warn("UserProfilePage: block failed", error);
    } finally {
      setBlockLoading(false);
    }
  };

  const handleStartChat = async () => {
    if (!token) { navigate("/login"); return; }
    try {
      const response = await axios.post(`${API}/chats?participant_id=${userId}`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      navigate(`/chat/${response.data.id}`);
    } catch (error) {
      console.warn("UserProfilePage: start chat failed", error);
    }
  };

  const handleReport = () => {
    setShowMenu(false);
    setReportOpen(true);
  };

  const loadFollowersList = async (type) => {
    setShowFollowers(type);
    setListLoading(true);
    try {
      const res = await axios.get(`${API}/users/${userId}/${type}`);
      const list = Array.isArray(res.data) ? res.data : (Array.isArray(res.data?.users) ? res.data.users : Array.isArray(res.data?.items) ? res.data.items : []);
      if (type === "followers") setFollowersList(list);
      else setFollowingList(list);
    } catch (e) {
      console.warn("UserProfilePage: load followers list failed", e);
    } finally {
      setListLoading(false);
    }
  };

  const handleLikeUpdate = (postId, data) => {
    setPosts(posts.map(p => p.id === postId ? { ...p, is_liked: data.liked, likes_count: data.likes_count } : p));
  };

  const handlePostDelete = (postId) => {
    setPosts(posts.filter(p => p.id !== postId));
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString(dateLocale(), { month: "long", year: "numeric" });
  };

  if (loading) {
    return <ProfileSkeleton />;
  }

  if (!profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Card className="p-8 text-center">
          <h2 className="text-xl font-bold mb-2">{__t("Usuario no encontrado")}</h2>
          <p className="text-muted-foreground mb-4">{__t("Este perfil no existe o ha sido eliminado.")}</p>
          <Link to="/feed"><Button>{__t("Volver al Feed")}</Button></Link>
        </Card>
      </div>
    );
  }

  if (blockedByThem && !isBlocked) {
    return (
      <div className="min-h-screen bg-background pb-20" data-testid="profile-unavailable">
        <header className="border-b bg-card/50 backdrop-blur-xl sticky top-0 z-50">
          <div className="max-w-3xl mx-auto px-4 py-3 flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => navigate(-1)} data-testid="profile-back-btn"><ArrowLeft className="w-5 h-5" /></Button>
            <h1 className="font-bold">{__t("Perfil no disponible")}</h1>
          </div>
        </header>
        <div className="max-w-3xl mx-auto px-4 py-20 text-center">
          <ShieldOff className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-lg font-bold mb-2">{__t("Este perfil no está disponible")}</h2>
          <p className="text-muted-foreground mb-6">{__t("No puedes ver este contenido ni interactuar con esta cuenta.")}</p>
          <Link to="/feed"><Button variant="outline">{__t("Volver al Feed")}</Button></Link>
        </div>
      </div>
    );
  }

  if (isBlocked) {
    return (
      <div className="min-h-screen bg-background pb-20">
        <header className="border-b bg-card/50 backdrop-blur-xl sticky top-0 z-50">
          <div className="max-w-3xl mx-auto px-4 py-3 flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <h1 className="font-bold">{profile.display_name || profile.name}</h1>
          </div>
        </header>
        <div className="max-w-3xl mx-auto px-4 py-20 text-center">
          <ShieldOff className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-lg font-bold mb-2">{__t("Has bloqueado a este usuario")}</h2>
          <p className="text-muted-foreground mb-6">{__t("El bloqueo es mutuo: ninguno ve el perfil ni el contenido del otro, y no puede comentarte, seguirte ni escribirte.")}</p>
          <Button variant="outline" onClick={handleBlock} disabled={blockLoading}>
            {blockLoading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <ShieldOff className="w-4 h-4 mr-2" />}
            {__t("Desbloquear")}
          </Button>
        </div>
      </div>
    );
  }

  const mediaFromPosts = posts.filter(p => (p.media && p.media.length > 0) || p.image_url || p.video_url);

  return (
    <div className="min-h-screen bg-background pb-20 profile-shell">
      {/* Header */}
      <header className="border-b bg-card/50 backdrop-blur-xl sticky top-0 z-50">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => navigate(-1)} data-testid="profile-back-btn">
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <Button variant="ghost" size="icon" onClick={() => {
              addMinimizedItem({
                id: userId,
                itemType: 'profile',
                title: profile.display_name || profile.name || '',
                thumbnail: profile.avatar_url || null,
              });
              navigate(-1);
            }} data-testid="profile-minimize-btn" title={__t("Minimizar perfil")}>
              <Minimize2 className="w-4 h-4" />
            </Button>
            <div>
              <h1 className="font-bold text-sm">{profile.display_name || profile.name}</h1>
              <p className="text-[11px] text-muted-foreground">{posts.length} {__t("publicaciones")}</p>
            </div>
          </div>
          {/* Menu */}
          {!isOwnProfile && token && (
            <div className="relative">
              <Button variant="ghost" size="icon" onClick={() => setShowMenu(!showMenu)} data-testid="profile-menu-btn">
                <MoreHorizontal className="w-5 h-5" />
              </Button>
              {showMenu && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setShowMenu(false)} />
                  <div className="absolute right-0 top-10 z-50 bg-card border rounded-xl shadow-xl w-52 py-1 animate-in fade-in zoom-in-95" data-testid="profile-menu-dropdown">
                    <button onClick={handleBlock} className="w-full px-4 py-2.5 text-left text-sm flex items-center gap-3 hover:bg-muted transition-colors" data-testid="block-user-btn">
                      <ShieldAlert className="w-4 h-4 text-red-500" />
                      <span>{isBlocked ? __t("Desbloquear") : __t("Bloquear usuario")}</span>
                    </button>
                    <button onClick={handleReport} className="w-full px-4 py-2.5 text-left text-sm flex items-center gap-3 hover:bg-muted transition-colors" data-testid="report-user-btn">
                      <Flag className="w-4 h-4 text-yellow-500" />
                      <span>{__t("Reportar usuario")}</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Profile Header */}
      <div className="max-w-3xl mx-auto">
        {/* Banner */}
        <div 
          className="h-32 sm:h-44 bg-gradient-to-r from-primary/20 to-primary/10"
          style={profile.banner_url ? { 
            backgroundImage: `url(${profile.banner_url})`,
            backgroundSize: "cover",
            backgroundPosition: "center"
          } : {}}
        />

        {/* Profile Info */}
        <div className="px-4 pb-4">
          <div className="flex flex-wrap justify-between items-end gap-y-3 -mt-14 mb-4" data-testid="profile-head-row">
            <div className="relative">
              {profile.avatar_url ? (
                <div className="rounded-full bg-background p-1" data-testid="profile-avatar">
                  <BrunoAvatar userId={userId} src={profile.avatar_url} name={profile.display_name || profile.name} size={88} thickness={3} tapMenu />
                </div>
              ) : (
                <div className="w-24 h-24 rounded-full border-4 border-background bg-primary/20 flex items-center justify-center text-primary text-3xl font-bold">
                  {(profile.display_name || profile.name || "U")[0].toUpperCase()}
                </div>
              )}
            </div>

            {/* Action buttons */}
            {!isOwnProfile && token && (
              <div className="flex items-center gap-1.5 sm:gap-2 ml-auto max-w-full flex-wrap justify-end" data-testid="profile-actions">
                <Button variant="ghost" size="icon" onClick={handleStartChat} title={__t("Mensaje")} data-testid="profile-chat-btn">
                  <Mail className="w-5 h-5" />
                </Button>
                <Button variant="ghost" size="icon" onClick={() => openHiveChatWith(profile.username || profile.handle)} title={__t("Escribir en HIVE")} aria-label={__t("Escribir en HIVE")} className="hover:bg-[#F4B701]/15" data-testid="profile-hive-chat-btn">
                  <HiveLogo className="w-[22px] h-[22px]" />
                </Button>
                <Button variant="ghost" size="icon" onClick={() => setLocShareOpen(true)} title={__t("Compartir ubicación")} data-testid="profile-share-location-btn">
                  <MapPin className="w-5 h-5" />
                </Button>
                <Button variant="ghost" size="icon" onClick={() => window.dispatchEvent(new CustomEvent("bruno:start-call", { detail: { user_id: userId, type: "audio", peer_name: profile.display_name || profile.name, peer_avatar: profile.avatar_url } }))} title={__t("Llamar")} data-testid="profile-call-audio-btn">
                  <Phone className="w-5 h-5" />
                </Button>
                <Button variant="ghost" size="icon" onClick={() => window.dispatchEvent(new CustomEvent("bruno:start-call", { detail: { user_id: userId, type: "video", peer_name: profile.display_name || profile.name, peer_avatar: profile.avatar_url } }))} title={__t("Videollamada")} data-testid="profile-call-video-btn">
                  <Video className="w-5 h-5" />
                </Button>
                <Button
                  variant={isFollowing ? "outline" : "default"}
                  size="sm"
                  onClick={handleFollow}
                  disabled={followLoading}
                  className="rounded-full px-5"
                  data-testid="profile-follow-btn"
                >
                  {followLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : isFollowing ? (
                    <>
                      <UserCheck className="w-4 h-4 mr-1.5" />
                      {__t("Siguiendo")}
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-4 h-4 mr-1.5" />
                      {__t("Seguir")}
                    </>
                  )}
                </Button>
              </div>
            )}
          </div>

          {/* Name & Username */}
          <div className="mb-2">
            <h2 className="text-lg font-bold flex items-center gap-2 flex-wrap" data-testid="profile-name">{profile.display_name || profile.name}<OfficialBadge show={profile.is_official} /><RankingBadge badge={profile.ranking_badge} /></h2>
            <p className="text-sm text-muted-foreground" data-testid="profile-handle">@{profile.handle || profile.username || profile.email?.split("@")[0]}</p>
          </div>

          {/* Bio */}
          {profile.bio && <p className="text-sm mb-3">{profile.bio}</p>}
          <RankingHistoryStrip userId={userId} className="mb-3 !mt-0" />
          {!isOwnProfile && <CommunityPanel userId={userId} isFollowing={isFollowing} />}
          <TopFansStrip userId={userId} className="mb-3" />
          <GroupsStrip userId={userId} className="mb-3" />

          {/* Meta Info */}
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground mb-3">
            {profile.location && (
              <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5" />{profile.location}</span>
            )}
            {profile.website && (
              <a href={profile.website} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-primary hover:underline">
                <LinkIcon className="w-3.5 h-3.5" />{profile.website.replace(/^https?:\/\//, "")}
              </a>
            )}
            <span className="flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />{__t("Se unió en")} {formatDate(profile.created_at)}
            </span>
          </div>

          {/* Stats - clickable */}
          <div className="flex gap-5 text-sm">
            <button onClick={() => loadFollowersList("following")} className="hover:underline" data-testid="profile-following-count">
              <strong>{profile.following_count || 0}</strong>{" "}
              <span className="text-muted-foreground">{__t("Siguiendo")}</span>
            </button>
            <button onClick={() => loadFollowersList("followers")} className="hover:underline" data-testid="profile-followers-count">
              <strong>{profile.followers_count || 0}</strong>{" "}
              <span className="text-muted-foreground">{__t("Seguidores")}</span>
            </button>
          </div>
        </div>

        <SeriesHighlights userId={userId} token={token} />

        {/* Tabs */}
        <ProfileTabs active={activeTab} onChange={setActiveTab} tabs={[
          { id: "media", icon: Film, label: __t("Reels") },
          { id: "posts", icon: Grid3X3, label: __t("Posts") },
          { id: "cards", icon: CreditCard, label: __t("Tarjetas") },
          { id: "series", icon: ListVideo, label: __t("B-Series") },
        ]} />

        {/* Content */}
        <div className="p-4 space-y-4">
          {activeTab === "posts" && (
            posts.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                {__t("Este usuario aun no ha publicado nada.")}
              </div>
            ) : (
              posts.map((post) => (
                <PostCard key={post.id} post={post} onLikeUpdate={handleLikeUpdate} onDelete={handlePostDelete} />
              ))
            )
          )}

          {activeTab === "media" && (
            <div className="grid grid-cols-3 gap-1">
              {mediaFromPosts.length === 0 ? (
                <div className="col-span-3 text-center py-12 text-muted-foreground">{__t("No hay contenido multimedia")}</div>
              ) : (
                mediaFromPosts.map((p) => {
                  const vid = p.video_url || (p.media || []).find((m) => m?.type === "video");
                  const videoUrl = p.video_url || vid?.url;
                  const hasImages = (p.media || []).some((m) => m && m.type !== "video");
                  const thumb = p.thumbnail_url || p.image_url || vid?.thumbnail_url || (p.media || []).find((m) => m?.type !== "video")?.url;
                  return (
                    <button type="button" key={p.id} onClick={() => navigate(videoUrl && !hasImages ? `/reels?id=${p.id}` : `/post/${p.id}`)} className="aspect-square bg-muted rounded overflow-hidden relative hover:opacity-90 transition-opacity text-left" data-testid={`user-media-${p.id}`}>
                      {thumb ? <img src={thumb} alt="" className="w-full h-full object-cover" loading="lazy" /> : videoUrl ? <video src={videoUrl} muted playsInline preload="metadata" className="w-full h-full object-cover" /> : <div className="w-full h-full p-2 text-[10px] line-clamp-4">{p.content}</div>}
                      {videoUrl && <span className="absolute top-1 right-1 rounded-full bg-black/55 text-white text-[9px] px-1.5 py-0.5">{__t("Video")}</span>}
                      {(p.media || []).length > 1 && <span className="absolute bottom-1 right-1 rounded-full bg-black/55 text-white text-[9px] px-1.5 py-0.5">{p.media.length}</span>}
                    </button>
                  );
                })
              )}
            </div>
          )}

          {activeTab === "series" && <SeriesList userId={userId} token={token} />}
          {activeTab === "cards" && (
            cards.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <CreditCard className="w-12 h-12 mx-auto mb-3 opacity-50" />
                {__t("Este usuario no tiene tarjetas publicas.")}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {cards.map(card => (
                  <Link key={card.id} to={`/c/${card.id}`} className="block">
                    <div className="border rounded-xl overflow-hidden hover:shadow-md transition-all">
                      <div className="h-24" style={{
                        background: card.banner_url
                          ? `url(${card.banner_url}) center/cover`
                          : `linear-gradient(135deg, ${card.background_color || '#f97316'}, ${card.background_color || '#ea580c'}dd)`,
                      }}>
                        <div className="p-2">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium text-white bg-black/40 backdrop-blur-sm capitalize">
                            {card.card_type || card.type}
                          </span>
                        </div>
                      </div>
                      <div className="p-3">
                        <h3 className="font-bold text-sm truncate">{card.title}</h3>
                        {card.subtitle && <p className="text-xs text-muted-foreground truncate">{card.subtitle}</p>}
                        <div className="flex items-center gap-2 mt-1.5 text-xs text-muted-foreground">
                          <Eye className="w-3 h-3" />{card.views || 0} vistas
                        </div>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )
          )}
        </div>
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
                    {showFollowers === "followers" ? __t("Aun no tiene seguidores") : __t("No sigue a nadie")}
                  </div>
                ) : (
                  (showFollowers === "followers" ? followersList : followingList).map(u => (
                    <button
                      key={u.id}
                      onClick={() => { setShowFollowers(null); navigate(`/profile/${u.id}`); }}
                      className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-muted transition-colors"
                      data-testid={`user-item-${u.id}`}
                    >
                      {u.avatar_url ? (
                        <img src={u.avatar_url} alt="" className="w-10 h-10 rounded-full object-cover" />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold">
                          {(u.name || "U")[0].toUpperCase()}
                        </div>
                      )}
                      <div className="text-left flex-1 min-w-0">
                        <p className="font-semibold text-sm truncate">{u.name || "Usuario"}</p>
                        {u.bio && <p className="text-xs text-muted-foreground truncate">{u.bio}</p>}
                      </div>
                    </button>
                  ))
                )
              )}
            </div>
          </div>
        </div>
      )}

      {/* Location share sheet */}
      {profile && !isOwnProfile && <ReportContentModal isOpen={reportOpen} onClose={() => setReportOpen(false)} contentType="user" contentId={userId} contentTitle={profile.display_name || profile.name} />}
      {profile && !isOwnProfile && (
        <LocationShareSheet
          open={locShareOpen}
          onClose={() => setLocShareOpen(false)}
          toUserId={userId}
          peerName={profile.display_name || profile.name}
        />
      )}
    </div>
  );
};

export default UserProfilePage;
