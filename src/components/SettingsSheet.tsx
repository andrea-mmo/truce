import type { Dow, Profile, Settings } from '../engine';
import { BUILTIN_SPORTS, climbDaysOf, ledProgramsFor, ledTonight, type LedProgram, customSportId, fixedSports, retinolClimbClashes, retinolMode, retinolNights, toggleDay, toYmd, WEEK_ORDER, type FixedSport } from '../engine';
import { fmtDate, LANGS, setLang, useLang, useT } from '../i18n';
import { addCustomSport, saveSettings, useCustomSports } from '../db/hooks';
import { sportLabel } from './DiaryCard';
import { DataSection } from './DataSection';
import { SyncSection } from './SyncSection';
import { IS_DEMO } from '../demo';
import { VersionSection } from './VersionSection';
import { useState } from 'react';
import { applyTheme, loadTheme, THEMES } from '../theme';

interface Props {
  profile: Profile | null;
  onOpenQuiz: () => void;
  open: boolean;
  settings: Settings;
  week: number;
  onClose: () => void;
  onClearDay: () => void;
  clearLabel: string;
}

function DayPick({ selected, onToggle, cls = '' }: { selected: Dow[]; onToggle: (d: Dow) => void; cls?: string }) {
  const t = useT();
  return (
    <div className={`daypick ${cls}`}>
      {WEEK_ORDER.map((d) => (
        <button key={d} className={selected.includes(d) ? 'on' : ''} aria-pressed={selected.includes(d)} onClick={() => onToggle(d)}>
          {t.common.dayShort[d]}
        </button>
      ))}
    </div>
  );
}

/** Ajustes → Mis deportes fijos: each sport with its weekdays. Climbing days drive the BHA nights. */
function FixedSportsPicker({ settings, set }: { settings: Settings; set: (patch: Partial<Settings>) => void }) {
  const t = useT();
  const s9 = t.settings;
  const custom = useCustomSports();
  const [other, setOther] = useState('');
  const list = fixedSports(settings);
  const save = (next: FixedSport[]) =>
    set({ sports: next, climb: climbDaysOf(next), sportsSince: settings.sportsSince ?? toYmd(new Date()) });
  const options = [...BUILTIN_SPORTS, ...custom.map(customSportId)].filter((id) => !list.some((f) => f.id === id));
  async function addOther() {
    const name = other.trim().slice(0, 30);
    if (!name) return;
    setOther('');
    await addCustomSport(name);
    const id = customSportId(name);
    if (!list.some((f) => f.id === id)) save([...list, { id, days: [] }]);
  }
  return (
    <div className="field">
      <div className="lb">{s9.climb}</div>
      {list.length === 0 && <div className="hint" style={{ marginTop: 0 }}>{s9.sportsEmpty}</div>}
      {list.map((f) => (
        <div className="fixed-sport" key={f.id}>
          <div className="fixed-sport-head">
            <b>{sportLabel(t, f.id)}</b>
            <button type="button" className="btn ghost small" aria-label={s9.sportsRemove(sportLabel(t, f.id))} onClick={() => save(list.filter((x) => x.id !== f.id))}>✕</button>
          </div>
          <DayPick selected={f.days} onToggle={(d) => save(list.map((x) => (x.id === f.id ? { ...x, days: toggleDay(x.days, d) } : x)))} />
        </div>
      ))}
      <div className="fixed-sport-add" role="group" aria-label={s9.sportsAdd}>
        <span className="hint" style={{ marginTop: 0 }}>{s9.sportsAdd}:</span>
        {options.map((id) => (
          <button key={id} type="button" className="dtag mini-pick" onClick={() => save([...list, { id, days: [] }])}>＋ {sportLabel(t, id)}</button>
        ))}
        <form className="sport-add" onSubmit={(e) => { e.preventDefault(); void addOther(); }}>
          <input aria-label={s9.sportsOtherPlaceholder} placeholder={s9.sportsOtherPlaceholder} maxLength={30} value={other} onChange={(e) => setOther(e.target.value)} />
          <button type="submit" className="btn small" disabled={!other.trim()}>{t.diary.sportAdd}</button>
        </form>
      </div>
      <div className="hint">{s9.sportsHint}</div>
    </div>
  );
}

/** R11: the LED programs and their order. The app shows what Shark says each is for; she chooses. */
const LED_ORDERS: LedProgram[][] = [['clearing', 'aging'], ['aging', 'clearing'], ['clearing'], ['aging']];

