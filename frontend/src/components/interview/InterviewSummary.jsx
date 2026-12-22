import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";

function getVerdictBadge(verdict) {
  if (verdict === "strong") return { variant: "success", label: "Strong" };
  if (verdict === "partial") return { variant: "warning", label: "Partial" };
  return { variant: "danger", label: "Needs Work" };
}

export function InterviewSummary({
  difficulty,
  questions,
  evaluationsByQuestionId,
  averageScore,
  answeredCount,
  onReviewQuestion,
  onBackToLobby,
  onRestartInterview,
}) {
  return (
    <Card className="page-stack" aria-label="Interview Summary">
      <div className="card-header-row">
        <div>
          <h3 className="card-heading">Interview Round Complete</h3>
          <p className="card-subtitle">
            Answered {answeredCount} of {questions.length} questions.
          </p>
        </div>
        <div className="inline-meta-row">
          {averageScore && (
            <Badge variant="accent">Average Score: {averageScore} / 10</Badge>
          )}
          <Button variant="secondary" size="sm" onClick={onBackToLobby}>
            Back to Lobby
          </Button>
          <Button variant="primary" size="sm" onClick={onRestartInterview}>
            Retry ({difficulty})
          </Button>
        </div>
      </div>

      <div className="qa-thread">
        {questions.map((q, idx) => {
          const evalItem = evaluationsByQuestionId[q.id];
          const badge = evalItem
            ? getVerdictBadge(evalItem.verdict)
            : { variant: "neutral", label: "Skipped" };
          return (
            <div key={q.id} className="qa-turn">
              <div className="qa-turn-header">
                <strong>
                  Q{idx + 1}. {q.topic}
                </strong>
                <div className="inline-meta-row">
                  <Badge variant={badge.variant}>{badge.label}</Badge>
                  {evalItem && (
                    <Badge variant="accent">{evalItem.score}/10</Badge>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onReviewQuestion(idx)}
                  >
                    Review
                  </Button>
                </div>
              </div>
              <p className="qa-answer">{q.question}</p>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
