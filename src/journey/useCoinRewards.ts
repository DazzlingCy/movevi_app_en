import { useEffect, useRef, useState } from 'react';
import { exerciseDay } from './dailyExercise';
import { cashBalance, coinBalance, coinDayProgress, getAvailableMedals, getExchangedMedals, getMedalDraws, getMedalLotteryDayStock, importMileageGrants, readCoinLedger, recordCashExchange, recordCashWithdrawal, recordCityRelayReward, recordMedalDraw, recordMedalExchange, recordStarterClaim, recordTeamRouteReward, settleCoinWorkout, recordReviewCashReward, type CoinLedger, type CoinTrack, type CoinWorkout, type MedalDrawEntry } from './coinRewards';
import type { MileageGrant } from './mileageTeams';
import type { CityRelayAttempt } from './cityRelay';
import type { PuzzleTeam } from './puzzleTeam';
import { MEDAL_LOTTERY_DRAW_COST, PREVIEW_AVAILABLE_MEDALS } from './medalLottery';
import { reviewStorageKey } from './reviewStorage';

export function useCoinRewards(accountId?: string) {
  const key = accountId && reviewStorageKey('movevi-coins', accountId);
  const paypalKey = key && `${key}:paypal`;
  const read = () => key ? readCoinLedger(localStorage.getItem(key)) : [];
  const readPayPal = () => {
    try { return paypalKey ? localStorage.getItem(paypalKey) ?? '' : ''; } catch { return ''; }
  };
  const [ledger, setLedger] = useState<CoinLedger>(() => {
    try { return read(); } catch { return []; }
  });
  const latest = useRef(ledger);
  const [payPalEmail, setPayPalEmail] = useState(readPayPal);
  const [now, setNow] = useState(Date.now);
  const previewMedals = accountId ? PREVIEW_AVAILABLE_MEDALS : [];

  useEffect(() => {
    if (!key) return;
    const refreshDay = () => setNow(Date.now());
    const sync = (event: StorageEvent) => {
      if (event.key === paypalKey || event.key === null) setPayPalEmail(event.newValue ?? '');
      if (event.key !== key && event.key !== null) return;
      latest.current = readCoinLedger(event.newValue);
      setLedger(latest.current);
      refreshDay();
    };
    const timer = window.setInterval(refreshDay, 15_000);
    window.addEventListener('focus', refreshDay);
    window.addEventListener('storage', sync);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshDay);
      window.removeEventListener('storage', sync);
    };
  }, [key, paypalKey]);

  const update = (apply: (previous: CoinLedger) => CoinLedger) => {
    if (!key) return false;
    try {
      const previous = read();
      const next = apply(previous);
      if (next === previous) return false;
      localStorage.setItem(key, JSON.stringify(next));
      latest.current = next;
      setLedger(next);
      setNow(Date.now());
      return true;
    } catch { return false; }
  };
  const withLedgerLock = <T,>(mutate: () => T) => key && navigator.locks
    ? navigator.locks.request(key, mutate) : mutate();
  const claimActivityReward = async (apply: (ledger: CoinLedger) => CoinLedger) => withLedgerLock(() => {
    let credited = 0;
    const saved = update(previous => {
      const next = apply(previous);
      credited = coinBalance(next) - coinBalance(previous);
      return next;
    });
    return saved ? credited : 0;
  });

  const day = exerciseDay(now);
  return {
    demo: Boolean(accountId),
    isPreview: Boolean(accountId),
    trackWorkouts: Boolean(accountId),
    ledger,
    balance: coinBalance(ledger),
    cashCents: cashBalance(ledger),
    canSimulateWithdrawal: Boolean(accountId),
    payPalEmail,
    today: coinDayProgress(ledger, now),
    starterClaims: new Set(ledger.flatMap(entry => entry.kind === 'starter-claim' && exerciseDay(entry.at) === day ? [entry.track] : [])),
    replayStarterClaims: false,
    availableMedals: getAvailableMedals(ledger, previewMedals),
    exchangedMedals: getExchangedMedals(ledger).reverse(),
    medalDraws: getMedalDraws(ledger),
    medalLotteryStock: getMedalLotteryDayStock(ledger, now),
    claimedTeamPeriods: new Set<string>(ledger.flatMap(entry => entry.kind === 'team-route-reward' ? [entry.periodId] : [])),
    cityRelayClaims: ledger.filter(entry => entry.kind === 'city-relay-reward'),
    claimTeamRouteReward: (team: PuzzleTeam, at: number) => claimActivityReward(ledger => recordTeamRouteReward(ledger, team, at)),
    claimCityRelayReward: (attempt: CityRelayAttempt, at: number) => claimActivityReward(ledger => recordCityRelayReward(ledger, attempt, at)),
    syncMileageGrants: (grants: readonly MileageGrant[]) => claimActivityReward(ledger => importMileageGrants(ledger, grants)),
    async exchangeMedals(ids: readonly string[]) {
      const exchange = () => {
        const selected = new Set(ids);
        let earned = 0;
        const saved = update(previous => {
          const medals = getAvailableMedals(previous, previewMedals).filter(medal => selected.has(medal.id));
          const entry = recordMedalExchange(previous, medals, Date.now());
          if (!entry) return previous;
          earned = entry.coins;
          return [...previous, entry];
        });
        return saved ? earned : 0;
      };
      return withLedgerLock(exchange);
    },
    async drawMedalLottery() {
      const draw = () => {
        let outcome: MedalDrawEntry | { message: string } = { message: 'Could not save your draw. Try again.' };
        const saved = update(previous => {
          const at = Date.now();
          if (!getMedalLotteryDayStock(previous, at).some(count => count > 0)) {
            outcome = { message: 'All prizes were drawn today. Try again tomorrow.' };
            return previous;
          }
          if (coinBalance(previous) < MEDAL_LOTTERY_DRAW_COST) {
            outcome = { message: 'Not enough coins. Trade landmark medals to earn more.' };
            return previous;
          }
          const id = 'medal-draw-' + crypto.getRandomValues(new Uint32Array(4)).join('-');
          const entry = recordMedalDraw(previous, id, at);
          if (!entry) return previous;
          outcome = entry;
          return [...previous, entry];
        });
        return !saved && 'prizeIndex' in outcome ? { message: 'Could not save your draw. Try again.' } : outcome;
      };
      return withLedgerLock(draw);
    },
    async claimStarter(track: CoinTrack) {
      return withLedgerLock(() => update(previous => recordStarterClaim(previous, track, Date.now())) ? { credited: true } : null);
    },
    record(workout: CoinWorkout): ReturnType<typeof settleCoinWorkout> | undefined {
      let entry: ReturnType<typeof settleCoinWorkout> = null;
      const saved = update(previous => {
        entry = settleCoinWorkout(previous, workout);
        return entry ? [...previous, entry] : previous;
      });
      return saved ? entry ?? undefined : undefined;
    },
    creditCash(id: string, cents: number, at = Date.now()) {
      return update(previous => recordReviewCashReward(previous, id, cents, at))
        || latest.current.some(entry => entry.kind === 'review-cash-reward' && entry.id === id && entry.cents === cents);
    },
    async exchangeCash(coins: number, id: string) {
      return withLedgerLock(() => update(previous => recordCashExchange(previous, coins, id, Date.now())));
    },
    async loadDemoBalance() {
      return withLedgerLock(() => update(previous => previous.some(entry => entry.id === 'demo-cash-credit')
        ? previous : [...previous, { kind: 'demo-cash-credit', id: 'demo-cash-credit', at: Date.now(), cents: 100 }]));
    },
    async setPayPalBinding(email: string) {
      if (!paypalKey || (email && !/^\S+@\S+\.\S+$/.test(email))) return false;
      return withLedgerLock(() => {
        try {
          if (email) localStorage.setItem(paypalKey, email);
          else localStorage.removeItem(paypalKey);
          setPayPalEmail(email);
          return true;
        } catch { return false; }
      });
    },
    async withdraw(amount: string | number, id: string) {
      return withLedgerLock(() => Boolean(readPayPal()) && update(previous => recordCashWithdrawal(previous, amount, id, Date.now())));
    },
  };
}
