import { useEffect, useState } from "react";
import "./App.css";
import { GitHubAuthStatus } from "./components/GitHubAuthStatus";
import { AppShell } from "./components/layout/AppShell";
import { WorkspaceProvider, useWorkspaceContext } from "./context/WorkspaceContext";
import { PageTransition, UnboxMotionConfig } from "./motion/MotionPrimitives";
import { useAuth } from "./hooks/useAuth";
import { useRepositories } from "./hooks/useRepositories";
import { useWorkspace } from "./hooks/useWorkspace";
import { LandingPage } from "./pages/LandingPage";
import { RepositoriesPage } from "./pages/RepositoriesPage";
import { WorkspacePage } from "./pages/WorkspacePage";
import { fetchBackendHealth, fetchIngestedRepositories } from "./services/api";

function AppContent({
  backendStatus,
  authenticated,
  user,
  authLoading,
  authError,
  connectGitHub,
  disconnectGitHub,
}) {
  const {
    repositories,
    totalLoaded,
    page,
    hasNext,
    hasPrev,
    loading: reposLoading,
    error: reposError,
    searchQuery,
    setSearchQuery,
    selectedRepo,
    setSelectedRepo,
    loadPage,
  } = useRepositories(authenticated);

  const {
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
    activateRepository,
    resetWorkspace,
  } = useWorkspace();

  const { activeSlice, updateRepositorySlice } = useWorkspaceContext();

  useEffect(() => {
    if (!authenticated || !user?.id) {
      return;
    }
    let cancelled = false;
    fetchIngestedRepositories()
      .then((repos) => {
        if (cancelled || !Array.isArray(repos) || repos.length === 0) {
          return;
        }
        for (const repoData of repos) {
          const repoKey =
            repoData.repository_id ||
            `${repoData.repository}@${repoData.branch || "main"}`;
          const firstFile =
            repoData.extracted_files && repoData.extracted_files.length > 0
              ? repoData.extracted_files[0]
              : null;
          updateRepositorySlice(repoKey, {
            ingestResult: repoData,
            selectedFile: firstFile,
            inventoryTab: "files",
          });
        }
        const latest = repos[0];
        const latestKey =
          latest.repository_id ||
          `${latest.repository}@${latest.branch || "main"}`;
        activateRepository(latestKey);
        setSelectedRepo((prev) =>
          prev || {
            id: latestKey,
            name: latest.name,
            full_name: latest.repository,
            default_branch: latest.branch,
          }
        );
      })
      .catch(() => {
        // Ignore hydration errors on initial load
      });
    return () => {
      cancelled = true;
    };
  }, [authenticated, user?.id, activateRepository, updateRepositorySlice, setSelectedRepo]);
  const isInterviewLocked =
    activeView === "interview" &&
    Boolean(activeSlice?.interview?.questions?.length) &&
    !activeSlice?.interview?.showSummary;

  const handleDisconnect = async () => {
    await disconnectGitHub();
    setSelectedRepo(null);
    resetWorkspace();
  };

  const handleSelectRepo = (repo) => {
    setSelectedRepo(repo);
    const branch = repo.default_branch || "main";
    activateRepository(`${repo.full_name}@${branch}`);
  };

  if (!authenticated) {
    return (
      <LandingPage
        backendStatus={backendStatus}
        authLoading={authLoading}
        authError={authError}
        onConnectGitHub={connectGitHub}
      />
    );
  }

  return (
    <AppShell
      backendStatus={backendStatus}
      authenticated={authenticated}
      selectedRepo={selectedRepo}
      ingestResult={ingestResult}
      activeView={activeView}
      onSelectView={setActiveView}
      lockNavigation={isInterviewLocked}
      authFooter={
        <GitHubAuthStatus
          authenticated={authenticated}
          user={user}
          loading={authLoading}
          error={authError}
          onConnect={connectGitHub}
          onDisconnect={handleDisconnect}
        />
      }
    >
      <PageTransition transitionKey={activeView}>
        {activeView === "repositories" || !authenticated ? (
          <RepositoriesPage
            authenticated={authenticated}
            onConnectGitHub={connectGitHub}
            repositories={repositories}
            totalLoaded={totalLoaded}
            page={page}
            hasNext={hasNext}
            hasPrev={hasPrev}
            loading={reposLoading}
            error={reposError}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            selectedRepo={selectedRepo}
            onSelectRepo={handleSelectRepo}
            onLoadPage={loadPage}
            ingesting={ingesting}
            ingestError={ingestError}
            onIngest={ingestSelectedRepo}
          />
        ) : (
          <WorkspacePage
            activeView={activeView}
            inventoryTab={inventoryTab}
            onSelectInventoryTab={setInventoryTab}
            ingestResult={ingestResult}
            selectedFile={selectedFile}
            onSelectFile={setSelectedFile}
            onOpenFilePreview={openFilePreview}
          />
        )}
      </PageTransition>
    </AppShell>
  );
}

function App() {
  const [backendStatus, setBackendStatus] = useState("Connecting...");
  const {
    authenticated,
    user,
    loading: authLoading,
    error: authError,
    connectGitHub,
    disconnectGitHub,
  } = useAuth();

  useEffect(() => {
    fetchBackendHealth()
      .then((data) => setBackendStatus(data.status))
      .catch(() => setBackendStatus("Connection failed"));
  }, []);

  return (
    <UnboxMotionConfig>
      <WorkspaceProvider userId={user?.id ?? null}>
        <AppContent
          backendStatus={backendStatus}
          authenticated={authenticated}
          user={user}
          authLoading={authLoading}
          authError={authError}
          connectGitHub={connectGitHub}
          disconnectGitHub={disconnectGitHub}
        />
      </WorkspaceProvider>
    </UnboxMotionConfig>
  );
}

export default App;
