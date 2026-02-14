
import axios, { AxiosInstance } from "axios";
import { taxproConfig } from "../../config/taxpro";
import { TaxProAuthResponse, TaxProCancelResponse, TaxProError, TaxProGenerateResponse, TaxProGetIrnResponse } from "./types";

interface TokenCacheEntry {
    token: string;
    fetchedAt: Date;
    expiresAt: Date;
}

class TaxProClient {
    private authClient: AxiosInstance;
    private coreClient: AxiosInstance;
    private ewbClient: AxiosInstance;
    private tokenCache: Map<string, TokenCacheEntry> = new Map();
    private readonly TOKEN_BUFFER_MINUTES = 5; // Refresh 5 min before expiry

    constructor() {
        // CODEX 1: Exact TaxPro URLs from Postman
        this.authClient = axios.create({
            baseURL: "https://einvapi.charteredinfo.com/eivital/dec/v1.04",
            timeout: taxproConfig.timeoutMs,
            headers: {
                // FIX 2: No Content-Type on GET (only for POSTs)
                // CODEX 2: AUTH headers exactly as per Postman
                aspid: taxproConfig.aspId,
                password: taxproConfig.password,
                Gstin: taxproConfig.gstin,
                user_name: taxproConfig.username,
                eInvPwd: taxproConfig.eInvPwd,
            },
        });

        this.coreClient = axios.create({
            baseURL: "https://einvapi.charteredinfo.com/eicore/dec/v1.03",
            timeout: taxproConfig.timeoutMs,
            headers: {
                "Content-Type": "application/json",
                // CODEX 2: GENERATE/CANCEL base headers (AuthToken added per-request)
                aspid: taxproConfig.aspId,
                password: taxproConfig.password,
                Gstin: taxproConfig.gstin,
                user_name: taxproConfig.username,
            },
        });

        // FIX 6: EWB endpoint with configurable protocol (default HTTPS)
        const ewbProtocol = process.env.TAXPRO_EWB_PROTOCOL || 'https';
        this.ewbClient = axios.create({
            baseURL: `${ewbProtocol}://einvapi.charteredinfo.com/eiewb/dec/v1.03`,
            timeout: taxproConfig.timeoutMs,
            headers: {
                "Content-Type": "application/json",
                aspid: taxproConfig.aspId,
                password: taxproConfig.password,
                Gstin: taxproConfig.gstin,
                user_name: taxproConfig.username,
            },
        });
    }

    private getCacheKey(): string {
        // CODEX 3: Cache key based on GSTIN + username + aspid
        return `${taxproConfig.gstin}:${taxproConfig.username}:${taxproConfig.aspId}`;
    }

    /**
     * CHANGE 1: Parse TokenExpiry from TaxPro auth response.
     * Format: "YYYY-MM-DD HH:mm:ss" (no timezone)
     * TokenExpiry is IST wall-clock without TZ; we interpret as IST and convert to UTC by subtracting 5h30m once.
     * Example: "2026-02-14 02:42:47" IST => "2026-02-13T21:12:47.000Z" UTC
     */
    private parseTokenExpiry(tokenExpiry: string): Date {
        // Parse "2026-02-14 02:42:47" as IST wall-clock
        const [datePart, timePart] = tokenExpiry.split(' ');
        const [year, month, day] = datePart.split('-').map(Number);
        const [hour, minute, second] = timePart.split(':').map(Number);

        // CHANGE 1: Create date treating IST wall-clock as if it were UTC (not actually UTC!)
        const istWallClockInterpretedAsUtc = new Date(Date.UTC(year, month - 1, day, hour, minute, second));

        // Subtract IST offset (5h 30m = 19800000 ms) exactly once to get actual UTC
        const actualUtc = new Date(istWallClockInterpretedAsUtc.getTime() - (5.5 * 60 * 60 * 1000));

        return actualUtc;
    }

