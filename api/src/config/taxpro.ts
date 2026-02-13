
import { env } from "./env";

interface TaxProConfig {
    baseUrlAuth: string;
    baseUrlCore: string;
    aspId: string;
    password: string;
    gstin: string;
    username: string;
    eInvPwd: string;
    timeoutMs: number;
    qrCodeSize: number;
}

function getEnvVar(name: string): string {
    const val = process.env[name];
    if (!val) {
        throw new Error(`Missing required environment variable: ${name}`);
    }
    return val;
}

export const taxproConfig: TaxProConfig = {
    baseUrlAuth: getEnvVar("TAXPRO_BASE_URL_AUTH"),
    baseUrlCore: getEnvVar("TAXPRO_BASE_URL_CORE"),
    aspId: getEnvVar("TAXPRO_ASPID"),
    password: getEnvVar("TAXPRO_PASSWORD"),
    gstin: getEnvVar("TAXPRO_GSTIN"),
    username: getEnvVar("TAXPRO_USERNAME"),
    eInvPwd: getEnvVar("TAXPRO_EINVPWD"),
    timeoutMs: process.env.TAXPRO_TIMEOUT_MS ? Number(process.env.TAXPRO_TIMEOUT_MS) : 25000,
    qrCodeSize: process.env.TAXPRO_QR_CODE_SIZE ? Number(process.env.TAXPRO_QR_CODE_SIZE) : 250,
};
