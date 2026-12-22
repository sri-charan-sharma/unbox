const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000"
).replace(/\/$/, "");

export async function fetchBackendHealth() {
  const response = await fetch(`${API_BASE_URL}/health`, {
    credentials: "include",
  });
  if (!response.ok) {
    throw new Error("Health check failed");
  }
  return response.json();
}

export async function fetchAuthStatus() {
  const response = await fetch(`${API_BASE_URL}/auth/me`, {
    credentials: "include",
  });
  if (!response.ok) {
    throw new Error("Failed to check authentication status");
  }
  return response.json();
}

export function getGitHubLoginUrl() {
  return `${API_BASE_URL}/auth/github/login`;
}

export async function logoutFromGitHub() {
  const response = await fetch(`${API_BASE_URL}/auth/logout`, {
    method: "POST",
    credentials: "include",
  });
  if (!response.ok) {
    throw new Error("Failed to log out");
  }
  return response.json();
}

export async function fetchRepositories({ page = 1, perPage = 20 } = {}) {
  const params = new URLSearchParams({
    page: String(page),
    per_page: String(perPage),
  });
  const response = await fetch(
    `${API_BASE_URL}/api/github/repos?${params.toString()}`,
    {
      credentials: "include",
    }
  );
  if (!response.ok) {
    let message = "Failed to load repositories.";
    try {
      const data = await response.json();
      if (data.detail) {
        message = data.detail;
      }
    } catch {
      // Ignore JSON parse failure and use fallback message.
    }
    throw new Error(message);
  }
  return response.json();
}

export async function fetchIngestedRepositories() {
  const response = await fetch(`${API_BASE_URL}/api/repos/ingested`, {
    credentials: "include",
  });
  if (!response.ok) {
    throw new Error("Failed to load ingested repositories.");
  }
  return response.json();
}

export async function ingestRepository({ owner, name, defaultBranch }) {
  const response = await fetch(`${API_BASE_URL}/api/repos/ingest`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      owner,
      name,
      default_branch: defaultBranch || "main",
    }),
  });
  if (!response.ok) {
    let message = "Failed to ingest repository.";
    try {
      const data = await response.json();
      if (data.detail) {
        message = data.detail;
      }
    } catch {
      // Ignore JSON parse failure and use fallback message.
    }
    throw new Error(message);
  }
  return response.json();
}

export async function askRepositoryQuestion({
  repositoryId,
  question,
  focusFiles = [],
  history = [],
}) {
  const response = await fetch(`${API_BASE_URL}/api/repos/ask`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      repository_id: repositoryId,
      question,
      focus_files: focusFiles,
      history,
    }),
  });
  if (!response.ok) {
    let message = "Failed to get AI explanation.";
    try {
      const data = await response.json();
      if (data.detail) {
        message = data.detail;
      }
    } catch {
      // Ignore JSON parse failure and use fallback message.
    }
    throw new Error(message);
  }
  return response.json();
}

export async function generateLearningPath({
  repositoryId,
  difficulty = "beginner",
  forceRegenerate = true,
}) {
  const response = await fetch(`${API_BASE_URL}/api/learning/generate`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      repository_id: repositoryId,
      difficulty,
      force_regenerate: forceRegenerate,
    }),
  });
  if (!response.ok) {
    let message = "Failed to generate learning path.";
    try {
      const data = await response.json();
      if (data.detail) {
        message = data.detail;
      }
    } catch {
      // Ignore JSON parse failure and use fallback message.
    }
    throw new Error(message);
  }
  return response.json();
}

export async function saveLearningPath({
  repositoryId,
  difficulty = "beginner",
  title = null,
}) {
  const response = await fetch(`${API_BASE_URL}/api/learning/save`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      repository_id: repositoryId,
      difficulty,
      title,
    }),
  });
  if (!response.ok) {
    let message = "Failed to save learning path.";
    try {
      const data = await response.json();
      if (data.detail) {
        message = data.detail;
      }
    } catch {
      // Ignore JSON parse failure.
    }
    throw new Error(message);
  }
  return response.json();
}

export async function fetchSavedLearningPaths(repositoryId) {
  const params = new URLSearchParams();
  if (repositoryId) {
    params.set("repository_id", repositoryId);
  }
  const response = await fetch(
    `${API_BASE_URL}/api/learning/saved?${params.toString()}`,
    { credentials: "include" }
  );
  if (!response.ok) {
    throw new Error("Failed to load saved learning paths.");
  }
  return response.json();
}

export async function loadSavedLearningPath(savedId) {
  const response = await fetch(
    `${API_BASE_URL}/api/learning/saved/${encodeURIComponent(savedId)}/load`,
    {
      method: "POST",
      credentials: "include",
    }
  );
  if (!response.ok) {
    throw new Error("Failed to load saved learning path.");
  }
  return response.json();
}

export async function deleteSavedLearningPath(savedId) {
  const response = await fetch(
    `${API_BASE_URL}/api/learning/saved/${encodeURIComponent(savedId)}`,
    {
      method: "DELETE",
      credentials: "include",
    }
  );
  if (!response.ok) {
    throw new Error("Failed to delete saved learning path.");
  }
  return response.json();
}

export async function generateInterviewQuestions({
  repositoryId,
  difficulty = "intermediate",
}) {
  const response = await fetch(`${API_BASE_URL}/api/interview/generate`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      repository_id: repositoryId,
      difficulty,
    }),
  });
  if (!response.ok) {
    let message = "Failed to generate interview questions.";
    try {
      const data = await response.json();
      if (data.detail) {
        message = data.detail;
      }
    } catch {
      // Ignore JSON parse failure.
    }
    throw new Error(message);
  }
  return response.json();
}

export async function evaluateInterviewAnswer({
  repositoryId,
  questionId,
  question,
  focusFiles = [],
  difficulty = "intermediate",
  userAnswer,
}) {
  const response = await fetch(`${API_BASE_URL}/api/interview/evaluate`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      repository_id: repositoryId,
      question_id: questionId,
      question,
      focus_files: focusFiles,
      difficulty,
      user_answer: userAnswer,
    }),
  });
  if (!response.ok) {
    let message = "Failed to evaluate your answer.";
    try {
      const data = await response.json();
      if (data.detail) {
        message = data.detail;
      }
    } catch {
      // Ignore JSON parse failure.
    }
    throw new Error(message);
  }
  return response.json();
}

export async function submitKnowledgeCheck({
  repositoryId,
  difficulty = "beginner",
  lessonId,
  answers,
}) {
  const response = await fetch(`${API_BASE_URL}/api/learning/check`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      repository_id: repositoryId,
      difficulty,
      lesson_id: lessonId,
      answers,
    }),
  });
  if (!response.ok) {
    let message = "Failed to evaluate knowledge check.";
    try {
      const data = await response.json();
      if (data.detail) {
        message = data.detail;
      }
    } catch {
      // Ignore JSON parse failure and use fallback message.
    }
    throw new Error(message);
  }
  return response.json();
}
