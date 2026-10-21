import React from 'react';
import { RiskLevel } from '@/types';

interface RiskBadgeProps {
  level?: RiskLevel | string;
  size?: 'sm' | 'md' | 'lg';
}

export function RiskBadge({ level, size = 'md' }: RiskBadgeProps) {
  const normalized = (level || '').toUpperCase().trim();

  let displayText = level || 'Pending';
  let containerClass = 'bg-slate-100 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700/60';
  let dotColor = 'bg-slate-400 dark:bg-slate-500';
  let dotGlow = '';

  if (normalized === 'LOW' || normalized === 'LOW RISK') {
    displayText = 'Low Risk';
    containerClass = 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30';
    dotColor = 'bg-emerald-500 dark:bg-emerald-400';
    dotGlow = 'shadow-[0_0_6px_rgba(16,185,129,0.5)]';
  } else if (normalized === 'MEDIUM' || normalized === 'MEDIUM RISK') {
    displayText = 'Medium Risk';
    containerClass = 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30';
    dotColor = 'bg-amber-500 dark:bg-amber-400';
    dotGlow = 'shadow-[0_0_6px_rgba(245,158,11,0.5)]';
  } else if (normalized === 'HIGH' || normalized === 'HIGH RISK') {
    displayText = 'High Risk';
    containerClass = 'bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-500/30';
    dotColor = 'bg-orange-500 dark:bg-orange-400';
    dotGlow = 'shadow-[0_0_6px_rgba(249,115,22,0.5)]';
  } else if (normalized === 'CRITICAL' || normalized === 'CRITICAL RISK') {
    displayText = 'Critical Risk';
    containerClass = 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30';
    dotColor = 'bg-rose-600 dark:bg-rose-400';
    dotGlow = 'shadow-[0_0_6px_rgba(225,29,72,0.6)]';
  } else if (normalized === 'NON-COMPLIANT' || normalized === 'NON COMPLIANT' || normalized === 'FAILED') {
    displayText = 'Non-Compliant';
    containerClass = 'bg-red-100 dark:bg-red-950/70 text-red-800 dark:text-red-300 border-red-300 dark:border-red-600/50';
    dotColor = 'bg-red-700 dark:bg-red-400';
    dotGlow = 'shadow-[0_0_6px_rgba(185,28,28,0.7)]';
  } else if (normalized === 'UNVERIFIED' || normalized === 'MISSING' || normalized === 'UNABLE TO VERIFY') {
    displayText = 'Unverified';
    containerClass = 'bg-purple-50 dark:bg-purple-900/25 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-500/30';
    dotColor = 'bg-purple-500 dark:bg-purple-400';
    dotGlow = 'shadow-[0_0_6px_rgba(168,85,247,0.5)]';
  }

  const sizeClasses = {
    sm: 'px-2 py-0.5 text-[10px] gap-1.5',
    md: 'px-2.5 py-1 text-xs gap-1.5',
    lg: 'px-3.5 py-1.5 text-sm gap-2',
  }[size];

  const dotSize = {
    sm: 'w-1.5 h-1.5',
    md: 'w-2 h-2',
    lg: 'w-2.5 h-2.5',
  }[size];

  return (
    <span
      className={`inline-flex items-center rounded-full font-bold border tracking-wide uppercase shadow-2xs ${containerClass} ${sizeClasses}`}
    >
      <span className={`rounded-full shrink-0 ${dotColor} ${dotGlow} ${dotSize}`} />
      {displayText}
    </span>
  );
}
