import { getJourneyCity } from './data';
import type { JourneyRoute } from './types';

export interface LandmarkMedal {
  id: string;
  cityId: string;
  name: string;
}

export const COINS_PER_LANDMARK_MEDAL = 500;
export const MEDAL_LOTTERY_DRAW_COST = 500;
export const COIN_LOTTERY_NAME = 'Coin Draw';
export const MEDAL_EXCHANGE_NAME = 'Trade Medals';

export function getMedalLandmarks(route: Pick<JourneyRoute, 'landmarks' | 'medalLandmarks'>) {
  return [...new Set(route.medalLandmarks ?? route.landmarks)];
}

function createPreviewMedals(cityId: string, count: number, batch = 'preview') {
  const names = new Set(getJourneyCity(cityId)?.routes.flatMap(route => getMedalLandmarks(route)));
  return [...names].slice(0, count).map(name => ({ id: `${batch}:${cityId}:${name}`, cityId, name }));
}

// The starter pack is distinct from medals redeemed in earlier previews.
export const PREVIEW_AVAILABLE_MEDALS = createPreviewMedals('tokyo', 5, 'preview:starter');
export const PREVIEW_EXCHANGED_MEDALS = createPreviewMedals('sydney', 10);

export function getRunMedals(route: JourneyRoute, runId: string): LandmarkMedal[] {
  return getMedalLandmarks(route)
    .map(name => ({ id: runId + ':' + route.cityId + ':' + name, cityId: route.cityId, name }));
}

export const MEDAL_LOTTERY_PRIZES = [
  { level: '1st Prize', cents: 1660, count: 1 },
  { level: '2nd Prize', cents: 1260, count: 2 },
  { level: '3rd Prize', cents: 660, count: 2 },
  { level: '4th Prize', cents: 240, count: 10 },
  { level: '5th Prize', cents: 166, count: 11 },
  { level: '6th Prize', cents: 1, count: 274 },
] as const;

export const MEDAL_LOTTERY_POOL_SIZE = MEDAL_LOTTERY_PRIZES.reduce((total, prize) => total + prize.count, 0);

export function medalPrizeCents(prizeIndex: number) {
  return MEDAL_LOTTERY_PRIZES[prizeIndex].cents;
}

export function getMedalLotteryStock(wins: readonly number[]) {
  return MEDAL_LOTTERY_PRIZES.map(({ count }, index) =>
    Math.max(0, count - wins.filter(prizeIndex => prizeIndex === index).length),
  );
}

export function selectMedalLotteryPrize(stock: readonly number[], random = Math.random()) {
  const remaining = stock.reduce((total, count) => total + count, 0);
  let slot = Math.floor(random * remaining);
  for (const [index, count] of stock.entries()) {
    if (slot < count) return index;
    slot -= count;
  }
  return -1;
}
