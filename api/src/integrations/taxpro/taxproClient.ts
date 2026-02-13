
import axios, { AxiosInstance } from "axios";
import { taxproConfig } from "../../config/taxpro";
import { TaxProAuthResponse, TaxProCancelResponse, TaxProError, TaxProGenerateResponse } from "./types";

interface TokenCacheEntry {
    token: string;
    fetchedAt: Date;
    expiresAt: Date;
}

class TaxProClient {
    private authClient: AxiosInstance;
    private coreClient: AxiosInstance;
    private tokenCache: Map<string, TokenCacheEntry> = new Map();
    private readonly TOKEN_TTL_MINUTES = 360; // TaxPro AuthToken validity: 360 minutes
    private readonly TOKEN_BUFFER_MINUTES = 5; // Refresh 5 min before expiry

    constructor() {
        this.authClient = axios.create({
            baseURL: taxproConfig.baseUrlAuth,
            timeout: taxproConfig.timeoutMs,
            headers: {
                "Content-Type": "application/json",
                aspid: taxproConfig.aspId,
                password: taxproConfig.password,
                Gstin: taxproConfig.gstin,
                user_name: taxproConfig.username,
                eInvPwd: taxproConfig.eInvPwd,
            },
        });

        this.coreClient = axios.create({
            baseURL: taxproConfig.baseUrlCore,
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
        // Cache key based on GSTIN + username + environment
        return `${taxproConfig.gstin}:${taxproConfig.username}:${process.env.NODE_ENV || 'development'}`;
    }

    /**
     * Parse TokenExpiry from TaxPro auth response.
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

        // 1. Check if cached token is valid (with buffer)
        if (!forceRefresh && cached) {
            const bufferMs = this.TOKEN_BUFFER_MINUTES * 60 * 1000;
            if (cached.expiresAt.getTime() > Date.now() + bufferMs) {
                console.log(`[TaxPro] Using cached AuthToken (expires: ${cached.expiresAt.toISOString()})`);
                return cached.token;
            }
        }

        // 2. Refresh token
        try {
            console.log("[TaxPro] Fetching new AuthToken...");
            const res = await this.authClient.get<TaxProAuthResponse>("/auth");

            if (res.data.Status !== 1 || !res.data.Data?.AuthToken) {
                throw new Error(`Auth Failed: ${JSON.stringify(res.data.ErrorDetails)}`);
            }

            const fetchedAt = new Date();
            let expiresAt: Date;

            // Use TokenExpiry as authoritative if present, otherwise fallback to 360 min TTL
            if (res.data.Data.TokenExpiry) {
                expiresAt = this.parseTokenExpiry(res.data.Data.TokenExpiry);
                console.log(`[TaxPro] Using TokenExpiry from response: ${res.data.Data.TokenExpiry} (IST) -> ${expiresAt.toISOString()} (UTC)`);
            } else {
                expiresAt = new Date(fetchedAt.getTime() + this.TOKEN_TTL_MINUTES * 60 * 1000);
                console.log(`[TaxPro] TokenExpiry not provided, using fallback TTL: ${this.TOKEN_TTL_MINUTES} minutes`);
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
                // SEK not currently used in generate/cancel flows
            }

            console.log(`[TaxPro] AuthToken cached (expires: ${expiresAt.toISOString()})`);
            return res.data.Data.AuthToken;
        } catch (err: any) {
            console.error("[TaxPro] Auth Error:", err.message);
            throw {
                status: 401,
                code: "AUTH_FAILED",
                message: "Failed to authenticate with TaxPro GSP",
            };
        }
    }

    private async callWithRetry<T>(fn: () => Promise<T>, retryOnTokenError = true): Promise<T> {
        try {
            return await fn();
        } catch (err: any) {
            // Auto-retry once if token invalid/expired
            if (retryOnTokenError && (err.response?.status === 401 || err.code === 'TOKEN_INVALID')) {
                console.log('[TaxPro] Token error detected, refreshing and retrying once...');
                await this.getAuthToken(true); // Force refresh
                return await fn(); // Retry once
            }
            throw err;
        }
    }

    async generateEinvoice(payload: any): Promise<{ response: TaxProGenerateResponse; rawResponse: any }> {
        return this.callWithRetry(async () => {
            const token = await this.getAuthToken();
            try {
                const url = `/Invoice?QrCodeSize=${taxproConfig.qrCodeSize}`;
                const startTime = Date.now();

                console.log(`[TaxPro] Generating IRN for: ${payload.DocDtls?.No}`);

                const res = await this.coreClient.post<TaxProGenerateResponse>(url, payload, {
                    headers: {
                        AuthToken: token,
                    },
                });

                const duration = Date.now() - startTime;
                console.log(`[TaxPro] Generate IRN Status: ${res.status} (${duration}ms)`);

                if (res.status !== 200) {
                    throw {
                        status: res.status,
                        code: "HTTP_ERROR",
                        message: `TaxPro API returned ${res.status}`,
                    };
                }

                return { response: res.data, rawResponse: res.data };
            } catch (err: any) {
                const status = err.response?.status || 502;
                const data = err.response?.data;
                throw {
                    status,
                    code: "IntegrationError",
                    message: data ? JSON.stringify(data) : err.message,
                };
            }
        }, false); // Do NOT retry IRN generation if request reached provider
    }

    async cancelEinvoice(irn: string, reasonCode: string, remark: string): Promise<{ response: TaxProCancelResponse; rawResponse: any }> {
        return this.callWithRetry(async () => {
            const token = await this.getAuthToken();
            try {
                const url = `/Invoice/Cancel`;
                const startTime = Date.now();

                const payload = {
                    Irn: irn,
                    CnlRsn: reasonCode,
                    CnlRem: remark,
                };

                console.log(`[TaxPro] Cancelling IRN: ${irn}`);

                const res = await this.coreClient.post<TaxProCancelResponse>(url, payload, {
                    headers: {
                        AuthToken: token,
                    },
                });

                const duration = Date.now() - startTime;
                console.log(`[TaxPro] Cancel IRN Status: ${res.status} (${duration}ms)`);

                return { response: res.data, rawResponse: res.data };
            } catch (err: any) {
                const status = err.response?.status || 502;
                const data = err.response?.data;
                throw {
                    status,
                    code: "IntegrationError",
                    message: data ? JSON.stringify(data) : err.message,
                };
            }
        });
    }
}

export const taxProClient = new TaxProClient();
