import type { ReactNode } from "react";

type CardGridProps = {
    children: ReactNode;
    className?: string;
};

export function CardGrid({ children, className = "" }: CardGridProps) {
    return (
        <div className={`grid gap-4 sm:gap-6 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))] ${className}`}>
            {children}
        </div>
    );
}
