// frontend/src/pages/SessionReportPage.jsx
import { useEffect, useState, useMemo } from "react";
import { useLocation, useNavigate, Link } from "react-router-dom";
import { sessionApi, reportApi, patientApi, patientPublicApi } from "../utils/apiService";
import { generatePDFReport } from "../utils/reportGenerator";
import { useAppStore } from "../store/appStore";
import { Trophy, Target, Repeat, Clock, Download, Loader2, ArrowRight, Home } from "lucide-react";
import toast from "react-hot-toast";
import { downloadCsv } from "../utils/exportReport";

// Different games report slightly different summary shapes (CloudReach:
// {score, accuracy, reps, successes, misses, maxReach}; CatchFlex/CanvasAir:
// {score, level, accuracy, combo, maxCombo, stars, exerciseResults[],
// durationSeconds, missedActions, ...}). This normalizes either shape (or
// a fetched backend Session document) into one consistent display object,
// matching the field names ReportsPage / generatePDFReport already expect
// (report.performance.*), so the same session looks the same everywhere.
function normalize(raw, gameId, gameName) {
  if (!raw) return null;

  const exerciseResults = Array.isArray(raw.exerciseResults)
    ? raw.exerciseResults
    : [];

  let totalReps = null;

  const repCounts = exerciseResults
    .map((e) => (typeof e.repsCompleted === "number" ? e.repsCompleted : null))
    .filter((v) => v != null);

  if (repCounts.length > 0) {
    totalReps = repCounts.reduce((sum, v) => sum + v, 0);
  } else if (typeof raw.reps === "number") {
    totalReps = raw.reps;
  } else if (typeof raw.successes === "number") {
    totalReps = raw.successes;
  }

  let accuracy = null;

  if (typeof raw.accuracy === "number") {
    accuracy = raw.accuracy;
  } else if (
    typeof raw.reps === "number" &&
    raw.reps > 0 &&
    typeof raw.successes === "number"
  ) {
    accuracy = Math.round((raw.successes / raw.reps) * 100);
  }

  return {
    gameId: raw.gameType || gameId,
    gameName,
    day: typeof raw.day === "number" ? raw.day : null,
    score: typeof raw.score === "number" ? raw.score : null,
    level: typeof raw.level === "number" ? raw.level : null,
    accuracy,
    combo: typeof raw.combo === "number" ? raw.combo : null,
    maxCombo:
      typeof raw.maxCombo === "number"
        ? raw.maxCombo
        : typeof raw.combo === "number"
          ? raw.combo
          : null,
    stars: typeof raw.stars === "number" ? raw.stars : null,
    durationSeconds:
      typeof raw.durationSeconds === "number"
        ? raw.durationSeconds
        : null,
    totalReps,
    misses:
      typeof raw.misses === "number"
        ? raw.misses
        : typeof raw.missedActions === "number"
          ? raw.missedActions
          : null,
    maxReach:
      typeof raw.maxReach === "number"
        ? raw.maxReach
        : null,
    exerciseResults,
    completedAt: raw.completedAt || null,
  };
}

function starString(stars) {
  if (typeof stars !== "number" || stars < 1) return "—";

  const safeStars = Math.max(0, Math.min(3, Math.floor(stars)));

  return `${"*".repeat(safeStars)}${".".repeat(3 - safeStars)}`;
}

export default function SessionReportPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { token, user, currentPatient, publicPatientId } = useAppStore();
  const state = location.state;

  const [refreshed, setRefreshed] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [patientDetails, setPatientDetails] = useState(null);
