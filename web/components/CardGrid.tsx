import type { ReactNode } from "react";

type CardGridProps = {
    children: ReactNode;
    className?: string;
};

export function CardGrid({ children, className = "" }: CardGridProps) {
    return (
        <div className={`grid gap-4 sm:gap-6 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 ${className}`}>
            {children}
        </div>
    );
}
