import type { ReactNode } from "react";

type PageShellProps = {
    title?: ReactNode;
    description?: string;
    actions?: ReactNode;
    children: ReactNode;
    className?: string; // Optional className for the inner container if needed, though usually children handle it
};

export function PageShell({ title, description, actions, children, className = "" }: PageShellProps) {
    return (
        <div className={`w-full flex flex-col gap-6 ${className}`}>
            {(title || actions) && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex flex-col gap-1 min-w-0">
                        {title && (
                            <h1 className="text-2xl font-bold text-textPrimary tracking-tight break-words">
                                {title}
                            </h1>
                        )}
                        {description && (
                            <p className="text-sm text-textMuted break-words max-w-2xl">
                                {description}
                            </p>
                        )}
                    </div>
                    {actions && (
                        <div className="flex flex-wrap items-center gap-2 sm:gap-3 flex-shrink-0">
                            {actions}
                        </div>
                    )}
                </div>
            )}
            <div className="w-full min-w-0">
                {children}
            </div>
        </div>
    );
}
