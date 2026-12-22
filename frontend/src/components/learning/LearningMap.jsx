import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import "./LearningMap.css";

function getModuleState(mod, unlockedSet, completedSet, activeLessonId) {
  const lessons = mod.lessons || [];
  if (lessons.length > 0 && lessons.every((l) => completedSet.has(l.id))) {
    return "completed";
  }
  if (lessons.some((l) => l.id === activeLessonId)) {
    return "current";
  }
  if (lessons.some((l) => unlockedSet.has(l.id))) {
    return "available";
  }
  return "locked";
}

function getStateBadgeVariant(state) {
  if (state === "completed") return "success";
  if (state === "current" || state === "available") return "accent";
  return "neutral";
}

function getStateLabel(state) {
  if (state === "completed") return "Completed";
  if (state === "current") return "Current";
  if (state === "available") return "Available";
  return "Locked";
}

function resolveModulePrerequisites(modules, concepts) {
  const byId = new Map(modules.map((m) => [m.id, m]));
  const hasExplicit = modules.some(
    (m) => (m.prerequisites || []).some((p) => byId.has(p))
  );
  if (hasExplicit) {
    const map = new Map();
    for (const m of modules) {
      map.set(
        m.id,
        (m.prerequisites || []).filter((p) => byId.has(p))
      );
    }
    return map;
  }

  // Derive module prerequisites from deterministic concept prerequisites when AI omitted them.
  const conceptToModule = new Map();
  for (const m of modules) {
    for (const cid of m.concepts_covered || []) {
      if (!conceptToModule.has(cid)) {
        conceptToModule.set(cid, m.id);
      }
    }
  }
  const conceptById = new Map((concepts || []).map((c) => [c.id, c]));
  const derived = new Map();
  for (let idx = 0; idx < modules.length; idx += 1) {
    const m = modules[idx];
    const prereqMods = new Set();
    for (const cid of m.concepts_covered || []) {
      const c = conceptById.get(cid);
      for (const pCid of c?.prerequisites || []) {
        const pModId = conceptToModule.get(pCid);
        if (pModId && pModId !== m.id) {
          prereqMods.add(pModId);
        }
      }
    }
    if (prereqMods.size === 0 && idx > 0) {
      prereqMods.add(modules[idx - 1].id);
    }
    derived.set(m.id, [...prereqMods]);
  }
  return derived;
}

function computeModuleTiers(modules, prereqMap) {
  const byId = new Map(modules.map((m) => [m.id, m]));
  const depthCache = new Map();

  const getDepth = (id, visiting = new Set()) => {
    if (depthCache.has(id)) {
      return depthCache.get(id);
    }
    if (visiting.has(id)) {
      return 0;
    }
    visiting.add(id);
    const prereqs = (prereqMap.get(id) || []).filter((p) => byId.has(p));
    const depth =
      prereqs.length === 0
        ? 0
        : 1 + Math.max(...prereqs.map((p) => getDepth(p, visiting)));
    visiting.delete(id);
    depthCache.set(id, depth);
    return depth;
  };

  const maxDepth = modules.reduce(
    (max, mod) => Math.max(max, getDepth(mod.id)),
    0
  );
  const tiers = Array.from({ length: maxDepth + 1 }, () => []);
  for (const mod of modules) {
    tiers[getDepth(mod.id)].push(mod);
  }
  return tiers;
}

