import { useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Clock3, Layers3, LoaderCircle, Target } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { apiRequest } from "../api/client.js";
import { Card, PageHeader, SampleNotice } from "../components/ui.jsx";

const roles = [
  "Frontend Engineer",
  "Backend Engineer",
  "Full Stack Developer",
  "Software Engineer",
  "Data Analyst",
  "Product Engineer",
];
const topics = ["React", "Node.js", "JavaScript", "Python", "SQL", "DSA", "System Design", "MongoDB"];
const difficulties = [
  { value: "Easy", hint: "Build confidence" },
  { value: "Medium", hint: "Balanced practice" },
  { value: "Hard", hint: "Push your limits" },
];
const questionOptions = [5, 10, 15];

export default function SetupPage() {
  const navigate = useNavigate();
  const [role, setRole] = useState("Frontend Engineer");
  const [selectedTopics, setSelectedTopics] = useState(["React", "JavaScript", "DSA"]);
  const [difficulty, setDifficulty] = useState("Medium");
  const [questionCount, setQuestionCount] = useState(10);
  const [validation, setValidation] = useState("");
  const [serverError, setServerError] = useState("");
  const [isStarting, setIsStarting] = useState(false);
  const startRequestRef = useRef(false);
  const estimatedMinutes = useMemo(() => questionCount * 3, [questionCount]);

  function toggleTopic(topic) {
    setValidation("");
    setSelectedTopics((current) =>
      current.includes(topic)
        ? current.filter((item) => item !== topic)
        : [...current, topic],
    );
  }

  async function startInterview() {
    if (startRequestRef.current) return;
    if (selectedTopics.length === 0) {
      setValidation("Choose at least one skill or topic to continue.");
      return;
    }

    startRequestRef.current = true;
    setIsStarting(true);
    setValidation("");
    setServerError("");
    try {
      const result = await apiRequest("/api/interviews", {
        method: "POST",
        body: {
          targetRole: role,
          selectedTopics,
          difficulty,
          totalQuestions: questionCount,
        },
      });
      navigate(`/interview/${result.interview.id}`);
    } catch (error) {
      setServerError(error.message);
    } finally {
      startRequestRef.current = false;
      setIsStarting(false);
    }
  }

  return (
    <div className="content-page setup-page">
      <Link className="back-crumb" to="/"><ArrowLeft size={14} /> Back to dashboard</Link>
      <PageHeader
        eyebrow="MAKE IT YOURS"
        title="Set up your interview"
        description="Choose what you’d like to practice. You can adjust your focus anytime."
      />
      <SampleNotice>
        Your session and questions are saved before the room opens. Microphone access is requested only when you start recording.
      </SampleNotice>
      {serverError && <div className="api-error-notice" role="alert">{serverError}</div>}

      <div className="setup-layout">
        <div className="setup-form-column">
          <Card className="setup-section">
            <div className="form-section-heading">
              <span className="form-step">01</span>
              <div><h2>Choose your target role</h2><p>Pick the kind of opportunity you’re preparing for.</p></div>
            </div>
            <label className="field-label" htmlFor="target-role">Target role</label>
            <select id="target-role" className="select-control" value={role} onChange={(event) => setRole(event.target.value)}>
              {roles.map((option) => <option key={option}>{option}</option>)}
            </select>
          </Card>

          <Card className="setup-section">
            <div className="form-section-heading">
              <span className="form-step">02</span>
              <div><h2>Pick your focus areas</h2><p>Choose the skills you want to put into practice.</p></div>
            </div>
            <div className="topic-grid">
              {topics.map((topic) => {
                const selected = selectedTopics.includes(topic);
                return (
                  <button
                    className={`topic-chip${selected ? " topic-chip-selected" : ""}`}
                    type="button"
                    key={topic}
                    aria-pressed={selected}
                    onClick={() => toggleTopic(topic)}
                  >
                    {selected && <Check size={13} />}
                    {topic}
                  </button>
                );
              })}
            </div>
            {validation && <p className="field-error" role="alert">{validation}</p>}
            <div className="selection-count">{selectedTopics.length} topic{selectedTopics.length === 1 ? "" : "s"} selected</div>
          </Card>

          <Card className="setup-section">
            <div className="form-section-heading">
              <span className="form-step">03</span>
              <div><h2>Set your challenge</h2><p>Find a level that feels right for today.</p></div>
            </div>
            <div className="difficulty-grid">
              {difficulties.map(({ value, hint }) => (
                <button
                  key={value}
                  className={`difficulty-option${difficulty === value ? " difficulty-selected" : ""}`}
                  type="button"
                  aria-pressed={difficulty === value}
                  onClick={() => setDifficulty(value)}
                >
                  <span className="difficulty-radio">{difficulty === value && <span />}</span>
                  <span><strong>{value}</strong><small>{hint}</small></span>
                </button>
              ))}
            </div>
            <div className="question-count-row">
              <div><strong>Number of questions</strong><span>Set the pace for your session.</span></div>
              <div className="count-selector" role="group" aria-label="Number of questions">
                {questionOptions.map((count) => (
                  <button
                    key={count}
                    className={questionCount === count ? "count-selected" : ""}
                    type="button"
                    aria-pressed={questionCount === count}
                    onClick={() => setQuestionCount(count)}
                  >
                    {count}
                  </button>
                ))}
              </div>
            </div>
          </Card>
        </div>

        <aside className="setup-summary-column">
          <Card className="summary-card">
            <div className="summary-icon"><Layers3 size={18} /></div>
            <div className="card-eyebrow">YOUR SESSION</div>
            <h2>Interview summary</h2>
            <p className="summary-subtitle">A quick look at the plan you’ve made.</p>
            <div className="summary-divider" />
            <dl className="summary-list">
              <div><dt>Target role</dt><dd>{role}</dd></div>
              <div><dt>Difficulty</dt><dd><span className={`difficulty-tag difficulty-tag-${difficulty.toLowerCase()}`} />{difficulty}</dd></div>
              <div><dt>Questions</dt><dd>{questionCount}</dd></div>
              <div><dt>Estimated time</dt><dd><Clock3 size={13} />{estimatedMinutes} min</dd></div>
            </dl>
            <div className="summary-divider" />
            <div className="summary-topics-heading"><span>Focus areas</span><span>{selectedTopics.length}</span></div>
            <div className="summary-topic-list">
              {selectedTopics.length > 0
                ? selectedTopics.map((topic) => <span key={topic}>{topic}</span>)
                : <span className="summary-empty">Choose a focus area to continue.</span>}
            </div>
            <button className="button button-primary button-full summary-submit" type="button" onClick={startInterview} disabled={isStarting}>
              {isStarting ? <><LoaderCircle className="button-spinner" size={15} /> Creating session…</> : <>Start interview <ArrowRight size={15} /></>}
            </button>
            <p className="summary-footnote"><Target size={13} /> Questions are created by the local mock provider; answers are saved to your API session.</p>
          </Card>
        </aside>
      </div>
    </div>
  );
}
