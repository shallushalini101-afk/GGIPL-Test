
import { Request, Response } from "express";
import { invoiceIrnService } from "../services/invoiceIrnService";

export async function submitInvoiceIrn(req: Request, res: Response) {
    const { id } = req.params;
    try {
        const result = await invoiceIrnService.submitInvoiceForIrn(id, req.user?.id);
        return res.json(result);
    } catch (err: any) {
        const status = err.status || 500;
        return res.status(status).json({
            message: err.message || "Internal Server Error",
            details: err.details
        });
    }
}

export async function cancelInvoiceIrn(req: Request, res: Response) {
    const { id } = req.params;
    const { reasonCode, remark } = req.body;

    if (!reasonCode || !remark) {
        return res.status(400).json({ message: "reasonCode and remark are required" });
    }

    try {
        const result = await invoiceIrnService.cancelInvoiceIrn(id, reasonCode, remark, req.user?.id);
        return res.json(result);
    } catch (err: any) {
        const status = err.status || 500;
        return res.status(status).json({
            message: err.message || "Internal Server Error",
            details: err.details
        });
    }
}
