import { useEffect, useRef, useState } from 'react';
import { daysApart, markPhoto, type Settings, parseYmd, resolveComparison, sortPhotos, toYmd, type ComparePick, type CompareSide } from '../engine';
import type { Photo } from '../db/db';
import { addPhoto, deletePhoto, PhotoReadError, useAllPhotos, useObjectUrl } from '../db/photos';
import { saveSettings } from '../db/hooks';
import { fmtDate, useT } from '../i18n';
import { Glyph, Icon } from './Glyph';
import { MAX_ZOOM, NO_ZOOM, panBy, zoomAt, zoomTransform, type Zoom } from './zoom';

interface Props {
  /** Plan settings: the start date (the one date shown at the top) and the Sunday reminder. */
  settings: Settings;
  today: Date;
}

type P = Photo & { id: number };

// Which photos are marked as before / after. Photos live only on this device, so this does too.
const KEY = 'piel.compare';
function loadPick(): ComparePick {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (v && typeof v === 'object') return { before: typeof v.before === 'number' ? v.before : null, after: typeof v.after === 'number' ? v.after : null };
  } catch { /* storage blocked or bad value */ }
  return { before: null, after: null };
}
function savePick(p: ComparePick) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* ignore */ }
}

/** Shown until the first zoom. */
const ZOOM_HINT_KEY = 'piel.zoomHintSeen';

