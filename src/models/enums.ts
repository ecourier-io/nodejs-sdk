/** The API key selects which network environment is used. */
export const Mode = {
  /** Documents are sent to real recipients. */
  Live: "Live",
  /** Documents are still sent, but only in the test version of the selected channel. */
  Test: "Test",
} as const;
/** Wire value of Mode, including values introduced by the API later. */
export type Mode = (typeof Mode)[keyof typeof Mode] | (string & Record<never, never>);
/** Electronic delivery network on which the participant is registered. */
export const Channel = {
  /** PEPPOL is the global standard for electronic invoicing. */
  Peppol: "Peppol",
  /** NemHandel is only used in Denmark. */
  NemHandel: "NemHandel",
} as const;
/** Wire value of Channel, including values introduced by the API later. */
export type Channel = (typeof Channel)[keyof typeof Channel] | (string & Record<never, never>);
/** Identifier scheme used to address a participant. */
export const IdentifierScheme = {
  /** Data Universal Numbering System (D-U-N-S Number) (ICD 0060). Identifier: 9 digits */
  DUNS: "DUNS",
  /** Directorates of the European Commission (ICD 0130) */
  EU_NAL: "EU:NAL",
  /** Business Registers Network (ICD 9913) */
  EU_REID: "EU:REID",
  /** National ministries of Economy VAT number (ICD 9912) */
  EU_VAT: "EU:VAT",
  /** Global Location Number (ICD 0088). Identifier: 13 digits */
  GLN: "GLN",
  /** GS1 identification keys (ICD 0209) */
  GS1: "GS1",
  /** International Bank Account Number (ICD 9918) */
  IBAN: "IBAN",
  /** Legal Entity Identifier (ICD 0199). Identifier: 20 letters or digits */
  LEI: "LEI",
  /** OpenPeppol Service Provider Identification Scheme (ICD 0242) */
  SPIS: "SPIS",
  /** UBL.BE Party Identifier (ICD 0193) */
  UBLBE: "UBLBE",
  /** Andorra VAT number (ICD 9922) */
  AD_VAT: "AD:VAT",
  /** UAE Tax Identification Number (ICD 0235) */
  AE_TIN: "AE:TIN",
  /** Albania VAT number (ICD 9923) */
  AL_VAT: "AL:VAT",
  /** Firmenidentifikationsnummer der Statistik Austria (ICD 9916) */
  AT_CID: "AT:CID",
  /** Austrian government number (ICD 9915) */
  AT_GOV: "AT:GOV",
  /** Kennziffer des Unternehmensregisters (ICD 9919) */
  AT_KUR: "AT:KUR",
  /** Austrian VAT number (ICD 9914). Identifier: 2 to 14 letters or digits */
  AT_VAT: "AT:VAT",
  /** Australian Business Number (ICD 0151) */
  AU_ABN: "AU:ABN",
  /** Bosnia and Herzegovina VAT number (ICD 9924) */
  BA_VAT: "BA:VAT",
  /** Numero d'entreprise / ondernemingsnummer / Unternehmensnummer (ICD 0208) */
  BE_EN: "BE:EN",
  /** Belgian VAT number (ICD 9925). Identifier: 2 to 14 letters or digits */
  BE_VAT: "BE:VAT",
  /** Bulgaria VAT number (ICD 9926) */
  BG_VAT: "BG:VAT",
  /** Swiss Unique Business Identification Number (ICD 0183) */
  CH_UIDB: "CH:UIDB",
  /** Switzerland VAT number (ICD 9927) */
  CH_VAT: "CH:VAT",
  /** Cyprus VAT number (ICD 9928) */
  CY_VAT: "CY:VAT",
  /** Czech Republic VAT number (ICD 9929) */
  CZ_VAT: "CZ:VAT",
  /** German Electronic Business Address (ICD 0246) */
  DE_GEBA: "DE:GEBA",
  /** Peppol-Leitweg-ID (ICD 0204) */
  DE_LWID: "DE:LWID",
  /** German VAT number (ICD 9930). Identifier: 2 to 14 letters or digits */
  DE_VAT: "DE:VAT",
  /** The Danish Business Authority - CVR-number (ICD 0184). Identifier: 8 digits */
  DK_CVR: "DK:CVR",
  /** The Danish Business Authority - P-number (ICD 0096). Identifier: 10 digits */
  DK_P: "DK:P",
  /** The Danish Business Authority - SE-number (ICD 0198). Identifier: DK followed by 8 digits */
  DK_SE: "DK:SE",
  /** Company code (ICD 0191) */
  EE_CC: "EE:CC",
  /** Estonia VAT number (ICD 9931) */
  EE_VAT: "EE:VAT",
  /** Spain VAT number (ICD 9920) */
  ES_VAT: "ES:VAT",
  /** OVTcode (ICD 0216). Identifier: 0037 followed by 8 digits and up to 5 letters or digits */
  FI_OVT2: "FI:OVT2",
  /** FRCTC Electronic Address (ICD 0225) */
  FR_CTC: "FR:CTC",
  /**
   * System Information et Repertoire des Entreprise et des Etablissements: SIRENE (ICD 0002).
   * Identifier: 9 digits
   */
  FR_SIRENE: "FR:SIRENE",
  /** SIRET-CODE (ICD 0009). Identifier: 14 digits */
  FR_SIRET: "FR:SIRET",
  /** French VAT number (ICD 9957). Identifier: 2 to 14 letters or digits */
  FR_VAT: "FR:VAT",
  /** United Kingdom VAT number (ICD 9932). Identifier: GB followed by digits */
  GB_VAT: "GB:VAT",
  /** Greece VAT number (ICD 9933) */
  GR_VAT: "GR:VAT",
  /** Croatia VAT number (ICD 9934) */
  HR_VAT: "HR:VAT",
  /** Hungary VAT number (ICD 9910) */
  HU_VAT: "HU:VAT",
  /** Ireland VAT number (ICD 9935) */
  IE_VAT: "IE:VAT",
  /** Icelandic National Registry (ICD 9917). Identifier: 10 digits */
  IS_KT: "IS:KT",
  /** Icelandic identifier (ICD 0196). Identifier: 10 digits */
  IS_KTNR: "IS:KTNR",
  /** CODICE FISCALE (ICD 0210) */
  IT_CFI: "IT:CFI",
  /** CODDEST (ICD 0205) */
  IT_COD: "IT:COD",
  /** Codice Univoco Unita Organizzativa iPA (ICD 0201) */
  IT_CUUO: "IT:CUUO",
  /** FTI - Ediforum Italia (ICD 0097) */
  IT_FTI: "IT:FTI",
  /** SECETI Object Identifiers (ICD 0142) */
  IT_SECETI: "IT:SECETI",
  /** SIA Object Identifiers (ICD 0135) */
  IT_SIA: "IT:SIA",
  /** PARTITA IVA (ICD 0211). Identifier: 2 to 14 letters or digits */
  IT_IVA: "IT:IVA",
  /** The registered number of the qualified invoice issuer (ICD 0221) */
  JP_IIN: "JP:IIN",
  /** Corporate Number of The Social Security and Tax Number System (ICD 0188) */
  JP_SST: "JP:SST",
  /** Liechtenstein VAT number (ICD 9936) */
  LI_VAT: "LI:VAT",
  /** Legal entity code (ICD 0200) */
  LT_LEC: "LT:LEC",
  /** Lithuania VAT number (ICD 9937) */
  LT_VAT: "LT:VAT",
  /** Register of legal persons (ICD 0240) */
  LU_MAT: "LU:MAT",
  /** Luxemburg VAT number (ICD 9938) */
  LU_VAT: "LU:VAT",
  /** Unified registration number (ICD 0218) */
  LV_URN: "LV:URN",
  /** Latvia VAT number (ICD 9939) */
  LV_VAT: "LV:VAT",
  /** Monaco VAT number (ICD 9940) */
  MC_VAT: "MC:VAT",
  /** Montenegro VAT number (ICD 9941) */
  ME_VAT: "ME:VAT",
  /** North Macedonia VAT number (ICD 9942) */
  MK_VAT: "MK:VAT",
  /** Malta VAT number (ICD 9943) */
  MT_VAT: "MT:VAT",
  /** National e-Invoicing Framework (ICD 0230) */
  MY_EIF: "MY:EIF",
  /** Tax Identification (ICD 0244) */
  NG_TID: "NG:TID",
  /**
   * Vereniging van Kamers van Koophandel en Fabrieken in Nederland Scheme (ICD 0106).
   * Identifier: 8 to 17 digits
   */
  NL_KVK: "NL:KVK",
  /** Organisatie-identificatienummer (ICD 0190) */
  NL_OINO: "NL:OINO",
  /** Netherlands VAT number (ICD 9944). Identifier: 2 to 14 letters or digits */
  NL_VAT: "NL:VAT",
  /** Organisasjonsnummer (ICD 0192). Identifier: 9 digits */
  NO_ORG: "NO:ORG",
  /** Norwegian VAT number (ICD 9909) */
  NO_VAT: "NO:VAT",
  /**
   * Oman Value Added Tax Identification Number (VATIN) (ICD 0248). Identifier: OM followed by
   * 10 digits
   */
  OM_VAT: "OM:VAT",
  /** Poland VAT number (ICD 9945) */
  PL_VAT: "PL:VAT",
  /** Portugal VAT number (ICD 9946) */
  PT_VAT: "PT:VAT",
  /** Romania VAT number (ICD 9947) */
  RO_VAT: "RO:VAT",
  /** Serbia VAT number (ICD 9948) */
  RS_VAT: "RS:VAT",
  /** Organisationsnummer (ICD 0007). Identifier: 10 digits */
  SE_ORGNR: "SE:ORGNR",
  /** Singapore Nationwide E-Invoice Framework (ICD 0195) */
  SG_UEN: "SG:UEN",
  /** Slovenia VAT number (ICD 9949) */
  SI_VAT: "SI:VAT",
  /** Tax identification number (ICD 0245) */
  SK_DIC: "SK:DIC",
  /** Slovakia VAT number (ICD 9950) */
  SK_VAT: "SK:VAT",
  /** San Marino VAT number (ICD 9951) */
  SM_VAT: "SM:VAT",
  /** Turkey VAT number (ICD 9952) */
  TR_VAT: "TR:VAT",
  /** US Employer ID Number (ICD 9959) */
  US_EIN: "US:EIN",
  /** Holy See (Vatican City State) VAT number (ICD 9953) */
  VA_VAT: "VA:VAT",
} as const;
/** Wire value of IdentifierScheme, including values introduced by the API later. */
export type IdentifierScheme =
  (typeof IdentifierScheme)[keyof typeof IdentifierScheme] | (string & Record<never, never>);
