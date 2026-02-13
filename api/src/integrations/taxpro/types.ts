
export interface TaxProAuthResponse {
    Status: number;
    ErrorDetails: any;
    InfoDtls: any;
    Data: {
        ClientId: string;
        UserName: string;
        AuthToken: string;
        TokenExpiry: string; // "2023-10-27 15:47:50"
    };
}

// FIX 4: Status can be number or string depending on endpoint
export interface TaxProGenerateResponse {
    Status: number | string; // 1 or "1" for success, 0 or "0" for error
    ErrorDetails?: Array<{
        ErrorCode: string;
        ErrorMessage: string;
    }>;
    InfoDtls?: Array<{
        InfCd: string;
        Desc: {
            AckNo: number;
            AckDt: string;
            Irn: string;
            SignedInvoice: string;
            SignedQRCode: string;
            Status: string;
            EwbNo?: string;
            EwbDt?: string;
            EwbValidTill?: string;
            Remarks?: string;
        };
    }>;
    Data?: any; // Sometimes data is here depending on API version
}

// FIX 4: Status can be number or string depending on endpoint
export interface TaxProCancelResponse {
    Status: number | string;
    ErrorDetails?: Array<{
        ErrorCode: string;
        ErrorMessage: string;
    }>;
    InfoDtls?: Array<{
        InfCd: string;
        Desc: {
            Irn: string;
            CancelDate: string;
        };
    }>;
}

// CODEX 7 + FIX 4: Get IRN response type (recovery endpoint)
export interface TaxProGetIrnResponse {
    Status: number | string; // 1 or "1" for success, 0 or "0" for error
    ErrorDetails?: Array<{
        ErrorCode: string;
        ErrorMessage: string;
    }>;
    InfoDtls?: Array<{
        InfCd: string;
        Desc: {
            AckNo: number;
            AckDt: string;
            Irn: string;
            SignedInvoice: string;
            SignedQRCode: string;
            Status: string;
            EwbNo?: string;
            EwbDt?: string;
            EwbValidTill?: string;
        };
    }>;
}

export interface TaxProError {
    status: number;
    code: string;
    message: string;
}
