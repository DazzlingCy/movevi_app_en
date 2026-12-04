import { useId, useRef, useState } from 'react';
import { ArrowLeftRight, Check, ChevronLeft, ChevronRight, CircleHelp, Coins, Footprints, Medal } from 'lucide-react';
import { getRouteCover } from '../data/routeCovers';
import { getJourneyCity } from '../journey/data';
import { COINS_PER_LANDMARK_MEDAL, MEDAL_EXCHANGE_NAME, type LandmarkMedal } from '../journey/medalLottery';
import { resolveRecommendationCover } from '../lib/localImages';
import CityImage from './CityImage';
import Modal from './journey/Modal';
import styles from './MedalLotteryView.module.css';

interface MedalLotteryViewProps {
  availableMedals: readonly LandmarkMedal[];
  exchangedMedals: readonly LandmarkMedal[];
  onExchange: (ids: readonly string[]) => Promise<number>;
  onToast: (message: string) => void;
  onBack: () => void;
  onGoRun: () => void;
}

const formatNumber = new Intl.NumberFormat('en-US');
const medalValue = formatNumber.format(COINS_PER_LANDMARK_MEDAL);

function MedalFace({ medal }: { medal: LandmarkMedal }) {
  const city = getJourneyCity(medal.cityId);
  const route = city?.routes.find(item => item.landmarks[0] === medal.name);
  const cover = route && city ? getRouteCover(city.name, route.order)?.src : undefined;
  return (
    <>
      <span className={styles.medalCoin} aria-hidden="true">
        {cover ? <CityImage src={cover} optimizedSrc={resolveRecommendationCover(cover, 'thumbnail')} alt="" fallbackLabel={medal.name} /> : <Medal size={23} />}
      </span>
      <span className={styles.medalName}>{medal.name}</span>
    </>
  );
}

