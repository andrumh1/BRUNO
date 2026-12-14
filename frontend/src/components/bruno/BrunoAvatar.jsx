/**
 * BrunoAvatar — universal circular avatar with auto story-ring detection.
 *
 *  Usage:
 *    <BrunoAvatar userId={id} src={avatar} name="Carlos" size={48} />
 *
 *  Subscribes to a global "story activity" map (BrunoStoryContext) which keeps
 *  ONE socket-fed map of who has an active 24h story. Publishing a story from
 *  anywhere in the app updates this map instantly, so every avatar (feed,
 *  chat, profile, map pill) lights up its bubble at the same time.
 */
import React, { useCallback } from "react";
import axios from "axios";
import StoryRing from "@/components/bruno/StoryRing";
import { useStoryActivity } from "@/contexts/StoryActivityContext";
import { useAuth } from "@/contexts/AuthContext";
import BrunoStoryViewer from "@/components/bruno/LazyBrunoStoryViewer";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function BrunoAvatar({
  userId,
  src,
  name = "",
  size = 48,
  thickness = 2,
  testId,
  onClick,
  fallback = null,
  tapMenu = false, // perfil: con historia → «Ver historia / Ver foto de perfil»; sin historia → abre la foto de una vez
}) {
  const { activeMap } = useStoryActivity();
  const { token } = useAuth();
  const [storiesData, setStoriesData] = React.useState(null);
  const [menu, setMenu] = React.useState(false);
  const [photo, setPhoto] = React.useState(false);

  const hasActive = !!(userId && activeMap[userId]);

  const openStories = useCallback(async () => {
    if (!userId) return;
    try {
      const res = await axios.get(`${API}/stories/user/${userId}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const stories = res.data || [];
      if (stories.length === 0) return;
      setStoriesData({
        user_id: userId,
        user_name: name || "Usuario",
        avatar_url: src,
        stories,
      });
    } catch (_) { /* swallow */ }
  }, [userId, name, src, token]);

  const fallbackEl = fallback || (
    <div className="w-full h-full grid place-items-center bg-card text-foreground/70" data-testid="avatar-fallback" aria-label={name || "Sin foto"}>
      <span className="bruno-mark w-[64%]" />
    </div>
  );

  const onTapCapture = tapMenu ? (e) => {
    e.preventDefault(); e.stopPropagation();
    if (hasActive && src) setMenu(true);
    else if (hasActive) openStories();
    else if (src) setPhoto(true);
  } : undefined;

  return (
    <>
      <div onClickCapture={onTapCapture} className="contents" data-testid={tapMenu ? "avatar-tap" : undefined}>
      <StoryRing
        hasActive={hasActive}
        size={size}
        thickness={thickness}
        testId={testId}
        onOpen={openStories}
      >
        {src ? (
          <img
            src={src}
            alt={name}
            className="w-full h-full object-cover"
            onClick={onClick}
          />
        ) : (
          fallbackEl
        )}
      </StoryRing>
      </div>
      {menu && (
        <div className="fixed inset-0 z-[10000] bg-black/50 flex items-end sm:items-center justify-center" onClick={() => setMenu(false)} data-testid="avatar-tap-menu">
          <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-[#FBF6F0] dark:bg-[#1C1917] p-3 space-y-2" style={{ paddingBottom: "max(12px, var(--content-bottom, 0px))" }} onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto mb-1 h-1.5 w-10 rounded-full bg-muted-foreground/30" />
            <button type="button" onClick={() => { setMenu(false); openStories(); }} className="w-full h-12 rounded-2xl bg-[#FF7000] text-white font-bold" data-testid="avatar-tap-story">{__t("Ver historia")}</button>
            <button type="button" onClick={() => { setMenu(false); setPhoto(true); }} className="w-full h-12 rounded-2xl bg-card border font-semibold" data-testid="avatar-tap-photo">{__t("Ver foto de perfil")}</button>
          </div>
        </div>
      )}
      {photo && src && (
        <div className="fixed inset-0 z-[10000] bg-black/90 grid place-items-center p-6" onClick={() => setPhoto(false)} data-testid="avatar-photo-viewer">
          <img src={src} alt={name} className="max-w-[min(88vw,520px)] max-h-[80vh] rounded-full aspect-square object-cover shadow-2xl" />
        </div>
      )}

      {storiesData && (
        <BrunoStoryViewer
          userStories={storiesData}
          allUsers={[]}
          onClose={() => setStoriesData(null)}
        />
      )}
    </>
  );
}
