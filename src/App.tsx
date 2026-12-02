import { useEffect, useMemo, useState } from 'react';
import ingredientsDb from './data/ingredients.json';
import {
  buildEvening, buildMorning, buildPhases, clampOffset, computeBanners, computeScore, computeTips, dateForOffset,
  adviseSteps, analyze, ledTonight, LED_MINUTES, fixedSportDays, fixedSportsOn, withDiaryClimbs, withFixedSports, buildIndex, dayProgress, diaryTriage, effectiveSettings, parseYmd, profileStatus, productKey, proposeReset, readProduct, reintroQueue, SKIP_PREFIX,
  toRoutineProduct, type IngredientDb, type Product,
  checkInWeek, weeklyPhotoDue, dow as dowOf, MAX_DAYS_BACK, phaseFor, toYmd, treatmentFor, weekNumber, weekStrip,
} from './engine';
import { capitalize, fmtDate, useT } from './i18n';
import { phaseText, type PhaseProduct } from './i18n/phase';
import {
  saveChecks, saveReintroQueue, useAllChecks, useAppData, useChallenge, useChecks, useNoteDates, useProducts, useToday,
  useAllDiary, useRecentDiary, useWeeklyLogs,
} from './db/hooks';
import { Banners } from './components/Banners';
import { RoutineCard } from './components/RoutineCard';
import { WeekStrip } from './components/WeekStrip';
import { PlanTimeline } from './components/PlanTimeline';
import { Tracker } from './components/Tracker';
import { SettingsSheet } from './components/SettingsSheet';
import { DiaryCard } from './components/DiaryCard';
import { PhotosPage } from './components/PhotosPage';
import { TipsCard } from './components/TipsCard';
import { ProgressCard } from './components/ProgressCard';
import { ChallengeCard } from './components/ChallengeCard';
import { ProductsPage } from './components/ProductsPage';
import { Glyph } from './components/Glyph';
import { useAutoSync } from './sync/useSync';
import { usePhotosFor } from './db/photos';
import { QuizSheet } from './components/QuizSheet';
import { UpdateBar } from './components/UpdateBar';
import { DemoBar } from './components/DemoBar';

const index = buildIndex(ingredientsDb as IngredientDb);

type Tab = 'today' | 'diary' | 'plan' | 'products' | 'photos' | 'me';
const HASH_BY_TAB: Record<Tab, string> = { today: '', diary: '#diario', plan: '#plan', products: '#productos', photos: '#fotos', me: '#yo' };
const TAB_BY_HASH: Record<string, Tab> = Object.fromEntries(Object.entries(HASH_BY_TAB).filter(([, h]) => h).map(([tab, h]) => [h, tab as Tab]));
/** Bottom bar. */
const BOTTOM_TABS: { tab: Tab; icon: React.ReactNode }[] = [
  { tab: 'today', icon: '☀' }, { tab: 'diary', icon: '✎' }, { tab: 'photos', icon: <Glyph emoji="📷" icon="camera" size={18} /> }, { tab: 'plan', icon: '▦' }, { tab: 'products', icon: '◫' }, { tab: 'me', icon: '◉' },
];

