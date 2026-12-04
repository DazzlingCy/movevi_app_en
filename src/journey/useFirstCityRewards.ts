import { useCallback, useEffect, useRef, useState } from 'react';
import { bindFirstCity, claimFirstCityReward, completeFirstCityRoute, emptyFirstCityRewards, FIRST_CITY_REWARDS_STORAGE, observeFirstCityRewards, type FirstCityRewardsState, type FirstCityTaskId } from './firstCityRewards';
import type { JourneyState } from './types';
import { reviewStorageKey } from './reviewStorage';

export function useFirstCityRewards(initial: FirstCityRewardsState, journey: JourneyState, connected: boolean, ready: boolean, accountId?: string) {
  const key = accountId && reviewStorageKey(FIRST_CITY_REWARDS_STORAGE, accountId);
  const [state, setState] = useState(initial);
  const latest = useRef(initial);
  const [storageFailed, setStorageFailed] = useState(false);
  const commit = useCallback((next: FirstCityRewardsState) => {
    if (next === latest.current) return;
    latest.current = next;
    setState(next);
    if (!key) return;
    try { localStorage.setItem(key, JSON.stringify(next)); setStorageFailed(false); }
    catch { setStorageFailed(true); }
  }, [key]);
  useEffect(() => {
    if (!ready || !key) return;
    let next = latest.current;
    if (!next.firstCityId) next = bindFirstCity(next, journey.currentCityId, journey.completedRouteIdsByCity[journey.currentCityId] ?? []);
    const id = next.firstCityId!;
    next = observeFirstCityRewards(next, connected, id, journey.completedRouteIdsByCity[id] ?? []);
    commit(next);
  }, [journey, connected, ready, key, commit]);
  return {
    state, storageFailed,
    bind(cityId: string, routeIds: readonly string[]) { commit(bindFirstCity(latest.current, cityId, routeIds)); },
    completeRoute(cityId: string, routeId: string) { commit(completeFirstCityRoute(latest.current, cityId, routeId)); },
    claim(taskId: FirstCityTaskId, credit: (id: string, cents: number, at: number) => boolean) {
      const result = claimFirstCityReward(latest.current, taskId);
      if (!result.success || !result.claim) return result;
      if (!key || !credit(`first-city:${taskId}`, result.claim.amountCents, Date.parse(result.claim.claimedAt))) {
        setStorageFailed(true);
        return { state:latest.current, success:false, message:'Could not save your reward. Try again.' };
      }
      commit(result.state);
      return result;
    },
  };
}
