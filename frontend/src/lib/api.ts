import type {
  HealthResponse,
  ProjectResponse,
  ResearchRunStatus,
  ResearchStartResponse,
  ReviewDecisionRequest,
  ReviewPayloadResponse,
  VentureInput,
  VentureReport,
} from "./types";

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/+$/, "");

export class ApiClientError extends Error {
  status: number;
  code: string;
  requestId?: string;

  constructor(message: string, status: number, code = "API_ERROR", requestId?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers || {}),
      },
      cache: "no-store",
    });
  } catch {
    throw new ApiClientError(
      `Cannot reach FOUNDR API at ${API_BASE}. Ensure the FastAPI server is running.`,
      0,
      "NETWORK_UNAVAILABLE",
    );
  }

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    let code = "HTTP_ERROR";
    let requestId: string | undefined;
    try {
      const payload = await response.json();
      if (payload?.error) {
        message = payload.error.message || message;
        code = payload.error.code || code;
        requestId = payload.error.request_id;
      } else if (Array.isArray(payload?.detail)) {
        code = "VALIDATION_ERROR";
        message = payload.detail
          .map((item: { loc?: Array<string | number>; msg?: string }) => {
            const loc = Array.isArray(item.loc)
              ? item.loc.filter((part) => part !== "body").join(".")
              : "input";
            return `${loc}: ${item.msg || "Invalid value"}`;
          })
          .join(" · ");
      } else if (payload?.detail) {
        message = typeof payload.detail === "string" ? payload.detail : JSON.stringify(payload.detail);
      }
    } catch {
      // Ignore non-JSON error body
    }
    throw new ApiClientError(message, response.status, code, requestId);
  }

  return (await response.json()) as T;
}

export const foundrApi = {
  baseUrl: API_BASE,

  getHealth: () => apiFetch<HealthResponse>("/health"),

  listProjects: () => apiFetch<ProjectResponse[]>("/api/v1/projects"),

  createProject: (venture: VentureInput) =>
    apiFetch<ProjectResponse>("/api/v1/projects", {
      method: "POST",
      body: JSON.stringify(venture),
    }),

  getProject: (projectId: string) => apiFetch<ProjectResponse>(`/api/v1/projects/${projectId}`),

  listRuns: (limit = 25) => apiFetch<ResearchRunStatus[]>(`/api/v1/research?limit=${limit}`),

  startResearch: (payload: {
    project_id?: string;
    venture?: VentureInput;
    use_demo_fixture?: boolean;
  }) =>
    apiFetch<ResearchStartResponse>("/api/v1/research/start", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getResearchStatus: (researchId: string) =>
    apiFetch<ResearchRunStatus>(`/api/v1/research/${researchId}`),

  getReviewPayload: (researchId: string) =>
    apiFetch<ReviewPayloadResponse>(`/api/v1/research/${researchId}/review`),

  submitReview: (researchId: string, decision: ReviewDecisionRequest) =>
    apiFetch<ResearchRunStatus>(`/api/v1/research/${researchId}/review`, {
      method: "POST",
      body: JSON.stringify(decision),
    }),

  getReport: (reportId: string) => apiFetch<VentureReport>(`/api/v1/reports/${reportId}`),

  exportMarkdown: (reportId: string) =>
    apiFetch<{ report_id: string; filename: string; markdown: string }>(
      `/api/v1/reports/${reportId}/export?format=markdown`,
    ),

  reportJsonExportUrl: (reportId: string) =>
    `${API_BASE}/api/v1/reports/${reportId}/export?format=json`,
};
