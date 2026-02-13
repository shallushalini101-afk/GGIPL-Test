export function hasMoreThanTwoDecimals(value: any): boolean {
    if (value === null || value === undefined) return false;

    if (typeof value === "number") {
        const s = value.toString();
        if (s.includes(".")) {
            return s.split(".")[1].length > 2;
        }
    }

    if (typeof value === "string") {
        if (!isNaN(Number(value)) && value.includes(".")) {
            return value.split(".")[1].length > 2;
        }
    }

    if (Array.isArray(value)) {
        return value.some((item) => hasMoreThanTwoDecimals(item));
    }

    if (typeof value === "object") {
        return Object.values(value).some((val) => hasMoreThanTwoDecimals(val));
    }

    return false;
}

export const PRECISION_ERROR_MESSAGE = "items amount must not contain more than 2 decimals";
