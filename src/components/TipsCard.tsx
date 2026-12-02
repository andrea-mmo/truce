import { useState } from 'react';
import type { Tip } from '../engine';
import { useT } from '../i18n';

/** `limit`: show only the first ones (warnings come first) and a "see more" button. */
export function TipsCard({ tips, nameOf, limit }: { tips: Tip[]; nameOf: (key: string) => string; limit?: number }) {
  const t = useT();
  const [all, setAll] = useState(false);
  if (!tips.length) return null;
  const shown = limit && !all ? tips.slice(0, limit) : tips;
  const hidden = tips.length - shown.length;
  return (
    <div className="section tips">
      <h3>{t.tipsCard.title}</h3>
      {!limit && <p className="lead">{t.tipsCard.lead}</p>}
      <ul className="tip-list">
        {shown.map((tip, i) => {
          const text = t.tips[tip.id];
          return (
            <li key={`${tip.id}-${i}`} className={`tip ${tip.severity}`}>
              <div className="tip-ico" aria-hidden="true">{tip.severity === 'warn' ? '!' : 'i'}</div>
              <div>
                <b>{text.title}</b>
                <p>{text.body(tip, nameOf)}</p>
                <details>
                  <summary>{t.tipsCard.why}</summary>
                  <p>{text.why}</p>
                  <p className="tip-src">{t.common.source(text.source)}. {t.tipsCard.evidence}</p>
                </details>
              </div>
            </li>
          );
        })}
      </ul>
      {hidden > 0 && <button type="button" className="btn ghost small tips-more" onClick={() => setAll(true)}>{t.tipsCard.more(hidden)}</button>}
    </div>
  );
}
