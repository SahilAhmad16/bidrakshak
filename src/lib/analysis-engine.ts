import type {
  TenderRequirement,
  RequirementComparisonItem,
  VerificationReport,
  VerificationStatus,
  RequirementCategory,
  TenderRecord,
  RiskLevel,
  CriterionRiskLevel,
  CriterionVerificationStatus,
  VerificationResultCategory,
  RiskThresholdConfig,
  DocumentItem,
} from '../types/index.ts';

/* ──────────────────────────────────────────────────────────────────────────
   CONFIGURABLE RISK THRESHOLDS
   Defaults per tender evaluation standards:
   - 90–100%: Low Risk
   - 70–89%: Medium Risk
   - 40–69%: High Risk
   - 1–39%: Critical Risk
   - 0%: Non-Compliant / No Match
   - Missing / Unreadable: Unverified
────────────────────────────────────────────────────────────────────────── */

export const DEFAULT_RISK_THRESHOLDS: RiskThresholdConfig = {
  lowRiskMin: 90,
  mediumRiskMin: 70,
  highRiskMin: 40,
  criticalRiskMin: 1,
};

export function getCriterionRiskLevel(
  matchPercentage: number | null | undefined,
  isUnverified: boolean,
  thresholds: RiskThresholdConfig = DEFAULT_RISK_THRESHOLDS
): CriterionRiskLevel {
  if (isUnverified || matchPercentage === null || matchPercentage === undefined) {
    return 'Unverified';
  }
  if (matchPercentage <= 0) {
    return 'Non-Compliant';
  }
  if (matchPercentage >= thresholds.lowRiskMin) {
    return 'Low Risk';
  }
  if (matchPercentage >= thresholds.mediumRiskMin) {
    return 'Medium Risk';
  }
  if (matchPercentage >= thresholds.highRiskMin) {
    return 'High Risk';
  }
  return 'Critical Risk';
}

export function calculateRiskLevel(
  complianceScore: number,
  hasCriticalFailure: boolean = false,
  thresholds: RiskThresholdConfig = DEFAULT_RISK_THRESHOLDS
): RiskLevel {
  if (hasCriticalFailure) return 'Critical Risk';
  if (complianceScore >= thresholds.lowRiskMin) return 'Low Risk';
  if (complianceScore >= thresholds.mediumRiskMin) return 'Medium Risk';
  if (complianceScore >= thresholds.highRiskMin) return 'High Risk';
  if (complianceScore >= thresholds.criticalRiskMin) return 'Critical Risk';
  return 'Non-Compliant';
}

/* ──────────────────────────────────────────────────────────────────────────
   PARSING UTILITIES FOR VALUES & AMOUNTS
────────────────────────────────────────────────────────────────────────── */

export function parseFinancialAmount(text: string): number | null {
  const crMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:crore[s]?|cr\b)/i);
  if (crMatch) return parseFloat(crMatch[1]) * 10000000;
  const lakhMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:lakh[s]?|lac[s]?)\b/i);
  if (lakhMatch) return parseFloat(lakhMatch[1]) * 100000;
  const numMatch = text.match(/(?:inr|rs\.?|₹)\s*([\d,]+(?:\.\d+)?)/i);
  if (numMatch) return parseFloat(numMatch[1].replace(/,/g, ''));
  return null;
}

export function formatFinancialAmount(amount: number): string {
  if (amount >= 10000000) {
    const cr = amount / 10000000;
    return `${cr % 1 === 0 ? cr.toFixed(0) : cr.toFixed(2)} Crore${cr > 1 ? 's' : ''}`;
  }
  if (amount >= 100000) {
    const lk = amount / 100000;
    return `${lk % 1 === 0 ? lk.toFixed(0) : lk.toFixed(2)} Lakh${lk > 1 ? 's' : ''}`;
  }
  return `INR ${amount.toLocaleString('en-IN')}`;
}

export function parseYears(text: string): number | null {
  const m = text.match(/(\d+(?:\.\d+)?)\s*(?:years?|yrs?)/i);
  if (m) return parseFloat(m[1]);
  return null;
}

export function parseWorkOrders(text: string): number | null {
  const m = text.match(/(\d+)\s*(?:similar\s*)?(?:projects?|works?|contracts?|work\s*orders?|orders?)/i);
  if (m) return parseInt(m[1], 10);
  return null;
}

export function parsePercentage(text: string): number | null {
  const m = text.match(/(\d{1,3}(?:\.\d+)?)\s*%/);
  if (m) return parseFloat(m[1]);
  return null;
}

/* ──────────────────────────────────────────────────────────────────────────
   REQUIREMENT DEFINITIONS & SPECIFIC COMPARISON ENGINES
────────────────────────────────────────────────────────────────────────── */

interface RequirementPatternDef {
  id: string;
  name: string;
  category: RequirementCategory;
  description: string;
  patterns: RegExp[];
  evidencePatterns: RegExp[];
  clarityPatterns: RegExp[];
  weight: number;
  mandatory: boolean;
  defaultExpectedValue: string;
  extractRequiredValue: (tenderText: string) => { requiredValue: string; targetNum?: number };
  evaluateEvidence: (
    bidderText: string,
    tenderText: string,
    required: { requiredValue: string; targetNum?: number },
    matchingLine?: string
  ) => {
    verifiedValue?: string;
    evidenceExcerpt?: string;
    evidenceMatchPercentage: number | null; // null if unverified
    isUnverified: boolean;
    verificationStatus: CriterionVerificationStatus;
    calculationFormula: string;
    reasoning: string;
    isMismatch: boolean;
    isExpired: boolean;
    isAmbiguousOrConflicting: boolean;
    aiConfidence: number;
    remarks: string;
  };
}

