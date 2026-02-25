import useSWR, { SWRConfiguration } from "swr";
import { apiFetch } from "./api";

export function useSoftQuery<T>(path: string | null, options?: SWRConfiguration<T>) {
    return useSWR<T>(
        path,
        (url: string) => apiFetch<T>(url),
        {
            refreshInterval: 15000,
            revalidateOnFocus: true,
            dedupingInterval: 2500,
            ...options,
        }
    );
}