/** Direction of document exchange for this workspace. */
export const Direction = {
  /** You are sending this document */
  Send: "Send",
  /** You are receiving this document */
  Receive: "Receive",
} as const;
/** Wire value of Direction, including values introduced by the API later. */
export type Direction =
  (typeof Direction)[keyof typeof Direction] | (string & Record<never, never>);
/** Outcome of a single network delivery attempt. */
export const DocumentAttemptStatus = {
  /** The transmission is pending. */
  Pending: "Pending",
  /** The document was successfully transmitted. */
  Success: "Success",
  /** There was a validation error on the receiving access point. */
  ValidationError: "ValidationError",
  /** There was a network error while transmitting the document. */
  NetworkError: "NetworkError",
  /** The recipient participant is not registered on the network. */
  RecipientNotFound: "RecipientNotFound",
  /** The recipient does not support the profile. */
  ProfileNotSupported: "ProfileNotSupported",
  /** The sender participant is not registered for the document type or profile. */
  SenderProfileNotSupported: "SenderProfileNotSupported",
  /** The recipient's access point certificate is expired, revoked or untrusted. */
  RecipientCertificateInvalid: "RecipientCertificateInvalid",
  /** An unknown error occurred while transmitting the document. */
  UnknownError: "UnknownError",
} as const;
/** Wire value of DocumentAttemptStatus, including values introduced by the API later. */
export type DocumentAttemptStatus =
  | (typeof DocumentAttemptStatus)[keyof typeof DocumentAttemptStatus]
  | (string & Record<never, never>);
