import { useEffect, useState } from "react";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";

const WORKSPACE_NAV = [
  { id: "inventory", label: "Inventory & Files" },
  { id: "architecture", label: "Architecture" },
  { id: "qa", label: "AI Codebase Q&A" },
  { id: "learning", label: "Learning Path" },
  { id: "interview", label: "Interview Prep" },
];

export function AppShell({
  backendStatus,
  authenticated,
  selectedRepo,
  ingestResult,
  activeView,
  onSelectView,
  authFooter,
  children,
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isHealthy = backendStatus === "healthy";
  const hasIngested = Boolean(ingestResult);

  useEffect(() => {
    if (!mobileMenuOpen) {
      return;
    }
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  const handleNav = (viewId) => {
    onSelectView(viewId);
    setMobileMenuOpen(false);
  };

  const repoLabel =
    ingestResult?.repository || selectedRepo?.full_name || selectedRepo?.name || "Workspace";

  return (
    <div className="shell-root">
      {mobileMenuOpen && (
        <div
          className="shell-backdrop"
          aria-hidden="true"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <aside
        className={`shell-sidebar${mobileMenuOpen ? " shell-sidebar-open" : ""}`}
        aria-label="Primary Navigation"
      >
        <div className="shell-brand">
          <div className="shell-brand-row">
            <div className="shell-brand-identity">
              <span className="shell-logo">UNBOX</span>
              <Badge variant={isHealthy ? "success" : "warning"}>
                {isHealthy ? "API Online" : backendStatus}
              </Badge>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="shell-mobile-close"
              aria-label="Close navigation menu"
              onClick={() => setMobileMenuOpen(false)}
            >
              Close
            </Button>
          </div>
          <p className="shell-tagline">Codebase Learning Workspace</p>
        </div>

        <nav className="shell-nav">
          <div className="shell-nav-group">
            <span className="shell-nav-label">Global</span>
            <button
              type="button"
              aria-current={activeView === "repositories" ? "page" : undefined}
              className={`shell-nav-item${
                activeView === "repositories" ? " shell-nav-item-active" : ""
              }`}
              onClick={() => handleNav("repositories")}
            >
              Repositories
            </button>
          </div>

          {authenticated && (
            <div className="shell-nav-group shell-nav-group-repo">
              <span className="shell-nav-label" title={repoLabel}>
                {hasIngested ? repoLabel : "Repository Workspace"}
              </span>

              {hasIngested ? (
                WORKSPACE_NAV.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={activeView === item.id ? "page" : undefined}
                    className={`shell-nav-item${
                      activeView === item.id ? " shell-nav-item-active" : ""
                    }`}
                    onClick={() => handleNav(item.id)}
                  >
                    <span>{item.label}</span>
                  </button>
                ))
              ) : (
                <p className="shell-nav-empty-hint">
                  Select and ingest a repository to unlock Inventory,
                  Architecture, AI Q&amp;A, and Learning Path.
                </p>
              )}
            </div>
          )}
        </nav>

        <div className="shell-footer">{authFooter}</div>
      </aside>

      <div className="shell-main">
        <div className="shell-mobile-bar">
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={mobileMenuOpen}
            aria-label="Open navigation menu"
            onClick={() => setMobileMenuOpen(true)}
          >
            Menu
          </Button>
          <span className="shell-logo">UNBOX</span>
          <Badge variant={isHealthy ? "success" : "warning"}>
            {isHealthy ? "Online" : backendStatus}
          </Badge>
        </div>

        <main className="shell-content">{children}</main>
      </div>
    </div>
  );
}
