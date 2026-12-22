import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { UnboxLogo } from "../components/ui/UnboxLogo";
import {
  slideUpVariants,
  staggerContainerVariants,
  staggerItemVariants,
  tapSubtle,
} from "../motion/presets";
import "./LandingPage.css";

const SHOWCASE_TABS = [
  {
    id: "explorer",
    label: "Explorer",
    tag: "Phase 1–3 · Normalized",
    title: "3-Pane Code & Dependency Explorer",
    summary:
      "Filters out node_modules, virtualenvs, binaries, and .env secrets automatically—leaving clean source files and manifest dependencies.",
    rows: [
      { left: "src/App.jsx", right: "Frontend Entry · React" },
      { left: "src/context/WorkspaceContext.jsx", right: "State Reducer" },
      { left: "backend/app/api/repos.py", right: "FastAPI Router" },
      { left: "backend/app/services/ingestor.py", right: "ZIP Safe Extract" },
    ],
  },
  {
    id: "architecture",
    label: "Architecture",
    tag: "Phase 4 · Verified",
    title: "Entry Points & Internal Import Graph",
    summary:
      "Distinguishes verified internal imports from external packages, detects circular dependencies, and traces frontend calls to backend endpoints.",
    rows: [
      { left: "src/main.jsx → src/App.jsx", right: "Verified Import" },
      { left: "backend/main.py → api/auth.py", right: "FastAPI Mount" },
      { left: "services/api.js → /api/repos/ingest", right: "HTTP Boundary" },
      { left: "0 circular · 0 unresolved", right: "Graph Healthy" },
    ],
  },
  {
    id: "learning",
    label: "Learning Map",
    tag: "Phase 6 · Curriculum",
    title: "Prerequisite-Ordered Learning Path",
    summary:
      "Builds Beginner, Intermediate, and Advanced modules grounded in your actual files—unlocking each stage via knowledge checks.",
    rows: [
      { left: "Stage 01 · Entry Points & Bootstrapping", right: "Unlocked" },
      { left: "Stage 02 · State & API Communication", right: "In Progress" },
      { left: "Stage 03 · Auth Sessions & Data Isolation", right: "Locked" },
      { left: "Knowledge Check · 3 Repo Questions", right: "Gated" },
    ],
  },
  {
    id: "interview",
    label: "Interview",
    tag: "Lockdown · Timed",
    title: "Technical Interview Simulation",
    summary:
      "Full-screen, timed walkthroughs where you explain how your own codebase works and receive AI scoring and architectural critique.",
    rows: [
      { left: "Question 1/4 · Session & CSRF Flow", right: "04:30 Timer" },
      { left: "Referenced Evidence · auth.py, useAuth.js", right: "Grounded" },
      { left: "Evaluation · Clarity, Accuracy, Depth", right: "AI Rubric" },
      { left: "Tab-Switch & Fullscreen Guard", right: "Active" },
    ],
  },
];

const FEATURE_PILLARS = [
  {
    id: "arch",
    title: "Code & Architecture Mapping",
    description:
      "Ingests any public or private repo without executing code, strips out noise, and maps entry points, internal imports, and API boundaries.",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 2L2 7l10 5 10-5-10-5z" />
        <path d="M2 17l10 5 10-5" />
        <path d="M2 12l10 5 10-5" />
      </svg>
    ),
  },
  {
    id: "learn",
    title: "Branching Learning Paths",
    description:
      "Transforms your repository into Beginner, Intermediate, and Advanced modules ordered by prerequisites with gated knowledge checks.",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="18" cy="18" r="3" />
        <circle cx="6" cy="6" r="3" />
        <path d="M6 21V9a9 9 0 0 0 9 9" />
      </svg>
    ),
  },
  {
    id: "interview",
    title: "Timed Interview Lockdown",
    description:
      "Practice full-screen technical walkthroughs on your own codebase with per-question timers and evidence-grounded AI critique.",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polyline points="4 17 10 11 4 5" />
        <line x1="12" y1="19" x2="20" y2="19" />
      </svg>
    ),
  },
];

