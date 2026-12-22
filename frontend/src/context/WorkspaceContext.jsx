import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
} from "react";
import {
  WORKSPACE_ACTIONS,
  createInitialWorkspaceState,
  workspaceReducer,
} from "./workspaceReducer";

const WorkspaceContext = createContext(null);

export function WorkspaceProvider({ userId = null, children }) {
  const [state, dispatch] = useReducer(
    workspaceReducer,
    userId,
    createInitialWorkspaceState
  );

  useEffect(() => {
    dispatch({ type: WORKSPACE_ACTIONS.SYNC_USER, payload: userId });
  }, [userId]);

  const setActiveView = useCallback((view) => {
    dispatch({ type: WORKSPACE_ACTIONS.SET_ACTIVE_VIEW, payload: view });
  }, []);

  const activateRepository = useCallback((repositoryId) => {
    dispatch({
      type: WORKSPACE_ACTIONS.ACTIVATE_REPOSITORY,
      payload: repositoryId,
    });
  }, []);

  const updateRepositorySlice = useCallback((repositoryId, patch) => {
    dispatch({
      type: WORKSPACE_ACTIONS.UPDATE_REPOSITORY_SLICE,
      payload: { repositoryId, patch },
    });
  }, []);

  const resetRepository = useCallback((repositoryId) => {
    dispatch({
      type: WORKSPACE_ACTIONS.RESET_REPOSITORY,
      payload: repositoryId,
    });
  }, []);

  const resetAllWorkspaces = useCallback(() => {
    dispatch({ type: WORKSPACE_ACTIONS.RESET_ALL });
  }, []);

  const activeSlice = state.activeRepositoryId
    ? state.repositoriesById[state.activeRepositoryId] || null
    : null;

  const value = useMemo(
    () => ({
      state,
      activeSlice,
      setActiveView,
      activateRepository,
      updateRepositorySlice,
      resetRepository,
      resetAllWorkspaces,
    }),
    [
      state,
      activeSlice,
      setActiveView,
      activateRepository,
      updateRepositorySlice,
      resetRepository,
      resetAllWorkspaces,
    ]
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

// oxlint-disable-next-line react/only-export-components
export function useWorkspaceContext() {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error(
      "useWorkspaceContext must be used within a WorkspaceProvider."
    );
  }
  return context;
}
