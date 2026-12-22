// frontend/src/components/rehab/SessionSummary.jsx
import React from 'react';
import { useNavigate } from 'react-router-dom';
import PainCheckIn from './PainCheckIn';
import { getPainLog } from '../../utils/painLog';
import ResearchInsights from '../research/ResearchInsights';
import { Trophy, Target, Activity, TrendingUp, Clock, Zap, Shield, Timer } from 'lucide-react';
import MetricsChart from './MetricsChart';
import { useAppStore } from '../../store/appStore';
import { getCurrentAttempt } from '../../utils/dailyPlays';

// Keys already surfaced as their own dedicated stat cards above (PAPS,
// Avg Response) when present. They're excluded from the generic Game
// Details key/value grid below so the same number isn't shown twice.
// Plain-language labels for game-specific metrics. Keys not listed here fall
// back to the old auto-split of the camelCase key. Several keys had misleading
// auto-labels (e.g. "avgSwipeSpeed" is points per swipe, not a speed).
const METRIC_LABELS = {
  avgSwipeSpeed: 'Points per swipe',
  avgMovementVelocity: 'Avg slice speed (game units)',
  missRate: 'Miss rate (%)',
  totalSuccessfulSlices: 'Successful slices',
  totalSwipes: 'Total swipes',
  longestHitStreak: 'Longest hit streak',
};
const metricLabel = (key) =>
  METRIC_LABELS[key] || key.replace(/([A-Z])/g, ' $1').trim();

// One short, kind line with a single stat. Never negative.
function kindMessage(d) {
  const acc = d.accuracyPercent ?? 0;
  const reps = d.reps ?? 0;
  const mood = d.moodChoice ?? d.gameSpecificMetrics?.moodChoice;
  if (mood === 'tired') return `Good call listening to your body. You still did ${reps} reps today.`;
  if (reps <= 0) return 'Every session counts. See you next time!';
  if (acc >= 85) return `Excellent work! ${reps} reps with ${acc}% accuracy.`;
  if (acc >= 60) return `Great job! You finished ${reps} reps.`;
  return `Well done for showing up. ${reps} reps completed.`;
}

const KEYS_SHOWN_AS_DEDICATED_STATS = ['paps', 'avgResponseTimeSeconds', 'bestCombo', 'longestHitStreak'];

