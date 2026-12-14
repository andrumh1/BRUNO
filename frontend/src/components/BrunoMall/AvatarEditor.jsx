// Editor del avatar BRUNO por pestañas: Cuerpo · Cabello · Ropa · Calzado · Accesorios · Extras · Cara.
// Cada cambio se ve al instante en el avatar 3D (que gira en la vista 360°). «Aleatorio» arma un look completo.
import React, { useState } from 'react';
import {
  PALETTE, FACES, WINGS, BODIES, HAIRS, TOPS, BOTTOMS, SHOES, HEADWEAR, BACKS, HANDS, FXS, EYES,
  HAIR_COLORS, PANTS_COLORS, SHOE_COLORS, SKINS_BY_BODY, BODY_DEFAULTS, VARIANTS_BY_BODY, BODY_PRICE_USD, isPremiumBody, NO_HAIR_BODIES,
} from './people';
import AvatarPreview from './AvatarPreview';

const TAB_KEYS = ['body', 'hair', 'clothes', 'shoes', 'acc', 'extras', 'face'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export default function AvatarEditor({ avatar, setAvatar, S, floating, setFloating, flash, ownedBodies }) {
  const [tab, setTab] = useState('body');
  const L = S.look || {};
  const set = (patch) => setAvatar((a) => ({ ...a, ...patch }));
  const name = (group, k) => (L[group] && L[group][k]) || k;
  const Chips = ({ list, k, group, testid, premium }) => (
    <div className="bml-opt" data-testid={testid}>
      {list.map((o) => (
        <button type="button" key={o} className={`bml-chip ${(avatar[k] ?? list[0]) === o ? 'is-on' : ''}`} onClick={() => set({ [k]: o })} data-testid={`${testid}-${o}`}>
          {name(group, o)}{premium && o !== 'none' && <small className="bml-premium-dot">★</small>}
        </button>
      ))}
    </div>
  );
  const Swatches = ({ list, k }) => (
    <div className="bml-swatches">{list.map((c) => <button type="button" key={c} className={`bml-swatch ${avatar[k] === c ? 'is-on' : ''}`} style={{ background: c }} onClick={() => set({ [k]: c })} aria-label={c} />)}</div>
  );
  const K = ({ children }) => <p className="bml-kicker">{children}</p>;
  const body = avatar.body || 'hombre';
  const random = () => {
    const b = pick(BODIES);
    setAvatar((a) => ({
      ...a, body: b, variant: pick(VARIANTS_BY_BODY[b]), skin: pick(SKINS_BY_BODY[b]), hair: NO_HAIR_BODIES.includes(b) ? 'ninguno' : pick(HAIRS), hairColor: pick(HAIR_COLORS), outfit: pick(TOPS), color: pick(PALETTE),
      bottom: pick(BOTTOMS), pants: pick(PANTS_COLORS), shoes: pick(SHOES.filter((x) => x !== 'descalzo')), shoeColor: pick(SHOE_COLORS), acc: pick(HEADWEAR),
      back: pick(BACKS), hand: pick(HANDS), fx: pick(FXS), eyes: pick(EYES), accent: pick(PALETTE),
    }));
  };
  return (
    <div className="bml-aved" data-testid="mall-avatar-editor">
      <AvatarPreview style={avatar} label={L.preview || 'Vista previa'} />
      <div className="bml-aved__tabs" role="tablist">
        {TAB_KEYS.map((k) => <button type="button" key={k} role="tab" aria-selected={tab === k} className={`bml-aved__tab ${tab === k ? 'is-on' : ''}`} onClick={() => setTab(k)} data-testid={`aved-tab-${k}`}>{(L.tabs && L.tabs[k]) || k}</button>)}
        <button type="button" className="bml-aved__tab bml-aved__dice" onClick={random} data-testid="aved-random">🎲 {L.random || 'Aleatorio'}</button>
      </div>

      {tab === 'body' && <>
        <K>{L.bodyK}</K>
        <div className="bml-opt" data-testid="aved-body">
          {BODIES.map((b) => (
            <button type="button" key={b} className={`bml-chip ${body === b ? 'is-on' : ''}`} onClick={() => set({ body: b, ...(body !== b ? BODY_DEFAULTS[b] : {}) })} data-testid={`aved-body-${b}`}>
              {{ hombre: '🧑', mujer: '👩', alien: '👽', robot: '🤖', felino: '🐱', oso: '🐻', conejo: '🐰', dino: '🦖', zombi: '🧟' }[b]} {name('bodies', b)}
              {isPremiumBody(b) && Array.isArray(ownedBodies) && ownedBodies.includes(b)
                ? <small className="bml-free-tag">✓ {L.owned || 'Tuyo'}</small>
                : <small className={isPremiumBody(b) ? 'bml-price-tag' : 'bml-free-tag'}>{isPremiumBody(b) ? `US$${BODY_PRICE_USD}` : (L.free || 'Gratis')}</small>}
            </button>
          ))}
        </div>
        <small className="bml-avnote">{L.priceNote ? L.priceNote(BODY_PRICE_USD) : ''}</small>
        <K>{L.variantK || 'Variación'} · {name('bodies', body)}</K>
        <div className="bml-opt" data-testid="aved-variant">
          {(VARIANTS_BY_BODY[body] || []).map((v, i) => (
            <button type="button" key={v} className={`bml-chip ${(avatar.variant || VARIANTS_BY_BODY[body][0]) === v ? 'is-on' : ''}`} onClick={() => set({ variant: v })} data-testid={`aved-variant-${v}`}>
              {(L.variants && L.variants[v]) || v}
            </button>
          ))}
        </div>
        <K>{S.skin}</K>
        <Swatches list={SKINS_BY_BODY[body] || SKINS_BY_BODY.hombre} k="skin" />
        <K>{L.eyesK}</K>
        <Swatches list={EYES} k="eyes" />
      </>}

      {tab === 'hair' && <>
        <K>{L.hairK}</K>
        <Chips list={HAIRS} k="hair" group="hairs" testid="aved-hair" />
        <K>{L.hairColorK}</K>
        <Swatches list={HAIR_COLORS} k="hairColor" />
      </>}

      {tab === 'clothes' && <>
        <K>{L.topK}</K>
        <Chips list={TOPS} k="outfit" group="tops" testid="aved-top" />
        <K>{L.topColorK}</K>
        <Swatches list={PALETTE} k="color" />
        <K>{L.bottomK}</K>
        <Chips list={BOTTOMS} k="bottom" group="bottoms" testid="aved-bottom" />
        <K>{L.bottomColorK}</K>
        <Swatches list={PANTS_COLORS} k="pants" />
      </>}

      {tab === 'shoes' && <>
        <K>{L.shoesK}</K>
        <Chips list={SHOES} k="shoes" group="shoes" testid="aved-shoes" />
        <K>{L.shoeColorK}</K>
        <Swatches list={SHOE_COLORS} k="shoeColor" />
      </>}

      {tab === 'acc' && <>
        <K>{L.headK}</K>
        <Chips list={HEADWEAR} k="acc" group="heads" testid="aved-head" />
        <div className="bml-opt"><button type="button" className={`bml-chip ${avatar.ears ? 'is-on' : ''}`} onClick={() => set({ ears: !avatar.ears })} aria-pressed={Boolean(avatar.ears)}>🐶 {S.ears}</button></div>
        <K>{L.handK}</K>
        <Chips list={HANDS} k="hand" group="hands" testid="aved-hand" />
        <K>{L.accentK}</K>
        <Swatches list={PALETTE} k="accent" />
      </>}

      {tab === 'extras' && <>
        <K>{L.backK}</K>
        <Chips list={BACKS} k="back" group="backs" testid="aved-back" />
        <K>{S.wings || 'Alas'} <span className="bml-premium-tag">★ {S.premium || 'Premium'}</span></K>
        <div className="bml-opt" data-testid="mall-avatar-wings">{WINGS.map((w) => (
          <button type="button" key={w} className={`bml-chip ${(avatar.wings || 'none') === w ? 'is-on' : ''}`} onClick={() => { set({ wings: w }); if (w !== 'none' && !floating) { setFloating(true); flash(S.wingsTry || 'Flotando para ver tus alas'); } }} data-testid={`mall-wings-${w}`}>
            {(S.wingNames && S.wingNames[w]) || w}{w !== 'none' && <small className="bml-premium-dot">★</small>}
          </button>
        ))}</div>
        <small className="bml-avnote">{S.wingsNote}</small>
        <K>{L.fxK}</K>
        <Chips list={FXS} k="fx" group="fxs" testid="aved-fx" />
        <K>{L.accentK}</K>
        <Swatches list={PALETTE} k="accent" />
      </>}

      {tab === 'face' && <>
        <K>{S.face}</K>
        <div className="bml-opt">{FACES.map((f) => <button type="button" key={f} className={`bml-chip ${avatar.face === f ? 'is-on' : ''}`} onClick={() => set({ face: f })}>{S.faces[f] || f}</button>)}</div>
        <K>{L.eyesK}</K>
        <Swatches list={EYES} k="eyes" />
      </>}
    </div>
  );
}
