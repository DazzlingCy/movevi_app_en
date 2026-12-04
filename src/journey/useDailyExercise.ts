import { useEffect, useRef, useState } from 'react';
import { addDailyExercise, createPreviewDailyExercise, DAILY_EXERCISE_STORAGE, DAILY_GOAL_STORAGE, DEFAULT_DAILY_GOAL_KM, dailyExerciseTotals, isValidDailyGoal, readDailyExercise, readDailyGoal } from './dailyExercise';
import type { RunResult } from './types';
import { reviewStorageKey } from './reviewStorage';

export function useDailyExercise(accountId?: string) {
  const exerciseKey = accountId && reviewStorageKey(DAILY_EXERCISE_STORAGE, accountId);
  const goalKey = accountId && reviewStorageKey(DAILY_GOAL_STORAGE, accountId);
  const [goalKm, setGoal] = useState(() => {
    if (!goalKey) return DEFAULT_DAILY_GOAL_KM;
    try { return readDailyGoal(localStorage.getItem(goalKey)); }
    catch { return readDailyGoal(null); }
  });
  const [state, setState] = useState(() => {
    if (!exerciseKey) return readDailyExercise(null);
    try { return readDailyExercise(localStorage.getItem(exerciseKey)); }
    catch { return readDailyExercise(null); }
  });
  const latest = useRef(state);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener('focus', refresh);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, []);
  return {
    goalKm,
    setGoalKm(value: number) {
      if (!isValidDailyGoal(value)) return false;
      setGoal(value);
      if (goalKey) try { localStorage.setItem(goalKey, String(value)); } catch { /* Keep the goal for this session. */ }
      return true;
    },
    totals: dailyExerciseTotals(state, now),
    record(id: string, result: RunResult) {
      const time = Date.now(), next = addDailyExercise(latest.current, id, result, time);
      if (next === latest.current) return;
      latest.current = next; setState(next); setNow(time);
      if (exerciseKey) try { localStorage.setItem(exerciseKey, JSON.stringify(next)); } catch { /* Session totals remain available. */ }
    }
  };
}
