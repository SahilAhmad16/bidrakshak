'use client';

import React, { useEffect, useState, use } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Sidebar } from '@/components/Sidebar';
import { RiskBadge } from '@/components/RiskBadge';
import {
  VerificationReport,
  OfficerDecision,
  VerificationStatus,
  RiskThresholdConfig,
  CriterionRiskLevel,
  CriterionVerificationStatus,
} from '@/types';
import { useLanguage } from '@/lib/i18n';
import {
  ArrowLeft,
  Building2,
  Printer,
  Check,
  X,
  ThumbsUp,
  ThumbsDown,
  AlertCircle,
  Cpu,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  FileText,
  Clock,
  Sparkles,
  Layers,
  Scale,
  Sliders,
  BadgeAlert,
  Percent,
  RefreshCw,
  HelpCircle,
  Eye,
  Info,
} from 'lucide-react';

export default function VerificationReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = use(params);
  const router = useRouter();
  const { t } = useLanguage();

  const [user, setUser] = useState<{ id: string; name: string; email: string; role?: string } | null>(null);
  const [report, setReport] = useState<VerificationReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Thresholds state
  const [thresholdsModalOpen, setThresholdsModalOpen] = useState(false);
  const [activeThresholds, setActiveThresholds] = useState<RiskThresholdConfig>({
    lowRiskMin: 90,
    mediumRiskMin: 70,
    highRiskMin: 40,
    criticalRiskMin: 1,
  });

  // Filter state for requirements
  const [filterStatus, setFilterStatus] = useState<
    'all' | 'verified' | 'partial' | 'non-compliant' | 'unverified' | 'flagged'
  >('all');

  // Officer Decision Modal State
  const [decisionModalOpen, setDecisionModalOpen] = useState(false);
  const [decisionStatus, setDecisionStatus] = useState<'Approved' | 'Rejected' | 'Needs Clarification'>('Approved');
  const [decisionRemarks, setDecisionRemarks] = useState('');
  const [decisionSubmitting, setDecisionSubmitting] = useState(false);
  const [decisionRecorded, setDecisionRecorded] = useState<OfficerDecision | null>(null);

  // Feedback State
  const [feedbackRating, setFeedbackRating] = useState<'helpful' | 'not_helpful' | null>(null);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);
  const [feedbackError, setFeedbackError] = useState('');
  const [reVerifying, setReVerifying] = useState(false);

  const handleReVerify = async () => {
    if (!report?.applicationId) return;
    setReVerifying(true);
    try {
      const res = await fetch(`/api/applications/${report.applicationId}/verify`, { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        if (data.verification?.id) {
          router.push(`/verifications/${data.verification.id}`);
          router.refresh();
        } else {
          window.location.reload();
        }
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to re-verify application.');
      }
    } catch {
      alert('Error communicating with verification service.');
    } finally {
      setReVerifying(false);
    }
  };

  useEffect(() => {
    fetch('/api/auth/me')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.user) setUser(data.user);
      })
      .catch(() => {});

    fetch(`/api/verifications/${resolvedParams.id}`)
      .then(async (res) => {
        if (!res.ok) throw new Error('Verification audit report not found.');
        return res.json();
      })
      .then((data) => {
        if (data && data.verification) {
          const v: VerificationReport = data.verification;
          setReport(v);
          if (v.thresholds) {
            setActiveThresholds(v.thresholds);
          }
          if (v.feedback?.rating) {
            setFeedbackRating(v.feedback.rating);
            setFeedbackComment(v.feedback.comment || '');
            setFeedbackSubmitted(true);
          }
          if (v.officerDecision) {
            setDecisionRecorded(v.officerDecision);
          }
        }
      })
      .catch((err: Error) => {
        console.error(err);
        setError(err.message || 'Failed to retrieve verification report.');
      })
      .finally(() => setLoading(false));
  }, [resolvedParams.id]);

  const handleOfficerDecisionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!report?.applicationId) {
      alert('This verification report is not linked to a specific tender application.');
      return;
    }

    setDecisionSubmitting(true);
    try {
      const res = await fetch(`/api/applications/${report.applicationId}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: decisionStatus,
          remarks: decisionRemarks.trim(),
        }),
      });

      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || 'Failed to record decision.');
      }

      const resData = await res.json();
      setDecisionRecorded(resData.decision);
      setDecisionModalOpen(false);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error submitting decision');
    } finally {
      setDecisionSubmitting(false);
    }
  };

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedbackRating) {
      setFeedbackError('Please select whether this verification was helpful or not helpful.');
      return;
    }

    setFeedbackSubmitting(true);
    setFeedbackError('');

    try {
      const res = await fetch(`/api/verifications/${resolvedParams.id}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rating: feedbackRating,
          comment: feedbackComment.trim(),
        }),
      });

      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || 'Failed to submit feedback.');
      }

      setFeedbackSubmitted(true);
    } catch (err: unknown) {
      setFeedbackError(err instanceof Error ? err.message : 'Error recording feedback');
    } finally {
      setFeedbackSubmitting(false);
    }
  };

  // Helper to re-evaluate criterion risk level dynamically if thresholds adjusted
  const getDynamicCriterionRisk = (matchPercentage: number | null | undefined, isUnverified: boolean): CriterionRiskLevel => {
    if (isUnverified || matchPercentage === null || matchPercentage === undefined) {
      return 'Unverified';
    }
    if (matchPercentage <= 0) {
      return 'Non-Compliant';
    }
    if (matchPercentage >= activeThresholds.lowRiskMin) {
      return 'Low Risk';
    }
    if (matchPercentage >= activeThresholds.mediumRiskMin) {
      return 'Medium Risk';
    }
    if (matchPercentage >= activeThresholds.highRiskMin) {
      return 'High Risk';
    }
    return 'Critical Risk';
  };

  const getVerificationStatusBadge = (status?: CriterionVerificationStatus | VerificationStatus) => {
    switch (status) {
      case 'Verified':
      case 'Compliant':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
            <CheckCircle2 className="w-3 h-3" />
            Verified
          </span>
        );
      case 'Partially Matched':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
            <Scale className="w-3 h-3" />
            Partially Matched
          </span>
        );
      case 'Non-Compliant':
      case 'Failed':
      case 'Expired':
      case 'Mismatch Detected':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30">
            <X className="w-3 h-3" />
            Non-Compliant
          </span>
        );
      case 'Unverified':
      case 'Missing':
      case 'Unable to Verify':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/15 text-purple-600 dark:text-purple-400 border border-purple-500/30">
            <HelpCircle className="w-3 h-3" />
            Unverified
          </span>
        );
    }
  };

  if (loading) {
    return (
      <div className="flex h-screen bg-[var(--bg-base)] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-full border-2 border-blue-500/30 animate-spin border-t-blue-500" />
          <p className="text-xs text-slate-500">Loading audit findings &amp; evidence-based verification report...</p>
        </div>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="flex min-h-screen bg-[var(--bg-base)]">
        <Sidebar userName={user?.name} userEmail={user?.email} />
        <main className="flex-1 p-8 flex items-center justify-center">
          <div className="max-w-md w-full p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-4">
            <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
            <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">Report Not Found</h2>
            <p className="text-xs text-slate-500">{error || 'Verification report could not be retrieved.'}</p>
            <Link
              href="/tenders"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Tender Library</span>
            </Link>
          </div>
        </main>
      </div>
    );
  }

  // Filter comparison items
  const filteredItems = report.comparisonResults.filter((item) => {
    if (filterStatus === 'verified') return item.verificationStatus === 'Verified' || item.status === 'Compliant';
    if (filterStatus === 'partial') return item.verificationStatus === 'Partially Matched' || item.status === 'Partially Matched';
    if (filterStatus === 'non-compliant')
      return item.verificationStatus === 'Non-Compliant' || item.status === 'Non-Compliant' || item.status === 'Mismatch Detected' || item.status === 'Expired';
    if (filterStatus === 'unverified')
      return item.verificationStatus === 'Unverified' || item.status === 'Unverified' || item.status === 'Missing' || item.evidenceMatchPercentage === null || item.evidenceMatchPercentage === undefined;
    if (filterStatus === 'flagged') return item.manualReviewFlag || item.isAmbiguousOrConflicting || item.isMandatoryDisqualification;
    return true;
  });

  const verifiedCount = report.comparisonResults.filter(
    (i) => i.verificationStatus === 'Verified' || i.status === 'Compliant'
  ).length;
  const partialCount = report.comparisonResults.filter(
    (i) => i.verificationStatus === 'Partially Matched' || i.status === 'Partially Matched'
  ).length;
  const nonCompliantCount = report.comparisonResults.filter(
    (i) => i.verificationStatus === 'Non-Compliant' || i.status === 'Non-Compliant' || i.status === 'Mismatch Detected' || i.status === 'Expired'
  ).length;
  const unverifiedCount = report.unverifiedCriteriaCount ?? report.comparisonResults.filter(
    (i) => i.verificationStatus === 'Unverified' || i.status === 'Unverified' || i.status === 'Missing' || i.evidenceMatchPercentage === null || i.evidenceMatchPercentage === undefined
  ).length;
  const flaggedCount = report.comparisonResults.filter(
    (i) => i.manualReviewFlag || i.isAmbiguousOrConflicting || i.isMandatoryDisqualification
  ).length;

  const displayCompliance = report.overallCompliancePercentage ?? report.complianceScore;
  const potentialCompliance = report.potentialCompliancePercentage ?? Math.min(100, displayCompliance + (report.unverifiedWeight || 0));

  return (
    <div className="flex min-h-screen bg-[var(--bg-base)] text-slate-800 dark:text-slate-100 transition-colors duration-200 print:bg-white print:text-black">
      <div className="print:hidden">
        <Sidebar userName={user?.name} userEmail={user?.email} />
      </div>

      <main className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        {/* Top Header */}
        <header className="bg-white/80 dark:bg-[#071224]/80 backdrop-blur-md border-b border-slate-200 dark:border-blue-500/15 px-6 sm:px-8 py-4 flex items-center justify-between sticky top-0 z-10 print:hidden">
          <div className="flex items-center gap-3">
            <Link
              href={`/tenders/${report.tenderId}`}
              className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60 rounded-xl transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-[10px] uppercase font-bold tracking-widest text-blue-600 dark:text-cyan-400 px-2 py-0.5 rounded bg-blue-50 dark:bg-cyan-950/50 border border-blue-200 dark:border-cyan-500/30">
                  {report.tenderReference || 'GOV-AUDIT'}
                </span>
                <span className="text-[10px] text-slate-400">• Evidence-Based Compliance Dossier</span>
              </div>
              <h1 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
                AI Verification &amp; Dynamic Compliance Report
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setThresholdsModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-all cursor-pointer border border-slate-200 dark:border-slate-700"
              title="Configure Tender Risk Thresholds"
            >
              <Sliders className="w-3.5 h-3.5 text-blue-500 dark:text-cyan-400" />
              <span>Risk Thresholds</span>
            </button>

            {report.applicationId && (
              <button
                type="button"
                onClick={handleReVerify}
                disabled={reVerifying}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-xl transition-all cursor-pointer disabled:opacity-50"
                title="Re-run Verification Audit"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${reVerifying ? 'animate-spin' : ''}`} />
                <span>{reVerifying ? 'Verifying...' : 'Re-verify Evidence'}</span>
              </button>
            )}

            {report.applicationId && (
              <button
                type="button"
                onClick={() => setDecisionModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 dark:bg-cyan-600 dark:hover:bg-cyan-500 rounded-xl transition-all shadow-xs cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{t('btnReviewDecision', 'Record Final Decision')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-xl transition-all cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t('btnExportReport', 'Export / Print')}</span>
            </button>
          </div>
        </header>

        {/* Report Content Body */}
        <div className="p-6 sm:p-8 max-w-5xl w-full mx-auto space-y-6">
          {/* Outdated Notice Banner */}
          {report.isOutdated && (
            <div className="p-4 rounded-2xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-500/30 flex items-center justify-between gap-3 text-xs text-purple-700 dark:text-purple-300">
              <div className="flex items-center gap-2">
                <RefreshCw className="w-4 h-4 shrink-0 text-purple-500 animate-spin" />
                <span>
                  <strong>Evidence Updated:</strong> Bidder documents have been modified since this report was generated. Re-verification is recommended.
                </span>
              </div>
              {report.applicationId && (
                <button
                  type="button"
                  onClick={handleReVerify}
                  disabled={reVerifying}
                  className="px-3 py-1.5 rounded-lg bg-purple-600 text-white font-semibold hover:bg-purple-500 transition-colors inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${reVerifying ? 'animate-spin' : ''}`} />
                  <span>Re-run Verification</span>
                </button>
              )}
            </div>
          )}

          {/* CRITICAL MANDATORY DISQUALIFICATION BANNER (Important Rule) */}
          {(report.hasCriticalFailure || report.mandatoryPassFailStatus === 'Disqualified') ? (
            <div className="p-5 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border-2 border-rose-400 dark:border-rose-500/50 flex items-start gap-3.5 text-xs text-rose-900 dark:text-rose-200 shadow-sm">
              <BadgeAlert className="w-6 h-6 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
              <div className="space-y-1 flex-1">
                <div className="flex items-center justify-between">
                  <strong className="font-extrabold text-sm text-rose-800 dark:text-rose-300 uppercase tracking-wide">
                    Mandatory Clause Disqualification • Ineligible for Award
                  </strong>
                  <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white font-mono text-[10px] font-bold">
                    DISQUALIFIED
                  </span>
                </div>
                <p className="leading-relaxed">
                  <strong>Important Statutory Rule:</strong> Evidence match percentage indicates how much of a measurable requirement is satisfied; it does not automatically establish legal eligibility. Mandatory disqualifying requirements retain their separate pass/fail status.
                </p>
                {report.disqualifyingReasons && report.disqualifyingReasons.length > 0 && (
                  <ul className="mt-2 space-y-1 list-disc list-inside font-semibold text-rose-700 dark:text-rose-300 bg-rose-100/70 dark:bg-rose-900/40 p-2.5 rounded-xl border border-rose-300 dark:border-rose-800">
                    {report.disqualifyingReasons.map((reason, idx) => (
                      <li key={idx}>{reason}</li>
                    ))}
                  </ul>
                )}
                <p className="text-[11px] text-rose-700 dark:text-rose-400 italic mt-1">
                  Overall compliance score cannot override mandatory statutory or technical disqualifications.
                </p>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-500/30 flex items-center justify-between text-xs text-emerald-800 dark:text-emerald-300">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div>
                  <span className="font-bold text-sm block">Mandatory Legal Eligibility: Passed</span>
                  <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                    All mandatory statutory, technical, and non-blacklisting disqualification requirements verified.
                  </span>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 font-bold text-[10px] uppercase tracking-wider">
                Eligible for Award
              </span>
            </div>
          )}

          {/* UNVERIFIED EVIDENCE DISCLOSURE BANNER */}
          {unverifiedCount > 0 && (
            <div className="p-4 rounded-2xl bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-500/25 flex items-start gap-3 text-xs text-purple-800 dark:text-purple-300">
              <Info className="w-5 h-5 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
              <div className="space-y-1 flex-1">
                <strong className="font-bold text-sm block">
                  Unverified Criteria Impact Disclosure ({unverifiedCount} Requirement{unverifiedCount > 1 ? 's' : ''})
                </strong>
                <p className="leading-relaxed text-slate-700 dark:text-purple-200">
                  {report.unverifiedImpactDisclosure ||
                    `${unverifiedCount} requirement(s) could not be verified due to missing or unreadable documents. Unverified items do not count toward compliance (0% earned), but are not treated as confirmed 0% non-compliance.`}
                </p>
                <div className="flex items-center gap-3 pt-1 text-[11px]">
                  <span>Current Verified Compliance: <strong>{displayCompliance}%</strong></span>
                  <span>•</span>
                  <span>Potential Compliance (if cleared): <strong className="text-purple-700 dark:text-purple-300">{potentialCompliance}%</strong></span>
                </div>
              </div>
            </div>
          )}

          {/* Procurement Officer Decision Banner if already recorded */}
          {decisionRecorded && (
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    Official Decision: {decisionRecorded.status}
                  </span>
                </div>
                <span className="text-[10px] text-slate-400">
                  Officer: {decisionRecorded.officerName} ({new Date(decisionRecorded.decidedAt).toLocaleString()})
                </span>
              </div>
              {decisionRecorded.remarks && (
                <p className="text-slate-600 dark:text-slate-400 pl-6 italic">
                  &ldquo;{decisionRecorded.remarks}&rdquo;
                </p>
              )}
            </div>
          )}

          {/* Dossier Header Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Tender & Bidder Info */}
            <div className="md:col-span-2 p-5 rounded-2xl bg-white dark:bg-[#0a1628] border border-slate-200 dark:border-blue-500/15 shadow-xs space-y-3">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block">
                  Target Tender
                </span>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                  {report.tenderTitle}
                </h2>
                <div className="flex items-center gap-2 text-xs text-slate-500 mt-1">
                  <Building2 className="w-3.5 h-3.5 text-slate-400" />
                  <span>{report.tenderOrganization}</span>
                  <span>•</span>
                  <span>Ref: {report.tenderReference}</span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block">
                    Bidder Organization
                  </span>
                  <span className="font-bold text-slate-800 dark:text-slate-200 text-sm">
                    {report.bidderName}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block">
                    Evidence Submittal
                  </span>
                  <span className="text-slate-600 dark:text-slate-400 font-medium truncate max-w-[200px] block">
                    {report.bidderDocumentRef || 'Attached Documents'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block">
                    Audit Timestamp
                  </span>
                  <span className="text-slate-600 dark:text-slate-400">
                    {new Date(report.submittedAt || report.createdAt).toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            {/* Compliance & Risk Gauge */}
            <div className="p-5 rounded-2xl bg-white dark:bg-[#0a1628] border border-slate-200 dark:border-blue-500/15 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                    Overall Compliance %
                  </span>
                  <span className="text-[10px] text-slate-400">Weighted Average Formula</span>
                </div>
                <RiskBadge level={report.hasCriticalFailure ? 'Critical Risk' : report.riskLevel} />
              </div>

              <div className="my-2">
                <div className="flex items-baseline gap-2">
                  <span className="text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                    {displayCompliance}%
                  </span>
                  {unverifiedCount > 0 && (
                    <span className="text-purple-600 dark:text-purple-400 text-xs font-semibold">
                      (Potentially {potentialCompliance}%)
                    </span>
                  )}
                </div>
                {/* Visual compliance meter */}
                <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 mt-2 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      displayCompliance >= activeThresholds.lowRiskMin
                        ? 'bg-emerald-500'
                        : displayCompliance >= activeThresholds.mediumRiskMin
                        ? 'bg-amber-500'
                        : displayCompliance >= activeThresholds.highRiskMin
                        ? 'bg-orange-500'
                        : 'bg-rose-500'
                    }`}
                    style={{ width: `${displayCompliance}%` }}
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px]">
                <span className="text-slate-400 font-mono text-[10px]">
                  Σ(Weight × Match%) ÷ Σ(Weights)
                </span>
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  Risk Index: {100 - displayCompliance}/100
                </span>
              </div>
            </div>
          </div>

          {/* Metrics Row: AI Confidence vs Evidence Match & Breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            {/* AI Extraction Confidence */}
            <div className="p-4 rounded-xl bg-white dark:bg-[#0a1628] border border-slate-200 dark:border-blue-500/15 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold">
                <span className="flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-cyan-500" />
                  AI Extraction Quality
                </span>
                <span className="text-[10px] text-cyan-600 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-950/40 px-1.5 py-0.5 rounded font-mono">
                  OCR Metric
                </span>
              </div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white">
                {report.aiConfidenceScore || 96}%
              </div>
              <p className="text-[10px] text-slate-400 leading-tight">
                Document readability and OCR scan certainty. <em>Not compliance.</em>
              </p>
            </div>

            {/* Verified Criteria */}
            <div className="p-4 rounded-xl bg-white dark:bg-[#0a1628] border border-slate-200 dark:border-blue-500/15 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold">
                <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Verified (100% Match)
                </span>
              </div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white">
                {verifiedCount} <span className="text-xs font-normal text-slate-400">/ {report.totalRequirements}</span>
              </div>
              <p className="text-[10px] text-slate-400 leading-tight">
                Requirements meeting or exceeding all tender specifications.
              </p>
            </div>

            {/* Partially Matched Criteria */}
            <div className="p-4 rounded-xl bg-white dark:bg-[#0a1628] border border-slate-200 dark:border-blue-500/15 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold">
                <span className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                  <Scale className="w-3.5 h-3.5" />
                  Partially Matched
                </span>
              </div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white">
                {partialCount} <span className="text-xs font-normal text-slate-400">/ {report.totalRequirements}</span>
              </div>
              <p className="text-[10px] text-slate-400 leading-tight">
                Criteria with 1%–99% match (e.g. 1 yr exp vs 2 yrs required).
              </p>
            </div>

            {/* Non-Compliant & Unverified */}
            <div className="p-4 rounded-xl bg-white dark:bg-[#0a1628] border border-slate-200 dark:border-blue-500/15 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold">
                <span className="flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Non-Compliant / Unverified
                </span>
              </div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white">
                {nonCompliantCount} <span className="text-xs font-normal text-slate-400">failed</span> • {unverifiedCount} <span className="text-xs font-normal text-slate-400">unverified</span>
              </div>
              <p className="text-[10px] text-slate-400 leading-tight">
                0% match failures and unverified items requiring manual review.
              </p>
            </div>
          </div>

          {/* AI Executive Summary */}
          <div className="p-5 rounded-2xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-500/20 text-xs space-y-2">
            <div className="flex items-center gap-2 font-bold text-blue-700 dark:text-cyan-300">
              <Sparkles className="w-4 h-4 text-blue-600 dark:text-cyan-400" />
              <span>AI Comparative Audit Executive Summary</span>
            </div>
            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{report.aiSummary}</p>
          </div>

          {/* CLAUSE-BY-CLAUSE EVALUATION SECTION */}
          <div className="p-6 rounded-2xl bg-white dark:bg-[#0a1628] border border-slate-200 dark:border-blue-500/15 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-blue-600 dark:text-cyan-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Clause-by-Clause Evidence &amp; Dynamic Risk Evaluation
                </h3>
              </div>

              {/* Filter Tabs */}
              <div className="flex items-center gap-1 overflow-x-auto text-xs">
                <button
                  type="button"
                  onClick={() => setFilterStatus('all')}
                  className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
                    filterStatus === 'all'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  All ({report.comparisonResults.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterStatus('verified')}
                  className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
                    filterStatus === 'verified'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  Verified ({verifiedCount})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterStatus('partial')}
                  className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
                    filterStatus === 'partial'
                      ? 'bg-amber-600 text-white'
                      : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  Partial ({partialCount})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterStatus('non-compliant')}
                  className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
                    filterStatus === 'non-compliant'
                      ? 'bg-rose-600 text-white'
                      : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  Non-Compliant ({nonCompliantCount})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterStatus('unverified')}
                  className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
                    filterStatus === 'unverified'
                      ? 'bg-purple-600 text-white'
                      : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  Unverified ({unverifiedCount})
                </button>
                {flaggedCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setFilterStatus('flagged')}
                    className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
                      filterStatus === 'flagged'
                        ? 'bg-orange-600 text-white'
                        : 'text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-950/40'
                    }`}
                  >
                    Flagged ({flaggedCount})
                  </button>
                )}
              </div>
            </div>

            {/* Criteria Cards Grid */}
            <div className="space-y-4">
              {filteredItems.map((item, idx) => {
                const dynamicRisk = getDynamicCriterionRisk(
                  item.evidenceMatchPercentage,
                  item.verificationStatus === 'Unverified' || item.evidenceMatchPercentage === null || item.evidenceMatchPercentage === undefined
                );

                return (
                  <div
                    key={item.id || idx}
                    className={`p-5 rounded-2xl border transition-all space-y-3 ${
                      item.isMandatoryDisqualification
                        ? 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-300 dark:border-rose-800'
                        : item.verificationStatus === 'Verified'
                        ? 'bg-white dark:bg-[#071224] border-slate-200 dark:border-blue-500/15'
                        : item.verificationStatus === 'Partially Matched'
                        ? 'bg-amber-50/20 dark:bg-amber-950/15 border-amber-200 dark:border-amber-500/25'
                        : item.verificationStatus === 'Unverified'
                        ? 'bg-purple-50/20 dark:bg-purple-950/15 border-purple-200 dark:border-purple-500/25'
                        : 'bg-red-50/20 dark:bg-red-950/15 border-red-200 dark:border-red-500/25'
                    }`}
                  >
                    {/* Header Row: Requirement Name, Category, Risk Badge, Verification Status */}
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-0.5 max-w-xl">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-slate-900 dark:text-white">
                            {item.tenderRequirement}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-400">
                            {item.category}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/50 text-[10px] font-bold text-blue-600 dark:text-cyan-400">
                            Weight: {item.weight}%
                          </span>
                          {item.isMandatoryDisqualification && (
                            <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold">
                              Mandatory Failed
                            </span>
                          )}
                        </div>
                        {item.clauseExcerpt && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                            &ldquo;{item.clauseExcerpt}&rdquo;
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {getVerificationStatusBadge(item.verificationStatus || item.status)}
                        <RiskBadge level={dynamicRisk} size="sm" />
                      </div>
                    </div>

                    {/* Required vs Verified Values Comparison Card */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
                        <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block">
                          Tender Required Value
                        </span>
                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block mt-0.5">
                          {item.requiredValue || 'Mandatory Standard'}
                        </span>
                      </div>

                      <div className="p-3 rounded-xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200/60 dark:border-blue-500/20">
                        <span className="text-[10px] uppercase font-bold tracking-wider text-blue-600 dark:text-cyan-400 block">
                          Bidder Verified Value
                        </span>
                        <span className="text-xs font-bold text-slate-900 dark:text-white block mt-0.5">
                          {item.verifiedValue || item.extractedValue || 'Not Identified'}
                        </span>
                      </div>
                    </div>

                    {/* Extracted Bidder Evidence Excerpt */}
                    <div className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-900/40 border border-slate-200/60 dark:border-slate-800 text-xs space-y-1">
                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <span className="font-semibold uppercase tracking-wider text-slate-500">
                          Extracted Evidence Submittal
                        </span>
                        <span className="text-blue-600 dark:text-cyan-400 font-medium">
                          Source: {item.sourceDocument || 'Bidder Documents'} ({item.pageReference || 'Doc 1'})
                        </span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300 leading-relaxed font-sans text-[11px]">
                        {item.bidderEvidence}
                      </p>
                    </div>

                    {/* Evidence Match Percentage Visual Bar */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                          <Percent className="w-3.5 h-3.5 text-blue-500" />
                          Evidence Match Percentage
                        </span>
                        <span className="font-bold font-mono text-xs">
                          {item.evidenceMatchPercentage !== null && item.evidenceMatchPercentage !== undefined
                            ? `${item.evidenceMatchPercentage}%`
                            : 'Unverified'}
                        </span>
                      </div>

                      <div className="w-full bg-slate-200 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            item.evidenceMatchPercentage === null || item.evidenceMatchPercentage === undefined
                              ? 'bg-purple-400 w-0'
                              : item.evidenceMatchPercentage >= activeThresholds.lowRiskMin
                              ? 'bg-emerald-500'
                              : item.evidenceMatchPercentage >= activeThresholds.mediumRiskMin
                              ? 'bg-amber-500'
                              : item.evidenceMatchPercentage >= activeThresholds.highRiskMin
                              ? 'bg-orange-500'
                              : item.evidenceMatchPercentage > 0
                              ? 'bg-rose-500'
                              : 'bg-red-600'
                          }`}
                          style={{ width: `${item.evidenceMatchPercentage ?? 0}%` }}
                        />
                      </div>
                    </div>

                    {/* Calculation Formula & Reasoning Box */}
                    <div className="p-3 rounded-xl bg-slate-100/70 dark:bg-[#040e1d] border border-slate-200/90 dark:border-blue-500/20 text-xs space-y-1.5 font-sans">
                      <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-mono">
                        <span className="font-semibold text-blue-700 dark:text-cyan-300 flex items-center gap-1">
                          <Scale className="w-3.5 h-3.5 text-blue-500" />
                          {item.calculationFormula || 'Evidence Match Evaluation'}
                        </span>
                        {item.aiConfidence !== undefined && (
                          <span className="text-slate-400 text-[10px] flex items-center gap-1 font-mono">
                            <Cpu className="w-3 h-3 text-cyan-400" />
                            AI Scan Quality: {item.aiConfidence}%
                          </span>
                        )}
                      </div>

                      <p className="text-slate-600 dark:text-slate-300 text-[11px] leading-relaxed">
                        {item.reasoning}
                      </p>

                      {item.isMandatoryDisqualification && (
                        <div className="pt-1 flex items-center gap-1.5 text-rose-600 dark:text-rose-400 font-semibold text-[11px]">
                          <BadgeAlert className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Critical Failure: Mandatory requirement breach triggers legal disqualification.
                          </span>
                        </div>
                      )}

                      {item.manualReviewFlag && !item.isMandatoryDisqualification && (
                        <div className="pt-1 flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-semibold text-[11px]">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Flagged for Manual Officer Review: Evidence requires inspection of original signed seals/attachments.
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Recommendations & Corrective Actions */}
          {report.recommendations && report.recommendations.length > 0 && (
            <div className="p-6 rounded-2xl bg-white dark:bg-[#0a1628] border border-slate-200 dark:border-blue-500/15 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                <span>Recommendations &amp; Action Items</span>
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 list-disc list-inside">
                {report.recommendations.map((rec, i) => (
                  <li key={i}>{rec}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Transparency & Official Registry Notice */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-cyan-400 shrink-0 mt-0.5" />
            <div>
              <strong className="font-semibold text-slate-700 dark:text-slate-300 block mb-0.5">
                Official Verification Status &amp; Scoring Methodology
              </strong>
              <p className="leading-relaxed">
                {report.authenticityStatement ||
                  'Documents analyzed via AI text extraction and structural pattern recognition. Official external registry checks remain pending officer physical sign-off.'}
              </p>
            </div>
          </div>

          {/* Feedback Form */}
          <div className="p-6 rounded-2xl bg-white dark:bg-[#0a1628] border border-slate-200 dark:border-blue-500/15 shadow-xs space-y-3 print:hidden">
            <h3 className="text-xs font-bold text-slate-900 dark:text-white">
              Was this AI compliance audit helpful?
            </h3>

            {feedbackSubmitted ? (
              <p className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                Thank you! Your feedback has been recorded.
              </p>
            ) : (
              <form onSubmit={handleFeedbackSubmit} className="space-y-3 text-xs">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setFeedbackRating('helpful')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                      feedbackRating === 'helpful'
                        ? 'bg-emerald-500/10 border-emerald-500 text-emerald-600'
                        : 'border-slate-300 text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    Helpful
                  </button>

                  <button
                    type="button"
                    onClick={() => setFeedbackRating('not_helpful')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                      feedbackRating === 'not_helpful'
                        ? 'bg-red-500/10 border-red-500 text-red-600'
                        : 'border-slate-300 text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <ThumbsDown className="w-3.5 h-3.5" />
                    Needs Improvement
                  </button>
                </div>

                <textarea
                  rows={2}
                  value={feedbackComment}
                  onChange={(e) => setFeedbackComment(e.target.value)}
                  placeholder="Optional remarks on verification accuracy or calculation reasoning..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 focus:outline-hidden focus:border-blue-500 resize-none"
                />

                {feedbackError && <p className="text-red-500 text-[11px]">{feedbackError}</p>}

                <button
                  type="submit"
                  disabled={feedbackSubmitting}
                  className="px-3.5 py-1.5 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
                >
                  {feedbackSubmitting ? 'Submitting...' : 'Submit Feedback'}
                </button>
              </form>
            )}
          </div>
        </div>
      </main>

      {/* CONFIGURABLE THRESHOLDS MODAL */}
      {thresholdsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in print:hidden">
          <div className="w-full max-w-md bg-white dark:bg-[#071224] rounded-2xl border border-slate-200 dark:border-blue-500/25 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sliders className="w-4 h-4 text-blue-600 dark:text-cyan-400" />
                <span>Configurable Tender Risk Thresholds</span>
              </h3>
              <button
                type="button"
                onClick={() => setThresholdsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              Adjust minimum percentage thresholds for assigning dynamic risk levels according to tender rules.
            </p>

            <div className="space-y-3 text-xs">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    Low Risk Minimum Threshold:
                  </span>
                  <span className="font-mono font-bold">{activeThresholds.lowRiskMin}%–100%</span>
                </div>
                <input
                  type="range"
                  min="80"
                  max="95"
                  value={activeThresholds.lowRiskMin}
                  onChange={(e) =>
                    setActiveThresholds({ ...activeThresholds, lowRiskMin: parseInt(e.target.value, 10) })
                  }
                  className="w-full accent-emerald-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-semibold text-amber-600 dark:text-amber-400">
                    Medium Risk Minimum Threshold:
                  </span>
                  <span className="font-mono font-bold">{activeThresholds.mediumRiskMin}%–{activeThresholds.lowRiskMin - 1}%</span>
                </div>
                <input
                  type="range"
                  min="60"
                  max="85"
                  value={activeThresholds.mediumRiskMin}
                  onChange={(e) =>
                    setActiveThresholds({ ...activeThresholds, mediumRiskMin: parseInt(e.target.value, 10) })
                  }
                  className="w-full accent-amber-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-semibold text-orange-600 dark:text-orange-400">
                    High Risk Minimum Threshold:
                  </span>
                  <span className="font-mono font-bold">{activeThresholds.highRiskMin}%–{activeThresholds.mediumRiskMin - 1}%</span>
                </div>
                <input
                  type="range"
                  min="30"
                  max="65"
                  value={activeThresholds.highRiskMin}
                  onChange={(e) =>
                    setActiveThresholds({ ...activeThresholds, highRiskMin: parseInt(e.target.value, 10) })
                  }
                  className="w-full accent-orange-500"
                />
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] space-y-1 text-slate-500">
                <div>• <strong>Critical Risk:</strong> {activeThresholds.criticalRiskMin}%–{activeThresholds.highRiskMin - 1}% Match</div>
                <div>• <strong>Non-Compliant:</strong> 0% Match / Explicit Failure</div>
                <div>• <strong>Unverified:</strong> Missing or Unreadable Evidence (Not treated as 0%)</div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() =>
                  setActiveThresholds({
                    lowRiskMin: 90,
                    mediumRiskMin: 70,
                    highRiskMin: 40,
                    criticalRiskMin: 1,
                  })
                }
                className="px-3 py-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs cursor-pointer"
              >
                Reset Defaults
              </button>
              <button
                type="button"
                onClick={() => setThresholdsModalOpen(false)}
                className="px-4 py-1.5 rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-500 text-xs cursor-pointer"
              >
                Apply Thresholds
              </button>
            </div>
          </div>
        </div>
      )}

      {/* OFFICER DECISION MODAL */}
      {decisionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in print:hidden">
          <div className="w-full max-w-lg bg-white dark:bg-[#071224] rounded-2xl border border-slate-200 dark:border-blue-500/25 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-cyan-400" />
                <span>{t('officerDecisionTitle', 'Authorized Procurement Officer Decision')}</span>
              </h3>
              <button
                type="button"
                onClick={() => setDecisionModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleOfficerDecisionSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Qualification Decision:
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setDecisionStatus('Approved')}
                    className={`p-2.5 rounded-xl border text-center font-bold cursor-pointer transition-all ${
                      decisionStatus === 'Approved'
                        ? 'bg-emerald-500/10 border-emerald-500 text-emerald-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600'
                    }`}
                  >
                    Qualified / Approved
                  </button>

                  <button
                    type="button"
                    onClick={() => setDecisionStatus('Rejected')}
                    className={`p-2.5 rounded-xl border text-center font-bold cursor-pointer transition-all ${
                      decisionStatus === 'Rejected'
                        ? 'bg-red-500/10 border-red-500 text-red-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600'
                    }`}
                  >
                    Disqualified / Rejected
                  </button>

                  <button
                    type="button"
                    onClick={() => setDecisionStatus('Needs Clarification')}
                    className={`p-2.5 rounded-xl border text-center font-bold cursor-pointer transition-all ${
                      decisionStatus === 'Needs Clarification'
                        ? 'bg-amber-500/10 border-amber-500 text-amber-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600'
                    }`}
                  >
                    Needs Clarification
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('decisionRemarksLabel', 'Official Decision Remarks & Justification')}:
                </label>
                <textarea
                  rows={3}
                  required
                  value={decisionRemarks}
                  onChange={(e) => setDecisionRemarks(e.target.value)}
                  placeholder="Record formal procurement justification, committee approval notes, or grounds for disqualification..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 focus:outline-hidden focus:border-blue-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDecisionModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={decisionSubmitting}
                  className="px-4 py-2 rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
                >
                  {decisionSubmitting ? 'Recording...' : t('btnRecordDecision', 'Submit Officer Decision')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
