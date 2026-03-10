import React, { useState, useEffect, useRef } from "react";
import { ChevronDown, Search, X } from "lucide-react";

export type AutocompleteOption = {
    id: string;
    label: string;
    subLabel?: string;
};

interface AutocompleteProps {
    options: AutocompleteOption[];
    value: string;
    onChange: (value: string) => void;
    onInputChange?: (value: string) => void;
    placeholder?: string;
    className?: string;
    disabled?: boolean;
    freeText?: boolean;
}

export const Autocomplete: React.FC<AutocompleteProps> = ({
    options,
    value,
    onChange,
    onInputChange,
    placeholder = "Search...",
    className = "",
    disabled = false,
    freeText = false,
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const [inputValue, setInputValue] = useState("");
    const containerRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    const selectedOption = options.find((opt) => opt.id === value);

    useEffect(() => {
        if (selectedOption) {
            setInputValue(selectedOption.label);
        } else if (freeText) {
            setInputValue(value);
        } else {
            setInputValue("");
        }
    }, [value, options, selectedOption, freeText]);

    const filteredOptions = options.filter((opt) =>
        opt.label.toLowerCase().includes(inputValue.toLowerCase()) ||
        (opt.subLabel && opt.subLabel.toLowerCase().includes(inputValue.toLowerCase()))
    );

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const val = e.target.value;
        setInputValue(val);
        setIsOpen(true);
        if (onInputChange) {
            onInputChange(val);
        }
        // If user clears the input, we might want to clear the selection too
        if (val === "" && value !== "") {
            onChange("");
        }
    };

    const handleSelect = (option: AutocompleteOption) => {
        setInputValue(option.label);
        onChange(option.id);
        setIsOpen(false);
    };

    const clearSelection = (e: React.MouseEvent) => {
        e.stopPropagation();
        setInputValue("");
        onChange("");
        setIsOpen(false);
    };

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setIsOpen(false);
                // If not open, reset input value to matches the selected option's label
                if (selectedOption) {
                    setInputValue(selectedOption.label);
                } else if (value === "") {
                    setInputValue("");
                }
            }
        };

        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, [selectedOption, value]);

    const toggleOpen = () => {
        if (!disabled) {
            setIsOpen(!isOpen);
            if (!isOpen && inputRef.current) {
                inputRef.current.focus();
            }
        }
    };

    return (
        <div className={`relative w-full ${className}`} ref={containerRef}>
            <div
                className={`input flex items-center gap-2 pr-2 ${disabled ? "bg-gray-100 cursor-not-allowed opacity-60" : "bg-white cursor-text"
                    } ${isOpen ? "ring-2 ring-primary/20 border-primary" : ""}`}
                onClick={() => !isOpen && toggleOpen()}
            >
                <Search className="h-4 w-4 text-textMuted flex-shrink-0" />
                <input
                    ref={inputRef}
                    type="text"
                    className="flex-1 bg-transparent border-none outline-none text-sm p-0 h-full"
                    value={inputValue}
                    onChange={handleInputChange}
                    onFocus={() => setIsOpen(true)}
                    placeholder={placeholder}
                    disabled={disabled}
                />
                {value && !disabled && (
                    <button
                        type="button"
                        className="hover:text-primary transition-colors pr-1"
                        onClick={clearSelection}
                    >
                        <X className="h-4 w-4 text-textMuted" />
                    </button>
                )}
                <ChevronDown
                    className={`h-4 w-4 text-textMuted transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
                    onClick={(e) => {
                        e.stopPropagation();
                        toggleOpen();
                    }}
                />
            </div>

            {isOpen && !disabled && (
                <div className="absolute z-50 w-full mt-1 bg-white border border-border rounded-md shadow-xl max-h-60 overflow-y-auto animate-in fade-in zoom-in-95 duration-200">
                    {filteredOptions.length > 0 ? (
                        filteredOptions.map((option) => (
                            <div
                                key={option.id}
                                className={`px-3 py-2 text-sm cursor-pointer hover:bg-gray-50 flex flex-col ${option.id === value ? "bg-primary/5 border-l-2 border-primary" : ""
                                    }`}
                                onClick={() => handleSelect(option)}
                            >
                                <span className="font-medium text-text">{option.label}</span>
                                {option.subLabel && (
                                    <span className="text-xs text-textMuted line-clamp-1">
                                        {option.subLabel}
                                    </span>
                                )}
                            </div>
                        ))
                    ) : (
                        <div className="px-3 py-4 text-sm text-textMuted text-center italic">
                            No results found
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};
