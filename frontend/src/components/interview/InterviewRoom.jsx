import { useState } from "react";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { CodeBlock } from "../ui/CodeBlock";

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
  onSelectStep,
  onChangeDraft,
  onSubmitAnswer,
  onSkipQuestion,
  onPreviousQuestion,
  onNextQuestion,
  onExitToLobby,
  onOpenInExplorer,
}) {
  const [previewPath, setPreviewPath] = useState(null);

  const effectivePreviewPath =
    previewPath && activeQuestion.focus_files.includes(previewPath)
      ? previewPath
      : activeQuestion.focus_files[0] || null;
  const previewFile = effectivePreviewPath
    ? fileMap.get(effectivePreviewPath)
    : null;

  const isFirst = currentIndex === 0;
  const isLast = currentIndex === questions.length - 1;

  return (
    <div className="page-stack">
      <Card className="int-room-bar">
        <div className="int-room-meta">
          <Badge variant="accent">{activeQuestion.difficulty}</Badge>
          <span className="muted-meta tabular-nums">
            Question {currentIndex + 1} of {questions.length}
          </span>
          <div className="interview-dots">
            {questions.map((q, idx) => {
              const evalItem = evaluationsByQuestionId[q.id];
              const isReachable = Boolean(evalItem) || idx <= currentIndex;
              const isActive = idx === currentIndex;
              return (
                <button
                  key={q.id}
                  type="button"
                  disabled={!isReachable}
                  onClick={() => onSelectStep(idx)}
                  className={`interview-step-pill${
                    isActive ? " interview-step-active" : ""
                  }${evalItem ? " interview-step-done" : ""}`}
                >
                  Q{idx + 1}
                  {evalItem ? ` (${evalItem.score}/10)` : ""}
                </button>
              );
            })}
          </div>
        </div>

        <div className="int-room-actions">
          <Button variant="ghost" size="sm" onClick={onExitToLobby}>
            Exit to Lobby
          </Button>
        </div>
      </Card>

      <div className="int-room-grid">
        {/* Left Pane: Current Question & Inline Repository Source References */}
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
                {activeQuestion.focus_files.map((path) => (
                  <button
                    key={path}
                    type="button"
                    className="file-chip"
                    onClick={() => setPreviewPath(path)}
                  >
                    {path}
                  </button>
                ))}
              </div>

              {previewFile && (
                <>
                  <div className="int-inline-preview-bar">
                    <span className="muted-meta">Inline Reference</span>
                    {onOpenInExplorer && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onOpenInExplorer(previewFile)}
                      >
                        Open in Explorer
                      </Button>
                    )}
                  </div>
                  <CodeBlock
                    title={previewFile.path}
                    meta={previewFile.language || previewFile.extension}
                    code={previewFile.content}
                  />
                </>
              )}
            </div>
          )}
        </Card>

        {/* Right Pane: Spacious Answer Workspace & Critique */}
        <Card className="int-answer-pane">
          <h4 className="sub-heading">Your Explanation</h4>

          <form className="interview-form" onSubmit={onSubmitAnswer}>
            <textarea
              className="ui-input interview-textarea"
              rows={8}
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
              <div className="int-answer-buttons">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={isFirst || evaluating}
                  onClick={onPreviousQuestion}
                >
                  ← Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={evaluating}
                  onClick={onSkipQuestion}
                >
                  {isLast ? "Skip & Finish" : "Skip →"}
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={evaluating || currentDraft.trim().length < 10}
                >
                  {evaluating
                    ? "Evaluating..."
                    : currentEvaluation
                      ? "Re-Evaluate"
                      : "Submit Answer"}
                </Button>
              </div>
            </div>
          </form>

          {error && (
            <p className="status-text status-text-error" role="alert">
              {error}
            </p>
          )}

          {currentEvaluation && (
            <div className="interview-critique int-critique-enter">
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
                  {isLast ? "Finish & View Summary" : "Next Question →"}
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
