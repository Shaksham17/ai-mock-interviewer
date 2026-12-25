import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, LoaderCircle, Search, SlidersHorizontal } from "lucide-react";
import { Link } from "react-router-dom";
import { apiRequest } from "../api/client.js";
import { Card, EmptyState, ErrorState, PageHeader, ScorePill } from "../components/ui.jsx";

function toPercent(score) {
  return score == null ? null : Math.max(0, Math.min(100, Math.round(score * 10)));
}

function formatDate(date) {
  if (!date) return "—";
  const parsedDate = new Date(date);
  return Number.isNaN(parsedDate.getTime())
    ? "—"
    : parsedDate.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function formatStatus(status) {
  return {
    created: "Not started",
    in_progress: "In progress",
    completed: "Completed",
  }[status] ?? status;
}

export default function HistoryPage() {
  const [query, setQuery] = useState("");
  const [difficulty, setDifficulty] = useState("All levels");
  const [status, setStatus] = useState("All statuses");
  const [interviews, setInterviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    apiRequest("/api/interviews?limit=100", { signal: controller.signal })
      .then((result) => setInterviews(result.interviews))
      .catch((error) => {
        if (error.name !== "AbortError") setLoadError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const filteredHistory = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return interviews.filter((interview) => {
      const matchesSearch =
        !normalizedQuery ||
        [interview.targetRole, ...interview.selectedTopics].some((value) =>
          value.toLowerCase().includes(normalizedQuery),
        );
      const matchesDifficulty = difficulty === "All levels" || interview.difficulty === difficulty;
      const matchesStatus = status === "All statuses" || formatStatus(interview.status) === status;
      return matchesSearch && matchesDifficulty && matchesStatus;
    });
  }, [interviews, query, difficulty, status]);

  return (
    <div className="content-page history-page">
      <PageHeader
        eyebrow="YOUR PRACTICE JOURNEY"
        title="Interview history"
        description="Look back on your saved sessions and pick up where you left off."
        action={<Link className="button button-primary" to="/setup">New interview <ArrowUpRight size={15} /></Link>}
      />

      <Card className="history-card">
        <div className="history-toolbar">
          <div className="history-results"><strong>{filteredHistory.length}</strong> sessions <span>·</span> Latest first</div>
          <div className="history-filters">
            <label className="search-control"><Search size={15} /><input aria-label="Search interviews" placeholder="Search role or topic" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
            <label className="filter-control"><SlidersHorizontal size={14} /><select aria-label="Filter by difficulty" value={difficulty} onChange={(event) => setDifficulty(event.target.value)}><option>All levels</option><option>Easy</option><option>Medium</option><option>Hard</option></select></label>
            <select className="filter-select" aria-label="Filter by status" value={status} onChange={(event) => setStatus(event.target.value)}><option>All statuses</option><option>Completed</option><option>In progress</option><option>Not started</option></select>
          </div>
        </div>
        {loading ? (
          <div className="room-loading"><LoaderCircle size={18} className="button-spinner" /> Loading saved interviews…</div>
        ) : loadError ? (
          <ErrorState title="Interview history unavailable" description={loadError} />
        ) : filteredHistory.length > 0 ? (
          <div className="table-scroll">
            <table className="history-table">
              <thead><tr><th>ROLE</th><th>DATE</th><th>DIFFICULTY</th><th>SCORE</th><th>STATUS</th><th><span className="sr-only">Action</span></th></tr></thead>
              <tbody>
                {filteredHistory.map((item) => {
                  const score = toPercent(item.overallScore);
                  const statusLabel = formatStatus(item.status);
                  return (
                    <tr key={item.id}>
                      <td><strong>{item.targetRole}</strong><span>{item.selectedTopics.slice(0, 3).join(" · ")}</span></td>
                      <td>{formatDate(item.createdAt)}</td>
                      <td><span className={`table-difficulty difficulty-${item.difficulty.toLowerCase()}`}>{item.difficulty}</span></td>
                      <td><ScorePill score={score} /></td>
                      <td><span className={`status-tag ${item.status === "completed" ? "status-complete" : "status-progress"}`}><span />{statusLabel}</span></td>
                      <td>{item.status === "completed" && score != null
                        ? <Link className="table-action" to={`/report/${item.id}`}>View report <ArrowUpRight size={13} /></Link>
                        : item.status !== "completed"
                          ? <Link className="table-action" to={`/interview/${item.id}`}>Continue <ArrowUpRight size={13} /></Link>
                          : <span className="history-no-report">No report</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title={interviews.length === 0 ? "No interviews yet" : "No interviews match those filters"}
            description={interviews.length === 0 ? "Start a practice session to see it appear here." : "Try a different search or reset the filters."}
            action={interviews.length === 0
              ? <Link className="button button-primary" to="/setup">Start an interview</Link>
              : <button className="button button-secondary" type="button" onClick={() => { setQuery(""); setDifficulty("All levels"); setStatus("All statuses"); }}>Clear filters</button>}
          />
        )}
      </Card>
    </div>
  );
}
