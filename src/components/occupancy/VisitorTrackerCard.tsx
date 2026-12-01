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
      return 'text-roseRed dark:text-rose-400';
    case 'Escorted':
      return 'text-royalBlue dark:text-blue-400';
    case 'Active':
      return 'text-emerald-600 dark:text-emerald-400';
    default:
      return 'text-slate-500 dark:text-slate-400';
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
    <section className="bg-white dark:bg-nocCard rounded-2xl border border-slate-200/80 dark:border-nocBorder shadow-card p-4 transition-colors">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h2 className="font-display font-bold text-base text-slateDark dark:text-white">
              Visitor Tracking &amp; Badge Movement
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Issue temporary visitor passes, track assigned zones, escort guests, or flag deviations
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search visitor, badge, host..."
              aria-label="Search visitors"
              className="w-44 sm:w-48 rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCardElevated pl-7 pr-7 py-1.5 text-xs text-slateDark dark:text-white"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear visitor search"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slateDark dark:hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="Filter visitor list"
            className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 dark:bg-nocCardElevated p-1"
          >
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                statusFilter === 'ALL'
                  ? 'bg-white dark:bg-nocCard text-royalBlue dark:text-blue-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              All ({visitors.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('ACTIVE_ONLY')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                statusFilter === 'ACTIVE_ONLY'
                  ? 'bg-white dark:bg-nocCard text-royalBlue dark:text-blue-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              On-Site ({onSiteCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('FLAGGED')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                statusFilter === 'FLAGGED'
                  ? 'bg-white dark:bg-nocCard text-roseRed dark:text-rose-400 shadow-sm'
                  : flaggedCount > 0
                  ? 'text-roseRed dark:text-rose-400'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Flagged ({flaggedCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('CHECKED_OUT')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                statusFilter === 'CHECKED_OUT'
                  ? 'bg-white dark:bg-nocCard text-royalBlue dark:text-blue-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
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
        className="rounded-xl bg-slate-50/80 dark:bg-nocCardElevated/50 p-3 mb-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5 items-end"
      >
        {activeFacilityScope === 'ALL' && (
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Building
            </label>
            <select
              value={effectiveFacility}
              onChange={(e) => {
                setFormFacilityId(e.target.value);
                setAssignedZone('');
              }}
              className="w-full rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard px-2.5 py-1.5 text-xs text-slateDark dark:text-white"
            >
              <option value="FAC-001">Building A</option>
              <option value="FAC-002">Building B</option>
              <option value="FAC-003">Building C</option>
            </select>
          </div>
        )}

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Visitor Name
          </label>
          <input
            type="text"
            required
            value={visitorName}
            onChange={(e) => setVisitorName(e.target.value)}
            placeholder="e.g., Arjun Mehta"
            className="w-full rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard px-2.5 py-1.5 text-xs text-slateDark dark:text-white"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Organization
          </label>
          <input
            type="text"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="e.g., GridSync Audits"
            className="w-full rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard px-2.5 py-1.5 text-xs text-slateDark dark:text-white"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Host Employee
          </label>
          <input
            type="text"
            required
            value={hostName}
            onChange={(e) => setHostName(e.target.value)}
            placeholder="e.g., Priya Nair"
            className="w-full rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard px-2.5 py-1.5 text-xs text-slateDark dark:text-white"
          />
        </div>

        <div className={activeFacilityScope !== 'ALL' ? 'lg:col-span-2' : ''}>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Assigned Zone
          </label>
          <select
            value={resolvedZone}
            onChange={(e) => setAssignedZone(e.target.value)}
            className="w-full rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard px-2.5 py-1.5 text-xs text-slateDark dark:text-white"
          >
            {zoneChoices.map((z) => (
              <option key={z.zone_id} value={z.zone_name}>
                {z.zone_name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Expected Out
          </label>
          <input
            type="time"
            value={expectedOutAt}
            onChange={(e) => setExpectedOutAt(e.target.value)}
            className="w-full rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard px-2.5 py-1.5 text-xs font-mono text-slateDark dark:text-white tabular-nums"
          />
        </div>

        <div>
          <button
            type="submit"
            disabled={creatingVisitor || !visitorName.trim() || !hostName.trim()}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-royalBlue hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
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
            <tr className="border-b border-slate-200 dark:border-nocBorder text-slate-500 dark:text-slate-400">
              <th className="py-2 pr-4 font-semibold">Badge ID</th>
              <th className="py-2 pr-4 font-semibold">Visitor &amp; Organization</th>
              <th className="py-2 pr-4 font-semibold">Host</th>
              <th className="py-2 pr-4 font-semibold">Assigned Zone</th>
              <th className="py-2 pr-4 font-semibold">Check-In / Out</th>
              <th className="py-2 pr-4 font-semibold">Status</th>
              <th className="py-2 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {visibleVisitors.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="py-5 text-center text-xs text-slate-500 dark:text-slate-400"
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
                        ? 'bg-rose-50/40 dark:bg-rose-950/15 hover:bg-rose-50/70 dark:hover:bg-rose-950/25'
                        : 'hover:bg-slate-50/70 dark:hover:bg-nocCardElevated/30'
                    }
                  >
                    <td className="py-2.5 pr-4 font-mono text-[11px] font-semibold text-royalBlue dark:text-blue-400 whitespace-nowrap">
                      {v.badge_id}
                    </td>
                    <td className="py-2.5 pr-4 whitespace-nowrap">
                      <div className="font-semibold text-slateDark dark:text-white">
                        {v.visitor_name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {v.company}
                      </div>
                    </td>
                    <td className="py-2.5 pr-4 whitespace-nowrap text-slate-700 dark:text-slate-200">
                      {v.host_name}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-700 dark:text-slate-200">
                      {showBuildingLabel ? `${buildingShort} · ` : ''}
                      {v.assigned_zone}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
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
                              className="px-2 py-1 rounded-md border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 hover:bg-emerald-100 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 cursor-pointer disabled:opacity-50"
                            >
                              Clear Flag
                            </button>
                            {onEmailFlaggedVisitor && (
                              <button
                                type="button"
                                onClick={() => onEmailFlaggedVisitor(v)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-roseRed hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer"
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
                            className="px-2 py-1 rounded-md border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCardElevated hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-semibold text-royalBlue dark:text-blue-400 cursor-pointer disabled:opacity-50"
                          >
                            Escort
                          </button>
                        )}
                        {v.status !== 'Flagged' && v.status !== 'Checked Out' && (
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() => void onUpdateVisitorStatus(v.visitor_id, 'Flagged')}
                            className="px-2 py-1 rounded-md border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCardElevated hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-semibold text-roseRed dark:text-rose-400 cursor-pointer disabled:opacity-50"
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
                            className="px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-semibold text-slateDark dark:text-slate-200 cursor-pointer disabled:opacity-50"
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
