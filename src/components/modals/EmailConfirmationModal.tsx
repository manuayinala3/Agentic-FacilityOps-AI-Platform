import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Mail,
  Paperclip,
  Send,
  Users,
  X,
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useEnergyDashboard } from '../../context/EnergyDashboardContext';

export function EmailConfirmationModal() {
  const {
    pendingEmailDraft,
    sendingConfirmedEmail,
    cancelEmailConfirmation,
    confirmAndSendEmail,
    departmentHeads,
    smtpStatus,
    openDeptDirectory,
  } = useEnergyDashboard();

  const [subject, setSubject] = useState<string>('');
  const [summaryText, setSummaryText] = useState<string>('');
  const [selectedHeadIds, setSelectedHeadIds] = useState<number[]>([]);

  const orderedHeads = useMemo(() => {
    if (!pendingEmailDraft) return [];
    const { facilityId, departmentType } = pendingEmailDraft;
    return [...departmentHeads].sort((a, b) => {
      const aExact = a.facility_id === facilityId && a.department_type === departmentType ? 0 : 1;
      const bExact = b.facility_id === facilityId && b.department_type === departmentType ? 0 : 1;
      if (aExact !== bExact) return aExact - bExact;
      const aDept = a.department_type === departmentType ? 0 : 1;
      const bDept = b.department_type === departmentType ? 0 : 1;
      if (aDept !== bDept) return aDept - bDept;
      return a.head_id - b.head_id;
    });
  }, [departmentHeads, pendingEmailDraft]);

  useEffect(() => {
    if (!pendingEmailDraft) return;
    setSubject(pendingEmailDraft.subject);
    setSummaryText(pendingEmailDraft.summaryText);

    if (pendingEmailDraft.defaultHeadIds && pendingEmailDraft.defaultHeadIds.length > 0) {
      setSelectedHeadIds(pendingEmailDraft.defaultHeadIds);
      return;
    }

    if (pendingEmailDraft.testHeadId) {
      setSelectedHeadIds([pendingEmailDraft.testHeadId]);
      return;
    }

    if (pendingEmailDraft.explicitHeadId) {
      setSelectedHeadIds([pendingEmailDraft.explicitHeadId]);
      return;
    }

    const { facilityId, departmentType, payloadType } = pendingEmailDraft;
    const isOptedIn = (h: (typeof departmentHeads)[number]) =>
      payloadType === 'REPORT' ? h.auto_send_scheduled_reports : h.notify_on_critical_alerts;

    const exact = departmentHeads.filter(
      (h) => h.facility_id === facilityId && h.department_type === departmentType && isOptedIn(h)
    );
    if (exact.length > 0) {
      setSelectedHeadIds(exact.map((h) => h.head_id));
      return;
    }

    const deptFallback = departmentHeads.filter(
      (h) => h.department_type === departmentType && isOptedIn(h)
    );
    if (deptFallback.length > 0) {
      setSelectedHeadIds(deptFallback.map((h) => h.head_id));
      return;
    }

    const anyMatch = departmentHeads.filter((h) => h.department_type === departmentType);
    setSelectedHeadIds(anyMatch.slice(0, 1).map((h) => h.head_id));
  }, [pendingEmailDraft, departmentHeads]);

  if (!pendingEmailDraft) return null;

  const senderEmail = smtpStatus?.senderEmail || 'manuayinala312612@gmail.com';
  const isSmtpReady = Boolean(smtpStatus?.configured);

  const toggleHead = (headId: number) => {
    setSelectedHeadIds((prev) =>
      prev.includes(headId) ? prev.filter((id) => id !== headId) : [...prev, headId]
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void confirmAndSendEmail({
      subject,
      summaryText,
      recipientHeadIds: selectedHeadIds,
    });
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/55 dark:bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Confirm Email Dispatch"
    >
      <div className="fixed inset-0" onClick={cancelEmailConfirmation} />

      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard shadow-2xl flex flex-col"
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-nocBorder flex items-start justify-between gap-3 sticky top-0 bg-white/95 dark:bg-nocCard/95 backdrop-blur-xs z-10">
          <div className="flex items-start gap-3">
            <span className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-royalBlue dark:text-blue-400 flex items-center justify-center shrink-0">
              <Mail className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-display font-bold text-base text-slateDark dark:text-white">
                Confirm &amp; Preview Email
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {pendingEmailDraft.facilityId} · {pendingEmailDraft.departmentType} · Review recipients and message before sending
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={cancelEmailConfirmation}
            disabled={sendingConfirmedEmail}
            aria-label="Cancel email confirmation"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slateDark dark:hover:text-white hover:bg-slate-100 dark:hover:bg-nocCardElevated cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {/* Sender & Gmail SMTP Connection Status */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-nocBorder text-xs">
            <div>
              <span className="text-slate-500 dark:text-slate-400 mr-1.5">From:</span>
              <span className="font-mono font-semibold text-slateDark dark:text-white">
                {senderEmail}
              </span>
            </div>
            <div className="flex items-center gap-1.5 font-semibold">
              {isSmtpReady ? (
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Gmail SMTP Ready ({smtpStatus?.host}:{smtpStatus?.port})</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>App Password Secret Not Set</span>
                </span>
              )}
            </div>
          </div>

          {/* Setup Guidance Banner when Secret is missing */}
          {!isSmtpReady && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200 space-y-1">
              <p className="font-semibold">
                Add your Google App Password to send real emails from {senderEmail}
              </p>
              <p className="text-[11px] leading-relaxed">
                Open <strong>AI Studio Secrets</strong> (left sidebar) and add{' '}
                <code className="font-mono font-bold">GMAIL_APP_PASSWORD</code> (or{' '}
                <code className="font-mono font-bold">SMTP_PASS</code>) with your 16-character Google App Password and{' '}
                <code className="font-mono font-bold">SMTP_USER={senderEmail}</code>.
              </p>
            </div>
          )}

          {/* Recipients Checklist from Manager Mails */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-slateDark dark:text-white flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-royalBlue dark:text-blue-400" />
                <span>To Manager Mails ({selectedHeadIds.length} selected)</span>
              </label>

              <button
                type="button"
                onClick={() => {
                  cancelEmailConfirmation();
                  openDeptDirectory('directory');
                }}
                className="text-[11px] font-semibold text-royalBlue dark:text-blue-400 hover:underline cursor-pointer"
              >
                + Add / Edit Manager Mails
              </button>
            </div>

            {orderedHeads.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-nocBorder p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No emails saved in Manager Mails yet. Click &ldquo;Add / Edit Manager Mails&rdquo; to add a recipient.
              </div>
            ) : (
              <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 dark:border-nocBorder divide-y divide-slate-100 dark:divide-slate-800">
                {orderedHeads.map((head) => {
                  const checked = selectedHeadIds.includes(head.head_id);
                  const isExactMatch =
                    head.facility_id === pendingEmailDraft.facilityId &&
                    head.department_type === pendingEmailDraft.departmentType;
                  return (
                    <label
                      key={head.head_id}
                      className={`flex items-center justify-between gap-3 px-3 py-2 text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'bg-blue-50/60 dark:bg-blue-950/30'
                          : 'hover:bg-slate-50 dark:hover:bg-nocCardElevated/40'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleHead(head.head_id)}
                          className="rounded border-slate-300 text-royalBlue shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-slateDark dark:text-white truncate">
                            {head.head_name}{' '}
                            <span className="font-normal text-slate-500 dark:text-slate-400">
                              · {head.role_title}
                            </span>
                          </div>
                          <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300 truncate">
                            {head.email_address}
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                        {head.facility_id} · {head.department_type}
                        {isExactMatch ? ' · Match' : ''}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Subject Input */}
          <div>
            <label
              htmlFor="confirm-email-subject"
              className="block text-xs font-bold text-slateDark dark:text-white mb-1"
            >
              Subject
            </label>
            <input
              id="confirm-email-subject"
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCardElevated px-3 py-2 text-xs text-slateDark dark:text-white focus:outline-none focus:ring-2 focus:ring-royalBlue"
            />
          </div>

          {/* Editable Summary Preview */}
          <div>
            <label
              htmlFor="confirm-email-summary"
              className="block text-xs font-bold text-slateDark dark:text-white mb-1"
            >
              Email Message Summary
            </label>
            <textarea
              id="confirm-email-summary"
              rows={3}
              required
              value={summaryText}
              onChange={(e) => setSummaryText(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCardElevated px-3 py-2 text-xs text-slateDark dark:text-white leading-relaxed focus:outline-none focus:ring-2 focus:ring-royalBlue"
            />
          </div>

          {/* Attachment / KPI / Maintenance Ticket Preview */}
          {(pendingEmailDraft.attachmentLabel ||
            (pendingEmailDraft.kpis && pendingEmailDraft.kpis.length > 0) ||
            pendingEmailDraft.maintenanceDetails) && (
            <div className="rounded-xl border border-slate-200/80 dark:border-nocBorder bg-slate-50/70 dark:bg-nocCardElevated/40 p-3.5 space-y-2.5 text-xs">
              {pendingEmailDraft.attachmentLabel && (
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-medium">
                  <Paperclip className="w-3.5 h-3.5 shrink-0" />
                  <span>Attachment: {pendingEmailDraft.attachmentLabel}</span>
                </div>
              )}

              {pendingEmailDraft.kpis && pendingEmailDraft.kpis.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {pendingEmailDraft.kpis.slice(0, 4).map((k) => (
                    <div key={k.label} className="min-w-0">
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {k.label}
                      </div>
                      <div className="font-mono font-semibold text-slateDark dark:text-white tabular-nums truncate">
                        {k.value}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {pendingEmailDraft.maintenanceDetails && (
                <div className="pt-2 border-t border-slate-200/70 dark:border-nocBorder text-[11px] text-slate-600 dark:text-slate-300 flex flex-wrap gap-x-4 gap-y-1 font-mono tabular-nums">
                  <span>Asset: {pendingEmailDraft.maintenanceDetails.asset_id}</span>
                  <span>Ticket: {pendingEmailDraft.maintenanceDetails.work_order_no || 'Pending'}</span>
                  <span>Due: {pendingEmailDraft.maintenanceDetails.maintenance_date}</span>
                  <span>Severity: {pendingEmailDraft.maintenanceDetails.severity}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-nocBorder flex flex-wrap items-center justify-end gap-2.5 bg-slate-50/70 dark:bg-nocCardElevated/30">
          <button
            type="button"
            onClick={cancelEmailConfirmation}
            disabled={sendingConfirmedEmail}
            className="px-4 py-2 rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={sendingConfirmedEmail || selectedHeadIds.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-royalBlue hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {sendingConfirmedEmail ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            <span>
              {sendingConfirmedEmail
                ? 'Sending via Gmail...'
                : `Confirm & Send Email (${selectedHeadIds.length})`}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}