export default function MedalLotteryView({
  availableMedals, exchangedMedals, onExchange, onToast, onBack, onGoRun,
}: MedalLotteryViewProps) {
  const [rulesOpen, setRulesOpen] = useState(false);
  const [selectedMedals, setSelectedMedals] = useState(() => new Set(availableMedals.map(medal => medal.id)));
  const [exchangeError, setExchangeError] = useState('');
  const [exchangePending, setExchangePending] = useState(false);
  const exchangeInProgress = useRef(false);
  const headingId = useId();
  const heading = (section: string) => headingId + '-' + section;
  const selectedIds = availableMedals.filter(medal => selectedMedals.has(medal.id)).map(medal => medal.id);
  const selectedCount = selectedIds.length;
  const allSelected = selectedCount === availableMedals.length;

  const toggleMedal = (id: string) => {
    setExchangeError('');
    setSelectedMedals(selected => {
      const next = new Set(selected);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    setExchangeError('');
    setSelectedMedals(new Set(allSelected ? [] : availableMedals.map(medal => medal.id)));
  };

  const exchangeSelected = async () => {
    if (!selectedCount || exchangeInProgress.current) return;
    exchangeInProgress.current = true;
    setExchangePending(true);
    setExchangeError('');
    try {
      const coins = await onExchange(selectedIds);
      if (coins) {
        onToast(`${formatNumber.format(coins)} coins added.`);
      } else {
        setExchangeError('These medals could not be traded. Check your selection and try again.');
      }
    } catch {
      setExchangeError('Trade unavailable. Try again.');
    } finally {
      exchangeInProgress.current = false;
      setExchangePending(false);
    }
  };

  return (
    <div className={styles.page} lang="en-US">
      <div className={styles.screen} inert={rulesOpen}>
        <header className={styles.nav}>
          <button type="button" className={styles.iconButton} onClick={onBack} disabled={exchangePending} aria-label="Back to Rewards">
            <ChevronLeft size={25} aria-hidden="true" />
          </button>
          <h1>{MEDAL_EXCHANGE_NAME}</h1>
          <button type="button" className={styles.iconButton} onClick={() => setRulesOpen(true)} aria-label="Trade rules" title="Trade rules" aria-haspopup="dialog">
            <CircleHelp size={20} aria-hidden="true" />
          </button>
        </header>

        <main className={styles.scroll} id="main-content">
          <ol className={styles.flow} aria-label="How medal trades work">
            <li>
              <span className={styles.stepIcon}><Footprints size={18} aria-hidden="true" /></span>
              <strong>Finish routes to earn landmark medals</strong>
              <button type="button" className={styles.textButton} onClick={onGoRun} disabled={exchangePending}>Go for a run<ChevronRight size={14} aria-hidden="true" /></button>
            </li>
            <li>
              <span className={styles.stepIcon}><Coins size={18} aria-hidden="true" /></span>
              <div className={styles.flowCopy}>
                <strong>Trade medals for coins</strong>
                <p>1 medal = <b>{medalValue} coins</b></p>
              </div>
            </li>
          </ol>

          <section className={styles.collection} aria-labelledby={heading('available')}>
            <div className={styles.sectionHeading}>
              <h2 id={heading('available')}>Available medals <span>{formatNumber.format(availableMedals.length)}</span></h2>
              {availableMedals.length > 1 && (
                <button type="button" className={styles.textButton} onClick={toggleAll} disabled={exchangePending}>{allSelected ? 'Deselect all' : 'Select all'}</button>
              )}
            </div>
            {availableMedals.length ? (
              <ul className={styles.medalGrid} aria-label="Select medals to trade">
                {availableMedals.map(medal => (
                  <li key={medal.id}>
                    <button className={styles.medalButton} type="button" disabled={exchangePending} aria-pressed={selectedMedals.has(medal.id)} onClick={() => toggleMedal(medal.id)}>
                      <MedalFace medal={medal} />
                      <span className={styles.medalCheck} aria-hidden="true"><Check size={11} /></span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className={styles.empty}><Medal size={22} aria-hidden="true" /><p>No medals available to trade</p></div>
            )}
          </section>

          <details className={styles.history}>
            <summary><Medal size={17} aria-hidden="true" /><strong>Traded medals</strong><span>{formatNumber.format(exchangedMedals.length)}</span><ChevronRight size={15} aria-hidden="true" /></summary>
            {exchangedMedals.length ? (
              <ul className={styles.medalGrid} aria-label="Traded medals">
                {exchangedMedals.map(medal => <li className={styles.historyMedal} key={medal.id}><MedalFace medal={medal} /></li>)}
              </ul>
            ) : (
              <div className={styles.empty}><p>No medals traded yet</p></div>
            )}
          </details>
        </main>

        <footer className={styles.footer}>
          {exchangeError && <p className={styles.error} role="alert">{exchangeError}</p>}
          <button type="button" className={styles.primary} onClick={() => void exchangeSelected()} disabled={!selectedCount || exchangePending}>
            <ArrowLeftRight size={18} aria-hidden="true" />
            {exchangePending ? 'Trading...' : selectedCount ? `Trade for ${formatNumber.format(selectedCount * COINS_PER_LANDMARK_MEDAL)} coins` : 'Trade for coins'}
          </button>
        </footer>
      </div>

      {rulesOpen && (
        <Modal labelId={heading('rules')} onClose={() => setRulesOpen(false)} className={styles.dialog} backdropClassName={styles.backdrop}>
          <h2 id={heading('rules')}>Trade rules</h2>
          <div className={styles.rules}>
            <p>Finish city routes to earn landmark medals. Each medal is worth {medalValue} coins and can be traded once.</p>
            <p>Trade one or more medals at a time. Coins go to your wallet, where you can view your transaction history.</p>
          </div>
          <button type="button" className={styles.primary} onClick={() => setRulesOpen(false)}>Got it</button>
        </Modal>
      )}
    </div>
  );
}
