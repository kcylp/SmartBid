export interface LibraryImage {
  id: string;
  name: string;
  category: string;
  tags: string[];
  note: string;
  file_path: string;
  file_size: number;
  width: number;
  height: number;
  asset_url: string;
  created_at: string;
  updated_at: string;
}

export interface LibraryImageCategory {
  category: string;
  count: number;
}

export interface ImageLibraryListFilter {
  category?: string;
  keyword?: string;
}

export interface ImageLibraryImportResult {
  success: boolean;
  message: string;
  images: LibraryImage[];
  imported?: LibraryImage[];
}

export interface ImageLibraryUpdatePatch {
  name?: string;
  category?: string;
  tags?: string[];
  note?: string;
}
