import { useId, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeftRight, Check, ChevronLeft, ChevronRight, Coins, Footprints, Gift, Route, Sparkle, Wallet, X } from 'lucide-react';
import { COINS_PER_CENT, COINS_PER_DOLLAR, DAILY_COIN_CAP, MAX_WITHDRAWAL_CENTS, MILEAGE_REWARDS, ROUTE_REWARDS, STARTER_COIN_REWARDS, WITHDRAWAL_TIERS, cashChange, coinChange, formatCashValue, parseWithdrawalCents, quoteCashExchange, type CoinEntry, type CoinTrack, type WithdrawalTier } from '../journey/coinRewards';
import { COIN_LOTTERY_NAME, COINS_PER_LANDMARK_MEDAL, MEDAL_EXCHANGE_NAME } from '../journey/medalLottery';
import { MILEAGE_TEAM_NAME } from '../journey/mileageTeams';
import type { useCoinRewards } from '../journey/useCoinRewards';
import Modal from './journey/Modal';
import styles from './EventsTab.module.css';

interface BenefitsActions {
  onRun: () => void;
  onSelectMedalExchange: () => void;
}

type EventsTabProps = { rewards: ReturnType<typeof useCoinRewards>; onToast: (message: string) => void; walletOnly?: boolean } & (
  (BenefitsActions & { onBackToParent?: never })
  | ({ onBackToParent: () => void } & Partial<Record<keyof BenefitsActions, never>>)
);

const numberFormat = new Intl.NumberFormat('en-US');
const entryDate = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
});
const trackNames = { mileage: 'Distance', route: 'Routes finished' };
const historyTabs = { history: 'Coin activity', cashHistory: 'Cash activity' } as const;
const previewHistoryRowCount = 5;
const coinHistoryExamples = [
  { title: `${trackNames.mileage} reward`, delta: STARTER_COIN_REWARDS.mileage.coins },
  { title: `${trackNames.route} reward`, delta: STARTER_COIN_REWARDS.route.coins },
  { title: 'Medal trade', delta: COINS_PER_LANDMARK_MEDAL },
  { title: 'Coins traded for cash', delta: -1_000 },
];
const cashHistoryExamples = [
  { title: 'Coins traded for cash', delta: 80 },
  { title: 'PayPal cash-out record', delta: -20 },
  { title: 'Coins traded for cash', delta: 100 },
  { title: 'PayPal cash-out record', delta: -100 },
];
type HistoryTab = keyof typeof historyTabs;
const exchangeRate = `${numberFormat.format(COINS_PER_DOLLAR)}  coins = $1`;
type ExchangeDraft = ReturnType<typeof quoteCashExchange> & { id: string };
const fallingCoins = [
  { x: 5, drift: -16, delay: 40, size: 19, tilt: -24 },
  { x: 16, drift: -14, delay: 185, size: 12, tilt: 38 },
  { x: 26, drift: -25, delay: 0, size: 17, tilt: -28 },
  { x: 45, drift: -27, delay: 125, size: 13, tilt: 22 },
  { x: 60, drift: 20, delay: 65, size: 15, tilt: -34 },
  { x: 75, drift: 19, delay: 245, size: 16, tilt: 24 },
  { x: 84, drift: 18, delay: 45, size: 19, tilt: 35 },
  { x: 94, drift: 10, delay: 170, size: 12, tilt: -38 },
];

function RewardMilestones({ tiers, value, track, starterClaimed, replayStarter, onClaim }: {
  tiers: readonly { goal: number; coins: number }[];
  value: number;
  track: CoinTrack;
  starterClaimed: boolean;
  replayStarter: boolean;
  onClaim: () => void;
}) {
  const reachedTier = (goal: number, index: number) => index === 0 && replayStarter
    ? starterClaimed
    : value >= goal || (index === 0 && starterClaimed);
  const current = tiers.findIndex((tier, index) => !reachedTier(tier.goal, index));
  const isMileage = track === 'mileage';
  return (
    <ol className={`${styles.milestones} ${isMileage ? styles.mileageTimeline : styles.routeRewards}`}>
      {tiers.map((tier, index) => {
        const reached = reachedTier(tier.goal, index);
        const claimable = index === 0 && !reached;
        const goal = track === 'route' ? `Route ${tier.goal}` : `${tier.goal} km`;
        const next = tiers[index + 1];
        const segmentProgress = next ? Math.max(0, Math.min(1, (value - tier.goal) / (next.goal - tier.goal))) : 0;
        const tileContent = (
          <>
            <span className={styles.tierReward}>
              <span className={styles.tierCoins}>+{tier.coins}<span className={styles.srOnly}>  coins{reached ? ', credited' : ''}</span></span>
              <span className={styles.tierCoinIcon} aria-hidden="true">{reached ? <Check size={11} strokeWidth={3} /> : <Sparkle size={10} />}</span>
            </span>
            {isMileage && <span className={styles.timelineDot} aria-hidden="true" />}
            <span className={styles.tierGoal}>{goal}</span>
          </>
        );
        return (
          <li key={tier.goal} data-reached={reached} data-claimable={claimable} aria-current={index === current ? 'step' : undefined}
            style={isMileage && next ? { '--segment-progress': `${segmentProgress * 100}%` } as CSSProperties : undefined}>
            {claimable ? <button type="button" className={styles.rewardTile} aria-label={`Claim ${tier.coins} coins for ${goal}`} onClick={onClaim}>{tileContent}</button>
              : <span className={styles.rewardTile}>{tileContent}</span>}
          </li>
        );
      })}
    </ol>
  );
}

