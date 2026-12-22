import { useEffect, useState } from "react";
import {
  deleteSavedLearningPath,
  fetchSavedLearningPaths,
  generateLearningPath,
  loadSavedLearningPath,
  saveLearningPath,
  submitKnowledgeCheck,
} from "../services/api";
import { LearningMap } from "./learning/LearningMap";
import { LessonWorkspace } from "./learning/LessonWorkspace";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";
import { Card } from "./ui/Card";

const DIFFICULTIES = [
  { value: "beginner", label: "Beginner" },
  { value: "intermediate", label: "Intermediate" },
  { value: "advanced", label: "Advanced" },
];

export function LearningPath({ repositoryId, extractedFiles, onSelectFile }) {
  const [difficulty, setDifficulty] = useState("beginner");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [learningPath, setLearningPath] = useState(null);

  const [viewMode, setViewMode] = useState("map");
  const [selectedModuleId, setSelectedModuleId] = useState(null);
  const [activeLessonId, setActiveLessonId] = useState(null);
  const [lessonTab, setLessonTab] = useState("lesson");
  const [showConcepts, setShowConcepts] = useState(false);

  const [answers, setAnswers] = useState({});
  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState(null);
  const [checkError, setCheckError] = useState(null);

  const [savedPaths, setSavedPaths] = useState([]);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetchSavedLearningPaths(repositoryId)
      .then((list) => {
        if (!cancelled) {
          setSavedPaths(Array.isArray(list) ? list : []);
        }
      })
      .catch(() => {
        // Ignore initial saved-list fetch failure
      });
    return () => {
      cancelled = true;
    };
  }, [repositoryId]);

  const fileMap = new Map(
    (extractedFiles || []).map((file) => [file.path, file])
  );

  const initializePathView = (data) => {
    setLearningPath(data);
    const firstUnlocked =
      (data.unlocked_lesson_ids && data.unlocked_lesson_ids[0]) ||
      data.modules?.[0]?.lessons?.[0]?.id ||
      null;
    setActiveLessonId(firstUnlocked);
    const initialMod =
      (data.modules || []).find((m) =>
        (m.lessons || []).some((l) => l.id === firstUnlocked)
      ) || data.modules?.[0];
    setSelectedModuleId(initialMod?.id || null);
    setViewMode("map");
  };

  const handleGenerate = async (targetDifficulty = difficulty) => {
    setLoading(true);
    setError(null);
    setSaveMessage(null);
    setCheckResult(null);
    setCheckError(null);
    setAnswers({});
    setLessonTab("lesson");
    try {
      const data = await generateLearningPath({
        repositoryId,
        difficulty: targetDifficulty,
        forceRegenerate: true,
      });
      initializePathView(data);
    } catch (err) {
      setError(err.message || "Unable to generate learning path.");
    } finally {
      setLoading(false);
    }
  };

  const handleSavePath = async () => {
    if (!learningPath || saving) {
      return;
    }
    setSaving(true);
    setSaveMessage(null);
    setError(null);
    try {
      const summary = await saveLearningPath({
        repositoryId,
        difficulty,
      });
      setSavedPaths((prev) => [summary, ...prev]);
      setSaveMessage(`Saved "${summary.title}"`);
    } catch (err) {
      setError(err.message || "Failed to save learning path.");
    } finally {
      setSaving(false);
    }
  };

  const handleLoadSaved = async (savedId) => {
    setLoading(true);
    setError(null);
    setSaveMessage(null);
    setCheckResult(null);
    setCheckError(null);
    setAnswers({});
    setLessonTab("lesson");
    try {
      const data = await loadSavedLearningPath(savedId);
      setDifficulty(data.difficulty);
      initializePathView(data);
    } catch (err) {
      setError(err.message || "Failed to load saved learning path.");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSaved = async (savedId) => {
    try {
      await deleteSavedLearningPath(savedId);
      setSavedPaths((prev) => prev.filter((item) => item.id !== savedId));
    } catch (err) {
      setError(err.message || "Failed to delete saved learning path.");
    }
  };

  const handleDifficultyChange = (nextDifficulty) => {
    setDifficulty(nextDifficulty);
    setLearningPath(null);
    setSelectedModuleId(null);
    setActiveLessonId(null);
    setViewMode("map");
    setCheckResult(null);
    setAnswers({});
    setLessonTab("lesson");
  };

  const handleOpenModule = (moduleId, lessonId) => {
    setSelectedModuleId(moduleId);
    setActiveLessonId(lessonId);
    setViewMode("lesson");
    setLessonTab("lesson");
    setCheckResult(null);
    setCheckError(null);
    setAnswers({});
  };

  const handleSelectLesson = (lessonId) => {
    setActiveLessonId(lessonId);
    setLessonTab("lesson");
    setCheckResult(null);
    setCheckError(null);
    setAnswers({});
  };

  const unlockedSet = new Set(learningPath?.unlocked_lesson_ids || []);
  const completedSet = new Set(learningPath?.completed_lesson_ids || []);

  const totalLessons = (learningPath?.modules || []).reduce(
    (sum, mod) => sum + (mod.lessons?.length || 0),
    0
  );
  const completedCount = completedSet.size;
  const progressPct =
    totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;

  let activeModule = null;
  let activeLesson = null;
  if (learningPath && activeLessonId) {
    for (const mod of learningPath.modules || []) {
      const found = (mod.lessons || []).find((l) => l.id === activeLessonId);
      if (found) {
        activeModule = mod;
        activeLesson = found;
        break;
      }
    }
  }

  const handleSubmitCheck = async (e) => {
    e.preventDefault();
    if (!activeLesson || checking) {
      return;
    }
    setChecking(true);
    setCheckError(null);
    try {
      const res = await submitKnowledgeCheck({
        repositoryId,
        difficulty,
        lessonId: activeLesson.id,
        answers,
      });
      setCheckResult(res);
      setLearningPath((prev) =>
        prev
          ? {
              ...prev,
              unlocked_lesson_ids: res.unlocked_lesson_ids,
              completed_lesson_ids: res.completed_lesson_ids,
            }
          : prev
      );
    } catch (err) {
      setCheckError(err.message || "Failed to evaluate knowledge check.");
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="page-stack" aria-label="Intelligent Learning Path">
      <Card>
        <div className="card-header-row lp-top-bar">
          <div>
            <h3 className="card-heading">Interactive Learning Path</h3>
            <p className="card-subtitle">
              Branching curriculum map grounded in your repository&apos;s
              concepts and prerequisites.
            </p>
          </div>
          <div className="lp-controls">
            <select
              className="ui-select"
              aria-label="Difficulty level"
              value={difficulty}
              disabled={loading}
              onChange={(e) => handleDifficultyChange(e.target.value)}
            >
              {DIFFICULTIES.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
            <Button
              variant="primary"
              disabled={loading}
              onClick={() => handleGenerate(difficulty)}
            >
              {loading
                ? "Generating Path..."
                : learningPath
                  ? "Generate New Path"
                  : "Generate Learning Path"}
            </Button>
            {learningPath && (
              <Button
                variant="secondary"
                disabled={saving || loading}
                onClick={handleSavePath}
              >
                {saving ? "Saving..." : "Save Path"}
              </Button>
            )}
          </div>
        </div>

        {saveMessage && (
          <p className="lp-feedback-ok" role="status">
            {saveMessage}
          </p>
        )}

        {savedPaths.length > 0 && (
          <div className="lp-saved-bar">
            <span className="muted-meta">
              Saved Paths ({savedPaths.length}):
            </span>
            <div className="lp-saved-list">
              {savedPaths.map((sp) => (
                <div key={sp.id} className="lp-saved-chip">
                  <span className="lp-saved-title">{sp.title}</span>
                  <Badge variant="neutral">
                    {sp.completed_count}/{sp.lesson_count}
                  </Badge>
                  <button
                    type="button"
                    className="ide-icon-btn"
                    onClick={() => handleLoadSaved(sp.id)}
                  >
                    Load
                  </button>
                  <button
                    type="button"
                    className="ide-icon-btn"
                    aria-label={`Delete ${sp.title}`}
                    onClick={() => handleDeleteSaved(sp.id)}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {learningPath && (
          <div className="lp-progress-bar-row">
            <div className="lp-progress-meta">
              <span className="tabular-nums">
                Progress: <strong>{completedCount}</strong> / {totalLessons}{" "}
                lessons completed ({progressPct}%)
              </span>
              {learningPath.concepts && learningPath.concepts.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowConcepts((prev) => !prev)}
                >
                  {showConcepts
                    ? "Hide Concept Map"
                    : `Show Concept Map (${learningPath.concepts.length})`}
                </Button>
              )}
            </div>
            <div className="lp-progress-track" aria-hidden="true">
              <div
                className="lp-progress-fill"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {loading && (
          <p className="status-text">
            Extracting concepts, mapping prerequisites, and building lessons...
          </p>
        )}

        {error && (
          <p className="status-text status-text-error" role="alert">
            {error}
          </p>
        )}
      </Card>

      {learningPath && (
        <div className="page-stack">
          {showConcepts &&
            learningPath.concepts &&
            learningPath.concepts.length > 0 && (
              <Card>
                <h4 className="sub-heading">
                  Concept &amp; Prerequisite Progression
                </h4>
                <div className="lp-concept-track">
                  {learningPath.concepts.map((concept, idx) => (
                    <div key={concept.id} className="lp-concept-node">
                      <Badge variant="neutral">
                        {idx + 1}. {concept.category}
                      </Badge>
                      <strong>{concept.name}</strong>
                      {concept.prerequisites.length > 0 && (
                        <span className="muted-meta">
                          Requires: {concept.prerequisites.join(", ")}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </Card>
            )}

          {viewMode === "map" ? (
            <LearningMap
              modules={learningPath.modules}
              concepts={learningPath.concepts}
              unlockedSet={unlockedSet}
              completedSet={completedSet}
              activeLessonId={activeLessonId}
              selectedModuleId={selectedModuleId}
              onSelectModule={setSelectedModuleId}
              onOpenModule={handleOpenModule}
              fileMap={fileMap}
              onSelectFile={onSelectFile}
            />
          ) : (
            <LessonWorkspace
              module={activeModule}
              activeLesson={activeLesson}
              activeLessonId={activeLessonId}
              lessonTab={lessonTab}
              onSelectLessonTab={setLessonTab}
              onSelectLesson={handleSelectLesson}
              onBackToMap={() => setViewMode("map")}
              unlockedSet={unlockedSet}
              completedSet={completedSet}
              fileMap={fileMap}
              onSelectFile={onSelectFile}
              answers={answers}
              onChangeAnswer={(qId, oIdx) =>
                setAnswers((prev) => ({ ...prev, [qId]: oIdx }))
              }
              onSubmitCheck={handleSubmitCheck}
              checking={checking}
              checkResult={checkResult}
              checkError={checkError}
            />
          )}
        </div>
      )}
    </div>
  );
}
