import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Clock3,
  LoaderCircle,
  Mic2,
  Sparkles,
  Target,
  Trophy,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Link } from "react-router-dom";
import { apiRequest } from "../api/client.js";
import { Card, CardHeading, EmptyState, ErrorState, PageHeader, ScorePill, TextLink } from "../components/ui.jsx";

function toPercent(score) {
  return score == null ? null : Math.max(0, Math.min(100, Math.round(score * 10)));
}

function formatDate(date) {
  if (!date) return "Date unavailable";
  const parsedDate = new Date(date);
  return Number.isNaN(parsedDate.getTime())
    ? "Date unavailable"
    : parsedDate.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function MetricCard({ icon: Icon, label, value, footnote, tone }) {
  return (
    <Card className="metric-card">
      <div className={`metric-icon metric-icon-${tone}`}><Icon size={17} /></div>
      <div className="metric-label">{label}</div>
      <div className="metric-value-row"><strong className="metric-value">{value}</strong></div>
      <div className="metric-footnote">{footnote}</div>
    </Card>
  );
}

function PerformanceChart({ interviews }) {
  const scored = interviews
    .filter((interview) => interview.status === "completed" && interview.overallScore != null)
    .sort((left, right) => new Date(left.completedAt) - new Date(right.completedAt))
    .slice(-8);
  const chartData = scored.map((interview) => ({
    date: formatDate(interview.completedAt),
    score: toPercent(interview.overallScore),
  }));
  const average = chartData.length
    ? Math.round(chartData.reduce((sum, item) => sum + item.score, 0) / chartData.length)
    : null;

  return (
    <Card className="performance-card">
      <CardHeading
        eyebrow="RECENT RESULTS"
        title="Performance overview"
        action={<TextLink to="/history">View history</TextLink>}
      />
      {chartData.length > 0 ? (
        <>
          <div className="chart-summary">
            <strong>{average}<span>/100</span></strong>
            <span className="chart-summary-caption">average across {chartData.length} evaluated {chartData.length === 1 ? "interview" : "interviews"}</span>
          </div>
          <div className="performance-chart" role="img" aria-label={`Average score ${average} out of 100 across recent evaluated interviews`}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -22 }}>
                <defs>
                  <linearGradient id="scoreFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#9b8afb" stopOpacity={0.2} />
                    <stop offset="100%" stopColor="#9b8afb" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(170, 169, 191, .09)" vertical={false} />
                <XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fill: "#78798c", fontSize: 10 }} dy={9} />
                <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickLine={false} axisLine={false} tick={{ fill: "#78798c", fontSize: 9 }} />
                <Tooltip
                  contentStyle={{ background: "#191a27", border: "1px solid #303143", borderRadius: 9, color: "#eeedf5", fontSize: 11 }}
                  formatter={(value) => [`${value}/100`, "Score"]}
                  labelStyle={{ color: "#9999ac", marginBottom: 4 }}
                />
                <Area type="monotone" dataKey="score" stroke="#a99afa" strokeWidth={2.2} fill="url(#scoreFill)" activeDot={{ r: 4, strokeWidth: 0, fill: "#c9bdff" }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="chart-footnote"><span className="chart-legend" /> Saved evaluated interview scores <span>·</span> Out of 100</div>
        </>
      ) : (
        <EmptyState
          title="No evaluated interviews yet"
          description="Complete and evaluate a practice session to see your score history here."
          action={<Link className="button button-secondary" to="/setup">Start an interview</Link>}
        />
      )}
    </Card>
  );
}

function FocusCard() {
  return (
    <Card className="focus-card">
      <div className="focus-topline">
        <span className="focus-icon"><Sparkles size={16} /></span>
        <span className="focus-label">A PRACTICE TIP</span>
      </div>
      <h2>Make each answer easy to follow.</h2>
      <p>Use a clear structure: set the context, explain your decision, then share the result or lesson.</p>
      <div className="focus-insight">
        <div className="focus-insight-icon"><Target size={15} /></div>
        <div><strong>Try this next</strong><span>Choose one topic and support your answer with a concrete example.</span></div>
      </div>
      <Link className="focus-link" to="/setup">Plan a practice session <ArrowRight size={14} /></Link>
      <div className="focus-decoration" aria-hidden="true"><div /><div /><div /></div>
    </Card>
  );
}

