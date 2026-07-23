export interface TenderRadarSource {
  id: string;
  name: string;
  shortName: string;
  enabled: boolean;
  description: string;
  homepage: string;
  hasAdapter: boolean;
  requiresToken?: boolean;
}

export interface TenderAnnouncement {
  id: number;
  source_id: string;
  source_notice_id: string | null;
  source_url: string;
  title: string;
  notice_type: string | null;
  notice_type_label: string | null;
  industry_category: string | null;
  industry_label: string | null;
  project_number: string | null;
  purchaser_name: string | null;
  agency_name: string | null;
  province: string | null;
  publish_time: string | null;
  bid_deadline: string | null;
  budget_amount: number | null;
  raw_content: string | null;
  attachments_json: string | null;
  is_read: 0 | 1;
  first_seen_at: string;
  last_seen_at: string;
}

export interface TenderRadarKeyword {
  id: number;
  group_name: string;
  word: string;
  enabled: 0 | 1;
  built_in: 0 | 1;
  created_at: string;
}

export interface TenderRadarFetchSourceResult {
  sourceId: string;
  status: string;
  items: number;
  newCount: number;
  error?: string;
  durationMs?: number;
}

export interface TenderRadarFetchResult {
  status: 'done' | 'error' | 'no_keywords' | 'already_running' | string;
  results: TenderRadarFetchSourceResult[];
  totalNew?: number;
  fetchedAt?: string;
  error?: string;
}

export interface TenderRadarStatus {
  fetching: boolean;
  lastFetchResult: TenderRadarFetchResult | null;
  lastFetchAt: string;
  unreadCount: number;
  keywordCount: number;
  enabledSourceCount: number;
}

export interface TenderRadarStatusEvent {
  phase: 'fetching' | 'idle' | string;
  result?: TenderRadarFetchResult | null;
  unreadCount?: number;
}

export interface TenderRadarQueryFilters {
  industry?: string;
  province?: string;
  noticeType?: string;
  sourceId?: string;
  keyword?: string;
  onlyUnread?: boolean;
  limit?: number;
  offset?: number;
}

export interface TenderRadarQueryResult {
  rows: TenderAnnouncement[];
  total: number;
}

export interface TenderRadarConnectionResult {
  sourceId: string;
  ok: boolean;
  itemCount?: number;
  latencyMs?: number;
  message?: string;
  error?: string;
}

export interface TenderRadarMutationResult {
  success: boolean;
  changes?: number;
  unreadCount?: number;
  message?: string;
  keyword?: TenderRadarKeyword;
}

export interface TenderRadarFetchLog {
  id: number;
  source_id: string;
  keyword: string;
  status: string;
  item_count: number;
  new_count: number;
  error: string | null;
  duration_ms: number;
  fetched_at: string;
}

export interface TenderAnnouncementTransferPayload {
  title: string;
  sourceId: string;
  sourceName?: string;
  sourceUrl: string;
  noticeType?: string | null;
  noticeTypeLabel?: string | null;
  projectNumber?: string | null;
  purchaserName?: string | null;
  agencyName?: string | null;
  province?: string | null;
  publishTime?: string | null;
  bidDeadline?: string | null;
  budgetAmount?: number | null;
  rawContent?: string | null;
}