    private async getAuthToken(forceRefresh = false): Promise<string> {
        const cacheKey = this.getCacheKey();
        const cached = this.tokenCache.get(cacheKey);

        // CODEX 3: Check if cached token is valid (with buffer)
        if (!forceRefresh && cached) {
            const bufferMs = this.TOKEN_BUFFER_MINUTES * 60 * 1000;
            if (cached.expiresAt.getTime() > Date.now() + bufferMs) {
                console.log(`[TaxPro] Using cached AuthToken (expires: ${cached.expiresAt.toISOString()})`);
                return cached.token;
            }
        }

        // CODEX 10: Retry allowed for auth
        return this.retryOnNetworkError(async () => {
            console.log("[TaxPro] Fetching new AuthToken...");
            const res = await this.authClient.get<TaxProAuthResponse>("/auth");

            if (res.data.Status !== 1 || !res.data.Data?.AuthToken) {
                throw new Error(`Auth Failed: ${JSON.stringify(res.data.ErrorDetails)}`);
            }

            const fetchedAt = new Date();
            let expiresAt: Date;

            // CODEX 3: Use TokenExpiry as authoritative if present
            if (res.data.Data.TokenExpiry) {
                expiresAt = this.parseTokenExpiry(res.data.Data.TokenExpiry);
                console.log(`[TaxPro] Using TokenExpiry from response: ${res.data.Data.TokenExpiry} (IST) -> ${expiresAt.toISOString()} (UTC)`);
            } else {
                // Fallback to 360 min if TokenExpiry not provided
                expiresAt = new Date(fetchedAt.getTime() + 360 * 60 * 1000);
                console.log(`[TaxPro] TokenExpiry not provided, using fallback TTL: 360 minutes`);
            }

            // Cache the token
            this.tokenCache.set(cacheKey, {
                token: res.data.Data.AuthToken,
                fetchedAt,
                expiresAt,
            });

            // Store SEK only if non-empty (optional field, not used in current flow)
            if ((res.data.Data as any).Sek && (res.data.Data as any).Sek.trim()) {
                console.log(`[TaxPro] SEK received (length: ${(res.data.Data as any).Sek.length})`);
            }

            console.log(`[TaxPro] AuthToken cached (expires: ${expiresAt.toISOString()})`);
            return res.data.Data.AuthToken;
        });
    }

