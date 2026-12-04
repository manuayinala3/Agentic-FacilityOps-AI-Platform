import { useEffect, useMemo, useState } from 'react';
import { Mail, Search, UserCheck, UserPlus, X } from 'lucide-react';
import { BUILDING_PROFILES } from '../../context/EnergyDashboardContext';
import type {
  OccupancyZoneRecord,
  VisitorPassRecord,
  VisitorStatus,
} from '../../types/occupancySecurity';

export interface VisitorExternalFilter {
  status: 'ALL' | 'ACTIVE_ONLY' | 'FLAGGED' | 'CHECKED_OUT';
  nonce: number;
}

interface VisitorTrackerCardProps {
  visitors: VisitorPassRecord[];
  zones: OccupancyZoneRecord[];
  activeFacilityScope: string;
  showBuildingLabel: boolean;
  creatingVisitor: boolean;
  updatingVisitorId: string | null;
  externalFilter?: VisitorExternalFilter | null;
  onCreateVisitor: (payload: {
    facility_id: string;
    visitor_name: string;
    company: string;
    host_name: string;
    assigned_zone: string;
    expected_out_at?: string;
  }) => Promise<boolean>;
  onUpdateVisitorStatus: (visitorId: string, status: VisitorStatus) => Promise<void>;
  onEmailFlaggedVisitor?: (visitor: VisitorPassRecord) => void;
}

function visitorTone(status: VisitorStatus) {
  switch (status) {
    case 'Flagged':
      return 'text-rose-600 dark:text-rose-400';
    case 'Escorted':
      return 'text-[#2B4C7E] dark:text-[#7BA6E0]';
    case 'Active':
      return 'text-emerald-700 dark:text-emerald-400';
    default:
      return 'text-neutral-500 dark:text-neutral-400';
  }
}

