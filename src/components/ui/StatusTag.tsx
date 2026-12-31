import { CheckCircle2, AlertTriangle, XCircle, Clock } from 'lucide-react';

interface StatusTagProps {
  status: string;
}

export function StatusTag({ status }: StatusTagProps) {
  const normalized = status.toLowerCase();

  if (
    ['approved', 'active', 'valid', 'paid', 'completed', 'passed', 'verified', 'renewed'].includes(normalized)
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }

  if (['pending', 'scheduled', 'expiring soon'].includes(normalized)) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 whitespace-nowrap">
        <Clock className="h-3.5 w-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }

  if (['rejected', 'expired', 'unpaid', 'failed', 'discrepancy', 'suspended', 'disabled', 'scrapped', 'revoked'].includes(normalized)) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700 whitespace-nowrap">
        <XCircle className="h-3.5 w-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 whitespace-nowrap">
      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
      <span>{status}</span>
    </span>
  );
}
