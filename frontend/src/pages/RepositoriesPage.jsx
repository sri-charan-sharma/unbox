import { AnimatePresence, motion } from "motion/react";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { PageHeader } from "../components/ui/PageHeader";
import {
  slideDownVariants,
  staggerContainerVariants,
  staggerItemVariants,
} from "../motion/presets";

export function RepositoriesPage({
  authenticated,
  onConnectGitHub,
  repositories,
  totalLoaded,
  page,
  hasNext,
  hasPrev,
  loading,
  error,
  searchQuery,
  setSearchQuery,
  selectedRepo,
  onSelectRepo,
  onLoadPage,
  ingesting,
  ingestError,
  onIngest,
}) {
  if (!authenticated) {
    return (
      <div className="page-stack">
        <PageHeader
          title="Welcome to UNBOX"
          subtitle="Connect your GitHub account to inspect repositories, map architecture, ask grounded questions, and generate interactive learning paths."
        />
        <Card className="empty-hero-card">
          <h3>Connect GitHub to Begin</h3>
          <p>
            UNBOX uses read-only repository access through a secure server-side
            session. Your tokens are never exposed to the browser.
          </p>
          <div className="empty-hero-actions">
            <Button variant="primary" onClick={onConnectGitHub}>
              Connect GitHub
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="page-stack">
      <PageHeader
        title="Repositories"
        subtitle="Select a GitHub repository to ingest and explore its architecture and learning path."
        actions={
          <input
            type="search"
            className="ui-input repo-search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, description, or language..."
            aria-label="Search repositories"
          />
        }
      />

      <AnimatePresence>
        {selectedRepo && (
          <motion.div
            key="selected-repo-bar"
            variants={slideDownVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
          >
            <Card className="selected-repo-bar" role="status">
              <div className="selected-repo-meta">
                <div>
                  <span className="selected-repo-label">Selected Repository</span>
                  <div className="selected-repo-title">
                    <strong>{selectedRepo.full_name}</strong>
                    {selectedRepo.default_branch && (
                      <Badge variant="neutral">
                        {selectedRepo.default_branch}
                      </Badge>
                    )}
                  </div>
                </div>
              </div>
              <Button
                variant="primary"
                onClick={() => onIngest(selectedRepo)}
                disabled={ingesting}
              >
                {ingesting ? "Ingesting Repository..." : "Ingest Repository"}
              </Button>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {ingesting && (
        <Card className="status-banner">
          <p>
            Downloading archive, extracting files, normalizing metadata, and
            analyzing repository architecture...
          </p>
        </Card>
      )}

      {ingestError && (
        <Card className="status-banner status-banner-error" role="alert">
          <p>{ingestError}</p>
        </Card>
      )}

      {loading ? (
        <Card className="status-banner">
          <p>Loading accessible GitHub repositories...</p>
        </Card>
      ) : error ? (
        <Card className="status-banner status-banner-error" role="alert">
          <p>{error}</p>
          <Button variant="secondary" size="sm" onClick={() => onLoadPage(page)}>
            Retry
          </Button>
        </Card>
      ) : repositories.length === 0 ? (
        <Card className="status-banner">
          <p>
            {totalLoaded === 0
              ? "No accessible repositories found."
              : "No repositories match your search."}
          </p>
        </Card>
      ) : (
        <motion.div
          className="repo-grid"
          variants={staggerContainerVariants}
          initial="hidden"
          animate="visible"
        >
          {repositories.map((repo) => {
            const isSelected = selectedRepo?.id === repo.id;
            return (
              <motion.div key={repo.id} variants={staggerItemVariants}>
                <Card
                  className={`repo-card${isSelected ? " repo-card-selected" : ""}`}
                >
                <div className="repo-card-top">
                  <h3 className="repo-name">{repo.name}</h3>
                  <Badge variant={repo.private ? "warning" : "neutral"}>
                    {repo.private ? "Private" : "Public"}
                  </Badge>
                </div>

                <p className="repo-description">
                  {repo.description || "No description provided."}
                </p>

                <div className="repo-card-footer">
                  <span className="repo-language">
                    {repo.language || "Unknown"}
                  </span>
                  <Button
                    variant={isSelected ? "primary" : "secondary"}
                    size="sm"
                    onClick={() => onSelectRepo(repo)}
                  >
                    {isSelected ? "Selected" : "Select Repository"}
                  </Button>
                </div>
                </Card>
              </motion.div>
            );
          })}
        </motion.div>
      )}

      {!loading && !error && (hasPrev || hasNext) && (
        <div className="repo-pagination">
          <Button
            variant="secondary"
            size="sm"
            disabled={!hasPrev}
            onClick={() => onLoadPage(page - 1)}
          >
            Previous
          </Button>
          <span className="pagination-label">Page {page}</span>
          <Button
            variant="secondary"
            size="sm"
            disabled={!hasNext}
            onClick={() => onLoadPage(page + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
