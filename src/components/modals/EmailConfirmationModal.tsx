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
import { formatBuildingName } from '../navigation/milestoneViews';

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
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-neutral-950/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Confirm Email Dispatch"
    >
      <div className="fixed inset-0" onClick={cancelEmailConfirmation} />

      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141923] shadow-elevated flex flex-col"
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-start justify-between gap-3 sticky top-0 bg-white/95 dark:bg-[#141923]/95 backdrop-blur-xs z-10">
          <div className="flex items-start gap-3">
            <span className="w-9 h-9 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-[#2B4C7E] dark:text-[#7BA6E0] flex items-center justify-center shrink-0">
              <Mail className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-display font-semibold text-base text-neutral-900 dark:text-neutral-100">
                Confirm &amp; Preview Email
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                {pendingEmailDraft.facilityId} · {pendingEmailDraft.departmentType} · Review recipients and message before sending
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={cancelEmailConfirmation}
            disabled={sendingConfirmedEmail}
            aria-label="Cancel email confirmation"
            className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer disabled:opacity-50 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {/* Sender & Gmail SMTP Connection Status */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-neutral-100 dark:border-neutral-800 text-xs">
            <div>
              <span className="text-neutral-500 dark:text-neutral-400 mr-1.5">From:</span>
              <span className="font-mono font-semibold text-neutral-900 dark:text-neutral-100">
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
            <div className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/60 dark:bg-amber-950/25 p-3.5 text-xs text-amber-900 dark:text-amber-200 space-y-1">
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
              <label className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#2B4C7E] dark:text-[#7BA6E0]" />
                <span>To Manager Mails ({selectedHeadIds.length} selected)</span>
              </label>

              <button
                type="button"
                onClick={() => {
                  cancelEmailConfirmation();
                  openDeptDirectory('directory');
                }}
                className="text-[11px] font-semibold text-[#2B4C7E] dark:text-[#7BA6E0] hover:underline cursor-pointer"
              >
                + Add / Edit Manager Mails
              </button>
            </div>

            {orderedHeads.length === 0 ? (
              <div className="rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 p-4 text-center text-xs text-neutral-500 dark:text-neutral-400">
                No emails saved in Manager Mails yet. Click &ldquo;Add / Edit Manager Mails&rdquo; to add a recipient.
              </div>
            ) : (
              <div className="max-h-40 overflow-y-auto rounded-lg border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-100 dark:divide-neutral-800">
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
                          ? 'bg-[#2B4C7E]/5 dark:bg-[#2B4C7E]/15'
                          : 'hover:bg-neutral-50 dark:hover:bg-neutral-900/40'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleHead(head.head_id)}
                          className="rounded border-neutral-300 text-[#2B4C7E] shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-neutral-900 dark:text-neutral-100 truncate">
                            {head.head_name}{' '}
                            <span className="font-normal text-neutral-500 dark:text-neutral-400">
                              · {head.role_title}
                            </span>
                          </div>
                          <div className="font-mono text-[11px] text-neutral-600 dark:text-neutral-300 truncate">
                            {head.email_address}
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400 whitespace-nowrap shrink-0">
                        {formatBuildingName(head.facility_id)} · {head.department_type}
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
              className="block text-xs font-semibold text-neutral-900 dark:text-neutral-100 mb-1"
            >
              Subject
            </label>
            <input
              id="confirm-email-subject"
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#1C2331] px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-[#2B4C7E] focus:ring-1 focus:ring-[#2B4C7E]"
            />
          </div>

          {/* Editable Summary Preview */}
          <div>
            <label
              htmlFor="confirm-email-summary"
              className="block text-xs font-semibold text-neutral-900 dark:text-neutral-100 mb-1"
            >
              Email Message Summary
            </label>
            <textarea
              id="confirm-email-summary"
              rows={3}
              required
              value={summaryText}
              onChange={(e) => setSummaryText(e.target.value)}
              className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#1C2331] px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100 leading-relaxed focus:outline-none focus:border-[#2B4C7E] focus:ring-1 focus:ring-[#2B4C7E]"
            />
          </div>

          {/* Attachment / KPI / Maintenance Ticket Preview */}
          {(pendingEmailDraft.attachmentLabel ||
            (pendingEmailDraft.kpis && pendingEmailDraft.kpis.length > 0) ||
            pendingEmailDraft.maintenanceDetails) && (
            <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 p-3.5 space-y-2.5 text-xs">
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
                      <div className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate">
                        {k.label}
                      </div>
                      <div className="font-mono font-semibold text-neutral-900 dark:text-neutral-100 tabular-nums truncate">
                        {k.value}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {pendingEmailDraft.maintenanceDetails && (
                <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 text-[11px] text-neutral-600 dark:text-neutral-300 flex flex-wrap gap-x-4 gap-y-1 font-mono tabular-nums">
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
        <div className="px-6 py-4 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-end gap-2.5 bg-neutral-50/70 dark:bg-neutral-900/40">
          <button
            type="button"
            onClick={cancelEmailConfirmation}
            disabled={sendingConfirmedEmail}
            className="px-4 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs font-semibold text-neutral-600 dark:text-neutral-300 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={sendingConfirmedEmail || selectedHeadIds.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2B4C7E] hover:bg-[#223D66] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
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
