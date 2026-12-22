import { useCallback } from "react";
import { useWorkspaceContext } from "../context/WorkspaceContext";
import { ingestRepository } from "../services/api";

function getRepoKey(repo) {
  if (!repo) {
    return null;
  }
  const fullName = repo.full_name || `${repo.owner || ""}/${repo.name || ""}`;
  const branch = repo.default_branch || "main";
  return fullName ? `${fullName}@${branch}` : null;
}

export function useWorkspace() {
  const {
    state,
    activeSlice,
    setActiveView,
    activateRepository,
    updateRepositorySlice,
    resetRepository,
    resetAllWorkspaces,
  } = useWorkspaceContext();

  const activeRepositoryId = state.activeRepositoryId;

  const setInventoryTab = useCallback(
    (tab) => {
      if (!activeRepositoryId) {
        return;
      }
      updateRepositorySlice(activeRepositoryId, { inventoryTab: tab });
    },
    [activeRepositoryId, updateRepositorySlice]
  );

  const setSelectedFile = useCallback(
    (file) => {
      if (!activeRepositoryId) {
        return;
      }
      updateRepositorySlice(activeRepositoryId, { selectedFile: file });
    },
    [activeRepositoryId, updateRepositorySlice]
  );

  const resetWorkspace = useCallback(() => {
    resetAllWorkspaces();
  }, [resetAllWorkspaces]);

  const ingestSelectedRepo = useCallback(
    async (repo) => {
      if (!repo) {
        return;
      }
      const [ownerFromFullName, nameFromFullName] = (
        repo.full_name || ""
      ).split("/");
      const owner = ownerFromFullName;
      const name = repo.name || nameFromFullName;
      const branch = repo.default_branch || "main";
      if (!owner || !name) {
        const fallbackKey = getRepoKey(repo) || "__error__";
        activateRepository(fallbackKey);
        updateRepositorySlice(fallbackKey, {
          ingestError: "Selected repository is missing owner or name.",
        });
        return;
      }

      const repoKey = `${owner}/${name}@${branch}`;
      activateRepository(repoKey);
      updateRepositorySlice(repoKey, {
        ingesting: true,
        ingestError: null,
      });

      try {
        const result = await ingestRepository({
          owner,
          name,
          defaultBranch: branch,
        });
        const firstFile =
          result.extracted_files && result.extracted_files.length > 0
            ? result.extracted_files[0]
            : null;
        updateRepositorySlice(repoKey, {
          ingesting: false,
          ingestError: null,
          ingestResult: result,
          selectedFile: firstFile,
          inventoryTab: "files",
        });
        setActiveView("inventory");
      } catch (err) {
        updateRepositorySlice(repoKey, {
          ingesting: false,
          ingestError: err.message || "Repository ingestion failed.",
        });
      }
    },
    [activateRepository, updateRepositorySlice, setActiveView]
  );

  const openFilePreview = useCallback(
    (file) => {
      if (activeRepositoryId) {
        updateRepositorySlice(activeRepositoryId, {
          selectedFile: file,
          inventoryTab: "files",
        });
      }
      setActiveView("inventory");
    },
    [activeRepositoryId, updateRepositorySlice, setActiveView]
  );

  return {
    activeView: state.activeView,
    setActiveView,
    activeRepositoryId,
    inventoryTab: activeSlice?.inventoryTab || "files",
    setInventoryTab,
    ingesting: Boolean(activeSlice?.ingesting),
    ingestError: activeSlice?.ingestError || null,
    ingestResult: activeSlice?.ingestResult || null,
    selectedFile: activeSlice?.selectedFile || null,
    setSelectedFile,
    openFilePreview,
    ingestSelectedRepo,
    activateRepository,
    resetRepository,
    resetWorkspace,
  };
}
