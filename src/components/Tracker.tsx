import { useEffect, useState } from 'react';
import { saveWeeklyLog, useWeeklyLogs } from '../db/hooks';
import type { WeeklyLog } from '../db/db';
import { fmtDate, useT } from '../i18n';
import { checkInWeekDays, weeklyReply } from '../engine';

type ScoreKey = 'comedones' | 'jaw' | 'irritation';
const ROWS: ScoreKey[] = ['comedones', 'jaw', 'irritation'];

/** "23–29 nov", or "28 nov – 6 dic" across months. */
function range(from: Date, to: Date) {
  const sameMonth = from.getMonth() === to.getMonth();
  const end = fmtDate(to, { day: 'numeric', month: 'short' });
  return sameMonth ? `${from.getDate()}–${end}` : `${fmtDate(from, { day: 'numeric', month: 'short' })} – ${end}`;
}

/** Weekly check-in. Opens on `current` (the week of the selected day); any earlier
 * week can be filled in or corrected from the week picker or the history. */
export function Tracker({ current, start }: { current: number; start: string }) {
  const t = useT();
  const tr = t.tracker;
  const logs = useWeeklyLogs();
  const [week, setWeek] = useState(current);
  useEffect(() => setWeek(current), [current]);
  const days = checkInWeekDays(start, week);
  const lastWeek = current - 1;
  const lastMissing = lastWeek >= 1 && !logs.some((l) => l.week === lastWeek);
  const saved = logs.find((l) => l.week === week);
  const [draft, setDraft] = useState<WeeklyLog>({ week, comedones: null, jaw: null, irritation: null, note: '' });
  // null = decide from what's stored: a week already saved opens as "saved".
  const [editing, setEditing] = useState<boolean | null>(null);

  // Load the stored entry for this week once it arrives (or when the week changes).
  const savedKey = saved ? JSON.stringify(saved) : '';
  useEffect(() => {
    setDraft(saved ?? { week, comedones: null, jaw: null, irritation: null, note: '' });
  }, [week, savedKey]);
  useEffect(() => setEditing(null), [week]);

  async function save() {
    await saveWeeklyLog({ ...draft, week });
    setEditing(false);
  }
  const isEditing = editing ?? !saved;
  const reply = saved ? weeklyReply(saved, logs) : [];
  const f = (x: number | null) => (x === null || x === undefined ? '–' : x);

  return (
    <div className="section">
      <h3>{tr.title}</h3>
      <p className="lead">{tr.lead}</p>
      {lastMissing && week !== lastWeek && (
        <div className="trk-missing" role="status">
          <span>{tr.missing(lastWeek)}</span>
          <button type="button" className="btn ghost small" onClick={() => setWeek(lastWeek)}>{tr.fill}</button>
        </div>
      )}
      <div className="trk-week">
        <button type="button" className="navbtn" aria-label={tr.prevWeek} disabled={week <= 1} onClick={() => setWeek(week - 1)}>‹</button>
        <div className="trk-week-l">
          <b>{tr.weekRow(week)}</b>
          <span>{range(days.from, days.to)}{week === current ? ` · ${tr.thisWeek}` : ''}</span>
        </div>
        <button type="button" className="navbtn" aria-label={tr.nextWeek} disabled={week >= current} onClick={() => setWeek(week + 1)}>›</button>
      </div>
      {isEditing || !saved ? (
        <>
          {ROWS.map((key) => (
            <div className="trk-row" key={key}>
              <label id={`lbl-${key}`}>{tr.rows[key].label}</label>
              <div className="dots" role="radiogroup" aria-labelledby={`lbl-${key}`}>
                {[0, 1, 2, 3, 4, 5].map((v) => (
                  <button
                    key={v}
                    role="radio"
                    aria-checked={draft[key] === v}
                    className={draft[key] === v ? 'on' : ''}
                    onClick={() => setDraft((d) => ({ ...d, [key]: v }))}
                  >{v}</button>
                ))}
              </div>
            </div>
          ))}
          <textarea
            placeholder={tr.notePlaceholder}
            value={draft.note}
            onChange={(e) => { const note = e.target.value; setDraft((d) => ({ ...d, note })); }}
          />
          <div style={{ marginTop: 8 }}>
            <button className="pill ok" onClick={save}>{tr.save}</button>
          </div>
        </>
      ) : (
        <div className="diary-saved" aria-live="polite">
          <div className="diary-saved-head">
            <span className="diary-saved-badge">✓ {tr.savedEntry}</span>
            <button type="button" className="btn ghost small" onClick={() => setEditing(true)}>{t.common.edit}</button>
          </div>
          <div className="dl-tags">
            {ROWS.map((key) => (
              <span key={key} className="dtag mini">{tr.rows[key].label}: <b>{saved[key] ?? tr.noScore}</b></span>
            ))}
          </div>
          {saved.note?.trim() && <p className="diary-saved-text">{saved.note}</p>}
          <div className="diary-reply">
            <div className="diary-list-title">{tr.replyTitle}</div>
            <ul className="tip-list">
              {reply.map((r) => (
                <li key={r.id} className={`tip${r.severity === 'warn' ? ' warn' : ''}`}>
                  <span className="tip-ico">{r.severity === 'warn' ? '!' : '✓'}</span>
                  <span>
                    {tr.reply[r.id]}
                    {r.changes && (
                      <span className="trk-changes">
                        {r.changes.map((c) => <span key={c.key}>{tr.change(tr.rows[c.key].label, c.from, c.to)}</span>)}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      {logs.length > 0 && (
        <div className="hist">
          <table>
            <thead><tr><th>{tr.history}</th>{ROWS.map((k) => <th key={k}>{tr.rows[k].short}</th>)}</tr></thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.week} className={l.week === week ? 'on' : ''}>
                  <td><button type="button" className="linkbtn" aria-label={tr.openWeek(l.week)} onClick={() => setWeek(l.week)}>{tr.weekRow(l.week)} ›</button></td>
                  <td>{f(l.comedones)}</td><td>{f(l.jaw)}</td><td>{f(l.irritation)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
