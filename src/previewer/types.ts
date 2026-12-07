import type { AssetCategory } from '../style/tokens';

export type ProductionStatus =
  | 'Planned'
  | 'Reference Generated'
  | 'Awaiting Reference Approval'
  | 'Reference Approved'
  | 'Modeling'
  | 'Awaiting Model Approval'
  | 'Model Approved'
  | 'Optimized'
  | 'Game Ready';

export interface ReferenceRecord {
  path: string;
  sha256: string | null;
  previewUrl?: string;
  status?: 'candidate' | 'approved' | 'rejected' | 'superseded';
  reason?: string;
  createdAt?: string;
  decidedAt?: string;
}

export interface RevisionRecord {
  revisionId: string;
  kilnAssetId: string | null;
  sourcePath: string | null;
  modelPath?: string;
  artifactPaths?: string[];
  renderPaths: string[];
  renderUrls?: string[];
  createdAt: string;
  status: 'active' | 'superseded' | 'approved';
  notes?: string | null;
}

export interface CatalogAsset {
  id: string;
  name: string;
  category: AssetCategory;
  phase: string;
  disposable?: boolean;
  status: ProductionStatus;
  brief: string;
  references: {
    active: ReferenceRecord | null;
    history: ReferenceRecord[];
  };
  approvals: {
    reference: {
      approved: boolean;
      refPath: string | null;
      refSha256: string | null;
      approvedAt: string | null;
      notes: string | null;
    };
    model: {
      approved: boolean;
      revisionId: string | null;
      artifactHashes?: Record<string, string>;
      renderPaths: string[];
      approvedAt: string | null;
      notes: string | null;
    };
  };
  kiln: {
    projectId: string;
    collection: string;
    assetId: string | null;
    activeRevisionId: string | null;
    sourcePath: string | null;
  };
  revisions: RevisionRecord[];
  runtime?: { id: string; revisionId: string; publicUrl: string };
  export: {
    rawGlbPath: string | null;
    optimizedGlbPath: string | null;
    publicUrl: string | null;
    bytesRaw: number;
    bytesOptimized: number;
    triangles: number;
    dimensions: { width: number; height: number; depth: number } | null;
    materials: string[];
    namedNodes: string[];
    animations: string[];
    collider: string;
  };
  thirdParty: {
    isThirdParty: boolean;
    sourcePack: string | null;
    originalFile: string | null;
    author: string | null;
    license: string | null;
    licenseUrl: string | null;
    adaptations: string | null;
  };
  createdAt: string;
  updatedAt: string;
}

export interface AssetCatalogData {
  schemaVersion: number;
  project: string;
  statuses: ProductionStatus[];
  phases: Array<{
    id: string;
    name: string;
    status: string;
    approvedToStart: boolean;
    description: string;
  }>;
  assets: CatalogAsset[];
}

export type CameraPreset = 'iso-fr' | 'iso-fl' | 'iso-bl' | 'iso-br' | 'top';
