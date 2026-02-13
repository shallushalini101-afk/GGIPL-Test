// CODEX 3: Central toast handler for API errors

import { toast } from 'sonner';

interface ApiErrorResponse {
    success: false;
    error: {
        code: string;
        message: string;
        details?: Record<string, any>;
    };
}

/**
 * Handle API errors and show appropriate toast notifications
 * @param error - Error object from fetch/axios
 */
export function handleApiError(error: any) {
    console.error('[API Error]', error);

    // Check if response has our standard error format
    if (error.response?.data?.error) {
        const apiError: ApiErrorResponse = error.response.data;
        const { code, message } = apiError.error;

        // Show toast with user-friendly message and error code for debugging
        toast.error(message, {
            description: code ? `Error Code: ${code}` : undefined,
            duration: 5000,
        });

        return;
    }

    // Check for network errors
    if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
        toast.error('Request timed out', {
            description: 'Please check your internet connection and try again.',
            duration: 5000,
        });
        return;
    }

    if (error.code === 'ERR_NETWORK' || !error.response) {
        toast.error('Network error', {
            description: 'Unable to connect to the server. Please check your internet connection.',
            duration: 5000,
        });
        return;
    }

    // Fallback for unexpected errors
    toast.error('Something went wrong', {
        description: error.message || 'Please try again later.',
        duration: 5000,
    });
}

/**
 * Show success toast
 * @param message - Success message
 * @param description - Optional description
 */
export function showSuccess(message: string, description?: string) {
    toast.success(message, {
        description,
        duration: 3000,
    });
}

/**
 * Show info toast
 * @param message - Info message
 * @param description - Optional description
 */
export function showInfo(message: string, description?: string) {
    toast.info(message, {
        description,
        duration: 3000,
    });
}
