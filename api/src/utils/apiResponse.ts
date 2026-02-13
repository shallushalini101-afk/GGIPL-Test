// CODEX 1: Standard API error response format

export interface ApiError {
    success: false;
    error: {
        code: string;
        message: string;
        details?: Record<string, any>;
    };
}

export interface ApiSuccess<T = any> {
    success: true;
    data: T;
}

export type ApiResponse<T = any> = ApiSuccess<T> | ApiError;

/**
 * Create standardized error response
 * @param code - Internal error code (e.g., "IRN_CANCEL_WINDOW_EXPIRED")
 * @param message - User-readable message (safe to show in UI)
 * @param details - Optional additional details (must not include secrets)
 */
export function createErrorResponse(
    code: string,
    message: string,
    details?: Record<string, any>
): ApiError {
    // Sanitize details to ensure no secrets are leaked
    const sanitizedDetails = details ? sanitizeDetails(details) : undefined;

    return {
        success: false,
        error: {
            code,
            message,
            ...(sanitizedDetails && { details: sanitizedDetails })
        }
    };
}

/**
 * Create standardized success response
 */
export function createSuccessResponse<T>(data: T): ApiSuccess<T> {
    return {
        success: true,
        data
    };
}

/**
 * Sanitize details object to remove sensitive fields
 */
function sanitizeDetails(details: Record<string, any>): Record<string, any> {
    const sensitiveKeys = [
        'authtoken', 'password', 'einvpwd', 'token', 'secret',
        'apikey', 'api_key', 'authorization', 'jwt'
    ];

    const sanitized: Record<string, any> = {};

    for (const [key, value] of Object.entries(details)) {
        const lowerKey = key.toLowerCase();

        // Skip sensitive keys
        if (sensitiveKeys.some(sensitive => lowerKey.includes(sensitive))) {
            continue;
        }

        sanitized[key] = value;
    }

    return sanitized;
}

/**
 * Express error handler middleware
 */
export function errorHandler(err: any, req: any, res: any, next: any) {
    console.error('[Error Handler]', err);

    // If error already has our standard format, use it
    if (err.success === false && err.error) {
        return res.status(err.status || 500).json(err);
    }

    // If error has status and message, convert to standard format
    if (err.status && err.message) {
        const errorResponse = createErrorResponse(
            err.code || 'INTERNAL_ERROR',
            err.message,
            err.details
        );
        return res.status(err.status).json(errorResponse);
    }

    // Default fallback for unexpected errors
    const errorResponse = createErrorResponse(
        'INTERNAL_ERROR',
        'An unexpected error occurred',
        { originalError: err.message }
    );

    return res.status(500).json(errorResponse);
}
