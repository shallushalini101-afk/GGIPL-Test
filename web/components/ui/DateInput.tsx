"use client";

import { useState, useEffect, useRef } from "react";
import { Calendar } from "lucide-react";

interface DateInputProps {
    value: string | undefined | null;
    onChange: (value: string) => void;
    placeholder?: string;
    disabled?: boolean;
    className?: string;
    error?: boolean;
    min?: string;
    max?: string;
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

function createValidDate(y: number, m: number, d: number): string | null {
    if (m < 1 || m > 12) return null;
    const daysInMonth = new Date(y, m, 0).getDate();
    if (d < 1 || d > daysInMonth) return null;
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function parseDateString(input: string): string | null {
    if (!input) return "";

    const str = input.trim();

    // Try YYYY-MM-DD
    const ymdMatch = str.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
    if (ymdMatch) {
        const y = parseInt(ymdMatch[1], 10);
        const m = parseInt(ymdMatch[2], 10);
        const d = parseInt(ymdMatch[3], 10);
        return createValidDate(y, m, d);
    }

    // Try DD-MON-YYYY or DD-MM-YYYY
    const dmyMatch = str.match(/^(\d{1,2})[-/.\s]+([A-Za-z]{3}|\d{1,2})[-/.\s]+(\d{4})$/);
    if (dmyMatch) {
        const d = parseInt(dmyMatch[1], 10);
        const mStr = dmyMatch[2];
        const y = parseInt(dmyMatch[3], 10);

        let m: number;
        if (/^\d{1,2}$/.test(mStr)) {
            m = parseInt(mStr, 10);
        } else {
            m = MONTHS.findIndex(mon => mon.toLowerCase() === mStr.substring(0, 3).toLowerCase()) + 1;
        }
        return createValidDate(y, m, d);
    }

    // Try parsing strictly with Date
    const date = new Date(str);
    if (!isNaN(date.getTime())) {
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    }

    return null;
}

export function DateInput({
    value,
    onChange,
    placeholder = "DD-MON-YYYY",
    disabled = false,
    className = "",
    error = false,
    min,
    max,
}: DateInputProps) {
    const [displayValue, setDisplayValue] = useState("");
    const inputRef = useRef<HTMLInputElement>(null);

    // Format YYYY-MM-DD to DD-MON-YYYY
    const formatDate = (dateString: string | undefined | null) => {
        if (!dateString) return "";
        try {
            const m = dateString.match(/^(\d{4})-(\d{2})-(\d{2})/);
            if (m) {
                const monthIdx = Number(m[2]) - 1;
                const mon = MONTHS[monthIdx] || m[2];
                return `${m[3]}-${mon}-${m[1]}`;
            }

            const date = new Date(dateString);
            if (isNaN(date.getTime())) return dateString;
            const day = date.getDate().toString().padStart(2, '0');
            const month = MONTHS[date.getMonth()];
            const year = date.getFullYear();

            return `${day}-${month}-${year}`;
        } catch (e) {
            return dateString;
        }
    };

    useEffect(() => {
        setDisplayValue(formatDate(value));
    }, [value]);

    const handleBlur = () => {
        if (!displayValue) {
            onChange("");
            return;
        }
        const parsed = parseDateString(displayValue);
        if (parsed !== null) {
            onChange(parsed);
            setDisplayValue(formatDate(parsed));
        } else {
            // Revert to prev valid if invalid
            setDisplayValue(formatDate(value));
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleBlur();
        }
    };

    const handleCalendarClick = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (!disabled && inputRef.current) {
            try {
                inputRef.current.showPicker();
            } catch (err) {
                // Fallback if showPicker is not supported
                inputRef.current.click();
            }
        }
    };

    return (
        <div className={`relative w-full group ${disabled ? "opacity-60 cursor-not-allowed" : ""}`}>
            <div
                className={`
          flex items-center justify-between
          w-full border rounded-md px-3 py-2 bg-white text-textPrimary 
          focus-within:border-primary transition duration-150 relative
          ${error ? "border-red-500" : "border-[color:var(--border)]"}
          ${!disabled && "group-hover:border-gray-400"}
          ${className}
        `}
            >
                <input
                    type="text"
                    value={displayValue}
                    onChange={(e) => setDisplayValue(e.target.value)}
                    onBlur={handleBlur}
                    onKeyDown={handleKeyDown}
                    placeholder={placeholder}
                    disabled={disabled}
                    className="w-full bg-transparent outline-none flex-1 min-w-0 placeholder:text-textMuted"
                />
                <div
                    className="w-6 h-6 ml-2 flex items-center justify-center cursor-pointer relative shrink-0"
                    onClick={handleCalendarClick}
                >
                    <Calendar className="h-4 w-4 text-textMuted" />
                    <input
                        ref={inputRef}
                        type="date"
                        value={value || ""}
                        onChange={(e) => onChange(e.target.value)}
                        disabled={disabled}
                        min={min}
                        max={max}
                        className="absolute inset-0 opacity-0 cursor-pointer -z-10"
                        style={{ pointerEvents: "none" }}
                    />
                </div>
            </div>
        </div>
    );
}
