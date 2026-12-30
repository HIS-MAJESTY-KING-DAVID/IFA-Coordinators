import { useEffect, useState } from 'react';
import type { Assignment, Coordinator, MonthlyBoard } from './scheduler';

export const churchDate = (now = new Date()) => {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Africa/Douala', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(now);
    const value = (type: Intl.DateTimeFormatPartTypes) => parts.find(p => p.type === type)?.value;
    return [value('year'), value('month'), value('day')].join('-');
};
export function useChurchDate() {
    const [today, setToday] = useState(churchDate);
    useEffect(() => {
        const update = () => setToday(churchDate());
        const interval = window.setInterval(update, 1000);
        window.addEventListener('focus', update);
        return () => {
            window.clearInterval(interval);
            window.removeEventListener('focus', update);
        };
    }, []);
    return today;
}
export const nextMonth = (month: string) => {
    const [y, m] = month.split('-').map(Number);
    return m === 12 ? (y + 1) + '-01' : y + '-' + String(m + 1).padStart(2, '0');
};
export const archiveYears = (boards: MonthlyBoard[], currentYear: string) =>
    [...new Set(boards.map(b => b.month.slice(0, 4)).filter(y => y < currentYear))].sort().reverse();
export const selectPublicBoards = (boards: MonthlyBoard[], today: string) => {
    const month = today.slice(0, 7);
    return boards.filter(b => b.month === month || b.month === nextMonth(month))
        .sort((a, b) => a.month.localeCompare(b.month));
};
export const editableBoards = (boards: MonthlyBoard[], today: string) =>
    boards.filter(b => b.month.slice(0, 4) >= today.slice(0, 4));
export function annualStats(boards: MonthlyBoard[], coordinators: Coordinator[], year: string, today: string) {
    const rows = new Map<string, { id: string; name: string; meetings: Assignment[] }>();
    // Current-year counters include zeroes; archive shows historical participants only.
    if (year === today.slice(0, 4)) {
        for (const c of coordinators) rows.set(c.id, { id: c.id, name: c.name, meetings: [] });
    }
    const seen = new Set<string>();
    const meetings = boards.filter(b => b.month.startsWith(year + '-')).flatMap(b => b.assignments)
        .filter(a => a.date.startsWith(year + '-') && a.date < today && a.coordinatorId && !a.joined && !a.youthSunday)
        .sort((a,b) => b.date.localeCompare(a.date));
    for (const a of meetings) {
        const key = a.date + '|' + a.type;
        if (seen.has(key)) continue;
        seen.add(key);
        if (!rows.has(a.coordinatorId)) {
            rows.set(a.coordinatorId, {
                id: a.coordinatorId, name: a.coordinatorName || 'Unknown coordinator', meetings: []
            });
        }
        rows.get(a.coordinatorId)!.meetings.push(a);
    }
    return [...rows.values()].map(r => ({ ...r, count: r.meetings.length }))
        .sort((a,b) => b.count - a.count || a.name.localeCompare(b.name));
}
