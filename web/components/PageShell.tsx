import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

type BreadcrumbItem = {
    label: ReactNode;
    href?: string;
};

type PageShellProps = {
    title?: ReactNode;
    description?: string;
    breadcrumbs?: BreadcrumbItem[];
    actions?: ReactNode;
    children: ReactNode;
    className?: string;
};

export function PageShell({ title, description, breadcrumbs, actions, children, className = "" }: PageShellProps) {
    return (
        <div className={`w-full flex flex-col gap-6 ${className}`}>
            <div className="flex flex-col gap-4">
                {breadcrumbs && breadcrumbs.length > 0 && (
                    <nav className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
                        {breadcrumbs.map((crumb, idx) => (
                            <div key={idx} className="flex items-center gap-2 flex-shrink-0">
                                {crumb.href ? (
                                    <Link 
                                        href={crumb.href}
                                        className="text-xs font-semibold text-textMuted hover:text-primary transition-colors whitespace-nowrap"
                                    >
                                        {crumb.label}
                                    </Link>
                                ) : (
                                    <span className="text-xs font-semibold text-textPrimary whitespace-nowrap focus:outline-none">
                                        {crumb.label}
                                    </span>
                                )}
                                {idx < breadcrumbs.length - 1 && (
                                    <ChevronRight className="h-3 w-3 text-textMuted/40 flex-shrink-0" />
                                )}
                            </div>
                        ))}
                    </nav>
                )}

                {(title || actions) && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex flex-col gap-1 min-w-0">
                            {title && (
                                <h1 className="text-2xl font-bold text-textPrimary tracking-tight break-words leading-tight">
                                    {title}
                                </h1>
                            )}
                            {description && (
                                <p className="text-sm text-textMuted break-words max-w-2xl font-medium">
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
            </div>
            <div className="w-full min-w-0">
                {children}
            </div>
        </div>
    );
}
