import { axiosBaseQuery } from "@/services/axiosBaseQuery";
import { createApi } from "@reduxjs/toolkit/query/react";

const baseUrl = `${(import.meta as { env?: Record<string, string> }).env?.VITE_ALPHA_GRANITE_BASE_URL || ''}`;

/** The signed-in user's saved preferences, as one `{ key: value }` object. */
export type UserPreferences = Record<string, unknown>;

interface ApiResponse<T> {
    success: boolean;
    message: string;
    data: T;
}

/**
 * Saved table defaults (see hooks/use-preference.ts). Queries take the user's id only to
 * keep one user's cached preferences apart from the next person to sign in on this browser.
 */
export const preferencesApi = createApi({
    reducerPath: "preferencesApi",
    baseQuery: axiosBaseQuery({ baseUrl }),
    tagTypes: ["Preference"],
    // Preferences rarely change elsewhere; keep them for the visit rather than refetching per page.
    keepUnusedDataFor: 60 * 60,
    endpoints: (builder) => ({
        getPreferences: builder.query<UserPreferences, number | string>({
            query: () => ({ url: "/api/v1/me/preferences", method: "GET", skipToast: true }),
            transformResponse: (response: ApiResponse<UserPreferences>) => response?.data ?? {},
            providesTags: ["Preference"],
        }),
        setPreference: builder.mutation<
            ApiResponse<{ key: string; value: unknown; updated_at: string }>,
            { userId: number | string; key: string; value: unknown }
        >({
            query: ({ key, value }) => ({
                url: `/api/v1/me/preferences/${encodeURIComponent(key)}`,
                method: "PUT",
                data: { value },
                skipToast: true,
            }),
            // Show the new value straight away; put the old one back if saving fails.
            async onQueryStarted({ userId, key, value }, { dispatch, queryFulfilled }) {
                const patch = dispatch(
                    preferencesApi.util.updateQueryData("getPreferences", userId, (draft) => {
                        draft[key] = value;
                    }),
                );
                try {
                    await queryFulfilled;
                } catch {
                    patch.undo();
                }
            },
        }),
        clearPreference: builder.mutation<
            ApiResponse<{ key: string; removed: boolean }>,
            { userId: number | string; key: string }
        >({
            query: ({ key }) => ({
                url: `/api/v1/me/preferences/${encodeURIComponent(key)}`,
                method: "DELETE",
                skipToast: true,
            }),
            async onQueryStarted({ userId, key }, { dispatch, queryFulfilled }) {
                const patch = dispatch(
                    preferencesApi.util.updateQueryData("getPreferences", userId, (draft) => {
                        delete draft[key];
                    }),
                );
                try {
                    await queryFulfilled;
                } catch {
                    patch.undo();
                }
            },
        }),
    }),
});

export const {
    useGetPreferencesQuery,
    useSetPreferenceMutation,
    useClearPreferenceMutation,
} = preferencesApi;
