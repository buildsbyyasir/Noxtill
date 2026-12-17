import { apiFetch, ApiError } from "@/lib/api-client";

export type SeriesFrequency = "daily" | "weekly" | "monthly";
/** Which occurrences an edit or cancel applies to. */
export type SeriesEditScope = "this" | "following" | "all";

export interface SeriesConflict {
  startsAt: string;
  reason: string;
}

export interface CreateSeriesInput {
  serviceId: string;
  staffId?: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  startsAt: string;
  frequency: SeriesFrequency;
  interval?: number;
  count?: number;
  until?: string;
  skipConflicts?: boolean;
  notes?: string;
}

export interface SeriesAppointment {
  id: string;
  bookingNo: number | null;
  startsAt: string;
  endsAt: string;
  status: string;
  seriesIndex: number | null;
  seriesDetached: boolean;
  staffUserId: string | null;
}

export interface AppointmentSeries {
  id: string;
  frequency: SeriesFrequency;
  interval: number;
  occurrenceCount: number | null;
  untilDate: string | null;
  status: "active" | "ended" | "cancelled";
  timezone: string;
  appointments: SeriesAppointment[];
}

export interface SeriesPreview {
  timeZone: string;
  occurrences: { startsAt: string; endsAt: string; conflict: string | null }[];
  conflicts: number;
}

export function previewAppointmentSeries(input: CreateSeriesInput): Promise<SeriesPreview> {
  return apiFetch("/appointment-series/preview", { method: "POST", body: JSON.stringify(input) });
}

export function createAppointmentSeries(input: CreateSeriesInput): Promise<{ series: AppointmentSeries; booked: number; skipped: SeriesConflict[] }> {
  return apiFetch("/appointment-series", { method: "POST", body: JSON.stringify(input) });
}

export function fetchAppointmentSeries(id: string): Promise<AppointmentSeries> {
  return apiFetch(`/appointment-series/${id}`);
}

export function updateSeriesOccurrence(
  appointmentId: string,
  input: { scope: SeriesEditScope; startsAt?: string; staffUserId?: string | null },
): Promise<{ scope: SeriesEditScope; moved: number; series: AppointmentSeries }> {
  return apiFetch(`/appointment-series/occurrences/${appointmentId}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function cancelSeriesOccurrences(appointmentId: string, scope: SeriesEditScope): Promise<{ scope: SeriesEditScope; cancelled: number }> {
  return apiFetch(`/appointment-series/occurrences/${appointmentId}/cancel`, { method: "POST", body: JSON.stringify({ scope }) });
}

/** The dates that blocked a series request, when the server refused it for conflicts. */
export function seriesConflictsFrom(err: unknown): SeriesConflict[] | null {
  if (!(err instanceof ApiError) || err.code !== "BOOKING_SERIES_CONFLICTS") return null;
  const conflicts = (err.details as { conflicts?: SeriesConflict[] } | undefined)?.conflicts;
  return Array.isArray(conflicts) ? conflicts : [];
}

export const SCOPE_LABEL: Record<SeriesEditScope, string> = {
  this: "Only this appointment",
  following: "This and following",
  all: "All upcoming in the series",
};
