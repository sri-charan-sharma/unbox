import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Card, StatCard } from "../ui/Card";

const DIFFICULTY_CARDS = [
  {
    value: "beginner",
    title: "Beginner",
    badge: "Foundations",
    description:
      "File responsibilities, component/endpoint structure, and basic request/response flow.",
  },
  {
    value: "intermediate",
    title: "Intermediate",
    badge: "Recommended",
    description:
      "End-to-end feature tracing, state management, error handling, and module interactions.",
  },
  {
    value: "advanced",
    title: "Advanced",
    badge: "System Depth",
    description:
      "Architectural trade-offs, security boundaries, failure modes, and scaling bottlenecks.",
  },
];

export function InterviewLanding({
  repositoryName,
  branch,
  filesIncluded,
  topLanguages,
  entryPointCount,
  difficulty,
  onSelectDifficulty,
  lastSessionSummary,
  generating,
  error,
  onStartInterview,
}) {
  return (
    <div className="page-stack">
      <Card>
        <div className="int-context-strip">
          <div>
            <span className="muted-meta">Target Repository</span>
            <h3 className="card-heading">
              {repositoryName} ({branch})
            </h3>
          </div>
          <div className="int-context-badges">
            <Badge variant="neutral">{filesIncluded} Extracted Files</Badge>
            <Badge variant="neutral">{entryPointCount} Entry Points</Badge>
            {topLanguages.map((lang) => (
              <Badge key={lang} variant="accent">
                {lang}
              </Badge>
            ))}
          </div>
        </div>
      </Card>

      <div className="int-landing-grid">
        <Card>
          <h3 className="card-heading">Select Interview Depth</h3>
          <p className="card-subtitle">
            Practice answering project-specific questions in your own words with
            live AI critique.
          </p>

          <div className="int-diff-grid" role="radiogroup" aria-label="Interview difficulty">
            {DIFFICULTY_CARDS.map((item) => {
              const isSelected = difficulty === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  role="radio"
                  disabled={generating}
                  aria-checked={isSelected}
                  onClick={() => onSelectDifficulty(item.value)}
                  className={`int-diff-card${
                    isSelected ? " int-diff-card-active" : ""
                  }`}
                >
                  <Badge variant={isSelected ? "accent" : "neutral"}>
                    {item.badge}
                  </Badge>
                  <span className="int-diff-title">{item.title}</span>
                  <span className="int-diff-desc">{item.description}</span>
                </button>
              );
            })}
          </div>

          <div className="int-start-row">
            <span className="muted-meta">
              Generates 4–5 open-ended questions grounded in your repository.
            </span>
            <Button
              variant="primary"
              size="md"
              disabled={generating}
              onClick={onStartInterview}
            >
              {generating ? "Preparing Interview..." : "Start Technical Interview"}
            </Button>
          </div>

          {error && (
            <p className="status-text status-text-error" role="alert">
              {error}
            </p>
          )}
        </Card>

        <Card>
          <div className="card-header-row">
            <h3 className="card-heading">Previous Performance</h3>
            {lastSessionSummary && (
              <Badge variant="accent">{lastSessionSummary.difficulty}</Badge>
            )}
          </div>

          {lastSessionSummary ? (
            <>
              <p className="card-subtitle">
                Most recent round completed in this session.
              </p>
              <div className="int-perf-stats">
                <StatCard
                  label="Average Score"
                  value={`${lastSessionSummary.averageScore} / 10`}
                />
                <StatCard
                  label="Answered"
                  value={`${lastSessionSummary.answeredCount} / ${lastSessionSummary.totalCount}`}
                />
              </div>
            </>
          ) : (
            <p className="muted-meta">
              No completed interview rounds in this session yet. Start a round
              to benchmark your explanation clarity.
            </p>
          )}
        </Card>
      </div>
    </div>
  );
}
