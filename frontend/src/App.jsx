import { useEffect, useState } from "react";
import "./App.css";
import { GitHubAuthStatus } from "./components/GitHubAuthStatus";
import { AppShell } from "./components/layout/AppShell";
import { WorkspaceProvider } from "./context/WorkspaceContext";
import { useAuth } from "./hooks/useAuth";
import { useRepositories } from "./hooks/useRepositories";
import { useWorkspace } from "./hooks/useWorkspace";
import { RepositoriesPage } from "./pages/RepositoriesPage";
import { WorkspacePage } from "./pages/WorkspacePage";
import { fetchBackendHealth } from "./services/api";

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

  return (
    <AppShell
      backendStatus={backendStatus}
      authenticated={authenticated}
      selectedRepo={selectedRepo}
      ingestResult={ingestResult}
      activeView={activeView}
      onSelectView={setActiveView}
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
  );
}

export default App;
