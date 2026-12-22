import { useMemo, useState } from "react";
import { useWorkspaceContext } from "../context/WorkspaceContext";
import { formatBytes } from "../utils/format";

function buildDirectoryTree(directoryPaths) {
  const root = { name: "", path: "", children: [] };
  const nodeMap = new Map([["", root]]);

  const sorted = [...new Set(directoryPaths || [])].sort();
  for (const fullPath of sorted) {
    const parts = fullPath.split("/").filter(Boolean);
    let currentPath = "";
    for (const part of parts) {
      const nextPath = currentPath ? `${currentPath}/${part}` : part;
      if (!nodeMap.has(nextPath)) {
        const node = { name: part, path: nextPath, children: [] };
        nodeMap.set(nextPath, node);
        nodeMap.get(currentPath).children.push(node);
      }
      currentPath = nextPath;
    }
  }
  return root.children;
}

function getFileBadge(extension) {
  const ext = (extension || "").toLowerCase();
  if (ext === ".js" || ext === ".jsx") {
    return { label: "JS", bg: "rgba(245, 158, 11, 0.18)", color: "#fbbf24" };
  }
  if (ext === ".ts" || ext === ".tsx") {
    return { label: "TS", bg: "rgba(6, 182, 212, 0.18)", color: "#22d3ee" };
  }
  if (ext === ".py") {
    return { label: "PY", bg: "rgba(59, 130, 246, 0.18)", color: "#60a5fa" };
  }
  if (ext === ".json") {
    return { label: "{}", bg: "rgba(168, 85, 247, 0.18)", color: "#c084fc" };
  }
  if (ext === ".md" || ext === ".mdx") {
    return { label: "M↓", bg: "rgba(34, 197, 94, 0.18)", color: "#4ade80" };
  }
  if (ext === ".sql") {
    return { label: "DB", bg: "rgba(249, 115, 22, 0.18)", color: "#fb923c" };
  }
  if (ext === ".css" || ext === ".scss") {
    return { label: "#", bg: "rgba(236, 72, 153, 0.18)", color: "#f472b6" };
  }
  return { label: "·", bg: "rgba(148, 163, 184, 0.16)", color: "#94a3b8" };
}

function formatCategoryLabel(category) {
  if (category === "documentation") return "Docs";
  return category.charAt(0).toUpperCase() + category.slice(1);
}