/** "3 nov", with the year only if it is not this year. */
function shortDate(ymd: string) {
  const date = parseYmd(ymd);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return fmtDate(date, { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
}

/** Photos tab, a viewer: before and after big at the top, and a strip of every photo
 * below. Tap a side (or its caption), then a photo in the strip to put it there. */
export function PhotosPage({ settings, today }: Props) {
  const { start } = settings;
  const t = useT();
  const p = t.photosPage;
  const c = t.compare;
  const photos = sortPhotos(useAllPhotos() as P[]);
  const todayKey = toYmd(today);
  const [pick, setPick] = useState<ComparePick>(loadPick);
  const [active, setActive] = useState<CompareSide>('after');
  const [mode, setMode] = useState<'side' | 'slide'>('side');
  const [split, setSplit] = useState(50);
  const [zoom, setZoom] = useState<Zoom>(NO_ZOOM);
  const [zoomHint, setZoomHint] = useState(() => { try { return !localStorage.getItem(ZOOM_HINT_KEY); } catch { return false; } });
  const changeZoom = (z: Zoom) => {
    setZoom(z);
    if (z.s > 1 && zoomHint) {
      setZoomHint(false);
      try { localStorage.setItem(ZOOM_HINT_KEY, '1'); } catch { /* ignore */ }
    }
  };
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const galRef = useRef<HTMLInputElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);

  const shown = resolveComparison(photos, pick);
  const only = photos.length === 1 ? photos[0] : null;

  // Keep the photo of the chosen side in view in the strip (only sideways, the page stays put).
  const currentId = shown?.[active].id ?? null;
  useEffect(() => {
    const s = stripRef.current;
    const el = s?.querySelector<HTMLElement>('.ph-st.cur');
    if (!s) return;
    if (!el) { s.scrollLeft = s.scrollWidth; return; }
    s.scrollTo({ left: el.offsetLeft - (s.clientWidth - el.offsetWidth) / 2, behavior: 'smooth' });
  }, [currentId, photos.length]);

  const choose = (id: number) => {
    if (!shown) return;
    const next = markPhoto(shown, id, active);
    setPick(next);
    savePick(next);
  };

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setError(null);
    try {
      let last: number | null = null;
      for (const f of Array.from(files)) last = await addPhoto(todayKey, f);
      // The newest photo becomes "after", so you see it compared straight away.
      if (last != null) {
        const next = { ...pick, after: last };
        setPick(next);
        savePick(next);
      }
    } catch (e) {
      setError(e instanceof PhotoReadError ? t.photos.readError : t.photos.saveError);
    } finally {
      setBusy(false);
      if (camRef.current) camRef.current.value = '';
      if (galRef.current) galRef.current.value = '';
    }
  }
  const remove = (id: number) => { if (window.confirm(t.photos.confirmDelete)) void deletePhoto(id); };

  const startDate = parseYmd(start);
  const startText = fmtDate(startDate, { day: 'numeric', month: 'long', ...(startDate.getFullYear() === today.getFullYear() ? {} : { year: 'numeric' }) });

  return (
    <div className="photos-page">
      <p className="ph-start">{start <= todayKey ? p.startedOn(startText) : p.startsOn(startText)}</p>

      {shown ? (
        <Viewer shown={shown} active={active} onActive={setActive} mode={mode} split={split} onSplit={setSplit} zoom={zoom} onZoom={changeZoom} />
      ) : only ? (
        <div className="ph-viewer one"><Big photo={only} alt={t.photos.alt(shortDate(only.date))} /></div>
      ) : (
        <p className="ph-empty">{p.empty}</p>
      )}

      {shown && (
        <>
          <div className="cmp-bar">
          <div className="cmp-mode" role="group" aria-label={c.modeLabel}>
            <button className={mode === 'side' ? 'on' : ''} aria-pressed={mode === 'side'} aria-label={c.side} title={c.side} onClick={() => setMode('side')}>
              <Icon name="columns" size={20} always />
            </button>
            <button className={mode === 'slide' ? 'on' : ''} aria-pressed={mode === 'slide'} aria-label={c.slide} title={c.slide} onClick={() => setMode('slide')}>
              <Icon name="slider" size={20} always />
            </button>
          </div>
          <div className="cmp-zoom" role="group" aria-label={c.zoomLabel}>
            <button type="button" aria-label={c.zoomOut} title={c.zoomOut} disabled={zoom.s <= 1} onClick={() => changeZoom(zoomAt(zoom, zoom.s / 1.5))}>－</button>
            <button type="button" aria-label={c.zoomIn} title={c.zoomIn} disabled={zoom.s >= MAX_ZOOM} onClick={() => changeZoom(zoomAt(zoom, zoom.s * 1.5))}>＋</button>
          </div>
          {zoom.s > 1 && <button type="button" className="btn ghost small" onClick={() => changeZoom(NO_ZOOM)}>{c.zoomReset}</button>}
          </div>
          {zoomHint && <p className="ph-zoom-hint">{c.zoomHint}</p>}
          <div className="ph-caps">
            {(['before', 'after'] as const).map((side) => (
              <div key={side} className={`ph-cap${active === side ? ' on' : ''}`}>
                <button className="ph-cap-pick" aria-pressed={active === side} onClick={() => setActive(side)}>
                  <b>{side === 'before' ? c.before : c.after}</b>
                  <span>{shortDate(shown[side].date)}</span>
                </button>
                <button className="ph-trash" aria-label={t.photos.delete} title={t.photos.delete} onClick={() => remove(shown[side].id)}>
                  <Icon name="trash" size={16} always />
                </button>
              </div>
            ))}
          </div>
          <p className="ph-gap">{daysApart(shown.before, shown.after) === 0 ? c.sameDay : c.gap(daysApart(shown.before, shown.after))} {p.pickHint(active === 'before' ? c.before : c.after)}</p>
        </>
      )}
      {only && (
        <div className="ph-caps single">
          <div className="ph-cap"><span className="ph-cap-pick"><span>{shortDate(only.date)}</span></span>
            <button className="ph-trash" aria-label={t.photos.delete} onClick={() => remove(only.id)}><Icon name="trash" size={16} always /></button>
          </div>
          <p className="ph-gap">{p.oneMore}</p>
        </div>
      )}

      {photos.length > 0 && <div className="ph-strip" ref={stripRef} aria-label={p.stripLabel}>
        {photos.map((ph) => {
          const side: CompareSide | null = shown?.before.id === ph.id ? 'before' : shown?.after.id === ph.id ? 'after' : null;
          return <StripThumb key={ph.id} photo={ph} side={side} current={side === active} onPick={() => choose(ph.id)} />;
        })}
      </div>}
      <div className="ph-adds">
        <button className="btn" disabled={busy} onClick={() => camRef.current?.click()}>
          <Glyph emoji="📷" icon="camera" size={18} /> {busy ? t.common.saving : t.common.takePhoto}
        </button>
        <button className="btn ghost" disabled={busy} onClick={() => galRef.current?.click()}>
          <Glyph emoji="🖼" icon="image" size={18} /> {t.common.fromGallery}
        </button>
      </div>
      <input ref={camRef} type="file" accept="image/*" capture="user" hidden onChange={(e) => onFiles(e.target.files)} />
      <input ref={galRef} type="file" accept="image/*" multiple hidden onChange={(e) => onFiles(e.target.files)} />
      {error && <div className="warn" role="alert">{error}</div>}

      <label className="ph-remind">
        <input type="checkbox" checked={!!settings.photoReminder} onChange={(e) => void saveSettings({ ...settings, photoReminder: e.target.checked })} />
        <span>{p.remind}<small>{p.remindHint}</small></span>
      </label>
    </div>
  );
}

