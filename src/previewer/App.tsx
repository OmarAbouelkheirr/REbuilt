import { useCallback, useEffect, useMemo, useState } from 'react';
import { getTriangleBudget, STYLE_TOKENS } from '../style/tokens';
import type { GraphicsQualityPreset } from '../style/graphicsPresets';
import { SceneCanvas } from './SceneCanvas';
import { WORLD_LOCATIONS, type WorldLocationId } from './sceneOptions';
import type { AssetCatalogData, CameraPreset, CatalogAsset } from './types';
import type { LivingWorldSim } from '../sim/sandboxWorld';
import { usePreviewerStore } from './previewerStore';

function formatBytes(bytes: number): string {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function statusClass(status: string): string {
  if (status === 'Game Ready' || status === 'Model Approved' || status === 'Reference Approved')
    return 'badge-ok';
  if (status.startsWith('Awaiting')) return 'badge-warn';
  if (status === 'Planned') return 'badge-muted';
  return 'badge-info';
}

export function App() {
  const [catalog, setCatalog] = useState<AssetCatalogData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const selectedId = usePreviewerStore((st) => st.selectedId);
  const setSelectedId = usePreviewerStore((st) => st.setSelectedId);
  const mode = usePreviewerStore((st) => st.mode);
  const setMode = usePreviewerStore((st) => st.setMode);
  const worldLocation = usePreviewerStore((st) => st.worldLocation);
  const setWorldLocation = usePreviewerStore((st) => st.setWorldLocation);
  const categoryFilter = usePreviewerStore((st) => st.categoryFilter);
  const setCategoryFilter = usePreviewerStore((st) => st.setCategoryFilter);
  const phaseFilter = usePreviewerStore((st) => st.phaseFilter);
  const setPhaseFilter = usePreviewerStore((st) => st.setPhaseFilter);
  const statusFilter = usePreviewerStore((st) => st.statusFilter);
  const setStatusFilter = usePreviewerStore((st) => st.setStatusFilter);
  const search = usePreviewerStore((st) => st.search);
  const setSearch = usePreviewerStore((st) => st.setSearch);
  const preset = usePreviewerStore((st) => st.preset);
  const setPreset = usePreviewerStore((st) => st.setPreset);
  const presetTrigger = usePreviewerStore((st) => st.presetTrigger);
  const setPresetTrigger = usePreviewerStore((st) => st.setPresetTrigger);
  const showGrid = usePreviewerStore((st) => st.showGrid);
  const setShowGrid = usePreviewerStore((st) => st.setShowGrid);
  const showScaleRefs = usePreviewerStore((st) => st.showScaleRefs);
  const setShowScaleRefs = usePreviewerStore((st) => st.setShowScaleRefs);
  const showOutline = usePreviewerStore((st) => st.showOutline);
  const setShowOutline = usePreviewerStore((st) => st.setShowOutline);
  const showGraybox = usePreviewerStore((st) => st.showGraybox);
  const setShowGraybox = usePreviewerStore((st) => st.setShowGraybox);
  const showLivingWorld = usePreviewerStore((st) => st.showLivingWorld);
  const setShowLivingWorld = usePreviewerStore((st) => st.setShowLivingWorld);
  const showPhase2Preview = usePreviewerStore((st) => st.showPhase2Preview);
  const setShowPhase2Preview = usePreviewerStore((st) => st.setShowPhase2Preview);
  const showPhase3Preview = usePreviewerStore((st) => st.showPhase3Preview);
  const setShowPhase3Preview = usePreviewerStore((st) => st.setShowPhase3Preview);
  const [liveSim, setLiveSim] = useState<LivingWorldSim | null>(null);
  const selectedEntity = usePreviewerStore((st) => st.selectedEntity);
  const setSelectedEntity = usePreviewerStore((st) => st.setSelectedEntity);
  const [, setHudPulse] = useState(0);
  const simPaused = usePreviewerStore((st) => st.simPaused);
  const setSimPaused = usePreviewerStore((st) => st.setSimPaused);
  const simSpeed = usePreviewerStore((st) => st.simSpeed);
  const setSimSpeed = usePreviewerStore((st) => st.setSimSpeed);
  const qualityPreset = usePreviewerStore((st) => st.qualityPreset);
  const setQualityPreset = usePreviewerStore((st) => st.setQualityPreset);
  const handleQualityChange = useCallback((next: GraphicsQualityPreset) => {
    setQualityPreset(next);
    try {
      window.localStorage.setItem('reboot-quality-preset', next);
    } catch {
      // ignore storage errors
    }
  }, [setQualityPreset]);
  const cameraFocusTarget = usePreviewerStore((st) => st.cameraFocusTarget);
  const setCameraFocusTarget = usePreviewerStore((st) => st.setCameraFocusTarget);
  const handleSimReady = useCallback((sim: LivingWorldSim) => {
    setLiveSim(sim);
    setHudPulse((n) => n + 1);
  }, []);
  const handleHudPulse = useCallback(() => {
    setHudPulse((n) => n + 1);
  }, []);
  const showReferenceCandidates = usePreviewerStore((st) => st.showReferenceCandidates);
  const setShowReferenceCandidates = usePreviewerStore((st) => st.setShowReferenceCandidates);
  const visualState = usePreviewerStore((st) => st.visualState);
  const setVisualState = usePreviewerStore((st) => st.setVisualState);
  const activeClip = usePreviewerStore((st) => st.activeClip);
  const setActiveClip = usePreviewerStore((st) => st.setActiveClip);
  const availableClips = usePreviewerStore((st) => st.availableClips);
  const setAvailableClips = usePreviewerStore((st) => st.setAvailableClips);
  const turntable = usePreviewerStore((st) => st.turntable);
  const setTurntable = usePreviewerStore((st) => st.setTurntable);
  const showSideBySide = usePreviewerStore((st) => st.showSideBySide);
  const setShowSideBySide = usePreviewerStore((st) => st.setShowSideBySide);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (mode !== 'world' || !showLivingWorld) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (liveSim) {
          liveSim.paused = !liveSim.paused;
          setSimPaused(liveSim.paused);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, showLivingWorld, liveSim, setSimPaused]);

  useEffect(() => {
    fetch('/catalog/asset-catalog.json', { cache: 'no-store' })
      .then((r) => {
        if (!r.ok) throw new Error(`Failed to load catalog (${r.status})`);
        return r.json() as Promise<AssetCatalogData>;
      })
      .then((data) => {
        const params = new URLSearchParams(window.location.search);
        const previewGlb = params.get('previewGlb');
        if (previewGlb && previewGlb.startsWith('/')) {
          const previewName = params.get('previewName') ?? 'WIP Gate 2 Preview';
          const wipAsset: CatalogAsset = {
            id: '__wip-preview__',
            name: previewName,
            category: 'environment',
            phase: 'validation',
            disposable: true,
            status: 'Awaiting Model Approval',
            brief: '',
            references: { active: null, history: [] },
            approvals: {
              reference: { approved: false, refPath: null, refSha256: null, approvedAt: null, notes: null },
              model: { approved: false, revisionId: null, renderPaths: [], approvedAt: null, notes: null },
            },
            kiln: {
              projectId: 'reboot',
              collection: 'project',
              assetId: null,
              activeRevisionId: null,
              sourcePath: null,
            },
            revisions: [],
            export: {
              rawGlbPath: null,
              optimizedGlbPath: null,
              publicUrl: previewGlb,
              bytesRaw: 0,
              bytesOptimized: 0,
              triangles: 0,
              dimensions: null,
              materials: [],
              namedNodes: [],
              animations: [],
              collider: 'box',
            },
            thirdParty: {
              isThirdParty: false,
              sourcePack: null,
              originalFile: null,
              author: null,
              license: null,
              licenseUrl: null,
              adaptations: null,
            },
            createdAt: '',
            updatedAt: '',
          };
          data = { ...data, assets: [wipAsset, ...data.assets] };
          setCatalog(data);
          setSelectedId(wipAsset.id);
          return;
        }
        setCatalog(data);
        const reqAsset = params.get('asset');
        if (reqAsset && data.assets.some((a) => a.id === reqAsset)) {
          setSelectedId(reqAsset);
        } else if (data.assets.length > 0) {
          const firstWithGlb = data.assets.find((a) => a.export.publicUrl) ?? data.assets[0];
          setSelectedId(firstWithGlb.id);
        }
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, [setSelectedId]);

  const categories = useMemo(() => Object.keys(STYLE_TOKENS.geometry.triangleBudgets), []);

  const filteredAssets = useMemo(() => {
    if (!catalog) return [];
    return catalog.assets.filter((a) => {
      if (categoryFilter !== 'all' && a.category !== categoryFilter) return false;
      if (phaseFilter !== 'all' && a.phase !== phaseFilter) return false;
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (search && !`${a.name} ${a.id} ${a.category}`.toLowerCase().includes(search.toLowerCase()))
        return false;
      return true;
    });
  }, [catalog, categoryFilter, phaseFilter, statusFilter, search]);

  const selectedAsset: CatalogAsset | null = useMemo(() => {
    if (!catalog) return null;
    return catalog.assets.find((a) => a.id === selectedId) ?? filteredAssets[0] ?? null;
  }, [catalog, selectedId, filteredAssets]);

  const handleAnimationsReady = useCallback((names: string[]) => {
    setAvailableClips((prev) =>
      prev.length === names.length && prev.every((v, idx) => v === names[idx]) ? prev : names,
    );
    if (names.length === 0) {
      setActiveClip((prev) => (prev === null ? prev : null));
    } else {
      setActiveClip((prev) =>
        prev && names.includes(prev) ? prev : names.includes('Idle_Loop') ? 'Idle_Loop' : names[0],
      );
    }
  }, [setActiveClip, setAvailableClips]);

  const triggerPreset = (next: CameraPreset) => {
    setPreset(next);
    setPresetTrigger((n) => n + 1);
  };

  const activeRevision = selectedAsset?.revisions.find(
    (revision) => revision.revisionId === selectedAsset.kiln.activeRevisionId,
  );
  const reviewFiles = activeRevision?.artifactPaths?.filter((path) => path.startsWith('public/')) ?? [];
  const budgetRange = selectedAsset ? getTriangleBudget(selectedAsset.category) : null;
  const budgetPct =
    selectedAsset && budgetRange && selectedAsset.export.triangles
      ? Math.min(100, Math.round((selectedAsset.export.triangles / budgetRange[1]) * 100))
      : 0;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-tag">REBOOT</span>
          <h1>3D Asset Previewer</h1>
          <span className="brand-sub">Isometric RTS Rig · Style v{STYLE_TOKENS.version}</span>
        </div>

        <div className="toolbar">
          <div className="segmented">
            <button className={mode === 'world' ? 'active' : ''} onClick={() => setMode('world')}>
              World Map
            </button>
            <button className={mode === 'single' ? 'active' : ''} onClick={() => setMode('single')}>
              Single Asset
            </button>
            <button className={mode === 'combined' ? 'active' : ''} onClick={() => setMode('combined')}>
              Combined Scene ({filteredAssets.filter((a) => a.export.publicUrl).length})
            </button>
          </div>

          {mode === 'world' && (
            <div className="segmented">
              {(Object.keys(WORLD_LOCATIONS) as WorldLocationId[]).map((locId) => (
                <button
                  key={locId}
                  className={worldLocation === locId ? 'active' : ''}
                  onClick={() => {
                    setWorldLocation(locId);
                    setPresetTrigger((n) => n + 1);
                  }}
                >
                  {WORLD_LOCATIONS[locId].label}
                </button>
              ))}
            </div>
          )}

          <div className="segmented">
            <button onClick={() => triggerPreset('iso-fr')} title="Isometric Front-Right">
              Iso FR
            </button>
            <button onClick={() => triggerPreset('iso-fl')} title="Isometric Front-Left">
              Iso FL
            </button>
            <button onClick={() => triggerPreset('iso-bl')} title="Isometric Back-Left">
              Iso BL
            </button>
            <button onClick={() => triggerPreset('iso-br')} title="Isometric Back-Right">
              Iso BR
            </button>
            <button onClick={() => triggerPreset('top')} title="Top-Down Footprint">
              Top
            </button>
          </div>

          <div className="toggles">
            <label>
              <input
                type="checkbox"
                checked={showOutline}
                onChange={(e) => setShowOutline(e.target.checked)}
              />{' '}
              Outlines
            </label>
            {mode === 'world' && (
              <>
                <label title="Toggle interactive populated Living Settlement Sandbox (default ON at /)">
                  <input
                    type="checkbox"
                    checked={showLivingWorld}
                    onChange={(e) => {
                      setShowLivingWorld(e.target.checked);
                      if (!e.target.checked) {
                        setShowPhase2Preview(false);
                        setShowPhase3Preview(false);
                      }
                    }}
                  />{' '}
                  Living World
                </label>
                <label title="Toggle provisional developed-settlement building grayboxes (scale & layout validation only)">
                  <input
                    type="checkbox"
                    checked={showGraybox}
                    onChange={(e) => setShowGraybox(e.target.checked)}
                  />{' '}
                  Graybox Layout
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={showReferenceCandidates}
                    onChange={(event) => setShowReferenceCandidates(event.target.checked)}
                  />
                  Reference Candidates
                </label>
              </>
            )}
            {mode === 'single' && (
              <div
                className="segmented"
                title="Visual state preview (Operational / Inactive / Damaged / Construction)"
              >
                {(['operational', 'inactive', 'damaged', 'construction'] as const).map((st) => (
                  <button
                    key={st}
                    className={visualState === st ? 'active' : ''}
                    onClick={() => setVisualState(st)}
                  >
                    {st[0].toUpperCase() + st.slice(1)}
                  </button>
                ))}
              </div>
            )}
            <label>
              <input
                type="checkbox"
                checked={showScaleRefs}
                onChange={(e) => setShowScaleRefs(e.target.checked)}
              />{' '}
              Scale (1.8m)
            </label>
            <label>
              <input type="checkbox" checked={showGrid} onChange={(e) => setShowGrid(e.target.checked)} /> 4m
              RTS Grid
            </label>
            <label>
              <input type="checkbox" checked={turntable} onChange={(e) => setTurntable(e.target.checked)} />{' '}
              Spin
            </label>
            <label>
              <input
                type="checkbox"
                checked={showSideBySide}
                onChange={(e) => setShowSideBySide(e.target.checked)}
              />{' '}
              Ref Compare
            </label>
          </div>
        </div>
      </header>

      <div className="workspace" style={mode === 'world' ? { gridTemplateColumns: '1fr' } : undefined}>
        {mode !== 'world' && (
          <aside className="sidebar">
            <div className="panel-title">Asset Library ({filteredAssets.length})</div>

            <input
              className="search-input"
              placeholder="Filter by name or id..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />

            <div className="filter-grid">
              <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
                <option value="all">All Categories</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select value={phaseFilter} onChange={(e) => setPhaseFilter(e.target.value)}>
                <option value="all">All Phases</option>
                {(catalog?.phases ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id}
                  </option>
                ))}
              </select>

              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="all">All Statuses</option>
                {(catalog?.statuses ?? []).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            {error && <div className="empty-box error">{error}</div>}

            <div className="asset-list">
              {filteredAssets.length === 0 ? (
                <div className="empty-box">
                  No assets match the current filter. Production phases await your approval before asset
                  generation begins.
                </div>
              ) : (
                filteredAssets.map((asset) => (
                  <button
                    key={asset.id}
                    className={`asset-card ${selectedAsset?.id === asset.id ? 'selected' : ''}`}
                    onClick={() => setSelectedId(asset.id)}
                  >
                    <div className="asset-card-head">
                      <strong>{asset.name}</strong>
                      {asset.disposable && <span className="badge badge-muted">TEST</span>}
                      {asset.thirdParty.isThirdParty && <span className="badge badge-info">PACK</span>}
                    </div>
                    <div className="asset-card-meta">
                      <span>{asset.category}</span>
                      <span>·</span>
                      <span>{asset.phase}</span>
                    </div>
                    <div className="asset-card-foot">
                      <span className={`badge ${statusClass(asset.status)}`}>{asset.status}</span>
                      {asset.export.triangles > 0 && (
                        <span className="tris">{asset.export.triangles} tris</span>
                      )}
                    </div>
                  </button>
                ))
              )}
            </div>
          </aside>
        )}

        <main className={`viewport-area ${mode !== 'world' && showSideBySide ? 'split' : ''}`}>
          <div className="canvas-pane">
            <SceneCanvas
              mode={mode}
              worldLocation={worldLocation}
              selectedAsset={selectedAsset}
              combinedAssets={filteredAssets}
              onSelectAsset={(a) => setSelectedId(a.id)}
              preset={preset}
              presetTrigger={presetTrigger}
              showGrid={showGrid}
              showScaleRefs={showScaleRefs}
              showOutline={showOutline}
              showGraybox={showGraybox}
              showLivingWorld={showLivingWorld}
              showPhase2Preview={showPhase2Preview}
              showPhase3Preview={showPhase3Preview}
              showReferenceCandidates={showReferenceCandidates}
              catalogAssets={catalog?.assets ?? []}
              visualState={visualState}
              activeClip={activeClip}
              onAnimationsReady={handleAnimationsReady}
              turntable={turntable}
              selectedEntity={selectedEntity}
              onSelectEntity={setSelectedEntity}
              onSimReady={handleSimReady}
              onHudPulse={handleHudPulse}
              cameraFocusTarget={cameraFocusTarget}
              qualityPreset={qualityPreset}
            />
            {mode === 'world' &&
              showLivingWorld &&
              liveSim &&
              (() => {
                const sim = liveSim;
                const snap = sim.getSnapshot();
                const selUnit = selectedEntity?.kind === 'unit' ? sim.getUnit(selectedEntity.id) : undefined;
                const selVeh =
                  selectedEntity?.kind === 'vehicle' ? sim.getVehicle(selectedEntity.id) : undefined;
                const selBld =
                  selectedEntity?.kind === 'building' ? sim.getBuilding(selectedEntity.id) : undefined;
                const selProp = selectedEntity?.kind === 'prop' ? sim.getProp(selectedEntity.id) : undefined;
                return (
                  <>
                    <div className="living-hud-bar">
                      <div className="living-hud-group">
                        <span className="hud-stat">
                          Grid <strong>+{snap.totalPowerProducedKw}</strong> / -{snap.totalPowerConsumedKw} kW
                        </span>
                        <span>·</span>
                        <span className="hud-stat-amber">
                          Cargo <strong>{snap.storedResources}</strong>
                        </span>
                        <span>·</span>
                        <span>
                          Crew <strong>{sim.units.length}</strong> (16 Variants) · Vehicles{' '}
                          <strong>{sim.vehicles.length}</strong>
                        </span>
                      </div>
                      <div className="living-hud-group">
                        <button
                          className={simPaused ? 'active' : ''}
                          onClick={() => {
                            sim.paused = !sim.paused;
                            setSimPaused(sim.paused);
                          }}
                        >
                          {simPaused ? 'Resume (Space)' : 'Pause (Space)'}
                        </button>
                        <button
                          className={simSpeed === 1 ? 'active' : ''}
                          onClick={() => {
                            sim.simSpeed = 1;
                            setSimSpeed(1);
                          }}
                        >
                          1×
                        </button>
                        <button
                          className={simSpeed === 2 ? 'active' : ''}
                          onClick={() => {
                            sim.simSpeed = 2;
                            setSimSpeed(2);
                          }}
                        >
                          2×
                        </button>
                        <span>·</span>
                        {(['low', 'medium', 'high'] as const).map((q) => (
                          <button
                            key={q}
                            className={qualityPreset === q ? 'active' : ''}
                            title={`Graphics quality preset: ${q}`}
                            onClick={() => handleQualityChange(q)}
                          >
                            {q[0].toUpperCase() + q.slice(1)}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="living-roster" title="Quick-select any character variant or vehicle">
                      {sim.units.map((u) => (
                        <button
                          key={u.id}
                          className={`roster-pill ${selectedEntity?.kind === 'unit' && selectedEntity.id === u.id ? 'active' : ''}`}
                          onClick={() => {
                            setSelectedEntity({ kind: 'unit', id: u.id });
                            setCameraFocusTarget({ x: u.x, z: u.z, ts: Date.now() });
                          }}
                        >
                          {u.name.split(' (')[0]}
                        </button>
                      ))}
                      {sim.vehicles.map((v) => (
                        <button
                          key={v.id}
                          className={`roster-pill ${selectedEntity?.kind === 'vehicle' && selectedEntity.id === v.id ? 'active' : ''}`}
                          onClick={() => {
                            setSelectedEntity({ kind: 'vehicle', id: v.id });
                            setCameraFocusTarget({ x: v.x, z: v.z, ts: Date.now() });
                          }}
                        >
                          {v.name}
                        </button>
                      ))}
                    </div>

                    {(selUnit || selVeh || selBld || selProp) && (
                      <div className="living-inspector">
                        {selUnit && (
                          <>
                            <h3>{selUnit.name}</h3>
                            <div className="mono-id">
                              {selUnit.role} · {selUnit.assetId}
                            </div>
                            <div>
                              Action: <strong>{selUnit.clip}</strong> · {selUnit.statusText}
                            </div>
                            <div className="muted" style={{ marginTop: 4 }}>
                              Right-click ground to walk (Shift+Right-click run). Right-click building,
                              terminal, resource, or crew to interact.
                            </div>
                            <div className="living-inspector-actions">
                              <button
                                className="primary"
                                onClick={() =>
                                  setCameraFocusTarget({ x: selUnit.x, z: selUnit.z, ts: Date.now() })
                                }
                              >
                                Focus
                              </button>
                              <button
                                onClick={() => {
                                  sim.commandMove(selUnit.id, 11.4, 11.5, true);
                                  handleHudPulse();
                                }}
                              >
                                Jog to Plaza
                              </button>
                              <button
                                onClick={() => {
                                  sim.setUnitRoutineMode(
                                    selUnit.id,
                                    selUnit.id === 'hero-1' ? 'operate' : 'haul',
                                  );
                                  handleHudPulse();
                                }}
                              >
                                Auto Work
                              </button>
                            </div>
                          </>
                        )}
                        {selVeh && (
                          <>
                            <h3>{selVeh.name}</h3>
                            <div className="mono-id">
                              {selVeh.role} · {selVeh.assetId}
                            </div>
                            <div>
                              Speed: <strong>{selVeh.speed.toFixed(1)} m/s</strong> · Cargo:{' '}
                              <strong>{selVeh.cargoLoaded ? selVeh.cargoItem : 'Empty'}</strong>
                            </div>
                            <div className="muted" style={{ marginTop: 4 }}>
                              Right-click road or terrain to drive manually.
                            </div>
                            <div className="living-inspector-actions">
                              <button
                                className="primary"
                                onClick={() =>
                                  setCameraFocusTarget({ x: selVeh.x, z: selVeh.z, ts: Date.now() })
                                }
                              >
                                Focus
                              </button>
                              <button
                                onClick={() => {
                                  selVeh.cargoLoaded = !selVeh.cargoLoaded;
                                  handleHudPulse();
                                }}
                              >
                                Toggle Cargo
                              </button>
                              <button
                                onClick={() => {
                                  selVeh.path = [];
                                  selVeh.waitTimer = 0.2;
                                  handleHudPulse();
                                }}
                              >
                                Resume Loop
                              </button>
                            </div>
                          </>
                        )}
                        {selBld && (
                          <>
                            <h3>{selBld.name}</h3>
                            <div className="mono-id">
                              {selBld.category} · {selBld.id}
                            </div>
                            <div>
                              State: <strong>{selBld.state}</strong> · {selBld.statusText}
                            </div>
                            <div className="living-inspector-actions">
                              <button
                                className="primary"
                                onClick={() => {
                                  sim.toggleBuildingState(selBld.id);
                                  handleHudPulse();
                                }}
                              >
                                {selBld.state === 'constructing'
                                  ? 'Advance Assembly'
                                  : selBld.state === 'operational'
                                    ? 'Set Standby'
                                    : 'Power Online'}
                              </button>
                              <button
                                onClick={() => {
                                  sim.commandInteractBuilding('hero-1', selBld.id);
                                  handleHudPulse();
                                }}
                              >
                                Send Hero
                              </button>
                            </div>
                          </>
                        )}
                        {selProp && (
                          <>
                            <h3>{selProp.name}</h3>
                            <div className="mono-id">
                              {selProp.kind} · {selProp.assetId}
                            </div>
                            <div>
                              Status: <strong>{selProp.statusText}</strong>
                              {selProp.kind === 'resource' ? ` (Qty ${selProp.quantity})` : ''}
                            </div>
                            <div className="living-inspector-actions">
                              <button
                                className="primary"
                                onClick={() => {
                                  sim.togglePropActive(selProp.id);
                                  handleHudPulse();
                                }}
                              >
                                {selProp.kind === 'tool'
                                  ? 'Toggle Light / Pulse'
                                  : selProp.kind === 'terminal'
                                    ? 'Run Diagnostic Pulse'
                                    : 'Ping Stockpile'}
                              </button>
                              <button
                                onClick={() => {
                                  sim.commandInteractProp('hero-1', selProp.id);
                                  handleHudPulse();
                                }}
                              >
                                Send Hero
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </>
                );
              })()}
            {mode === 'single' && selectedAsset && !selectedAsset.export.publicUrl && (
              <div className="viewport-overlay">
                <p>
                  {reviewFiles.length ? 'Review files for' : 'No exported GLB yet for'}{' '}
                  <strong>{selectedAsset.name}</strong>.
                </p>
                <span>Status: {selectedAsset.status}</span>
                {reviewFiles.length > 0 && (
                  <ul>
                    {reviewFiles.map((path) => (
                      <li key={path}>
                        <a href={path.slice('public'.length)} target="_blank" rel="noreferrer">
                          {path.split('/').at(-1)}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            <div className="camera-hint">
              {mode === 'world'
                ? showLivingWorld
                  ? 'Left-Click: Select · Right-Click Ground/Object: Command Unit/Vehicle · Middle-Drag / WASD: Pan · Scroll: Zoom · Space: Pause'
                  : 'WASD / Arrows or Right-Drag: Pan Map · Scroll: Zoom · Left-Drag: Orbit · 560×560m REBOOT World Map (376×376m Playable)'
                : 'Drag: Orbit · Right-Drag: Pan · Scroll: Zoom · Scale Ref: 1.8m Human + 1m Crate'}
            </div>
          </div>

          {mode !== 'world' && showSideBySide && (
            <section className="reference-pane">
              <div className="panel-title">Side-by-Side Reference Comparison</div>
              {selectedAsset?.references.active?.previewUrl ? (
                <div className="ref-card">
                  <img
                    src={selectedAsset.references.active.previewUrl}
                    alt={`${selectedAsset.name} reference`}
                  />
                  <div className="ref-caption">
                    <span>
                      Active Reference: <code>{selectedAsset.references.active.path}</code>
                    </span>
                    <span
                      className={`badge ${selectedAsset.approvals.reference.approved ? 'badge-ok' : 'badge-warn'}`}
                    >
                      {selectedAsset.approvals.reference.approved ? 'Gate 1 Approved' : 'Gate 1 Pending'}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="empty-box">
                  No individual reference image registered for this asset yet.
                  <br />
                  Primary REBOOT style authority:{' '}
                  <code>docs/style/references/01-base-overview.webp &amp; 03-industrial-yard.webp</code>
                </div>
              )}

              {selectedAsset && selectedAsset.revisions.some((r) => (r.renderUrls?.length ?? 0) > 0) && (
                <div className="ref-section">
                  <div className="sub-title">Kiln Multi-Angle Renders</div>
                  <div className="render-grid">
                    {selectedAsset.revisions.flatMap((rev) =>
                      (rev.renderUrls ?? []).map((url) => (
                        <img key={url} src={url} alt={`${selectedAsset.name} ${rev.revisionId}`} />
                      )),
                    )}
                  </div>
                </div>
              )}
            </section>
          )}
        </main>

        {mode !== 'world' && (
          <aside className="inspector">
            <div className="panel-title">Asset Inspector</div>
            {!selectedAsset ? (
              <div className="empty-box">
                Select an asset from the library to inspect stats, approvals, and nodes.
              </div>
            ) : (
              <div className="inspector-body">
                <h2>{selectedAsset.name}</h2>
                <div className="mono-id">
                  {selectedAsset.id} · {selectedAsset.category} · {selectedAsset.phase}
                </div>

                <div className="section">
                  <div className="sub-title">Approval Gates</div>
                  <div className="gate-row">
                    <span>Status</span>
                    <span className={`badge ${statusClass(selectedAsset.status)}`}>
                      {selectedAsset.status}
                    </span>
                  </div>
                  <div className="gate-row">
                    <span>Gate 1 (Reference)</span>
                    <span
                      className={`badge ${selectedAsset.approvals.reference.approved ? 'badge-ok' : 'badge-warn'}`}
                    >
                      {selectedAsset.approvals.reference.approved
                        ? 'Approved'
                        : selectedAsset.disposable
                          ? 'Disposable'
                          : 'Pending'}
                    </span>
                  </div>
                  <div className="gate-row">
                    <span>Gate 2 (3D Model)</span>
                    <span
                      className={`badge ${selectedAsset.approvals.model.approved ? 'badge-ok' : 'badge-warn'}`}
                    >
                      {selectedAsset.approvals.model.approved
                        ? 'Approved'
                        : selectedAsset.disposable
                          ? 'Disposable'
                          : 'Pending'}
                    </span>
                  </div>
                </div>

                <div className="section">
                  <div className="sub-title">Geometry & Budget</div>
                  <div className="stat-row">
                    <span>Triangles</span>
                    <strong>
                      {selectedAsset.export.triangles || '—'} / {budgetRange?.[1] ?? '—'}
                    </strong>
                  </div>
                  <div className="budget-bar">
                    <div
                      className={`budget-fill ${budgetPct > 100 ? 'over' : ''}`}
                      style={{ width: `${budgetPct}%` }}
                    />
                  </div>
                  <div className="stat-row">
                    <span>Dimensions (W×H×D)</span>
                    <strong>
                      {selectedAsset.export.dimensions
                        ? `${selectedAsset.export.dimensions.width} × ${selectedAsset.export.dimensions.height} × ${selectedAsset.export.dimensions.depth} m`
                        : '—'}
                    </strong>
                  </div>
                  <div className="stat-row">
                    <span>GLB Size (Raw → Opt)</span>
                    <strong>
                      {formatBytes(selectedAsset.export.bytesRaw)} →{' '}
                      {formatBytes(selectedAsset.export.bytesOptimized)}
                    </strong>
                  </div>
                  <div className="stat-row">
                    <span>Collider</span>
                    <strong>{selectedAsset.export.collider}</strong>
                  </div>
                </div>

                <div className="section">
                  <div className="sub-title">Materials ({selectedAsset.export.materials.length})</div>
                  <div className="tag-list">
                    {selectedAsset.export.materials.length ? (
                      selectedAsset.export.materials.map((m) => (
                        <span key={m} className="tag">
                          {m}
                        </span>
                      ))
                    ) : (
                      <span className="muted">None</span>
                    )}
                  </div>
                </div>

                <div className="section">
                  <div className="sub-title">Preserved Anchors & Animations</div>
                  <div className="tag-list">
                    {selectedAsset.export.namedNodes.map((n) => (
                      <span key={n} className="tag tag-anchor">
                        {n}
                      </span>
                    ))}
                    {(availableClips.length > 0 ? availableClips : selectedAsset.export.animations).map(
                      (a) => (
                        <button
                          type="button"
                          key={a}
                          className={`tag tag-anim ${activeClip === a ? 'active' : ''}`}
                          onClick={() => setActiveClip(a)}
                          title={`Play clip: ${a}`}
                        >
                          ▶ {a}
                        </button>
                      ),
                    )}
                    {selectedAsset.export.namedNodes.length === 0 &&
                      selectedAsset.export.animations.length === 0 &&
                      availableClips.length === 0 && <span className="muted">None recorded</span>}
                  </div>
                </div>

                {selectedAsset.thirdParty.isThirdParty && (
                  <div className="section">
                    <div className="sub-title">Third-Party Provenance</div>
                    <div className="stat-row">
                      <span>Pack</span>
                      <strong>{selectedAsset.thirdParty.sourcePack}</strong>
                    </div>
                    <div className="stat-row">
                      <span>Author</span>
                      <strong>{selectedAsset.thirdParty.author}</strong>
                    </div>
                    <div className="stat-row">
                      <span>License</span>
                      <strong>{selectedAsset.thirdParty.license}</strong>
                    </div>
                  </div>
                )}

                <div className="section">
                  <div className="sub-title">Kiln & Brief Paths</div>
                  <div className="path-line">
                    Brief: <code>{selectedAsset.brief}</code>
                  </div>
                  {activeRevision && (
                    <div className="path-line">
                      Kiln:{' '}
                      <code>
                        {activeRevision.kilnAssetId && `${activeRevision.kilnAssetId} @ `}
                        {activeRevision.revisionId}
                      </code>
                    </div>
                  )}
                  <div className="path-line">
                    Revisions preserved: <strong>{selectedAsset.revisions.length}</strong>
                  </div>
                  <div className="path-line">
                    Ref history: <strong>{selectedAsset.references.history.length}</strong>
                  </div>
                </div>
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
