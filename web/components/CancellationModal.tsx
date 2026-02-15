"use client";

import { useEffect, useState } from "react";
import { X, AlertTriangle } from "lucide-react";

interface CancellationModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (reason: string) => Promise<void>;
    title?: string;
    description?: string;
    isProcessing?: boolean;
}

export function CancellationModal({
    isOpen,
    onClose,
    onSubmit,
    title = "Cancel Document",
    description = "Are you sure you want to cancel this document? This action cannot be undone.",
    isProcessing = false,
}: CancellationModalProps) {
    const [reason, setReason] = useState("");
    const [error, setError] = useState("");

    useEffect(() => {
        if (isOpen) {
            setReason("");
            setError("");
        }
    }, [isOpen]);

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!reason.trim()) {
            setError("Cancellation reason is required.");
            return;
        }
        if (reason.length < 5) {
            setError("Please provide a more detailed reason (min 5 chars).");
            return;
        }
        await onSubmit(reason);
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
            <div
                className="relative w-full max-w-md bg-white rounded-lg shadow-xl border border-gray-200 animate-in zoom-in-95 duration-200"
                role="dialog"
                aria-modal="true"
            >
                <button
                    onClick={onClose}
                    disabled={isProcessing}
                    className="absolute right-4 top-4 text-gray-400 hover:text-gray-600 transition-colors disabled:opacity-50"
                >
                    <X className="h-5 w-5" />
                </button>

                <form onSubmit={handleSubmit} className="p-6">
                    <div className="flex items-center gap-3 mb-4 text-amber-600">
                        <div className="p-2 bg-amber-50 rounded-full">
                            <AlertTriangle className="h-6 w-6" />
                        </div>
                        <h2 className="text-xl font-semibold text-gray-900">{title}</h2>
                    </div>


                    <p className="text-sm text-gray-500 mb-6">
                        {description}
                    </p>

                    <div className="space-y-4">
                        <div>
                            <label htmlFor="reason" className="block text-sm font-medium text-gray-700 mb-1">
                                Reason for Cancellation <span className="text-red-500">*</span>
                            </label>
                            <textarea
                                id="reason"
                                className={`w-full min-h-[100px] p-3 rounded-md border text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-amber-500/20 ${error ? "border-red-300 focus:border-red-500" : "border-gray-300 focus:border-amber-500"
                                    }`}
                                placeholder="Please explain why this document is being cancelled..."
                                value={reason}
                                onChange={(e) => {
                                    setReason(e.target.value);
                                    setError("");
                                }}
                                disabled={isProcessing}
                                autoFocus
                            />
                            {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
                        </div>

                        <div className="flex items-center justify-end gap-3 pt-2">
                            <button
                                type="button"
                                onClick={onClose}
                                disabled={isProcessing}
                                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                Keep Document
                            </button>
                            <button
                                type="submit"
                                disabled={isProcessing}
                                className="px-4 py-2 text-sm font-medium text-white bg-red-600 border border-transparent rounded-md hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm flex items-center gap-2"
                            >
                                {isProcessing ? (
                                    <>
                                        <svg className="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                        </svg>
                                        Cancelling...
                                    </>
                                ) : (
                                    "Confirm Cancellation"
                                )}
                            </button>
                        </div>
                    </div>
                </form>
            </div>
        </div>
    );
}
