import { useState } from "react";
import { useRepositories } from "../hooks/useRepositories";
import { ingestRepository } from "../services/api";
import { CodebaseQA } from "./CodebaseQA";
import { LearningPath } from "./LearningPath";

export function RepositoryDiscovery({ authenticated }) {
  const {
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
    setSelectedRepo,
    loadPage,
  } = useRepositories(authenticated);

  const [ingesting, setIngesting] = useState(false);
  const [ingestError, setIngestError] = useState(null);
  const [ingestResult, setIngestResult] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);

  if (!authenticated) {
    return null;
  }

  const handleSelectRepo = (repo) => {
    setSelectedRepo(repo);
    setIngestError(null);
    setIngestResult(null);
    setSelectedFile(null);
  };

  const handleIngest = async () => {
    if (!selectedRepo) {
      return;
    }
    const [ownerFromFullName, nameFromFullName] = (
      selectedRepo.full_name || ""
    ).split("/");
    const owner = ownerFromFullName;
    const name = selectedRepo.name || nameFromFullName;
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
        defaultBranch: selectedRepo.default_branch || "main",
      });
      setIngestResult(result);
      if (result.extracted_files && result.extracted_files.length > 0) {
        setSelectedFile(result.extracted_files[0]);
      }
    } catch (err) {
      setIngestError(err.message || "Repository ingestion failed.");
    } finally {
      setIngesting(false);
    }
  };

  return (
    <section className="repo-section" aria-label="GitHub Repository Discovery">
      <div className="repo-header">
        <h2>Your Repositories</h2>
        <input
          type="search"
          className="repo-search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search repositories by name, description, or language..."
          aria-label="Search repositories"
        />
      </div>

      {selectedRepo && (
        <div className="repo-selected-banner" role="status">
          <div className="repo-selected-info">
            <span>
              Selected repository: <strong>{selectedRepo.full_name}</strong>
            </span>
            {selectedRepo.default_branch && (
              <span>Default branch: {selectedRepo.default_branch}</span>
            )}
          </div>
          <button
            type="button"
            className="repo-ingest-btn"
            onClick={handleIngest}
            disabled={ingesting}
          >
            {ingesting ? "Ingesting..." : "Ingest Repository"}
          </button>
        </div>
      )}

      {ingesting && (
        <p className="repo-state">Ingesting repository snapshot...</p>
      )}

      {ingestError && (
        <p className="repo-state repo-error" role="alert">
          {ingestError}
        </p>
      )}

      {ingestResult && (
        <section className="ingest-panel" aria-label="Repository Inventory">
          <div className="ingest-panel-header">
            <h3>
              Inventory: {ingestResult.repository} ({ingestResult.branch})
            </h3>
            <span className="repo-visibility">Status: {ingestResult.status}</span>
          </div>

          <div className="ingest-stats">
            <div>
              <strong>{ingestResult.total_files_discovered}</strong>
              <span>Total Discovered</span>
            </div>
            <div>
              <strong>{ingestResult.files_included}</strong>
              <span>Files Extracted</span>
            </div>
            <div>
              <strong>{ingestResult.files_excluded}</strong>
              <span>Files Excluded</span>
            </div>
            <div>
              <strong>{ingestResult.directory_count}</strong>
              <span>Directories</span>
            </div>
            <div>
              <strong>{ingestResult.total_extracted_bytes} B</strong>
              <span>Extracted Size</span>
            </div>
            <div>
              <strong>{ingestResult.files_skipped_oversized}</strong>
              <span>Skipped (Oversized)</span>
            </div>
            <div>
              <strong>{ingestResult.files_skipped_encoding}</strong>
              <span>Skipped (Encoding)</span>
            </div>
          </div>

          <div className="ingest-details">
            <div>
              <h4>Directory Structure</h4>
              {ingestResult.directory_structure.length === 0 ? (
                <p>Root directory only.</p>
              ) : (
                <ul className="ingest-list">
                  {ingestResult.directory_structure.map((dir) => (
                    <li key={dir}>{dir}/</li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h4>
                Extracted Files ({(ingestResult.extracted_files || []).length})
              </h4>
              {(ingestResult.extracted_files || []).length === 0 ? (
                <p>No eligible text files extracted.</p>
              ) : (
                <ul className="ingest-list">
                  {ingestResult.extracted_files.map((file) => {
                    const isFileSelected = selectedFile?.path === file.path;
                    return (
                      <li
                        key={file.path}
                        className={
                          isFileSelected ? "ingest-file-selected" : undefined
                        }
                      >
                        <button
                          type="button"
                          className="ingest-file-btn"
                          onClick={() => setSelectedFile(file)}
                        >
                          <span>{file.path}</span>
                          <span className="ingest-file-meta">
                            {file.language || file.extension || "text"} ·{" "}
                            {file.size_bytes} B
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          {selectedFile && (
            <div className="ingest-preview">
              <div className="ingest-preview-header">
                <strong>{selectedFile.path}</strong>
                <span className="ingest-file-meta">
                  {selectedFile.language || selectedFile.extension || "Text"} ·{" "}
                  {selectedFile.size_bytes} B
                </span>
              </div>
              <pre className="ingest-code">
                <code>{selectedFile.content}</code>
              </pre>
            </div>
          )}

          {ingestResult.normalized && (
            <div className="norm-section">
              <div className="ingest-panel-header">
                <h4>Content Normalization</h4>
                <span className="repo-visibility">
                  Normalization: {ingestResult.normalized.status}
                </span>
              </div>

              <div className="norm-grid">
                <div className="norm-box">
                  <h5>Languages</h5>
                  <ul className="norm-stat-list">
                    {Object.entries(
                      ingestResult.normalized.language_stats || {}
                    ).map(([lang, count]) => (
                      <li key={lang}>
                        <span>{lang}</span>
                        <strong>{count}</strong>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="norm-box">
                  <h5>Categories</h5>
                  <ul className="norm-stat-list">
                    {Object.entries(
                      ingestResult.normalized.category_stats || {}
                    ).map(([cat, count]) => (
                      <li key={cat}>
                        <span>{cat}</span>
                        <strong>{count}</strong>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="norm-box">
                  <h5>Roles</h5>
                  <ul className="norm-stat-list">
                    {Object.entries(
                      ingestResult.normalized.role_stats || {}
                    ).map(([role, count]) => (
                      <li key={role}>
                        <span>{role}</span>
                        <strong>{count}</strong>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="norm-deps">
                <h5>
                  Declared Dependencies (
                  {(ingestResult.normalized.dependencies || []).length})
                </h5>
                {(ingestResult.normalized.dependencies || []).length === 0 ? (
                  <p>No package manifests with declared dependencies found.</p>
                ) : (
                  <ul className="ingest-list">
                    {ingestResult.normalized.dependencies.map((dep, idx) => (
                      <li key={`${dep.source_file}-${dep.name}-${idx}`}>
                        <span>
                          {dep.name}
                          {dep.version ? ` (${dep.version})` : ""}
                        </span>
                        <span className="ingest-file-meta">
                          {dep.ecosystem} · {dep.scope} · {dep.source_file}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {(ingestResult.normalized.warnings || []).length > 0 && (
                <div className="norm-warnings" role="status">
                  <strong>Normalization Warnings:</strong>
                  <ul>
                    {ingestResult.normalized.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {ingestResult.architecture && (
            <div className="norm-section" aria-label="Architecture Analysis">
              <div className="ingest-panel-header">
                <h4>Architecture &amp; Relationships</h4>
                <span className="repo-visibility">
                  Nodes:{" "}
                  {ingestResult.architecture.dependency_graph?.nodes?.length ||
                    0}{" "}
                  · Edges:{" "}
                  {ingestResult.architecture.dependency_graph?.edges?.length ||
                    0}
                </span>
              </div>

              <div className="ingest-stats">
                <div>
                  <strong>
                    {ingestResult.architecture.analysis_statistics
                      ?.entry_point_count ?? 0}
                  </strong>
                  <span>Entry Points</span>
                </div>
                <div>
                  <strong>
                    {ingestResult.architecture.analysis_statistics
                      ?.internal_import_count ?? 0}
                  </strong>
                  <span>Internal Imports</span>
                </div>
                <div>
                  <strong>
                    {ingestResult.architecture.analysis_statistics
                      ?.external_dependency_count ?? 0}
                  </strong>
                  <span>External Packages</span>
                </div>
                <div>
                  <strong>
                    {ingestResult.architecture.analysis_statistics
                      ?.circular_dependency_count ?? 0}
                  </strong>
                  <span>Circular Deps</span>
                </div>
                <div>
                  <strong>
                    {ingestResult.architecture.analysis_statistics
                      ?.unresolved_import_count ?? 0}
                  </strong>
                  <span>Unresolved Imports</span>
                </div>
              </div>

              <div className="ingest-details">
                <div>
                  <h5>Detected Entry Points</h5>
                  {(ingestResult.architecture.entry_points || []).length ===
                  0 ? (
                    <p>No evidence-based entry points detected.</p>
                  ) : (
                    <ul className="ingest-list">
                      {ingestResult.architecture.entry_points.map((ep) => (
                        <li key={ep.path} className="arch-list-item">
                          <div>
                            <strong>{ep.path}</strong>{" "}
                            <span className="repo-visibility">
                              {ep.kind} · {ep.confidence}
                            </span>
                          </div>
                          <span className="ingest-file-meta">
                            {ep.evidence.join("; ")}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <h5>Architecture Layers</h5>
                  {(ingestResult.architecture.architecture_layers || [])
                    .length === 0 ? (
                    <p>No architecture layers inferred.</p>
                  ) : (
                    <ul className="ingest-list">
                      {ingestResult.architecture.architecture_layers.map(
                        (layer) => (
                          <li key={layer.name} className="arch-list-item">
                            <div>
                              <strong>{layer.name}</strong>{" "}
                              <span className="repo-visibility">
                                {layer.role} · {layer.files.length} files
                              </span>
                            </div>
                            <span className="ingest-file-meta">
                              {layer.files.slice(0, 4).join(", ")}
                              {layer.files.length > 4 ? "…" : ""}
                            </span>
                          </li>
                        )
                      )}
                    </ul>
                  )}
                </div>
              </div>

              <div className="ingest-details arch-subsection">
                <div>
                  <h5>Internal Import Relationships</h5>
                  {(ingestResult.architecture.internal_imports || []).length ===
                  0 ? (
                    <p>No internal file imports resolved.</p>
                  ) : (
                    <ul className="ingest-list">
                      {ingestResult.architecture.internal_imports.map(
                        (edge, idx) => (
                          <li key={`${edge.source}-${edge.target}-${idx}`}>
                            <span>
                              {edge.source} → {edge.target}
                            </span>
                            <span className="ingest-file-meta">
                              {edge.raw_import} ({edge.confidence})
                            </span>
                          </li>
                        )
                      )}
                    </ul>
                  )}
                </div>

                <div>
                  <h5>Frontend–Backend Connections</h5>
                  {(
                    ingestResult.architecture.frontend_backend_connections || []
                  ).length === 0 ? (
                    <p>No frontend-to-backend HTTP connections detected.</p>
                  ) : (
                    <ul className="ingest-list">
                      {ingestResult.architecture.frontend_backend_connections.map(
                        (conn, idx) => (
                          <li
                            key={`${conn.source_file}-${conn.target_hint}-${idx}`}
                            className="arch-list-item"
                          >
                            <span>
                              {conn.source_file} → {conn.target_hint}
                            </span>
                            <span className="ingest-file-meta">
                              {conn.confidence}
                              {conn.matched_backend_files.length > 0
                                ? ` · ${conn.matched_backend_files.join(", ")}`
                                : ""}
                            </span>
                          </li>
                        )
                      )}
                    </ul>
                  )}
                </div>
              </div>

              <div className="ingest-details arch-subsection">
                <div>
                  <h5>Circular Dependencies</h5>
                  {(ingestResult.architecture.circular_dependencies || [])
                    .length === 0 ? (
                    <p>No circular dependencies detected.</p>
                  ) : (
                    <ul className="ingest-list">
                      {ingestResult.architecture.circular_dependencies.map(
                        (cycle, idx) => (
                          <li key={idx}>{cycle.join(" → ")}</li>
                        )
                      )}
                    </ul>
                  )}
                </div>

                <div>
                  <h5>Unresolved Imports</h5>
                  {(ingestResult.architecture.unresolved_imports || [])
                    .length === 0 ? (
                    <p>No unresolved imports.</p>
                  ) : (
                    <ul className="ingest-list">
                      {ingestResult.architecture.unresolved_imports.map(
                        (u, idx) => (
                          <li key={`${u.source}-${u.raw_import}-${idx}`}>
                            <span>
                              {u.source}: {u.raw_import}
                            </span>
                            <span className="ingest-file-meta">{u.reason}</span>
                          </li>
                        )
                      )}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}

          {ingestResult.repository_id && (
            <>
              <CodebaseQA
                key={`qa-${ingestResult.repository_id}`}
                repositoryId={ingestResult.repository_id}
                extractedFiles={ingestResult.extracted_files}
                onSelectFile={setSelectedFile}
              />
              <LearningPath
                key={`lp-${ingestResult.repository_id}`}
                repositoryId={ingestResult.repository_id}
                extractedFiles={ingestResult.extracted_files}
                onSelectFile={setSelectedFile}
              />
            </>
          )}
        </section>
      )}

      {loading ? (
        <p className="repo-state">Loading repositories...</p>
      ) : error ? (
        <div className="repo-state repo-error" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => loadPage(page)}>
            Retry
          </button>
        </div>
      ) : repositories.length === 0 ? (
        <p className="repo-state">
          {totalLoaded === 0
            ? "No accessible repositories found."
            : "No repositories match your search."}
        </p>
      ) : (
        <div className="repo-grid">
          {repositories.map((repo) => {
            const isSelected = selectedRepo?.id === repo.id;
            return (
              <article
                key={repo.id}
                className={`repo-card${isSelected ? " repo-card-selected" : ""}`}
              >
                <div className="repo-card-top">
                  <h3 className="repo-name">{repo.name}</h3>
                  <span className="repo-visibility">
                    {repo.private ? "Private" : "Public"}
                  </span>
                </div>

                <p className="repo-description">
                  {repo.description || "No description provided."}
                </p>

                <div className="repo-card-footer">
                  <span className="repo-language">
                    {repo.language || "Unknown"}
                  </span>
                  <button
                    type="button"
                    className="repo-select-btn"
                    onClick={() => handleSelectRepo(repo)}
                  >
                    {isSelected ? "Selected" : "Select Repository"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {!loading && !error && (hasPrev || hasNext) && (
        <div className="repo-pagination">
          <button
            type="button"
            disabled={!hasPrev}
            onClick={() => loadPage(page - 1)}
          >
            Previous
          </button>
          <span>Page {page}</span>
          <button
            type="button"
            disabled={!hasNext}
            onClick={() => loadPage(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </section>
  );
}