function RecentInterviews({ interviews }) {
  const recent = interviews.slice(0, 4);

  return (
    <Card className="recent-card">
      <CardHeading
        eyebrow="RECENT ACTIVITY"
        title="Interview history"
        action={<TextLink to="/history">View all</TextLink>}
      />
      {recent.length > 0 ? (
        <div className="recent-list">
          {recent.map((interview) => {
            const score = toPercent(interview.overallScore);
            const isCompleted = interview.status === "completed";
            const statusLabel = isCompleted
              ? "Completed"
              : interview.status === "in_progress"
                ? "In progress"
                : "Not started";
            return (
              <div className="recent-row" key={interview.id}>
                <div className="recent-role-icon"><Mic2 size={15} /></div>
                <div className="recent-role">
                  <strong>{interview.targetRole}</strong>
                  <span>{formatDate(interview.createdAt)} <span className="row-separator">·</span> {interview.selectedTopics.slice(0, 2).join(", ")}</span>
                </div>
                <span className={`status-tag ${isCompleted ? "status-complete" : "status-progress"}`}>
                  {statusLabel}
                </span>
                <ScorePill score={score} />
                {isCompleted && score != null ? (
                  <Link className="row-report-link" to={`/report/${interview.id}`} aria-label={`View ${interview.targetRole} report`}>
                    <ArrowUpRight size={15} />
                  </Link>
                ) : (
                  <Link className="row-report-link" to={`/interview/${interview.id}`} aria-label={`Open ${interview.targetRole} interview`}>
                    <ArrowUpRight size={15} />
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyState title="No interviews yet" description="Your saved practice sessions will appear here." />
      )}
    </Card>
  );
}

export default function DashboardPage() {
  const [interviews, setInterviews] = useState([]);
  const [totalInterviews, setTotalInterviews] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    apiRequest("/api/interviews?limit=100", { signal: controller.signal })
      .then((result) => {
        setInterviews(result.interviews);
        setTotalInterviews(result.pagination.total);
      })
      .catch((error) => {
        if (error.name !== "AbortError") setLoadError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const stats = useMemo(() => {
    const completed = interviews.filter((interview) => interview.status === "completed");
    const scored = completed.filter((interview) => interview.overallScore != null);
    const averageScore = scored.length
      ? Math.round(scored.reduce((sum, interview) => sum + toPercent(interview.overallScore), 0) / scored.length)
      : null;
    const inProgress = interviews.filter((interview) => interview.status === "in_progress").length;
    return { completed: completed.length, averageScore, inProgress };
  }, [interviews]);

  return (
    <div className="content-page dashboard-page">
      <PageHeader
        eyebrow="YOUR PRACTICE OVERVIEW"
        title={<>Welcome back<span className="title-period">.</span></>}
        description="Review your saved interview sessions and plan your next practice."
        action={<Link className="button button-primary" to="/setup"><Mic2 size={16} /> Start new interview</Link>}
      />

      {loading ? (
        <div className="room-loading"><LoaderCircle size={18} className="button-spinner" /> Loading your practice history…</div>
      ) : loadError ? (
        <ErrorState title="Dashboard unavailable" description={loadError} />
      ) : (
        <>
          <div className="metrics-grid">
            <MetricCard icon={Mic2} label="Total interviews" value={totalInterviews} footnote="Saved practice sessions" tone="violet" />
            <MetricCard icon={Target} label="Average score" value={stats.averageScore == null ? "—" : stats.averageScore} footnote={stats.averageScore == null ? "No evaluated interviews yet" : "Out of 100 points"} tone="blue" />
            <MetricCard icon={Trophy} label="Completed" value={stats.completed} footnote={`${stats.inProgress} currently in progress`} tone="amber" />
          </div>

          <div className="dashboard-grid">
            <PerformanceChart interviews={interviews} />
            <FocusCard />
          </div>
          <RecentInterviews interviews={interviews} />
        </>
      )}
      <div className="dashboard-bottom-note"><Clock3 size={14} /> Reports are available after interview evaluation.</div>
    </div>
  );
}
