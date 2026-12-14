import { playSound } from "@/lib/sounds";
import React, { useState, useEffect } from "react";
import BrunoLoader from "@/components/bruno/BrunoLoader";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import axios from "axios";
import { ArrowLeft, Check, Copy, Download, Share2 } from "lucide-react";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { saveToDevice } from "@/native/files";
import { t as __t } from "@/contexts/LanguageContext";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const QRCodePage = () => {
  const { cardId } = useParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  const [qrData, setQrData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetchQRCode();
  }, [cardId]);

  const fetchQRCode = async () => {
    try {
      const response = await axios.get(`${API}/cards/${cardId}/qr`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      setQrData(response.data);
    } catch (error) {
      brunoToast.error(__t("Error al generar el código QR"));
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = () => saveToDevice(qrData.qr_code, `bruno-qr-${cardId}.png`, { title: __t("Mi QR de BRUNO") }).catch(() => {});

  // «Copiar enlace»: copia exactamente el enlace que codifica el QR (mismo destino)
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(qrData.card_url);
    } catch {
      const ta = document.createElement("textarea"); ta.value = qrData.card_url; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); playSound("copiarEnlace"); } catch { /* ignore */ } ta.remove();
    }
    setCopied(true); brunoToast.success(__t("Enlace copiado")); setTimeout(() => setCopied(false), 1800);
  };

  const handleShare = async () => {
    playSound("compartirBCard");
    if (navigator.share) {
      try {
        await navigator.share({
          title: __t("Mi tarjeta BRUNO"),
          text: __t("Escanea este código QR para ver mi tarjeta"),
          url: qrData.card_url,
        });
      } catch (err) {
        // share cancelled or unsupported
      }
    } else {
      handleCopy();
    }
  };

  if (loading) {
    return (
      <BrunoLoader message="Generando código QR…" />
    );
  }
  if (!qrData) {
    return (
      <div className="min-h-screen grid place-items-center p-6 text-center">
        <div className="space-y-3"><p className="font-semibold">{__t("No se pudo generar el código QR")}</p><Button onClick={() => { setLoading(true); fetchQRCode(); }}>{__t("Reintentar")}</Button></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card/50 backdrop-blur-xl">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => navigate("/my-profile")}>
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div>
            <h1 className="text-xl font-bold">{__t("Código QR")}</h1>
            <p className="text-sm text-muted-foreground">{__t("Comparte tu tarjeta digital")}</p>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-6 py-8">
        <Card>
          <CardHeader className="text-center">
            <CardTitle>{__t("Código QR de tu tarjeta")}</CardTitle>
            <CardDescription>
              {__t("Escanea este código para acceder a tu tarjeta digital")}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center space-y-6">
            {/* QR Code */}
            <div className="p-8 bg-white rounded-2xl shadow-lg">
              <img src={qrData.qr_code} alt={__t("QR Code")} className="w-64 h-64" />
            </div>

            {/* URL: es el mismo enlace que abre el QR; tocarlo lo copia */}
            <button type="button" onClick={handleCopy} className="w-full flex items-center gap-3 p-3 pl-4 rounded-2xl bg-muted text-left" data-testid="qr-copy-row" aria-label={__t("Copiar enlace")}>
              <span className="flex-1 min-w-0 text-sm text-muted-foreground truncate">{qrData.card_url.replace(/^https?:\/\//, "")}</span>
              <span className="shrink-0 inline-flex items-center gap-1.5 text-sm font-semibold text-[#B34700] dark:text-primary">{copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}{copied ? __t("Copiado") : __t("Copiar enlace")}</span>
            </button>

            {/* Actions */}
            <div className="flex gap-3 w-full">
              <Button onClick={handleDownload} className="flex-1">
                <Download className="w-4 h-4 mr-2" />
                {__t("Descargar QR")}
              </Button>
              <Button onClick={handleShare} variant="outline" className="flex-1">
                <Share2 className="w-4 h-4 mr-2" />
                {__t("Compartir")}
              </Button>
            </div>

            {/* Info */}
            <div className="text-center space-y-2">
              <p className="text-sm text-muted-foreground">
                {__t("Este código QR dirige a tu tarjeta digital.")}
              </p>
              <p className="text-sm text-muted-foreground">
                {__t("Puedes imprimirlo en tarjetas físicas, folletos o cualquier material.")}
              </p>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
};

export default QRCodePage;
