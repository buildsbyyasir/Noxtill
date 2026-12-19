import { apiFetch } from "@/lib/api-client";

export type V2Step = "business_details" | "category" | "operations" | "team_locations" | "workspace_review";
export type TeamSize = "just_me" | "2_5" | "6_15" | "16_39" | "40_plus";
export type LocationsRange = "1" | "2_3" | "4_9" | "10_plus";

export interface V2Task {
  key: string;
  label: string;
  status: "pending" | "running" | "completed" | "failed";
}

export interface V2Run {
  status: "running" | "done" | "failed";
  startedAt: string;
  tasks: V2Task[];
  error?: string | null;
}

export interface V2Classification {
  mode: "suggested" | "alternatives" | "manual_required";
  categoryId: string | null;
  subcategoryId: string | null;
  reason: string | null;
  alternatives: { categoryId: string; subcategoryId: string }[];
}

export interface V2Question {
  id: string;
  prompt: string;
  helperText?: string;
  options: { value: string; label: string }[];
}

export interface V2Session {
  step: V2Step;
  businessName: string;
  businessDescription: string;
  businessWebsite: string;
  businessCountry: string;
  businessPhoneE164: string;
  /** True when the owner ticked the SMS opt-in for the saved business phone. */
  /** Absent from an API that predates the SMS opt-in. */
  smsConsent?: boolean;
  /** The exact opt-in wording; absent from an API that predates the SMS opt-in. */
  smsConsentText?: string;
  classification: V2Classification | null;
  confirmedCategoryId: string | null;
  confirmedSubcategoryId: string | null;
  operationsQuestions: V2Question[];
  operationsAnswers: Record<string, string>;
  teamSize: TeamSize;
  locationsRange: LocationsRange;
  cityAddress: string;
  selectedModuleIds: string[];
  analysis: V2Run | null;
  provisioning: V2Run | null;
}

export interface V2Response {
  completed: boolean;
  emailVerified: boolean;
  ownerEmail: string | null;
  session: V2Session;
}

export interface V2Catalog {
  categories: {
    id: string;
    name: string;
    description: string;
    aliases: string[];
    subcategories: { id: string; name: string; aliases: string[] }[];
  }[];
}

export interface V2Module {
  id: string;
  name: string;
  category: string;
  description: string;
  requires: string[];
  requiresConnection: boolean;
  connectionLabel: string | null;
  navKeys: string[];
}

export interface V2Preview {
  businessName: string;
  categoryName: string;
  subcategoryName: string;
  terminology: { customers: string; bookings: string; products: string };
  coreRecommendedIds: string[];
  suggestedModules: { moduleId: string; reason: string }[];
  selectedModuleIds: string[];
  allModules: V2Module[];
  systemModules: { id: string; name: string; description: string }[];
  plans: { key: string; name: string; price: number; userLimit: number }[];
  recommendedPlanKey: string;
  recommendedReasons: string[];
}

export const V2_KEYS = {
  state: ["onboarding-v2", "state"] as const,
  catalog: ["onboarding-v2", "catalog"] as const,
  preview: ["onboarding-v2", "preview"] as const,
};

const body = (b: unknown) => ({ method: "PUT", body: JSON.stringify(b) });

export const fetchV2 = () => apiFetch<V2Response>("/onboarding/v2");
export const fetchV2Catalog = () => apiFetch<V2Catalog>("/onboarding/v2/catalog");
export const fetchV2Preview = () => apiFetch<V2Preview>("/onboarding/v2/preview");

export const saveV2Details = (d: {
  businessName: string;
  businessDescription: string;
  businessWebsite: string;
  businessCountry: string;
  dialCode: string;
  phoneRaw: string;
  smsConsent?: boolean;
}) => apiFetch<{ session: V2Session }>("/onboarding/v2/details", body(d));

export const startV2Analysis = () => apiFetch<{ session: V2Session }>("/onboarding/v2/analyze", { method: "POST" });

export const confirmV2Category = (categoryId: string, subcategoryId: string) =>
  apiFetch<{ session: V2Session }>("/onboarding/v2/category", body({ categoryId, subcategoryId }));

export const saveV2Operations = (answers: Record<string, string>) =>
  apiFetch<{ session: V2Session }>("/onboarding/v2/operations", body({ answers }));

export const saveV2Team = (d: { teamSize: TeamSize; locationsRange: LocationsRange; businessCountry: string; cityAddress: string }) =>
  apiFetch<{ session: V2Session }>("/onboarding/v2/team", body(d));

export const saveV2Selection = (selectedModuleIds: string[]) =>
  apiFetch<{ selectedModuleIds: string[] }>("/onboarding/v2/selection", body({ selectedModuleIds }));

export const setV2Step = (step: V2Step) => apiFetch<{ session: V2Session }>("/onboarding/v2/step", body({ step }));

export const startV2Provisioning = () => apiFetch<{ session: V2Session }>("/onboarding/v2/provision", { method: "POST" });

/** Visitor's country from the edge's IP geolocation (null when the host doesn't provide one). */
export const fetchDetectedCountry = () => apiFetch<{ country: string | null; source: "edge" | null }>("/onboarding/v2/detect-country");
