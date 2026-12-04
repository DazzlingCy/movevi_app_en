import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import { Armchair, Check, GalleryHorizontalEnd, House, Landmark, Sun, Trees, TrendingUp, Umbrella, type LucideIcon } from 'lucide-react';
import { CITY_CARD_MODE_LABEL, RUN_SCENES, runSceneImage, type RunSceneMode } from '../journey/runScenes';
import { RUN_SCENE_SIDEBAR_TAGS, type RunSceneChoice } from '../journey/runSceneTags';
import styles from './RunSceneView.module.css';

interface SceneCard {
  id: string;
  label: string;
  cover: string;
  Icon: LucideIcon;
  mode: RunSceneChoice;
  alignRight?: boolean;
}

const sceneIcons = { beach: Umbrella, forest: Trees, architecture: Landmark, midday: Sun };
const tagArtwork = {
  'lifestyle:周末居家': { Icon: House, image: 'weekend-at-home' },
  'purpose:改善久坐状态': { Icon: Armchair, image: 'desk-break' },
  'training:坡度训练': { Icon: TrendingUp, image: 'incline-training' },
};
const cards: SceneCard[] = [
  ...RUN_SCENES.filter(({ id }) => id === 'beach' || id === 'forest' || id === 'architecture').map(mode => ({
    id: mode.id, label: mode.label, Icon: sceneIcons[mode.id],
    cover: runSceneImage(mode.entries[0], 'thumbnail'), mode,
  })),
  ...RUN_SCENE_SIDEBAR_TAGS.map(({ key, label, mode }) => {
    const { Icon, image } = tagArtwork[key];
    const cover = `${import.meta.env.BASE_URL}images/run-scenes/mode-covers/${image}.webp`;
    return { id: key, label, Icon, cover, mode, alignRight: true };
  }),
];

interface Props {
  selection: RunSceneMode | null;
  cityAccent: string;
  onSelect: (scene: RunSceneChoice | null) => void;
  onClose: () => void;
}

export default function RunSceneView({ selection, cityAccent, onSelect, onClose }: Props) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null);
  const swipeDismissed = useRef(false);
  const themeColor = selection ? `hsl(${selection.backdropHue} 50% 36%)` : cityAccent;
  useLayoutEffect(() => headingRef.current?.focus({ preventScroll: true }), []);

  return (
    <div id="run-scene-content" lang="en-US" className={styles.page} role="dialog" aria-modal="true" aria-labelledby="run-scene-title"
      style={{ '--drawer-theme': themeColor } as CSSProperties}
      onKeyDown={event => { if (event.key === 'Escape') onClose(); }}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return;
        swipeDismissed.current = false;
        swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
      }}
      onPointerCancel={() => { swipe.current = null; }}
      onPointerUp={event => {
        const start = swipe.current;
        swipe.current = null;
        if (!start || start.id !== event.pointerId) return;
        const distance = event.clientX - start.x;
        if (distance < 64 || distance <= Math.abs(event.clientY - start.y) * 1.4) return;
        swipeDismissed.current = true;
        onClose();
      }}
      onClickCapture={event => {
        if (event.detail && swipeDismissed.current) event.stopPropagation();
      }}
    >
      <div className={styles.panel}>
        <header className={styles.header}>
          <h1 id="run-scene-title" ref={headingRef} tabIndex={-1}>Run Modes</h1>
        </header>
        <div className={styles.scroll}>
          <button className={styles.cityMode} type="button" aria-pressed={selection === null} aria-description="Browse routes by city" onClick={() => onSelect(null)}>
            <GalleryHorizontalEnd size={20} strokeWidth={2} aria-hidden="true" />
            <span>{CITY_CARD_MODE_LABEL}</span>
            {selection === null && <Check className={styles.quickCheck} size={16} aria-hidden="true" />}
          </button>
          <section className={styles.tagChoices} aria-label="Run mode categories">
            {cards.map(({ id, label, Icon, cover, mode, alignRight }) => {
              const active = selection?.id === mode.id;
              return (
                <button key={id} className={styles.tagCard} type="button" aria-pressed={active} onClick={() => onSelect(mode)}>
                  <img className={styles.tagCover} data-align-right={alignRight} src={cover} alt="" decoding="async" />
                  <span className={styles.tagLabel}><Icon size={16} aria-hidden="true" /><span>{label}</span></span>
                  {active && <Check className={styles.tagSelection} size={24} aria-hidden="true" />}
                </button>
              );
            })}
          </section>
        </div>
      </div>
      <button className={styles.dismissArea} type="button" onClick={onClose} aria-label="Close Run Modes" />
    </div>
  );
}
