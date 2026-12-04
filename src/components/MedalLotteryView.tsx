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

const formatNumber = new Intl.NumberFormat('zh-CN');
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
        onToast(`兑换成功，获得 ${formatNumber.format(coins)} 金币`);
      } else {
        setExchangeError('未能兑换，请确认勋章状态后重试');
      }
    } catch {
      setExchangeError('暂时无法兑换，请重试');
    } finally {
      exchangeInProgress.current = false;
      setExchangePending(false);
    }
  };

  return (
    <div className={styles.page} lang="zh-CN">
      <div className={styles.screen} inert={rulesOpen}>
        <header className={styles.nav}>
          <button type="button" className={styles.iconButton} onClick={onBack} disabled={exchangePending} aria-label="返回福利">
            <ChevronLeft size={25} aria-hidden="true" />
          </button>
          <h1>{MEDAL_EXCHANGE_NAME}</h1>
          <button type="button" className={styles.iconButton} onClick={() => setRulesOpen(true)} aria-label="兑换规则" title="兑换规则" aria-haspopup="dialog">
            <CircleHelp size={20} aria-hidden="true" />
          </button>
        </header>

        <main className={styles.scroll} id="main-content">
          <ol className={styles.flow} aria-label="兑换步骤">
            <li>
              <span className={styles.stepIcon}><Footprints size={18} aria-hidden="true" /></span>
              <strong>跑完路线，获得景点勋章</strong>
              <button type="button" className={styles.textButton} onClick={onGoRun} disabled={exchangePending}>去跑步<ChevronRight size={14} aria-hidden="true" /></button>
            </li>
            <li>
              <span className={styles.stepIcon}><Coins size={18} aria-hidden="true" /></span>
              <div className={styles.flowCopy}>
                <strong>用勋章兑换金币</strong>
                <p>1 枚勋章兑 <b>{medalValue} 金币</b></p>
              </div>
            </li>
          </ol>

          <section className={styles.collection} aria-labelledby={heading('available')}>
            <div className={styles.sectionHeading}>
              <h2 id={heading('available')}>可兑换勋章 <span>{formatNumber.format(availableMedals.length)} 枚</span></h2>
              {availableMedals.length > 1 && (
                <button type="button" className={styles.textButton} onClick={toggleAll} disabled={exchangePending}>{allSelected ? '取消全选' : '全选'}</button>
              )}
            </div>
            {availableMedals.length ? (
              <ul className={styles.medalGrid} aria-label="选择要兑换的勋章">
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
              <div className={styles.empty}><Medal size={22} aria-hidden="true" /><p>暂无可兑换勋章</p></div>
            )}
          </section>

          <details className={styles.history}>
            <summary><Medal size={17} aria-hidden="true" /><strong>已兑换勋章</strong><span>{formatNumber.format(exchangedMedals.length)} 枚</span><ChevronRight size={15} aria-hidden="true" /></summary>
            {exchangedMedals.length ? (
              <ul className={styles.medalGrid} aria-label="已兑换勋章">
                {exchangedMedals.map(medal => <li className={styles.historyMedal} key={medal.id}><MedalFace medal={medal} /></li>)}
              </ul>
            ) : (
              <div className={styles.empty}><p>暂无兑换记录</p></div>
            )}
          </details>
        </main>

        <footer className={styles.footer}>
          {exchangeError && <p className={styles.error} role="alert">{exchangeError}</p>}
          <button type="button" className={styles.primary} onClick={() => void exchangeSelected()} disabled={!selectedCount || exchangePending}>
            <ArrowLeftRight size={18} aria-hidden="true" />
            {exchangePending ? '兑换中…' : selectedCount ? `兑换 ${formatNumber.format(selectedCount * COINS_PER_LANDMARK_MEDAL)} 金币` : '兑换金币'}
          </button>
        </footer>
      </div>

      {rulesOpen && (
        <Modal labelId={heading('rules')} onClose={() => setRulesOpen(false)} className={styles.dialog} backdropClassName={styles.backdrop}>
          <h2 id={heading('rules')}>兑换规则</h2>
          <div className={styles.rules}>
            <p>完成城市路线可获得景点勋章。每枚勋章可兑换 {medalValue} 金币，且只能兑换一次。</p>
            <p>支持批量兑换。兑换所得计入金币余额，可在「我的钱包」查看记录。</p>
          </div>
          <button type="button" className={styles.primary} onClick={() => setRulesOpen(false)}>知道了</button>
        </Modal>
      )}
    </div>
  );
}