/** Current state of document delivery. */
export const DocumentStatus = {
  /** Document is pending to be delivered. */
  Pending: "Pending",
  /**
   * Document has been received into eCourier, but not yet marked as delivered by the
   * recipient.
   */
  Ready: "Ready",
  /** Document has been delivered to the recipient. */
  Delivered: "Delivered",
  /** Delivery has failed. */
  Failed: "Failed",
} as const;
/** Wire value of DocumentStatus, including values introduced by the API later. */
export type DocumentStatus =
  (typeof DocumentStatus)[keyof typeof DocumentStatus] | (string & Record<never, never>);
/** Business document classification reported by the network. */
export const DocumentType = {
  /** ApplicationResponse wire value for DocumentType. */
  ApplicationResponse: "ApplicationResponse",
  /** Catalogue wire value for DocumentType. */
  Catalogue: "Catalogue",
  /** CatalogueDeletion wire value for DocumentType. */
  CatalogueDeletion: "CatalogueDeletion",
  /** CatalogueItemSpecificationUpdate wire value for DocumentType. */
  CatalogueItemSpecificationUpdate: "CatalogueItemSpecificationUpdate",
  /** CataloguePricingUpdate wire value for DocumentType. */
  CataloguePricingUpdate: "CataloguePricingUpdate",
  /** CatalogueRequest wire value for DocumentType. */
  CatalogueRequest: "CatalogueRequest",
  /** CreditNote wire value for DocumentType. */
  CreditNote: "CreditNote",
  /** Invoice wire value for DocumentType. */
  Invoice: "Invoice",
  /** Order wire value for DocumentType. */
  Order: "Order",
  /** OrderCancellation wire value for DocumentType. */
  OrderCancellation: "OrderCancellation",
  /** OrderChange wire value for DocumentType. */
  OrderChange: "OrderChange",
  /** OrderResponse wire value for DocumentType. */
  OrderResponse: "OrderResponse",
  /** OrderResponseSimple wire value for DocumentType. */
  OrderResponseSimple: "OrderResponseSimple",
  /** Reminder wire value for DocumentType. */
  Reminder: "Reminder",
  /** Statement wire value for DocumentType. */
  Statement: "Statement",
  /** UtilityStatement wire value for DocumentType. */
  UtilityStatement: "UtilityStatement",
  /** Other wire value for DocumentType. */
  Other: "Other",
} as const;
/** Wire value of DocumentType, including values introduced by the API later. */
export type DocumentType =
  (typeof DocumentType)[keyof typeof DocumentType] | (string & Record<never, never>);