function Big({ photo, alt }: { photo: Photo; alt?: string }) {
  const url = useObjectUrl(photo.blob);
  return url ? <img src={url} alt={alt ?? ''} /> : null;
}

/**
 * Pinch, drag and double-tap on a photo box. All boxes share one zoom state, so the
 * before and after photos move together. Pinching on a trackpad (ctrl + wheel) works too.
 */
function useZoomGestures(ref: React.RefObject<HTMLElement | null>, z: Zoom, setZ: (z: Zoom) => void, mode: string) {
  const zRef = useRef(z);
  zRef.current = z;
  const setRef = useRef(setZ);
  setRef.current = setZ;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const pts = new Map<number, { x: number; y: number }>();
    let moved = false;
    let startX = 0, startY = 0, lastTap = 0;
    const box = (cx: number, cy: number) => {
      const r = el.getBoundingClientRect();
      return { fx: (cx - r.left) / r.width - 0.5, fy: (cy - r.top) / r.height - 0.5, w: r.width, h: r.height };
    };
    const set = (n: Zoom) => { zRef.current = n; setRef.current(n); };

    const down = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest('[data-nozoom]')) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 1) { moved = false; startX = e.clientX; startY = e.clientY; }
      else moved = true;
      // Keep receiving moves while zoomed or pinching, even outside the box.
      if (zRef.current.s > 1 || pts.size > 1) { try { el.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } }
    };
    const move = (e: PointerEvent) => {
      const prev = pts.get(e.pointerId);
      if (!prev) return;
      const cur = { x: e.clientX, y: e.clientY };
      pts.set(e.pointerId, cur);
      const z = zRef.current;
      if (pts.size === 1) {
        if (Math.hypot(cur.x - startX, cur.y - startY) > 6) moved = true;
        if (z.s > 1) {
          const { w, h } = box(cur.x, cur.y);
          set(panBy(z, (cur.x - prev.x) / w, (cur.y - prev.y) / h));
        }
      } else if (pts.size === 2) {
        const other = [...pts.entries()].find(([id]) => id !== e.pointerId)![1];
        const before = Math.hypot(prev.x - other.x, prev.y - other.y);
        const now = Math.hypot(cur.x - other.x, cur.y - other.y);
        if (before > 0) {
          const { fx, fy } = box((cur.x + other.x) / 2, (cur.y + other.y) / 2);
          set(zoomAt(z, z.s * (now / before), fx, fy));
        }
      }
    };
    const up = (e: PointerEvent) => {
      if (!pts.delete(e.pointerId)) return;
      if (pts.size > 0) return;
      if (moved) {
        // A drag or pinch is not a tap: don't let it pick a side.
        // The click (if the browser sends one) comes right after pointerup; drop the guard soon after.
        const eat = (c: Event) => { c.stopPropagation(); c.preventDefault(); };
        el.addEventListener('click', eat, { capture: true, once: true });
        setTimeout(() => el.removeEventListener('click', eat, { capture: true }), 80);
        return;
      }
      const now = Date.now();
      if (now - lastTap < 300) {
        const { fx, fy } = box(e.clientX, e.clientY);
        set(zRef.current.s > 1 ? NO_ZOOM : zoomAt(zRef.current, 2.5, fx, fy));
        lastTap = 0;
      } else lastTap = now;
    };
    const cancel = (e: PointerEvent) => { pts.delete(e.pointerId); };
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return; // plain wheel scrolls the page
      e.preventDefault();
      const { fx, fy } = box(e.clientX, e.clientY);
      set(zoomAt(zRef.current, zRef.current.s * Math.exp(-e.deltaY * 0.01), fx, fy));
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel);
      el.removeEventListener('wheel', wheel);
    };
    // Re-attach when the mode swaps which boxes are on screen.
  }, [ref, mode]);
}