function LedPicker({ settings, profile, set }: { settings: Settings; profile: Profile | null; set: (patch: Partial<Settings>) => void }) {
  const t = useT();
  const s9 = t.settings;
  const mode = t.routine.ledMode;
  const led = settings.led;
  const same = (o: LedProgram[]) => !!led && led.order.join() === o.join();
  const fits = ledProgramsFor(profile?.concerns ?? []);
  const now = ledTonight(led, new Date());
  return (
    <div className="field">
      <div className="lb">{s9.led}</div>
      <div className="stylepick" role="radiogroup" aria-label={s9.led}>
        {LED_ORDERS.map((o) => (
          <button
            key={o.join()} role="radio" aria-checked={same(o)} className={same(o) ? 'on' : ''}
            onClick={() => set({ led: same(o) ? undefined : { order: o, since: led?.since ?? toYmd(new Date()) } })}
          >{o.map((p) => mode[p]).join(' → ')}</button>
        ))}
      </div>
      {led && (
        <label className="led-since">
          <span className="hint" style={{ marginTop: 0 }}>{s9.ledSince}</span>
          <input type="date" value={led.since} onChange={(e) => e.target.value && set({ led: { ...led, since: e.target.value } })} />
        </label>
      )}
      <div className="hint">
        {now ? s9.ledNow(mode[now.mode], now.week) : s9.ledOff}
        {fits.length > 0 && <> {s9.ledProfile(fits.map((p) => mode[p]).join(' + '))}</>}
      </div>
      <div className="hint">{s9.ledHint}</div>
    </div>
  );
}

function LanguagePicker() {
  const t = useT();
  const lang = useLang();
  return (
    <div className="field">
      <div className="lb">{t.settings.language}</div>
      <div className="stylepick" role="radiogroup" aria-label={t.settings.language}>
        {LANGS.map((l) => (
          <button key={l.id} role="radio" lang={l.id} aria-checked={lang === l.id} className={lang === l.id ? 'on' : ''} onClick={() => setLang(l.id)}>
            {l.name}
          </button>
        ))}
      </div>
      <div className="hint">{t.settings.languageHint}</div>
    </div>
  );
}

function StylePicker() {
  const t = useT();
  const [theme, setTheme] = useState(loadTheme);
  return (
    <div className="field">
      <div className="lb">{t.settings.style}</div>
      <div className="stylepick" role="radiogroup" aria-label={t.settings.style}>
        {THEMES.map((th) => (
          <button
            key={th.id} role="radio" aria-checked={theme === th.id} className={theme === th.id ? 'on' : ''}
            onClick={() => { applyTheme(th.id); setTheme(th.id); }}
          >
            <span className="sw">{th.swatch.map((c) => <i key={c} style={{ background: c, border: '1px solid rgba(0,0,0,.08)' }} />)}</span>
            {t.settings.themes[th.id].name}
          </button>
        ))}
      </div>
      <div className="hint">{t.settings.styleHint(t.settings.themes[theme].hint)}</div>
    </div>
  );
}

export function SettingsSheet({ open, settings, week, onClose, onClearDay, clearLabel, profile, onOpenQuiz }: Props) {
  const t = useT();
  const s9 = t.settings;
  if (!open) return null;
  const set = (patch: Partial<Settings>) => saveSettings({ ...settings, ...patch });
  const ret = retinolNights(settings, week);
  const clash = retinolClimbClashes(settings, week);

  return (
    <div className="modal open" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={s9.title}>
        <h3>{s9.title}</h3>
        <div className="field">
          <div className="lb">{s9.profile}</div>
          <div className="hint" style={{ marginTop: 0 }}>
            {profile?.reviewedAt
              ? s9.profileSummary(profile.name, profile.skinType ? t.profile.skin[profile.skinType] : null, fmtDate(new Date(profile.reviewedAt), { day: 'numeric', month: 'long' }))
              : s9.profilePending}
            {profile?.triage.T4 === 'yes' && s9.retinolPaused}
          </div>
          <div className="data-btns"><button className="btn ghost" onClick={onOpenQuiz}>{profile?.reviewedAt ? s9.redoQuiz : s9.doQuiz}</button></div>
        </div>
        <LanguagePicker />
        <StylePicker />
        <div className="field">
          <div className="lb">{s9.start}</div>
          <input type="date" value={settings.start} onChange={(e) => e.target.value && set({ start: e.target.value })} />
          <div className="hint">{s9.startHint}</div>
        </div>
        <FixedSportsPicker settings={settings} set={set} />
        <div className="field">
          <div className="lb">{s9.retinol}</div>
          <DayPick cls="ret" selected={ret} onToggle={(d) => set({ ret: toggleDay(ret, d, 2) })} />
          <div className="hint">{s9.retinolHint[retinolMode(settings, week)]}</div>
          {clash.length > 0 && (
            <div className="warn">
              {s9.clash(clash.map((d) => t.common.dayShort[d]).join(', '))}
            </div>
          )}
        </div>
        <div className="field">
          <div className="lb">{s9.gly}</div>
          <DayPick selected={settings.gly} onToggle={(d) => set({ gly: toggleDay(settings.gly, d, 2) })} />
          <div className="hint">{s9.glyHint}</div>
        </div>
        <LedPicker settings={settings} profile={profile} set={set} />
        {IS_DEMO ? <div className="field"><div className="lb">{t.demo.syncTitle}</div><div className="hint" style={{ marginTop: 0 }}>{t.demo.syncOff}</div></div> : <SyncSection />}
        <DataSection />
        <VersionSection />
        <div className="row">
          <button className="btn ghost" onClick={onClearDay}>{clearLabel}</button>
          <button className="btn" onClick={onClose}>{t.common.done}</button>
        </div>
      </div>
    </div>
  );
}
