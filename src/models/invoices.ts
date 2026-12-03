import type {
  InvoiceDocumentType,
  IdentifierScheme,
  Currency,
  PaymentMeansCode,
  TaxCategoryCode,
  AccountSchemeId,
} from "./enums.js";
/** Invoice or credit note submitted for network delivery. */
export interface InvoiceDocumentData {
  /** Business document kind to submit. */
  type: InvoiceDocumentType;
  /** Invoice or credit note number. At most 30 characters. */
  id: string;
  /** NemHandel UBL UUID, generated if omitted. Ignored on Peppol. */
  uuid?: string | null | undefined;
  /** Issue date in YYYY-MM-DD form. */
  issueDate: string;
  /** Due date in YYYY-MM-DD form. */
  dueDate?: string | null | undefined;
  /** References to earlier invoices, including those credited by a credit note. */
  invoiceDocumentReferences?: InvoiceDocumentReferenceData[] | null | undefined;
  /** Buyer's purchase order number. At most 100 characters. */
  orderReference?: string | null | undefined;
  /** Currency used for all document amounts. */
  currency: Currency;
  /** Seller issuing the document. */
  supplier: InvoicePartyData;
  /** Buyer receiving the document. */
  customer: InvoicePartyData;
  /** Invoice lines. At least one item. */
  lines: InvoiceLineData[];
  /** Settlement instructions. */
  payment?: InvoicePaymentData | undefined;
  /** Document totals used for validation. */
  totals: InvoiceTotalsData;
}

/** Reference to an earlier invoice. */
export interface InvoiceDocumentReferenceData {
  /** Number of the earlier invoice. At most 100 characters. */
  id: string;
  /** Earlier invoice's issue date in YYYY-MM-DD form. */
  issueDate?: string | null | undefined;
}

/** Supplier or customer named on the invoice. */
export interface InvoicePartyData {
  /** Network address for the sender or recipient. */
  participant: ParticipantIdentifier;
  /** Legal name. At most 200 characters. */
  name: string;
  /** Postal address of the party. */
  simplifiedAddress: SimplifiedAddressData;
  /** Company registration number. At most 50 characters. */
  registrationNumber?: string | null | undefined;
  /** VAT identifier. At most 50 characters. */
  vatId?: string | null | undefined;
  /** Person to contact about the document. */
  contact?: InvoiceContactData | null | undefined;
}

/** Network identifier paired with its issuing scheme. */
export interface ParticipantIdentifier {
  /** Scheme under which the participant is registered. */
  scheme: IdentifierScheme;
  /** Identifier within the scheme. At most 50 characters. */
  id: string;
}

/** Postal address used on the invoice. */
export interface SimplifiedAddressData {
  /** Street and number, or one address line. At most 200 characters. */
  streetName: string;
  /** City or locality. At most 100 characters. */
  city: string;
  /** Postal code. At most 20 characters. */
  postalCode: string;
  /** ISO 3166-1 alpha-2 country code. */
  country: string;
}

/** Contact person at an invoice party. */
export interface InvoiceContactData {
  /** Contact person's name. At most 200 characters. */
  name?: string | null | undefined;
  /** Contact email address. At most 200 characters. */
  email?: string | null | undefined;
  /** Contact telephone number. At most 50 characters. */
  phone?: string | null | undefined;
}

/** Line item and its tax treatment. */
export interface InvoiceLineData {
  /** Line identifier. At most 100 characters. */
  id: string;
  /** Item name. At most 200 characters. */
  name: string;
  /** Item description. At most 1,000 characters. */
  description?: string | null | undefined;
  /** Quantity as a signed decimal string, up to 50 characters.
   * Decimal form: `^[+-]?(\d+(\.\d*)?|\.\d+)$`.
   */
  quantity?: string | null | undefined;
  /** UN/ECE unit code. At most 10 characters. API default C62. */
  unitCode?: string | undefined;
  /** Tax-exclusive unit price as a signed decimal string, up to 50 characters.
   * Decimal form: `^[+-]?(\d+(\.\d*)?|\.\d+)$`.
   */
  unitPrice?: string | null | undefined;
  /** Tax-exclusive line total as a signed decimal string, up to 50 characters.
   * Decimal form: `^[+-]?(\d+(\.\d*)?|\.\d+)$`.
   */
  lineTotal?: string | null | undefined;
  /** Tax classification for this line. */
  taxCategory?: InvoiceTaxCategoryData | null | undefined;
  /** Standard item identifier (GTIN of 8, 12, 13 or 14 digits). */
  itemId?: string | null | undefined;
  /** Seller's item identifier. At most 100 characters. */
  sellersItemId?: string | null | undefined;
  /** Buyer's item identifier. At most 100 characters. */
  buyersItemId?: string | null | undefined;
}

/** VAT category and rate applied to an invoice line. */
export interface InvoiceTaxCategoryData {
  /** UNCL 5305 tax category. */
  code: TaxCategoryCode;
  /** Decimal VAT rate from 0 to 100. Positive for S, AA, L and M, zero otherwise. */
  percent?: string | null | undefined;
  /** Reason for exemption. At most 500 characters. */
  exemptionReason?: string | null | undefined;
  /** Tax amount for this line in document currency, as a signed decimal string.
   * At most 50 characters. Not yet required, but new integrations should send it.
   * Give it on every line or on none: once one line has it, the API answers 422
   * unless every line does. Decimal form: `^[+-]?(\d+(\.\d*)?|\.\d+)$`.
   */
  taxAmount?: string | null | undefined;
}

/** Payment methods and terms supplied with the document. */
export interface InvoicePaymentData {
  /** Instructions for individual payment methods. */
  paymentMeans?: InvoicePaymentMeansData[] | null | undefined;
  /** Free-text payment terms. At most 1,000 characters. */
  paymentTermsNote?: string | null | undefined;
}

/** A payment method and its receiving account. */
export interface InvoicePaymentMeansData {
  /** Sequence number, at most 100. Peppol discourages its use. */
  id?: number | null | undefined;
  /** UNCL 4461 payment means code for this settlement. */
  code: PaymentMeansCode;
  /** Account to credit. */
  account: InvoicePaymentAccountData;
  /** Payment reference. At most 200 characters, or 20 for DK:BBAN on NemHandel. */
  remittanceText?: string | null | undefined;
}

/** Account to which payment should be made. */
export interface InvoicePaymentAccountData {
  /** Account identifier such as IBAN or BBAN. At most 100 characters. */
  id: string;
  /** Scheme identifying the account number. */
  scheme: AccountSchemeId;
  /** BIC or Danish four-digit bank registration number. At most 100 characters. */
  bankId?: string | null | undefined;
  /** Name of the receiving bank. At most 200 characters. */
  bankName?: string | null | undefined;
}

/** Control totals in document currency, expressed as signed decimal strings. */
export interface InvoiceTotalsData {
  /** Line extension total before tax. At most 50 characters.
   * Decimal form: `^[+-]?(\d+(\.\d*)?|\.\d+)$`.
   */
  subtotalAmount: string;
  /** Total tax amount. At most 50 characters.
   * Decimal form: `^[+-]?(\d+(\.\d*)?|\.\d+)$`.
   */
  taxAmount: string;
  /** Grand total including tax. At most 50 characters.
   * Decimal form: `^[+-]?(\d+(\.\d*)?|\.\d+)$`.
   */
  totalAmount: string;
}
