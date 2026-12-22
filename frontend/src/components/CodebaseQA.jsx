import { useState } from "react";
import { motion } from "motion/react";
import { useWorkspaceContext } from "../context/WorkspaceContext";
import { slideUpVariants } from "../motion/presets";
import { askRepositoryQuestion } from "../services/api";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";
import { Card } from "./ui/Card";

const STARTER_QUESTIONS = [
  "What is the purpose of this application?",
  "How does authentication work?",
  "How does the frontend communicate with the backend?",
];

const DEFAULT_QA_STATE = { question: "", turns: [] };

export function CodebaseQA({ repositoryId, extractedFiles, onSelectFile }) {
  const { state, activeSlice, updateRepositorySlice } = useWorkspaceContext();
  const sliceRepoId = state.activeRepositoryId || repositoryId;
  const qa = activeSlice?.qa || DEFAULT_QA_STATE;
  const { question, turns } = qa;

  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState(null);

  const patchQA = (patch) => {
    updateRepositorySlice(sliceRepoId, {
      qa: {
        ...qa,
        ...patch,
      },
    });
  };

  const fileMap = new Map(
    (extractedFiles || []).map((file) => [file.path, file])
  );

  const submitQuestion = async (promptText) => {
    const trimmed = promptText.trim();
    if (trimmed.length < 3 || asking) {
      return;
    }

    setAsking(true);
    setAskError(null);
    try {
      const historyPayload = turns.map((t) => ({
        question: t.question,
        answer: t.answer,
      }));
      const result = await askRepositoryQuestion({
        repositoryId,
        question: trimmed,
        history: historyPayload,
      });
      patchQA({
        turns: [...turns, result],
        question: "",
      });
    } catch (err) {
      setAskError(err.message || "Unable to answer question.");
    } finally {
      setAsking(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    submitQuestion(question);
  };

  return (
    <Card aria-label="AI Codebase Understanding">
      <div className="card-header-row">
        <div>
          <h3 className="card-heading">AI Codebase Understanding</h3>
          <p className="card-subtitle">
            Ask questions grounded in your repository&apos;s files, imports, and
            architecture.
          </p>
        </div>
        <div className="qa-header-actions">
          {turns.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              disabled={asking}
              onClick={() => patchQA({ turns: [] })}
            >
              Clear Thread
            </Button>
          )}
          <Badge variant="accent">Evidence-Grounded</Badge>
        </div>
      </div>

      <div className="qa-starters">
        {STARTER_QUESTIONS.map((q) => (
          <Button
            key={q}
            variant="ghost"
            size="sm"
            disabled={asking}
            onClick={() => submitQuestion(q)}
          >
            {q}
          </Button>
        ))}
      </div>

      <form className="qa-form" onSubmit={handleSubmit}>
        <input
          type="text"
          className="ui-input qa-input"
          value={question}
          onChange={(e) => patchQA({ question: e.target.value })}
          placeholder="Ask about architecture, files, features, or dependencies..."
          aria-label="Ask a question about this repository"
          disabled={asking}
        />
        <Button
          type="submit"
          variant="primary"
          disabled={asking || question.trim().length < 3}
        >
          {asking ? "Analyzing..." : "Ask UNBOX"}
        </Button>
      </form>

      {asking && (
        <p className="status-text">
          Analyzing repository evidence and generating explanation...
        </p>
      )}

      {askError && (
        <p className="status-text status-text-error" role="alert">
          {askError}
        </p>
      )}

      {turns.length > 0 && (
        <div className="qa-thread">
          {turns.map((turn, idx) => (
            <motion.article
              key={idx}
              variants={slideUpVariants}
              initial="hidden"
              animate="visible"
              className="qa-turn"
            >
              <div className="qa-turn-header">
                <strong>Q: {turn.question}</strong>
                <Badge variant="neutral">Confidence: {turn.confidence}</Badge>
              </div>

              <p className="qa-answer">{turn.answer}</p>

              {turn.supporting_files && turn.supporting_files.length > 0 && (
                <div className="qa-refs">
                  <span className="muted-meta">Supporting files: </span>
                  {turn.supporting_files.map((path) => {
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

              {(turn.verified_facts?.length > 0 ||
                turn.inferences?.length > 0 ||
                turn.limitations?.length > 0) && (
                <div className="qa-meta-grid">
                  {turn.verified_facts && turn.verified_facts.length > 0 && (
                    <div className="qa-meta-block">
                      <strong>Verified Facts</strong>
                      <ul>
                        {turn.verified_facts.map((fact, i) => (
                          <li key={i}>{fact}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {turn.inferences && turn.inferences.length > 0 && (
                    <div className="qa-meta-block">
                      <strong>Reasonable Inferences</strong>
                      <ul>
                        {turn.inferences.map((inf, i) => (
                          <li key={i}>{inf}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {turn.limitations && turn.limitations.length > 0 && (
                    <div className="qa-meta-block">
                      <strong>Limitations</strong>
                      <ul>
                        {turn.limitations.map((lim, i) => (
                          <li key={i}>{lim}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </motion.article>
          ))}
        </div>
      )}
    </Card>
  );
}
