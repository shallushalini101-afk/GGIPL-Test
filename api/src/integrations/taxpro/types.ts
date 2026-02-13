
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

export interface TaxProGenerateResponse {
    Status: string; // "1" for success, "0" for error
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

export interface TaxProCancelResponse {
    Status: string;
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

// CODEX 7: Get IRN response type (recovery endpoint)
export interface TaxProGetIrnResponse {
    Status: string; // "1" for success, "0" for error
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
