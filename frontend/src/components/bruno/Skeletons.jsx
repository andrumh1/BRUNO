/* Esqueletos de carga BRUNO: la forma del contenido aparece al instante y se llena al llegar los datos
   (como iOS / One UI), en lugar de un círculo girando. Usan .bruno-skeleton (index.css). */
import React from "react";

const S = ({ className = "", style }) => <div className={`bruno-skeleton ${className}`} style={style} aria-hidden="true" />;

/** Lista de filas: avatar + dos líneas (notificaciones, comentarios, seguidores…). */
export function ListSkeleton({ rows = 6, avatar = true, className = "" }) {
  return (
    <div className={`space-y-4 px-4 py-4 ${className}`} role="status" aria-label="Cargando" data-testid="list-skeleton">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3">
          {avatar && <S className="h-11 w-11 shrink-0 !rounded-full" />}
          <div className="flex-1 space-y-2">
            <S className="h-3.5" style={{ width: `${70 - ((i * 13) % 30)}%` }} />
            <S className="h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Perfil: cabecera, foto, contadores, bio, acciones y cuadrícula. */
export function ProfileSkeleton() {
  return (
    <div className="min-h-screen bg-background" role="status" aria-label="Cargando perfil" data-testid="profile-skeleton">
      <div className="h-14 border-b flex items-center gap-3 px-4"><S className="h-6 w-6 !rounded-full" /><S className="h-5 w-40" /></div>
      <div className="px-4 pt-5">
        <div className="flex items-center gap-6">
          <S className="h-24 w-24 shrink-0 !rounded-full" />
          <div className="flex-1 grid grid-cols-4 gap-3">{[0, 1, 2, 3].map((i) => <div key={i} className="space-y-2 flex flex-col items-center"><S className="h-6 w-8" /><S className="h-3 w-12" /></div>)}</div>
        </div>
        <S className="h-5 w-44 mt-5" />
        <div className="space-y-2 mt-3"><S className="h-3.5 w-full" /><S className="h-3.5 w-11/12" /><S className="h-3.5 w-2/3" /></div>
        <div className="flex gap-2 mt-5"><S className="h-10 flex-1 !rounded-full" /><S className="h-10 w-28 !rounded-full" /></div>
        <div className="flex justify-between mt-3">{[0, 1, 2, 3, 4, 5].map((i) => <S key={i} className="h-10 w-10 !rounded-full" />)}</div>
      </div>
      <div className="grid grid-cols-3 gap-0.5 mt-6">{Array.from({ length: 9 }).map((_, i) => <S key={i} className="aspect-[3/4] !rounded-none" />)}</div>
    </div>
  );
}

/** Cuadrícula de tarjetas (B-Cards, productos, tiendas). */
export function GridSkeleton({ items = 6, className = "" }) {
  return (
    <div className={`grid grid-cols-2 sm:grid-cols-3 gap-3 p-4 ${className}`} role="status" aria-label="Cargando" data-testid="grid-skeleton">
      {Array.from({ length: items }).map((_, i) => (
        <div key={i} className="space-y-2"><S className="aspect-[4/3] w-full" /><S className="h-3.5 w-3/4" /><S className="h-3 w-1/2" /></div>
      ))}
    </div>
  );
}

/** Feed vertical de Reels: silueta del video con su rail de acciones. */
export function ReelSkeleton() {
  return (
    <div className="relative h-full w-full bg-[hsl(var(--reels-bg))]" role="status" aria-label="Cargando" data-testid="reel-skeleton">
      <div className="absolute right-3 bottom-28 flex flex-col gap-4">{[0, 1, 2, 3].map((i) => <S key={i} className="h-11 w-11 !rounded-full opacity-60" />)}</div>
      <div className="absolute left-4 bottom-28 right-20 space-y-2.5 opacity-60"><S className="h-4 w-40" /><S className="h-3.5 w-full" /><S className="h-3.5 w-2/3" /></div>
    </div>
  );
}
