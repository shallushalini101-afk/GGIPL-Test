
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
                "Content-Type": "application/json",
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

        // CODEX 1: EWB endpoint (HTTPS enforced)
        this.ewbClient = axios.create({
            baseURL: "https://einvapi.charteredinfo.com/eiewb/dec/v1.03",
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
     * CODEX 3: Parse TokenExpiry from TaxPro auth response.
     * Format: "YYYY-MM-DD HH:mm:ss" (no timezone)
     * Assumption: IST (Asia/Kolkata) since TaxPro/NIC ecosystem operates in IST
     */
    private parseTokenExpiry(tokenExpiry: string): Date {
        // Parse "2023-10-27 15:47:50" as IST
        const [datePart, timePart] = tokenExpiry.split(' ');
        const [year, month, day] = datePart.split('-').map(Number);
        const [hour, minute, second] = timePart.split(':').map(Number);

        // Create date in IST (UTC+5:30)
        const istDate = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
        // Subtract IST offset (5h 30m = 19800000 ms) to get UTC
        const utcDate = new Date(istDate.getTime() - (5.5 * 60 * 60 * 1000));

        return utcDate;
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
     * CODEX 3: Auto-retry on 401/token invalid
     */
    private async callWithTokenRetry<T>(fn: () => Promise<T>): Promise<T> {
        try {
            return await fn();
        } catch (err: any) {
            // CODEX 3: If token invalid/expired, refresh and retry once
            if (err.response?.status === 401 || err.code === 'TOKEN_INVALID') {
                console.log('[TaxPro] Token error detected, refreshing and retrying once...');
                await this.getAuthToken(true); // Force refresh
                return await fn(); // Retry once
            }
            throw err;
        }
    }

    /**
     * CODEX 1 & 6: Generate E-Invoice
     * POST https://einvapi.charteredinfo.com/eicore/dec/v1.03/Invoice?QrCodeSize=250
     */
    async generateEinvoice(payload: any): Promise<{ response: TaxProGenerateResponse; rawResponse: any }> {
        // CODEX 10: NO auto-retry for generate (idempotency safety)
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
                console.error("[TaxPro] Generate IRN Error:", err.response?.data || err.message);
                throw err;
            }
        });
    }

    /**
     * CODEX 4: Cancel E-Invoice
     * POST https://einvapi.charteredinfo.com/eicore/dec/v1.03/Invoice/Cancel?QrCodeSize=250
     * Payload: { Irn, CnlRsn, CnlRem }
     */
    async cancelEinvoice(irnNumber: string, reasonCode: string, remark: string): Promise<{ response: TaxProCancelResponse; rawResponse: any }> {
        // CODEX 10: Retry allowed for cancel
        return this.callWithTokenRetry(async () => {
            return this.retryOnNetworkError(async () => {
                const token = await this.getAuthToken();
                try {
                    // CODEX 6: QrCodeSize=250
                    const url = `/Invoice/Cancel?QrCodeSize=${taxproConfig.qrCodeSize}`;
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
                    console.log(`[TaxPro] Fetching IRN details: ${irnNumber}`);

                    const res = await this.coreClient.get<TaxProGetIrnResponse>(url, {
                        headers: {
                            AuthToken: token,
                        },
                    });

                    console.log(`[TaxPro] Get IRN response: Status=${res.data.Status}`);
                    return { response: res.data, rawResponse: res.data };
                } catch (err: any) {
                    console.error("[TaxPro] Get IRN Error:", err.response?.data || err.message);
                    throw err;
                }
            });
        });
    }
}

export const taxProClient = new TaxProClient();
