import { UserRole, InvoiceStatus, PurchaseOrderStatus, MatchStatus, MatchType } from '../enums';

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  isActive: boolean;
  avatarUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthTokens {
  accessToken: string;
}

export interface LoginResponse {
  accessToken: string;
  user: User;
}

export interface Invoice {
  id: string;
  invoiceNumber: string | null;
  supplierName: string | null;
  supplierVatId: string | null;
  invoiceDate: string | null;
  dueDate: string | null;
  currency: string;
  netAmount: number | null;
  vatAmount: number | null;
  grossAmount: number | null;
  vatRate: number | null;
  status: InvoiceStatus;
  filePath: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  pageCount: number | null;
  confidence: number | null;
  notes: string | null;
  uploadedById: string;
  lineItems: InvoiceLineItem[];
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceLineItem {
  id: string;
  invoiceId: string;
  position: number;
  description: string;
  quantity: number;
  unit: string | null;
  unitPrice: number;
  totalPrice: number;
  articleNumber: string | null;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  supplierName: string;
  supplierVatId: string | null;
  orderDate: string | null;
  expectedDate: string | null;
  currency: string;
  totalAmount: number;
  status: PurchaseOrderStatus;
  department: string | null;
  costCenter: string | null;
  costCarrier: string | null;
  budgetCode: string | null;
  budgetYear: number | null;
  incoterms: string | null;
  freightRule: string | null;
  paymentTerms: string | null;
  discountDays: number | null;
  discountPct: number | null;
  contactPerson: string | null;
  frameworkContract: string | null;
  approvedBy: string | null;
  advancePayment: boolean | null;
  sourceFile: string | null;
  lineItems: PurchaseOrderLineItem[];
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseOrderLineItem {
  id: string;
  purchaseOrderId: string;
  position: number;
  description: string;
  quantity: number;
  unit: string | null;
  unitPrice: number;
  totalPrice: number;
  articleNumber: string | null;
  vatRate: string | null;
  discountPct: string | null;
  warehouse: string | null;
  customsTariff: string | null;
  countryOfOrigin: string | null;
  hazardous: boolean | null;
  warrantyMonths: number | null;
  glAccount: string | null;
  packagingAllowed: boolean | null;
}

export interface MatchResult {
  id: string;
  invoiceId: string;
  purchaseOrderId: string;
  matchType: MatchType;
  status: MatchStatus;
  overallScore: number;
  priceMatch: number;
  quantityMatch: number;
  supplierMatch: number;
  priceDifference: number | null;
  quantityDifference: number | null;
  toleranceExceeded: boolean;
  incotermViolation: boolean;
  freightLimitExceeded: boolean;
  taxMismatch: boolean;
  discountMismatch: boolean;
  currencyDiff: number | null;
  lineItemMatches: unknown;
  discrepancyNotes: string | null;
  approvedById: string | null;
  approvalNote: string | null;
  approvedAt: string | null;
  isManualCorrection: boolean;
  invoice?: Invoice;
  purchaseOrder?: PurchaseOrder;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ReportSummary {
  totalInvoices: number;
  pendingInvoices: number;
  approvedInvoices: number;
  rejectedInvoices: number;
  totalAmount: number;
  pendingAmount: number;
  approvedAmount: number;
}