    /**
     * CODEX 10: Retry helper for network/timeout/5xx errors
     */
    private async retryOnNetworkError<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
        let lastError: any;
        for (let attempt = 0; attempt <= maxRetries; attempt++) {
            try {
                return await fn();
            } catch (err: any) {
                lastError = err;
                const isRetryable =
                    err.code === 'ECONNABORTED' ||
                    err.code === 'ETIMEDOUT' ||
                    (err.response?.status >= 500 && err.response?.status < 600);

                if (isRetryable && attempt < maxRetries) {
                    console.log(`[TaxPro] Retryable error (${err.code || err.response?.status}), retrying... (${attempt + 1}/${maxRetries})`);
                    continue;
                }
                break;
            }
        }
        throw lastError;
    }

    /**
     * CHANGE 2 & 3: Auto-retry on token-invalid with enhanced detection
     */
    private async callWithTokenRetry<T>(fn: () => Promise<T>, detectDuplicate = false): Promise<T> {
        try {
            return await fn();
        } catch (err: any) {
            const errorData = err.response?.data;

            // CHANGE 3: Enhanced token-invalid detection (check ErrorDetails content)
            const isTokenInvalid =
                err.response?.status === 401 ||
                err.code === 'TOKEN_INVALID' ||
                this.isTokenExpiredError(errorData);

            if (isTokenInvalid) {
                // CHANGE 2: Tightened duplicate detection (no Status='0' check)
                if (detectDuplicate && errorData) {
                    const errorMsg = errorData.ErrorDetails?.[0]?.ErrorMessage || '';
                    const errorCode = errorData.ErrorDetails?.[0]?.ErrorCode || '';

                    // Only treat as duplicate based on specific error messages/codes
                    const isDuplicate =
                        errorMsg.toLowerCase().includes('duplicate') ||
                        errorMsg.toLowerCase().includes('already generated') ||
                        errorMsg.toLowerCase().includes('irn already') ||
                        errorCode === 'DUPLICATE_IRN'; // Known duplicate error code

                    if (isDuplicate) {
                        console.log('[TaxPro] Duplicate/processed error detected, NOT retrying generate');
                        throw { ...err, isDuplicateError: true }; // Flag for Get IRN recovery
                    }
                }

                console.log('[TaxPro] Token error detected, refreshing and retrying once...');
                await this.getAuthToken(true); // Force refresh
                return await fn(); // Retry once
            }
            throw err;
        }
    }

    /**
     * CHANGE 3: Check if error indicates token expired/invalid in ErrorDetails
     */
    private isTokenExpiredError(errorData: any): boolean {
        if (!errorData?.ErrorDetails) return false;

        const errorMsg = (errorData.ErrorDetails[0]?.ErrorMessage || '').toLowerCase();
        return errorMsg.includes('token expired') ||
            errorMsg.includes('invalid token') ||
            errorMsg.includes('token invalid') ||
            errorMsg.includes('authentication failed');
    }

    /**
     * CODEX 1 & 6: Generate E-Invoice
     * POST https://einvapi.charteredinfo.com/eicore/dec/v1.03/Invoice?QrCodeSize=250
     */
    async generateEinvoice(payload: any): Promise<{ response: TaxProGenerateResponse; rawResponse: any }> {
        // CODEX 10 + FIX 5: NO network retry, but token retry with duplicate detection
        return this.callWithTokenRetry(async () => {
            const token = await this.getAuthToken();
            try {
                // CODEX 6: QrCodeSize=250 (default, overrideable via env)
                const url = `/Invoice?QrCodeSize=${taxproConfig.qrCodeSize}`;
                const startTime = Date.now();

                console.log(`[TaxPro] Generating IRN for: ${payload.DocDtls?.No}`);

                const res = await this.coreClient.post<TaxProGenerateResponse>(url, payload, {
                    headers: {
                        // CODEX 2: GENERATE headers with AuthToken
                        AuthToken: token,
                    },
                });

                const duration = Date.now() - startTime;
                console.log(`[TaxPro] Generate IRN response (${duration}ms): Status=${res.data.Status}`);

                return { response: res.data, rawResponse: res.data };
            } catch (err: any) {
                const errorData = err.response?.data;
                console.error("[TaxPro] Generate IRN Error:", JSON.stringify(errorData || err.message, null, 2));
                throw err;
            }
        });
    }

    /**
     * CODEX 4: Cancel E-Invoice
     * POST https://einvapi.charteredinfo.com/eicore/dec/v1.03/Invoice/Cancel
     * Payload: { Irn, CnlRsn, CnlRem }
     * FIX 3: QrCodeSize removed by default (gate behind env if needed)
     */
    async cancelEinvoice(irnNumber: string, reasonCode: string, remark: string): Promise<{ response: TaxProCancelResponse; rawResponse: any }> {
        // CODEX 10: Retry allowed for cancel
        return this.callWithTokenRetry(async () => {
            return this.retryOnNetworkError(async () => {
                const token = await this.getAuthToken();
                try {
                    // FIX 3: QrCodeSize optional on Cancel (only if env flag set)
                    const qrCodeParam = process.env.TAXPRO_CANCEL_QRCODE_SIZE
                        ? `?QrCodeSize=${process.env.TAXPRO_CANCEL_QRCODE_SIZE}`
                        : '';
                    const url = `/Invoice/Cancel${qrCodeParam}`;
                    const startTime = Date.now();

                    // CODEX 4: Exact cancel payload format from Postman
                    const payload = {
                        Irn: irnNumber,
                        CnlRsn: reasonCode, // "1", "2", "3", or "4"
                        CnlRem: remark,
                    };

                    console.log(`[TaxPro] Cancelling IRN: ${irnNumber}, Reason: ${reasonCode}`);

                    const res = await this.coreClient.post<TaxProCancelResponse>(url, payload, {
                        headers: {
                            // CODEX 2: CANCEL headers with AuthToken
                            AuthToken: token,
                        },
                    });

                    const duration = Date.now() - startTime;
                    console.log(`[TaxPro] Cancel IRN response (${duration}ms): Status=${res.data.Status}`);

                    return { response: res.data, rawResponse: res.data };
                } catch (err: any) {
                    console.error("[TaxPro] Cancel IRN Error:", err.response?.data || err.message);
                    throw err;
                }
            });
        });
    }

    /**
     * CODEX 7: Get IRN (recovery endpoint)
     * GET https://einvapi.charteredinfo.com/eicore/dec/v1.03/Invoice/irn/{irnNumber}
     */
    async getIrn(irnNumber: string): Promise<{ response: TaxProGetIrnResponse; rawResponse: any }> {
        return this.callWithTokenRetry(async () => {
            return this.retryOnNetworkError(async () => {
                const token = await this.getAuthToken();
                try {
                    const url = `/Invoice/irn/${irnNumber}`;
                    console.log(`[TaxPro] Fetching IRN details by IRN: ${irnNumber}`);

                    const res = await this.coreClient.get<TaxProGetIrnResponse>(url, {
                        headers: {
                            AuthToken: token,
                        },
                    });

                    console.log(`[TaxPro] Get IRN response: Status=${res.data.Status}`);
                    return { response: res.data, rawResponse: res.data };
                } catch (err: any) {
                    console.error("[TaxPro] Get IRN by IRN Error:", err.response?.data || err.message);
                    throw err;
                }
            });
        });
    }

    /**
     * Get IRN by Details (recovery endpoint)
     * GET https://einvapi.charteredinfo.com/eicore/dec/v1.03/Invoice?docNo={docNo}&docTyp={docTyp}&docDt={docDt}
     */
    async getIrnByDetails(docNo: string, docTyp: string, docDt: string): Promise<{ response: TaxProGetIrnResponse; rawResponse: any }> {
        return this.callWithTokenRetry(async () => {
            return this.retryOnNetworkError(async () => {
                const token = await this.getAuthToken();
                try {
                    // NIC standard: docNo, docTyp, docDt
                    const url = `/Invoice?docNo=${encodeURIComponent(docNo)}&docTyp=${encodeURIComponent(docTyp)}&docDt=${encodeURIComponent(docDt)}`;
                    console.log(`[TaxPro] Fetching IRN details by doc: ${docNo}, ${docTyp}, ${docDt}`);

                    const res = await this.coreClient.get<TaxProGetIrnResponse>(url, {
                        headers: {
                            AuthToken: token,
                        },
                    });

                    console.log(`[TaxPro] Get IRN by Details response: Status=${res.data.Status}`);
                    return { response: res.data, rawResponse: res.data };
                } catch (err: any) {
                    console.error("[TaxPro] Get IRN by Details Error:", err.response?.data || err.message);
                    throw err;
                }
            });
        });
    }
}

export const taxProClient = new TaxProClient();
