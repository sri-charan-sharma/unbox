import { useEffect, useRef, useState } from "react";
import { useWorkspaceContext } from "../context/WorkspaceContext";
import { PageTransition } from "../motion/MotionPrimitives";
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
  maxReachedIndex: 0,
  showSummary: false,
  draftsByQuestionId: {},
  evaluationsByQuestionId: {},
  lastSessionSummary: null,
};

function enterFullscreen() {
  try {
    if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  } catch {
    // Ignore fullscreen denial
  }
}

function exitFullscreen() {
  try {
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  } catch {
    // Ignore fullscreen exit failure
  }
}

export function InterviewPrep({ repositoryId, extractedFiles }) {
  const { state, activeSlice, updateRepositorySlice } = useWorkspaceContext();
  const sliceRepoId = state.activeRepositoryId || repositoryId;
  const interview = activeSlice?.interview || DEFAULT_INTERVIEW_STATE;
  const ingestResult = activeSlice?.ingestResult;

  const {
    difficulty,
    questions,
    currentIndex = 0,
    maxReachedIndex = 0,
    showSummary = false,
    draftsByQuestionId,
    evaluationsByQuestionId,
    lastSessionSummary = null,
  } = interview;

  const [generating, setGenerating] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState(null);
  const [tabSwitchCount, setTabSwitchCount] = useState(0);

  const roundTokenRef = useRef(0);
  const wasFullscreenRef = useRef(false);
  const ignoringFullscreenExitRef = useRef(false);
  const latestEvaluationsRef = useRef(evaluationsByQuestionId);
  const latestInterviewRef = useRef(interview);

  useEffect(() => {
    latestEvaluationsRef.current = evaluationsByQuestionId;
    latestInterviewRef.current = interview;
  }, [evaluationsByQuestionId, interview]);

  const isRoomActive = questions.length > 0 && !showSummary;

  useEffect(() => {
    if (!isRoomActive) {
      wasFullscreenRef.current = false;
      ignoringFullscreenExitRef.current = false;
      return;
    }

    const recordViolation = () => {
      setTabSwitchCount((c) => {
        const nextCount = c + 1;
        if (nextCount > 3) {
          roundTokenRef.current += 1;
          ignoringFullscreenExitRef.current = true;
          setEvaluating(false);
          setGenerating(false);
          exitFullscreen();
          setError(
            "Interview round terminated: focus violations (tab switches / fullscreen exits) exceeded the maximum limit of 3."
          );
          updateRepositorySlice(sliceRepoId, {
            interview: {
              ...latestInterviewRef.current,
              questions: [],
              currentIndex: 0,
              maxReachedIndex: 0,
              showSummary: false,
              draftsByQuestionId: {},
              evaluationsByQuestionId: {},
            },
          });
          return 0;
        }
        return nextCount;
      });
    };

    const handleVisibility = () => {
      if (document.hidden) {
        recordViolation();
      }
    };

    const handleFullscreenChange = () => {
      if (document.fullscreenElement) {
        wasFullscreenRef.current = true;
      } else if (wasFullscreenRef.current && !ignoringFullscreenExitRef.current) {
        wasFullscreenRef.current = false;
        recordViolation();
      }
    };

    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };

    document.addEventListener("visibilitychange", handleVisibility);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [isRoomActive, sliceRepoId, updateRepositorySlice]);

  const patchInterview = (patch, targetRepoId = sliceRepoId) => {
    updateRepositorySlice(targetRepoId, {
      interview: {
        ...latestInterviewRef.current,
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
    roundTokenRef.current += 1;
    const requestToken = roundTokenRef.current;
    const targetRepoId = sliceRepoId;
    setGenerating(true);
    setError(null);
    setTabSwitchCount(0);
    enterFullscreen();
    try {
      const res = await generateInterviewQuestions({
        repositoryId,
        difficulty,
      });
      if (roundTokenRef.current !== requestToken) {
        return;
      }
      patchInterview(
        {
          questions: res.questions || [],
          currentIndex: 0,
          maxReachedIndex: 0,
          showSummary: false,
          draftsByQuestionId: {},
          evaluationsByQuestionId: {},
        },
        targetRepoId
      );
    } catch (err) {
      if (roundTokenRef.current === requestToken) {
        setError(err.message || "Unable to generate interview questions.");
        exitFullscreen();
      }
    } finally {
      if (roundTokenRef.current === requestToken) {
        setGenerating(false);
      }
    }
  };

  const handleEvaluate = async (e) => {
    e.preventDefault();
    if (!activeQuestion || currentDraft.trim().length < 10 || evaluating) {
      return;
    }
    const requestRound = roundTokenRef.current;
    const targetRepoId = sliceRepoId;
    const targetQuestionId = activeQuestion.id;

    setEvaluating(true);
    setError(null);
    try {
      const res = await evaluateInterviewAnswer({
        repositoryId,
        questionId: targetQuestionId,
        question: activeQuestion.question,
        focusFiles: activeQuestion.focus_files,
        difficulty: activeQuestion.difficulty,
        userAnswer: currentDraft.trim(),
      });
      if (roundTokenRef.current !== requestRound) {
        return;
      }
      patchInterview(
        {
          evaluationsByQuestionId: {
            ...latestEvaluationsRef.current,
            [targetQuestionId]: res,
          },
        },
        targetRepoId
      );
    } catch (err) {
      if (roundTokenRef.current === requestRound) {
        setError(err.message || "Failed to evaluate your answer.");
      }
    } finally {
      if (roundTokenRef.current === requestRound) {
        setEvaluating(false);
      }
    }
  };

  const handleNextOrFinish = () => {
    if (isLastQuestion) {
      ignoringFullscreenExitRef.current = true;
      exitFullscreen();
      patchInterview({
        showSummary: true,
        lastSessionSummary: buildSessionSummary(),
      });
    } else {
      const nextIdx = safeIndex + 1;
      patchInterview({
        currentIndex: nextIdx,
        maxReachedIndex: Math.max(maxReachedIndex, nextIdx),
      });
    }
  };

  const handleExitToLobby = () => {
    roundTokenRef.current += 1;
    ignoringFullscreenExitRef.current = true;
    setEvaluating(false);
    setGenerating(false);
    setTabSwitchCount(0);
    exitFullscreen();
    patchInterview({
      questions: [],
      currentIndex: 0,
      maxReachedIndex: 0,
      showSummary: false,
      draftsByQuestionId: {},
      evaluationsByQuestionId: {},
    });
  };

  const topLanguages = Object.entries(
    ingestResult?.normalized?.language_stats || {}
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([lang]) => lang);

  const interviewStage =
    questions.length === 0 ? "landing" : showSummary ? "summary" : "room";

  return (
    <PageTransition transitionKey={interviewStage}>
      {interviewStage === "landing" && (
        <InterviewLanding
          repositoryName={ingestResult?.repository || repositoryId}
          branch={ingestResult?.branch || "main"}
          filesIncluded={
            ingestResult?.files_included ?? (extractedFiles || []).length
          }
          topLanguages={topLanguages}
          entryPointCount={ingestResult?.architecture?.entry_points?.length ?? 0}
          difficulty={difficulty}
          onSelectDifficulty={(nextDiff) =>
            patchInterview({ difficulty: nextDiff })
          }
          lastSessionSummary={lastSessionSummary}
          generating={generating}
          error={error}
          onStartInterview={handleStartInterview}
        />
      )}

      {interviewStage === "summary" && (
        <InterviewSummary
          difficulty={difficulty}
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
      )}

      {interviewStage === "room" && (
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
          tabSwitchCount={tabSwitchCount}
          onChangeDraft={(value) =>
            patchInterview({
              draftsByQuestionId: {
                ...draftsByQuestionId,
                [activeQuestion.id]: value,
              },
            })
          }
          onSubmitAnswer={handleEvaluate}
          onNextQuestion={handleNextOrFinish}
          onExitToLobby={handleExitToLobby}
        />
      )}
    </PageTransition>
  );
}
