import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { Clock3, Flame, Footprints, Pencil, X } from 'lucide-react';
import type { RunResult } from '../../journey/types';
import { dailyGoalPercentage, DEFAULT_DAILY_GOAL_KM, isValidDailyGoal } from '../../journey/dailyExercise';
import Modal from './Modal';
import styles from './HomeRunElements.module.css';

const distanceFormatter = new Intl.NumberFormat('en-US', { minimumFractionDigits:1, maximumFractionDigits:3, useGrouping:false });

export function RunIcon({ animated = false }: { animated?: boolean }) {
  return <svg className={animated ? styles.runningFigure : undefined} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="15" cy="4" r="2" />
    <path d="m12 9-2 6" />
    <path className={styles.frontArm} d="m12 9 4 3 4-1" />
    <path className={styles.backArm} d="m12 9-3 4H5" />
    <path className={styles.frontLeg} d="m10 15 4 3-1 4" />
    <path className={styles.backLeg} d="m10 15-4 3-3-1" />
  </svg>;
}

export function CityRunProgress({ cityName, completed, total, current }: { cityName: string; completed: number; total: number; current: boolean }) {
  const count = Math.min(total, Math.max(0, completed));
  const finished = total > 0 && count === total;
  return <div className={styles.track} data-state={finished ? 'completed' : current ? 'current' : 'locked'} role="progressbar" aria-label={`${cityName} route progress`} aria-valuemin={0} aria-valuemax={total} aria-valuenow={count} aria-valuetext={`${count} of ${total} routes complete`}>
    <div className={styles.segments} aria-hidden="true" style={{ gridTemplateColumns: `repeat(${Math.max(1,total)}, minmax(0, 1fr))` }}>
      {Array.from({ length: total }, (_, index) => (
        <i key={index} data-complete={index < count} data-latest={current && !finished && index === count - 1} />
      ))}
      {current && total > 0 && !finished && (
        <span className={styles.runnerMarker} style={{ '--runner-progress': `${count / total * 100}%` } as CSSProperties}>
          <RunIcon animated />
        </span>
      )}
    </div>
    <svg className={styles.finish} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 22V3h15v11H4" />
      <path d="M4 3h5v5H4zm5 5h5v6H9zm5-5h5v5h-5z" fill="currentColor" stroke="none" />
    </svg>
  </div>;
}

function DailyGoalRing({ distanceKm, goalKm, animate }: { distanceKm: number; goalKm: number; animate: boolean }) {
  const percentage = dailyGoalPercentage(distanceKm, goalKm);
  const state = percentage === 100 ? 'complete' : distanceKm <= 0 ? 'empty' : 'active';
  const fill = useRef<SVGCircleElement>(null);
  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (!animate || percentage === 0 || motion.matches || fill.current?.closest('[data-reduced-motion="true"]')) return;
    const animation = fill.current?.animate([{ strokeDashoffset:100 }, { strokeDashoffset:100 - percentage }], { duration:2000, easing:'cubic-bezier(.3,0,.2,1)' });
    const cancel = () => animation?.cancel();
    motion.addEventListener('change', cancel);
    return () => { cancel(); motion.removeEventListener('change', cancel); };
  }, [percentage, goalKm, animate]);
  return <div className={styles.goalRing} data-state={state} data-complete={percentage === 100} role="progressbar" aria-label="Daily distance goal" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentage} aria-valuetext={`${state === 'empty' ? 'Not started. ' : state === 'complete' ? 'Goal reached. ' : ''}${percentage}% complete, ${distanceKm} of ${goalKm} km today`}>
    <svg viewBox="0 0 60 60" aria-hidden="true">
      <circle className={styles.goalTrack} cx="30" cy="30" r="25" />
      <circle ref={fill} className={styles.goalFill} cx="30" cy="30" r="25" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - percentage} strokeOpacity={percentage > 0 ? 1 : 0} />
    </svg>
    <span className={styles.goalPercentage} aria-hidden="true">{percentage}<small>%</small></span>
  </div>;
}

