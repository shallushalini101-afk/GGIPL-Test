export function formatDate(value?: string | Date | null): string {
    if (!value) return "-";
    const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

    // Preserve day for plain YYYY-MM-DD strings (avoid timezone shift).
    if (typeof value === "string") {
        const m = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (m) {
            const monthIdx = Number(m[2]) - 1;
            const mon = months[monthIdx] || m[2];
            return `${m[3]}-${mon}-${m[1]}`;
        }
    }

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "-";

    const day = String(date.getDate()).padStart(2, "0");
    const month = months[date.getMonth()];
    const year = date.getFullYear();

    return `${day}-${month}-${year}`;
}

export function formatBillingMonth(value?: string | null): string {
    if (!value) return "-";
    const m = String(value).match(/^(\d{4})-(\d{2})$/);
    if (!m) return "-";
    const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
    const monthIdx = Number(m[2]) - 1;
    const mon = months[monthIdx] || m[2];
    return `${mon}-${m[1]}`;
}
