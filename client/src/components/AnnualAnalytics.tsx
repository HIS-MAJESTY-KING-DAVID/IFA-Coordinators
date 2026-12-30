import type { Coordinator, MonthlyBoard } from '../utils/scheduler';
import { annualStats } from '../utils/calendar';

export default function AnnualAnalytics({ boards, coordinators, year, today }: {
    boards: MonthlyBoard[]; coordinators: Coordinator[]; year: string; today: string;
}) {
    const rows = annualStats(boards, coordinators, year, today);
    const total = rows.reduce((sum, row) => sum + row.count, 0);
    const max = Math.max(1, ...rows.map(row => row.count));
    return (
        <section className="bg-ifa-card border border-gray-800 rounded-3xl p-8 shadow-xl">
            <h3 className="text-xl font-bold text-ifa-gold mb-2">{year} Coordination Analytics</h3>
            <p className="text-gray-400 mb-4">{total} completed coordination meetings. Counts reset each January 1 (Douala time).</p>
            {rows.length === 0 && <p className="text-gray-400">No completed meetings recorded for this year.</p>}
            <div className="space-y-3">
                {rows.map(row => (
                    <div key={row.id} className="bg-ifa-dark/30 p-4 rounded-2xl border border-gray-800/50">
                        <div className="flex items-center justify-between mb-2">
                            <span className="font-bold text-white">{row.name}</span>
                            <span className="text-ifa-gold font-bold">{row.count} {row.count === 1 ? 'meeting' : 'meetings'}</span>
                        </div>
                        <div className="w-full h-2 bg-gray-800 rounded-full overflow-hidden mb-2">
                            <div className="h-full bg-gradient-to-r from-ifa-purple via-ifa-blue to-ifa-gold rounded-full"
                                 style={{ width: (row.count / max * 100) + '%' }} />
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {row.meetings.slice(0, 5).map(m => (
                                <span key={m.date + m.type} className="text-xs px-2 py-1 rounded bg-ifa-dark/50 text-gray-300">
                                    {m.type} {m.date}
                                </span>
                            ))}
                            {row.meetings.length > 5 && <span className="text-xs text-gray-400">+ {row.meetings.length - 5} more</span>}
                        </div>
                    </div>
                ))}
            </div>
        </section>
    );
}
