import { useEffect, useMemo, useState } from 'react';
import { getTriangleBudget, STYLE_TOKENS } from '../style/tokens';
import {
  SceneCanvas,
  WORLD_LOCATIONS,
  type AssetVisualState,
  type WorldLocationId,
} from './SceneCanvas';
import type { AssetCatalogData, CameraPreset, CatalogAsset } from './types';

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
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<'single' | 'combined' | 'world'>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('previewGlb')) return 'single';
    const m = params.get('mode');
    if (m === 'single' || m === 'combined' || m === 'world') return m;
    return 'world';
  });
  const [worldLocation, setWorldLocation] = useState<WorldLocationId>(() => {
    const loc = new URLSearchParams(window.location.search).get('loc') as WorldLocationId | null;
    return loc && loc in WORLD_LOCATIONS ? loc : 'central';
  });
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [phaseFilter, setPhaseFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState<string>('');
  const [preset, setPreset] = useState<CameraPreset>('iso-fr');
  const [presetTrigger, setPresetTrigger] = useState<number>(0);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [showScaleRefs, setShowScaleRefs] = useState<boolean>(true);
  const [showOutline, setShowOutline] = useState<boolean>(STYLE_TOKENS.outline.enabledByDefault);
  const [showGraybox, setShowGraybox] = useState<boolean>(() => {
    return new URLSearchParams(window.location.search).get('graybox') === '1';
  });
  const [showPhase2Preview, setShowPhase2Preview] = useState<boolean>(() => {
    return new URLSearchParams(window.location.search).get('p2preview') === '1';
  });
  const [visualState, setVisualState] = useState<AssetVisualState>(() => {
    const s = new URLSearchParams(window.location.search).get('state');
    if (s === 'operational' || s === 'inactive' || s === 'damaged' || s === 'construction') return s;
    return 'operational';
  });
  const [turntable, setTurntable] = useState<boolean>(false);
  const [showSideBySide, setShowSideBySide] = useState<boolean>(true);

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
            kiln: { projectId: 'reboot', collection: 'project', assetId: null, activeRevisionId: null, sourcePath: null },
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
            thirdParty: { isThirdParty: false, sourcePack: null, originalFile: null, author: null, license: null, licenseUrl: null, adaptations: null },
            createdAt: '',
            updatedAt: '',
          };
          data = { ...data, assets: [wipAsset, ...data.assets] };
          setCatalog(data);
          setSelectedId(wipAsset.id);
          return;
        }
        setCatalog(data);
        if (data.assets.length > 0) {
          const firstWithGlb = data.assets.find((a) => a.export.publicUrl) ?? data.assets[0];
          setSelectedId(firstWithGlb.id);
        }
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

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

  const triggerPreset = (next: CameraPreset) => {
    setPreset(next);
    setPresetTrigger((n) => n + 1);
  };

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
                <label title="Toggle provisional developed-settlement building grayboxes (scale & layout validation only)">
                  <input
                    type="checkbox"
                    checked={showGraybox}
                    onChange={(e) => setShowGraybox(e.target.checked)}
                  />{' '}
                  Graybox Layout
                </label>
                <label title="Temporary non-production Gate 2 Phase 2 building preview inside the approved 560m map (OFF by default)">
                  <input
                    type="checkbox"
                    checked={showPhase2Preview}
                    onChange={(e) => setShowPhase2Preview(e.target.checked)}
                  />{' '}
                  Phase 2 WIP Preview
                </label>
              </>
            )}
            {mode === 'single' && (
              <div className="segmented" title="Visual state preview (Operational / Inactive / Damaged / Construction)">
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
              showPhase2Preview={showPhase2Preview}
              visualState={visualState}
              turntable={turntable}
            />
            {mode === 'single' && selectedAsset && !selectedAsset.export.publicUrl && (
              <div className="viewport-overlay">
                <p>
                  No exported GLB yet for <strong>{selectedAsset.name}</strong>.
                </p>
                <span>Status: {selectedAsset.status}</span>
              </div>
            )}
            <div className="camera-hint">
              {mode === 'world'
                ? 'WASD / Arrows or Right-Drag: Pan Map · Scroll: Zoom · Left-Drag: Orbit · 560×560m REBOOT World Map (376×376m Playable)'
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
                  Primary REBOOT style authority: <code>docs/style/references/04-reboot-hub-hero.jpg</code>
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
                  <span className={`badge ${statusClass(selectedAsset.status)}`}>{selectedAsset.status}</span>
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
                  {selectedAsset.export.animations.map((a) => (
                    <span key={a} className="tag tag-anim">
                      ▶ {a}
                    </span>
                  ))}
                  {selectedAsset.export.namedNodes.length === 0 &&
                    selectedAsset.export.animations.length === 0 && (
                      <span className="muted">None recorded</span>
                    )}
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
                {selectedAsset.kiln.assetId && (
                  <div className="path-line">
                    Kiln:{' '}
                    <code>
                      {selectedAsset.kiln.assetId} @ {selectedAsset.kiln.activeRevisionId}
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
