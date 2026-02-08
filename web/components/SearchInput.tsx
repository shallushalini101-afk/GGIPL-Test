"use client";

import { Search } from "lucide-react";

type SearchInputProps = {
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
  className?: string;
};

export function SearchInput({ value, placeholder, onChange, className }: SearchInputProps) {
  return (
    <div className={`relative ${className || ""}`}>
      <Search className="search-icon h-4 w-4" />
      <input
        className="search-input"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
