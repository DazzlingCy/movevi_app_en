import StickyHeroNav from './StickyHeroNav';
import { useId, useRef, useState } from 'react';
import { Play, ChevronLeft, MessageCircle, MapPin, AlignLeft, X, Lock, UserRound } from 'lucide-react';
import { getRouteData } from '../data/cities';
import { resolveRecommendationCover } from '../lib/localImages';
import type { RunSpeed } from '../journey/runSpeed';
import CityImage from './CityImage';
import RouteRunners from './RouteRunners';
import RunSpeedPicker from './RunSpeedPicker';
import Modal from './journey/Modal';
import type { CityRouteListItem } from './CityRoutesView';
import styles from './RouteDetailView.module.css';

interface RouteDetailViewProps {
  cityId: string;
  routeIndex: number;
  image: string;
  routeOverride?: CityRouteListItem;
  exampleRoute?: boolean;
  collectionIntent?: 'review' | 'collect';
  unselectedCityName?: string;
  currentJourney?: { name: string; image: string; completed: number; total: number };
  onContinueJourney?: () => void;
  onBack: () => void;
  chooseSpeed?: boolean;
  smartSpeedDescription?: string;
  onStart: (speed?: RunSpeed) => void;
}

interface RouteComment {
  text: string;
  createdAt: string;
}