export default function SessionSummary({
  sessionData,
  onSaveReport,
  trackingQuality,
  trajectory,
  onFinish,
  gameName,
  gameId,
  patientId,
}) {
  const navigate = useNavigate();
  const { token, user } = useAppStore();
  const [saving, setSaving] = React.useState(false);
  // Set only when the backend rejected this session (currently: the
  // <50% accuracy discard). Distinct from a generic save error --
  // this is an expected, non-broken outcome ("it didn't count"), not
  // a failure, so it gets its own message/styling rather than
  // console.error-and-continue.
  const [discardInfo, setDiscardInfo] = React.useState(null);
  const [saveError, setSaveError] = React.useState(null);
  // After-session pain check-in (0-10). The "before" value was logged when the game opened.
  const painPid = sessionData?.patientId || patientId || 'guest';
  const painGame = sessionData?.gameId || gameId;
  const [painAfter, setPainAfter] = React.useState(null);
  const painBefore = (() => {
    try {
      const l = getPainLog(painPid).filter((r) => r.gameId === painGame && r.phase === 'before');
      return l.length ? l[l.length - 1].score : null;
    } catch { return null; }
  })();
  const TQ_COLOR = { good: 'text-emerald-400', fair: 'text-amber-400', poor: 'text-red-400' };
  const TQ_LABEL = { good: 'Good', fair: 'Fair', poor: 'Poor', unknown: 'Not enough data' };

  const handleSaveAndViewReport = async () => {
    setSaving(true);
    setDiscardInfo(null);
    setSaveError(null);
    try {
      const result = await onSaveReport?.();
      if (result && result.success === false) {
        if (result.discarded) {
          // Below-threshold session: backend already deleted it.
          // Do NOT navigate to a report page -- there is no report
          // and no completed session to show.
          setDiscardInfo({
            accuracy: result.accuracy,
            message:
              result.message ||
              'Session not saved because accuracy was below the 50% completion threshold.',
          });
          return;
        }
        console.error('Report save reported failure:', result.error);
        setSaveError(result.message || result.error || 'Failed to save session.');
        return;
      }
      const isTherapist = !!token && user?.role === 'therapist';
      if (patientId && patientId !== 'guest') {
        navigate(`/reports/patient/${patientId}`);
      } else if (isTherapist) {
        navigate('/reports');
      } else {
        navigate('/games');
      }
    } catch (err) {
      // Covers the case where onSaveReport throws on non-2xx (e.g. a
      // fetch wrapper that throws for 422s) instead of resolving with
      // { success: false }. err.discarded / err.accuracy / err.message
      // are read defensively in case the thrower attached the parsed
      // body; if not, this still degrades to the generic error path
      // below rather than silently navigating away.
      if (err?.discarded) {
        setDiscardInfo({
          accuracy: err.accuracy,
          message:
            err.message ||
            'Session not saved because accuracy was below the 50% completion threshold.',
        });
      } else {
        console.error('Failed to save report:', err);
        setSaveError(err?.message || 'Failed to save session.');
      }
    } finally {
      setSaving(false);
    }
  };

  // NOTE: every value below uses `??` (nullish coalescing), not `||`.
  // A legitimate 0 (0% accuracy, 0 reps, 0° ROM) must render as 0, not
  // silently fall through to a default because 0 is falsy.
  const paps = sessionData.gameSpecificMetrics?.paps ?? null;
  const avgResponse = sessionData.gameSpecificMetrics?.avgResponseTimeSeconds ?? null;
  const painAdjusted = sessionData.gameSpecificMetrics?.painAdjusted === true;

  const stats = [
    { icon: Trophy, label: 'Score', value: sessionData.score ?? 0, color: 'text-yellow-400' },
    { icon: Target, label: 'Accuracy', value: `${sessionData.accuracyPercent ?? 0}%`, color: 'text-blue-400' },
    { icon: Activity, label: 'Reps', value: sessionData.reps ?? 0, color: 'text-green-400' },
    { icon: TrendingUp, label: 'ROM', value: `${sessionData.romData?.averageRomDegrees ?? 0}°`, color: 'text-purple-400' },
    {
      icon: Clock,
      label: 'Duration',
      value: `${Math.floor((sessionData.durationSeconds ?? 0) / 60)}m ${(sessionData.durationSeconds ?? 0) % 60}s`,
      color: 'text-cyan-400',
    },
    // CloudReach stores this under gameSpecificMetrics.bestCombo. Other
    // games in this suite may still use `longestHitStreak` — both are
    // checked so this card works across the whole rehab-game suite.
    {
      icon: Zap,
      label: 'Best Streak',
      value: sessionData.gameSpecificMetrics?.bestCombo ?? sessionData.gameSpecificMetrics?.longestHitStreak ?? 0,
      color: 'text-orange-400',
    },
    // PAPS card — only shown when the metric is present (Precision Reach)
    ...(paps !== null
      ? [
        {
          icon: Shield,
          label: 'PAPS',
          value: paps,
          color: paps >= 75 ? 'text-emerald-400' : paps >= 50 ? 'text-amber-400' : 'text-rose-400',
        },
      ]
      : []),
    // Avg Response card — only shown when the metric is present
    ...(avgResponse !== null
      ? [
        {
          icon: Timer,
          label: 'Avg Response',
          value: `${avgResponse}s`,
          color: 'text-sky-400',
        },
      ]
      : []),
  ];

  const hasRomData = sessionData.romData?.perRep?.length > 0;

  return (
    <div className="min-h-full bg-[#0B1120] p-8 text-white">      <div className="max-w-4xl mx-auto">
      <div className="text-center mb-8">
        <h1 className="text-4xl font-black mb-2">🎯 Session Complete!</h1>
        <p className="text-slate-400">{gameName || 'Rehab Game'}</p>
        <p className="mt-3 text-lg text-emerald-300">{kindMessage(sessionData)}</p>
        {(() => {
          const a = getCurrentAttempt(gameId);
          return a ? (
            <p className="mt-2 inline-block rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-300">
              Attempt {a.attemptNumber} of {a.maxAttempts} today
            </p>
          ) : null;
        })()}
      </div>

      {/* Below-threshold discard notice */}
      {discardInfo && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-rose-700/60 bg-rose-950/30 px-5 py-4 text-rose-300">
          <Target className="mt-0.5 h-5 w-5 flex-shrink-0 text-rose-400" />
          <div>
            <p className="font-semibold text-rose-200">
              Session Not Saved{typeof discardInfo.accuracy === 'number' ? ` — ${discardInfo.accuracy}% Accuracy` : ''}
            </p>
            <p className="text-sm leading-relaxed text-rose-300/80">{discardInfo.message}</p>
          </div>
        </div>
      )}

      {/* Generic save error (distinct from a below-threshold discard) */}
      {saveError && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-red-700/60 bg-red-950/30 px-5 py-4 text-red-300">
          <Shield className="mt-0.5 h-5 w-5 flex-shrink-0 text-red-400" />
          <div>
            <p className="font-semibold text-red-200">Couldn't Save Session</p>
            <p className="text-sm leading-relaxed text-red-300/80">{saveError}</p>
          </div>
        </div>
      )}

      {/* Pain-adjustment alert */}
      {painAdjusted && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-amber-700/60 bg-amber-950/30 px-5 py-4 text-amber-300">
          <Shield className="mt-0.5 h-5 w-5 flex-shrink-0 text-amber-400" />
          <div>
            <p className="font-semibold text-amber-200">Pain-Adjusted Score Applied</p>
            <p className="text-sm leading-relaxed text-amber-300/80">
              Facial discomfort was detected during this session. Your final PAPS score has been
              adjusted to <strong>80%</strong> of raw accuracy to reflect actual exertion capacity.
              Please rest before your next session.
            </p>
          </div>
        </div>
      )}

      {/* Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        {stats.map((stat, i) => {
          const Icon = stat.icon;
          return (
            <div key={i} className="bg-slate-900 rounded-xl p-6 border border-slate-800 text-center">
              <Icon className={`${stat.color} w-6 h-6 mx-auto mb-2`} />
              <div className="text-2xl font-bold">{stat.value}</div>
              <div className="text-xs text-slate-500 uppercase tracking-wider">{stat.label}</div>
            </div>
          );
        })}
      </div>

      {/* ROM Chart */}
      {hasRomData && (
        <div className="bg-slate-900 rounded-xl p-6 border border-slate-800 mb-8">
          <h3 className="text-lg font-bold mb-4">Range of Motion per Rep</h3>
          <MetricsChart
            data={sessionData.romData.perRep}
            xKey="rep"
            yKey="romDegrees"
            label="ROM (°)"
            color="#22d3ee"
          />
        </div>
      )}

      {/* Game Specific Metrics */}
      {sessionData.gameSpecificMetrics && (
        <div className="bg-slate-900 rounded-xl p-6 border border-slate-800 mb-8">
          <h3 className="text-lg font-bold mb-4">Game Details</h3>
          <div className="grid grid-cols-2 gap-4">
            {/*
                CloudReach nests non-primitive objects in gameSpecificMetrics
                (scoreBreakdown, fullMetrics) for use elsewhere (e.g. the
                clinical report). Rendering those directly as JSX text
                produced "[object Object]". This grid now only shows
                primitive (string/number/boolean) values; nested objects
                are simply skipped here rather than rendered badly.

                Keys already shown above as their own dedicated stat card
                (PAPS, Avg Response) are also skipped here so the same
                number isn't duplicated in both places.
              */}
            {Object.entries(sessionData.gameSpecificMetrics)
              .filter(([, value]) => value === null || typeof value !== 'object')
              .filter(([key]) => !KEYS_SHOWN_AS_DEDICATED_STATS.includes(key))
              .map(([key, value]) => (
                <div key={key} className="flex justify-between py-2 border-b border-slate-800 last:border-0">
                  <span className="text-slate-400 text-sm capitalize">
                    {metricLabel(key)}
                  </span>
                  <span className="font-medium">
                    {typeof value === 'boolean' ? (value ? 'Yes' : 'No') : (value ?? '—')}
                  </span>
                </div>
              ))}
          </div>
        </div>
      )}

      {(trackingQuality || painAfter !== null) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
          {trackingQuality && (
            <div className="rounded-xl border border-slate-700 bg-slate-900 p-4">
              <div className="text-xs font-bold uppercase tracking-wide text-slate-400">Tracking quality</div>
              <div className={`text-2xl font-black ${TQ_COLOR[trackingQuality.flag] || 'text-slate-300'}`}>
                {TQ_LABEL[trackingQuality.flag] || trackingQuality.flag}
              </div>
              <div className="text-xs mt-1 text-slate-400">{trackingQuality.validPct}% of frames well tracked</div>
              {trackingQuality.note && <div className="text-xs mt-1 font-semibold text-amber-400">{trackingQuality.note}</div>}
            </div>
          )}
          {painAfter !== null && (
            <div className="rounded-xl border border-slate-700 bg-slate-900 p-4">
              <div className="text-xs font-bold uppercase tracking-wide text-slate-400">Pain check-in (0-10)</div>
              <div className="text-2xl font-black text-white">
                {painBefore ?? '-'} <span className="text-slate-500">to</span> {painAfter}
              </div>
              {painBefore !== null && painAfter - painBefore >= 3 && (
                <div className="text-xs mt-1 font-semibold text-amber-400">Pain rose by 3 or more: consider lowering intensity next time.</div>
              )}
            </div>
          )}
        </div>
      )}
      {painAfter === null && (
        <PainCheckIn phase="after" before={painBefore} patientId={painPid} gameId={painGame} onDone={setPainAfter} />
      )}

      {trajectory && trajectory.length > 60 && (
        <details className="mb-6 rounded-xl border border-slate-700 bg-slate-900 p-3">
          <summary className="cursor-pointer text-sm font-bold text-slate-200">Movement analytics (research view)</summary>
          <div className="mt-3 rounded-xl bg-slate-100">
            <ResearchInsights pts={trajectory} title="This session" />
          </div>
        </details>
      )}

      {/* Action Buttons */}
      <div className="flex flex-col sm:flex-row gap-4">
        {/* Once a session is confirmed discarded, there is nothing left
            to save -- retrying will 422 again since the doc is already
            deleted. Swap the primary action for a plain acknowledgement
            back to Games instead of leaving a dead "Save & View Report"
            button up. */}
        {!discardInfo && (
          <button
            onClick={handleSaveAndViewReport}
            disabled={saving}
            className="flex-1 bg-cyan-500 text-white px-8 py-4 rounded-xl font-bold hover:bg-cyan-400 disabled:bg-slate-700 disabled:text-slate-500 transition-all"
          >
            {saving ? 'Saving...' : '📊 Save & View Report'}
          </button>
        )}
        <button
          onClick={onFinish}
          className="flex-1 bg-slate-800 text-white px-8 py-4 rounded-xl font-bold hover:bg-slate-700 transition-all"
        >
          🏠 Back to Games
        </button>
      </div>
    </div>
    </div>
  );
}