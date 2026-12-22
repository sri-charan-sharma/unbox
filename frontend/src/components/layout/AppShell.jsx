import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { SPRING_SNAPPY, modalOverlayVariants } from "../../motion/presets";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { UnboxLogo } from "../ui/UnboxLogo";

const SIDEBAR_STORAGE_KEY = "unbox_sidebar_collapsed";

function NavIcon({ id }) {
  const props = {
    width: 16,
    height: 16,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.9,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
    className: "shell-nav-icon",
  };

  switch (id) {
    case "repositories":
      return (
        <svg {...props}>
          <path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z" />
        </svg>
      );
    case "inventory":
      return (
        <svg {...props}>
          <polyline points="16 18 22 12 16 6" />
          <polyline points="8 6 2 12 8 18" />
        </svg>
      );
    case "architecture":
      return (
        <svg {...props}>
          <path d="M12 2L2 7l10 5 10-5-10-5z" />
          <path d="M2 17l10 5 10-5" />
          <path d="M2 12l10 5 10-5" />
        </svg>
      );
    case "qa":
      return (
        <svg {...props}>
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      );
    case "learning":
      return (
        <svg {...props}>
          <circle cx="18" cy="18" r="3" />
          <circle cx="6" cy="6" r="3" />
          <path d="M6 21V9a9 9 0 0 0 9 9" />
        </svg>
      );
    case "interview":
      return (
        <svg {...props}>
          <polyline points="4 17 10 11 4 5" />
          <line x1="12" y1="19" x2="20" y2="19" />
        </svg>
      );
    default:
      return null;
  }
}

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
  lockNavigation = false,
  authFooter,
  children,
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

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
    if (lockNavigation) {
      return;
    }
    onSelectView(viewId);
    setMobileMenuOpen(false);
  };

  const repoLabel =
    ingestResult?.repository || selectedRepo?.full_name || selectedRepo?.name || "Workspace";

  if (lockNavigation) {
    return (
      <div className="shell-root shell-root-locked">
        <main className="shell-content shell-content-locked">{children}</main>
      </div>
    );
  }

  return (
    <div className="shell-root">
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            variants={modalOverlayVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="shell-backdrop"
            aria-hidden="true"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}
      </AnimatePresence>

      <aside
        className={`shell-sidebar${
          sidebarCollapsed ? " shell-sidebar-collapsed" : ""
        }${mobileMenuOpen ? " shell-sidebar-open" : ""}`}
        aria-label="Primary Navigation"
      >
        <div className="shell-brand">
          <div className="shell-brand-row">
            <div className="shell-brand-identity">
              <UnboxLogo
                theme="light"
                size={24}
                showWordmark={!sidebarCollapsed}
              />
              {!sidebarCollapsed && (
                <Badge variant={isHealthy ? "success" : "warning"}>
                  {isHealthy ? "API Online" : backendStatus}
                </Badge>
              )}
            </div>
            <button
              type="button"
              className="shell-collapse-btn"
              aria-expanded={!sidebarCollapsed}
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              onClick={toggleSidebar}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                {sidebarCollapsed ? (
                  <polyline points="9 18 15 12 9 6" />
                ) : (
                  <polyline points="15 18 9 12 15 6" />
                )}
              </svg>
            </button>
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
          {!sidebarCollapsed && (
            <p className="shell-tagline">Codebase Learning Workspace</p>
          )}
        </div>

        <nav className="shell-nav">
          <div className="shell-nav-group">
            {!sidebarCollapsed && <span className="shell-nav-label">Global</span>}
            <button
              type="button"
              title="Repositories"
              aria-label="Repositories"
              aria-current={activeView === "repositories" ? "page" : undefined}
              className={`shell-nav-item${
                activeView === "repositories" ? " shell-nav-item-active" : ""
              }`}
              onClick={() => handleNav("repositories")}
            >
              {activeView === "repositories" && (
                <motion.span
                  layoutId="shell-nav-active-bar"
                  className="shell-nav-active-bar"
                  transition={SPRING_SNAPPY}
                  aria-hidden="true"
                />
              )}
              <span className="shell-nav-item-inner">
                <NavIcon id="repositories" />
                {!sidebarCollapsed && <span>Repositories</span>}
              </span>
            </button>
          </div>

          {authenticated && (
            <div className="shell-nav-group shell-nav-group-repo">
              {!sidebarCollapsed && (
                <span className="shell-nav-label" title={repoLabel}>
                  {hasIngested ? repoLabel : "Repository Workspace"}
                </span>
              )}

              {hasIngested ? (
                WORKSPACE_NAV.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    title={item.label}
                    aria-label={item.label}
                    aria-current={activeView === item.id ? "page" : undefined}
                    className={`shell-nav-item${
                      activeView === item.id ? " shell-nav-item-active" : ""
                    }`}
                    onClick={() => handleNav(item.id)}
                  >
                    {activeView === item.id && (
                      <motion.span
                        layoutId="shell-nav-active-bar"
                        className="shell-nav-active-bar"
                        transition={SPRING_SNAPPY}
                        aria-hidden="true"
                      />
                    )}
                    <span className="shell-nav-item-inner">
                      <NavIcon id={item.id} />
                      {!sidebarCollapsed && <span>{item.label}</span>}
                    </span>
                  </button>
                ))
              ) : (
                !sidebarCollapsed && (
                  <p className="shell-nav-empty-hint">
                    Select and ingest a repository to unlock Inventory,
                    Architecture, AI Q&amp;A, and Learning Path.
                  </p>
                )
              )}
            </div>
          )}
        </nav>

        <div className="shell-footer">
          {sidebarCollapsed ? (
            <button
              type="button"
              className="shell-collapse-btn shell-expand-footer-btn"
              aria-label="Expand sidebar"
              title="Expand sidebar"
              onClick={toggleSidebar}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polyline points="13 17 18 12 13 7" />
                <polyline points="6 17 11 12 6 7" />
              </svg>
            </button>
          ) : (
            authFooter
          )}
        </div>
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
          <UnboxLogo theme="light" size={22} />
          <Badge variant={isHealthy ? "success" : "warning"}>
            {isHealthy ? "Online" : backendStatus}
          </Badge>
        </div>

        <main className="shell-content">{children}</main>
      </div>
    </div>
  );
}
