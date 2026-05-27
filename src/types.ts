export type OwnerType = "atom" | "object";
export type SourceStatus = "indexed" | "deleted" | "error";
export type ProjectionOwnerType = "object" | "global";

export interface DisplayTextPart {
  type: "text";
  text: string;
}

export interface DisplayLinkPart {
  type: "link";
  target: string;
  alias?: string;
  text: string;
}

export type DisplayPart = DisplayTextPart | DisplayLinkPart;

export interface ContractWarning {
  code: string;
  message: string;
}

export interface SourceFileRecord {
  path: string;
  mtime: number;
  size: number;
  contentHash: string;
  indexedAt: number;
  parserVersion: string;
  contractFingerprint: string;
  schemaVersion: number;
  status: SourceStatus;
  error?: string;
}

export interface ObjectRecord {
  objectId: string;
  objectType: string;
  supertag: string;
  sourcePath: string;
  name: string;
  aliases: string[];
  props: Record<string, unknown>;
  createdAt?: number;
  updatedAt?: number;
  sourceHash: string;
}

export interface AtomRecord {
  atomId: string;
  atomType: string;
  sourcePath: string;
  blockId?: string;
  line?: number;
  occurredAt?: number;
  text: string;
  cleanText: string;
  displayText: string;
  displayParts: DisplayPart[];
  value: Record<string, number | string | boolean | null>;
  rawText: string;
  sourceHash: string;
  parserVersion: string;
}

export interface AtomLinkRecord {
  id: string;
  atomId: string;
  sourcePath?: string;
  targetPath: string;
  targetName: string;
  alias?: string;
  role: "object" | "wallet" | "source" | "unknown";
  position: number;
}

export interface AtomTagRecord {
  id: string;
  atomId: string;
  sourcePath?: string;
  tag: string;
  role: "content" | "directive" | "supertag-ref";
}

export interface ExtensionRecord {
  extensionId: string;
  ownerType: OwnerType;
  ownerId: string;
  sourcePath?: string;
  namespace: string;
  version: string;
  payload: Record<string, unknown>;
  warnings: ContractWarning[];
  sourceHash: string;
  updatedAt: number;
}

export interface ProjectionRecord {
  projectionId: string;
  namespace: string;
  key: string;
  ownerType?: ProjectionOwnerType;
  ownerId?: string;
  payload: Record<string, unknown>;
  dependencies: string[];
  dirty: boolean;
  computedAt: number;
  version: string;
}

export interface ProjectionDependencyRecord {
  projectionDependencyId: string;
  dependency: string;
  projectionId: string;
  namespace: string;
  ownerId?: string;
}

export interface MetaRecord {
  key: string;
  value: unknown;
}

export interface FileIndexResult {
  sourceFile: SourceFileRecord;
  objects: ObjectRecord[];
  atoms: AtomRecord[];
  links: AtomLinkRecord[];
  tags: AtomTagRecord[];
  extensions: ExtensionRecord[];
}

export interface ObjectQuery {
  objectType?: string;
  supertag?: string;
  sourcePath?: string;
  objectIds?: string[];
}

export interface AtomQuery {
  atomType?: string;
  sourcePath?: string;
  atomIds?: string[];
  occurredAfter?: number;
  occurredBefore?: number;
}

export interface LinkQuery {
  atomId?: string;
  atomIds?: string[];
  sourcePath?: string;
  targetPath?: string;
  targetName?: string;
  alias?: string;
  role?: AtomLinkRecord["role"];
}

export interface TagQuery {
  atomId?: string;
  atomIds?: string[];
  sourcePath?: string;
  tag?: string;
  role?: AtomTagRecord["role"];
}

export interface ExtensionQuery {
  ownerType?: OwnerType;
  ownerId?: string;
  ownerIds?: string[];
  sourcePath?: string;
  namespace?: string;
  version?: string;
}

export interface ProjectionQuery {
  namespace?: string;
  key?: string;
  ownerId?: string;
  dirty?: boolean;
}

export interface ProjectionDirtyQuery {
  namespace?: string;
  ownerId?: string;
  dependencies?: string[];
}

export interface IndexStats {
  sourceFiles: number;
  atoms: number;
  objects: number;
  extensions: number;
  projections: number;
  dirtyProjections: number;
}