export function LearningMap({
  modules,
  concepts,
  unlockedSet,
  completedSet,
  activeLessonId,
  selectedModuleId,
  onSelectModule,
  onOpenModule,
  fileMap,
  onSelectFile,
}) {
  const stageRef = useRef(null);
  const nodeRefs = useRef(new Map());
  const [edges, setEdges] = useState([]);
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });

  const prereqMap = useMemo(
    () => resolveModulePrerequisites(modules || [], concepts || []),
    [modules, concepts]
  );

  const tiers = useMemo(
    () => computeModuleTiers(modules || [], prereqMap),
    [modules, prereqMap]
  );

  const moduleStates = useMemo(() => {
    const map = new Map();
    for (const mod of modules || []) {
      map.set(
        mod.id,
        getModuleState(mod, unlockedSet, completedSet, activeLessonId)
      );
    }
    return map;
  }, [modules, unlockedSet, completedSet, activeLessonId]);

  const moduleById = useMemo(
    () => new Map((modules || []).map((m) => [m.id, m])),
    [modules]
  );

  const selectedModule =
    moduleById.get(selectedModuleId) || (modules && modules[0]) || null;
  const selectedState = selectedModule
    ? moduleStates.get(selectedModule.id)
    : "locked";

  useLayoutEffect(() => {
    const measureEdges = () => {
      const stageEl = stageRef.current;
      if (!stageEl) {
        return;
      }
      const stageRect = stageEl.getBoundingClientRect();
      setStageSize({
        width: stageEl.scrollWidth,
        height: stageEl.scrollHeight,
      });

      const computed = [];
      for (const mod of modules || []) {
        const targetEl = nodeRefs.current.get(mod.id);
        if (!targetEl) {
          continue;
        }
        const targetRect = targetEl.getBoundingClientRect();
        const x2 = targetRect.left - stageRect.left + stageEl.scrollLeft;
        const y2 =
          targetRect.top -
          stageRect.top +
          stageEl.scrollTop +
          targetRect.height / 2;

        for (const prereqId of prereqMap.get(mod.id) || []) {
          const sourceEl = nodeRefs.current.get(prereqId);
          if (!sourceEl) {
            continue;
          }
          const sourceRect = sourceEl.getBoundingClientRect();
          const x1 = sourceRect.right - stageRect.left + stageEl.scrollLeft;
          const y1 =
            sourceRect.top -
            stageRect.top +
            stageEl.scrollTop +
            sourceRect.height / 2;

          const sourceState = moduleStates.get(prereqId);
          const targetState = moduleStates.get(mod.id);
          let edgeStatus = "locked";
          if (sourceState === "completed" && targetState !== "locked") {
            edgeStatus = "active";
          } else if (sourceState === "completed") {
            edgeStatus = "completed";
          } else if (targetState !== "locked") {
            edgeStatus = "active";
          }

          const dx = Math.max(28, Math.abs(x2 - x1) * 0.5);
          const path = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
          computed.push({
            id: `${prereqId}->${mod.id}`,
            path,
            status: edgeStatus,
          });
        }
      }
      setEdges(computed);
    };

    measureEdges();
    window.addEventListener("resize", measureEdges);
    return () => window.removeEventListener("resize", measureEdges);
  }, [modules, tiers, moduleStates, prereqMap]);

  const firstUnlockedLessonInSelected =
    selectedModule?.lessons?.find((l) => unlockedSet.has(l.id)) || null;

  return (
    <div className="lp-map-layout">
      {/* Left/Center: Interactive Branching Module Map */}
      <Card className="lp-map-canvas-card">
        <div className="lp-map-legend">
          <span className="lp-legend-item">
            <span className="lp-dot lp-dot-completed" /> Completed
          </span>
          <span className="lp-legend-item">
            <span className="lp-dot lp-dot-current" /> Current
          </span>
          <span className="lp-legend-item">
            <span className="lp-dot lp-dot-available" /> Available
          </span>
          <span className="lp-legend-item">
            <span className="lp-dot lp-dot-locked" /> Locked
          </span>
        </div>

        <div className="lp-map-viewport">
          <div
            className="lp-map-stage"
            ref={stageRef}
            style={{ position: "relative", minWidth: "100%", padding: "24px" }}
          >
            {stageSize.width > 0 && stageSize.height > 0 && (
              <svg
                className="lp-map-svg"
                style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
                width={stageSize.width}
                height={stageSize.height}
                aria-hidden="true"
              >
                <defs>
                  <marker
                    id="arrow-locked"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#334155" />
                  </marker>
                  <marker
                    id="arrow-active"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#3b82f6" />
                  </marker>
                  <marker
                    id="arrow-completed"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#22c55e" />
                  </marker>
                </defs>
                {edges.map((edge) => {
                  const strokeColor =
                    edge.status === "completed"
                      ? "#22c55e"
                      : edge.status === "active"
                        ? "#3b82f6"
                        : "#334155";
                  return (
                    <path
                      key={edge.id}
                      d={edge.path}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth={2}
                      strokeDasharray={
                        edge.status === "locked" ? "4 4" : undefined
                      }
                      markerEnd={`url(#arrow-${edge.status})`}
                    />
                  );
                })}
              </svg>
            )}

            <div className="lp-map-tiers">
              {tiers.map((tierModules, tIdx) => (
                <div key={tIdx} className="lp-map-tier-col">
                  <span className="lp-tier-label">Stage {tIdx + 1}</span>
                  <div className="lp-tier-nodes">
                    {tierModules.map((mod) => {
                      const state = moduleStates.get(mod.id) || "locked";
                      const isSelected = selectedModule?.id === mod.id;
                      const doneCount = (mod.lessons || []).filter((l) =>
                        completedSet.has(l.id)
                      ).length;
                      const totalCount = (mod.lessons || []).length;

                      return (
                        <button
                          key={mod.id}
                          type="button"
                          ref={(el) => {
                            if (el) {
                              nodeRefs.current.set(mod.id, el);
                            } else {
                              nodeRefs.current.delete(mod.id);
                            }
                          }}
                          onClick={() => onSelectModule(mod.id)}
                          className={`lp-map-node lp-node-${state}${
                            isSelected ? " lp-node-selected" : ""
                          }`}
                        >
                          <div className="lp-node-top">
                            <Badge variant={getStateBadgeVariant(state)}>
                              {getStateLabel(state)}
                            </Badge>
                            <span className="muted-meta tabular-nums">
                              {doneCount}/{totalCount}
                            </span>
                          </div>
                          <strong className="lp-node-title">{mod.title}</strong>
                          <span className="lp-node-meta">
                            {mod.difficulty} · {totalCount}{" "}
                            {totalCount === 1 ? "lesson" : "lessons"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Card>

      {/* Right: Contextual Module Preview Panel */}
      <Card className="lp-map-preview" aria-label="Module Preview">
        {selectedModule ? (
          <div className="lp-preview-stack">
            <div className="card-header-row">
              <div>
                <span className="muted-meta">Selected Module</span>
                <h3 className="card-heading">{selectedModule.title}</h3>
              </div>
              <Badge variant={getStateBadgeVariant(selectedState)}>
                {getStateLabel(selectedState)}
              </Badge>
            </div>

            {(prereqMap.get(selectedModule.id) || []).length > 0 && (
              <div className="lp-preview-block">
                <span className="muted-meta">Prerequisites</span>
                <div className="lp-prereq-chips">
                  {(prereqMap.get(selectedModule.id) || []).map((pid) => {
                    const pMod = moduleById.get(pid);
                    return (
                      <button
                        key={pid}
                        type="button"
                        className="file-chip"
                        onClick={() => onSelectModule(pid)}
                      >
                        {pMod ? pMod.title : pid}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {selectedModule.learning_objectives.length > 0 && (
              <div className="lp-preview-block">
                <span className="muted-meta">Learning Objectives</span>
                <ul className="lp-objectives">
                  {selectedModule.learning_objectives.map((obj, idx) => (
                    <li key={idx}>{obj}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="lp-preview-block">
              <span className="muted-meta">
                Lessons ({selectedModule.lessons.length})
              </span>
              <div className="lp-lesson-pills">
                {selectedModule.lessons.map((lesson, idx) => {
                  const isCompleted = completedSet.has(lesson.id);
                  const isUnlocked = unlockedSet.has(lesson.id);
                  const label = isCompleted
                    ? "Completed"
                    : isUnlocked
                      ? "Unlocked"
                      : "Locked";
                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      disabled={!isUnlocked}
                      className={`lp-lesson-pill${
                        isCompleted ? " lp-lesson-done" : ""
                      }`}
                      onClick={() => onOpenModule(selectedModule.id, lesson.id)}
                    >
                      <span className="lp-lesson-pill-title">
                        {idx + 1}. {lesson.title}
                      </span>
                      <Badge
                        variant={
                          isCompleted
                            ? "success"
                            : isUnlocked
                              ? "accent"
                              : "neutral"
                        }
                      >
                        {label}
                      </Badge>
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedModule.relevant_files.length > 0 && (
              <div className="lp-preview-block">
                <span className="muted-meta">Relevant Repository Files</span>
                <div className="qa-refs">
                  {selectedModule.relevant_files.map((path) => {
                    const matched = fileMap.get(path);
                    return matched && onSelectFile ? (
                      <button
                        key={path}
                        type="button"
                        className="file-chip"
                        onClick={() => onSelectFile(matched)}
                      >
                        {path}
                      </button>
                    ) : (
                      <span key={path} className="file-chip">
                        {path}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="lp-preview-cta">
              {firstUnlockedLessonInSelected ? (
                <Button
                  variant="primary"
                  onClick={() =>
                    onOpenModule(
                      selectedModule.id,
                      firstUnlockedLessonInSelected.id
                    )
                  }
                >
                  Open Module Workspace
                </Button>
              ) : (
                <p className="muted-meta">
                  Complete prerequisite lessons to unlock this module.
                </p>
              )}
            </div>
          </div>
        ) : (
          <p className="muted-meta">Select a module node on the map.</p>
        )}
      </Card>
    </div>
  );
}
