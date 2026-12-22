import { useState } from "react";
import { useWorkspaceContext } from "../context/WorkspaceContext";
import {
  evaluateInterviewAnswer,
  generateInterviewQuestions,
} from "../services/api";
import { InterviewLanding } from "./interview/InterviewLanding";
import "./interview/InterviewPrep.css";
import { InterviewRoom } from "./interview/InterviewRoom";
import { InterviewSummary } from "./interview/InterviewSummary";

const DEFAULT_INTERVIEW_STATE = {
  difficulty: "intermediate",
  questions: [],
  currentIndex: 0,
  showSummary: false,
  draftsByQuestionId: {},
  evaluationsByQuestionId: {},
  lastSessionSummary: null,
};

export function InterviewPrep({ repositoryId, extractedFiles, onSelectFile }) {
  const { state, activeSlice, updateRepositorySlice } = useWorkspaceContext();
  const sliceRepoId = state.activeRepositoryId || repositoryId;
  const interview = activeSlice?.interview || DEFAULT_INTERVIEW_STATE;
  const ingestResult = activeSlice?.ingestResult;

  const {
    difficulty,
    questions,
    currentIndex = 0,
    showSummary = false,
    draftsByQuestionId,
    evaluationsByQuestionId,
    lastSessionSummary = null,
  } = interview;

  const [generating, setGenerating] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState(null);

  const patchInterview = (patch) => {
    updateRepositorySlice(sliceRepoId, {
      interview: {
        ...interview,
        ...patch,
      },
    });
  };

  const fileMap = new Map(
    (extractedFiles || []).map((file) => [file.path, file])
  );

  const safeIndex =
    questions.length > 0 ? Math.min(currentIndex, questions.length - 1) : 0;
  const activeQuestion = questions[safeIndex] || null;
  const currentDraft = activeQuestion
    ? draftsByQuestionId[activeQuestion.id] || ""
    : "";
  const currentEvaluation = activeQuestion
    ? evaluationsByQuestionId[activeQuestion.id] || null
    : null;
  const isLastQuestion =
    questions.length > 0 && safeIndex === questions.length - 1;

  const answeredEvaluations = questions
    .map((q) => evaluationsByQuestionId[q.id])
    .filter(Boolean);
  const averageScore =
    answeredEvaluations.length > 0
      ? (
          answeredEvaluations.reduce((sum, item) => sum + item.score, 0) /
          answeredEvaluations.length
        ).toFixed(1)
      : null;

  const buildSessionSummary = () => {
    if (answeredEvaluations.length === 0) {
      return lastSessionSummary;
    }
    return {
      difficulty,
      averageScore,
      answeredCount: answeredEvaluations.length,
      totalCount: questions.length,
    };
  };

  const handleStartInterview = async () => {
    setGenerating(true);
    setError(null);
    const archivedSummary = buildSessionSummary();
    try {
      const res = await generateInterviewQuestions({
        repositoryId,
        difficulty,
      });
      patchInterview({
        questions: res.questions || [],
        currentIndex: 0,
        showSummary: false,
        draftsByQuestionId: {},
        evaluationsByQuestionId: {},
        lastSessionSummary: archivedSummary,
      });
    } catch (err) {
      setError(err.message || "Unable to generate interview questions.");
    } finally {
      setGenerating(false);
    }
  };

  const handleEvaluate = async (e) => {
    e.preventDefault();
    if (!activeQuestion || currentDraft.trim().length < 10 || evaluating) {
      return;
    }
    setEvaluating(true);
    setError(null);
    try {
      const res = await evaluateInterviewAnswer({
        repositoryId,
        questionId: activeQuestion.id,
        question: activeQuestion.question,
        focusFiles: activeQuestion.focus_files,
        difficulty: activeQuestion.difficulty,
        userAnswer: currentDraft.trim(),
      });
      patchInterview({
        evaluationsByQuestionId: {
          ...evaluationsByQuestionId,
          [activeQuestion.id]: res,
        },
      });
    } catch (err) {
      setError(err.message || "Failed to evaluate your answer.");
    } finally {
      setEvaluating(false);
    }
  };

  const handleNextOrFinish = () => {
    if (isLastQuestion) {
      patchInterview({
        showSummary: true,
        lastSessionSummary: buildSessionSummary(),
      });
    } else {
      patchInterview({ currentIndex: safeIndex + 1 });
    }
  };

  const handleExitToLobby = () => {
    patchInterview({
      questions: [],
      currentIndex: 0,
      showSummary: false,
      draftsByQuestionId: {},
      evaluationsByQuestionId: {},
      lastSessionSummary: buildSessionSummary(),
    });
  };

  const topLanguages = Object.entries(
    ingestResult?.normalized?.language_stats || {}
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([lang]) => lang);

  if (questions.length === 0) {
    return (
      <InterviewLanding
        repositoryName={ingestResult?.repository || repositoryId}
        branch={ingestResult?.branch || "main"}
        filesIncluded={ingestResult?.files_included ?? (extractedFiles || []).length}
        topLanguages={topLanguages}
        entryPointCount={ingestResult?.architecture?.entry_points?.length ?? 0}
        difficulty={difficulty}
        onSelectDifficulty={(nextDiff) => patchInterview({ difficulty: nextDiff })}
        lastSessionSummary={lastSessionSummary}
        generating={generating}
        error={error}
        onStartInterview={handleStartInterview}
      />
    );
  }

  if (showSummary) {
    return (
      <InterviewSummary
        questions={questions}
        evaluationsByQuestionId={evaluationsByQuestionId}
        averageScore={averageScore}
        answeredCount={answeredEvaluations.length}
        onReviewQuestion={(idx) =>
          patchInterview({ currentIndex: idx, showSummary: false })
        }
        onBackToLobby={handleExitToLobby}
        onRestartInterview={handleStartInterview}
      />
    );
  }

  return (
    <InterviewRoom
      questions={questions}
      currentIndex={safeIndex}
      activeQuestion={activeQuestion}
      currentDraft={currentDraft}
      currentEvaluation={currentEvaluation}
      evaluationsByQuestionId={evaluationsByQuestionId}
      fileMap={fileMap}
      evaluating={evaluating}
      error={error}
      onSelectStep={(idx) =>
        patchInterview({ currentIndex: idx, showSummary: false })
      }
      onChangeDraft={(value) =>
        patchInterview({
          draftsByQuestionId: {
            ...draftsByQuestionId,
            [activeQuestion.id]: value,
          },
        })
      }
      onSubmitAnswer={handleEvaluate}
      onSkipQuestion={handleNextOrFinish}
      onPreviousQuestion={() =>
        patchInterview({ currentIndex: Math.max(0, safeIndex - 1) })
      }
      onNextQuestion={handleNextOrFinish}
      onExitToLobby={handleExitToLobby}
      onOpenInExplorer={onSelectFile}
    />
  );
}
