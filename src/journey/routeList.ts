import type { RouteCategory } from '../data/routeCategories';
import type { JourneyCity } from './types';

const CATEGORY_ORDER: RouteCategory[] = ["Nature", "History", "Culture", "Local Life"];

export function getCityRouteSequence(city: Pick<JourneyCity, 'routes'>) {
  return [...city.routes].sort((a, b) => a.order - b.order);
}

export function groupCityRoutes<T extends {category:RouteCategory}>(routes:readonly T[]) {
  return CATEGORY_ORDER.map(category=>({category,routes:routes.filter(route=>route.category===category)}))
    .filter(group=>group.routes.length>0);
}

export function isSequentialRouteUnlocked(
  routeIndex: number,
  completedRouteIndices: readonly number[],
  sourceUnlocked?: boolean,
  openRouteCount?: number
) {
  if (completedRouteIndices.includes(routeIndex)) return true;
  if (sourceUnlocked === false) return false;
  if (openRouteCount !== undefined && routeIndex > openRouteCount) return false;
  return Array.from({ length: Math.max(0, routeIndex - 1) }, (_, index) => index + 1)
    .every(index => completedRouteIndices.includes(index));
}

export function findVisibleRouteGroup<T extends string>(groups:readonly {category:T;top:number}[],readingLine:number,atBottom=false):T|null {
  if(!groups.length)return null;
  if(atBottom)return groups[groups.length-1].category;
  let current=groups[0].category;
  for(const group of groups){if(group.top>readingLine+4)break;current=group.category;}
  return current;
}
