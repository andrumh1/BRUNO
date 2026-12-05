/**
 * Compras en la tienda (Apple App Store / Google Play) dentro de la app Capacitor — Fase 3.
 * El cliente SOLO lanza la compra y entrega el recibo al servidor: el derecho lo concede /api/iap/* tras verificar con la tienda.
 *  iOS:     StoreKit 2 → `jwsRepresentation` → POST /iap/apple/verify → acknowledgePurchase (finish) cuando el servidor concedió.
 *  Android: Play Billing → `purchaseToken` → POST /iap/google/verify (el servidor consume el producto).
 * En la web este módulo es un no-op: la web sigue 100 % Stripe.
 */
import axios from "axios";
import { isNative, platform } from "./capacitor";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const PENDING_KEY = "bruno_iap_pending";
let plugin = null;
let listening = false;

async function load() {
  if (plugin || !isNative()) return plugin;
  try {
    const mod = await import("@capgo/native-purchases");
    plugin = mod.NativePurchases;
  } catch (_) { plugin = null; }
  return plugin;
}

const auth = (token) => ({ headers: { Authorization: `Bearer ${token}` } });
const readPending = () => { try { return JSON.parse(localStorage.getItem(PENDING_KEY) || "null"); } catch (_) { return null; } };
const savePending = (c) => { try { localStorage.setItem(PENDING_KEY, JSON.stringify(c)); } catch (_) { /* ignore */ } };
const clearPending = () => { try { localStorage.removeItem(PENDING_KEY); } catch (_) { /* ignore */ } };

export const storeName = () => (platform() === "ios" ? "App Store" : "Google Play");

export async function storeBillingSupported() {
  const p = await load();
  if (!p) return false;
  try { return !!(await p.isBillingSupported()).isBillingSupported; } catch (_) { return false; }
}

/** Catálogo del servidor (ids de producto por tienda, precios). null si el interruptor está apagado o la tienda no está configurada. */
export async function fetchStoreCatalog(token) {
  try {
    const { data } = await axios.get(`${API}/iap/catalog`, auth(token));
    return data?.stores?.[platform()] ? data : null;
  } catch (_) { return null; }
}

/** Precios localizados de la tienda: { productId: Product } */
export async function storeProducts(ids) {
  const p = await load();
  if (!p || !ids.length) return {};
  try {
    const { products } = await p.getProducts({ productIdentifiers: ids, productType: "inapp" });
    return Object.fromEntries((products || []).map((pr) => [pr.identifier, pr]));
  } catch (_) { return {}; }
}

/** Entrega el recibo al servidor y cierra la transacción en la tienda cuando el derecho quedó concedido. */
export async function claimStoreTransaction({ token, tx, claim }) {
  const p = await load();
  let data;
  if (platform() === "ios") {
    if (!tx?.jwsRepresentation) throw new Error("no_jws");
    data = (await axios.post(`${API}/iap/apple/verify`, { ...claim, signed_transaction: tx.jwsRepresentation }, auth(token))).data;
    try { await p.acknowledgePurchase({ purchaseToken: String(tx.transactionId) }); } catch (_) { /* ya finalizada */ }
  } else {
    if (!tx?.purchaseToken) throw new Error("no_purchase_token");
    data = (await axios.post(`${API}/iap/google/verify`, { ...claim, product_id: tx.productIdentifier, purchase_token: tx.purchaseToken }, auth(token))).data;
    if (data?.consume_pending) { try { await p.consumePurchase({ purchaseToken: tx.purchaseToken }); } catch (_) { /* el servidor reintenta en Restaurar */ } }
  }
  clearPending();
  return data;
}

/** Compra un consumible (plantilla premium o activación) para UNA tarjeta. Devuelve la respuesta del servidor. */
export async function buyWithStore({ token, userId, product, storeProductId, cardId, option }) {
  const p = await load();
  if (!p) throw new Error("store_unavailable");
  const claim = { product, card_id: cardId, option: option || null };
  savePending({ ...claim, productId: storeProductId, at: Date.now() });
  const tx = await p.purchaseProduct({ productIdentifier: storeProductId, productType: "inapp", quantity: 1, appAccountToken: userId, isConsumable: false, autoAcknowledgePurchases: false });
  return claimStoreTransaction({ token, tx, claim });
}

/** Restaurar compras: re-verifica con la tienda lo que el dispositivo conoce; `claims` = { tx_id: {product, card_id, option} } para compras aún sin aplicar. */
export async function restoreStorePurchases({ token, claims = {} }) {
  const p = await load();
  if (!p) return null;
  const plat = platform();
  if (plat === "ios") {
    try { await p.restorePurchases(); } catch (_) { /* sin sesión de la tienda */ }
    const { purchases } = await p.getPurchases({ productType: "inapp" });
    const signed = (purchases || []).map((t) => t.jwsRepresentation).filter(Boolean);
    return (await axios.post(`${API}/iap/restore`, { platform: "ios", signed_transactions: signed, claims }, auth(token))).data;
  }
  const { purchases } = await p.getPurchases({ productType: "inapp" });
  const list = (purchases || []).filter((t) => t.purchaseToken).map((t) => ({ product_id: t.productIdentifier, purchase_token: t.purchaseToken }));
  return (await axios.post(`${API}/iap/restore`, { platform: "android", purchases: list, claims }, auth(token))).data;
}

/** iOS: transacciones que llegan fuera del flujo (interrumpidas, aprobadas después). Con reclamo pendiente se aplica; si no, el servidor la guarda como «sin aplicar». */
export async function listenStoreTransactions(token) {
  const p = await load();
  if (!p || listening || platform() !== "ios") return;
  listening = true;
  try {
    await p.addListener("transactionUpdated", async (tx) => {
      if (!tx?.jwsRepresentation) return;
      const pending = readPending();
      try {
        if (pending && pending.productId === tx.productIdentifier) {
          await claimStoreTransaction({ token, tx, claim: { product: pending.product, card_id: pending.card_id, option: pending.option } });
        } else {
          await axios.post(`${API}/iap/restore`, { platform: "ios", signed_transactions: [tx.jwsRepresentation], claims: {} }, auth(token));
        }
      } catch (_) { /* se reintenta con Restaurar compras */ }
    });
  } catch (_) { listening = false; }
}
