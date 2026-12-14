/* /mall: B-MALL 3D por defecto; la vista de lista de siempre con ?view=list, la pestaña PIUP oficial o una búsqueda/filtro en la URL. */
import React from "react";
import { useSearchParams } from "react-router-dom";
import MallPage from "@/pages/MallPage";
import MallWorldPage from "@/pages/MallWorldPage";

const LIST_PARAMS = ["tab", "q", "category", "type"];

export default function MallHomePage() {
  const [params] = useSearchParams();
  const view = params.get("view");
  let mode = "3d";
  try { if (localStorage.getItem("bruno_mall_mode") === "list") mode = "list"; } catch { /* ignore */ }
  if (view === "3d") mode = "3d";
  if (view === "list" || LIST_PARAMS.some((k) => params.get(k))) mode = "list";
  return mode === "list" ? <MallPage /> : <MallWorldPage />;
}