/** Representation originally submitted by the sender. */
export const SubmissionFormat = {
  /** This document was submitted as XML. */
  XML: "XML",
  /** This document was submitted as JSON (canonical DTO) and converted to XML. */
  JSON: "JSON",
} as const;
/** Wire value of SubmissionFormat, including values introduced by the API later. */
export type SubmissionFormat =
  (typeof SubmissionFormat)[keyof typeof SubmissionFormat] | (string & Record<never, never>);
/** Scheme identifying the payee bank account. */
export const AccountSchemeId = {
  /** IBAN wire value for AccountSchemeId. */
  IBAN: "IBAN",
  /** DK:BBAN wire value for AccountSchemeId. */
  DK_BBAN: "DK:BBAN",
} as const;
/** Wire value of AccountSchemeId, including values introduced by the API later. */
export type AccountSchemeId =
  (typeof AccountSchemeId)[keyof typeof AccountSchemeId] | (string & Record<never, never>);
/** Currency in which invoice amounts are expressed. */
export const Currency = {
  /** United Arab Emirates dirham */
  AED: "AED",
  /** Afghan afghani */
  AFN: "AFN",
  /** Albanian lek */
  ALL: "ALL",
  /** Armenian dram */
  AMD: "AMD",
  /** Angolan kwanza */
  AOA: "AOA",
  /** Argentine peso */
  ARS: "ARS",
  /** Australian dollar */
  AUD: "AUD",
  /** Aruban florin */
  AWG: "AWG",
  /** Azerbaijani manat */
  AZN: "AZN",
  /** Bosnia and Herzegovina convertible mark */
  BAM: "BAM",
  /** Barbados dollar */
  BBD: "BBD",
  /** Bangladeshi taka */
  BDT: "BDT",
  /** Bahraini dinar */
  BHD: "BHD",
  /** Burundian franc */
  BIF: "BIF",
  /** Bermudian dollar */
  BMD: "BMD",
  /** Brunei dollar */
  BND: "BND",
  /** Boliviano */
  BOB: "BOB",
  /** Brazilian real */
  BRL: "BRL",
  /** Bahamian dollar */
  BSD: "BSD",
  /** Bhutanese ngultrum */
  BTN: "BTN",
  /** Botswana pula */
  BWP: "BWP",
  /** Belarusian ruble */
  BYN: "BYN",
  /** Belize dollar */
  BZD: "BZD",
  /** Canadian dollar */
  CAD: "CAD",
  /** Congolese franc */
  CDF: "CDF",
  /** Swiss franc */
  CHF: "CHF",
  /** Chilean peso */
  CLP: "CLP",
  /** Chinese renminbi (yuan) */
  CNY: "CNY",
  /** Colombian peso */
  COP: "COP",
  /** Costa Rican colon */
  CRC: "CRC",
  /** Cuban peso */
  CUP: "CUP",
  /** Cape Verdean escudo */
  CVE: "CVE",
  /** Czech koruna */
  CZK: "CZK",
  /** Djiboutian franc */
  DJF: "DJF",
  /** Danish krone */
  DKK: "DKK",
  /** Dominican peso */
  DOP: "DOP",
  /** Algerian dinar */
  DZD: "DZD",
  /** Egyptian pound */
  EGP: "EGP",
  /** Eritrean nakfa */
  ERN: "ERN",
  /** Ethiopian birr */
  ETB: "ETB",
  /** Euro */
  EUR: "EUR",
  /** Fiji dollar */
  FJD: "FJD",
  /** Falkland Islands pound */
  FKP: "FKP",
  /** Pound sterling */
  GBP: "GBP",
  /** Georgian lari */
  GEL: "GEL",
  /** Ghanaian cedi */
  GHS: "GHS",
  /** Gibraltar pound */
  GIP: "GIP",
  /** Gambian dalasi */
  GMD: "GMD",
  /** Guinean franc */
  GNF: "GNF",
  /** Guatemalan quetzal */
  GTQ: "GTQ",
  /** Guyanese dollar */
  GYD: "GYD",
  /** Hong Kong dollar */
  HKD: "HKD",
  /** Honduran lempira */
  HNL: "HNL",
  /** Haitian gourde */
  HTG: "HTG",
  /** Hungarian forint */
  HUF: "HUF",
  /** Indonesian rupiah */
  IDR: "IDR",
  /** Israeli new shekel */
  ILS: "ILS",
  /** Indian rupee */
  INR: "INR",
  /** Iraqi dinar */
  IQD: "IQD",
  /** Iranian rial */
  IRR: "IRR",
  /** Icelandic krona */
  ISK: "ISK",
  /** Jamaican dollar */
  JMD: "JMD",
  /** Jordanian dinar */
  JOD: "JOD",
  /** Japanese yen */
  JPY: "JPY",
  /** Kenyan shilling */
  KES: "KES",
  /** Kyrgyzstani som */
  KGS: "KGS",
  /** Cambodian riel */
  KHR: "KHR",
  /** Comoro franc */
  KMF: "KMF",
  /** North Korean won */
  KPW: "KPW",
  /** South Korean won */
  KRW: "KRW",
  /** Kuwaiti dinar */
  KWD: "KWD",
  /** Cayman Islands dollar */
  KYD: "KYD",
  /** Kazakhstani tenge */
  KZT: "KZT",
  /** Lao kip */
  LAK: "LAK",
  /** Lebanese pound */
  LBP: "LBP",
  /** Sri Lankan rupee */
  LKR: "LKR",
  /** Liberian dollar */
  LRD: "LRD",
  /** Lesotho loti */
  LSL: "LSL",
  /** Libyan dinar */
  LYD: "LYD",
  /** Moroccan dirham */
  MAD: "MAD",
  /** Moldovan leu */
  MDL: "MDL",
  /** Malagasy ariary */
  MGA: "MGA",
  /** Macedonian denar */
  MKD: "MKD",
  /** Myanmar kyat */
  MMK: "MMK",
  /** Mongolian tugrik */
  MNT: "MNT",
  /** Macanese pataca */
  MOP: "MOP",
  /** Mauritanian ouguiya */
  MRU: "MRU",
  /** Mauritian rupee */
  MUR: "MUR",
  /** Maldivian rufiyaa */
  MVR: "MVR",
  /** Malawian kwacha */
  MWK: "MWK",
  /** Mexican peso */
  MXN: "MXN",
  /** Malaysian ringgit */
  MYR: "MYR",
  /** Mozambican metical */
  MZN: "MZN",
  /** Namibian dollar */
  NAD: "NAD",
  /** Nigerian naira */
  NGN: "NGN",
  /** Nicaraguan cordoba */
  NIO: "NIO",
  /** Norwegian krone */
  NOK: "NOK",
  /** Nepalese rupee */
  NPR: "NPR",
  /** New Zealand dollar */
  NZD: "NZD",
  /** Omani rial */
  OMR: "OMR",
  /** Panamanian balboa */
  PAB: "PAB",
  /** Peruvian sol */
  PEN: "PEN",
  /** Papua New Guinean kina */
  PGK: "PGK",
  /** Philippine peso */
  PHP: "PHP",
  /** Pakistani rupee */
  PKR: "PKR",
  /** Polish zloty */
  PLN: "PLN",
  /** Paraguayan guarani */
  PYG: "PYG",
  /** Qatari riyal */
  QAR: "QAR",
  /** Romanian leu */
  RON: "RON",
  /** Serbian dinar */
  RSD: "RSD",
  /** Russian ruble */
  RUB: "RUB",
  /** Rwandan franc */
  RWF: "RWF",
  /** Saudi riyal */
  SAR: "SAR",
  /** Solomon Islands dollar */
  SBD: "SBD",
  /** Seychelles rupee */
  SCR: "SCR",
  /** Sudanese pound */
  SDG: "SDG",
  /** Swedish krona */
  SEK: "SEK",
  /** Singapore dollar */
  SGD: "SGD",
  /** Saint Helena pound */
  SHP: "SHP",
  /** Sierra Leonean leone */
  SLE: "SLE",
  /** Somali shilling */
  SOS: "SOS",
  /** Surinamese dollar */
  SRD: "SRD",
  /** South Sudanese pound */
  SSP: "SSP",
  /** Sao Tome and Principe dobra */
  STN: "STN",
  /** Salvadoran colon */
  SVC: "SVC",
  /** Syrian pound */
  SYP: "SYP",
  /** Swazi lilangeni (Eswatini) */
  SZL: "SZL",
  /** Thai baht */
  THB: "THB",
  /** Tajikistani somoni */
  TJS: "TJS",
  /** Turkmenistan manat */
  TMT: "TMT",
  /** Tunisian dinar */
  TND: "TND",
  /** Tongan pa'anga */
  TOP: "TOP",
  /** Turkish lira */
  TRY: "TRY",
  /** Trinidad and Tobago dollar */
  TTD: "TTD",
  /** New Taiwan dollar */
  TWD: "TWD",
  /** Tanzanian shilling */
  TZS: "TZS",
  /** Ukrainian hryvnia */
  UAH: "UAH",
  /** Ugandan shilling */
  UGX: "UGX",
  /** United States dollar */
  USD: "USD",
  /** Uruguayan peso */
  UYU: "UYU",
  /** Uzbekistani sum */
  UZS: "UZS",
  /** Venezuelan digital bolivar */
  VED: "VED",
  /** Venezuelan sovereign bolivar */
  VES: "VES",
  /** Vietnamese dong */
  VND: "VND",
  /** Vanuatu vatu */
  VUV: "VUV",
  /** Samoan tala */
  WST: "WST",
  /** CFA franc BEAC (Central Africa) */
  XAF: "XAF",
  /** East Caribbean dollar */
  XCD: "XCD",
  /** Caribbean guilder (Curacao and Sint Maarten) */
  XCG: "XCG",
  /** CFA franc BCEAO (West Africa) */
  XOF: "XOF",
  /** CFP franc (French Pacific territories) */
  XPF: "XPF",
  /** Yemeni rial */
  YER: "YER",
  /** South African rand */
  ZAR: "ZAR",
  /** Zambian kwacha */
  ZMW: "ZMW",
  /** Zimbabwe Gold */
  ZWG: "ZWG",
} as const;
/** Wire value of Currency, including values introduced by the API later. */
export type Currency = (typeof Currency)[keyof typeof Currency] | (string & Record<never, never>);
/** Business document kinds accepted as a JSON submission. */
export const InvoiceDocumentType = {
  /** Invoice wire value for InvoiceDocumentType. */
  Invoice: "Invoice",
  /** CreditNote wire value for InvoiceDocumentType. */
  CreditNote: "CreditNote",
} as const;
/** Wire value of InvoiceDocumentType, including values introduced by the API later. */
export type InvoiceDocumentType =
  (typeof InvoiceDocumentType)[keyof typeof InvoiceDocumentType] | (string & Record<never, never>);
