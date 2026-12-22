import { useEffect, useState } from "react";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { CodeBlock } from "../ui/CodeBlock";

const SUGGESTED_SECONDS_BY_DIFFICULTY = {
  beginner: 120,
  intermediate: 210,
  advanced: 300,
};

function formatTimer(totalSeconds) {
  const safe = Math.max(0, totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function getVerdictBadge(verdict) {
  if (verdict === "strong") return { variant: "success", label: "Strong" };
  if (verdict === "partial") return { variant: "warning", label: "Partial" };
  return { variant: "danger", label: "Needs Work" };
}

export function InterviewRoom({
  questions,
  currentIndex,
  activeQuestion,
  currentDraft,
  currentEvaluation,
  evaluationsByQuestionId,
  fileMap,
  evaluating,
  error,
  tabSwitchCount,
  onChangeDraft,
  onSubmitAnswer,
  onNextQuestion,
  onExitToLobby,
}) {
  const [previewSelection, setPreviewSelection] = useState({
    questionId: null,
    path: null,
  });

  const initialDuration =
    SUGGESTED_SECONDS_BY_DIFFICULTY[activeQuestion.difficulty] || 210;
  const [timerState, setTimerState] = useState({
    questionId: activeQuestion.id,
    remaining: initialDuration,
  });

  const remainingSeconds =
    timerState.questionId === activeQuestion.id
      ? timerState.remaining
      : initialDuration;

  const isEvaluated = Boolean(currentEvaluation);

  useEffect(() => {
    if (isEvaluated) {
      return;
    }
    const duration =
      SUGGESTED_SECONDS_BY_DIFFICULTY[activeQuestion.difficulty] || 210;
    const interval = setInterval(() => {
      setTimerState((prev) => {
        const base =
          prev.questionId === activeQuestion.id ? prev.remaining : duration;
        if (base <= 0) {
          return { questionId: activeQuestion.id, remaining: 0 };
        }
        return { questionId: activeQuestion.id, remaining: base - 1 };
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [activeQuestion.id, activeQuestion.difficulty, isEvaluated]);

  const effectivePreviewPath =
    previewSelection.questionId === activeQuestion.id &&
    previewSelection.path &&
    activeQuestion.focus_files.includes(previewSelection.path)
      ? previewSelection.path
      : activeQuestion.focus_files[0] || null;
  const previewFile = effectivePreviewPath
    ? fileMap.get(effectivePreviewPath)
    : null;

  const isLast = currentIndex === questions.length - 1;
  const timerVariant =
    remainingSeconds === 0
      ? "danger"
      : remainingSeconds <= 30
        ? "warning"
        : "accent";

  return (
    <div className="page-stack int-fullscreen-room">
      <Card className="int-room-bar">
        <div className="int-room-meta">
          <Badge variant="accent">{activeQuestion.difficulty}</Badge>
          <span className="muted-meta tabular-nums">
            Question {currentIndex + 1} of {questions.length}
          </span>
          <div className="interview-dots" aria-label="Interview progress">
            {questions.map((q, idx) => {
              const evalItem = evaluationsByQuestionId[q.id];
              const isActive = idx === currentIndex;
              return (
                <span
                  key={q.id}
                  className={`interview-step-pill${
                    isActive ? " interview-step-active" : ""
                  }${evalItem ? " interview-step-done" : ""}`}
                >
                  Q{idx + 1}
                  {evalItem ? ` (${evalItem.score}/10)` : ""}
                </span>
              );
            })}
          </div>
        </div>

        <div className="int-room-actions">
          <Badge variant={timerVariant} className="int-timer-badge tabular-nums">
            {remainingSeconds === 0
              ? "00:00 · Time's up"
              : `Suggested Time: ${formatTimer(remainingSeconds)}`}
          </Badge>
          <Button variant="secondary" size="sm" onClick={onExitToLobby}>
            Exit
          </Button>
        </div>
      </Card>

      {tabSwitchCount > 0 && (
        <div className="status-banner status-banner-warning" role="alert">
          <span>
            Focus warning: Tab switch or fullscreen exit {tabSwitchCount}/3
            detected. Exceeding 3 violations will terminate the interview round.
          </span>
        </div>
      )}

      <div className="int-room-grid">
        {/* Left Pane: Current Question & Inline Source Context */}
        <Card className="int-question-pane">
          <div className="card-header-row">
            <span className="muted-meta">{activeQuestion.topic}</span>
            <Badge variant="neutral">Question {currentIndex + 1}</Badge>
          </div>

          <h3 className="int-question-text">{activeQuestion.question}</h3>

          <div className="int-intent-box">
            <strong>Interviewer intent:</strong>{" "}
            {activeQuestion.interviewer_intent}
          </div>

          {activeQuestion.focus_files.length > 0 && (
            <div className="int-inline-preview">
              <div className="qa-refs">
                <span className="muted-meta">Source references: </span>
                {activeQuestion.focus_files.map((path) => {
                  const isChipActive = path === effectivePreviewPath;
                  return (
                    <button
                      key={path}
                      type="button"
                      className={`file-chip${
                        isChipActive ? " file-chip-active" : ""
                      }`}
                      onClick={() =>
                        setPreviewSelection({
                          questionId: activeQuestion.id,
                          path,
                        })
                      }
                    >
                      {path}
                    </button>
                  );
                })}
              </div>

              {previewFile && (
                <CodeBlock
                  title={previewFile.path}
                  meta={previewFile.language || previewFile.extension}
                  code={previewFile.content}
                />
              )}
            </div>
          )}
        </Card>

        {/* Right Pane: Answer Editor & Evaluation */}
        <Card className="int-answer-pane">
          <h4 className="sub-heading">Your Explanation</h4>

          {!currentEvaluation && (
            <form className="interview-form" onSubmit={onSubmitAnswer}>
              <textarea
                className="ui-input interview-textarea"
                rows={10}
                value={currentDraft}
                disabled={evaluating}
                onChange={(e) => onChangeDraft(e.target.value)}
                placeholder="Walk through the implementation, data flow, edge cases, and trade-offs in your own words (min 10 characters)..."
                aria-label="Your interview answer"
              />

              <div className="int-answer-footer">
                <span className="muted-meta tabular-nums">
                  {currentDraft.trim().length} chars
                </span>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={evaluating || currentDraft.trim().length < 10}
                >
                  {evaluating ? "Evaluating..." : "Submit"}
                </Button>
              </div>
            </form>
          )}

          {error && (
            <p className="status-text status-text-error" role="alert">
              {error}
            </p>
          )}

          {currentEvaluation && (
            <div className="int-critique-enter page-stack">
              <div className="card-header-row">
                <h4 className="sub-heading">AI Interviewer Critique</h4>
                <div className="inline-meta-row">
                  <Badge
                    variant={
                      getVerdictBadge(currentEvaluation.verdict).variant
                    }
                  >
                    {getVerdictBadge(currentEvaluation.verdict).label}
                  </Badge>
                  <Badge variant="accent">
                    Score: {currentEvaluation.score}/10
                  </Badge>
                </div>
              </div>

              <div className="qa-meta-grid">
                {currentEvaluation.what_you_nailed.length > 0 && (
                  <div className="qa-meta-block">
                    <strong>What You Nailed</strong>
                    <ul>
                      {currentEvaluation.what_you_nailed.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {currentEvaluation.what_you_missed.length > 0 && (
                  <div className="qa-meta-block">
                    <strong>What You Missed</strong>
                    <ul>
                      {currentEvaluation.what_you_missed.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {currentEvaluation.model_answer_summary && (
                <div className="sub-section">
                  <strong>Strong Interview Answer</strong>
                  <p className="qa-answer">
                    {currentEvaluation.model_answer_summary}
                  </p>
                </div>
              )}

              {currentEvaluation.follow_up_question && (
                <div className="sub-panel">
                  <h4>Likely Interviewer Follow-Up</h4>
                  <p>{currentEvaluation.follow_up_question}</p>
                </div>
              )}

              <div className="lp-next-cta">
                <Button variant="primary" onClick={onNextQuestion}>
                  {isLast ? "Finish Interview" : "Next Question →"}
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
