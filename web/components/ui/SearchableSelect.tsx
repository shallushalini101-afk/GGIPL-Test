import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, X } from "lucide-react";

export type Option = {
    value: string;
    label: string;
};

type SearchableSelectProps = {
    options: Option[];
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    disabled?: boolean;
    className?: string;
    error?: boolean;
};

export function SearchableSelect({
    options,
    value,
    onChange,
    placeholder = "Select...",
    disabled = false,
    className = "",
    error = false,
}: SearchableSelectProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [search, setSearch] = useState("");
    const [coords, setCoords] = useState({ top: 0, left: 0, width: 0 });
    const containerRef = useRef<HTMLDivElement>(null);
    const dropdownRef = useRef<HTMLDivElement>(null);

    const updateDropdownPosition = () => {
        if (!containerRef.current) return;
        const rect = containerRef.current.getBoundingClientRect();
        setCoords({
            top: rect.bottom,
            left: rect.left,
            width: rect.width,
        });
    };

    // Close on escape key
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape" && isOpen) {
                setIsOpen(false);
            }
        };
        document.addEventListener("keydown", handleKeyDown);
        return () => document.removeEventListener("keydown", handleKeyDown);
    }, [isOpen]);

    const selectedOption = options.find((o) => o.value === value);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (
                containerRef.current &&
                !containerRef.current.contains(event.target as Node) &&
                dropdownRef.current &&
                !dropdownRef.current.contains(event.target as Node)
            ) {
                setIsOpen(false);
            }
        };

        const handleScroll = (event: Event) => {
            if (!isOpen) return;
            const target = event.target;
            if (
                target instanceof Node &&
                dropdownRef.current &&
                dropdownRef.current.contains(target)
            ) {
                return;
            }
            // Keep dropdown open and anchored while parent/page scrolls.
            requestAnimationFrame(updateDropdownPosition);
        };

        const handleResize = () => {
            if (isOpen) updateDropdownPosition();
        };

        // Use capture for scroll to detect scrolling in any parent container
        document.addEventListener("mousedown", handleClickOutside);
        window.addEventListener("scroll", handleScroll, true);
        window.addEventListener("resize", handleResize);

        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
            window.removeEventListener("scroll", handleScroll, true);
            window.removeEventListener("resize", handleResize);
        };
    }, [isOpen]);

    useEffect(() => {
        if (isOpen && containerRef.current) {
            updateDropdownPosition();
            setSearch("");
        }
    }, [isOpen]);

    const filteredOptions = options.filter((option) =>
        option.label.toLowerCase().includes(search.toLowerCase())
    );

    const toggle = () => {
        if (!disabled) {
            setIsOpen((prev) => !prev);
        }
    };

    return (
        <div className={`relative ${className}`} ref={containerRef}>
            <div
                className={`input flex items-center justify-between cursor-pointer ${error ? "border-error" : ""
                    } ${disabled ? "bg-gray-100 cursor-not-allowed text-textMuted" : "bg-white"}`}
                onClick={toggle}
            >
                <div className="flex-1 min-w-0">
                    <span className={`block truncate ${!selectedOption ? "text-textMuted" : ""}`}>
                        {selectedOption ? selectedOption.label : placeholder}
                    </span>
                </div>
                <ChevronDown className="h-4 w-4 text-textMuted flex-shrink-0 ml-2" />
            </div>

            {isOpen && !disabled && createPortal(
                <div
                    ref={dropdownRef}
                    style={{
                        position: "fixed",
                        top: coords.top,
                        left: coords.left,
                        width: coords.width,
                    }}
                    className="z-[9999] mt-1 bg-white border border-border rounded-md shadow-lg max-h-60 overflow-hidden flex flex-col"
                >
                    <div className="p-2 border-b border-border bg-white sticky top-0">
                        <input
                            autoFocus
                            className="w-full text-sm p-1 outline-none border-b border-transparent focus:border-primary placeholder:text-textMuted"
                            placeholder="Search..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            onClick={(e) => e.stopPropagation()}
                        />
                    </div>
                    <div className="overflow-y-auto flex-1">
                        {filteredOptions.length === 0 ? (
                            <div className="p-2 text-sm text-textMuted text-center">No results found</div>
                        ) : (
                            filteredOptions.map((option) => (
                                <div
                                    key={option.value}
                                    className={`px-3 py-2 text-sm cursor-pointer hover:bg-gray-100 ${option.value === value ? "bg-primary/10 text-primary font-medium" : ""
                                        }`}
                                    onClick={() => {
                                        onChange(option.value);
                                        setIsOpen(false);
                                    }}
                                >
                                    {option.label}
                                </div>
                            ))
                        )}
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
}
