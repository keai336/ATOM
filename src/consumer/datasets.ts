export interface DatasetWarning {
  code: string;
  message: string;
}

export interface DatasetError {
  code: string;
  message: string;
}

export interface DatasetBase<T> {
  kind: string;
  generatedAt: number;
  items: T[];
  metrics: Record<string, number | string>;
  warnings: DatasetWarning[];
  errors: DatasetError[];
}

export interface SourceDataset<T> extends DatasetBase<T> {
  source: "index" | "projection" | "query";
}

export interface CollectionDataset<T> extends DatasetBase<T> {
  rows: T[];
}

export interface ProfileDataset<T> extends DatasetBase<T> {
  profile: T | null;
}

export interface TimelineDataset<T> extends DatasetBase<T> {
  events: T[];
}

export interface TableDataset<T> extends DatasetBase<T> {
  columns: string[];
  rows: T[];
}