/** Language of a rendered document. */
export const Locale = {
  /** Danish. */
  DA: "da",
  /** German. */
  DE: "de",
  /** English. */
  EN: "en",
  /** Norwegian (Bokmål). */
  NB: "nb",
  /** Swedish. */
  SV: "sv",
} as const;
/** Wire value of Locale, including values introduced by the API later. */
export type Locale = (typeof Locale)[keyof typeof Locale] | (string & Record<never, never>);
/** UNCL 4461 payment means used for settlement. */
export const PaymentMeansCode = {
  /** Credit transfer to an IBAN. Set `account.scheme` to `IBAN`. */
  CreditTransfer: "30",
  /**
   * Bank transfer to an IBAN. Set `account.scheme` to `IBAN` and `account.bank_id` to the
   * BIC.
   */
  DebitTransfer: "31",
  /**
   * Bank transfer to a domestic bank account. Set `account.scheme` to the account's scheme
   * (`DK:BBAN`) and `account.bank_id` to its bank code (the 4-digit registration number).
   */
  PaymentToAccount: "42",
} as const;
/** Wire value of PaymentMeansCode, including values introduced by the API later. */
export type PaymentMeansCode =
  (typeof PaymentMeansCode)[keyof typeof PaymentMeansCode] | (string & Record<never, never>);
/** UNCL 5305 tax category for an invoice line. */
export const TaxCategoryCode = {
  /** Standard rate. */
  S: "S",
  /** Lower rate. */
  AA: "AA",
  /** Zero-rated goods. */
  Z: "Z",
  /** Exempt from tax. */
  E: "E",
  /** VAT reverse charge. */
  AE: "AE",
  /** Intra-community supply. */
  K: "K",
  /** Export without tax. */
  G: "G",
  /** Outside the scope of tax. */
  O: "O",
  /** Canary Islands general indirect tax (IGIC). */
  L: "L",
  /** Ceuta and Melilla production, services and import tax (IPSI). */
  M: "M",
} as const;
/** Wire value of TaxCategoryCode, including values introduced by the API later. */
export type TaxCategoryCode =
  (typeof TaxCategoryCode)[keyof typeof TaxCategoryCode] | (string & Record<never, never>);