export function LandingPage({
  backendStatus,
  authLoading,
  authError,
  onConnectGitHub,
}) {
  const [activeTabId, setActiveTabId] = useState("explorer");
  const activeTab =
    SHOWCASE_TABS.find((t) => t.id === activeTabId) || SHOWCASE_TABS[0];
  const isHealthy = backendStatus === "healthy";

  return (
    <div className="lp-root">
      <div className="lp-frame">
        {/* Top Navigation */}
        <header className="lp-header">
          <div className="lp-header-inner">
            <div className="lp-brand-wrap">
              <UnboxLogo theme="light" size={26} />
              <span
                className={`lp-status-pill ${
                  isHealthy ? "lp-status-ok" : "lp-status-warn"
                }`}
                title={`Backend API status: ${backendStatus}`}
              >
                <span className="lp-status-dot" aria-hidden="true" />
                {isHealthy ? "API Online" : backendStatus}
              </span>
            </div>

            <div className="lp-nav-right">
              <nav className="lp-nav-links" aria-label="Landing navigation">
                <a href="#showcase">Explorer</a>
                <a href="#features">Architecture</a>
                <a href="#features">Learning Map</a>
                <a href="#security">Security</a>
              </nav>

              <button
                type="button"
                className="lp-btn lp-btn-black"
                disabled={authLoading}
                onClick={onConnectGitHub}
              >
                {authLoading ? "Checking..." : "Connect GitHub"}
              </button>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="lp-main">
          {/* Hero 2-Column Split */}
          <section className="lp-hero">
            <motion.div
              className="lp-hero-copy"
              variants={staggerContainerVariants}
              initial="hidden"
              animate="visible"
            >
              <motion.h1 variants={staggerItemVariants} className="lp-headline">
                Unbox any codebase.
                <br />
                Master how it works.
              </motion.h1>
              <motion.p variants={staggerItemVariants} className="lp-subhead">
                Connect a GitHub repository to map its architecture, follow a
                prerequisite-ordered learning path, and practice timed
                technical interviews on your own code.
              </motion.p>

              {authError && (
                <p className="lp-error" role="alert">
                  {authError}
                </p>
              )}

              <motion.div variants={staggerItemVariants} className="lp-cta-row">
                <motion.button
                  type="button"
                  whileTap={authLoading ? undefined : tapSubtle}
                  className="lp-btn lp-btn-orange lp-btn-lg"
                  disabled={authLoading}
                  onClick={onConnectGitHub}
                >
                  {authLoading ? "Checking Session..." : "Connect GitHub"}
                </motion.button>
                <a href="#features" className="lp-btn lp-btn-gray lp-btn-lg">
                  How it works
                </a>
              </motion.div>
            </motion.div>

            {/* Interactive Dark Obsidian Product Showcase */}
            <motion.div
              id="showcase"
              variants={slideUpVariants}
              initial="hidden"
              animate="visible"
              className="lp-showcase"
              aria-label="UNBOX Interactive Workspace Preview"
            >
              <div className="lp-showcase-top">
                <div className="lp-showcase-dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
                <div className="lp-showcase-tabs" role="tablist">
                  {SHOWCASE_TABS.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={activeTab.id === tab.id}
                      className={`lp-showcase-tab${
                        activeTab.id === tab.id ? " lp-showcase-tab-active" : ""
                      }`}
                      onClick={() => setActiveTabId(tab.id)}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="lp-showcase-body">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeTab.id}
                    variants={slideUpVariants}
                    initial="hidden"
                    animate="visible"
                    exit="exit"
                    style={{ display: "flex", flexDirection: "column", gap: "18px" }}
                  >
                    <div className="lp-showcase-meta">
                      <span className="lp-showcase-tag">{activeTab.tag}</span>
                      <h2 className="lp-showcase-title">{activeTab.title}</h2>
                      <p className="lp-showcase-desc">{activeTab.summary}</p>
                    </div>

                    <div className="lp-showcase-list">
                      {activeTab.rows.map((row) => (
                        <div key={row.left} className="lp-showcase-row">
                          <code className="lp-showcase-path">{row.left}</code>
                          <span className="lp-showcase-badge">{row.right}</span>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </motion.div>
          </section>

          {/* 3-Column Feature Strip */}
          <motion.section
            id="features"
            className="lp-features"
            variants={staggerContainerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.25 }}
          >
            {FEATURE_PILLARS.map((item) => (
              <motion.article
                key={item.id}
                variants={staggerItemVariants}
                className="lp-feature-col"
              >
                <div className="lp-feature-orb">{item.icon}</div>
                <h3 className="lp-feature-title">{item.title}</h3>
                <p className="lp-feature-desc">{item.description}</p>
              </motion.article>
            ))}
          </motion.section>
        </main>

        {/* Minimal Editorial Footer */}
        <footer id="security" className="lp-footer">
          <div className="lp-footer-inner">
            <div className="lp-footer-left">
              <UnboxLogo theme="light" size={18} />
              <span className="lp-footer-note">
                Read-only GitHub App · Zero code execution · Isolated per user
              </span>
            </div>
            <div className="lp-footer-links">
              <a href="#showcase">Workspace</a>
              <a href="#features">Capabilities</a>
              <button
                type="button"
                className="lp-footer-cta"
                disabled={authLoading}
                onClick={onConnectGitHub}
              >
                Sign in with GitHub
              </button>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