export default function App() {
  const t = useT();
  const now = useToday();
  useAutoSync();
  // 0 = today, -1 = yesterday… Stored as an offset so "today" follows midnight.
  const [offset, setOffset] = useState(0);
  const day = dateForOffset(now, offset);
  const dayKey = toYmd(day);
  const isToday = offset === 0;

  const data = useAppData();
  const checks = useChecks(dayKey);
  const photosToday = usePhotosFor(toYmd(now)).length;
  const logs = useWeeklyLogs();
  const allChecks = useAllChecks();
  const noteDates = useNoteDates();
  const challenge = useChallenge();
  const storedRecentDiary = useRecentDiary(now);
  const storedAllDiary = useAllDiary();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [quizOpen, setQuizOpen] = useState(false);
  // Simple tabs; kept in the URL hash so reloading stays on the same tab.
  const [tab, setTabState] = useState<Tab>(() => TAB_BY_HASH[location.hash] ?? 'today');
  const setTab = (t: Tab) => {
    setTabState(t);
    history.replaceState(null, '', t === 'today' ? location.pathname : HASH_BY_TAB[t]);
    window.scrollTo(0, 0);
  };
  const products = useProducts();

  // Library → what the routine and the plan need.
  const lib = useMemo(() => {
    const list = (products ?? []).filter((p): p is Product & { id: number } => p.id !== undefined);
    const readings = new Map(list.map((p) => [p.id, readProduct(p, index)]));
    const byId = new Map(list.map((p) => [p.id, p]));
    const byKey = new Map(list.map((p) => [productKey(p.id), p]));
    return {
      list,
      readings,
      routine: list.map((p) => toRoutineProduct(p, readings.get(p.id)!)),
      byId: (id: number) => byId.get(id),
      productOf: (key: string): PhaseProduct | undefined => {
        const p = byKey.get(key);
        return p && { name: p.name, category: p.category, actives: readings.get(p.id)!.actives.map((a) => a.activeClass) };
      },
      nameOf: (key: string) => byKey.get(key)?.name ?? t.common.product,
    };
  }, [products, t]);

  // First run: freeze the D4 reintroduction order computed from the library.
  const needsQueue = data !== undefined && data.reintroQueue === null && products !== undefined && products.length > 0;
  useEffect(() => {
    if (!needsQueue) return;
    const items = lib.list.filter((p) => p.status !== 'removed').map((p) => analyze(p, lib.readings.get(p.id)!));
    void saveReintroQueue(reintroQueue(proposeReset(items)));
  }, [needsQueue, lib]);

  const queue = data?.reintroQueue;
  const phases = useMemo(() => buildPhases(queue ?? []), [queue]);

  if (!data || !allChecks || challenge === undefined || !products) return null;
  const { triage, profile } = data;
  // The profile adjusts the plan (T4 → no retinoid nights).
  const plan = { ...data.plan, settings: effectiveSettings(data.plan.settings, profile) };
  // F8: climbing marked in the diary makes that day a climbing day (BHA tonight).
  // Only for what the viewed day shows; the saved settings stay as they are.
  // Fixed sports (Ajustes) come marked in the diary until she decides otherwise.
  const recentDiary = withFixedSports(storedRecentDiary, plan.settings, now);
  const allDiary = withFixedSports(storedAllDiary, plan.settings, now);
  const dayPlan = { ...plan, settings: withDiaryClimbs(plan.settings, allDiary, day) };
  const name = profile?.name.trim() ?? '';
  const week = weekNumber(plan.settings.start, day);
  const wk = week || 1;
  const dow = dowOf(day);
  const phase = phaseFor(phases, wk);
  const ctx = { phases, state: dayPlan, week: wk, dow, date: day, products: lib.routine };
  const am = buildMorning(ctx);
  const pm = buildEvening(ctx);
  // Today's rules (R10, F1, F2) shown on the steps themselves.
  // Weekly check-in weeks run Monday–Sunday, apart from the plan weeks.
  const cw = checkInWeek(plan.settings.start, day);
  const adviceInput = { date: day, week: cw, logs, diary: allDiary };
  const amAdvice = adviseSteps(am, lib.routine, adviceInput);
  const pmAdvice = adviseSteps(pm, lib.routine, adviceInput);
  // F5: warning signs marked in the diary add T7 to the pinned alarm.
  const allTriage = [...new Set([...triage, ...diaryTriage(recentDiary, now)])];
  const banners = computeBanners({ phases, state: dayPlan, week, dow, today: day, triage: allTriage, viewingPast: !isToday, profile: profileStatus(profile) });

  // Tips are for today only.
  const tips = isToday ? computeTips({ phases, state: dayPlan, week, dow, today: day, logs, diary: recentDiary, sportDays: plan.settings.sports ? fixedSportDays(plan.settings.sports) : profile?.sportDays, dailyMakeup: profile?.makeup === 'daily' }) : [];

  const go = (o: number) => setOffset(clampOffset(o));
  const h = now.getHours();
  // Small hours count as night: "Good morning" at 2:00 makes no sense.
  const greeting = h >= 6 && h < 13 ? t.app.greeting.morning : h >= 13 && h < 20 ? t.app.greeting.afternoon : t.app.greeting.night;
  const dateText = fmtDate(day, { weekday: 'long', day: 'numeric', month: 'long' });
  const dayLabel = offset === 0 ? t.common.today : offset === -1 ? t.common.yesterday : null;
  const chip = week === 0
    ? t.app.chipNotStarted
    : phase.id === 'reset'
      ? t.app.chipReset(week, phase.to)
      : t.app.chipPhase(week, phaseText(t, phase.id, lib.productOf(phase.id)).name);

  // Ticking a step clears a skip; skipping clears the tick.
  const toggle = (id: string) => saveChecks(dayKey, { ...checks, [id]: !checks[id], [SKIP_PREFIX + id]: false });
  const skip = (id: string) =>
    saveChecks(dayKey, { ...checks, [id]: false, [SKIP_PREFIX + id]: !checks[SKIP_PREFIX + id] });

  const scoreInput = { phases, products: lib.routine, state: plan, today: now, checksByDate: { ...allChecks, [dayKey]: checks }, noteDates, logs, diary: allDiary };
  const score = computeScore(scoreInput);
  const completeDates = Object.keys(scoreInput.checksByDate).filter((d) =>
    d <= toYmd(now) && dayProgress(phases, lib.routine, plan, parseYmd(d), scoreInput.checksByDate[d]).complete);

  const bannersEl = <Banners banners={banners} plan={dayPlan} phases={phases} day={day} nameOf={lib.nameOf} onOpenQuiz={() => setQuizOpen(true)} />;
  // R11: tonight's LED program (Shark: one light session a day, 8-week cycles).
  const led = ledTonight(plan.settings.led, day);
  const ledText = led ? t.routine.ledProgram(t.routine.ledMode[led.mode], LED_MINUTES[led.mode], led.week) : undefined;
  const amCard = (folded: boolean) => (
    <RoutineCard key={`am-${folded}`} kind="am" title={t.app.morning} subtitle={t.app.steps(am.length)} steps={am} checks={checks} productById={lib.byId} advice={amAdvice} onToggle={toggle} onSkip={skip} folded={folded} note={t.routine.eyeNote} />
  );
  const pmCard = (folded: boolean) => (
    <RoutineCard
      key={`pm-${folded}`} kind="pm" title={t.app.evening}
      subtitle={t.app.tonight(isToday, t.treatment[treatmentFor(dayPlan.settings, dow, wk)].short)}
      steps={pm} checks={checks} productById={lib.byId} advice={pmAdvice} onToggle={toggle} onSkip={skip} folded={folded} ledText={ledText}
    />
  );
  const diaryEl = <DiaryCard date={day} today={now} onOpenDay={go} recentDiary={recentDiary} onOpenPhotos={() => setTab('photos')} fixedSports={fixedSportsOn(plan.settings, day, now)} />;
  // Always morning then evening; the one that's due opens, the other stays folded.
  // The day changes at 00:00: morning is due until 15:00, then the evening.
  const eveningDue = h >= 15;
  // Moving between days only matters for the routine and the diary.
  const showDayNav = tab === 'today' || tab === 'diary';
  const tabLabel: Record<Tab, string> = {
    today: t.app.tabToday, diary: t.app.tabDiary, plan: t.app.tabPlan, products: t.app.tabProducts, photos: t.app.tabPhotos, me: t.app.tabMe,
  };

  return (
    <div className="wrap tab-layout">
      <UpdateBar />
      <DemoBar />
      <header>
        <div>
          <div className="kicker">{t.app.kicker(name)}</div>
          <h1>{greeting}{name ? <>, <em>{name}</em></> : ''}</h1>
          {showDayNav && <div className="daynav">
            <button className="navbtn" aria-label={t.app.prevDay} disabled={offset <= -MAX_DAYS_BACK} onClick={() => go(offset - 1)}>‹</button>
            <div className="date">
              {dayLabel && <b>{dayLabel} · </b>}
              {capitalize(dateText)}
            </div>
            <button className="navbtn" aria-label={t.app.nextDay} disabled={isToday} onClick={() => go(offset + 1)}>›</button>
            {!isToday && <button className="backtoday" onClick={() => go(0)}>{t.app.backToday}</button>}
          </div>}
        </div>
        <div className="hdr-right">
          <span className="chip"><span className="dot" />{chip}</span>
          {score.streak > 0 && <span className="chip" title={t.app.streakTitle}><Glyph emoji="🔥" icon="flame" size={15} /> {score.streak}</span>}
          <button className="iconbtn" title={t.app.settings} aria-label={t.app.settings} onClick={() => setSettingsOpen(true)}>⚙</button>
        </div>
      </header>

      {tab === 'today' && (<>
        {bannersEl}
        <div className="routines">
          {amCard(isToday && eveningDue)}
          {pmCard(isToday && !eveningDue)}
        </div>
        <TipsCard tips={tips} nameOf={lib.nameOf} limit={2} />
        {isToday && weeklyPhotoDue(now, photosToday, !!plan.settings.photoReminder) && (
          <button type="button" className="go-row photo-due" onClick={() => setTab('photos')}>
            <span><Glyph emoji="📷" icon="camera" size={18} /> {t.app.photoDue}<small>{t.app.photoDueHint}</small></span><span aria-hidden="true">›</span>
          </button>
        )}
        <button type="button" className="go-row" onClick={() => setTab('diary')}>
          <span>{t.app.skinToday}</span><span aria-hidden="true">›</span>
        </button>
      </>)}
      {tab === 'diary' && (<>
        {diaryEl}
        <Tracker current={cw || 1} start={plan.settings.start} />
      </>)}
      {tab === 'photos' && (<>
        <PhotosPage settings={plan.settings} today={now} />
      </>)}
      {tab === 'plan' && (<>
        <WeekStrip days={weekStrip(dayPlan.settings, day)} today={now} selected={day} onPick={(o) => { go(o); setTab('today'); }} />
        <PlanTimeline phases={phases} week={wk} plan={plan} productOf={lib.productOf} />
      </>)}
      {tab === 'products' && <ProductsPage />}
      {tab === 'me' && (<>
        <ProgressCard score={score} />
        <ChallengeCard challenge={challenge} today={now} phases={phases} plan={plan} completeDates={completeDates} nameOf={lib.nameOf} />
        <div className="section me-links">
          <button type="button" className="go-row" onClick={() => setQuizOpen(true)}><span>{t.app.meProfile}</span><span aria-hidden="true">›</span></button>
          <button type="button" className="go-row" onClick={() => setSettingsOpen(true)}>
            <span>{t.app.meSettings}<small>{t.app.meSettingsHint}</small></span><span aria-hidden="true">›</span>
          </button>
        </div>
      </>)}
      <nav className="bottom-tabs" aria-label={t.app.sections}>
        {BOTTOM_TABS.map(({ tab: id, icon }) => {
          const on = tab === id;
          return (
            <button key={id} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined} onClick={() => setTab(id)}>
              <span className="bt-ico" aria-hidden="true">{icon}</span>{tabLabel[id]}
            </button>
          );
        })}
      </nav>

      <p className="foot">{t.app.foot}</p>

      {quizOpen && (
        <QuizSheet initial={profile} hasChallenge={!!challenge} today={now} onClose={() => setQuizOpen(false)} />
      )}

      <SettingsSheet
        profile={profile}
        onOpenQuiz={() => { setSettingsOpen(false); setQuizOpen(true); }}
        open={settingsOpen}
        settings={plan.settings}
        week={wk}
        onClose={() => setSettingsOpen(false)}
        onClearDay={() => saveChecks(dayKey, {})}
        clearLabel={isToday ? t.app.clearToday : t.app.clearDay}
      />
    </div>
  );
}
