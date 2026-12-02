import { useEffect, useRef, useState } from 'react';
import { BUILTIN_SPORTS, CUSTOM_SPORT_PREFIX, customSportId, DIARY_TAGS, diaryReply, isBuiltinSport, isSkinTodayTag, SKIN_TODAY_TAGS, offsetFor, sportCounts, sweatCounts, parseYmd, SWEAT_LEVELS, tagCounts, toYmd, type DiaryDay, type DiaryTag, type Sweat } from '../engine';
import { addCustomSport, saveDailyNote, saveDailySports, saveDailySweat, saveDailyTags, useCustomSports, useDailyNote, useRecentNotes } from '../db/hooks';
import { fmtDate, useT, type Messages } from '../i18n';
import { usePhotosFor } from '../db/photos';

interface Props {
  date: Date;
  today: Date;
  onOpenDay: (offset: number) => void;
  /** Last 30 days of tags, for the patterns line. */
  recentDiary: DiaryDay[];
  /** Photos live in their own tab; the diary only links there. */
  onOpenPhotos: () => void;
  /** Fixed sports of this day (Ajustes): shown marked until she decides. */
  fixedSports: string[];
}

const SAVE_DELAY_MS = 600;

/** Label of a sport id: built-in from the texts, custom ones by their name. */
export function sportLabel(t: Messages, id: string) {
  return isBuiltinSport(id) ? t.diary.sport[id] : id.startsWith(CUSTOM_SPORT_PREFIX) ? id.slice(CUSTOM_SPORT_PREFIX.length) : id;
}

function niceDate(t: Messages, ymd: string, today: Date) {
  const d = parseYmd(ymd);
  const off = offsetFor(today, d);
  if (off === 0) return t.common.today;
  if (off === -1) return t.common.yesterday;
  return fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' });
}

