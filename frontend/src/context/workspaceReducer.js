export const WORKSPACE_ACTIONS = {
  SYNC_USER: "SYNC_USER",
  SET_ACTIVE_VIEW: "SET_ACTIVE_VIEW",
  ACTIVATE_REPOSITORY: "ACTIVATE_REPOSITORY",
  UPDATE_REPOSITORY_SLICE: "UPDATE_REPOSITORY_SLICE",
  RESET_REPOSITORY: "RESET_REPOSITORY",
  RESET_ALL: "RESET_ALL",
};

export function createEmptyRepositorySlice(repositoryId) {
  return {
    repositoryId,
    ingestResult: null,
    ingesting: false,
    ingestError: null,
    inventoryTab: "files",
    selectedFile: null,
    explorer: {
      selectedDir: "",
      dirQuery: "",
      expandedDirs: null,
      fileQuery: "",
      activeCategory: "all",
      depQuery: "",
    },
    qa: {
      question: "",
      turns: [],
    },
    learning: {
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
    },
    interview: {
      difficulty: "intermediate",
      questions: [],
      currentIndex: 0,
      maxReachedIndex: 0,
      showSummary: false,
      draftsByQuestionId: {},
      evaluationsByQuestionId: {},
      lastSessionSummary: null,
    },
  };
}

export function createInitialWorkspaceState(userId = null) {
  return {
    userId,
    activeView: "repositories",
    activeRepositoryId: null,
    repositoriesById: {},
  };
}

export function workspaceReducer(state, action) {
  switch (action.type) {
    case WORKSPACE_ACTIONS.SYNC_USER: {
      const nextUserId = action.payload ?? null;
      if (state.userId === nextUserId) {
        return state;
      }
      return createInitialWorkspaceState(nextUserId);
    }

    case WORKSPACE_ACTIONS.SET_ACTIVE_VIEW: {
      return {
        ...state,
        activeView: action.payload || "repositories",
      };
    }

    case WORKSPACE_ACTIONS.ACTIVATE_REPOSITORY: {
      const repositoryId = action.payload;
      if (!repositoryId) {
        return {
          ...state,
          activeRepositoryId: null,
        };
      }
      const existingSlice =
        state.repositoriesById[repositoryId] ||
        createEmptyRepositorySlice(repositoryId);
      return {
        ...state,
        activeRepositoryId: repositoryId,
        repositoriesById: {
          ...state.repositoriesById,
          [repositoryId]: existingSlice,
        },
      };
    }

    case WORKSPACE_ACTIONS.UPDATE_REPOSITORY_SLICE: {
      const { repositoryId, patch } = action.payload || {};
      if (!repositoryId || !patch) {
        return state;
      }
      const currentSlice =
        state.repositoriesById[repositoryId] ||
        createEmptyRepositorySlice(repositoryId);
      return {
        ...state,
        repositoriesById: {
          ...state.repositoriesById,
          [repositoryId]: {
            ...currentSlice,
            ...patch,
          },
        },
      };
    }

    case WORKSPACE_ACTIONS.RESET_REPOSITORY: {
      const repositoryId = action.payload;
      if (!repositoryId || !state.repositoriesById[repositoryId]) {
        return state;
      }
      const nextRepos = { ...state.repositoriesById };
      delete nextRepos[repositoryId];
      const clearingActive = state.activeRepositoryId === repositoryId;
      return {
        ...state,
        activeRepositoryId: clearingActive ? null : state.activeRepositoryId,
        activeView: clearingActive ? "repositories" : state.activeView,
        repositoriesById: nextRepos,
      };
    }

    case WORKSPACE_ACTIONS.RESET_ALL: {
      return createInitialWorkspaceState(state.userId);
    }

    default:
      return state;
  }
}
