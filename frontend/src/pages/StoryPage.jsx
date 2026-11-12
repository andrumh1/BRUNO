/* /stories/:storyId — abre una historia desde una notificación (mención, reacción). */
import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import BrunoLoader from "@/components/bruno/BrunoLoader";
import BrunoStoryViewer from "@/components/bruno/BrunoStoryViewer";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

export default function StoryPage() {
  const { storyId } = useParams();
  const navigate = useNavigate();
  const { token, isLoading } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (isLoading) return;
    axios.get(`${API}/stories/${storyId}`, token ? { headers: { Authorization: `Bearer ${token}` } } : {})
      .then((r) => setData(r.data))
      .catch((e) => setError(typeof e.response?.data?.detail === "string" ? e.response.data.detail : __t("La historia ya no está disponible")));
  }, [storyId, token, isLoading]);
  const close = () => (window.history.length > 1 ? navigate(-1) : navigate("/reels", { replace: true }));
  if (error) {
    return (
      <div className="min-h-screen grid place-items-center p-6 text-center" data-testid="story-unavailable">
        <div className="space-y-3"><p className="text-sm text-muted-foreground">{error}</p><Button className="rounded-full" onClick={close} data-testid="story-unavailable-back">{__t("Volver")}</Button></div>
      </div>
    );
  }
  if (!data) return <BrunoLoader />;
  return <BrunoStoryViewer userStories={data} allUsers={[data]} onClose={close} onNavigate={() => close()} />;
}
