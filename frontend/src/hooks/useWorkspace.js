import { useCallback, useState } from "react";
import { ingestRepository } from "../services/api";

export function useWorkspace() {
  const [activeView, setActiveView] = useState("repositories");
  const [inventoryTab, setInventoryTab] = useState("files");
  const [ingesting, setIngesting] = useState(false);
  const [ingestError, setIngestError] = useState(null);
  const [ingestResult, setIngestResult] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);

  const resetWorkspace = useCallback(() => {
    setIngesting(false);
    setIngestError(null);
    setIngestResult(null);
    setSelectedFile(null);
    setInventoryTab("files");
    setActiveView("repositories");
  }, []);

  const ingestSelectedRepo = useCallback(async (repo) => {
    if (!repo) {
      return;
    }
    const [ownerFromFullName, nameFromFullName] = (
      repo.full_name || ""
    ).split("/");
    const owner = ownerFromFullName;
    const name = repo.name || nameFromFullName;
    if (!owner || !name) {
      setIngestError("Selected repository is missing owner or name.");
      return;
    }

    setIngesting(true);
    setIngestError(null);
    setIngestResult(null);
    setSelectedFile(null);
    try {
      const result = await ingestRepository({
        owner,
        name,
        defaultBranch: repo.default_branch || "main",
      });
      setIngestResult(result);
      if (result.extracted_files && result.extracted_files.length > 0) {
        setSelectedFile(result.extracted_files[0]);
      }
      setInventoryTab("files");
      setActiveView("inventory");
    } catch (err) {
      setIngestError(err.message || "Repository ingestion failed.");
    } finally {
      setIngesting(false);
    }
  }, []);

  const openFilePreview = useCallback((file) => {
    setSelectedFile(file);
    setInventoryTab("files");
    setActiveView("inventory");
  }, []);

  return {
    activeView,
    setActiveView,
    inventoryTab,
    setInventoryTab,
    ingesting,
    ingestError,
    ingestResult,
    selectedFile,
    setSelectedFile,
    openFilePreview,
    ingestSelectedRepo,
    resetWorkspace,
  };
}
