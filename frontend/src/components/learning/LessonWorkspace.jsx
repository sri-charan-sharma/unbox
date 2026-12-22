import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { CodeBlock } from "../ui/CodeBlock";

export function LessonWorkspace({
  module,
  activeLesson,
  activeLessonId,
  lessonTab,
  onSelectLessonTab,
  onSelectLesson,
  onBackToMap,
  unlockedSet,
  completedSet,
  fileMap,
  onSelectFile,
  answers,
  onChangeAnswer,
  onSubmitCheck,
  checking,
  checkResult,
  checkError,
}) {
  if (!module || !activeLesson) {
    return (
      <Card className="status-banner">
        <p>No unlocked lesson selected.</p>
        <Button variant="secondary" size="sm" onClick={onBackToMap}>
          Back to Learning Map
        </Button>
      </Card>
    );
  }

  return (
    <div className="page-stack">
      <div className="lp-workspace-bar">
        <div className="lp-workspace-crumb">
          <Button variant="secondary" size="sm" onClick={onBackToMap}>
            ← Back to Learning Map
          </Button>
          <div>
            <span className="muted-meta">Module</span>
            <strong className="lp-workspace-mod-title">{module.title}</strong>
          </div>
        </div>

        <div className="lp-lesson-switcher">
          {(module.lessons || []).map((lesson, idx) => {
            const isUnlocked = unlockedSet.has(lesson.id);
            const isCompleted = completedSet.has(lesson.id);
            const isActive = lesson.id === activeLessonId;
            return (
              <Button
                key={lesson.id}
                variant={isActive ? "primary" : "ghost"}
                size="sm"
                disabled={!isUnlocked}
                onClick={() => onSelectLesson(lesson.id)}
              >
                {idx + 1}. {lesson.title}
                {isCompleted ? " ✓" : ""}
              </Button>
            );
          })}
        </div>
      </div>

      <Card className="lp-lesson-viewer" aria-label="Lesson Content">
        <div className="card-header-row">
          <h3 className="card-heading">{activeLesson.title}</h3>
          <Badge
            variant={completedSet.has(activeLesson.id) ? "success" : "accent"}
          >
            {completedSet.has(activeLesson.id)
              ? "Completed"
              : "Pass Check to Unlock Next"}
          </Badge>
        </div>

        <div
          className="inner-tabs lp-lesson-tabs"
          role="tablist"
          aria-label="Lesson sections"
        >
          <button
            type="button"
            role="tab"
            aria-selected={lessonTab === "lesson"}
            className={`inner-tab${
              lessonTab === "lesson" ? " inner-tab-active" : ""
            }`}
            onClick={() => onSelectLessonTab("lesson")}
          >
            Lesson Material
          </button>
          {activeLesson.knowledge_check.length > 0 && (
            <button
              type="button"
              role="tab"
              aria-selected={lessonTab === "check"}
              className={`inner-tab${
                lessonTab === "check" ? " inner-tab-active" : ""
              }`}
              onClick={() => onSelectLessonTab("check")}
            >
              Knowledge Check ({activeLesson.knowledge_check.length})
            </button>
          )}
        </div>

        {lessonTab === "lesson" && (
          <div className="lp-lesson-body">
            <div className="lp-section">
              <h5>1. Concept Introduction</h5>
              <p>{activeLesson.concept_introduction}</p>
            </div>

            <div className="lp-section">
              <h5>2. Software Engineering Principle</h5>
              <p>{activeLesson.general_explanation}</p>
            </div>

            <div className="lp-section">
              <h5>3. Application in This Repository</h5>
              <p>{activeLesson.repository_application}</p>
            </div>

            {activeLesson.code_examples.length > 0 && (
              <div className="lp-section">
                <h5>4. Repository Code Examples</h5>
                <div className="page-stack">
                  {activeLesson.code_examples.map((ex, i) => (
                    <CodeBlock
                      key={i}
                      title={ex.file}
                      meta={ex.note}
                      code={ex.snippet}
                    />
                  ))}
                </div>
              </div>
            )}

            <div className="lp-section">
              <h5>5. Why This Implementation Works</h5>
              <p>{activeLesson.why_it_works}</p>
            </div>

            {activeLesson.referenced_files.length > 0 && (
              <div className="qa-refs">
                <span className="muted-meta">Referenced files: </span>
                {activeLesson.referenced_files.map((path) => {
                  const matched = fileMap.get(path);
                  return matched && onSelectFile ? (
                    <button
                      key={path}
                      type="button"
                      className="file-chip"
                      onClick={() => onSelectFile(matched)}
                    >
                      {path}
                    </button>
                  ) : (
                    <span key={path} className="file-chip">
                      {path}
                    </span>
                  );
                })}
              </div>
            )}

            {activeLesson.knowledge_check.length > 0 && (
              <div className="lp-next-cta">
                <Button
                  variant="primary"
                  onClick={() => onSelectLessonTab("check")}
                >
                  Continue to Knowledge Check (
                  {activeLesson.knowledge_check.length} Questions)
                </Button>
              </div>
            )}
          </div>
        )}

        {lessonTab === "check" && activeLesson.knowledge_check.length > 0 && (
          <form className="lp-check-form" onSubmit={onSubmitCheck}>
            {activeLesson.knowledge_check.map((q, qIdx) => {
              const qRes = checkResult?.results?.find(
                (r) => r.question_id === q.id
              );
              return (
                <div key={q.id} className="lp-question">
                  <div className="lp-question-header">
                    <strong>
                      Q{qIdx + 1}. {q.prompt}
                    </strong>
                    <Badge variant="neutral">{q.question_type}</Badge>
                  </div>
                  {q.code_snippet && <CodeBlock code={q.code_snippet} />}
                  <div className="lp-options">
                    {q.options.map((opt, oIdx) => {
                      const isChecked = answers[q.id] === oIdx;
                      return (
                        <label
                          key={oIdx}
                          className={`lp-option${
                            isChecked ? " lp-option-selected" : ""
                          }`}
                        >
                          <input
                            type="radio"
                            name={`q_${q.id}`}
                            checked={isChecked}
                            onChange={() => onChangeAnswer(q.id, oIdx)}
                          />
                          <span>{opt}</span>
                        </label>
                      );
                    })}
                  </div>
                  {qRes && (
                    <p
                      className={
                        qRes.correct
                          ? "lp-feedback-ok"
                          : "status-text status-text-error"
                      }
                    >
                      {qRes.correct ? "Correct: " : "Incorrect: "}
                      {qRes.explanation}
                    </p>
                  )}
                </div>
              );
            })}

            {checkError && (
              <p className="status-text status-text-error" role="alert">
                {checkError}
              </p>
            )}

            <div className="lp-check-actions">
              <Button type="submit" variant="primary" disabled={checking}>
                {checking ? "Checking..." : "Submit Knowledge Check"}
              </Button>
              {checkResult && (
                <>
                  <span role="status" className="tabular-nums">
                    Score: {checkResult.score}/{checkResult.total} —{" "}
                    {checkResult.passed
                      ? "Passed! Next lesson unlocked."
                      : "Review explanations and try again."}
                  </span>
                  {checkResult.passed && (
                    <Button variant="secondary" size="sm" onClick={onBackToMap}>
                      Return to Map
                    </Button>
                  )}
                </>
              )}
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}