function renderCommentEntry(comment: RouteComment, index: number) {
  return (
    <article key={index} className={styles.reviewEntry}>
      <div className={styles.reviewAuthor}>
        <span className={styles.reviewAvatar}><UserRound size={20} aria-hidden="true" /></span>
        <div><strong>You</strong><time dateTime={comment.createdAt}>{new Date(comment.createdAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}</time></div>
      </div>
      <p>{comment.text}</p>
    </article>
  );
}

export default function RouteDetailView({ cityId, routeIndex, image, routeOverride, exampleRoute = false, collectionIntent, unselectedCityName, currentJourney, onContinueJourney, onBack, chooseSpeed = false, smartSpeedDescription, onStart }: RouteDetailViewProps) {
  const routeData = routeOverride ?? getRouteData(cityId, routeIndex);
  const isLocked = routeOverride?.isUnlocked === false && !routeOverride?.isCompleted;
  const gradientId = useId();
  const commentTitleId = useId();
  const commentInputId = useId();
  const cityUnlockTitleId = useId();
  const [showComments, setShowComments] = useState(false);
  const [showCityUnlock, setShowCityUnlock] = useState(false);
  const [showSpeedPicker, setShowSpeedPicker] = useState(false);
  const startActionRef = useRef<HTMLButtonElement>(null);
  const cityUnlockOpen = showCityUnlock && !!unselectedCityName;
  const dialogOpen = showComments || cityUnlockOpen || showSpeedPicker;
  const journeyComplete = !!currentJourney && currentJourney.total > 0 && currentJourney.completed >= currentJourney.total;
  const journeyRemaining = currentJourney ? Math.max(0, currentJourney.total - currentJourney.completed) : 0;
  const closeCityUnlock = () => {
    setShowCityUnlock(false);
    window.requestAnimationFrame(() => startActionRef.current?.focus({ preventScroll:true }));
  };
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [comments, setComments] = useState<Record<string, RouteComment[]>>({});
  const routeKey = cityId + ':' + routeIndex;
  const draft = drafts[routeKey] ?? '';
  const routeComments = comments[routeKey] ?? [];
  const landmarks = routeData.spots.split(/\s*[—→]\s*/).filter(Boolean);
  const stats = [
    { value: routeData.distance, label: 'Distance', unit: 'km' },
    { value: routeData.duration, label: 'Est. time', unit: 'min' },
    { value: routeData.calories, label: 'Est. calories', unit: 'kcal' },
    { value: routeData.rating, label: 'Rating', unit: exampleRoute ? undefined : '/5' },
  ];

  return (
    <div className={styles.page}>
      <main className={styles.scrollArea} inert={dialogOpen || undefined}>
        <StickyHeroNav transparent>
          <button type="button" onClick={onBack} className={styles.back} aria-label="Back">
            <ChevronLeft size={22} />
          </button>
        </StickyHeroNav>
        <header className={styles.hero}>
          <CityImage src={routeOverride?.coverImage || image} optimizedSrc={resolveRecommendationCover(routeOverride?.coverImage, 'feature')} alt="" fallbackLabel={routeData.title} className={styles.heroImage} loading="eager" fetchPriority="high" />
          <div className={styles.heroShade} />
          <div className={styles.heroContent}>
            <h1>{routeData.title}</h1>
            <RouteRunners count={routeOverride?.runnerCount} avatars={routeOverride?.runnerAvatars} />
          </div>
        </header>

        <div className={styles.content}>
          <section className={styles.summary} aria-label="Route stats">
            <dl className={styles.stats}>
              {stats.map((stat, index) => (
                <div key={stat.label} className={index === 3 ? styles.rating : undefined}>
                  <dt>{stat.label}</dt>
                  <dd>{stat.value}{stat.unit && <span>{stat.unit}</span>}</dd>
                </div>
              ))}
            </dl>
            {/* Preserve the original illustrative curve; it is not measured elevation data. */}
            <div className={styles.chart} aria-hidden="true">
              <svg viewBox="0 0 400 100" preserveAspectRatio="none">
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#74d8b6" stopOpacity="0.24" />
                    <stop offset="100%" stopColor="#74d8b6" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path d="M 0 80 Q 50 20 100 50 T 200 40 T 300 60 T 400 10 L 400 100 L 0 100 Z" fill={'url(#' + gradientId + ')'} />
                <path d="M 0 80 Q 50 20 100 50 T 200 40 T 300 60 T 400 10" fill="none" stroke="#74d8b6" strokeWidth="2" vectorEffect="non-scaling-stroke" />
              </svg>
            </div>
          </section>

          <section className={styles.section} aria-labelledby="route-spots-title">
            <h2 id="route-spots-title"><MapPin size={18} aria-hidden="true" />Landmarks</h2>
            <p className={styles.spots}>{landmarks.join(' → ')}</p>
          </section>
          <section className={styles.section} aria-labelledby="route-intro-title">
            <h2 id="route-intro-title"><AlignLeft size={18} aria-hidden="true" />About this route</h2>
            <p>{routeData.intro}</p>
          </section>
          <section className={styles.section} aria-labelledby="route-reviews-title">
            <div className={styles.reviewsHeading}>
              <h2 id="route-reviews-title"><MessageCircle size={18} aria-hidden="true" />Route reviews<span className={styles.reviewCount}>{routeComments.length}</span></h2>
            </div>
            {routeComments.length ? (
              <div>
                {routeComments.map(renderCommentEntry)}
                <p className={styles.reviewsEnd}>End of reviews</p>
              </div>
            ) : <div className={styles.reviewsEmpty}><MessageCircle size={26} aria-hidden="true" /><p>No reviews yet.</p></div>}
          </section>
        </div>
      </main>

      <footer className={styles.actions} inert={dialogOpen || undefined}>
        <button type="button" className={styles.commentButton} onClick={() => setShowComments(true)} aria-haspopup="dialog">
          <MessageCircle size={21} aria-hidden="true" /><span>Reviews</span>
        </button>
        <button ref={startActionRef} type="button" disabled={isLocked && !unselectedCityName} data-unselected-city={!!unselectedCityName}
          aria-haspopup={unselectedCityName || chooseSpeed ? 'dialog' : undefined}
          onClick={() => {
            if (unselectedCityName) setShowCityUnlock(true);
            else if (!isLocked && chooseSpeed) setShowSpeedPicker(true);
            else if (!isLocked) onStart();
          }}
          className={styles.startButton} title={!unselectedCityName && isLocked ? 'Finish earlier routes to unlock this one.' : undefined}>
          {unselectedCityName || isLocked ? <Lock size={18} aria-hidden="true" /> : <Play size={18} fill="currentColor" aria-hidden="true" />}
          {unselectedCityName ? 'City locked' : isLocked ? 'Route locked' : collectionIntent === 'collect' ? 'Run to earn medal' : collectionIntent === 'review' ? 'Run again' : 'Start run'}
        </button>
      </footer>

      {showSpeedPicker && <RunSpeedPicker smartSpeedDescription={smartSpeedDescription} onClose={() => {
        setShowSpeedPicker(false);
        window.requestAnimationFrame(() => startActionRef.current?.focus({ preventScroll: true }));
      }} onConfirm={speed => {
        setShowSpeedPicker(false);
        onStart(speed);
      }} />}

      {cityUnlockOpen && <div className={styles.modalLayer}>
        <Modal labelId={cityUnlockTitleId} onClose={closeCityUnlock} className={styles.cityUnlockSheet} backdropClassName={styles.cityUnlockBackdrop}>
          <div className={styles.cityUnlockCard}>
            <div className={styles.cityUnlockHeader}>
              <h2 id={cityUnlockTitleId}>
                {journeyComplete ? 'City complete' : currentJourney ? `Still exploring ${currentJourney.name}` : 'Finish this city to unlock your next stop'}
              </h2>
              <button type="button" className={styles.cityUnlockClose} onClick={closeCityUnlock} aria-label="Close"><X size={19} aria-hidden="true" /></button>
            </div>
            {currentJourney && <p>{journeyComplete ? 'Pick your next city to keep exploring.' : `Finish all routes in ${currentJourney.name} to unlock this city.`}</p>}
            {currentJourney && <section className={styles.currentJourney} aria-label="Current city progress">
              <CityImage src={currentJourney.image} alt="" className={styles.currentJourneyImage} loading="eager" />
              <div className={styles.currentJourneyInfo}>
                <div><strong>{currentJourney.name}</strong><span>{Math.min(currentJourney.completed, currentJourney.total)}<small>/{currentJourney.total}</small></span></div>
                <div className={styles.currentJourneyProgress} role="progressbar" aria-label={`${currentJourney.name} route progress`} aria-valuemin={0} aria-valuemax={currentJourney.total} aria-valuenow={Math.min(currentJourney.completed, currentJourney.total)}><i style={{ width:`${currentJourney.total ? Math.min(100, currentJourney.completed / currentJourney.total * 100) : 0}%` }} /></div>
                <small>{journeyComplete ? 'All routes complete' : `${journeyRemaining} ${journeyRemaining === 1 ? 'route' : 'routes'} left`}</small>
              </div>
            </section>}
            {onContinueJourney && <button className={styles.cityUnlockContinue} type="button" onClick={() => { setShowCityUnlock(false); onContinueJourney(); }}>{journeyComplete ? 'Pick your next city' : `Continue ${currentJourney?.name ?? 'this city'}`}</button>}
            <button className={styles.cityUnlockBrowse} type="button" onClick={closeCityUnlock}>{onContinueJourney ? 'Keep browsing' : 'Got it'}</button>
          </div>
        </Modal>
      </div>}

      {showComments && (
        <div className={styles.modalLayer}>
          <Modal labelId={commentTitleId} onClose={() => setShowComments(false)} className={styles.commentSheet}>
            <div className={styles.commentHeader}>
              <h2 id={commentTitleId}>Route reviews</h2>
              <button type="button" onClick={() => setShowComments(false)} aria-label="Close reviews"><X size={20} /></button>
            </div>
            <p className={styles.commentRoute}>{routeData.title}</p>
            <div className={styles.commentList} aria-live="polite">
              {routeComments.length ? routeComments.map(renderCommentEntry) : <div className={styles.empty}><MessageCircle size={28} aria-hidden="true" /><p>No reviews yet.</p></div>}
            </div>
            <form onSubmit={event => {
              event.preventDefault();
              const text = draft.trim();
              if (!text) return;
              const comment = { text, createdAt: new Date().toISOString() };
              setComments(previous => ({ ...previous, [routeKey]: [...(previous[routeKey] ?? []), comment] }));
              setDrafts(previous => ({ ...previous, [routeKey]: '' }));
            }}>
              <label htmlFor={commentInputId}>Write a review</label>
              <textarea id={commentInputId} tabIndex={0} value={draft} onChange={event => setDrafts(previous => ({ ...previous, [routeKey]: event.target.value }))} maxLength={500} rows={3} placeholder="What did you think of this route?" />
              <div className={styles.commentSubmit}><span>{draft.length}/500 · Visible only in this preview</span><button type="submit" disabled={!draft.trim()}>Post review</button></div>
            </form>
          </Modal>
        </div>
      )}
    </div>
  );
}
