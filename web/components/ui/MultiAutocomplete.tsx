import React, { useState, useEffect, useRef } from "react";
import { ChevronDown, Search, X, Plus } from "lucide-react";
import { IconButton } from "./IconButton";

export type AutocompleteOption = {
    id: string;
    label: string;
    subLabel?: string;
};

interface MultiAutocompleteProps {
    options: AutocompleteOption[];
    selectedIds: string[];
    onChange: (ids: string[]) => void;
    placeholder?: string;
    className?: string;
    disabled?: boolean;
    onAddClick?: () => void;
    addTooltip?: string;
}

export const MultiAutocomplete: React.FC<MultiAutocompleteProps> = ({
    options,
    selectedIds,
    onChange,
    placeholder = "Search and select...",
    className = "",
    disabled = false,
    onAddClick,
    addTooltip = "Add New",
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const [search, setSearch] = useState("");
    const containerRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    const filteredOptions = options.filter(
        (opt) =>
            opt.label.toLowerCase().includes(search.toLowerCase()) ||
            (opt.subLabel && opt.subLabel.toLowerCase().includes(search.toLowerCase()))
    );

    const handleSelect = (option: AutocompleteOption) => {
        if (selectedIds.includes(option.id)) {
            onChange(selectedIds.filter((id) => id !== option.id));
        } else {
            onChange([...selectedIds, option.id]);
        }
        setSearch("");
        // Keep it open for multi-select
    };

    const removeId = (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        onChange(selectedIds.filter((sid) => sid !== id));
    };

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setIsOpen(false);
                setSearch("");
            }
        };

        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const toggleOpen = () => {
        if (!disabled) {
            setIsOpen(!isOpen);
            if (!isOpen && inputRef.current) {
                inputRef.current.focus();
            }
        }
    };

    return (
        <div className={`flex items-center gap-2 ${className}`}>
            <div className="relative flex-1" ref={containerRef}>
                <div
                    className={`input flex flex-wrap items-center gap-2 p-1.5 min-h-[42px] ${disabled ? "bg-gray-100 cursor-not-allowed opacity-60" : "bg-white cursor-text"
                        } ${isOpen ? "ring-2 ring-primary/20 border-primary" : ""}`}
                    onClick={toggleOpen}
                >
                    {selectedIds.map((id) => {
                        const option = options.find((o) => o.id === id);
                        if (!option) return null;
                        return (
                            <span
                                key={id}
                                className="inline-flex items-center gap-1 bg-[color:var(--accent)] text-primary text-sm px-2 py-0.5 rounded-full border border-primary/20"
                            >
                                {option.label}
                                {!disabled && (
                                    <button
                                        type="button"
                                        onClick={(e) => removeId(id, e)}
                                        className="hover:text-red-500 transition-colors"
                                    >
                                        <X className="h-3 w-3" />
                                    </button>
                                )}
                            </span>
                        );
                    })}
                    <input
                        ref={inputRef}
                        type="text"
                        className="flex-1 bg-transparent border-none outline-none text-sm min-w-[120px] p-1"
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value);
                            if (!isOpen) setIsOpen(true);
                        }}
                        onFocus={() => setIsOpen(true)}
                        placeholder={selectedIds.length === 0 ? placeholder : ""}
                        disabled={disabled}
                    />
                    <ChevronDown
                        className={`h-4 w-4 text-textMuted transition-transform duration-200 ml-auto mr-1 ${isOpen ? "rotate-180" : ""
                            }`}
                    />
                </div>

                {isOpen && !disabled && (
                    <div className="absolute z-50 w-full mt-1 bg-white border border-border rounded-md shadow-xl max-h-60 overflow-y-auto animate-in fade-in zoom-in-95 duration-200">
                        {filteredOptions.length > 0 ? (
                            filteredOptions.map((option) => {
                                const isSelected = selectedIds.includes(option.id);
                                return (
                                    <div
                                        key={option.id}
                                        className={`px-3 py-2 text-sm cursor-pointer hover:bg-gray-50 flex items-center justify-between ${isSelected ? "bg-primary/5 font-medium" : ""
                                            }`}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            handleSelect(option);
                                        }}
                                    >
                                        <div className="flex flex-col">
                                            <span className="text-text">{option.label}</span>
                                            {option.subLabel && (
                                                <span className="text-xs text-textMuted">{option.subLabel}</span>
                                            )}
                                        </div>
                                        {isSelected && <X className="h-4 w-4 text-primary" />}
                                    </div>
                                );
                            })
                        ) : (
                            <div className="px-3 py-4 text-sm text-textMuted text-center italic">
                                No results found
                            </div>
                        )}
                    </div>
                )}
            </div>
            {onAddClick && !disabled && (
                <IconButton
                    icon={<Plus className="h-5 w-5" />}
                    tooltip={addTooltip}
                    onClick={onAddClick}
                    ariaLabel={addTooltip}
                    className="flex-shrink-0"
                />
            )}
        </div>
    );
};