function Viewer({ shown, active, onActive, mode, split, onSplit, zoom, onZoom }: {
  shown: { before: P; after: P }; active: CompareSide; onActive: (s: CompareSide) => void;
  mode: 'side' | 'slide'; split: number; onSplit: (n: number) => void;
  zoom: Zoom; onZoom: (z: Zoom) => void;
}) {
  const c = useT().compare;
  const beforeUrl = useObjectUrl(shown.before.blob);
  const afterUrl = useObjectUrl(shown.after.blob);
  const stageRef = useRef<HTMLDivElement>(null);
  const beforeRef = useRef<HTMLButtonElement>(null);
  const afterRef = useRef<HTMLButtonElement>(null);
  useZoomGestures(stageRef, zoom, onZoom, mode);
  useZoomGestures(beforeRef, zoom, onZoom, mode);
  useZoomGestures(afterRef, zoom, onZoom, mode);
  // Not zoomed: a vertical swipe on the photos still scrolls the page.
  const touch = { touchAction: zoom.s > 1 ? 'none' : 'pan-y' } as const;
  const img = { transform: zoomTransform(zoom) };
  const label = (side: CompareSide) => (side === 'before' ? c.before : c.after);

  if (mode === 'slide') {
    const { after } = shown;
    return (
      <div className="ph-viewer slide">
        <div ref={stageRef} className="cmp-stage" style={{ aspectRatio: `${after.w} / ${after.h}`, ...touch }}>
          <div className="cmp-layer"><img src={afterUrl} alt={c.afterAlt} draggable={false} style={img} /></div>
          <div className="cmp-layer" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>
            <img src={beforeUrl} alt={c.beforeAlt} draggable={false} style={img} />
          </div>
          <div className="cmp-line" style={{ left: `${split}%` }} aria-hidden="true" />
          {(['before', 'after'] as const).map((side) => (
            <button key={side} type="button" data-nozoom className={`cmp-tag ${side === 'before' ? 'l' : 'r'}${active === side ? ' on' : ''}`}
              aria-pressed={active === side} onClick={() => onActive(side)}>{label(side)}</button>
          ))}
        </div>
        <input type="range" min={0} max={100} value={split} aria-label={c.sliderLabel} onChange={(e) => onSplit(Number(e.target.value))} />
      </div>
    );
  }
  return (
    <div className="ph-viewer side">
      {(['before', 'after'] as const).map((side) => (
        <button key={side} ref={side === 'before' ? beforeRef : afterRef} className={`ph-half${active === side ? ' on' : ''}`}
          aria-pressed={active === side} onClick={() => onActive(side)} style={touch}>
          <img src={side === 'before' ? beforeUrl : afterUrl} alt={side === 'before' ? c.beforeAlt : c.afterAlt} draggable={false} style={img} />
          <span className="cmp-tag l">{label(side)}</span>
        </button>
      ))}
    </div>
  );
}

function StripThumb({ photo, side, current, onPick }: { photo: Photo; side: CompareSide | null; current: boolean; onPick: () => void }) {
  const t = useT();
  const url = useObjectUrl(photo.thumb);
  return (
    <button className={`ph-st${side ? ' in' : ''}${current ? ' cur' : ''}`} aria-pressed={!!side} onClick={onPick}>
      {url && <img src={url} alt={t.photos.alt(shortDate(photo.date))} />}
      <span className="ph-st-d">{side ? (side === 'before' ? t.compare.before : t.compare.after) : shortDate(photo.date)}</span>
    </button>
  );
}