export interface DiagnosticTraceEvent {
  time: number;
  scope: string;
  event: string;
  path?: string;
  durationMs?: number;
  details?: Record<string, number | string | boolean | null>;
}

export interface DatasetDebugTraceStep {
  stage: string;
  label: string;
  detail?: string;
  count?: number;
  sampleAtomIds?: string[];
  values?: Record<string, number | string | boolean | null>;
}

export interface DatasetDebugTraceRecord {
  atomId: string;
  atomType: string;
  sourcePath: string;
  line?: number;
  displayText?: string;
  included: boolean;
  reasons: DatasetDebugTraceStep[];
}

export interface DatasetDebugTrace {
  kind: string;
  generatedAt: number;
  source: "projection" | "query";
  selector?: Record<string, string>;
  object?: {
    objectId: string;
    objectType: string;
    name: string;
    sourcePath: string;
    supertag: string;
  };
  steps: DatasetDebugTraceStep[];
  records: DatasetDebugTraceRecord[];
}

export interface DiagnosticsSnapshot extends IndexStats {
  schemaVersion: number;
  parserVersion: string;
  contractFingerprint: string;
  applicationContracts?: {
    contractCount: number;
    templateCount: number;
    viewCount: number;
    resourceCount: number;
    warningCount: number;
    warnings: string[];
    semanticConflictCount?: number;
    semanticConflicts?: Array<{
      kind: string;
      key: string;
      severity: "fail" | "warn" | "shadowed";
      ownerApps: string[];
      contractIds: string[];
      message: string;
    }>;
  };
  applicationPackages?: {
    appCount: number;
    atomDefinitionCount: number;
    objectDefinitionCount: number;
    consumeBindingCount: number;
    queryPlanCount: number;
    warningCount: number;
    warnings: string[];
  };
  storeBackend?: "indexeddb" | "memory";
  indexSnapshot?: {
    path: string;
    exists: boolean;
    compatible: boolean;
    reason?: string;
    snapshotVersion?: number;
    pluginVersion?: string;
    schemaVersion?: number;
    parserVersion?: string;
    contractFingerprint?: string;
    createdAt?: number;
    fileCount?: number;
    stats?: IndexStats;
    lastWriteAt?: number;
    lastWriteReason?: string;
    lastWriteError?: string;
  };
  indexSnapshotComparison?: {
    compatible: boolean;
    reason?: string;
    changed: number;
    deleted: number;
    added: number;
    totalMarkdown: number;
    changedRatio: number;
  };
  queuePending: number;
  queueCompleted: number;
  queueRunning?: boolean;
  queuePaused?: boolean;
  queueFailed?: number;
  lastIndexDuration: number;
  telemetry?: Record<string, number | string | boolean>;
  debugTrace?: DiagnosticTraceEvent[];
  errors: string[];
  warnings: string[];
}

export interface MarkdownFileSnapshot {
  path: string;
  basename: string;
  stat: {
    mtime: number;
    size: number;
  };
  content: string;
  frontmatter: Record<string, unknown>;
  markdownMetadata?: MarkdownMetadataSnapshot;
}

export interface MarkdownMetadataSnapshot {
  listItems?: MarkdownListItemSnapshot[];
  sections?: MarkdownSectionSnapshot[];
}

export interface MarkdownListItemSnapshot {
  id?: string;
  parent: number;
  position: MarkdownPositionSnapshot;
}

export interface MarkdownSectionSnapshot {
  id?: string;
  type: string;
  position: MarkdownPositionSnapshot;
}

export interface MarkdownPositionSnapshot {
  start: MarkdownPointSnapshot;
  end: MarkdownPointSnapshot;
}

export interface MarkdownPointSnapshot {
  line: number;
  col?: number;
  offset?: number;
}

export interface LifeOSDataset<T = unknown> {
  kind: string;
  generatedAt: number;
  items: T[];
  source: "projection" | "query";
  metrics?: Record<string, number | string>;
  warnings?: { code: string; message: string }[];
  errors?: { code: string; message: string }[];
  relatedSources?: Array<{ sourcePath: string; label: string }>;
  debugTrace?: DatasetDebugTrace;
}