export function VisitorTrackerCard({
  visitors,
  zones,
  activeFacilityScope,
  showBuildingLabel,
  creatingVisitor,
  updatingVisitorId,
  externalFilter,
  onCreateVisitor,
  onUpdateVisitorStatus,
  onEmailFlaggedVisitor,
}: VisitorTrackerCardProps) {
  const [formFacilityId, setFormFacilityId] = useState<string>(
    activeFacilityScope === 'ALL' ? 'FAC-001' : activeFacilityScope
  );
  const effectiveFacility =
    activeFacilityScope === 'ALL' ? formFacilityId : activeFacilityScope;

  const zoneChoices = useMemo(() => {
    const filtered = zones.filter((z) => z.facility_id === effectiveFacility);
    return filtered.length > 0 ? filtered : zones;
  }, [effectiveFacility, zones]);

  const [visitorName, setVisitorName] = useState('');
  const [company, setCompany] = useState('');
  const [hostName, setHostName] = useState('');
  const [assignedZone, setAssignedZone] = useState('');
  const [expectedOutAt, setExpectedOutAt] = useState('17:30');
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'ACTIVE_ONLY' | 'FLAGGED' | 'CHECKED_OUT'
  >('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!externalFilter) return;
    setStatusFilter(externalFilter.status);
  }, [externalFilter]);

  const resolvedZone =
    zoneChoices.find((z) => z.zone_name === assignedZone)?.zone_name ||
    zoneChoices[0]?.zone_name ||
    'Main Lobby & Reception';

  const onSiteCount = useMemo(
    () => visitors.filter((v) => v.status !== 'Checked Out').length,
    [visitors]
  );
  const flaggedCount = useMemo(
    () => visitors.filter((v) => v.status === 'Flagged').length,
    [visitors]
  );
  const checkedOutCount = useMemo(
    () => visitors.filter((v) => v.status === 'Checked Out').length,
    [visitors]
  );

  const visibleVisitors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visitors.filter((v) => {
      if (statusFilter === 'ACTIVE_ONLY' && v.status === 'Checked Out') return false;
      if (statusFilter === 'FLAGGED' && v.status !== 'Flagged') return false;
      if (statusFilter === 'CHECKED_OUT' && v.status !== 'Checked Out') return false;
      if (q) {
        const hay = `${v.visitor_name} ${v.company} ${v.badge_id} ${v.host_name} ${v.assigned_zone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [searchQuery, statusFilter, visitors]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visitorName.trim() || !hostName.trim()) return;
    const ok = await onCreateVisitor({
      facility_id: effectiveFacility,
      visitor_name: visitorName.trim(),
      company: company.trim() || 'External Guest',
      host_name: hostName.trim(),
      assigned_zone: resolvedZone,
      expected_out_at: expectedOutAt || '17:30',
    });
    if (ok) {
      setVisitorName('');
      setCompany('');
      setHostName('');
    }
  };

  return (
    <section className="bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5 transition-colors">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3.5">
        <div>
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <h2 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100">
              Visitor Tracking &amp; Badge Movement
            </h2>
          </div>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            Issue temporary visitor passes, track assigned zones, escort guests, or flag deviations
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search visitor, badge, host..."
              aria-label="Search visitors"
              className="w-44 sm:w-48 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] pl-7 pr-7 py-1.5 text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:ring-1 focus:ring-[#2B4C7E]"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear visitor search"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="Filter visitor list"
            className="inline-flex flex-wrap items-center gap-0.5 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-0.5"
          >
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                statusFilter === 'ALL'
                  ? 'bg-white dark:bg-[#1C2331] text-neutral-900 dark:text-neutral-100 border border-neutral-200 dark:border-neutral-700'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
              }`}
            >
              All ({visitors.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('ACTIVE_ONLY')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                statusFilter === 'ACTIVE_ONLY'
                  ? 'bg-white dark:bg-[#1C2331] text-neutral-900 dark:text-neutral-100 border border-neutral-200 dark:border-neutral-700'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
              }`}
            >
              On-Site ({onSiteCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('FLAGGED')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                statusFilter === 'FLAGGED'
                  ? 'bg-white dark:bg-[#1C2331] text-rose-600 dark:text-rose-400 border border-neutral-200 dark:border-neutral-700'
                  : flaggedCount > 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              Flagged ({flaggedCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('CHECKED_OUT')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                statusFilter === 'CHECKED_OUT'
                  ? 'bg-white dark:bg-[#1C2331] text-neutral-900 dark:text-neutral-100 border border-neutral-200 dark:border-neutral-700'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
              }`}
            >
              Checked Out ({checkedOutCount})
            </button>
          </div>
        </div>
      </div>

      {/* Inline Visitor Check-In Form */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 p-3.5 mb-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5 items-end"
      >
        {activeFacilityScope === 'ALL' && (
          <div>
            <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
              Building
            </label>
            <select
              value={effectiveFacility}
              onChange={(e) => {
                setFormFacilityId(e.target.value);
                setAssignedZone('');
              }}
              className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] px-2.5 py-1.5 text-xs text-neutral-900 dark:text-neutral-100"
            >
              <option value="FAC-001">Building A</option>
              <option value="FAC-002">Building B</option>
              <option value="FAC-003">Building C</option>
            </select>
          </div>
        )}

        <div>
          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
            Visitor Name
          </label>
          <input
            type="text"
            required
            value={visitorName}
            onChange={(e) => setVisitorName(e.target.value)}
            placeholder="e.g., Arjun Mehta"
            className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] px-2.5 py-1.5 text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:ring-1 focus:ring-[#2B4C7E]"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
            Organization
          </label>
          <input
            type="text"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="e.g., GridSync Audits"
            className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] px-2.5 py-1.5 text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:ring-1 focus:ring-[#2B4C7E]"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
            Host Employee
          </label>
          <input
            type="text"
            required
            value={hostName}
            onChange={(e) => setHostName(e.target.value)}
            placeholder="e.g., Priya Nair"
            className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] px-2.5 py-1.5 text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:ring-1 focus:ring-[#2B4C7E]"
          />
        </div>

        <div className={activeFacilityScope !== 'ALL' ? 'lg:col-span-2' : ''}>
          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
            Assigned Zone
          </label>
          <select
            value={resolvedZone}
            onChange={(e) => setAssignedZone(e.target.value)}
            className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] px-2.5 py-1.5 text-xs text-neutral-900 dark:text-neutral-100"
          >
            {zoneChoices.map((z) => (
              <option key={z.zone_id} value={z.zone_name}>
                {z.zone_name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
            Expected Out
          </label>
          <input
            type="time"
            value={expectedOutAt}
            onChange={(e) => setExpectedOutAt(e.target.value)}
            className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] px-2.5 py-1.5 text-xs font-mono text-neutral-900 dark:text-neutral-100 tabular-nums focus:outline-none focus:ring-1 focus:ring-[#2B4C7E]"
          />
        </div>

        <div>
          <button
            type="submit"
            disabled={creatingVisitor || !visitorName.trim() || !hostName.trim()}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2B4C7E] hover:bg-[#223D66] text-white text-xs font-medium cursor-pointer disabled:opacity-50 whitespace-nowrap transition-colors"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>{creatingVisitor ? 'Issuing...' : 'Check In Visitor'}</span>
          </button>
        </div>
      </form>

      {/* Visitor Movement Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-neutral-200 dark:border-neutral-800 text-[11px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              <th className="py-2 pr-4 font-medium">Badge ID</th>
              <th className="py-2 pr-4 font-medium">Visitor &amp; Organization</th>
              <th className="py-2 pr-4 font-medium">Host</th>
              <th className="py-2 pr-4 font-medium">Assigned Zone</th>
              <th className="py-2 pr-4 font-medium">Check-In / Out</th>
              <th className="py-2 pr-4 font-medium">Status</th>
              <th className="py-2 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
            {visibleVisitors.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="py-6 text-center text-xs text-neutral-500 dark:text-neutral-400"
                >
                  No visitors match the selected filter.
                </td>
              </tr>
            ) : (
              visibleVisitors.map((v) => {
                const isUpdating = updatingVisitorId === v.visitor_id;
                const buildingShort =
                  BUILDING_PROFILES[v.facility_id as keyof typeof BUILDING_PROFILES]
                    ?.shortName || v.facility_id;
                return (
                  <tr
                    key={v.visitor_id}
                    className={
                      v.status === 'Flagged'
                        ? 'bg-rose-50/35 dark:bg-rose-950/15 hover:bg-rose-50/60 dark:hover:bg-rose-950/25 transition-colors'
                        : 'hover:bg-neutral-50 dark:hover:bg-neutral-900/50 transition-colors'
                    }
                  >
                    <td className="py-2.5 pr-4 font-mono text-[11px] font-semibold text-[#2B4C7E] dark:text-[#7BA6E0] whitespace-nowrap">
                      {v.badge_id}
                    </td>
                    <td className="py-2.5 pr-4 whitespace-nowrap">
                      <div className="font-medium text-neutral-900 dark:text-neutral-100">
                        {v.visitor_name}
                      </div>
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        {v.company}
                      </div>
                    </td>
                    <td className="py-2.5 pr-4 whitespace-nowrap text-neutral-700 dark:text-neutral-300">
                      {v.host_name}
                    </td>
                    <td className="py-2.5 pr-4 text-neutral-700 dark:text-neutral-300">
                      {showBuildingLabel ? `${buildingShort} · ` : ''}
                      {v.assigned_zone}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-[11px] text-neutral-500 dark:text-neutral-400 whitespace-nowrap tabular-nums">
                      {v.check_in_at.slice(11, 16) || v.check_in_at} → {v.expected_out_at}
                    </td>
                    <td className="py-2.5 pr-4 whitespace-nowrap">
                      <span className={`font-semibold ${visitorTone(v.status)}`}>{v.status}</span>
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {v.status === 'Flagged' && (
                          <>
                            <button
                              type="button"
                              disabled={isUpdating}
                              onClick={() => void onUpdateVisitorStatus(v.visitor_id, 'Active')}
                              className="px-2 py-1 rounded-md border border-emerald-200 dark:border-emerald-800/60 bg-white dark:bg-[#141923] hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 cursor-pointer disabled:opacity-50 transition-colors"
                            >
                              Clear Flag
                            </button>
                            {onEmailFlaggedVisitor && (
                              <button
                                type="button"
                                onClick={() => onEmailFlaggedVisitor(v)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-medium cursor-pointer transition-colors"
                              >
                                <Mail className="w-3 h-3" />
                                <span>Alert</span>
                              </button>
                            )}
                          </>
                        )}
                        {v.status !== 'Escorted' && v.status !== 'Checked Out' && (
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() => void onUpdateVisitorStatus(v.visitor_id, 'Escorted')}
                            className="px-2 py-1 rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] hover:bg-neutral-50 dark:hover:bg-neutral-800 text-[11px] font-medium text-[#2B4C7E] dark:text-[#7BA6E0] cursor-pointer disabled:opacity-50 transition-colors"
                          >
                            Escort
                          </button>
                        )}
                        {v.status !== 'Flagged' && v.status !== 'Checked Out' && (
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() => void onUpdateVisitorStatus(v.visitor_id, 'Flagged')}
                            className="px-2 py-1 rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] hover:bg-neutral-50 dark:hover:bg-neutral-800 text-[11px] font-medium text-rose-600 dark:text-rose-400 cursor-pointer disabled:opacity-50 transition-colors"
                          >
                            Flag
                          </button>
                        )}
                        {v.status !== 'Checked Out' && (
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() =>
                              void onUpdateVisitorStatus(v.visitor_id, 'Checked Out')
                            }
                            className="px-2 py-1 rounded-md bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-[11px] font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer disabled:opacity-50 transition-colors"
                          >
                            Check Out
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
