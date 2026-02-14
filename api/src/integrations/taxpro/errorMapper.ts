// CODEX 2: TaxPro error mapping to user-friendly messages

export interface TaxProErrorMapping {
    code: string;
    message: string;
}

/**
 * Check if the response indicates a duplicate IRN
 */
export function isTaxProDuplicate(errorDetails: any): boolean {
    const errorMessage = errorDetails?.ErrorDetails?.[0]?.ErrorMessage || '';
    const errorCode = String(errorDetails?.ErrorDetails?.[0]?.ErrorCode || '');
    const lowerMsg = errorMessage.toLowerCase();

    const isDuplicate = (
        lowerMsg.includes('duplicate') ||
        lowerMsg.includes('already generated') ||
        lowerMsg.includes('irn already') ||
        errorCode === 'DUPLICATE_IRN' ||
        errorCode === '2150'
    );
    console.log(`[isTaxProDuplicate] Code: ${errorCode}, Msg: ${errorMessage}, Result: ${isDuplicate}`);
    return isDuplicate;
}

/**
 * Map TaxPro error details to internal error codes and user-friendly messages
 */
export function mapTaxProError(errorDetails: any): TaxProErrorMapping {
    if (isTaxProDuplicate(errorDetails)) {
        return {
            code: 'IRN_ALREADY_GENERATED',
            message: 'IRN has already been generated for this invoice.'
        };
    }
    const errorMessage = errorDetails?.ErrorDetails?.[0]?.ErrorMessage || '';
    const errorCode = String(errorDetails?.ErrorDetails?.[0]?.ErrorCode || '');
    const lowerMsg = errorMessage.toLowerCase();

    // Token/Authentication errors
    if (lowerMsg.includes('token expired') || lowerMsg.includes('invalid token') ||
        lowerMsg.includes('authentication failed')) {
        return {
            code: 'TAXPRO_TOKEN_INVALID',
            message: 'Authentication with GST provider failed. Please try again.'
        };
    }

    // GSTIN validation errors
    if (lowerMsg.includes('invalid gstin') || lowerMsg.includes('gstin') && lowerMsg.includes('invalid')) {
        return {
            code: 'GSTIN_INVALID',
            message: 'Invalid GSTIN format. Please check the GSTIN and try again.'
        };
    }

    // Cancel window expired (24 hours)
    if (lowerMsg.includes('cancel') && (lowerMsg.includes('24') || lowerMsg.includes('time') || lowerMsg.includes('expired'))) {
        return {
            code: 'IRN_CANCEL_WINDOW_EXPIRED',
            message: 'IRN can only be cancelled within 24 hours of generation.'
        };
    }

    // Network/Timeout errors
    if (lowerMsg.includes('timeout') || lowerMsg.includes('timed out') || errorCode === 'ECONNABORTED') {
        return {
            code: 'TAXPRO_TIMEOUT',
            message: 'Request to GST provider timed out. Please try again.'
        };
    }

    // Network errors
    if (lowerMsg.includes('network') || errorCode === 'ENOTFOUND' || errorCode === 'ECONNREFUSED') {
        return {
            code: 'TAXPRO_NETWORK_ERROR',
            message: 'Unable to connect to GST provider. Please check your internet connection.'
        };
    }

    // Invalid invoice data
    if (lowerMsg.includes('invalid') && (lowerMsg.includes('invoice') || lowerMsg.includes('data'))) {
        return {
            code: 'INVALID_INVOICE_DATA',
            message: 'Invalid invoice data. Please check all fields and try again.'
        };
    }

    // Default fallback - use provider message if available
    return {
        code: 'TAXPRO_ERROR',
        message: errorMessage || 'An error occurred while communicating with the GST provider.'
    };
}

/**
 * Create error details object with provider error information
 */
export function createTaxProErrorDetails(errorData: any, additionalDetails?: Record<string, any>): Record<string, any> {
    const errorDetails = errorData?.ErrorDetails?.[0];

    return {
        providerErrorCode: errorDetails?.ErrorCode || 'UNKNOWN',
        providerErrorMessage: errorDetails?.ErrorMessage || 'Unknown error',
        ...additionalDetails
    };
}
