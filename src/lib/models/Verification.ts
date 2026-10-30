import mongoose, { Schema, Document } from 'mongoose';
import { RequirementComparisonItem, VerificationFeedback, DocumentItem, OfficerDecision } from '@/types';

export interface IVerification extends Document {
  tenderId: string;
  applicationId?: string;
  userId: string;
  tenderTitle: string;
  tenderOrganization: string;
  tenderReference: string;
  bidderName: string;
  bidderDocumentRef: string;
  documents?: DocumentItem[];
  complianceScore: number;
  compliancePercentage: number;
  overallCompliancePercentage?: number;
  potentialCompliancePercentage?: number;
  riskScore: number;
  riskLevel: string;
  hasCriticalFailure?: boolean;
  mandatoryPassFailStatus?: 'Passed' | 'Disqualified' | 'Review Required';
  disqualifyingReasons?: string[];
  totalRequirements: number;
  compliantRequirements: string[];
  nonCompliantRequirements: string[];
  missingRequirements: string[];
  needsReview: string[];
  comparisonResults: RequirementComparisonItem[];
  unverifiedCriteriaCount?: number;
  unverifiedWeight?: number;
  unverifiedImpactDisclosure?: string;
  aiConfidenceScore?: number;
  thresholds?: any;
  keyRiskFactors: string[];
  aiSummary: string;
  authenticityStatement?: string;
  recommendations?: string[];
  scoringMethodology?: string;
  feedback?: VerificationFeedback;
  officerDecision?: OfficerDecision;
  isOutdated?: boolean;
  createdAt: Date;
}

const VerificationSchema = new Schema<IVerification>(
  {
    tenderId: { type: String, required: true, index: true },
    applicationId: { type: String, default: '', index: true },
    userId: { type: String, required: true, index: true },
    tenderTitle: { type: String, required: true },
    tenderOrganization: { type: String, required: true },
    tenderReference: { type: String, default: '' },
    bidderName: { type: String, required: true },
    bidderDocumentRef: { type: String, default: '' },
    documents: [
      {
        fileName: { type: String, required: true },
        fileReference: { type: String, default: '' },
        extractedText: { type: String, default: '' },
        status: { type: String, enum: ['Waiting', 'Processing', 'Processed', 'Failed'], default: 'Processed' },
        fileSize: { type: Number, default: 0 },
        pageCount: { type: Number, default: 1 },
        pages: [
          {
            pageNumber: { type: Number, default: 1 },
            text: { type: String, default: '' },
            hasTables: { type: Boolean, default: false },
          },
        ],
        isScanned: { type: Boolean, default: false },
        hasUnreadableText: { type: Boolean, default: false },
      },
    ],
    complianceScore: { type: Number, required: true, min: 0, max: 100 },
    compliancePercentage: { type: Number, required: true, min: 0, max: 100 },
    overallCompliancePercentage: { type: Number, default: 0 },
    potentialCompliancePercentage: { type: Number, default: 0 },
    riskScore: { type: Number, required: true, min: 0, max: 100 },
    riskLevel: { type: String, required: true },
    hasCriticalFailure: { type: Boolean, default: false },
    mandatoryPassFailStatus: { type: String, enum: ['Passed', 'Disqualified', 'Review Required'], default: 'Passed' },
    disqualifyingReasons: [String],
    totalRequirements: { type: Number, default: 0 },
    compliantRequirements: [String],
    nonCompliantRequirements: [String],
    missingRequirements: [String],
    needsReview: [String],
    unverifiedCriteriaCount: { type: Number, default: 0 },
    unverifiedWeight: { type: Number, default: 0 },
    unverifiedImpactDisclosure: { type: String, default: '' },
    aiConfidenceScore: { type: Number, default: 95 },
    thresholds: Schema.Types.Mixed,
    comparisonResults: [
      {
        id: String,
        requirementId: String,
        tenderRequirement: String,
        category: String,
        bidderEvidence: String,
        status: String,
        remarks: String,
        scoreAwarded: Number,
        weight: Number,
        pageReference: String,
        sourceDocument: String,
        extractedValue: String,
        isAuthenticityVerified: Boolean,
        officialVerificationStatus: String,
        officialVerificationSource: String,
        requiredValue: String,
        verifiedValue: String,
        evidenceMatchPercentage: Schema.Types.Mixed,
        criterionRiskLevel: String,
        calculationFormula: String,
        reasoning: String,
        verificationStatus: String,
        isMandatoryDisqualification: Boolean,
        eligibilityStatus: String,
        aiConfidence: Number,
        isAmbiguousOrConflicting: Boolean,
        manualReviewFlag: Boolean,
        clauseExcerpt: String,
      },
    ],
    keyRiskFactors: [String],
    aiSummary: { type: String, required: true },
    authenticityStatement: { type: String, default: '' },
    recommendations: [String],
    scoringMethodology: { type: String, default: '' },
    feedback: {
      rating: { type: String, enum: ['helpful', 'not_helpful'] },
      comment: String,
      submittedAt: String,
    },
    officerDecision: {
      status: { type: String, enum: ['Pending', 'Approved', 'Rejected', 'Needs Clarification'] },
      remarks: String,
      officerId: String,
      officerName: String,
      decidedAt: String,
    },
    isOutdated: { type: Boolean, default: false },
  },
  { timestamps: true, strict: false }
);

export default mongoose.models.Verification ||
  mongoose.model<IVerification>('Verification', VerificationSchema);
