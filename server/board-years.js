// A logical archive: dates determine the year, so no rollover writes are needed.
const churchDate = (now = new Date()) => {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Africa/Douala', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(now);
    const value = type => parts.find(p => p.type === type).value;
    return [value('year'), value('month'), value('day')].join('-');
};
const nextMonth = month => {
    const [y, m] = month.split('-').map(Number);
    return m === 12 ? (y + 1) + '-01' : y + '-' + String(m + 1).padStart(2, '0');
};
const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;
const validDate = date => {
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
    const d = new Date(date + 'T00:00:00Z');
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === date;
};
function validateWritableBoards(boards, now = new Date()) {
    if (!Array.isArray(boards)) return { status: 400, error: 'Invalid boards payload' };
    const year = churchDate(now).slice(0, 4);
    for (const b of boards) {
        if (!b || !monthPattern.test(b.month)) return { status: 400, error: 'Invalid board month' };
        if (b.month.slice(0, 4) < year) return { status: 409, error: 'Archived years are read-only. Refresh the dashboard.' };
        if (!Array.isArray(b.assignments) || b.assignments.some(a => !a || !validDate(a.date) || !a.date.startsWith(b.month + '-') || !['Friday','Sunday'].includes(a.type))) {
            return { status: 400, error: 'Invalid assignment date or type for board month' };
        }
    }
    return null;
}
async function allRows(query) {
    const rows = [];
    const size = 1000;
    for (let offset = 0; ; offset += size) {
        const { data, error } = await query().range(offset, offset + size - 1);
        if (error) throw error;
        if (!Array.isArray(data)) throw new Error('Invalid database response');
        rows.push(...data);
        if (data.length < size) return rows;
    }
}
function assembleBoards(boards, assignments, coords, logs, today, publicOnly) {
    const currentMonth = today.slice(0, 7);
    const visible = month => !publicOnly || month === currentMonth || month === nextMonth(currentMonth);
    const byMonth = new Map();
    const monthById = new Map();
    const names = new Map(coords.map(c => [String(c.id), String(c.name)]));
    const snapshots = new Map(logs.map(l => [l.date + '|' + l.type + '|' + l.coordinator_id, l.coordinator_name]));
    for (const b of boards) {
        const month = String(b.month_start).slice(0, 7);
        monthById.set(b.id, month);
        if (monthPattern.test(month) && visible(month)) byMonth.set(month, new Map());
    }
    // Read date-misaligned historical rows in their actual month without rewriting or deleting.
    for (const row of assignments) {
        if (!validDate(row.date)) continue;
        const month = row.date.slice(0, 7);
        if (!visible(month)) continue;
        if (!byMonth.has(month)) byMonth.set(month, new Map());
        const meetings = byMonth.get(month);
        const key = row.date + '|' + row.type;
        const correctBoard = monthById.get(row.board_id) === month;
        const previous = meetings.get(key);
        if (previous && (previous.correctBoard || !correctBoard)) continue;
        const id = String(row.coordinator_id || '');
        const snapshot = month.slice(0, 4) < today.slice(0, 4) ? snapshots.get(key + '|' + id) : null;
        meetings.set(key, { correctBoard, assignment: {
            date: row.date, coordinatorId: id, coordinatorName: snapshot || names.get(id) || '',
            type: row.type, joined: !!row.is_joined, youthSunday: !!row.is_youth_sunday
        }});
    }
    return [...byMonth].sort(([a],[b]) => a.localeCompare(b)).map(([month, rows]) => ({
        month, assignments: [...rows.values()].map(v => v.assignment).sort((a,b) => a.date.localeCompare(b.date))
    }));
}
async function readLeadSnapshots(sb) {
    try {
        return await allRows(() => sb.from('lead_logs').select('date,type,coordinator_id,coordinator_name').order('date').order('type'));
    } catch (error) {
        // Deployed legacy databases may not have this optional table yet.
        // The boards and assignments are the source of truth, not the snapshots.
        if (error?.code === 'PGRST205' || error?.code === '42P01') return [];
        throw error;
    }
}
async function readBoards(sb, { publicOnly = false, activeOnly = false, now = new Date() } = {}) {
    const today = churchDate(now);
    const [boards, assignments, coords, logs] = await Promise.all([
        allRows(() => sb.from('boards').select('id,month_start').order('month_start')),
        allRows(() => sb.from('assignments').select('id,board_id,date,type,coordinator_id,is_joined,is_youth_sunday').order('date').order('id')),
        allRows(() => sb.from('coordinators').select('id,name').order('id')),
        publicOnly || activeOnly ? [] : readLeadSnapshots(sb)
    ]);
    const result = assembleBoards(boards, assignments, coords, logs, today, publicOnly);
    return activeOnly ? result.filter(b => b.month.slice(0, 4) >= today.slice(0, 4)) : result;
}
module.exports = { churchDate, nextMonth, validateWritableBoards, readBoards, assembleBoards };