function RewardHistory({ ledger, showCash, showExamples }: { ledger: CoinEntry[]; showCash: boolean; showExamples: boolean }) {
  const change = showCash ? cashChange : coinChange;
  const entries = ledger.filter(entry => change(entry) !== 0)
    .sort((a, b) => b.at - a.at);
  const exampleRows = showExamples ? (showCash ? cashHistoryExamples : coinHistoryExamples) : [];
  const exampleCount = Math.max(0, previewHistoryRowCount - entries.length);
  const oldestDate = entries.at(-1)?.at ?? Date.now();
  const rows = [
    ...entries.map(entry => ({
      id: `entry-${entry.id}`,
      title: entry.kind === 'starter-claim' ? `${trackNames[entry.track]} reward`
        : entry.kind === 'exercise' ? entry.routeName
        : entry.kind === 'medal-exchange' ? 'Medal trade'
        : entry.kind === 'team-route-reward' ? entry.mode === 'duo' ? 'Double coins: Partner run' : 'Shared route reward'
        : entry.kind === 'mileage-team-reward' ? MILEAGE_TEAM_NAME
        : entry.kind === 'city-relay-reward' ? entry.teamId
          ? entry.reward === 'personal' ? 'Partner run: Individual finish' : 'Partner run: Both runners finished'
          : entry.reward === 'personal' ? 'City relay: Individual finish' : 'City relay: Team goal reached'
        : entry.kind === 'medal-draw' ? showCash ? 'Prize wheel win' : COIN_LOTTERY_NAME
        : entry.kind === 'cash-exchange' ? 'Coins traded for cash'
        : entry.kind === 'review-cash-reward' ? (entry.id.startsWith('first-city:') ? 'First city reward' : '30-day check-in reward')
        : entry.kind === 'cash-withdrawal' ? 'PayPal cash-out record'
        : entry.kind === 'withdrawal' ? 'Cash-out record' : 'Balance credit',
      date: entryDate.format(entry.at),
      detail: entry.kind === 'exercise' && !showCash ? `Distance +${entry.reward.mileage} · Routes +${entry.reward.route}`
        : entry.kind === 'team-route-reward' || entry.kind === 'city-relay-reward' ? entry.routeName
        : entry.kind === 'mileage-team-reward' ? entry.targetName : '',
      delta: change(entry),
    })),
    ...exampleRows.slice(0, exampleCount).map((entry, index) => ({
      ...entry,
      id: `example-${index}`,
      date: entryDate.format(oldestDate - (index + 1) * 86_400_000),
      detail: '',
    })),
  ];
  if (!rows.length) return <p className={styles.empty}>{showCash ? 'No cash activity yet.' : 'No coin activity yet.'}</p>;
  return (
    <ul className={styles.history}>
      {rows.map(({ id, title, date, detail, delta }) => {
        const amount = showCash ? formatCashValue(Math.abs(delta)) : `${numberFormat.format(Math.abs(delta))} coins`;
        return (
          <li key={id}>
            <div>
              <strong>{title}</strong>
              <small>{date}</small>
              {detail && <small>{detail}</small>}
            </div>
            <b>{delta < 0 ? '−' : '+'}{amount}</b>
          </li>
        );
      })}
    </ul>
  );
}