export function TodayExerciseSummary({ today, goalKm, animate, onEdit }: { today: RunResult; goalKm: number; animate: boolean; onEdit: () => void }) {
  const distance = distanceFormatter.format(today.distanceKm);
  const state = today.distanceKm >= goalKm ? 'complete' : today.distanceKm <= 0 ? 'empty' : 'active';
  return <section className={styles.dailySummary} data-state={state} role="group" aria-label="Daily activity">
        <button className={styles.editGoalAction} type="button" aria-label={`Edit daily goal, currently ${goalKm} km`} aria-haspopup="dialog" onPointerDown={event => event.stopPropagation()} onClick={event => { event.stopPropagation(); onEdit(); }} />
        <span className={styles.dailyLabel}>Today<Pencil aria-hidden="true" /></span>
        <DailyGoalRing distanceKm={today.distanceKm} goalKm={goalKm} animate={animate} />
        <strong className={styles.dailyDistance} aria-label={`${distance} kilometers today`}>{distance}<small>km</small></strong>
        <span className={styles.dailyTarget}>
          {state === 'empty' ? <span>Not started</span> : <span>Goal</span>}
          <span className={styles.targetDistance}>{goalKm} km</span>
        </span>
    </section>;
}

export function DailyGoalEditor({ goalKm, onSave, onClose }: { goalKm: number; onSave: (value: number) => void; onClose: () => void }) {
  const [draft, setDraft] = useState(String(goalKm));
  const [error, setError] = useState('');
  const id = useId();
  return <div className={styles.goalLayer}><Modal labelId={`${id}-title`} onClose={onClose} className={styles.goalEditor}>
    <form noValidate onSubmit={event => {
      event.preventDefault();
      const value = Number(draft);
      if (!isValidDailyGoal(value)) { setError('Enter 0.1 to 100 km, with up to one decimal place.'); return; }
      onSave(value);
    }}>
      <header><h2 id={`${id}-title`}>Daily distance goal</h2><button type="button" className={styles.closeGoal} aria-label="Close goal settings" onClick={onClose}><X aria-hidden="true" /></button></header>
      <label htmlFor={`${id}-distance`}>Distance goal</label>
      <div className={styles.goalInput}><input id={`${id}-distance`} type="number" inputMode="decimal" min="0.1" max="100" step="0.1" value={draft} onChange={event => { setDraft(event.target.value); setError(''); }} aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined} /><span>km</span></div>
      <div className={styles.goalPresets} role="group" aria-label="Suggested goals">{[3,DEFAULT_DAILY_GOAL_KM,10].map(value => <button type="button" key={value} aria-pressed={Number(draft) === value} onClick={() => { setDraft(String(value)); setError(''); }}>{value} km</button>)}</div>
      {error && <p id={`${id}-error`} className={styles.goalError} role="alert">{error}</p>}
      <button className={styles.saveGoal} type="submit">Save goal</button>
    </form>
  </Modal></div>;
}

export function HomeSportStats({ cumulative }: { cumulative: RunResult }) {
  return <div className={styles.cityTotals} role="group" aria-label="City workout totals">
      <div><span><Footprints aria-hidden="true" />Distance</span><strong aria-label={`Total distance: ${cumulative.distanceKm.toFixed(1)} kilometers`}>{cumulative.distanceKm.toFixed(1)}<small>km</small></strong></div>
      <div><span><Clock3 aria-hidden="true" />Time</span><strong aria-label={`Total time: ${(cumulative.durationSeconds / 3600).toFixed(1)} hours`}>{(cumulative.durationSeconds / 3600).toFixed(1)}<small>h</small></strong></div>
      <div><span><Flame aria-hidden="true" />Calories</span><strong aria-label={`Calories burned: ${Math.round(cumulative.calories)}`}>{Math.round(cumulative.calories).toLocaleString('en-US')}<small>kcal</small></strong></div>
      </div>;
}