function DirectoryTreeNode({
  node,
  depth,
  selectedDir,
  expandedDirs,
  onToggleExpand,
  onSelectDir,
}) {
  const hasChildren = node.children.length > 0;
  const isExpanded = expandedDirs.has(node.path);
  const isSelected = selectedDir === node.path;

  return (
    <li>
      <div
        className={`ide-tree-row${isSelected ? " ide-tree-row-active" : ""}`}
        style={{ paddingLeft: `${8 + depth * 14}px` }}
      >
        {hasChildren ? (
          <button
            type="button"
            className="ide-tree-toggle"
            aria-label={isExpanded ? `Collapse ${node.name}` : `Expand ${node.name}`}
            onClick={() => onToggleExpand(node.path)}
          >
            {isExpanded ? "▾" : "▸"}
          </button>
        ) : (
          <span className="ide-tree-spacer" aria-hidden="true" />
        )}
        <button
          type="button"
          className="ide-tree-label"
          title={node.path}
          onClick={() => onSelectDir(node.path)}
        >
          <span className="ide-folder-icon" aria-hidden="true">
            📁
          </span>
          <span>{node.name}/</span>
        </button>
      </div>

      {hasChildren && isExpanded && (
        <ul className="ide-tree-list">
          {node.children.map((child) => (
            <DirectoryTreeNode
              key={child.path}
              node={child}
              depth={depth + 1}
              selectedDir={selectedDir}
              expandedDirs={expandedDirs}
              onToggleExpand={onToggleExpand}
              onSelectDir={onSelectDir}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export function InventoryExplorer({
  repository,
  branch,
  directoryStructure,
  extractedFiles,
  normalizedFiles,
  selectedFile,
  onSelectFile,
}) {
  const { state, activeSlice, updateRepositorySlice } = useWorkspaceContext();
  const sliceRepoId = state.activeRepositoryId;
  const explorer = activeSlice?.explorer || {
    selectedDir: "",
    dirQuery: "",
    expandedDirs: null,
    fileQuery: "",
    activeCategory: "all",
  };

  const selectedDir = explorer.selectedDir || "";
  const dirQuery = explorer.dirQuery || "";
  const fileQuery = explorer.fileQuery || "";
  const activeCategory = explorer.activeCategory || "all";

  const expandedDirs = useMemo(() => {
    if (Array.isArray(explorer.expandedDirs)) {
      return new Set(explorer.expandedDirs);
    }
    const initial = new Set();
    for (const dir of directoryStructure || []) {
      if (!dir.includes("/")) {
        initial.add(dir);
      }
    }
    return initial;
  }, [explorer.expandedDirs, directoryStructure]);

  const patchExplorer = (patch) => {
    if (!sliceRepoId) {
      return;
    }
    updateRepositorySlice(sliceRepoId, {
      explorer: {
        ...explorer,
        ...patch,
      },
    });
  };

  const [copied, setCopied] = useState(false);

  const visibleDirPaths = useMemo(() => {
    const q = dirQuery.trim().toLowerCase();
    if (!q) {
      return directoryStructure || [];
    }
    return (directoryStructure || []).filter((d) =>
      d.toLowerCase().includes(q)
    );
  }, [directoryStructure, dirQuery]);

  const treeNodes = useMemo(
    () => buildDirectoryTree(visibleDirPaths),
    [visibleDirPaths]
  );

  const categoryByPath = useMemo(() => {
    const map = new Map();
    for (const nf of normalizedFiles || []) {
      map.set(nf.path, nf.category);
    }
    return map;
  }, [normalizedFiles]);

  const categoryPills = useMemo(() => {
    const present = new Set();
    let hasSql = false;
    for (const file of extractedFiles || []) {
      const cat = categoryByPath.get(file.path);
      if (cat) {
        present.add(cat);
      }
      if ((file.extension || "").toLowerCase() === ".sql") {
        hasSql = true;
      }
    }
    const ordered = ["source", "config", "documentation", "manifest", "test", "asset"];
    const pills = [{ id: "all", label: "All" }];
    for (const cat of ordered) {
      if (present.has(cat)) {
        pills.push({ id: cat, label: formatCategoryLabel(cat) });
      }
    }
    if (hasSql) {
      pills.push({ id: "sql", label: "SQL" });
    }
    return pills;
  }, [extractedFiles, categoryByPath]);

  const filteredFiles = useMemo(() => {
    const q = fileQuery.trim().toLowerCase();
    return (extractedFiles || []).filter((file) => {
      if (selectedDir && !file.path.startsWith(`${selectedDir}/`)) {
        return false;
      }
      if (activeCategory === "sql") {
        if ((file.extension || "").toLowerCase() !== ".sql") {
          return false;
        }
      } else if (activeCategory !== "all") {
        if (categoryByPath.get(file.path) !== activeCategory) {
          return false;
        }
      }
      if (q && !file.path.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [extractedFiles, selectedDir, activeCategory, fileQuery, categoryByPath]);

  const toggleExpand = (dirPath) => {
    const next = new Set(expandedDirs);
    if (next.has(dirPath)) {
      next.delete(dirPath);
    } else {
      next.add(dirPath);
    }
    patchExplorer({ expandedDirs: [...next] });
  };

  const expandAllDirs = () => {
    patchExplorer({ expandedDirs: [...(directoryStructure || [])] });
  };

  const collapseAllDirs = () => {
    patchExplorer({ expandedDirs: [] });
  };

  const handleCopyCode = async () => {
    if (!selectedFile?.content) {
      return;
    }
    try {
      await navigator.clipboard.writeText(selectedFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard permission failure
    }
  };

  const previewLines = useMemo(() => {
    if (!selectedFile || typeof selectedFile.content !== "string") {
      return [];
    }
    return selectedFile.content.split("\n");
  }, [selectedFile]);

  const selectedBadge = selectedFile
    ? getFileBadge(selectedFile.extension)
    : null;
  const githubFileUrl =
    selectedFile && repository && branch
      ? `https://github.com/${repository}/blob/${branch}/${selectedFile.path}`
      : null;

  return (
    <div className="ide-explorer" aria-label="Repository File Explorer">
      {/* Left Pane: Directories */}
      <div className="ide-pane ide-pane-tree">
        <div className="ide-pane-header">
          <span>Directories</span>
          <div className="ide-header-actions">
            {selectedDir && (
              <button
                type="button"
                className="ide-icon-btn"
                title="Show all files"
                onClick={() => patchExplorer({ selectedDir: "" })}
              >
                All
              </button>
            )}
            <button
              type="button"
              className="ide-icon-btn"
              title="Expand all directories"
              aria-label="Expand all directories"
              onClick={expandAllDirs}
            >
              ▾▾
            </button>
            <button
              type="button"
              className="ide-icon-btn"
              title="Collapse all directories"
              aria-label="Collapse all directories"
              onClick={collapseAllDirs}
            >
              ▸▸
            </button>
          </div>
        </div>

        <div className="ide-subsearch-wrap">
          <input
            type="search"
            className="ui-input ide-subsearch"
            value={dirQuery}
            onChange={(e) => patchExplorer({ dirQuery: e.target.value })}
            placeholder="Search directories..."
            aria-label="Search directories"
          />
        </div>

        <div className="ide-pane-body">
          <button
            type="button"
            className={`ide-tree-root-btn${
              selectedDir === "" ? " ide-tree-row-active" : ""
            }`}
            onClick={() => patchExplorer({ selectedDir: "" })}
          >
            All files ({(extractedFiles || []).length})
          </button>
          {treeNodes.length > 0 && (
            <ul className="ide-tree-list">
              {treeNodes.map((node) => (
                <DirectoryTreeNode
                  key={node.path}
                  node={node}
                  depth={0}
                  selectedDir={selectedDir}
                  expandedDirs={expandedDirs}
                  onToggleExpand={toggleExpand}
                  onSelectDir={(dir) => patchExplorer({ selectedDir: dir })}
                />
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Middle Pane: Extracted Files */}
      <div className="ide-pane ide-pane-files">
        <div className="ide-pane-header">
          <span>Extracted Files</span>
          {selectedDir && (
            <span className="ide-dir-chip" title={selectedDir}>
              /{selectedDir}
            </span>
          )}
        </div>

        <div className="ide-file-controls">
          <input
            type="search"
            className="ui-input ide-subsearch"
            value={fileQuery}
            onChange={(e) => patchExplorer({ fileQuery: e.target.value })}
            placeholder={`Filter files... (${filteredFiles.length})`}
            aria-label="Filter extracted files"
          />
          {categoryPills.length > 1 && (
            <div className="ide-filter-pills">
              {categoryPills.map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  className={`ide-pill${
                    activeCategory === pill.id ? " ide-pill-active" : ""
                  }`}
                  onClick={() => patchExplorer({ activeCategory: pill.id })}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="ide-pane-body">
          {filteredFiles.length === 0 ? (
            <p className="ide-empty-note">No files match the current filter.</p>
          ) : (
            <ul className="ide-file-list">
              {filteredFiles.map((file) => {
                const isSelected = selectedFile?.path === file.path;
                const badge = getFileBadge(file.extension);
                return (
                  <li key={file.path}>
                    <button
                      type="button"
                      className={`ide-file-row${
                        isSelected ? " ide-file-row-active" : ""
                      }`}
                      onClick={() => {
                        setCopied(false);
                        onSelectFile(file);
                      }}
                      title={file.path}
                    >
                      <span
                        className="ide-file-badge"
                        style={{
                          backgroundColor: badge.bg,
                          color: badge.color,
                        }}
                        aria-hidden="true"
                      >
                        {badge.label}
                      </span>
                      <span className="ide-file-info">
                        <span className="ide-file-name">{file.path}</span>
                        <span className="ide-file-submeta">
                          {file.language || file.extension || "Text"} ·{" "}
                          {formatBytes(file.size_bytes)}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Right Pane: Code Preview */}
      <div className="ide-pane ide-pane-preview">
        {selectedFile ? (
          <>
            <div className="ide-preview-header">
              <div className="ide-preview-title-group">
                {selectedBadge && (
                  <span
                    className="ide-file-badge"
                    style={{
                      backgroundColor: selectedBadge.bg,
                      color: selectedBadge.color,
                    }}
                    aria-hidden="true"
                  >
                    {selectedBadge.label}
                  </span>
                )}
                <div className="ide-preview-text">
                  <strong className="ide-preview-path" title={selectedFile.path}>
                    {selectedFile.path}
                  </strong>
                  <span
                    className="ide-preview-submeta"
                    title={`${selectedFile.size_bytes} B`}
                  >
                    {selectedFile.language || selectedFile.extension || "Text"} ·{" "}
                    {selectedFile.size_bytes.toLocaleString()} B
                  </span>
                </div>
              </div>

              <div className="ide-preview-actions">
                <button
                  type="button"
                  className="ide-action-btn"
                  onClick={handleCopyCode}
                >
                  {copied ? "Copied" : "Copy"}
                </button>
                {githubFileUrl && (
                  <a
                    href={githubFileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="ide-action-btn"
                  >
                    Open in GitHub
                  </a>
                )}
              </div>
            </div>

            <div className="ide-preview-body">
              <div
                className="ide-code-table"
                role="region"
                aria-label="File content"
              >
                {previewLines.map((line, index) => (
                  <div key={index} className="ide-code-line">
                    <span className="ide-line-num" aria-hidden="true">
                      {index + 1}
                    </span>
                    <span className="ide-line-text">{line || " "}</span>
                  </div>
                ))}
              </div>
            </div>
          </>
        ) : (
          <div className="ide-empty-preview">
            <p>Select a file from the list to inspect its contents.</p>
          </div>
        )}
      </div>
    </div>
  );
}
