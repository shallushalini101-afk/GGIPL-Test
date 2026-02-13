
export type IrnPartyDTO = {
  name: string;
  address: string;
  state: string;
  country: string;
  pincode: string;
  pan?: string;
  gstin?: string;
};

export type IrnItemDTO = {
  description: string;
  hsnSac: string;
  quantity: number;
  rate: number;
  cgstRate: number;
  sgstRate: number;
  igstRate: number;
  amount: number;
};

export type IrnTaxSummaryDTO = {
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalTax: number;
};

export type DocumentType = "INV" | "CRN" | "DBN" | "TRV";

export type IrnPayloadDTO = {
  seller: IrnPartyDTO;
  buyer: IrnPartyDTO;
  invoice: {
    number: string;
    date: string;
    subtotal: number;
    total: number;
  };
  items: IrnItemDTO[];
  taxSummary: IrnTaxSummaryDTO;
  totalInvoiceValue: number;
  sellerGstin: string;
  sellerStateCode: string;
  sellerCity: string;
  gstRange: string;
  gstDivision: string;
  gstCommissionerate: string;
};

export type TravelInvoiceIrnPayloadDTO = {
  travelInvoice: {
    number: string;
    date: string;
    taxableAmount: number;
    total: number;
  };
};

export type CreditNoteIrnPayloadDTO = {
  seller: IrnPartyDTO;
  buyer: IrnPartyDTO;
  creditNote: {
    number: string;
    date: string;
    taxableAmount: number;
    total: number;
  };
  referenceInvoiceIrn: string;
  items: IrnItemDTO[];
  taxSummary: IrnTaxSummaryDTO;
  totalCreditNoteValue: number;
  sellerGstin: string;
  sellerStateCode: string;
  sellerCity: string;
  gstRange: string;
  gstDivision: string;
  gstCommissionerate: string;
};

export type DebitNoteIrnPayloadDTO = {
  debitNote: {
    number: string;
    date: string;
    taxableAmount: number;
    total: number;
  };
  referenceInvoiceIrn: string;
};

export type DocumentIrnInput = {
  documentType: DocumentType;
  documentNumber: string;
  payload?: IrnPayloadDTO | CreditNoteIrnPayloadDTO | DebitNoteIrnPayloadDTO | TravelInvoiceIrnPayloadDTO;
};

export type IrnCancelInput = {
  documentType: DocumentType;
  irn: string;
  reason?: string;
};

export type IrnResult = {
  irnNumber: string;
  signedQr: string;
  ackNumber: string;
  ackDate: Date;
};

export interface IrnService {
  createDocumentIRN(input: DocumentIrnInput): Promise<IrnResult>;
  cancelDocumentIRN(input: IrnCancelInput): Promise<void>;
  createIRN(payload: IrnPayloadDTO): Promise<IrnResult>;
  createCreditNoteIRN(payload: CreditNoteIrnPayloadDTO): Promise<IrnResult>;
  createDebitNoteIRN(payload: DebitNoteIrnPayloadDTO): Promise<IrnResult>;
  cancelIRN(irnNumber: string): Promise<void>;
}

export class CISPLIrnService implements IrnService {
  async createDocumentIRN(_input: DocumentIrnInput): Promise<IrnResult> {
    throw new Error("Legacy CISPL Service is deprecated. Use InvoiceIrnService.");
  }

  async cancelDocumentIRN(_input: IrnCancelInput): Promise<void> {
    throw new Error("Legacy CISPL Service is deprecated. Use InvoiceIrnService.");
  }

  async createIRN(_payload: IrnPayloadDTO): Promise<IrnResult> {
    throw new Error("Legacy CISPL Service is deprecated.");
  }

  async createCreditNoteIRN(_payload: CreditNoteIrnPayloadDTO): Promise<IrnResult> {
    throw new Error("Legacy CISPL Service is deprecated.");
  }

  async createDebitNoteIRN(_payload: DebitNoteIrnPayloadDTO): Promise<IrnResult> {
    throw new Error("Legacy CISPL Service is deprecated.");
  }

  async cancelIRN(_irnNumber: string): Promise<void> {
    throw new Error("Legacy CISPL Service is deprecated.");
  }
}

export class MockIrnService implements IrnService {
  async createDocumentIRN(input: DocumentIrnInput): Promise<IrnResult> {
    const irnNumber = `IRN-${input.documentType}-${input.documentNumber}-${Date.now()}`;
    const signedQr = `SIGNED-QR-${input.documentType}-${input.documentNumber}`;
    return { irnNumber, signedQr, ackNumber: `ACK-${input.documentType}-${input.documentNumber}-${Date.now()}`, ackDate: new Date() };
  }

  async createIRN(payload: IrnPayloadDTO): Promise<IrnResult> {
    return this.createDocumentIRN({ documentType: "INV", documentNumber: payload.invoice.number, payload });
  }

  async createCreditNoteIRN(payload: CreditNoteIrnPayloadDTO): Promise<IrnResult> {
    return this.createDocumentIRN({ documentType: "CRN", documentNumber: payload.creditNote.number, payload });
  }

  async createDebitNoteIRN(payload: DebitNoteIrnPayloadDTO): Promise<IrnResult> {
    return this.createDocumentIRN({ documentType: "DBN", documentNumber: payload.debitNote.number, payload });
  }

  async cancelDocumentIRN(_input: IrnCancelInput): Promise<void> {
    return;
  }

  async cancelIRN(_irnNumber: string): Promise<void> {
    return this.cancelDocumentIRN({ documentType: "INV", irn: _irnNumber });
  }
}

export function getIrnService(mode?: string): IrnService {
  const selected = (mode || "").toUpperCase();
  if (selected === "PROD") {
    // We want to force usage of the NEW invoiceIrnService, so we disable the legacy factory for PROD.
    // If legacy controller is hit, it will fail, which is good for debugging.
    return new CISPLIrnService();
  }
  return new MockIrnService();
}