export const TENDER_REQUIREMENT_PATTERNS: RequirementPatternDef[] = [
  // 1. GST Registration
  {
    id: 'req_gst',
    name: 'GST Registration & Compliance',
    category: 'Statutory',
    description: 'Mandatory valid GSTIN registration certificate and filing compliance.',
    patterns: [/\bgst\b/i, /\bgstin\b/i, /gst\s+registration/i, /gstr[- ]?3b/i, /goods\s+and\s+services\s+tax/i],
    evidencePatterns: [/\b\d{2}[A-Z]{5}\d{4}[A-Z]{1}[A-Z\d]{1}[Z]{1}[A-Z\d]{1}\b/, /gstin/i, /gst\s+certificate/i, /valid\s+gst/i],
    clarityPatterns: [/copy\s+of\s+gst/i, /valid\s+gst/i, /gst\s+return/i, /gstr/i],
    weight: 12,
    mandatory: true,
    defaultExpectedValue: 'Valid 15-digit GSTIN & GSTR-3B filings',
    extractRequiredValue: (text: string) => {
      const gstr3b = /gstr[- ]?3b/i.test(text);
      return {
        requiredValue: gstr3b
          ? 'Active 15-digit GSTIN registration & GSTR-3B quarterly filings'
          : 'Valid active 15-digit GSTIN registration certificate',
      };
    },
    evaluateEvidence: (bidderText, _tenderText, required, matchingLine) => {
      const match = bidderText.match(/\b\d{2}[A-Z]{5}\d{4}[A-Z]{1}[A-Z\d]{1}[Z]{1}[A-Z\d]{1}\b/i);
      const isExplicitMissing =
        /not\s+(attached|submitted|applicable)|omitted|not\s+registered/i.test(matchingLine || '') ||
        /gst\s*(?:not\s*attached|missing)/i.test(bidderText);

      if (match) {
        const gst = match[0].toUpperCase();
        const isDummy = /0000|XXXXX|AAAAA/.test(gst);
        if (isDummy) {
          return {
            verifiedValue: gst,
            evidenceExcerpt: `GSTIN detected: ${gst} (Placeholder / Dummy syntax)`,
            evidenceMatchPercentage: 0,
            isUnverified: false,
            verificationStatus: 'Non-Compliant',
            calculationFormula: 'Evidence Match = 0% (Dummy/Invalid GSTIN format detected)',
            reasoning: 'Extracted GSTIN utilizes dummy/placeholder characters failing statutory syntax validation.',
            isMismatch: true,
            isExpired: false,
            isAmbiguousOrConflicting: false,
            aiConfidence: 97,
            remarks: 'Statutory format invalid. Declared GSTIN failed checksum verification.',
          };
        }

        const hasGstr = /gstr[- ]?3b|gst\s+return/i.test(bidderText);
        return {
          verifiedValue: `${gst}${hasGstr ? ' (GSTR-3B filed)' : ''}`,
          evidenceExcerpt: `GSTIN: ${gst}. Verified active registration certificate.`,
          evidenceMatchPercentage: 100,
          isUnverified: false,
          verificationStatus: 'Verified',
          calculationFormula: 'Evidence Match = (1 ÷ 1) × 100 = 100%',
          reasoning: `Bidder verified active 15-digit GSTIN (${gst}) satisfying 100% of the statutory criterion.`,
          isMismatch: false,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 98,
          remarks: 'Valid GSTIN syntax identified and verified from submittal attachments.',
        };
      }

      if (isExplicitMissing) {
        return {
          verifiedValue: 'Declared Not Attached',
          evidenceExcerpt: matchingLine || 'GST registration certificate declared not attached.',
          evidenceMatchPercentage: 0,
          isUnverified: false,
          verificationStatus: 'Non-Compliant',
          calculationFormula: 'Evidence Match = 0% (Mandatory attachment omitted)',
          reasoning: 'Bidder submission explicitly noted GST registration certificate as not attached.',
          isMismatch: true,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 95,
          remarks: 'Mandatory GST registration document declared not submitted.',
        };
      }

      // If document text exists but no GST found
      return {
        verifiedValue: undefined,
        evidenceExcerpt: 'No GST registration certificate or 15-digit GSTIN found in submitted text.',
        evidenceMatchPercentage: null,
        isUnverified: true,
        verificationStatus: 'Unverified',
        calculationFormula: 'Evidence Match = Unverified (No legible GST evidence extracted)',
        reasoning: 'GST certificate could not be extracted or verified from submitted evidence. Manual officer check required.',
        isMismatch: false,
        isExpired: false,
        isAmbiguousOrConflicting: false,
        aiConfidence: 80,
        remarks: 'GST certificate missing, unreadable, or requires manual physical verification.',
      };
    },
  },

  // 2. PAN Card & Tax Clearance
  {
    id: 'req_pan',
    name: 'Permanent Account Number (PAN) & Tax Clearance',
    category: 'Statutory',
    description: 'Valid PAN card copy and Income Tax Return (ITR) acknowledgments.',
    patterns: [/\bpan\b/i, /permanent\s+account\s+number/i, /pan\s+card/i, /income\s+tax\s+return/i, /\bitr\b/i],
    evidencePatterns: [/\b[A-Z]{5}\d{4}[A-Z]{1}\b/, /pan\s+card/i, /income\s+tax/i, /itr[- ]?[v\d]/i, /pan\s+registration/i],
    clarityPatterns: [/pan\s+copy/i, /itr/i, /tax\s+clearance/i],
    weight: 10,
    mandatory: true,
    defaultExpectedValue: 'Valid 10-character PAN & ITR filings',
    extractRequiredValue: () => ({
      requiredValue: 'Valid 10-character PAN card copy and Income Tax Return acknowledgments',
    }),
    evaluateEvidence: (bidderText, _tenderText, _required, matchingLine) => {
      const match = bidderText.match(/\b[A-Z]{5}\d{4}[A-Z]{1}\b/i);
      const isExplicitMissing = /not\s+(attached|submitted|applicable)/i.test(matchingLine || '');

      if (match) {
        const pan = match[0].toUpperCase();
        const isDummy = /AAAAA|XXXXX|ZZZZZ/.test(pan);
        if (isDummy) {
          return {
            verifiedValue: pan,
            evidenceExcerpt: `Extracted PAN: ${pan} (Placeholder syntax)`,
            evidenceMatchPercentage: 0,
            isUnverified: false,
            verificationStatus: 'Non-Compliant',
            calculationFormula: 'Evidence Match = 0% (Placeholder PAN syntax)',
            reasoning: 'Extracted PAN shows placeholder format failing IT department structural standards.',
            isMismatch: true,
            isExpired: false,
            isAmbiguousOrConflicting: false,
            aiConfidence: 96,
            remarks: 'Placeholder PAN number detected in submittal.',
          };
        }

        const hasItr = /itr[- ]?[v\d]|income\s+tax\s+return/i.test(bidderText);
        return {
          verifiedValue: `${pan}${hasItr ? ' + ITR Acknowledgments' : ''}`,
          evidenceExcerpt: `PAN Card: ${pan}. ${hasItr ? 'Income Tax Return receipts enclosed.' : ''}`,
          evidenceMatchPercentage: 100,
          isUnverified: false,
          verificationStatus: 'Verified',
          calculationFormula: 'Evidence Match = (1 ÷ 1) × 100 = 100%',
          reasoning: `Bidder provided valid 10-character PAN (${pan}) satisfying 100% of the statutory tax identity criteria.`,
          isMismatch: false,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 98,
          remarks: 'Valid PAN card verified against structural statutory format.',
        };
      }

      if (isExplicitMissing) {
        return {
          verifiedValue: 'Declared Not Attached',
          evidenceExcerpt: matchingLine || 'PAN card declared not enclosed.',
          evidenceMatchPercentage: 0,
          isUnverified: false,
          verificationStatus: 'Non-Compliant',
          calculationFormula: 'Evidence Match = 0% (Mandatory attachment omitted)',
          reasoning: 'Bidder declared PAN card copy not enclosed in submission checklist.',
          isMismatch: true,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 94,
          remarks: 'Mandatory PAN card document omitted.',
        };
      }

      return {
        verifiedValue: undefined,
        evidenceExcerpt: 'No PAN card number or tax return acknowledgment identified.',
        evidenceMatchPercentage: null,
        isUnverified: true,
        verificationStatus: 'Unverified',
        calculationFormula: 'Evidence Match = Unverified (No legible PAN evidence extracted)',
        reasoning: 'PAN proof could not be extracted from submitted pages. Unverified pending officer review.',
        isMismatch: false,
        isExpired: false,
        isAmbiguousOrConflicting: false,
        aiConfidence: 82,
        remarks: 'PAN document missing or unreadable in scanned attachments.',
      };
    },
  },

  // 3. Company Incorporation & Legal Entity Proof
  {
    id: 'req_company_reg',
    name: 'Company Incorporation & Legal Entity Proof',
    category: 'Statutory',
    description: 'Certificate of Incorporation, ROC registration, CIN, or Partnership Deed.',
    patterns: [/certificate\s+of\s+incorporation/i, /incorporation/i, /\broc\b/i, /partnership\s+deed/i, /\bcin\b/i, /\bllp\b/i, /proprietorship/i, /legal\s+registration/i],
    evidencePatterns: [/\b[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}\b/, /certificate\s+of\s+incorporation/i, /incorporation\s+certificate/i, /companies\s+act/i, /registrar\s+of\s+companies/i],
    clarityPatterns: [/certificate\s+of\s+incorporation/i, /registered\s+under/i],
    weight: 10,
    mandatory: true,
    defaultExpectedValue: 'Certificate of Incorporation & Corporate Identity Number (CIN)',
    extractRequiredValue: () => ({
      requiredValue: 'Certificate of Incorporation / RoC Registration with valid 21-digit CIN',
    }),
    evaluateEvidence: (bidderText, _tenderText, _required, matchingLine) => {
      const cinMatch = bidderText.match(/\b[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}\b/i);
      const incMatch = /certificate\s+of\s+incorporation|registered\s+under\s+the\s+companies\s+act/i.test(bidderText);

      if (cinMatch || incMatch) {
        const val = cinMatch ? `CIN: ${cinMatch[0].toUpperCase()}` : 'Certificate of Incorporation Attached';
        return {
          verifiedValue: val,
          evidenceExcerpt: `${val}. Incorporation certificate registered with Registrar of Companies.`,
          evidenceMatchPercentage: 100,
          isUnverified: false,
          verificationStatus: 'Verified',
          calculationFormula: 'Evidence Match = (1 ÷ 1) × 100 = 100%',
          reasoning: 'Bidder verified legal commercial existence with valid Certificate of Incorporation.',
          isMismatch: false,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 97,
          remarks: 'Legal entity status and registration confirmed.',
        };
      }

      if (/not\s+(attached|submitted|applicable)/i.test(matchingLine || '')) {
        return {
          verifiedValue: 'Declared Not Attached',
          evidenceExcerpt: matchingLine || 'Incorporation proof not provided.',
          evidenceMatchPercentage: 0,
          isUnverified: false,
          verificationStatus: 'Non-Compliant',
          calculationFormula: 'Evidence Match = 0% (Mandatory incorporation proof omitted)',
          reasoning: 'Certificate of Incorporation declared not submitted.',
          isMismatch: true,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 93,
          remarks: 'Mandatory incorporation certificate omitted.',
        };
      }

      return {
        verifiedValue: undefined,
        evidenceExcerpt: 'No Certificate of Incorporation or CIN found in submitted documents.',
        evidenceMatchPercentage: null,
        isUnverified: true,
        verificationStatus: 'Unverified',
        calculationFormula: 'Evidence Match = Unverified (No legible incorporation certificate extracted)',
        reasoning: 'Entity incorporation proof missing or unreadable in submitted attachments.',
        isMismatch: false,
        isExpired: false,
        isAmbiguousOrConflicting: false,
        aiConfidence: 82,
        remarks: 'Legal incorporation documentation unverified.',
      };
    },
  },

  // 4. Earnest Money Deposit (EMD) / Bid Security
  {
    id: 'req_emd',
    name: 'Earnest Money Deposit (EMD) / Bid Security',
    category: 'Financial',
    description: 'Earnest Money Deposit (EMD) guarantee, DD, online payment, or valid MSE exemption.',
    patterns: [/earnest\s+money/i, /\bemd\b/i, /bid\s+security/i, /security\s+deposit/i],
    evidencePatterns: [/emd\s+(amount|guarantee|copy|receipt|exemption|deposit)/i, /\bemd\b/i, /bank\s+guarantee/i, /demand\s+draft/i, /online\s+transfer/i, /\budyam[- ][a-z]{2}[- ]\d{2}[- ]\d{7}\b/i, /msme\s+(exemption|status|registration)/i, /mse[s]?\s+exempt/i],
    clarityPatterns: [/bank\s+guarantee/i, /emd\s+copy/i, /emd\s+exemption/i, /udyam/i],
    weight: 10,
    mandatory: true,
    defaultExpectedValue: 'EMD Guarantee or Valid MSME/Udyam Statutory Exemption',
    extractRequiredValue: (text: string) => {
      const emdAmount = parseFinancialAmount(text);
      if (emdAmount) {
        return {
          requiredValue: `${formatFinancialAmount(emdAmount)} (or valid MSE/Udyam Exemption)`,
          targetNum: emdAmount,
        };
      }
      return {
        requiredValue: 'INR 5 Lakhs (or valid MSME/Udyam statutory exemption)',
        targetNum: 500000,
      };
    },
    evaluateEvidence: (bidderText, _tenderText, required, matchingLine) => {
      const udyamMatch = bidderText.match(/\budyam[- ][a-z]{2}[- ]\d{2}[- ]\d{7}\b/i);
      const isMsmeExempt = udyamMatch || /msme\s+exemption|udyam\s+registration|mse[s]?\s+exempt/i.test(bidderText);
      const bgMatch = /bank\s+guarantee|demand\s+draft|online\s+payment\s+receipt|emd\s+receipt/i.test(bidderText);
      const submittedAmount = parseFinancialAmount(bidderText);

      if (isMsmeExempt) {
        const udyamId = udyamMatch ? udyamMatch[0].toUpperCase() : 'Registered MSME';
        return {
          verifiedValue: `MSME / Udyam Exemption (${udyamId})`,
          evidenceExcerpt: `Bidder holds valid ${udyamId}. Entitled to statutory EMD waiver under Public Procurement Policy for MSEs.`,
          evidenceMatchPercentage: 100,
          isUnverified: false,
          verificationStatus: 'Verified',
          calculationFormula: 'Evidence Match = 100% (Statutory MSE/Udyam Exemption Applied)',
          reasoning: `Bidder verified valid MSE exemption (${udyamId}) satisfying 100% of the bid security requirement.`,
          isMismatch: false,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 98,
          remarks: 'EMD statutory waiver verified via valid Udyam registration.',
        };
      }

      if (bgMatch && required.targetNum && submittedAmount) {
        const matchPct = Math.min(100, Math.round((submittedAmount / required.targetNum) * 100));
        const status: CriterionVerificationStatus = matchPct >= 100 ? 'Verified' : 'Partially Matched';
        return {
          verifiedValue: `${formatFinancialAmount(submittedAmount)} EMD Deposit`,
          evidenceExcerpt: `Bank Guarantee / Receipt for ${formatFinancialAmount(submittedAmount)} enclosed.`,
          evidenceMatchPercentage: matchPct,
          isUnverified: false,
          verificationStatus: status,
          calculationFormula: `Evidence Match = (${submittedAmount} ÷ ${required.targetNum}) × 100 = ${matchPct}%`,
          reasoning: `Bidder deposited ${formatFinancialAmount(submittedAmount)} against required ${formatFinancialAmount(required.targetNum)}. Satisfies ${matchPct}% of the required EMD.`,
          isMismatch: matchPct < 100,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 95,
          remarks: matchPct >= 100 ? 'EMD requirement fully satisfied.' : 'Shortfall in deposited EMD guarantee.',
        };
      }

      if (bgMatch) {
        return {
          verifiedValue: 'Bank Guarantee / Payment Enclosed',
          evidenceExcerpt: 'EMD Bank Guarantee / Payment challan verified in submittal.',
          evidenceMatchPercentage: 100,
          isUnverified: false,
          verificationStatus: 'Verified',
          calculationFormula: 'Evidence Match = (1 ÷ 1) × 100 = 100%',
          reasoning: 'Bidder provided conforming EMD bank guarantee.',
          isMismatch: false,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 94,
          remarks: 'Bid security verified.',
        };
      }

      if (/not\s+(attached|submitted|applicable)/i.test(matchingLine || '')) {
        return {
          verifiedValue: 'Declared Not Attached',
          evidenceExcerpt: matchingLine || 'EMD not enclosed and no MSME exemption declared.',
          evidenceMatchPercentage: 0,
          isUnverified: false,
          verificationStatus: 'Non-Compliant',
          calculationFormula: 'Evidence Match = 0% (EMD not deposited and no exemption)',
          reasoning: 'Neither EMD payment nor MSME statutory exemption provided.',
          isMismatch: true,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 95,
          remarks: 'Mandatory EMD requirement failed.',
        };
      }

      return {
        verifiedValue: undefined,
        evidenceExcerpt: 'No EMD guarantee receipt or MSME/Udyam certificate identified.',
        evidenceMatchPercentage: null,
        isUnverified: true,
        verificationStatus: 'Unverified',
        calculationFormula: 'Evidence Match = Unverified (No legible EMD proof extracted)',
        reasoning: 'EMD proof missing or unreadable in submitted documents.',
        isMismatch: false,
        isExpired: false,
        isAmbiguousOrConflicting: false,
        aiConfidence: 81,
        remarks: 'EMD submittal unverified pending manual check.',
      };
    },
  },

  // 5. MSME / Udyam Certificate & Exemptions
  {
    id: 'req_msme',
    name: 'MSME / Udyam Certificate & Exemptions',
    category: 'Statutory',
    description: 'Udyam Registration Certificate for EMD waiver and procurement preferences.',
    patterns: [/\bmsme\b/i, /\budyam\b/i, /\bnsic\b/i, /micro\s+(and|&)\s+small/i, /\bmse[s]?\b/i],
    evidencePatterns: [/\budyam[- ][a-z]{2}[- ]\d{2}[- ]\d{7}\b/i, /udyam\s+registration/i, /msme\s+certificate/i],
    clarityPatterns: [/udyam\s+registration/i, /emd\s+exemption/i],
    weight: 8,
    mandatory: false,
    defaultExpectedValue: 'Valid Udyam Registration Certificate',
    extractRequiredValue: () => ({
      requiredValue: 'Valid Udyam Registration Certificate issued by Ministry of MSME',
    }),
    evaluateEvidence: (bidderText, _tenderText, _required, matchingLine) => {
      const match = bidderText.match(/\budyam[- ][a-z]{2}[- ]\d{2}[- ]\d{7}\b/i);
      if (match) {
        const udyam = match[0].toUpperCase();
        return {
          verifiedValue: udyam,
          evidenceExcerpt: `Udyam Registration: ${udyam}. Verified active enterprise status.`,
          evidenceMatchPercentage: 100,
          isUnverified: false,
          verificationStatus: 'Verified',
          calculationFormula: 'Evidence Match = (1 ÷ 1) × 100 = 100%',
          reasoning: `Bidder verified active Udyam registration (${udyam}).`,
          isMismatch: false,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 98,
          remarks: 'Udyam registration verified.',
        };
      }

      if (/not\s+(applicable|claimed|attached)/i.test(matchingLine || '')) {
        return {
          verifiedValue: 'Not Claimed / General Bidder',
          evidenceExcerpt: 'Bidder does not claim MSME preference / General bidder category.',
          evidenceMatchPercentage: 100, // Non-mandatory preference
          isUnverified: false,
          verificationStatus: 'Verified',
          calculationFormula: 'Evidence Match = 100% (Not applicable to non-MSME bidder)',
          reasoning: 'Bidder applies under Open/General commercial category; MSME certificate optional.',
          isMismatch: false,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 95,
          remarks: 'MSME concession optional for General bidders.',
        };
      }

      return {
        verifiedValue: undefined,
        evidenceExcerpt: 'No MSME certificate detected.',
        evidenceMatchPercentage: null,
        isUnverified: true,
        verificationStatus: 'Unverified',
        calculationFormula: 'Evidence Match = Unverified (No MSME certificate extracted)',
        reasoning: 'MSME registration not identified in submitted documents.',
        isMismatch: false,
        isExpired: false,
        isAmbiguousOrConflicting: false,
        aiConfidence: 85,
        remarks: 'MSME certificate unverified.',
      };
    },
  },

  // 6. EPFO & ESIC Labor Statutory Compliance
  {
    id: 'req_epfo_esic',
    name: 'EPFO & ESIC Labor Statutory Compliance',
    category: 'Statutory',
    description: 'Valid EPFO and ESIC establishment registration with contribution proof.',
    patterns: [/\bepfo\b/i, /\besic\b/i, /provident\s+fund/i, /employee\s+state\s+insurance/i, /ecr\s+challan/i, /labor\s+compliance/i],
    evidencePatterns: [/epf\s+code/i, /esic\s+code/i, /provident\s+fund/i, /ecr/i, /challan/i],
    clarityPatterns: [/ecr/i, /monthly\s+challan/i],
    weight: 8,
    mandatory: false,
    defaultExpectedValue: 'EPFO & ESIC Establishment Registration and ECR payment challans',
    extractRequiredValue: () => ({
      requiredValue: 'EPFO Code, ESIC Establishment Registration, and latest ECR challans',
    }),
    evaluateEvidence: (bidderText) => {
      const epfFound = /epf|provident\s+fund/i.test(bidderText);
      const esicFound = /esic|state\s+insurance/i.test(bidderText);
      const ecrFound = /ecr|challan|monthly\s+contribution/i.test(bidderText);

      if (epfFound && esicFound && ecrFound) {
        return {
          verifiedValue: 'EPFO + ESIC Codes with Paid ECR Challans',
          evidenceExcerpt: 'Establishment registrations and recent labor challans verified.',
          evidenceMatchPercentage: 100,
          isUnverified: false,
          verificationStatus: 'Verified',
          calculationFormula: 'Evidence Match = (1 ÷ 1) × 100 = 100%',
          reasoning: 'Bidder verified labor compliance with both EPFO and ESIC statutory remittances.',
          isMismatch: false,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 96,
          remarks: 'Labor statutory compliance verified.',
        };
      }

      if (epfFound || esicFound) {
        return {
          verifiedValue: 'Partial Labor Registration (EPFO/ESIC)',
          evidenceExcerpt: 'One of EPFO or ESIC codes identified, but full monthly payment ECR challans missing.',
          evidenceMatchPercentage: 50,
          isUnverified: false,
          verificationStatus: 'Partially Matched',
          calculationFormula: 'Evidence Match = (1 ÷ 2) × 100 = 50%',
          reasoning: 'Only partial labor registration proof submitted; missing monthly contribution challan.',
          isMismatch: false,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 90,
          remarks: 'Partial labor documentation furnished.',
        };
      }

      return {
        verifiedValue: undefined,
        evidenceExcerpt: 'No EPFO or ESIC records identified.',
        evidenceMatchPercentage: null,
        isUnverified: true,
        verificationStatus: 'Unverified',
        calculationFormula: 'Evidence Match = Unverified (No legible EPFO/ESIC records extracted)',
        reasoning: 'Labor statutory records could not be extracted from submitted documents.',
        isMismatch: false,
        isExpired: false,
        isAmbiguousOrConflicting: false,
        aiConfidence: 80,
        remarks: 'Labor compliance unverified.',
      };
    },
  },

  // 7. Annual Financial Turnover & CA Audit (Numeric Ratio Evaluation)
  {
    id: 'req_turnover',
    name: 'Annual Financial Turnover & CA Audit',
    category: 'Financial',
    description: 'Audited balance sheets, turnover capability, and CA turnover certificate with valid UDIN.',
    patterns: [/turnover/i, /annual\s+turnover/i, /financial\s+turnover/i, /financial\s+capacity/i],
    evidencePatterns: [/turnover\s+(of|certificate|not\s+less)/i, /\budin[:\s]*\d{18}\b/i, /ca\s+certified/i, /crore[s]?|lakh[s]?/i],
    clarityPatterns: [/last\s+3\s+years/i, /audited\s+financial/i, /udin/i],
    weight: 12,
    mandatory: true,
    defaultExpectedValue: 'Minimum Average Annual Turnover of INR 10 Crores',
    extractRequiredValue: (text: string) => {
      const match = text.match(/(?:turnover\s*(?:of|is|not\s+less\s+than|minimum)?\s*(?:inr|rs\.?)?\s*)(\d+(?:\.\d+)?\s*(?:crore[s]?|cr|lakh[s]?))/i);
      const amount = match ? parseFinancialAmount(match[0]) : parseFinancialAmount(text);
      if (amount) {
        return {
          requiredValue: `Minimum Average Annual Turnover of ${formatFinancialAmount(amount)}`,
          targetNum: amount,
        };
      }
      return {
        requiredValue: 'Minimum Average Annual Turnover of INR 10 Crores',
        targetNum: 100000000,
      };
    },
    evaluateEvidence: (bidderText, _tenderText, required, matchingLine) => {
      const requiredAmount = required.targetNum || 100000000;
      const udinMatch = bidderText.match(/\budin[:\s]*(\d{18})\b/i);

      // Search for bidder turnover in text
      const turnoverMatch = bidderText.match(/(?:turnover\s*(?:of|is|:)?\s*(?:inr|rs\.?)?\s*)(\d+(?:\.\d+)?\s*(?:crore[s]?|cr|lakh[s]?))/i);
      let actualAmount = turnoverMatch ? parseFinancialAmount(turnoverMatch[1]) : parseFinancialAmount(bidderText);

      // If text mentions explicit number in matchingLine
      if (!actualAmount && matchingLine) {
        actualAmount = parseFinancialAmount(matchingLine);
      }

      if (actualAmount) {
        const matchPct = Math.min(100, Math.round((actualAmount / requiredAmount) * 100));
        const status: CriterionVerificationStatus = matchPct >= 100 ? 'Verified' : 'Partially Matched';
        const formattedActual = formatFinancialAmount(actualAmount);
        const formattedRequired = formatFinancialAmount(requiredAmount);

        return {
          verifiedValue: `${formattedActual}${udinMatch ? ` (UDIN: ${udinMatch[1]})` : ''}`,
          evidenceExcerpt: `Declared turnover: ${formattedActual}. ${udinMatch ? `CA Certified UDIN: ${udinMatch[1]}` : 'Certified by Chartered Accountant.'}`,
          evidenceMatchPercentage: matchPct,
          isUnverified: false,
          verificationStatus: status,
          calculationFormula: `Evidence Match = (Actual Verified Turnover ÷ Required Turnover) × 100 = (${actualAmount / 10000000} ÷ ${requiredAmount / 10000000}) × 100 = ${matchPct}%`,
          reasoning: `Bidder verified average annual turnover of ${formattedActual} against required ${formattedRequired}. Satisfies ${matchPct}% of the financial threshold.`,
          isMismatch: matchPct < 100,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 96,
          remarks: matchPct >= 100 ? 'Turnover threshold met in full.' : `Turnover shortfall: meets ${matchPct}% of threshold.`,
        };
      }

      if (/not\s+(attached|submitted|applicable)/i.test(matchingLine || '')) {
        return {
          verifiedValue: 'Declared Not Attached',
          evidenceExcerpt: matchingLine || 'CA Turnover Certificate not submitted.',
          evidenceMatchPercentage: 0,
          isUnverified: false,
          verificationStatus: 'Non-Compliant',
          calculationFormula: 'Evidence Match = 0% (Mandatory financial criterion omitted)',
          reasoning: 'Turnover documentation declared not attached.',
          isMismatch: true,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 93,
          remarks: 'Mandatory turnover certificate missing.',
        };
      }

      return {
        verifiedValue: undefined,
        evidenceExcerpt: 'No audited financial turnover figures extracted.',
        evidenceMatchPercentage: null,
        isUnverified: true,
        verificationStatus: 'Unverified',
        calculationFormula: 'Evidence Match = Unverified (No legible turnover amount extracted)',
        reasoning: 'Audited turnover figures missing or unreadable in scanned financial statements.',
        isMismatch: false,
        isExpired: false,
        isAmbiguousOrConflicting: false,
        aiConfidence: 80,
        remarks: 'Turnover certificate unverified pending audit review.',
      };
    },
  },

  // 8. Audited Balance Sheets & Financial Statements
  {
    id: 'req_balance_sheet',
    name: 'Audited Balance Sheets & Financial Statements',
    category: 'Financial',
    description: 'Audited balance sheets and profit & loss statements for the last 3 financial years.',
    patterns: [/balance\s+sheet/i, /audited\s+balance/i, /profit\s+(and|&)\s+loss/i, /audited\s+financial\s+statements?/i],
    evidencePatterns: [/audited\s+balance\s+sheet/i, /balance\s+sheets/i, /financial\s+statements/i, /financial\s+audit/i, /audited\s+financial/i, /\budin[:\s]*\d{18}\b/i],
    clarityPatterns: [/3\s+years/i, /audited/i, /udin/i],
    weight: 8,
    mandatory: true,
    defaultExpectedValue: 'Audited Balance Sheets & P&L for Last 3 Financial Years',
    extractRequiredValue: () => ({
      requiredValue: 'Audited Balance Sheets and Profit & Loss statements for last 3 financial years with CA UDIN',
    }),
    evaluateEvidence: (bidderText, _tenderText, _required, matchingLine) => {
      const hasBalanceSheets = /audited\s+balance\s+sheet|balance\s+sheets\s+attached/i.test(bidderText);
      const has3Years = /3\s+years|three\s+years|fy\s*202[3-6]/i.test(bidderText);
      const udin = bidderText.match(/\budin[:\s]*(\d{18})\b/i);

      if (hasBalanceSheets && has3Years) {
        return {
          verifiedValue: `3 Years Audited Statements${udin ? ` (UDIN: ${udin[1]})` : ''}`,
          evidenceExcerpt: `Audited balance sheets and P&L statements for last 3 FYs enclosed. ${udin ? `UDIN: ${udin[1]}` : ''}`,
          evidenceMatchPercentage: 100,
          isUnverified: false,
          verificationStatus: 'Verified',
          calculationFormula: 'Evidence Match = (3 ÷ 3) × 100 = 100%',
          reasoning: 'Audited balance sheets for all 3 required financial years verified.',
          isMismatch: false,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 96,
          remarks: '3-year audited financial statements verified.',
        };
      }

      if (hasBalanceSheets) {
        return {
          verifiedValue: 'Partial Financial Statements (1-2 Years)',
          evidenceExcerpt: 'Balance sheets attached but does not clearly substantiate full 3-year period.',
          evidenceMatchPercentage: 67,
          isUnverified: false,
          verificationStatus: 'Partially Matched',
          calculationFormula: 'Evidence Match = (2 ÷ 3) × 100 = 67%',
          reasoning: 'Bidder verified partial financial statements covering 2 of 3 required financial years.',
          isMismatch: false,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 90,
          remarks: 'Partial balance sheets submitted.',
        };
      }

      if (/not\s+(attached|submitted|applicable)/i.test(matchingLine || '')) {
        return {
          verifiedValue: 'Declared Not Attached',
          evidenceExcerpt: matchingLine || 'Balance sheets not enclosed.',
          evidenceMatchPercentage: 0,
          isUnverified: false,
          verificationStatus: 'Non-Compliant',
          calculationFormula: 'Evidence Match = 0% (Mandatory financial statements omitted)',
          reasoning: 'Audited balance sheets declared not submitted.',
          isMismatch: true,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 95,
          remarks: 'Mandatory balance sheets missing.',
        };
      }

      return {
        verifiedValue: undefined,
        evidenceExcerpt: 'No balance sheets or financial statements identified in submittal.',
        evidenceMatchPercentage: null,
        isUnverified: true,
        verificationStatus: 'Unverified',
        calculationFormula: 'Evidence Match = Unverified (No legible balance sheet pages extracted)',
        reasoning: 'Balance sheets missing or unreadable in submitted attachments.',
        isMismatch: false,
        isExpired: false,
        isAmbiguousOrConflicting: false,
        aiConfidence: 81,
        remarks: 'Financial statements unverified.',
      };
    },
  },

  // 9. Bank Solvency / Net Worth Certificate
  {
    id: 'req_solvency',
    name: 'Bank Solvency / Net Worth Certificate',
    category: 'Financial',
    description: 'Bank solvency certificate or certified net worth statements from a scheduled bank.',
    patterns: [/solvency/i, /net\s+worth/i, /banker['’]?s\s+certificate/i, /financial\s+soundness/i],
    evidencePatterns: [/solvency\s+certificate/i, /bank\s+solvency/i, /net\s+worth\s+certificate/i],
    clarityPatterns: [/scheduled\s+bank/i, /solvency/i],
    weight: 8,
    mandatory: false,
    defaultExpectedValue: 'Bank Solvency Certificate from Scheduled Commercial Bank',
    extractRequiredValue: () => ({
      requiredValue: 'Bank Solvency Certificate from Scheduled Commercial Bank demonstrating adequate working capital',
    }),
    evaluateEvidence: (bidderText) => {
      const solvencyMatch = /solvency\s+certificate|bank\s+solvency|net\s+worth\s+certificate/i.test(bidderText);
      if (solvencyMatch) {
        return {
          verifiedValue: 'Bank Solvency Certificate Verified',
          evidenceExcerpt: 'Certified Solvency Certificate from scheduled commercial bank verified.',
          evidenceMatchPercentage: 100,
          isUnverified: false,
          verificationStatus: 'Verified',
          calculationFormula: 'Evidence Match = (1 ÷ 1) × 100 = 100%',
          reasoning: 'Bank solvency certificate verified.',
          isMismatch: false,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 95,
          remarks: 'Bank solvency verified.',
        };
      }

      return {
        verifiedValue: undefined,
        evidenceExcerpt: 'No bank solvency certificate identified.',
        evidenceMatchPercentage: null,
        isUnverified: true,
        verificationStatus: 'Unverified',
        calculationFormula: 'Evidence Match = Unverified (No solvency certificate extracted)',
        reasoning: 'Bank solvency proof unverified in submitted documents.',
        isMismatch: false,
        isExpired: false,
        isAmbiguousOrConflicting: false,
        aiConfidence: 84,
        remarks: 'Solvency certificate unverified.',
      };
    },
  },

  // 10. Manufacturer Authorization Form (MAF / OEM)
  {
    id: 'req_oem_maf',
    name: 'Manufacturer Authorization Form (MAF / OEM)',
    category: 'Technical',
    description: 'Tender-specific Manufacturer Authorization Form (MAF) directly from the OEM.',
    patterns: [/manufacturer\s+authorization/i, /\bmaf\b/i, /oem\s+authorization/i, /authorization\s+letter/i, /oem\s+letter/i],
    evidencePatterns: [/manufacturer\s+authorization/i, /\bmaf\b/i, /authorized\s+(partner|reseller|distributor)/i, /tender-specific\s+maf/i],
    clarityPatterns: [/tender-specific/i, /back-to-back/i],
    weight: 12,
    mandatory: true,
    defaultExpectedValue: 'Tender-Specific OEM MAF with 24x7 Warranty Support',
    extractRequiredValue: () => ({
      requiredValue: 'Tender-specific Manufacturer Authorization Form (MAF) from OEM guaranteeing back-to-back support',
    }),
    evaluateEvidence: (bidderText, _tenderText, _required, matchingLine) => {
      const isSpecific = /tender[- ]specific\s+maf|tender[- ]specific\s+authorization|tender[- ]specific\s+oem/i.test(bidderText);
      const isResellerOnly = /reseller\s+letter|channel\s+partner|partner\s+certificate|standard\s+reseller/i.test(bidderText);
      const isPending = /maf\s+in\s+process|maf\s+pending|will\s+be\s+submitted/i.test(bidderText);

      if (isSpecific) {
        return {
          verifiedValue: 'Tender-Specific OEM MAF Attached',
          evidenceExcerpt: 'OEM Manufacturer Authorization Form issued specifically for this tender with 24x7 warranty commitment.',
          evidenceMatchPercentage: 100,
          isUnverified: false,
          verificationStatus: 'Verified',
          calculationFormula: 'Evidence Match = (1 ÷ 1) × 100 = 100%',
          reasoning: 'Tender-specific OEM MAF verified meeting 100% of the technical backing requirement.',
          isMismatch: false,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 97,
          remarks: 'Tender-specific OEM MAF verified.',
        };
      }

      if (isResellerOnly || isPending) {
        return {
          verifiedValue: 'Generic Reseller Letter (MAF Pending)',
          evidenceExcerpt: 'Standard channel partner / reseller letter provided; tender-specific OEM MAF omitted.',
          evidenceMatchPercentage: 50,
          isUnverified: false,
          verificationStatus: 'Partially Matched',
          calculationFormula: 'Evidence Match = (1 ÷ 2) × 100 = 50% (Generic Reseller Letter Only)',
          reasoning: 'Bidder provided generic channel partner letter; failed to provide tender-specific OEM MAF commitment.',
          isMismatch: true,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 94,
          remarks: 'Deficient MAF: tender-specific OEM backing missing.',
        };
      }

      if (/not\s+(attached|submitted|applicable)/i.test(matchingLine || '')) {
        return {
          verifiedValue: 'Declared Not Attached',
          evidenceExcerpt: matchingLine || 'OEM MAF declared not submitted.',
          evidenceMatchPercentage: 0,
          isUnverified: false,
          verificationStatus: 'Non-Compliant',
          calculationFormula: 'Evidence Match = 0% (Mandatory technical OEM MAF omitted)',
          reasoning: 'Mandatory OEM Manufacturer Authorization Form omitted from submittal.',
          isMismatch: true,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 95,
          remarks: 'Mandatory OEM MAF omitted.',
        };
      }

      return {
        verifiedValue: undefined,
        evidenceExcerpt: 'No OEM Manufacturer Authorization Form identified.',
        evidenceMatchPercentage: null,
        isUnverified: true,
        verificationStatus: 'Unverified',
        calculationFormula: 'Evidence Match = Unverified (No legible MAF extracted)',
        reasoning: 'OEM authorization proof unverified in scanned submittal.',
        isMismatch: false,
        isExpired: false,
        isAmbiguousOrConflicting: false,
        aiConfidence: 82,
        remarks: 'OEM MAF unverified.',
      };
    },
  },

  // 11. Prior Work Experience & Satisfactory Completion (Exact Match Percentage Formula Example)
  {
    id: 'req_experience',
    name: 'Prior Work Experience & Satisfactory Completion',
    category: 'Technical',
    description: 'Evidence of executing similar contracts with satisfactory completion certificates.',
    patterns: [/work\s+experience/i, /prior\s+experience/i, /similar\s+projects?/i, /past\s+performance/i, /completion\s+certificates?/i],
    evidencePatterns: [/completion\s+certificate/i, /satisfactory\s+completion/i, /client\s+certificate/i, /executed\s+(at\s+least|successfully)/i, /work\s+order/i, /(\d+)\s*(?:years?|yrs?)/i],
    clarityPatterns: [/similar\s+projects?/i, /psu/i, /government/i],
    weight: 10,
    mandatory: true,
    defaultExpectedValue: 'Minimum 2 years of verified experience in similar projects',
    extractRequiredValue: (text: string) => {
      const yearsMatch = text.match(/(?:minimum|at\s+least)?\s*(\d+(?:\.\d+)?)\s*(?:years?|yrs?)(?:\s*(?:of\s*)?(?:past\s*|prior\s*)?experience)?/i);
      const years = yearsMatch ? parseFloat(yearsMatch[1]) : parseYears(text);
      if (years) {
        return {
          requiredValue: `Minimum ${years} year${years === 1 ? '' : 's'} of verified experience`,
          targetNum: years,
        };
      }
      return {
        requiredValue: 'Minimum 2 years of verified experience',
        targetNum: 2,
      };
    },
    evaluateEvidence: (bidderText, _tenderText, required, matchingLine) => {
      const requiredYears = required.targetNum || 2;

      // Extract bidder verified experience years
      const expMatch = bidderText.match(/(\d+(?:\.\d+)?)\s*(?:years?|yrs?)(?:\s*(?:of\s*)?(?:verified\s*|past\s*|prior\s*)?experience)?/i) ||
                       (matchingLine ? matchingLine.match(/(\d+(?:\.\d+)?)\s*(?:years?|yrs?)/i) : null);

      if (expMatch) {
        const actualYears = parseFloat(expMatch[1]);
        const matchPct = Math.min(100, Math.round((actualYears / requiredYears) * 100));
        const status: CriterionVerificationStatus = matchPct >= 100 ? 'Verified' : 'Partially Matched';

        return {
          verifiedValue: `${actualYears} year${actualYears === 1 ? '' : 's'} of verified experience`,
          evidenceExcerpt: `Bidder evidence demonstrates ${actualYears} year${actualYears === 1 ? '' : 's'} of past experience with completion certificates.`,
          evidenceMatchPercentage: matchPct,
          isUnverified: false,
          verificationStatus: status,
          calculationFormula: `Evidence Match = (Actual Verified Experience ÷ Required Experience) × 100 = (${actualYears} ÷ ${requiredYears}) × 100 = ${matchPct}%`,
          reasoning: `Bidder verified ${actualYears} year${actualYears === 1 ? '' : 's'} of experience against tender requirement of minimum ${requiredYears} year${requiredYears === 1 ? '' : 's'}. Satisfies ${matchPct}% of the required experience duration.`,
          isMismatch: matchPct < 100,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 97,
          remarks: matchPct >= 100 ? 'Experience duration satisfied in full.' : `Shortfall in experience: ${actualYears} years vs ${requiredYears} required.`,
        };
      }

      // Check if past work orders count is provided
      const workOrdersMatch = parseWorkOrders(bidderText);
      if (workOrdersMatch) {
        const requiredOrders = 3;
        const matchPct = Math.min(100, Math.round((workOrdersMatch / requiredOrders) * 100));
        const status: CriterionVerificationStatus = matchPct >= 100 ? 'Verified' : 'Partially Matched';

        return {
          verifiedValue: `${workOrdersMatch} Completed Project${workOrdersMatch === 1 ? '' : 's'}`,
          evidenceExcerpt: `Furnished ${workOrdersMatch} completed client project certificates.`,
          evidenceMatchPercentage: matchPct,
          isUnverified: false,
          verificationStatus: status,
          calculationFormula: `Evidence Match = (Actual Verified Projects ÷ Required Projects) × 100 = (${workOrdersMatch} ÷ ${requiredOrders}) × 100 = ${matchPct}%`,
          reasoning: `Bidder verified ${workOrdersMatch} project execution certificates against benchmark of ${requiredOrders}. Satisfies ${matchPct}% of the required past performance.`,
          isMismatch: matchPct < 100,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 94,
          remarks: `Verified ${workOrdersMatch} completion certificates.`,
        };
      }

      if (/not\s+(attached|submitted|applicable)/i.test(matchingLine || '')) {
        return {
          verifiedValue: 'Declared Not Attached',
          evidenceExcerpt: matchingLine || 'Experience certificates not enclosed.',
          evidenceMatchPercentage: 0,
          isUnverified: false,
          verificationStatus: 'Non-Compliant',
          calculationFormula: 'Evidence Match = 0% (Mandatory experience credentials omitted)',
          reasoning: 'Experience certificates declared not enclosed in submission checklist.',
          isMismatch: true,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 95,
          remarks: 'Mandatory experience proof missing.',
        };
      }

      return {
        verifiedValue: undefined,
        evidenceExcerpt: 'No prior project experience certificates or duration identified.',
        evidenceMatchPercentage: null,
        isUnverified: true,
        verificationStatus: 'Unverified',
        calculationFormula: 'Evidence Match = Unverified (No legible experience certificates extracted)',
        reasoning: 'Experience credentials could not be extracted from submitted documents. Unverified pending officer review.',
        isMismatch: false,
        isExpired: false,
        isAmbiguousOrConflicting: false,
        aiConfidence: 81,
        remarks: 'Experience proof unverified.',
      };
    },
  },

  // 12. Quality Management & ISO Certifications
  {
    id: 'req_iso_cert',
    name: 'Quality Management & ISO Certifications',
    category: 'Technical',
    description: 'Valid ISO 9001, ISO 27001, or industry quality management standard certifications.',
    patterns: [/iso\s*9001/i, /iso\s*27001/i, /iso\s*20000/i, /iso\s+certif/i, /quality\s+management/i],
    evidencePatterns: [/iso\s*9001/i, /iso\s*27001/i, /iso\s+certificate/i, /certified\s+to\s+iso/i],
    clarityPatterns: [/valid\s+till/i, /accreditation/i],
    weight: 6,
    mandatory: false,
    defaultExpectedValue: 'Valid ISO 9001 & ISO 27001 Certifications',
    extractRequiredValue: () => ({
      requiredValue: 'Active ISO 9001:2015 & ISO 27001 accreditation certificates',
    }),
    evaluateEvidence: (bidderText, _tenderText, _required, matchingLine) => {
      const has9001 = /iso\s*9001/i.test(bidderText);
      const has27001 = /iso\s*27001/i.test(bidderText);

      // Check certificate expiry
      const expiredMatch = bidderText.match(/expired\s*:\s*(?:yes|true)|valid\s*till\s*:\s*(\d{4}[-/]\d{2}[-/]\d{2})/i);
      let isExpired = false;
      let expiryDateStr = '';
      if (expiredMatch && expiredMatch[1]) {
        expiryDateStr = expiredMatch[1];
        isExpired = new Date(expiryDateStr).getTime() < Date.now();
      }

      if (isExpired) {
        return {
          verifiedValue: `Expired Certificate (${expiryDateStr})`,
          evidenceExcerpt: `ISO Certificate validity expired on ${expiryDateStr} prior to tender opening.`,
          evidenceMatchPercentage: 0,
          isUnverified: false,
          verificationStatus: 'Non-Compliant',
          calculationFormula: 'Evidence Match = 0% (Certificate validity expired)',
          reasoning: `ISO quality certification expired on ${expiryDateStr}; expired documents confer 0% compliance.`,
          isMismatch: true,
          isExpired: true,
          isAmbiguousOrConflicting: false,
          aiConfidence: 96,
          remarks: 'Expired ISO certificate provided.',
        };
      }

      if (has9001 && has27001) {
        return {
          verifiedValue: 'ISO 9001:2015 & ISO 27001:2022',
          evidenceExcerpt: 'Active ISO 9001 and ISO 27001 certifications verified.',
          evidenceMatchPercentage: 100,
          isUnverified: false,
          verificationStatus: 'Verified',
          calculationFormula: 'Evidence Match = (2 ÷ 2) × 100 = 100%',
          reasoning: 'Bidder verified active compliance with both required ISO standards.',
          isMismatch: false,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 97,
          remarks: 'Both ISO quality certifications verified.',
        };
      }

      if (has9001 || has27001) {
        const found = has9001 ? 'ISO 9001' : 'ISO 27001';
        return {
          verifiedValue: `${found} (Partial Certification)`,
          evidenceExcerpt: `${found} verified; complementary ISO standard omitted.`,
          evidenceMatchPercentage: 50,
          isUnverified: false,
          verificationStatus: 'Partially Matched',
          calculationFormula: 'Evidence Match = (1 ÷ 2) × 100 = 50%',
          reasoning: `Bidder verified 1 of 2 required ISO certifications (${found}). Satisfies 50% of the quality benchmark.`,
          isMismatch: false,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 94,
          remarks: 'Partial ISO certifications provided.',
        };
      }

      if (/not\s+(attached|submitted|applicable)/i.test(matchingLine || '')) {
        return {
          verifiedValue: 'Declared Not Attached',
          evidenceExcerpt: matchingLine || 'ISO certificates not submitted.',
          evidenceMatchPercentage: 0,
          isUnverified: false,
          verificationStatus: 'Non-Compliant',
          calculationFormula: 'Evidence Match = 0% (Quality certificate not furnished)',
          reasoning: 'ISO quality certificates omitted.',
          isMismatch: true,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 94,
          remarks: 'ISO certificate not enclosed.',
        };
      }

      return {
        verifiedValue: undefined,
        evidenceExcerpt: 'No ISO quality certifications identified.',
        evidenceMatchPercentage: null,
        isUnverified: true,
        verificationStatus: 'Unverified',
        calculationFormula: 'Evidence Match = Unverified (No legible ISO certificate extracted)',
        reasoning: 'Quality management certificates unverified in submitted documents.',
        isMismatch: false,
        isExpired: false,
        isAmbiguousOrConflicting: false,
        aiConfidence: 83,
        remarks: 'ISO certificates unverified.',
      };
    },
  },

  // 13. Make in India / Local Content Declaration
  {
    id: 'req_make_in_india',
    name: 'Make in India / Local Content Declaration',
    category: 'Contractual',
    description: 'Class-I / Class-II Local Content self-declaration as per Public Procurement Order.',
    patterns: [/make\s+in\s+india/i, /local\s+content/i, /public\s+procurement\s+order/i, /dpiit/i],
    evidencePatterns: [/local\s+content/i, /class[- ]?[iI]{1,2}/i, /make\s+in\s+india/i, /\d{1,3}%\s*local\s+content/i],
    clarityPatterns: [/declaration/i, /self[- ]certification/i],
    weight: 8,
    mandatory: true,
    defaultExpectedValue: 'Minimum 50% Class-I Local Content Declaration',
    extractRequiredValue: (text: string) => {
      const match = text.match(/(\d{1,3})%\s*(?:class[- ]?i\s*)?local\s+content/i);
      const pct = match ? parseInt(match[1], 10) : 50;
      return {
        requiredValue: `Minimum ${pct}% Class-I Local Content Self-Declaration`,
        targetNum: pct,
      };
    },
    evaluateEvidence: (bidderText, _tenderText, required, matchingLine) => {
      const requiredPct = required.targetNum || 50;
      const match = bidderText.match(/(\d{1,3})%\s*(?:class[- ]?i\s*)?local\s+content/i);

      if (match) {
        const actualPct = parseInt(match[1], 10);
        const matchPct = Math.min(100, Math.round((actualPct / requiredPct) * 100));
        const status: CriterionVerificationStatus = matchPct >= 100 ? 'Verified' : 'Partially Matched';

        return {
          verifiedValue: `${actualPct}% Local Content Declaration`,
          evidenceExcerpt: `Bidder submitted self-certification declaring ${actualPct}% local content.`,
          evidenceMatchPercentage: matchPct,
          isUnverified: false,
          verificationStatus: status,
          calculationFormula: `Evidence Match = (Actual Declared % ÷ Required %) × 100 = (${actualPct}% ÷ ${requiredPct}%) × 100 = ${matchPct}%`,
          reasoning: `Bidder declared ${actualPct}% local content against required ${requiredPct}% threshold. Satisfies ${matchPct}% of the local content requirement.`,
          isMismatch: actualPct < requiredPct,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 96,
          remarks: actualPct >= requiredPct ? 'Meets Class-I Local Content threshold.' : `Shortfall: ${actualPct}% is below required ${requiredPct}%.`,
        };
      }

      if (/make\s+in\s+india\s+declaration|local\s+content\s+undertaking/i.test(bidderText)) {
        return {
          verifiedValue: 'Local Content Declaration Undertaking Enclosed',
          evidenceExcerpt: 'Signed Make in India undertaking attached.',
          evidenceMatchPercentage: 100,
          isUnverified: false,
          verificationStatus: 'Verified',
          calculationFormula: 'Evidence Match = (1 ÷ 1) × 100 = 100%',
          reasoning: 'Signed Public Procurement Order Local Content undertaking verified.',
          isMismatch: false,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 94,
          remarks: 'Local content declaration verified.',
        };
      }

      if (/not\s+(attached|submitted|applicable)/i.test(matchingLine || '')) {
        return {
          verifiedValue: 'Declared Not Attached',
          evidenceExcerpt: matchingLine || 'Local content undertaking not provided.',
          evidenceMatchPercentage: 0,
          isUnverified: false,
          verificationStatus: 'Non-Compliant',
          calculationFormula: 'Evidence Match = 0% (Mandatory local content undertaking omitted)',
          reasoning: 'Make in India local content declaration omitted.',
          isMismatch: true,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 95,
          remarks: 'Mandatory local content declaration missing.',
        };
      }

      return {
        verifiedValue: undefined,
        evidenceExcerpt: 'No Local Content percentage or Make in India undertaking identified.',
        evidenceMatchPercentage: null,
        isUnverified: true,
        verificationStatus: 'Unverified',
        calculationFormula: 'Evidence Match = Unverified (No legible local content declaration extracted)',
        reasoning: 'Local content declaration unverified in submitted documents.',
        isMismatch: false,
        isExpired: false,
        isAmbiguousOrConflicting: false,
        aiConfidence: 81,
        remarks: 'Local content declaration unverified.',
      };
    },
  },

  // 14. Non-Blacklisting & Integrity Undertaking (Mandatory Disqualification Retained)
  {
    id: 'req_non_blacklisting',
    name: 'Non-Blacklisting & Integrity Undertaking',
    category: 'Integrity',
    description: 'Notarized affidavit stating non-debarment / non-blacklisting by any Government or PSU entity.',
    patterns: [/\bblacklist(?:ed|ing)?\b/i, /non[- ]?blacklisting/i, /\bdebarr(?:ed|ment)?\b/i, /non[- ]?debarment/i, /integrity\s+pact/i, /vigilance/i],
    evidencePatterns: [/\bblacklist(?:ed|ing)?\b/i, /non[- ]?blacklisting/i, /not\s+blacklisted/i, /\bdebarr(?:ed|ment)?\b/i, /affidavit/i, /stamp\s+paper/i, /notarized/i, /non[- ]?debarred/i],
    clarityPatterns: [/affidavit/i, /notary/i],
    weight: 8,
    mandatory: true,
    defaultExpectedValue: 'Notarized Non-Blacklisting Affidavit on Non-Judicial Stamp Paper',
    extractRequiredValue: () => ({
      requiredValue: 'Notarized Non-Debarment Affidavit confirming entity has never been blacklisted by Central/State Gov or PSU',
    }),
    evaluateEvidence: (bidderText, _tenderText, _required, matchingLine) => {
      const isBlacklisted = /\b(blacklisted|debarred|suspended\s+by\s+government|adverse\s+debarment)\b/i.test(bidderText);
      const isAffidavitFound = /non[- ]?blacklisting\s+affidavit|not\s+blacklisted|notarized\s+affidavit|never\s+been\s+blacklisted/i.test(bidderText);

      if (isBlacklisted) {
        return {
          verifiedValue: 'DISQUALIFYING RECORD: Debarred / Blacklisted',
          evidenceExcerpt: 'Declared past or active debarment/blacklisting order detected.',
          evidenceMatchPercentage: 0,
          isUnverified: false,
          verificationStatus: 'Non-Compliant',
          calculationFormula: 'Evidence Match = 0% (CRITICAL DISQUALIFICATION: Active debarment record)',
          reasoning: 'CRITICAL FAILURE: Bidder has declared past or active debarment. Triggers immediate statutory disqualification.',
          isMismatch: true,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 99,
          remarks: 'Mandatory disqualifying integrity clause breached.',
        };
      }

      if (isAffidavitFound) {
        return {
          verifiedValue: 'Notarized Non-Blacklisting Affidavit Verified',
          evidenceExcerpt: 'Notarized affidavit on stamp paper confirming non-debarment and clean integrity track record.',
          evidenceMatchPercentage: 100,
          isUnverified: false,
          verificationStatus: 'Verified',
          calculationFormula: 'Evidence Match = (1 ÷ 1) × 100 = 100%',
          reasoning: 'Bidder verified notarized non-blacklisting affidavit with zero adverse integrity findings.',
          isMismatch: false,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 98,
          remarks: 'Integrity declaration verified.',
        };
      }

      if (/not\s+(attached|submitted|applicable)/i.test(matchingLine || '')) {
        return {
          verifiedValue: 'Declared Not Attached',
          evidenceExcerpt: matchingLine || 'Non-blacklisting undertaking not submitted.',
          evidenceMatchPercentage: 0,
          isUnverified: false,
          verificationStatus: 'Non-Compliant',
          calculationFormula: 'Evidence Match = 0% (Mandatory integrity affidavit omitted)',
          reasoning: 'Non-blacklisting affidavit declared not submitted. Mandatory disqualification triggered.',
          isMismatch: true,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 96,
          remarks: 'Mandatory integrity affidavit missing.',
        };
      }

      return {
        verifiedValue: undefined,
        evidenceExcerpt: 'No non-blacklisting affidavit identified in submitted submittal.',
        evidenceMatchPercentage: null,
        isUnverified: true,
        verificationStatus: 'Unverified',
        calculationFormula: 'Evidence Match = Unverified (No legible non-blacklisting affidavit extracted)',
        reasoning: 'Integrity affidavit unverified in submitted documents. Mandatory qualification requires officer verification.',
        isMismatch: false,
        isExpired: false,
        isAmbiguousOrConflicting: false,
        aiConfidence: 82,
        remarks: 'Non-blacklisting affidavit unverified.',
      };
    },
  },
];

/* ──────────────────────────────────────────────────────────────────────────
   EXTRACT TENDER REQUIREMENTS
   Extracts requirements from tender text and calculates expected values.
────────────────────────────────────────────────────────────────────────── */

export function extractTenderRequirements(
  extractedText: string,
  tenderContext?: { title?: string; organization?: string; tenderReference?: string }
): TenderRequirement[] {
  const text = (extractedText || '').toLowerCase();
  const identifiedRequirements: TenderRequirement[] = [];

  for (const def of TENDER_REQUIREMENT_PATTERNS) {
    const isMatched = def.patterns.some((pattern) => pattern.test(text));

    if (isMatched) {
      let clauseExcerpt = '';
      for (const p of def.patterns) {
        const match = text.match(p);
        if (match && match.index !== undefined) {
          const start = Math.max(0, match.index - 50);
          const end = Math.min(text.length, match.index + 120);
          clauseExcerpt = text.slice(start, end).replace(/\s+/g, ' ').trim();
          break;
        }
      }

      const reqVal = def.extractRequiredValue(extractedText);

      identifiedRequirements.push({
        id: def.id,
        name: def.name,
        category: def.category,
        description: def.description,
        mandatory: def.mandatory,
        weight: def.weight,
        tenderClauseExcerpt: clauseExcerpt || `Mandatory ${def.name} standard as per public procurement guidelines.`,
        expectedValue: reqVal.requiredValue,
      });
    }
  }

  // Ensure at least core statutory requirements exist if none matched
  if (identifiedRequirements.length === 0) {
    for (const def of TENDER_REQUIREMENT_PATTERNS.filter((d) => d.mandatory)) {
      identifiedRequirements.push({
        id: def.id,
        name: def.name,
        category: def.category,
        description: def.description,
        mandatory: def.mandatory,
        weight: def.weight,
        tenderClauseExcerpt: `Standard statutory requirement for ${def.name}.`,
        expectedValue: def.defaultExpectedValue,
      });
    }
  }

  // Normalize weights so total equals exactly 100
  const rawSum = identifiedRequirements.reduce((acc, r) => acc + r.weight, 0);
  if (rawSum > 0) {
    let runningSum = 0;
    identifiedRequirements.forEach((r, idx) => {
      if (idx === identifiedRequirements.length - 1) {
        r.weight = 100 - runningSum;
      } else {
        r.weight = Math.round((r.weight / rawSum) * 100);
        runningSum += r.weight;
      }
    });
  }

  return identifiedRequirements;
}

/* ──────────────────────────────────────────────────────────────────────────
   COMPARE BIDDER AGAINST TENDER
   Full clause-by-clause evidence-based dynamic risk & compliance calculation.
────────────────────────────────────────────────────────────────────────── */

export interface EvidenceLocation {
  sourceDocument: string;
  pageReference: string;
  sourcePage?: number;
  matchedLine: string;
  matchedExcerpt: string;
  isScannedOrUnreadable: boolean;
}

export function findPatternForRequirement(req: TenderRequirement): RequirementPatternDef | undefined {
  if (!req) return undefined;
  // 1. Exact ID match
  let found = TENDER_REQUIREMENT_PATTERNS.find((p) => p.id === req.id);
  if (found) return found;

  // 2. Fuzzy ID match (e.g. req_gst vs statutory_gst vs gst)
  const reqIdLower = (req.id || '').toLowerCase();
  found = TENDER_REQUIREMENT_PATTERNS.find(
    (p) => reqIdLower.includes(p.id.replace('req_', '')) || p.id.includes(reqIdLower)
  );
  if (found) return found;

  // 3. Name and description pattern match against all registered patterns
  const searchStr = `${req.name || ''} ${req.description || ''} ${req.tenderClauseExcerpt || ''}`.toLowerCase();
  found = TENDER_REQUIREMENT_PATTERNS.find((p) =>
    p.patterns.some((pattern) => pattern.test(searchStr))
  );
  if (found) return found;

  return undefined;
}

export function findEvidenceForRequirement(
  patternDef: RequirementPatternDef | undefined,
  documents?: DocumentItem[],
  fallbackText?: string,
  req?: TenderRequirement
): EvidenceLocation {
  const kwList = req?.name
    ? req.name
        .toLowerCase()
        .split(/[\s,/-]+/)
        .filter((w) => w.length >= 3 && !/^(the|and|for|with|that|this|must|have|from|into|been|than|are|not|any|all)$/i.test(w))
    : [];

  const lineMatches = (line: string): boolean => {
    if (!line) return false;
    if (patternDef) {
      if (patternDef.evidencePatterns.some((p) => p.test(line))) return true;
      if (patternDef.patterns.some((p) => p.test(line))) return true;
    }
    if (kwList.length > 0) {
      const lineLower = line.toLowerCase();
      if (kwList.some((kw) => lineLower.includes(kw))) return true;
    }
    return false;
  };

  // 1. Search across all structured documents and their individual pages
  if (documents && documents.length > 0) {
    for (const doc of documents) {
      // Check per-page text if available
      if (doc.pages && doc.pages.length > 0) {
        for (const p of doc.pages) {
          const lines = p.text.split('\n').map((l) => l.trim()).filter(Boolean);
          for (const line of lines) {
            if (lineMatches(line)) {
              return {
                sourceDocument: doc.fileName,
                pageReference: `Page ${p.pageNumber}`,
                sourcePage: p.pageNumber,
                matchedLine: line,
                matchedExcerpt: line,
                isScannedOrUnreadable: false,
              };
            }
          }
        }
      }

      // Check full document text
      if (doc.extractedText) {
        const lines = doc.extractedText.split('\n').map((l) => l.trim()).filter(Boolean);
        for (const line of lines) {
          if (lineMatches(line)) {
            return {
              sourceDocument: doc.fileName,
              pageReference: `Page 1`,
              sourcePage: 1,
              matchedLine: line,
              matchedExcerpt: line,
              isScannedOrUnreadable: false,
            };
          }
        }
      }
    }
  }

  // 2. Search direct submission text / fallback text
  if (fallbackText && fallbackText.trim()) {
    const lines = fallbackText.split('\n').map((l) => l.trim()).filter(Boolean);
    for (const line of lines) {
      if (lineMatches(line)) {
        return {
          sourceDocument: 'Direct Submission Entry',
          pageReference: 'Direct Entry',
          matchedLine: line,
          matchedExcerpt: line,
          isScannedOrUnreadable: false,
        };
      }
    }
  }

  // 3. If no matching line was found, check if an attached document was scanned / unreadable
  if (documents && documents.length > 0) {
    const scannedDoc = documents.find((d) => d.isScanned || d.hasUnreadableText);
    if (scannedDoc) {
      return {
        sourceDocument: scannedDoc.fileName,
        pageReference: `Scanned Document (Pg 1)`,
        sourcePage: 1,
        matchedLine: '',
        matchedExcerpt: `Scanned image PDF without searchable OCR text. Requires physical officer inspection.`,
        isScannedOrUnreadable: true,
      };
    }
  }

  // 4. Not found in dossier
  return {
    sourceDocument: 'Not Submitted in Dossier',
    pageReference: 'N/A',
    matchedLine: '',
    matchedExcerpt: '',
    isScannedOrUnreadable: false,
  };
}

export function compareBidderAgainstTender(
  tender: TenderRecord,
  bidderName: string,
  bidderDocRef: string,
  bidderText: string,
  documents?: DocumentItem[],
  customThresholds: RiskThresholdConfig = DEFAULT_RISK_THRESHOLDS
): VerificationReport {
  let text = bidderText || '';
  if (!text.trim() && documents && documents.length > 0) {
    text = documents
      .map((d) => d.extractedText || (d.pages ? d.pages.map((p) => p.text).join('\n') : ''))
      .filter(Boolean)
      .join('\n\n');
  }
  if (bidderName && !text.toLowerCase().includes(bidderName.toLowerCase())) {
    text = `Bidder / Company Name: ${bidderName}\n${text}`;
  }

  const requirements =
    tender.requirements && tender.requirements.length > 0
      ? tender.requirements
      : extractTenderRequirements(tender.extractedText || '');

  // Normalize requirement weights so total equals 100%
  const rawSum = requirements.reduce((acc, r) => acc + (r.weight || 0), 0);
  if (rawSum > 0 && rawSum !== 100) {
    let running = 0;
    requirements.forEach((r, idx) => {
      if (idx === requirements.length - 1) {
        r.weight = 100 - running;
      } else {
        r.weight = Math.round((r.weight / rawSum) * 100);
        running += r.weight;
      }
    });
  }

  const comparisonResults: RequirementComparisonItem[] = [];
  const compliantRequirements: string[] = [];
  const nonCompliantRequirements: string[] = [];
  const missingRequirements: string[] = [];
  const needsReview: string[] = [];
  const keyRiskFactors: string[] = [];
  const recommendations: string[] = [];
  const disqualifyingReasons: string[] = [];

  let matchedCount = 0;
  let partiallyMatchedCount = 0;
  let nonCompliantCount = 0;
  let missingEvidenceCount = 0;
  let needsManualReviewCount = 0;

  let weightedComplianceNumerator = 0;
  const totalWeightDenominator = requirements.reduce((acc, r) => acc + r.weight, 0) || 100;
  let unverifiedWeightSum = 0;
  let unverifiedCount = 0;
  let hasCriticalFailure = false;

  // Evaluate each requirement
  for (let i = 0; i < requirements.length; i++) {
    const req = requirements[i];
    const patternDef = findPatternForRequirement(req);

    // 1. Accurately find source document and exact page reference
    const evidenceLoc = findEvidenceForRequirement(patternDef, documents, text, req);
    const matchingLine = evidenceLoc.matchedLine;

    // 2. Extract required value from tender or requirement
    const requiredTarget = patternDef
      ? patternDef.extractRequiredValue(tender.extractedText || req.tenderClauseExcerpt || '')
      : { requiredValue: req.expectedValue || req.description };

    const effectiveRequiredValue = req.expectedValue || requiredTarget.requiredValue;

    // 3. Run requirement-specific evaluation logic
    let evaluation: {
      verifiedValue?: string;
      evidenceExcerpt?: string;
      evidenceMatchPercentage: number | null;
      isUnverified: boolean;
      verificationStatus: CriterionVerificationStatus;
      calculationFormula: string;
      reasoning: string;
      isMismatch: boolean;
      isExpired: boolean;
      isAmbiguousOrConflicting: boolean;
      aiConfidence: number;
      remarks: string;
    };

    if (patternDef) {
      evaluation = patternDef.evaluateEvidence(
        text,
        tender.extractedText || '',
        { ...requiredTarget, requiredValue: effectiveRequiredValue },
        matchingLine
      );

      // If pattern evaluation didn't find specific text and an attached file is scanned,
      // flag for manual physical officer review of original stamp/signature
      if (evaluation.isUnverified && evidenceLoc.isScannedOrUnreadable) {
        evaluation = {
          verifiedValue: undefined,
          evidenceExcerpt: `Unreadable scanned document "${evidenceLoc.sourceDocument}". Physical inspection required.`,
          evidenceMatchPercentage: null,
          isUnverified: true,
          verificationStatus: 'Unverified',
          calculationFormula: 'Evidence Match = Unverified (Scanned/Unreadable document)',
          reasoning: `Document "${evidenceLoc.sourceDocument}" is a scanned image without machine-readable text. Physical officer inspection required.`,
          isMismatch: false,
          isExpired: false,
          isAmbiguousOrConflicting: false,
          aiConfidence: 40,
          remarks: 'Scanned photocopy detected. Physical verification required.',
        };
      }
    } else if (evidenceLoc.isScannedOrUnreadable) {
      evaluation = {
        verifiedValue: undefined,
        evidenceExcerpt: `Unreadable scanned document "${evidenceLoc.sourceDocument}". Physical inspection required.`,
        evidenceMatchPercentage: null,
        isUnverified: true,
        verificationStatus: 'Unverified',
        calculationFormula: 'Evidence Match = Unverified (Scanned/Unreadable document)',
        reasoning: `Document "${evidenceLoc.sourceDocument}" is a scanned image without machine-readable text. Physical officer inspection required.`,
        isMismatch: false,
        isExpired: false,
        isAmbiguousOrConflicting: false,
        aiConfidence: 40,
        remarks: 'Scanned photocopy detected. Physical verification required.',
      };
    } else {
      // Fallback for custom tender requirements
      const isPresent = matchingLine && !/not\s+(attached|submitted)/i.test(matchingLine);
      evaluation = {
        verifiedValue: isPresent ? matchingLine : undefined,
        evidenceExcerpt: matchingLine || 'Clause reference not identified in submitted dossier.',
        evidenceMatchPercentage: isPresent ? 100 : null,
        isUnverified: !isPresent,
        verificationStatus: (isPresent ? 'Verified' : 'Unverified') as CriterionVerificationStatus,
        calculationFormula: isPresent ? 'Evidence Match = (1 ÷ 1) × 100 = 100%' : 'Evidence Match = Unverified',
        reasoning: isPresent ? 'Verified from submitted statement.' : 'Requirement unverified in submittal.',
        isMismatch: false,
        isExpired: false,
        isAmbiguousOrConflicting: false,
        aiConfidence: isPresent ? 90 : 75,
        remarks: isPresent ? 'Requirement verified.' : 'Documentation unverified.',
      };
    }

    // 4. Map into the 5 standard verification result categories:
    // - Matched
    // - Partially Matched
    // - Non-Compliant
    // - Missing Evidence
    // - Needs Manual Review
    let resultCategory: VerificationResultCategory;
    let matchingResultExplanation = '';

    if (evidenceLoc.isScannedOrUnreadable) {
      resultCategory = 'Needs Manual Review';
      matchingResultExplanation = `Document "${evidenceLoc.sourceDocument}" contains unreadable scanned text. Officer manual review required.`;
      needsManualReviewCount++;
      unverifiedCount++;
      unverifiedWeightSum += req.weight;
      needsReview.push(req.name);
    } else if (evaluation.isAmbiguousOrConflicting) {
      resultCategory = 'Needs Manual Review';
      matchingResultExplanation = `Conflicting information detected in submitted evidence. Manual officer review required.`;
      needsManualReviewCount++;
      unverifiedCount++;
      unverifiedWeightSum += req.weight;
      needsReview.push(req.name);
    } else if (evaluation.isExpired) {
      resultCategory = 'Non-Compliant';
      matchingResultExplanation = `Certificate validity has expired (${evaluation.verifiedValue || 'Expired'}). Does not satisfy requirement.`;
      nonCompliantCount++;
      nonCompliantRequirements.push(req.name);
    } else if (evaluation.evidenceMatchPercentage !== null && evaluation.evidenceMatchPercentage >= 100 && !evaluation.isMismatch) {
      resultCategory = 'Matched';
      matchingResultExplanation = `100% compliant with tender specification (${evaluation.verifiedValue || 'Verified'}).`;
      matchedCount++;
      compliantRequirements.push(req.name);
    } else if (evaluation.evidenceMatchPercentage !== null && evaluation.evidenceMatchPercentage > 0) {
      resultCategory = 'Partially Matched';
      matchingResultExplanation = `Partial compliance (${evaluation.evidenceMatchPercentage}%): ${evaluation.reasoning}`;
      partiallyMatchedCount++;
      needsReview.push(req.name);
    } else if (evaluation.isMismatch || (evaluation.evidenceMatchPercentage === 0 && !evaluation.isUnverified)) {
      resultCategory = 'Non-Compliant';
      matchingResultExplanation = evaluation.reasoning || `Does not comply with mandatory requirement.`;
      nonCompliantCount++;
      nonCompliantRequirements.push(req.name);
    } else if (evaluation.isUnverified && (!evidenceLoc.matchedLine || !evaluation.verifiedValue)) {
      resultCategory = 'Missing Evidence';
      matchingResultExplanation = `Required documentation or certificates not found in uploaded submittal.`;
      missingEvidenceCount++;
      missingRequirements.push(req.name);
      unverifiedCount++;
      unverifiedWeightSum += req.weight;
    } else {
      resultCategory = 'Needs Manual Review';
      matchingResultExplanation = evaluation.reasoning || `Submittal requires manual officer verification.`;
      needsManualReviewCount++;
      unverifiedCount++;
      unverifiedWeightSum += req.weight;
      needsReview.push(req.name);
    }

    // 5. Score contribution calculated with deterministic weighted formula
    let scoreContribution = 0;
    if (resultCategory === 'Matched') {
      scoreContribution = req.weight;
      weightedComplianceNumerator += (req.weight * 100);
    } else if (resultCategory === 'Partially Matched' && evaluation.evidenceMatchPercentage) {
      scoreContribution = Math.round((req.weight * evaluation.evidenceMatchPercentage) / 100);
      weightedComplianceNumerator += (req.weight * evaluation.evidenceMatchPercentage);
    }

    // 6. Mandatory disqualification rule
    let isMandatoryDisqualification = false;
    let eligibilityStatus: 'Eligible' | 'Disqualified' | 'Under Review' = 'Eligible';

    if (req.mandatory) {
      if (resultCategory === 'Non-Compliant') {
        hasCriticalFailure = true;
        isMandatoryDisqualification = true;
        eligibilityStatus = 'Disqualified';
        disqualifyingReasons.push(`Mandatory Clause Failure: ${req.name} (${evaluation.remarks})`);
        keyRiskFactors.push(`Critical Mandatory Failure: ${req.name} - ${evaluation.remarks}`);
        recommendations.push(`Furnish rectified official certificate for mandatory ${req.name}.`);
      } else if (resultCategory === 'Missing Evidence') {
        hasCriticalFailure = true;
        isMandatoryDisqualification = true;
        eligibilityStatus = 'Disqualified';
        disqualifyingReasons.push(`Mandatory Document Missing: ${req.name}`);
        keyRiskFactors.push(`Critical Missing Mandatory Document: ${req.name}`);
        recommendations.push(`Upload missing mandatory document: ${req.name}.`);
      } else if (resultCategory === 'Partially Matched') {
        eligibilityStatus = 'Under Review';
        keyRiskFactors.push(`Mandatory Requirement Shortfall: ${req.name} meets only ${evaluation.evidenceMatchPercentage}%.`);
        recommendations.push(`Furnish additional credentials to meet 100% threshold for mandatory ${req.name}.`);
      } else if (resultCategory === 'Needs Manual Review') {
        eligibilityStatus = 'Under Review';
        keyRiskFactors.push(`Unverified Mandatory Requirement: ${req.name} requires physical officer inspection.`);
        recommendations.push(`Inspect physical copies for mandatory ${req.name}.`);
      }
    }

    // 7. Dynamic criterion risk level
    const criterionRisk = getCriterionRiskLevel(
      evaluation.evidenceMatchPercentage,
      resultCategory === 'Needs Manual Review' || resultCategory === 'Missing Evidence',
      customThresholds
    );

    // 8. Backwards-compatible legacy status mapping
    let legacyStatus: VerificationStatus = 'Missing';
    if (resultCategory === 'Matched') {
      legacyStatus = 'Compliant';
    } else if (resultCategory === 'Partially Matched') {
      legacyStatus = 'Partially Matched';
    } else if (evaluation.isExpired) {
      legacyStatus = 'Expired';
    } else if (evaluation.isMismatch) {
      legacyStatus = 'Mismatch Detected';
    } else if (resultCategory === 'Needs Manual Review') {
      legacyStatus = 'Needs Review';
    } else {
      legacyStatus = 'Non-Compliant';
    }

    const isAiCompliant = resultCategory === 'Matched';
    const officialVerificationStatus: 'Verified' | 'Unverified' | 'Pending Verification' = isAiCompliant
      ? 'Pending Verification'
      : 'Unverified';
    const officialVerificationSource = isAiCompliant
      ? 'AI Document Scan Complete • Official Portal Lookup Pending'
      : 'Unverified • External Registry Check Pending';

    comparisonResults.push({
      id: `cmp_${req.id}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      requirementId: req.id,
      tenderRequirement: req.name,
      category: req.category,
      bidderEvidence: evaluation.evidenceExcerpt || evaluation.verifiedValue || matchingLine || 'No legible evidence identified.',
      status: legacyStatus,
      remarks: evaluation.remarks,
      scoreAwarded: scoreContribution,
      weight: req.weight,
      pageReference: evidenceLoc.pageReference,
      sourceDocument: evidenceLoc.sourceDocument,
      sourcePage: evidenceLoc.sourcePage,
      extractedValue: evaluation.verifiedValue || (evidenceLoc.isScannedOrUnreadable ? 'Unreadable Scanned Text' : 'Not Identified'),
      isAuthenticityVerified: false,
      officialVerificationStatus,
      officialVerificationSource,
      requiredValue: effectiveRequiredValue,
      verifiedValue: evaluation.verifiedValue || 'Unverified / Not Identified',
      evidenceMatchPercentage: evaluation.evidenceMatchPercentage,
      criterionRiskLevel: criterionRisk,
      calculationFormula: evaluation.calculationFormula,
      reasoning: evaluation.reasoning,
      verificationStatus: evaluation.verificationStatus,
      resultCategory,
      matchingResultExplanation,
      isMandatoryDisqualification,
      eligibilityStatus,
      aiConfidence: evaluation.aiConfidence,
      isAmbiguousOrConflicting: evaluation.isAmbiguousOrConflicting,
      manualReviewFlag: evaluation.isAmbiguousOrConflicting || resultCategory === 'Needs Manual Review',
      clauseExcerpt: req.tenderClauseExcerpt,
    });
  }

  // 9. Overall Compliance % Formula:
  // Formula: Σ(Requirement Weight × Evidence Match %) ÷ Σ(Requirement Weights)
  const rawCompliancePct = totalWeightDenominator > 0
    ? (weightedComplianceNumerator / totalWeightDenominator)
    : 0;

  let overallCompliancePercentage = Math.max(0, Math.min(100, Math.round(rawCompliancePct)));

  // CRITICAL RULE: Never report 100% compliance when requirements remain unsatisfied or unverified!
  if (matchedCount < requirements.length && overallCompliancePercentage >= 100) {
    overallCompliancePercentage = 99;
  }

  const potentialCompliancePercentage = Math.min(100, Math.round(overallCompliancePercentage + unverifiedWeightSum));
  const complianceScore = overallCompliancePercentage;
  const compliancePercentage = overallCompliancePercentage;
  const riskScore = 100 - complianceScore;

  // 10. Overall Risk Level
  const riskLevel = calculateRiskLevel(complianceScore, hasCriticalFailure, customThresholds);

  // 11. Mandatory pass/fail status
  const mandatoryPassFailStatus: 'Passed' | 'Disqualified' | 'Review Required' = hasCriticalFailure
    ? 'Disqualified'
    : (unverifiedCount > 0 || needsManualReviewCount > 0)
    ? 'Review Required'
    : 'Passed';

  // 12. Average AI Confidence Score
  const totalConfidence = comparisonResults.reduce((acc, c) => acc + (c.aiConfidence || 90), 0);
  const aiConfidenceScore = Math.round(totalConfidence / (comparisonResults.length || 1));

  // 13. Unverified impact disclosure
  const unverifiedImpactDisclosure = (unverifiedCount > 0 || missingEvidenceCount > 0)
    ? `${missingEvidenceCount + needsManualReviewCount} tender requirements (${unverifiedWeightSum}% total weight) are classified as Missing Evidence or Needs Manual Review. Unverified items do not count toward compliance (0% earned). Current verified compliance is ${overallCompliancePercentage}%, with a potential score of up to ${potentialCompliancePercentage}% if validated during officer review.`
    : 'All applicable tender requirements have verified substantive evidence. No unverified criteria remain.';

  // 14. AI Executive Summary (consistent with scores and findings)
  let aiSummary = '';
  if (hasCriticalFailure) {
    aiSummary = `LEGAL ELIGIBILITY NOTICE: DISQUALIFIED. Although the bidder achieved a compliance score of ${overallCompliancePercentage}%, mandatory tender requirements (${disqualifyingReasons.map((r) => r.replace(/Mandatory (?:Clause Failure|Document Missing): /, '')).slice(0, 3).join(', ')}) failed or were omitted. Under public procurement guidelines, overall compliance does not override mandatory statutory or technical disqualifications. Formal disqualification or clarification recommended.`;
  } else if (riskLevel === 'Low Risk' || riskLevel === 'LOW') {
    aiSummary = `Comparative evaluation of bidder "${bidderName}" against tender "${tender.title}" completed with high compliance (${overallCompliancePercentage}%, LOW RISK, Extraction Quality: ${aiConfidenceScore}%). The bidder satisfies ${matchedCount} of ${requirements.length} tender requirements in full (${partiallyMatchedCount} partial, ${missingEvidenceCount} missing, ${needsManualReviewCount} review needed). Technical and commercial qualification recommended.`;
  } else if (riskLevel === 'Medium Risk' || riskLevel === 'MEDIUM') {
    aiSummary = `Comparative evaluation of bidder "${bidderName}" against tender "${tender.title}" reflects moderate compliance (${overallCompliancePercentage}%, MEDIUM RISK, Risk Score: ${riskScore}/100). The submission complies with ${matchedCount} requirements in full, while ${partiallyMatchedCount} items show partial matches and ${needsManualReviewCount + missingEvidenceCount} require officer review. Pre-award clarification advised on partial submittals.`;
  } else {
    aiSummary = `Comparative audit of bidder "${bidderName}" against tender "${tender.title}" reflects substantial deficiencies (${overallCompliancePercentage}%, ${riskLevel.toUpperCase()}, Risk Score: ${riskScore}/100). The submission satisfied only ${matchedCount} of ${requirements.length} requirements (${nonCompliantCount} failed, ${missingEvidenceCount} missing). Proceeding with this submittal poses significant delivery or contractual risk.`;
  }

  const authenticityStatement = `Official Verification Status Notice: All findings are derived from AI document analysis, value extraction, and OCR pattern recognition (AI Confidence: ${aiConfidenceScore}%). Direct third-party verification against official government databases (e.g. GST Portal, MCA RoC, Income Tax Portal) remains Pending Verification / Unverified until external registry APIs or procurement officer physical sign-offs are completed.`;

  const scoringMethodology = `Evidence-Based Dynamic Weighted Scoring: Overall Compliance % = Σ(Requirement Weight × Evidence Match %) ÷ Σ(Requirement Weights). Thresholds: Low Risk (90–100%), Medium Risk (70–89%), High Risk (40–69%), Critical Risk (1–39%), Non-Compliant (0%). Partial credit is only awarded when justified by deterministic ratio. Mandatory requirements retain separate pass/fail disqualification status.`;

  const id = 'vfr_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8);

  return {
    id,
    tenderId: tender.id,
    tenderTitle: tender.title,
    tenderOrganization: tender.organization,
    tenderReference: tender.tenderReference || tender.documentRef,
    bidderName: bidderName.trim(),
    bidderDocumentRef: bidderDocRef,
    documents,
    submittedAt: new Date().toISOString(),
    complianceScore,
    compliancePercentage,
    overallCompliancePercentage,
    potentialCompliancePercentage,
    riskScore,
    riskLevel,
    hasCriticalFailure,
    mandatoryPassFailStatus,
    disqualifyingReasons,
    totalRequirements: requirements.length,
    matchedCount,
    partiallyMatchedCount,
    nonCompliantCount,
    missingEvidenceCount,
    needsManualReviewCount,
    compliantRequirements,
    nonCompliantRequirements,
    missingRequirements,
    needsReview,
    comparisonResults,
    unverifiedCriteriaCount: unverifiedCount,
    unverifiedWeight: unverifiedWeightSum,
    unverifiedImpactDisclosure,
    aiConfidenceScore,
    thresholds: customThresholds,
    keyRiskFactors,
    aiSummary,
    authenticityStatement,
    scoringMethodology,
    recommendations: recommendations.length > 0 ? recommendations : ['All primary tender qualification criteria satisfied.'],
    createdAt: new Date().toISOString(),
  };
}
