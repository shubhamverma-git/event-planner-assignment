const JSON_HEADERS = { "Content-Type": "application/json" };

async function get<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) throw new Error(await res.text());
  return res.json() as Promise<T>;
}

async function post<T>(path: string, body: unknown = {}): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data as T;
}

export const api = {
  dashboard: () => get<Dashboard>("/api/dashboard"),
  orgs: (qs: URLSearchParams) => get<OrgList>(`/api/organizations?${qs}`),
  org: (id: string) => get<OrgDetail>(`/api/organizations/${id}`),
  duplicates: (status = "open") =>
    get<{ results: Duplicate[] }>(`/api/duplicates?status=${status}`),
  resolveDup: (id: string, action: string) =>
    post(`/api/duplicates/${id}/resolve`, { action }),
  explainDup: (id: string) =>
    post<{ explanation: string }>(`/api/duplicates/${id}/explain`),
  searchAi: (query: string) =>
    post<{ parsed: Record<string, string | boolean>; query: string }>(
      "/api/search/ai",
      { query },
    ),
  agent: (message: string) => post<AgentResponse>("/api/agent", { message }),
  importMock: () => post<RunStats>("/api/import/mock"),
  importAuthorized: () => post("/api/import/authorized"),
  importCsv: (csv: string) => post<RunStats>("/api/import/csv", { csv }),
  exportUrl: (type?: string) => `/api/export${type ? `?type=${type}` : ""}`,
  crmSync: (ids?: string[]) =>
    post<{ ok: number; errors: number }>("/api/crm/sync", { ids }),
  crm: () => get<CrmPayload>("/api/crm"),
  jobs: () => get<JobsPayload>("/api/jobs"),
  runJob: (kind: string) => post<RunStats>("/api/jobs/run", { kind }),
  sources: () => get<SourcesPayload>("/api/sources"),
  roadmap: () => get<{ phases: Phase[] }>("/api/roadmap"),
};

export type Quality = {
  business: boolean;
  website: boolean;
  phone: boolean;
  email: boolean;
  location: boolean;
  type: boolean;
  score: number;
};

export type Org = {
  id: string;
  type: string;
  business_name: string;
  website: string | null;
  phone: string | null;
  email: string | null;
  city: string | null;
  state: string | null;
  country: string;
  venue_type: string | null;
  capacity: number | null;
  services: string[];
  source: string;
  source_url: string | null;
  quality_score: number;
  quality: Quality;
  contact_name: string | null;
  first_seen_at: string;
  last_seen_at: string;
  last_changed_at: string;
  updated_at: string;
  status: string;
  description: string | null;
  crm?: { crm_id: string; sync_status: string; last_sync_at: string } | null;
};

export type OrgList = {
  total: number;
  page: number;
  limit: number;
  results: Org[];
};

export type OrgDetail = {
  organization: Org;
  history: Array<{
    id: string;
    change_type: string;
    field: string | null;
    old_value: string | null;
    new_value: string | null;
    created_at: string;
  }>;
  duplicates: Array<{ id: string; confidence: number; status: string }>;
  source_records: Array<{
    id: string;
    source_id: string;
    fetched_at: string;
    payload_json: string;
  }>;
  summary: string;
};

export type Duplicate = {
  id: string;
  org_a_id: string;
  org_b_id: string;
  confidence: number;
  reasons: string[];
  a_name: string;
  b_name: string;
  a_city: string;
  b_city: string;
  a_type: string;
  b_type: string;
  a_website: string;
  b_website: string;
  a_phone: string;
  b_phone: string;
  a_email: string;
  b_email: string;
  a_quality: number;
  b_quality: number;
};

export type Dashboard = {
  total: number;
  planners: number;
  venues: number;
  newWeek: number;
  updated: number;
  dupes: number;
  avgQuality: number;
  missingWebsite: number;
  missingEmail: number;
  geo: { city: string; c: number }[];
  recent: {
    business_name: string;
    change_type: string;
    created_at: string;
    id: string;
    type: string;
  }[];
  lastRun: Record<string, unknown> | null;
  schedule: {
    id: string;
    name: string;
    cadence: string;
    next_run_at: string;
  }[];
  insights: string[];
  aiProvider: string;
};

export type RunStats = {
  runId: string;
  discovered: number;
  created: number;
  updated: number;
  unchanged: number;
  duplicates: number;
  invalid: number;
  errors: number;
};

export type JobsPayload = {
  schedule: {
    id: string;
    name: string;
    cadence: string;
    next_run_at: string;
    last_run_id: string;
  }[];
  runs: Array<Record<string, unknown>>;
};

export type CrmPayload = {
  records: Array<Record<string, unknown>>;
  snapshot: Array<Record<string, unknown>>;
};

export type SourcesPayload = {
  sources: Array<Record<string, unknown>>;
  notice: string;
};

export type Phase = {
  id: string;
  title: string;
  subtitle: string;
  status: string;
};

export type AgentResponse = {
  answer: string;
  provider: string;
  parsed: Record<string, string | boolean | undefined>;
  results: Pick<
    Org,
    | "id"
    | "business_name"
    | "type"
    | "city"
    | "state"
    | "website"
    | "email"
    | "quality_score"
  >[];
  suggestions: string[];
};
