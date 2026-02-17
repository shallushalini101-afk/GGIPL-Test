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
            const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
            const m = dateString.match(/^(\d{4})-(\d{2})-(\d{2})/);
            if (m) {
                const monthIdx = Number(m[2]) - 1;
                const mon = months[monthIdx] || m[2];
                return `${m[3]}-${mon}-${m[1]}`;
            }

            const date = new Date(dateString);
            if (isNaN(date.getTime())) return dateString;
            const day = date.getDate().toString().padStart(2, '0');
            const month = months[date.getMonth()];
            const year = date.getFullYear();

            return `${day}-${month}-${year}`;
        } catch (e) {
            return dateString;
        }
    };

    useEffect(() => {
        setDisplayValue(formatDate(value));
    }, [value]);

    const handleContainerClick = () => {
        if (!disabled && inputRef.current) {
            inputRef.current.showPicker();
        }
    };

    return (
        <div
            className={`relative w-full cursor-pointer group ${disabled ? "opacity-60 cursor-not-allowed" : ""}`}
            onClick={handleContainerClick}
        >
            <div
                className={`
          flex items-center justify-between
          w-full border rounded-md px-3 py-2 bg-white text-textPrimary 
          placeholder:text-textMuted transition duration-150
          ${error ? "border-red-500" : "border-[color:var(--border)]"}
          ${!disabled && "group-hover:border-gray-400"}
          ${className}
        `}
            >
                <span className={`${!displayValue ? "text-textMuted opacity-50" : ""}`}>
                    {displayValue || placeholder}
                </span>
                <Calendar className="h-4 w-4 text-textMuted" />
            </div>

            <input
                ref={inputRef}
                type="date"
                value={value || ""}
                onChange={(e) => onChange(e.target.value)}
                disabled={disabled}
                min={min}
                max={max}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                style={{ pointerEvents: disabled ? "none" : "auto" }}
            />
        </div>
    );
}