export function DiaryCard({ date, today, onOpenDay, recentDiary, onOpenPhotos, fixedSports }: Props) {
  const t = useT();
  const dt = t.diary;
  const key = toYmd(date);
  const stored = useDailyNote(key);
  const photoCount = usePhotosFor(key).length;
  const customSports = useCustomSports();
  const [newSport, setNewSport] = useState<string | null>(null);
  const recent = useRecentNotes(6).filter((n) => n.date !== key).slice(0, 5);

  // Local draft while typing; null = show what's stored.
  const [draft, setDraft] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  // null = decide from what's stored: a day with a note opens as "saved".
  const [editing, setEditing] = useState<boolean | null>(null);
  const pending = useRef<{ key: string; text: string; timer: number } | null>(null);

  function flush() {
    const p = pending.current;
    if (!p) return;
    clearTimeout(p.timer);
    pending.current = null;
    saveDailyNote(p.key, p.text).then(() => setStatus('saved'));
  }

  // Changing day (or leaving): save what was typed, then show the new day's note.
  useEffect(() => {
    setDraft(null);
    setStatus('idle');
    setEditing(null);
    return flush;
  }, [key]);

  function onChange(text: string) {
    setDraft(text);
    setEditing(true); // stay open while typing, even after the autosave
    setStatus('saving');
    if (pending.current) clearTimeout(pending.current.timer);
    pending.current = { key, text, timer: window.setTimeout(flush, SAVE_DELAY_MS) };
  }

  const value = draft ?? stored?.note ?? '';
  const isEditing = editing ?? !stored?.note?.trim();
  const isToday = offsetFor(today, date) === 0;
  // A fixed-sport day where she hasn't decided yet comes with the sport marked.
  const prefilled = stored !== undefined && stored?.sports === undefined && fixedSports.length > 0;
  const storedTags = stored?.tags ?? [];
  const tags: DiaryTag[] = prefilled && !storedTags.includes('sport') ? [...storedTags, 'sport'] : storedTags;
  const sports = tags.includes('sport') ? (prefilled ? fixedSports : stored?.sports ?? []) : [];
  const sweat = tags.includes('sport') ? stored?.sweat : undefined;
  const sportOptions = [...BUILTIN_SPORTS, ...customSports.map(customSportId), ...sports.filter((s) => s.startsWith(CUSTOM_SPORT_PREFIX) && !customSports.includes(s.slice(CUSTOM_SPORT_PREFIX.length)))];
  const toggleSport = (id: string) => {
    flush();
    void saveDailySports(key, tags, sports.includes(id) ? sports.filter((x) => x !== id) : [...sports, id]);
  };
  async function addSport() {
    const name = (newSport ?? '').trim().slice(0, 30);
    setNewSport(null);
    if (!name) return;
    await addCustomSport(name);
    const id = customSportId(name);
    if (!sports.includes(id)) await saveDailySports(key, tags, [...sports, id]);
  }
  /** F10/F11: one answer per day (Bien, Seca o tirante, Irritada); tapping the chosen one clears it. */
  const pickSkin = (tag: DiaryTag) => {
    const rest = tags.filter((x) => !isSkinTodayTag(x));
    void saveDailyTags(key, tags.includes(tag) ? rest : [tag, ...rest], sports);
  };
  const toggleTag = (tag: DiaryTag) => {
    // Save any pending text first so both end up in the same entry.
    flush();
    void saveDailyTags(key, tags.includes(tag) ? tags.filter((x) => x !== tag) : [...tags, tag], sports);
  };
  const pickSweat = (level: Sweat) => {
    flush();
    void saveDailySweat(key, tags, sports, sweat === level ? null : level);
  };
  function save() {
    flush();
    setDraft(null);
    setEditing(false);
  }
  const canSave = value.trim() !== '' || tags.length > 0;
  const savedNote = draft ?? stored?.note ?? '';
  const reply = diaryReply(tags, sports);
  const counts = tagCounts(recentDiary, today, 30);
  const patterns = DIARY_TAGS.filter((tag) => (counts[tag] ?? 0) > 0);
  const sCounts = sportCounts(recentDiary, today, 30);
  const sportPatterns = Object.keys(sCounts).sort((a, b) => sCounts[b] - sCounts[a]);
  const swCounts = sweatCounts(recentDiary, today, 30);

  return (
    <div className="section diary">
      <h3>{dt.title} <span className="h-sub">· {niceDate(t, key, today).toLowerCase()}</span></h3>
      <p className="lead">
        {isToday ? dt.leadToday : dt.leadPast} {dt.lead}
      </p>
      <div className="skinpick" role="radiogroup" aria-label={dt.skinQuestion}>
        <span className="sportpick-q">{isToday ? dt.skinQuestion : dt.skinQuestionPast}</span>
        <div className="skinpick-opts">
          {SKIN_TODAY_TAGS.map((tag) => (
            <button
              key={tag}
              role="radio"
              aria-checked={tags.includes(tag)}
              className={`dtag${tags.includes(tag) ? ' on' : ''}${tag === 'stinging' ? ' sting' : ''}`}
              disabled={stored === undefined}
              onClick={() => pickSkin(tag)}
            >{dt.skin[tag]}</button>
          ))}
        </div>
      </div>
      <div className="tagpick" role="group" aria-label={dt.tagsLabel}>
        {DIARY_TAGS.filter((tag) => !isSkinTodayTag(tag)).map((tag) => (
          <button
            key={tag}
            className={`dtag${tags.includes(tag) ? ' on' : ''}${tag === 'warningSigns' ? ' alarm' : ''}`}
            aria-pressed={tags.includes(tag)}
            disabled={stored === undefined}
            onClick={() => toggleTag(tag)}
          >{dt.tag[tag]}</button>
        ))}
      </div>
      {tags.includes('sport') && (
        <div className="sportpick" role="group" aria-label={dt.sportsLabel}>
          <span className="sportpick-q">{dt.sportsQuestion}</span>
          {sportOptions.map((id) => (
            <button key={id} type="button" className={`dtag mini-pick${sports.includes(id) ? ' on' : ''}`} aria-pressed={sports.includes(id)} onClick={() => toggleSport(id)}>
              {sportLabel(t, id)}
            </button>
          ))}
          {newSport === null ? (
            <button type="button" className="dtag mini-pick add" onClick={() => setNewSport('')}>＋ {dt.sportOther}</button>
          ) : (
            <form className="sport-add" onSubmit={(e) => { e.preventDefault(); void addSport(); }}>
              <input autoFocus aria-label={dt.sportOtherLabel} placeholder={dt.sportOtherPlaceholder} maxLength={30} value={newSport} onChange={(e) => setNewSport(e.target.value)} />
              <button type="submit" className="btn small" disabled={!newSport.trim()}>{dt.sportAdd}</button>
              <button type="button" className="btn ghost small" onClick={() => setNewSport(null)}>{t.common.cancel}</button>
            </form>
          )}
          <div className="sweatpick" role="group" aria-label={dt.sweatQuestion}>
            <span className="sportpick-q">{dt.sweatQuestion}</span>
            {SWEAT_LEVELS.map((level) => (
              <button key={level} type="button" className={`dtag mini-pick${sweat === level ? ' on' : ''}`} aria-pressed={sweat === level} onClick={() => pickSweat(level)}>
                {dt.sweat[level]}
              </button>
            ))}
          </div>
          {prefilled && <p className="hint sport-fixed">{dt.sportFixedHint}</p>}
        </div>
      )}
      {isEditing ? (
        <>
          <textarea
            aria-label={dt.noteLabel}
            rows={3}
            value={value}
            disabled={stored === undefined}
            placeholder={dt.notePlaceholder}
            onChange={(e) => onChange(e.target.value)}
            onBlur={flush}
          />
          <div className="diary-actions">
            <div className="diary-status" aria-live="polite">
              {status === 'saving' ? t.common.saving : status === 'saved' ? t.common.saved : ''}
            </div>
            <button type="button" className="btn" disabled={stored === undefined || !canSave} onClick={save}>{t.common.save}</button>
          </div>
        </>
      ) : (
        <div className="diary-saved" aria-live="polite">
          <div className="diary-saved-head">
            <span className="diary-saved-badge">✓ {dt.savedEntry}</span>
            <button type="button" className="btn ghost small" onClick={() => setEditing(true)}>{t.common.edit}</button>
          </div>
          {tags.length > 0 && (
            <div className="dl-tags">
              {tags.map((tag) => <span key={tag} className={`dtag mini${tag === 'warningSigns' ? ' alarm' : ''}`}>{dt.tag[tag]}</span>)}
              {sports.map((id) => <span key={id} className="dtag mini">{sportLabel(t, id)}</span>)}
              {sweat && <span className="dtag mini">{dt.sweatChip(dt.sweat[sweat])}</span>}
            </div>
          )}
          {savedNote.trim() && <p className="diary-saved-text">{savedNote}</p>}
          <div className="diary-reply">
            <div className="diary-list-title">{dt.replyTitle}</div>
            <ul className="tip-list">
              {reply.map((r) => (
                <li key={r.id} className={`tip${r.severity === 'info' ? '' : ' warn'}${r.severity === 'alarm' ? ' alarm' : ''}`}>
                  <span className="tip-ico">{r.severity === 'info' ? '✓' : '!'}</span>
                  <span>{dt.reply[r.id]}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {photoCount > 0 && (
        <button type="button" className="diary-photos-link" onClick={onOpenPhotos}>
          📷 {dt.photosLink(photoCount)} ›
        </button>
      )}

      {patterns.length > 0 && (
        <div className="diary-patterns">
          <span className="diary-list-title">{dt.last30}</span>
          {patterns.map((tag) => <span key={tag} className="pat">{dt.tag[tag]} <b>{counts[tag]}</b></span>)}
          {sportPatterns.map((id) => <span key={id} className="pat sub">{sportLabel(t, id)} <b>{sCounts[id]}</b></span>)}
          {SWEAT_LEVELS.filter((l) => swCounts[l]).map((l) => <span key={l} className="pat sub">{dt.sweatChip(dt.sweat[l])} <b>{swCounts[l]}</b></span>)}
        </div>
      )}

      {recent.length > 0 && (
        <div className="diary-list">
          <div className="diary-list-title">{dt.previous}</div>
          {recent.map((n) => {
            const off = offsetFor(today, parseYmd(n.date));
            const body = (
              <>
                <span className="dl-date">{niceDate(t, n.date, today)}</span>
                <span className="dl-text">
                  {(n.tags ?? []).length > 0 && (
                    <span className="dl-tags">
                      {(n.tags ?? []).map((tag) => <span key={tag} className={`dtag mini${tag === 'warningSigns' ? ' alarm' : ''}`}>{dt.tag[tag]}</span>)}
                      {(n.sports ?? []).map((id) => <span key={id} className="dtag mini">{sportLabel(t, id)}</span>)}
                      {n.sweat && (n.tags ?? []).includes('sport') && <span className="dtag mini">{dt.sweatChip(dt.sweat[n.sweat])}</span>}
                    </span>
                  )}
                  {n.note}
                </span>
              </>
            );
            return off === null ? (
              <div key={n.date} className="dl-item">{body}</div>
            ) : (
              <button key={n.date} className="dl-item link" onClick={() => onOpenDay(off)}>{body}</button>
            );
          })}
        </div>
      )}
    </div>
  );
}