export default function EventsTab({ rewards, onRun, onToast, onSelectMedalExchange, onBackToParent, walletOnly = false }: EventsTabProps) {
  const [rulesOpen, setRulesOpen] = useState(false);
  const [historyTab, setHistoryTab] = useState<HistoryTab | null>(null);
  const [earningsOpen, setEarningsOpen] = useState(false);
  const showEarnings = earningsOpen || !!onBackToParent;
  const [tier, setTier] = useState<WithdrawalTier | 'custom'>(1);
  const [customAmount, setCustomAmount] = useState('');
  const [notice, setNotice] = useState('');
  const [exchangeDraft, setExchangeDraft] = useState<ExchangeDraft | null>(null);
  const [exchangePending, setExchangePending] = useState(false);
  const [exchangeError, setExchangeError] = useState('');
  const exchanging = useRef(false);
  const exchangeTrigger = useRef<HTMLButtonElement>(null);
  const [compact, setCompact] = useState(false);
  const [claimedReward, setClaimedReward] = useState<{ track: CoinTrack; credited: boolean } | null>(null);
  const [claimError, setClaimError] = useState('');
  const claiming = useRef(false);
  const tasksHeading = useRef<HTMLHeadingElement>(null);
  const walletRef = useRef<HTMLElement>(null);
  const withdrawalId = useRef<string | null>(null);
  const withdrawing = useRef(false);
  const [withdrawPending, setWithdrawPending] = useState(false);
  const [withdrawalResult, setWithdrawalResult] = useState<number | null>(null);
  const [payPalDialog, setPayPalDialog] = useState<'bind' | 'authorize' | 'unbind' | null>(null);
  const [draftPayPalEmail, setDraftPayPalEmail] = useState('');
  const [payPalPending, setPayPalPending] = useState(false);
  const [payPalError, setPayPalError] = useState('');
  const payPalTrigger = useRef<HTMLButtonElement>(null);
  const earningsBack = useRef<HTMLButtonElement>(null);
  const earningsTrigger = useRef<HTMLElement | null>(null);
  const historyTrigger = useRef<HTMLElement | null>(null);
  const [withdrawn, setWithdrawn] = useState(false);
  const headingId = useId();
  const routeCount = Math.min(rewards.today.routes.size, ROUTE_REWARDS.length);
  const amount = tier === 'custom' ? customAmount : tier;
  const withdrawalCents = parseWithdrawalCents(amount);
  const exceedsWithdrawalLimit = withdrawalCents !== null && withdrawalCents > MAX_WITHDRAWAL_CENTS;
  const canWithdraw = rewards.canSimulateWithdrawal && rewards.payPalEmail && !withdrawPending && !withdrawn
    && withdrawalCents !== null && !exceedsWithdrawalLimit && rewards.cashCents >= withdrawalCents;
  const invalidAmount = tier === 'custom' && customAmount.trim() !== '' && withdrawalCents === null;
  const insufficientBalance = !withdrawn && withdrawalCents !== null && withdrawalCents > rewards.cashCents;
  const demoCreditLoaded = rewards.ledger.some(entry => entry.kind === 'demo-credit' || entry.kind === 'demo-cash-credit');
  const cashLabel = formatCashValue(rewards.cashCents);
  const withdrawalHint = invalidAmount ? 'Enter an amount of at least $0.01 with up to two decimal places.'
    : exceedsWithdrawalLimit ? `The limit is ${formatCashValue(MAX_WITHDRAWAL_CENTS)} per cash out.`
      : insufficientBalance ? `Not enough cash. Available: ${cashLabel}`
      : !rewards.canSimulateWithdrawal ? 'Cash out is unavailable.'
        : !rewards.payPalEmail ? `Available: ${cashLabel}. Link PayPal to continue.` : `Available: ${cashLabel}`;

  const openCashExchange = () => {
    setExchangeError('');
    setExchangeDraft({ ...quoteCashExchange(rewards.balance), id: `cash-exchange-${crypto.getRandomValues(new Uint32Array(4)).join('-')}` });
  };
  const closeCashExchange = () => {
    if (exchanging.current) return;
    setExchangeDraft(null);
    requestAnimationFrame(() => exchangeTrigger.current?.focus({ preventScroll: true }));
  };
  const submitCashExchange = async () => {
    if (!exchangeDraft?.coins || exchanging.current) return;
    exchanging.current = true;
    setExchangePending(true);
    setExchangeError('');
    try {
      if (await rewards.exchangeCash(exchangeDraft.coins, exchangeDraft.id)) {
        onToast(`${formatCashValue(exchangeDraft.cents)} added to your cash balance.`);
        setExchangeDraft(null);
        requestAnimationFrame(() => exchangeTrigger.current?.focus({ preventScroll: true }));
      } else {
        setExchangeError('The trade did not go through. Close this window and try again.');
      }
    } catch {
      setExchangeError('Trade unavailable. Try again.');
    } finally {
      exchanging.current = false;
      setExchangePending(false);
    }
  };
  const claimStarter = async (track: CoinTrack) => {
    if (claiming.current) return;
    claiming.current = true;
    setClaimError('');
    try {
      const claim = await rewards.claimStarter(track);
      if (claim) {
        setClaimedReward({ track, credited: claim.credited });
        return;
      }
      setClaimError('Could not claim your reward. Refresh and try again.');
    } catch {
      setClaimError('Could not claim your reward. Refresh and try again.');
    } finally {
      claiming.current = false;
    }
  };
  const closeClaim = () => {
    setClaimedReward(null);
    requestAnimationFrame(() => tasksHeading.current?.focus({ preventScroll: true }));
  };
  const openEarnings = () => {
    earningsTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    withdrawalId.current = null;
    setTier(1);
    setCustomAmount('');
    setWithdrawn(false);
    setNotice('');
    setEarningsOpen(true);
  };
  const closeEarnings = () => {
    if (withdrawing.current) return;
    setEarningsOpen(false);
    requestAnimationFrame(() => earningsTrigger.current?.focus({ preventScroll: true }));
  };
  const closePayPalDialog = () => {
    setPayPalDialog(null);
    requestAnimationFrame(() => payPalTrigger.current?.focus({ preventScroll: true }));
  };
  const submitPayPalBinding = async () => {
    if (!payPalDialog || payPalPending) return;
    setPayPalPending(true);
    setPayPalError('');
    try {
      if (payPalDialog === 'bind') {
        if (!/^\S+@\S+\.\S+$/.test(draftPayPalEmail.trim())) {
          setPayPalError('Enter a valid PayPal email address.');
          return;
        }
        setPayPalDialog('authorize');
        return;
      }
      if (await rewards.setPayPalBinding(payPalDialog === 'authorize' ? draftPayPalEmail.trim() : '')) {
        closePayPalDialog();
        onToast(payPalDialog === 'authorize' ? 'PayPal email saved.' : 'PayPal unlinked.');
        return;
      }
      setPayPalError('Could not save your PayPal settings. Try again.');
    } catch {
      setPayPalError('Could not save your PayPal settings. Try again.');
    } finally {
      setPayPalPending(false);
    }
  };
  const submitWithdrawal = async () => {
    if (!canWithdraw || withdrawalCents === null || withdrawing.current) return;
    withdrawing.current = true;
    setWithdrawPending(true);
    setNotice('');
    const id = withdrawalId.current ??= `withdraw-${crypto.getRandomValues(new Uint32Array(4)).join('-')}`;
    try {
      if (await rewards.withdraw(amount, id)) {
        setWithdrawn(true);
        setWithdrawalResult(withdrawalCents);
      } else {
        setNotice('Could not complete the cash out. Try again.');
      }
    } catch {
      setNotice('Could not complete the cash out. Try again.');
    } finally {
      withdrawing.current = false;
      setWithdrawPending(false);
    }
  };

  const dismissWithdrawalResult = () => {
    setWithdrawalResult(null);
    withdrawalId.current = null;
    setWithdrawn(false);
    setTier(1);
    setCustomAmount('');
    requestAnimationFrame(() => earningsBack.current?.focus({ preventScroll: true }));
  };

  const loadDemoBalance = async () => {
    try {
      setNotice(await rewards.loadDemoBalance() ? '$1 credit added to your balance.' : 'Could not add the credit. Check your balance and try again.');
    } catch {
      setNotice('Could not save your changes. Try again.');
    }
  };
  const openHistory = (kind: HistoryTab, trigger: HTMLElement) => {
    historyTrigger.current = trigger;
    setHistoryTab(kind);
  };
  const closeHistory = () => {
    setHistoryTab(null);
    const trigger = historyTrigger.current;
    historyTrigger.current = null;
    requestAnimationFrame(() => trigger?.focus({ preventScroll: true }));
  };

  return (
    <>
      {!onBackToParent && <main lang="en-US" className={styles.page} id={earningsOpen || historyTab ? undefined : 'main-content'} aria-label="Rewards" inert={earningsOpen || !!historyTab || rulesOpen || !!claimedReward || !!exchangeDraft}
        onScroll={event => setCompact(event.currentTarget.scrollTop >= (walletRef.current?.offsetHeight ?? Infinity))}>
        <div className={styles.stickyAnchor}>
          {compact && <div className={styles.stickyWallet}>
            <div className={styles.stickyBalances}>
              <button type="button" onClick={event => openHistory('history', event.currentTarget)} aria-label={`Coin activity:${numberFormat.format(rewards.balance)} coins`}>
                <Coins size={17} aria-hidden="true" /><b>{numberFormat.format(rewards.balance)}</b><span>coins</span>
              </button>
              <button type="button" onClick={event => openHistory('cashHistory', event.currentTarget)} aria-label={`Cash activity:${cashLabel}`}>
                <Wallet size={16} aria-hidden="true" /><b>{cashLabel}</b>
              </button>
            </div>
            <button type="button" onClick={openEarnings}>Cash out <ChevronRight size={15} aria-hidden="true" /></button>
          </div>}
        </div>

        <section ref={walletRef} className={styles.wallet} aria-label="Wallet">
          <div className={`${styles.walletTop} ${styles.walletSummary}`}>
            <button type="button" onClick={event => openHistory('history', event.currentTarget)}>
              <span><Coins className={styles.walletCoin} size={15} aria-hidden="true" />Coin balance<ChevronRight size={14} aria-hidden="true" /></span>
              <strong>{numberFormat.format(rewards.balance)}</strong>
            </button>
            <button type="button" onClick={event => openHistory('cashHistory', event.currentTarget)}>
              <span><Wallet className={styles.walletCash} size={15} aria-hidden="true" />Cash balance (USD)<ChevronRight size={14} aria-hidden="true" /></span>
              <strong>{cashLabel}</strong>
            </button>
          </div>
          <div className={styles.walletBottom}>
            <button className={styles.exchangeLink} ref={exchangeTrigger} type="button" aria-haspopup="dialog" onClick={openCashExchange}>
              <ArrowLeftRight size={15} aria-hidden="true" />Trade coins <ChevronRight size={14} aria-hidden="true" />
            </button>
            <button type="button" onClick={openEarnings}>Cash out <ChevronRight size={15} aria-hidden="true" /></button>
          </div>
        </section>

        <div className={styles.content}>
          <section className={styles.tasks} aria-labelledby="coin-tasks-title">
            <header>
              <div className={styles.tasksSummary}>
                <h2 id="coin-tasks-title" ref={tasksHeading} tabIndex={-1}>Earn coins</h2>
                <p><strong>{rewards.today.earned}</strong> of {DAILY_COIN_CAP} coins earned today</p>
                <progress className={styles.dailyProgress} aria-label="Daily coin progress" value={rewards.today.earned} max={DAILY_COIN_CAP} />
              </div>
              <button className={styles.run} type="button" onClick={onRun}>Go for a run</button>
            </header>
            <div className={styles.task}>
              <div className={styles.taskHeading}><span data-theme="sand"><Footprints size={18} aria-hidden="true" /></span><h3>Distance</h3><strong>{(rewards.today.meters / 1000).toLocaleString('en-US', { maximumFractionDigits: 3 })} <small>km</small></strong></div>
              <RewardMilestones tiers={MILEAGE_REWARDS} value={rewards.today.meters / 1000} track="mileage" starterClaimed={rewards.starterClaims.has('mileage')} replayStarter={rewards.replayStarterClaims} onClaim={() => void claimStarter('mileage')} />
            </div>
            <div className={styles.task}>
              <div className={styles.taskHeading}><span data-theme="gold"><Route size={18} aria-hidden="true" /></span><h3>{trackNames.route}</h3><strong>{routeCount}<small>  / {ROUTE_REWARDS.length} routes</small></strong></div>
              <RewardMilestones tiers={ROUTE_REWARDS} value={routeCount} track="route" starterClaimed={rewards.starterClaims.has('route')} replayStarter={rewards.replayStarterClaims} onClaim={() => void claimStarter('route')} />
            </div>
            {claimError && <p className={styles.claimError} role="alert">{claimError}</p>}
          </section>

          <section className={styles.more} aria-labelledby="more-benefits-title">
            <h2 id="more-benefits-title">More rewards</h2>
            <ul className={styles.benefitList}>
              <li>
                <button type="button" className={styles.benefitLink} onClick={onSelectMedalExchange}>
                  <span className={styles.benefitIcon} data-theme="gold"><Gift size={17} aria-hidden="true" /></span>
                  <span className={styles.benefitCopy}><strong>{MEDAL_EXCHANGE_NAME}</strong><small>Earn landmark medals on routes and trade them for coins.</small></span>
                  <ChevronRight className={styles.benefitChevron} size={16} aria-hidden="true" />
                </button>
              </li>
            </ul>
          </section>
          <p className={styles.footer}><button type="button" onClick={() => setRulesOpen(true)}>Reward rules <ChevronRight size={13} aria-hidden="true" /></button></p>
        </div>
      </main>}

      {showEarnings && (
        <main lang="en-US" className={`${styles.page} ${styles.earningsPage}`} id={historyTab ? undefined : 'main-content'} aria-labelledby="earnings-title"
          inert={!!historyTab || rulesOpen || !!payPalDialog || withdrawPending || withdrawalResult !== null}>
          <header className={styles.earningsHeader}>
            <nav className={styles.earningsNav} aria-label="Wallet navigation">
              <button type="button" autoFocus ref={earningsBack} disabled={withdrawPending} onClick={onBackToParent ?? closeEarnings} aria-label={walletOnly ? 'Back to Profile' : onBackToParent ? `Back to ${MEDAL_EXCHANGE_NAME}` : 'Back to Rewards'}><ChevronLeft size={24} aria-hidden="true" /></button>
              <h1 id="earnings-title">My Wallet</h1>
            </nav>
            <div className={`${styles.walletTop} ${styles.earningsBalance}`}>
              <button type="button" onClick={event => openHistory('history', event.currentTarget)}><span>Coin balance<ChevronRight size={14} aria-hidden="true" /></span><strong>{numberFormat.format(rewards.balance)}</strong></button>
              <button type="button" onClick={event => openHistory('cashHistory', event.currentTarget)}><span>Cash balance (USD)<ChevronRight size={14} aria-hidden="true" /></span><strong>{cashLabel}</strong></button>
            </div>
          </header>

          <section className={styles.withdrawCard} aria-labelledby="withdraw-title">
            <h2 id="withdraw-title">Cash out</h2>
            <button className={styles.payPalBindingRow} type="button" ref={payPalTrigger} aria-haspopup="dialog"
              aria-label={rewards.payPalEmail ? 'Unlink PayPal' : 'Link PayPal'}
              disabled={!rewards.canSimulateWithdrawal || withdrawPending}
              onClick={() => {
                setPayPalError('');
                setDraftPayPalEmail(rewards.payPalEmail);
                setPayPalDialog(rewards.payPalEmail ? 'unbind' : 'bind');
              }}>
              <span className={styles.payPalIcon}>
                <Wallet size={19} aria-hidden="true" />
              </span>
              <span className={styles.payPalName}>PayPal</span>
              <span className={styles.payPalAction}>
                {rewards.payPalEmail ? 'Unlink' : 'Link'}
                <ChevronRight size={18} aria-hidden="true" />
              </span>
            </button>
            <div className={styles.withdrawTiers} role="group" aria-label="Cash-out presets">
              {WITHDRAWAL_TIERS.map(value => (
                <button key={value} type="button" aria-pressed={tier === value} disabled={withdrawn || withdrawPending}
                  aria-describedby={tier === value && insufficientBalance ? 'custom-withdrawal-hint' : undefined} onClick={() => {
                  setTier(value);
                  setCustomAmount('');
                }}>
                  <strong>{formatCashValue(value * 100)}</strong>
                </button>
              ))}
            </div>
            <div className={styles.customWithdrawal} data-selected={tier === 'custom'}>
              <label htmlFor="custom-withdrawal-amount">Custom amount (USD)</label>
              <input id="custom-withdrawal-amount" type="text" inputMode="decimal" autoComplete="off" placeholder="$0.01 minimum"
                value={customAmount} onChange={event => {
                  setTier('custom');
                  setCustomAmount(event.target.value);
                }} disabled={withdrawn || withdrawPending}
                aria-invalid={(invalidAmount || exceedsWithdrawalLimit || (tier === 'custom' && insufficientBalance)) || undefined}
                aria-describedby="custom-withdrawal-hint" />
              <small id="custom-withdrawal-hint" data-error={invalidAmount || exceedsWithdrawalLimit || insufficientBalance} role="status">{withdrawalHint}</small>
            </div>
            <button className={`${styles.confirm} ${styles.confirmPayPal}`} type="button" disabled={!canWithdraw} onClick={submitWithdrawal}>
              {withdrawPending ? 'Submitting...' : 'Cash out'}
            </button>
            {rewards.demo && !demoCreditLoaded && <button className={styles.demo} type="button" onClick={loadDemoBalance}>Add $1 credit</button>}
            <p className={styles.notice} role="status">{notice}</p>
          </section>
        </main>
      )}

      {payPalDialog && (
        <Modal labelId={headingId} onClose={payPalPending ? undefined : closePayPalDialog}
          className={`${styles.sheet} ${styles.withdrawalResult}`} backdropClassName={`${styles.backdrop} ${styles.withdrawalBackdrop}`}>
          <h2 id={headingId}>{payPalDialog === 'bind' ? 'Link PayPal' : payPalDialog === 'authorize' ? 'Confirm PayPal email' : 'Unlink PayPal'}</h2>
          {payPalDialog === 'bind' ? <label className={styles.payPalField}>PayPal email
            <input autoFocus type="email" autoComplete="off" value={draftPayPalEmail} onChange={event => setDraftPayPalEmail(event.target.value)} placeholder="runner@example.com" />
          </label> : <p className={styles.sheetNote}>{payPalDialog === 'authorize'
            ? draftPayPalEmail.trim()
            : 'You can link PayPal again anytime.'}</p>}
          {payPalError && <p className={styles.payPalError} role="alert">{payPalError}</p>}
          <div className={styles.payPalDialogActions}>
            <button className={styles.payPalCancel} type="button" disabled={payPalPending} onClick={closePayPalDialog}>Cancel</button>
            <button className={styles.confirm} type="button" disabled={payPalPending} onClick={submitPayPalBinding}>
              {payPalPending ? 'Working...' : payPalDialog === 'bind' ? 'Continue' : payPalDialog === 'authorize' ? 'Link PayPal' : 'Unlink PayPal'}
            </button>
          </div>
        </Modal>
      )}

      {withdrawalResult !== null && (
        <Modal labelId={headingId} className={`${styles.sheet} ${styles.withdrawalResult}`} backdropClassName={`${styles.backdrop} ${styles.withdrawalBackdrop}`}>
          <span className={styles.withdrawalSuccessIcon} aria-hidden="true"><Check size={23} strokeWidth={2.5} /></span>
          <h2 id={headingId}>Submitted successfully</h2>
          <dl className={styles.withdrawalReceipt}>
            <dt>Amount</dt><dd>{formatCashValue(withdrawalResult)}</dd>
          </dl>
          <button className={styles.confirm} type="button" onClick={dismissWithdrawalResult}>Got it</button>
        </Modal>
      )}

      {historyTab && (
        <main lang="en-US" className={`${styles.page} ${styles.earningsPage}`} id="main-content" aria-labelledby="history-title" inert={rulesOpen}>
          <header className={`${styles.earningsHeader} ${styles.historyHeader}`}>
            <nav className={styles.earningsNav} aria-label="Activity navigation">
              <button type="button" autoFocus onClick={closeHistory} aria-label="Back"><ChevronLeft size={24} aria-hidden="true" /></button>
              <h1 id="history-title">Wallet Activity</h1>
            </nav>
            <dl className={styles.historyBalance}>
              <div><dt>Coin balance</dt><dd>{numberFormat.format(rewards.balance)}</dd></div>
              <div><dt>Cash balance (USD)</dt><dd>{cashLabel}</dd></div>
            </dl>
            <p className={styles.historyRate}>{exchangeRate}. Cash is added to your balance after you confirm.</p>
          </header>
          <section className={styles.historyCard} aria-label={historyTabs[historyTab]}>
            <div className={styles.historyTabs} role="group" aria-label="Activity type">
              {(['history', 'cashHistory'] as const).map(tab => (
                <button key={tab} type="button" aria-pressed={historyTab === tab} onClick={() => setHistoryTab(tab)}>{historyTabs[tab]}</button>
              ))}
            </div>
            <RewardHistory ledger={rewards.ledger} showCash={historyTab === 'cashHistory'} showExamples={false} />
          </section>
        </main>
      )}

      {exchangeDraft && (
        <Modal labelId={headingId} onClose={closeCashExchange} className={styles.sheet} backdropClassName={styles.backdrop}>
          <header className={styles.sheetHeader}>
            <h2 id={headingId}>Trade coins for cash</h2>
            <button type="button" onClick={closeCashExchange} disabled={exchangePending} aria-label="Cancel trade"><X size={21} aria-hidden="true" /></button>
          </header>
          <p className={styles.sheetNote}>{exchangeRate}</p>
          <dl className={styles.exchangeAmounts}>
            <div><dt>Coins spent</dt><dd>{numberFormat.format(exchangeDraft.coins)}</dd></div>
            <div><dt>Cash received</dt><dd>{formatCashValue(exchangeDraft.cents)}</dd></div>
          </dl>
          <p className={styles.sheetNote}>{exchangeDraft.coins === 0
            ? `You need at least ${COINS_PER_CENT} coins to trade for $0.01.`
            : exchangeDraft.coins > rewards.balance ? 'Your coin balance changed. Close this window and try again.'
              : 'Cash goes to your wallet. Coins worth less than a cent stay in your coin balance.'}</p>
          <button className={styles.confirm} type="button" onClick={submitCashExchange}
            disabled={!exchangeDraft.coins || exchangeDraft.coins > rewards.balance || exchangePending}>
            {exchangePending ? 'Trading...' : 'Confirm trade'}
          </button>
          {exchangeError && <p className={styles.notice} role="alert">{exchangeError}</p>}
        </Modal>
      )}

      {claimedReward && (
        <Modal labelId={headingId} onClose={closeClaim} className={styles.claimDialog} backdropClassName={styles.claimBackdrop}>
          <h2 id={headingId}>{claimedReward.credited ? 'You earned' : 'Earned today'} <strong>{STARTER_COIN_REWARDS[claimedReward.track].coins}</strong> coins</h2>
          <p>{trackNames[claimedReward.track]} reward was added to your balance.</p>
          <div className={styles.claimArt} aria-hidden="true">
            <img src={`${import.meta.env.BASE_URL}images/welfare/coin-purse-vermilion.webp`} alt="" width="544" height="363" />
            {fallingCoins.map(({ x, drift, delay, size, tilt }) => (
              <span key={x} className={styles.fallingCoin} style={{
                left: `${x}%`, width: size, animationDelay: `${delay}ms`,
                '--coin-drift': `${drift}px`, '--coin-tilt': `${tilt}deg`,
              } as CSSProperties}>✦</span>
            ))}
          </div>
          <button className={styles.claimDone} type="button" onClick={closeClaim}>{claimedReward.credited ? 'Done' : 'Got it'}</button>
          <button className={styles.claimClose} type="button" onClick={closeClaim} aria-label="Close reward confirmation"><X size={20} aria-hidden="true" /></button>
        </Modal>
      )}

      {rulesOpen && (
        <Modal labelId={headingId} onClose={() => setRulesOpen(false)} className={`${styles.sheet} ${styles.rulesSheet}`} backdropClassName={styles.backdrop}>
          <header className={styles.sheetHeader}><h2 id={headingId}>Reward rules</h2><button type="button" onClick={() => setRulesOpen(false)} aria-label="Close reward rules"><X size={21} aria-hidden="true" /></button></header>
          <ol className={styles.rules}>
            <li>
              <h3>Distance rewards</h3>
              <p>Only distance logged during a route video counts.</p>
              <p>Daily distance milestones:  {MILEAGE_REWARDS.map(({ goal, coins }) => `${goal} km: ${coins} coins`).join(', ')}.</p>
            </li>
            <li>
              <h3>{trackNames.route} reward</h3>
              <p>A route counts when its video ends. Leaving early does not count. Each route counts once per day.</p>
              <p>Daily route milestones: {ROUTE_REWARDS.map(({ goal, coins }) => `Route ${goal}: ${coins} coins`).join(', ')}.</p>
            </li>
            <li>
              <h3>Claiming rewards</h3>
              <p>You can earn distance and route rewards. Claim each milestone once per day, up to  <strong>{DAILY_COIN_CAP} coins</strong>.</p>
              <p>Goals reset at midnight China Standard Time (UTC+8). You keep the coins in your balance.</p>
            </li>
            <li>
              <h3>Trades and cash outs</h3>
              <p>{exchangeRate}. Trades start at $0.01. Coins worth less than a cent stay in your balance.</p>
              <p>After linking PayPal, choose  {WITHDRAWAL_TIERS.map(amount => `$${amount}`).join(', ')}  or enter a custom amount. Each cash out is limited to  <strong>{formatCashValue(MAX_WITHDRAWAL_CENTS)}</strong> and cannot exceed your cash balance.</p>
              <p>Find your cash-out records under Cash activity.</p>
            </li>
          </ol>
        </Modal>
      )}
    </>
  );
}
