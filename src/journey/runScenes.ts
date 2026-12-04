import { getJourneyCity, hasPublishedCityRoutes } from './data';
import type { JourneyRoute } from './types';

interface SceneCover {
  image: string;
  title: string;
}

export interface SceneRoutePreview extends SceneCover {
  backdropHue?: number;
  preview: Pick<JourneyRoute, 'name' | 'distanceKm' | 'durationMinutes' | 'description' | 'landmarks'>;
}

export type SceneContent = SceneRoutePreview | (SceneCover & { cityId: string; routeOrder: number; preview?: never });

type RunSceneId = 'beach' | 'forest' | 'architecture' | 'midday';

export interface RunSceneMode {
  id: RunSceneId | `tag:${string}`;
  label: string;
  backdropHue: number;
  entries: readonly [SceneContent, ...SceneContent[]];
}

export interface RunScene extends RunSceneMode {
  id: RunSceneId;
  group: 'natural' | 'lifestyle';
}

export const CITY_CARD_MODE_LABEL = 'Explore World';

const thumbnailCovers = new Set(['architecture-giza', 'beach-sydney', 'break-florence', 'break-singapore', 'forest-auckland', 'road']);

export function runSceneImage(entry: Pick<SceneCover, 'image'>, size: 'cover' | 'thumbnail' = 'cover') {
  const folder = size === 'thumbnail' && thumbnailCovers.has(entry.image) ? 'images/run-scenes/thumbnails/' : 'images/run-scenes/';
  return (import.meta.env?.BASE_URL ?? './') + folder + entry.image + '.webp';
}

export const RUN_SCENES: readonly RunScene[] = [
  {
    id: 'beach',
    group: 'natural',
    label: 'Beach',
    backdropHue: 196,
    entries: [
      { image: 'beach-sydney', title: 'Sydney', cityId: 'sydney', routeOrder: 1 },
      { image: 'beach-miami', title: 'Miami', backdropHue: 278, preview: { name: 'Miami Beach Boardwalk', distanceKm: 4.1, durationMinutes: 30, landmarks: ['South Beach', 'Waterfront path', 'Palm-lined promenade'], description: 'Find your pace on a palm-lined path along the ocean.' } },
      { image: 'beach-bali', title: 'Bali', backdropHue: 49, preview: { name: 'Bali Coast Run', distanceKm: 3.4, durationMinutes: 25, landmarks: ['Beach access', 'Coastal path', 'Ocean overlook'], description: 'Take an easy jog along the coast with views of the surf.' } },
    ],
  },
  {
    id: 'forest',
    group: 'natural',
    label: 'Forest',
    backdropHue: 142,
    entries: [
      { image: 'forest-auckland', title: 'Auckland', backdropHue: 84, preview: { name: 'Auckland Forest Trail', distanceKm: 3.6, durationMinutes: 28, landmarks: ['Trailhead', 'Shaded path', 'Canopy overlook'], description: 'Jog at an easy pace through a forest trail with sunlight filtering through the trees.' } },
      { image: 'forest-podgorica', title: 'Podgorica', backdropHue: 145, preview: { name: 'Podgorica Forest Run', distanceKm: 4, durationMinutes: 31, landmarks: ['Forest trailhead', 'Shaded incline', 'Wooded bend'], description: 'Take a quiet jog on a winding trail through the woods.' } },
      { image: 'forest-philadelphia', title: 'Philadelphia', backdropHue: 7, preview: { name: 'Philadelphia Greenway Run', distanceKm: 3.8, durationMinutes: 29, landmarks: ['Greenway entrance', 'Tree-lined stretch', 'Greenway rest area'], description: 'Follow a tree-lined greenway from city streets into a quieter stretch of trail.' } },
    ],
  },
  {
    id: 'architecture',
    group: 'natural',
    label: 'Architecture',
    backdropHue: 29,
    entries: [
      { image: 'architecture-giza', title: 'Great Pyramid of Giza', cityId: 'cairo', routeOrder: 1 },
      { image: 'architecture-abu-dhabi', title: 'Abu Dhabi Presidential Palace', backdropHue: 188, preview: { name: 'Abu Dhabi Palace Run', distanceKm: 3.2, durationMinutes: 24, landmarks: ['Palace plaza', 'Palace arcade', 'Tree-lined avenue'], description: 'Start in the open plaza and run past the palace facade and arches.' } },
      { image: 'architecture-paris', title: 'Notre-Dame de Paris', cityId: 'paris', routeOrder: 3 },
    ],
  },
  {
    id: 'midday',
    group: 'lifestyle',
    label: 'Midday Break',
    backdropHue: 265,
    entries: [
      { image: 'break-florence', title: 'Florence', backdropHue: 29, preview: { name: 'Florence Old Town Walk', distanceKm: 2.6, durationMinutes: 20, landmarks: ['Old Town entrance', 'Neighborhood square', 'Old Town overlook'], description: 'Take a midday walk past the rooftops and historic streets of Florence.' } },
      { image: 'break-buenos-aires', title: 'Buenos Aires', backdropHue: 221, preview: { name: 'Buenos Aires Neighborhood Walk', distanceKm: 2.8, durationMinutes: 22, landmarks: ['Neighborhood entrance', 'Colorful storefronts', 'Corner plaza'], description: 'Stretch your legs with an easy walk through the neighborhood.' } },
      { image: 'break-singapore', title: 'Singapore', cityId: 'singapore', routeOrder: 8 },
      { image: 'break-kyoto', title: 'Kyoto', backdropHue: 329, preview: { name: 'Kyoto Old Streets Walk', distanceKm: 2.5, durationMinutes: 20, landmarks: ['Old street entrance', 'Stone-paved alley', 'Quiet street corner'], description: 'Stroll through Kyoto and look for tiled rooftops and quiet corners.' } },
    ],
  },
];

export function getSceneContentRoute(entry: SceneContent): JourneyRoute | undefined {
  if (!('cityId' in entry)) {
    return {
      ...entry.preview,
      id: entry.image,
      cityId: `scene-${entry.image}`,
      order: 1,
      calories: Math.round(entry.preview.distanceKm * 65),
    };
  }
  if (!hasPublishedCityRoutes(entry.cityId)) return;
  return getJourneyCity(entry.cityId)?.routes.find(route => route.order === entry.routeOrder);
}
