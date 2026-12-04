import { useState, type CSSProperties, type ReactNode } from 'react';
import { getSceneContentRoute, runSceneImage, type RunSceneMode, type SceneContent } from '../journey/runScenes';
import type { JourneyRoute } from '../journey/types';
import RouteCardRail from './RouteCardRail';
import styles from './DailyRouteRecommendationsView.module.css';

interface Props {
  scene: RunSceneMode;
  homeControls: ReactNode;
  routeIndex: number;
  onRouteIndexChange: (index: number) => void;
  onOpenRunScenes: () => void;
  onRouteClick: (entry: SceneContent, route: JourneyRoute, position: number) => void;
}

export default function RunSceneContentView({ scene, homeControls, routeIndex, onRouteIndexChange, onOpenRunScenes, onRouteClick }: Props) {
  const [activeIndex, setActiveIndex] = useState(routeIndex);
  const backdropStyle = { '--scene-background-hue': scene.backdropHue } as CSSProperties;
  const cards = scene.entries.map((entry, index) => {
    const route = getSceneContentRoute(entry);
    if (!route) return null;
    const active = index === activeIndex;
    return (
      <article key={entry.image} className={styles.route + ' ' + styles.featured + ' ' + styles.sceneCard}>
        <span className={styles.cover}>
          <img className={styles.image} src={runSceneImage(entry)} alt="" width="550" height="960" decoding="async"
            loading={active ? 'eager' : 'lazy'} fetchPriority={active ? 'high' : 'low'} />
        </span>
        <span className={styles.routeType + ' ' + styles.sceneType}>{scene.label}</span>
        <span className={styles.routeBody}>
          <strong>{entry.title}</strong>
          <span className={styles.landmarks}>{route.name.replace(/\s*·\s*/g, ' ')}</span>
        </span>
        <span className={styles.metrics}>{route.distanceKm.toFixed(1)} km · {route.durationMinutes} min</span>
        <button className={styles.action} type="button" onClick={() => onRouteClick(entry, route, index)} aria-label={`View route: ${entry.title}`}>View route</button>
      </article>
    );
  });

  return (
    <main lang="en-US" className={styles.page + ' ' + styles.sceneHome} style={backdropStyle} id="main-content">
      <header className={styles.homeBar}>{homeControls}</header>
      <div className={styles.content}>
        <h1 className="sr-only">{scene.label}</h1>
        <div className={styles.sceneRail} aria-label={scene.label + ' routes'}>
          <RouteCardRail items={cards} initialIndex={routeIndex} onSelect={index => {
            setActiveIndex(index);
            onRouteIndexChange(index);
          }} onSwipePastStart={onOpenRunScenes} />
        </div>
      </div>
    </main>
  );
}