const [canonicalSession, setCanonicalSession] = useState(null);

  const isTherapist = !!token && user?.role === "therapist";

  // Prioritize publicPatientId or string 'GH-' IDs
  const resolvedPatientId =
    publicPatientId ||
    currentPatient?.patientId ||
    state?.patientId ||
    user?.patientId ||
    null;

  useEffect(() => {
    if (!resolvedPatientId) return;
    let cancelled = false;
    const fetchPatient = async () => {
      try {
        // ALWAYS use public route if not a therapist, or if it has the public prefix GH-
        const usePublicRoute = !isTherapist || String(resolvedPatientId).startsWith("GH-");
        const res = usePublicRoute
          ? await patientPublicApi.getById(resolvedPatientId)
          : await patientApi.getById(resolvedPatientId);

        if (!cancelled && res?.patient) {
          setPatientDetails(res.patient);
        }
      } catch (err) {
        console.warn("Could not fetch patient details:", err);
      }
    };
    fetchPatient();
    return () => { cancelled = true; };
  }, [resolvedPatientId, isTherapist]);

  // Immediate, always-available view — built synchronously from whatever
  // navigate() passed in. Never blocks on the network.
  const immediate = useMemo(
    () => (state ? normalize(state, state.gameId, state.gameName) : null),
    [state]
  );

  // Best-available view: prefer the freshly-fetched canonical session once
  // it arrives, otherwise fall back to the immediate one.
  const display = refreshed || immediate;

  useEffect(() => {
    if (!state?.sessionId) return;

    let cancelled = false;
    setRefreshing(true);

    const fetchCanonical = async () => {
      try {
        const res = isTherapist
          ? await sessionApi.getById(state.sessionId)
          : resolvedPatientId
            ? await sessionApi.publicGetById(state.sessionId, resolvedPatientId)
            : null;
        const session = res?.session || res;
        if (!cancelled && session) {
          setCanonicalSession(session);
          setRefreshed(normalize(session, state.gameId, state.gameName));
        }
      } catch (err) {
        // Session may not have finished saving yet (finishSession is
        // fire-and-forget) or the fetch route needs auth we don't have --
        // either way, the immediate summary already rendered, so this is
        // a silent best-effort upgrade, not a hard failure.
        console.warn("[SessionReportPage] Could not refresh canonical session:", err);
      } finally {
        if (!cancelled) setRefreshing(false);
      }
    };

    fetchCanonical();

    // Therapist-owned sessions: also trigger official Report generation in
    // the background so this session shows up correctly under /reports
    // afterward. Public (GH-xxxx) patients have no route for this -- their
    // therapist generates the official report later from ReportsPage's
    // "Sessions Awaiting Reports" list.
    if (isTherapist) {
      reportApi.generate(state.sessionId).catch(() => {
        // Non-fatal: session may still be mid-save server-side, or a
        // report may already exist. Either way this is a background nicety.
      });
    }

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.sessionId]);

  if (!state || !immediate) {
    return (
      <div className="max-w-xl mx-auto p-10 text-center">
        <h1 className="text-2xl font-bold text-slate-900 mb-2">No session data found</h1>
        <p className="text-slate-500 mb-6">
          This page shows a report right after finishing a game. Try starting a new session.
        </p>
        <Link
          to="/games"
          className="inline-flex items-center gap-2 px-5 py-3 bg-teal-600 text-white rounded-xl font-semibold hover:bg-teal-700"
        >
          Back to Games <ArrowRight size={16} />
        </Link>
      </div>
    );
  }

 async function handleDownload() {
    setDownloading(true);
    try {
      // 1. Ensure we actually have the patient data before proceeding
      let details = patientDetails;

      if (!details && resolvedPatientId) {
        // Force fetch right here if state is empty
        const isPublic = String(resolvedPatientId).startsWith("GH-");
        const res = isPublic
          ? await patientPublicApi.getById(resolvedPatientId)
          : await patientApi.getById(resolvedPatientId);

        if (res?.patient) {
          details = res.patient;
        }
      }

      // 1b. Resolve the EXACT completed Session for this report.
      // If it's already been fetched (canonicalSession, set once the
      // background sync in the effect above resolves), use that directly.
      // Otherwise fetch it now by state.sessionId -- never substitute the
      // latest/most-recent session.
      let sessionForReport = canonicalSession;
      if (!sessionForReport && state.sessionId) {
        try {
          const res = isTherapist
            ? await sessionApi.getById(state.sessionId)
            : resolvedPatientId
              ? await sessionApi.publicGetById(state.sessionId, resolvedPatientId)
              : null;
          sessionForReport = res?.session || res || null;
        } catch (err) {
          console.warn("[SessionReportPage] Could not fetch exact session for report:", err);
          sessionForReport = null;
        }
      }

      // 2. Build the report object
      const reportShaped = {
        sessionId: state.sessionId,
        reportNumber: state.sessionId ? `Session-${String(state.sessionId).slice(-6)}` : "Session",
        generatedAt: display.completedAt,
        patientSnapshot: {
          name: details?.name || currentPatient?.name || user?.name || "Unknown Patient",
          age: details?.age,
          gender: details?.gender,
          condition: details?.condition || currentPatient?.condition,
          surgeryType: details?.surgeryType,
          surgeryDate: details?.surgeryDate,
          painLevel: details?.painLevel,
          goals: details?.goals,
        },
        performance: {
          day: display.day,
          score: display.score,
          level: display.level,
          accuracy: display.accuracy,
          combo: display.maxCombo,
          stars: display.stars,
          durationSeconds: display.durationSeconds,
          exercisesCompleted: display.exerciseResults.length || undefined,
          totalReps: display.totalReps,
        },
        romAnalysis: display.exerciseResults
          .filter((e) => e.averageRom != null || e.maxRom != null)
          .map((e) => ({
            exerciseName: e.name,
            averageRom: e.averageRom ?? null,
            maxRom: e.maxRom ?? null,
            targetRom: e.targetRom ?? null,
            percentageAchieved:
              e.targetRom != null && e.averageRom != null
                ? Math.round((e.averageRom / e.targetRom) * 100)
                : undefined,
          })),
      };

      await generatePDFReport(reportShaped, details, sessionForReport);
      toast.success("PDF downloaded!");
    } catch (err) {
      toast.error("PDF generation failed: " + (err.message || "unknown error"));
    } finally {
      setDownloading(false);
    }
  }

  const tq = canonicalSession?.gameSpecific?.trackingQuality || state?.gameSpecific?.trackingQuality || null;
  const painB = state?.painBefore ?? null;
  const painA = state?.painAfter ?? null;
  const tqStyle = { good: "bg-emerald-50 text-emerald-700 border-emerald-200", fair: "bg-amber-50 text-amber-700 border-amber-200", poor: "bg-red-50 text-red-700 border-red-200", unknown: "bg-slate-50 text-slate-600 border-slate-200" };
  const tqLabel = { good: "Good", fair: "Fair", poor: "Poor", unknown: "Not enough data" };

  const reportsLink = isTherapist && resolvedPatientId
    ? `/reports/patient/${resolvedPatientId}`
    : isTherapist
      ? "/reports"
      : resolvedPatientId
        ? `/patient/dashboard/${resolvedPatientId}`
        : "/games";

  return (
    <div className="max-w-3xl mx-auto p-6 md:p-8">
      <div className="text-center mb-8">
        <div className="w-20 h-20 rounded-full bg-teal-100 flex items-center justify-center mx-auto mb-4">
          <Trophy className="text-teal-600" size={36} />
        </div>
        <h1 className="text-3xl font-black text-slate-900">Session Complete!</h1>
        {state?.attemptNumber != null && (
          <p className="mt-2 inline-block rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700 border border-amber-200">
            Attempt {state.attemptNumber} of {state.maxAttempts} today
          </p>
        )}
        <p className="text-slate-500 mt-1">
          {display.gameName || "Rehab Session"}
          {refreshing && (
            <span className="inline-flex items-center gap-1 ml-2 text-xs text-slate-400">
              <Loader2 size={12} className="animate-spin" /> syncing...
            </span>
          )}
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <StatCard icon={Trophy} label="Score" value={display.score?.toLocaleString?.() ?? display.score} color="amber" />
        <StatCard icon={Target} label="Accuracy" value={display.accuracy != null ? `${display.accuracy}%` : "—"} color="teal" />
        <StatCard icon={Repeat} label="Reps" value={display.totalReps} color="blue" />
        <StatCard
          icon={Clock}
          label="Duration"
          value={
            display.durationSeconds
              ? `${Math.round(display.durationSeconds / 60)}m ${display.durationSeconds % 60}s`
              : "—"
          }
          color="purple"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
        {tq && (
          <div className={`rounded-2xl border p-4 ${tqStyle[tq.flag] || tqStyle.unknown}`}>
            <div className="text-xs font-bold uppercase tracking-wide opacity-70">Tracking quality</div>
            <div className="text-2xl font-black">{tqLabel[tq.flag] || tq.flag}</div>
            <div className="text-xs mt-1 opacity-80">
              {tq.validPct}% of frames well tracked · avg visibility {tq.meanVisibility}
            </div>
            {tq.note && <div className="text-xs mt-1 font-semibold">{tq.note}</div>}
          </div>
        )}
        {painB != null && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-bold uppercase tracking-wide text-slate-500">Pain check-in (0-10)</div>
            <div className="text-2xl font-black text-slate-900">
              {painB} <span className="text-slate-400">to</span> {painA ?? "-"}
            </div>
            {painA != null && painA - painB >= 3 && (
              <div className="text-xs mt-1 font-semibold text-amber-700">Pain rose by 3 or more: consider lowering intensity next time.</div>
            )}
          </div>
        )}
      </div>
      <div className="text-center mb-8">
        <button
          type="button"
          onClick={() => downloadCsv([{
            date: new Date().toISOString(), game: display.gameName, score: display.score, rom: display.maxReach,
            trackingFlag: tq?.flag, validPct: tq?.validPct, painBefore: painB, painAfter: painA,
          }], "gestureheal_session.csv")}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50"
        >
          <Download size={16} /> Download CSV
        </button>
      </div>

      {display.stars != null && display.stars > 0 && (
        <div className="text-center mb-8">
          <span className="text-3xl text-amber-400">
  {starString(display.stars)}
</span>
        </div>
      )}

      {display.exerciseResults.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 mb-8">
          <h2 className="text-lg font-semibold text-slate-900 mb-4">Exercise Breakdown</h2>
          <div className="space-y-3">
            {display.exerciseResults.map((e, i) => (
              <div key={i} className="flex justify-between items-center text-sm border-b border-slate-100 pb-2 last:border-0">
                <span className="font-medium text-slate-800">{e.name}</span>
                <span className="text-slate-500">
  {e.repsCompleted != null ? `${e.repsCompleted} reps` : "Reps not recorded"}
  {" · "}
  {e.accuracy != null ? `${e.accuracy}% accuracy` : "Accuracy not recorded"}
</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3 justify-center">
        <button
          onClick={handleDownload}
          disabled={downloading}
          className="flex items-center justify-center gap-2 px-6 py-3.5 bg-emerald-600 text-white rounded-xl font-bold hover:bg-emerald-700 disabled:opacity-60"
        >
          {downloading ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />}
          {downloading ? "Generating PDF..." : "Download Report"}
        </button>
        <Link
          to={reportsLink}
          className="flex items-center justify-center gap-2 px-6 py-3.5 bg-teal-600 text-white rounded-xl font-bold hover:bg-teal-700"
        >
          View All Reports <ArrowRight size={18} />
        </Link>
        <button
          onClick={() => navigate(state?.gameId ? `/game/${state.gameId}` : "/games")}
          className="flex items-center justify-center gap-2 px-6 py-3.5 bg-slate-100 text-slate-700 rounded-xl font-bold hover:bg-slate-200"
        >
          <Home size={18} /> Play Again
        </button>
      </div>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, color }) {
  const colors = {
    amber: "bg-amber-50 text-amber-600 border-amber-100",
    teal: "bg-teal-50 text-teal-600 border-teal-100",
    blue: "bg-blue-50 text-blue-600 border-blue-100",
    purple: "bg-purple-50 text-purple-600 border-purple-100",
  };
  return (
    <div className={`p-5 rounded-2xl border-2 text-center ${colors[color]}`}>
      <Icon size={20} className="mx-auto mb-2 opacity-70" />
      <div className="text-2xl font-black">{value}</div>
      <div className="text-[11px] font-bold uppercase tracking-wide opacity-60 mt-1">{label}</div>
    </div>
  );
}