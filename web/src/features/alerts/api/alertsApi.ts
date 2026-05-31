import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import type {
  AlertListItem,
  AlertResponse,
  Device,
  Reading,
  User,
} from "@/features/alerts/types";

export interface GetAlertsParams {
  severity?: string[];
  status?: string[];
  device_id?: string;
  assigned_to?: string;
  q?: string;
  from?: string;
  to?: string;
}

export interface AssignBody {
  assignee_id: string;
  note?: string;
}

export interface ResolveBody {
  resolution_type: string;
  root_cause: string;
  action_taken: string;
  preventive_measures?: string;
  time_spent_minutes?: number;
}

export interface AddNoteBody {
  note: string;
}

export interface DismissBody {
  note?: string;
}

export const alertsApi = createApi({
  reducerPath: "alertsApi",
  baseQuery: fetchBaseQuery({
    baseUrl: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000",
    prepareHeaders: (headers) => {
      const token = process.env.NEXT_PUBLIC_AUTH_TOKEN;
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }
      return headers;
    },
  }),
  tagTypes: ["Alert", "Device", "User"],
  endpoints: (builder) => ({
    getAlerts: builder.query<AlertListItem[], GetAlertsParams>({
      query: (params) => {
        const searchParams = new URLSearchParams();
        if (params.severity) {
          params.severity.forEach((s) => searchParams.append("severity", s));
        }
        if (params.status) {
          params.status.forEach((s) => searchParams.append("status", s));
        }
        if (params.device_id) searchParams.set("device_id", params.device_id);
        if (params.assigned_to)
          searchParams.set("assigned_to", params.assigned_to);
        if (params.q) searchParams.set("q", params.q);
        if (params.from) searchParams.set("from", params.from);
        if (params.to) searchParams.set("to", params.to);
        return `/alerts?${searchParams.toString()}`;
      },
      providesTags: [{ type: "Alert", id: "LIST" }],
    }),
    getAlertById: builder.query<AlertResponse, string>({
      query: (id) => `/alerts/${id}`,
      providesTags: (_result, _error, id) => [{ type: "Alert", id }],
    }),
    getDevices: builder.query<Device[], void>({
      query: () => "/devices",
      providesTags: [{ type: "Device", id: "LIST" }],
    }),
    getDevice: builder.query<Device, string>({
      query: (id) => `/devices/${id}`,
      providesTags: (_result, _error, id) => [{ type: "Device", id }],
    }),
    getDeviceReadings: builder.query<
      Reading[],
      { id: string; start?: string; end?: string }
    >({
      query: ({ id, start, end }) => {
        const params = new URLSearchParams();
        if (start) params.set("start", start);
        if (end) params.set("end", end);
        return `/devices/${id}/readings?${params.toString()}`;
      },
    }),
    getUsers: builder.query<User[], void>({
      query: () => "/users",
      providesTags: [{ type: "User", id: "LIST" }],
    }),
    acknowledge: builder.mutation<AlertResponse, string>({
      query: (id) => ({
        url: `/alerts/${id}/acknowledge`,
        method: "POST",
      }),
      invalidatesTags: (_result, _error, id) => [
        { type: "Alert", id },
        { type: "Alert", id: "LIST" },
      ],
    }),
    assign: builder.mutation<AlertResponse, { id: string; body: AssignBody }>({
      query: ({ id, body }) => ({
        url: `/alerts/${id}/assign`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: "Alert", id },
        { type: "Alert", id: "LIST" },
      ],
    }),
    resolve: builder.mutation<AlertResponse, { id: string; body: ResolveBody }>(
      {
        query: ({ id, body }) => ({
          url: `/alerts/${id}/resolve`,
          method: "POST",
          body,
        }),
        invalidatesTags: (_result, _error, { id }) => [
          { type: "Alert", id },
          { type: "Alert", id: "LIST" },
        ],
      }
    ),
    addNote: builder.mutation<AlertResponse, { id: string; body: AddNoteBody }>(
      {
        query: ({ id, body }) => ({
          url: `/alerts/${id}/notes`,
          method: "POST",
          body,
        }),
        invalidatesTags: (_result, _error, { id }) => [
          { type: "Alert", id },
          { type: "Alert", id: "LIST" },
        ],
      }
    ),
    dismiss: builder.mutation<AlertResponse, { id: string; body: DismissBody }>(
      {
        query: ({ id, body }) => ({
          url: `/alerts/${id}/dismiss`,
          method: "POST",
          body,
        }),
        invalidatesTags: (_result, _error, { id }) => [
          { type: "Alert", id },
          { type: "Alert", id: "LIST" },
        ],
      }
    ),
    reopen: builder.mutation<AlertResponse, string>({
      query: (id) => ({
        url: `/alerts/${id}/reopen`,
        method: "POST",
      }),
      invalidatesTags: (_result, _error, id) => [
        { type: "Alert", id },
        { type: "Alert", id: "LIST" },
      ],
    }),
  }),
});

export const {
  useGetAlertsQuery,
  useGetAlertByIdQuery,
  useGetDevicesQuery,
  useGetDeviceQuery,
  useGetDeviceReadingsQuery,
  useGetUsersQuery,
  useAcknowledgeMutation,
  useAssignMutation,
  useResolveMutation,
  useAddNoteMutation,
  useDismissMutation,
  useReopenMutation,
} = alertsApi;
