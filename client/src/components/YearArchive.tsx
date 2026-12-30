import { useState } from 'react';
import type { Coordinator, MonthlyBoard } from '../utils/scheduler';
import { archiveYears } from '../utils/calendar';
import AnnualAnalytics from './AnnualAnalytics';

export default function YearArchive({ boards, coordinators, today }: {
    boards: MonthlyBoard[]; coordinators: Coordinator[]; today: string;
}) {
    const years = archiveYears(boards, today.slice(0, 4));
    const [selection, setSelection] = useState('');
    const year = years.includes(selection) ? selection : years[0];
    const archived = boards.filter(b => b.month.startsWith(year + '-')).sort((a,b) => a.month.localeCompare(b.month));
    return (
        <section className="space-y-6">
            <div className="bg-ifa-card border border-gray-800 rounded-3xl p-6">
                <h3 className="text-xl font-bold text-ifa-gold">Annual Archives</h3>
                <p className="text-gray-400 mt-2">Previous years are retained automatically and are read-only. Current and future programming remain on the Boards tab.</p>
                {years.length > 0 ? (
                    <label className="block mt-4 text-sm font-bold">
                        Archive year
                        <select className="ml-3 bg-ifa-dark border border-gray-700 rounded-xl p-2" value={year} onChange={e => setSelection(e.target.value)}>
                            {years.map(y => <option key={y} value={y}>{y}</option>)}
                        </select>
                    </label>
                ) : <p className="mt-4 text-gray-400">No previous-year boards have been recorded yet.</p>}
            </div>
            {year && <>
                <AnnualAnalytics boards={archived} coordinators={coordinators} year={year} today={today} />
                {archived.map(board => (
                    <div key={board.month} className="bg-ifa-card border border-gray-800 rounded-3xl p-6 overflow-x-auto">
                        <h4 className="font-bold text-lg text-ifa-gold mb-3">{new Date(board.month + '-01T00:00:00Z').toLocaleDateString(undefined, {month:'long',year:'numeric',timeZone:'UTC'})}</h4>
                        <table className="w-full text-left text-sm">
                            <thead><tr className="text-gray-400 border-b border-gray-800"><th className="py-2">Date</th><th>Service</th><th>Coordinator / status</th></tr></thead>
                            <tbody>{board.assignments.map(a => (
                                <tr key={a.date + a.type} className="border-b border-gray-800/50">
                                    <td className="py-2">{a.date}</td><td>{a.type}</td>
                                    <td>{a.joined ? 'Joined Service' : a.youthSunday ? 'Youth Sunday' : a.coordinatorName || (a.coordinatorId ? 'Unknown coordinator' : 'Unassigned')}</td>
                                </tr>
                            ))}</tbody>
                        </table>
                        {board.assignments.length === 0 && <p className="text-gray-400 mt-3">No assignments recorded.</p>}
                    </div>
                ))}
            </>}
        </section>
    );
}
