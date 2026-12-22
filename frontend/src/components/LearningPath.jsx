import { useEffect, useState } from "react";
import { useWorkspaceContext } from "../context/WorkspaceContext";
import { CollapsibleSection, PageTransition } from "../motion/MotionPrimitives";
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

const DEFAULT_LEARNING_STATE = {
  difficulty: "beginner",
  learningPath: null,
  viewMode: "map",
  selectedModuleId: null,
  activeLessonId: null,
  lessonTab: "lesson",
  showConcepts: false,
  answers: {},
  checkResult: null,
  savedPaths: [],
  savedPathsLoaded: false,
  saveMessage: null,
};

export function LearningPath({ repositoryId, extractedFiles, onSelectFile }) {
  const { state, activeSlice, updateRepositorySlice } = useWorkspaceContext();
  const sliceRepoId = state.activeRepositoryId || repositoryId;
  const learning = activeSlice?.learning || DEFAULT_LEARNING_STATE;

  const {
    difficulty,
    learningPath,
    viewMode,
    selectedModuleId,
    activeLessonId,
    lessonTab,
    showConcepts,
    answers,
    checkResult,
    savedPaths,
    savedPathsLoaded,
    saveMessage,
  } = learning;

  const patchLearning = (patch) => {
    updateRepositorySlice(sliceRepoId, {
      learning: {
        ...learning,
        ...patch,
      },
    });
  };

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (savedPathsLoaded) {
      return;
    }
    let cancelled = false;
    fetchSavedLearningPaths(repositoryId)
      .then((list) => {
        if (!cancelled) {
          updateRepositorySlice(sliceRepoId, {
            learning: {
              ...learning,
              savedPaths: Array.isArray(list) ? list : [],
              savedPathsLoaded: true,
            },
          });
        }
      })
      .catch(() => {
        // Ignore initial saved-list fetch failure
      });
    return () => {
      cancelled = true;
    };
  }, [repositoryId, sliceRepoId, savedPathsLoaded, learning, updateRepositorySlice]);

  const fileMap = new Map(
    (extractedFiles || []).map((file) => [file.path, file])
  );

  const buildInitializedPatch = (data) => {
    const firstUnlocked =
      (data.unlocked_lesson_ids && data.unlocked_lesson_ids[0]) ||
      data.modules?.[0]?.lessons?.[0]?.id ||
      null;
    const initialMod =
      (data.modules || []).find((m) =>
        (m.lessons || []).some((l) => l.id === firstUnlocked)
      ) || data.modules?.[0];
    return {
      learningPath: data,
      activeLessonId: firstUnlocked,
      selectedModuleId: initialMod?.id || null,
      viewMode: "map",
      lessonTab: "lesson",
      checkResult: null,
      answers: {},
    };
  };

  const handleGenerate = async (targetDifficulty = difficulty) => {
    setLoading(true);
    setError(null);
    setCheckError(null);
    patchLearning({ saveMessage: null });
    try {
      const data = await generateLearningPath({
        repositoryId,
        difficulty: targetDifficulty,
        forceRegenerate: true,
      });
      patchLearning({
        ...buildInitializedPatch(data),
        difficulty: targetDifficulty,
        saveMessage: null,
      });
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
    setError(null);
    try {
      const summary = await saveLearningPath({
        repositoryId,
        difficulty,
      });
      patchLearning({
        savedPaths: [summary, ...savedPaths],
        saveMessage: `Saved "${summary.title}"`,
      });
    } catch (err) {
      setError(err.message || "Failed to save learning path.");
    } finally {
      setSaving(false);
    }
  };

  const handleLoadSaved = async (savedId) => {
    setLoading(true);
    setError(null);
    setCheckError(null);
    try {
      const data = await loadSavedLearningPath(savedId);
      patchLearning({
        ...buildInitializedPatch(data),
        difficulty: data.difficulty,
        saveMessage: null,
      });
    } catch (err) {
      setError(err.message || "Failed to load saved learning path.");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSaved = async (savedId) => {
    try {
      await deleteSavedLearningPath(savedId);
      patchLearning({
        savedPaths: savedPaths.filter((item) => item.id !== savedId),
      });
    } catch (err) {
      setError(err.message || "Failed to delete saved learning path.");
    }
  };

  const handleDifficultyChange = (nextDifficulty) => {
    patchLearning({
      difficulty: nextDifficulty,
      learningPath: null,
      selectedModuleId: null,
      activeLessonId: null,
      viewMode: "map",
      checkResult: null,
      answers: {},
      lessonTab: "lesson",
    });
  };

  const handleOpenModule = (moduleId, lessonId) => {
    setCheckError(null);
    patchLearning({
      selectedModuleId: moduleId,
      activeLessonId: lessonId,
      viewMode: "lesson",
      lessonTab: "lesson",
      checkResult: null,
      answers: {},
    });
  };

  const handleSelectLesson = (lessonId) => {
    setCheckError(null);
    patchLearning({
      activeLessonId: lessonId,
      lessonTab: "lesson",
      checkResult: null,
      answers: {},
    });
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
      patchLearning({
        checkResult: res,
        learningPath: learningPath
          ? {
              ...learningPath,
              unlocked_lesson_ids: res.unlocked_lesson_ids,
              completed_lesson_ids: res.completed_lesson_ids,
            }
          : learningPath,
      });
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
                  onClick={() => patchLearning({ showConcepts: !showConcepts })}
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
          <CollapsibleSection
            isOpen={Boolean(
              showConcepts &&
                learningPath.concepts &&
                learningPath.concepts.length > 0
            )}
          >
            <Card>
              <h4 className="sub-heading">
                Concept &amp; Prerequisite Progression
              </h4>
              <div className="lp-concept-track">
                {(learningPath.concepts || []).map((concept, idx) => (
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
          </CollapsibleSection>

          <PageTransition transitionKey={viewMode}>
            {viewMode === "map" ? (
              <LearningMap
                modules={learningPath.modules}
                concepts={learningPath.concepts}
                unlockedSet={unlockedSet}
                completedSet={completedSet}
                activeLessonId={activeLessonId}
                selectedModuleId={selectedModuleId}
                onSelectModule={(modId) =>
                  patchLearning({ selectedModuleId: modId })
                }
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
                onSelectLessonTab={(tab) => patchLearning({ lessonTab: tab })}
                onSelectLesson={handleSelectLesson}
                onBackToMap={() => patchLearning({ viewMode: "map" })}
                unlockedSet={unlockedSet}
                completedSet={completedSet}
                fileMap={fileMap}
                onSelectFile={onSelectFile}
                answers={answers}
                onChangeAnswer={(qId, oIdx) =>
                  patchLearning({ answers: { ...answers, [qId]: oIdx } })
                }
                onSubmitCheck={handleSubmitCheck}
                checking={checking}
                checkResult={checkResult}
                checkError={checkError}
              />
            )}
          </PageTransition>
        </div>
      )}
    </div>
  );
}
