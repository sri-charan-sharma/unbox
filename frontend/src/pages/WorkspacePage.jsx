import { useMemo, useState } from "react";
import { CodebaseQA } from "../components/CodebaseQA";
import { InterviewPrep } from "../components/InterviewPrep";
import { InventoryExplorer } from "../components/InventoryExplorer";
import { LearningPath } from "../components/LearningPath";
import { useWorkspaceContext } from "../context/WorkspaceContext";
import { Badge } from "../components/ui/Badge";
import { Card, StatCard } from "../components/ui/Card";
import { PageHeader } from "../components/ui/PageHeader";
import { PageTransition } from "../motion/MotionPrimitives";
import { formatBytes } from "../utils/format";

function DistributionPanel({ title, entries }) {
  const total = entries.reduce((sum, [, count]) => sum + count, 0) || 1;
  return (
    <div className="sub-panel">
      <h4>{title}</h4>
      {entries.length === 0 ? (
        <p className="muted-meta">None detected</p>
      ) : (
        <ul className="dist-list">
          {entries.map(([label, count]) => {
            const pct = Math.max(4, Math.round((count / total) * 100));
            return (
              <li key={label} className="dist-row">
                <div className="dist-label-row">
                  <span>{label}</span>
                  <strong className="tabular-nums">{count}</strong>
                </div>
                <div className="dist-bar-track" aria-hidden="true">
                  <div
                    className="dist-bar-fill"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function WorkspacePage({
  activeView,
  inventoryTab,
  onSelectInventoryTab,
  ingestResult,
  selectedFile,
  onSelectFile,
  onOpenFilePreview,
}) {
  const { state, activeSlice, updateRepositorySlice } = useWorkspaceContext();
  const depQuery = activeSlice?.explorer?.depQuery || "";
  const [fallbackTab, setFallbackTab] = useState("files");

  const setDepQuery = (nextQuery) => {
    if (!state.activeRepositoryId) {
      return;
    }
    updateRepositorySlice(state.activeRepositoryId, {
      explorer: {
        ...(activeSlice?.explorer || {}),
        depQuery: nextQuery,
      },
    });
  };

  const dependencies = useMemo(
    () => ingestResult?.normalized?.dependencies || [],
    [ingestResult]
  );

  const filteredDependencies = useMemo(() => {
    const q = depQuery.trim().toLowerCase();
    if (!q) {
      return dependencies;
    }
    return dependencies.filter(
      (dep) =>
        dep.name.toLowerCase().includes(q) ||
        dep.ecosystem.toLowerCase().includes(q) ||
        dep.source_file.toLowerCase().includes(q)
    );
  }, [dependencies, depQuery]);

  if (!ingestResult) {
    return (
      <Card className="status-banner">
        <p>Select and ingest a repository first to open the workspace.</p>
      </Card>
    );
  }

  const skippedOversized = ingestResult.files_skipped_oversized || 0;
  const skippedEncoding = ingestResult.files_skipped_encoding || 0;
  const skippedTotal = skippedOversized + skippedEncoding;
  const repoId =
    ingestResult.repository_id ||
    `${ingestResult.repository}@${ingestResult.branch || "main"}`;
  const currentTab = inventoryTab || fallbackTab;
  const selectTab = (tab) => {
    setFallbackTab(tab);
    if (typeof onSelectInventoryTab === "function") {
      onSelectInventoryTab(tab);
    }
  };

  return (
    <div className="page-stack workspace-page">
      <PageHeader
        title={ingestResult.repository}
        subtitle={`Branch: ${ingestResult.branch}`}
        actions={<Badge variant="success">● Status: {ingestResult.status}</Badge>}
      />

      {activeView === "inventory" && (
        <div className="page-stack inventory-stack">
          <div className="kpi-strip" aria-label="Repository Ingestion Summary">
            <div className="kpi-card">
              <strong className="kpi-value tabular-nums">
                {ingestResult.total_files_discovered.toLocaleString()}
              </strong>
              <span className="kpi-label">Discovered Files</span>
            </div>
            <div className="kpi-card">
              <strong className="kpi-value tabular-nums">
                {ingestResult.files_included.toLocaleString()}
              </strong>
              <span className="kpi-label">Extracted Files</span>
            </div>
            <div className="kpi-card">
              <strong className="kpi-value tabular-nums">
                {ingestResult.files_excluded.toLocaleString()}
              </strong>
              <span className="kpi-label">Excluded Files</span>
            </div>
            <div className="kpi-card">
              <strong className="kpi-value tabular-nums">
                {ingestResult.directory_count.toLocaleString()}
              </strong>
              <span className="kpi-label">Directories</span>
            </div>
            <div className="kpi-card">
              <div className="kpi-size-top">
                <strong className="kpi-value tabular-nums">
                  {formatBytes(ingestResult.total_extracted_bytes)}
                </strong>
                <Badge
                  variant={skippedTotal > 0 ? "warning" : "neutral"}
                  title={`Oversized: ${skippedOversized} · Encoding: ${skippedEncoding}`}
                >
                  {skippedTotal} Skipped
                </Badge>
              </div>
              <span className="kpi-label">
                Extracted Size (
                {ingestResult.total_extracted_bytes.toLocaleString()} B)
              </span>
            </div>
          </div>

          <div className="inner-tabs" role="tablist" aria-label="Inventory sections">
            <button
              type="button"
              role="tab"
              aria-selected={currentTab === "files"}
              className={`inner-tab${
                currentTab === "files" ? " inner-tab-active" : ""
              }`}
              onClick={() => selectTab("files")}
            >
              Files &amp; Code Explorer
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={currentTab === "overview"}
              className={`inner-tab${
                currentTab === "overview" ? " inner-tab-active" : ""
              }`}
              onClick={() => selectTab("overview")}
            >
              Content Normalization &amp; Stats
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={currentTab === "dependencies"}
              className={`inner-tab${
                currentTab === "dependencies" ? " inner-tab-active" : ""
              }`}
              onClick={() => selectTab("dependencies")}
            >
              Dependencies ({dependencies.length})
            </button>
          </div>

          <PageTransition transitionKey={currentTab}>
            {currentTab === "files" && (
              <InventoryExplorer
                repository={ingestResult.repository}
                branch={ingestResult.branch}
                directoryStructure={ingestResult.directory_structure}
                extractedFiles={ingestResult.extracted_files}
                normalizedFiles={ingestResult.normalized?.files}
                selectedFile={selectedFile}
                onSelectFile={onSelectFile}
              />
            )}

            {currentTab === "overview" && (
            <Card>
              <div className="card-header-row">
                <h3 className="card-heading">Content Normalization</h3>
                {ingestResult.normalized && (
                  <Badge variant="accent">
                    {ingestResult.normalized.status}
                  </Badge>
                )}
              </div>

              {ingestResult.normalized ? (
                <>
                  <div className="three-col-grid">
                    <DistributionPanel
                      title="Languages"
                      entries={Object.entries(
                        ingestResult.normalized.language_stats || {}
                      )}
                    />
                    <DistributionPanel
                      title="Categories"
                      entries={Object.entries(
                        ingestResult.normalized.category_stats || {}
                      )}
                    />
                    <DistributionPanel
                      title="Roles"
                      entries={Object.entries(
                        ingestResult.normalized.role_stats || {}
                      )}
                    />
                  </div>

                  {(ingestResult.normalized.warnings || []).length > 0 && (
                    <div
                      className="status-banner status-banner-warning"
                      role="status"
                    >
                      <strong>Normalization Warnings:</strong>
                      <ul>
                        {ingestResult.normalized.warnings.map((w, i) => (
                          <li key={i}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              ) : (
                <p>No normalization data available.</p>
              )}
            </Card>
          )}

          {currentTab === "dependencies" && (
            <Card>
              <div className="card-header-row">
                <h3 className="card-heading">
                  Declared Dependencies ({filteredDependencies.length})
                </h3>
                <input
                  type="search"
                  className="ui-input dep-search"
                  value={depQuery}
                  onChange={(e) => setDepQuery(e.target.value)}
                  placeholder="Filter dependencies..."
                  aria-label="Filter declared dependencies"
                />
              </div>

              {filteredDependencies.length === 0 ? (
                <p className="muted-meta">
                  {dependencies.length === 0
                    ? "No package manifests with declared dependencies found."
                    : "No dependencies match your filter."}
                </p>
              ) : (
                <ul className="mono-list dep-list">
                  {filteredDependencies.map((dep, idx) => (
                    <li key={`${dep.source_file}-${dep.name}-${idx}`}>
                      <span>
                        <strong>{dep.name}</strong>
                        {dep.version ? ` (${dep.version})` : ""}
                      </span>
                      <span className="inline-meta-row">
                        <Badge variant="neutral">{dep.ecosystem}</Badge>
                        <Badge variant="accent">{dep.scope}</Badge>
                        <span className="muted-meta">{dep.source_file}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
          </PageTransition>
        </div>
      )}

      {activeView === "architecture" && ingestResult.architecture && (
        <div className="page-stack">
          <div className="stats-grid">
            <StatCard
              label="Entry Points"
              value={
                ingestResult.architecture.analysis_statistics
                  ?.entry_point_count ?? 0
              }
            />
            <StatCard
              label="Internal Imports"
              value={
                ingestResult.architecture.analysis_statistics
                  ?.internal_import_count ?? 0
              }
            />
            <StatCard
              label="External Packages"
              value={
                ingestResult.architecture.analysis_statistics
                  ?.external_dependency_count ?? 0
              }
            />
            <StatCard
              label="Circular Deps"
              value={
                ingestResult.architecture.analysis_statistics
                  ?.circular_dependency_count ?? 0
              }
            />
            <StatCard
              label="Unresolved Imports"
              value={
                ingestResult.architecture.analysis_statistics
                  ?.unresolved_import_count ?? 0
              }
            />
          </div>

          <div className="split-grid">
            <Card>
              <h3 className="card-heading">Detected Entry Points</h3>
              {(ingestResult.architecture.entry_points || []).length === 0 ? (
                <p>No evidence-based entry points detected.</p>
              ) : (
                <ul className="mono-list">
                  {ingestResult.architecture.entry_points.map((ep) => (
                    <li key={ep.path} className="stacked-list-item">
                      <div className="inline-meta-row">
                        <strong>{ep.path}</strong>
                        <Badge variant="accent">
                          {ep.kind} · {ep.confidence}
                        </Badge>
                      </div>
                      <span className="muted-meta">
                        {ep.evidence.join("; ")}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card>
              <h3 className="card-heading">Architecture Layers</h3>
              {(ingestResult.architecture.architecture_layers || []).length ===
              0 ? (
                <p>No architecture layers inferred.</p>
              ) : (
                <ul className="mono-list">
                  {ingestResult.architecture.architecture_layers.map(
                    (layer) => (
                      <li key={layer.name} className="stacked-list-item">
                        <div className="inline-meta-row">
                          <strong>{layer.name}</strong>
                          <Badge variant="neutral">
                            {layer.role} · {layer.files.length} files
                          </Badge>
                        </div>
                        <span className="muted-meta">
                          {layer.files.slice(0, 4).join(", ")}
                          {layer.files.length > 4 ? "…" : ""}
                        </span>
                      </li>
                    )
                  )}
                </ul>
              )}
            </Card>
          </div>

          <div className="split-grid">
            <Card>
              <h3 className="card-heading">Internal Import Relationships</h3>
              {(ingestResult.architecture.internal_imports || []).length ===
              0 ? (
                <p>No internal file imports resolved.</p>
              ) : (
                <ul className="mono-list">
                  {ingestResult.architecture.internal_imports.map(
                    (edge, idx) => (
                      <li key={`${edge.source}-${edge.target}-${idx}`}>
                        <span>
                          {edge.source} → {edge.target}
                        </span>
                        <span className="muted-meta">
                          {edge.raw_import} ({edge.confidence})
                        </span>
                      </li>
                    )
                  )}
                </ul>
              )}
            </Card>

            <Card>
              <h3 className="card-heading">Frontend–Backend Connections</h3>
              {(ingestResult.architecture.frontend_backend_connections || [])
                .length === 0 ? (
                <p>No frontend-to-backend HTTP connections detected.</p>
              ) : (
                <ul className="mono-list">
                  {ingestResult.architecture.frontend_backend_connections.map(
                    (conn, idx) => (
                      <li
                        key={`${conn.source_file}-${conn.target_hint}-${idx}`}
                        className="stacked-list-item"
                      >
                        <span>
                          {conn.source_file} → {conn.target_hint}
                        </span>
                        <span className="muted-meta">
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
            </Card>
          </div>

          <div className="split-grid">
            <Card>
              <h3 className="card-heading">Circular Dependencies</h3>
              {(ingestResult.architecture.circular_dependencies || []).length ===
              0 ? (
                <p>No circular dependencies detected.</p>
              ) : (
                <ul className="mono-list">
                  {ingestResult.architecture.circular_dependencies.map(
                    (cycle, idx) => (
                      <li key={idx}>{cycle.join(" → ")}</li>
                    )
                  )}
                </ul>
              )}
            </Card>

            <Card>
              <h3 className="card-heading">Unresolved Imports</h3>
              {(ingestResult.architecture.unresolved_imports || []).length ===
              0 ? (
                <p>No unresolved imports.</p>
              ) : (
                <ul className="mono-list">
                  {ingestResult.architecture.unresolved_imports.map(
                    (u, idx) => (
                      <li key={`${u.source}-${u.raw_import}-${idx}`}>
                        <span>
                          {u.source}: {u.raw_import}
                        </span>
                        <span className="muted-meta">{u.reason}</span>
                      </li>
                    )
                  )}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}

      {activeView === "qa" && (
        <CodebaseQA
          key={`qa-${repoId}`}
          repositoryId={repoId}
          extractedFiles={ingestResult.extracted_files}
          onSelectFile={onOpenFilePreview}
        />
      )}

      {activeView === "learning" && (
        <LearningPath
          key={`lp-${repoId}`}
          repositoryId={repoId}
          extractedFiles={ingestResult.extracted_files}
          onSelectFile={onOpenFilePreview}
        />
      )}

      {activeView === "interview" && (
        <InterviewPrep
          key={`int-${repoId}`}
          repositoryId={repoId}
          extractedFiles={ingestResult.extracted_files}
          onSelectFile={onOpenFilePreview}
        />
      )}
    </div>
  );
}
