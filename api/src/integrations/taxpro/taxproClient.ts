
import axios, { AxiosInstance } from "axios";
import { taxproConfig } from "../../config/taxpro";
import { TaxProAuthResponse, TaxProCancelResponse, TaxProError, TaxProGenerateResponse } from "./types";

class TaxProClient {
    private authClient: AxiosInstance;
    private coreClient: AxiosInstance;
    private token: string | null = null;
    private tokenExpiry: Date | null = null;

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

    private async getAuthToken(): Promise<string> {
        // 1. Check if token is valid (with 2 min buffer)
        if (this.token && this.tokenExpiry && this.tokenExpiry.getTime() > Date.now() + 2 * 60 * 1000) {
            return this.token;
        }

        // 2. Refresh token
        try {
            console.log("[TaxPro] Refreshing Auth Token...");
            const res = await this.authClient.get<TaxProAuthResponse>("/auth");

            if (res.data.Status !== 1 || !res.data.Data?.AuthToken) {
                throw new Error(`Auth Failed: ${JSON.stringify(res.data.ErrorDetails)}`);
            }

            this.token = res.data.Data.AuthToken;
            // Parse "2023-10-27 15:47:50" -> Date
            // Assuming server time is reasonably close or we rely on explicit expiry
            this.tokenExpiry = new Date(String(res.data.Data.TokenExpiry));

            console.log("[TaxPro] Auth Token Refreshed. Expires:", this.tokenExpiry);
            return this.token;
        } catch (err: any) {
            console.error("[TaxPro] Auth Error:", err.message);
            throw {
                status: 401,
                code: "AUTH_FAILED",
                message: "Failed to authenticate with TaxPro GSP",
            };
        }
    }

    async generateEinvoice(payload: any): Promise<{ response: TaxProGenerateResponse; rawResponse: any }> {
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
    }

    async cancelEinvoice(irn: string, reasonCode: string, remark: string): Promise<{ response: TaxProCancelResponse; rawResponse: any }> {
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
    }
}

export const taxProClient = new TaxProClient();
