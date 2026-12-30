# IFA Bonamoussadi Weekly Coordination Board

A high-aesthetic, automated platform for planning and managing church meeting coordinators for Friday (Prayer/Teaching) and Sunday services.

## ✨ Premium Features
- **Smart Scheduling**: 6-month automated planning using a weighted star credit system.
- **Star Credit Model**: Admin assigns stars to coordinators; one is consumed per assignment to ensure equitable rotation.
- **Visual Distinction**: High-contrast theme with Blue (Friday) and Gold (Sunday) meeting cards.
- **Share Board**: One-click "SHARE AS JPEG" feature to export the board for WhatsApp/social sharing.
- **Smart Shuffle**: Manual name overrides that cause monthly duplicates automatically trigger a shuffle for upcoming weeks to maintain fairness.
- **Admin Dashboard**: Secure control (KDave237) over 18 names, credits, and manual overrides.
- **Privacy**: Public view is restricted to the current and next month only.
- **Joined Service**: Toggle weeks as Joined Service to disable names.
- **Duplicate Prevention**: Real-time duplicate detection with auto-replacement or manual override, plus audit logging.

## 🛠️ Tech Stack
- **Frontend**: Vite + React + Tailwind CSS 4 (Advanced HSL color tokens)
- **Backend**: Express on Vercel Functions
- **Storage**: Supabase PostgreSQL (managed cloud database)
- **Export**: html-to-image (primary) with html2canvas fallback

## 🚀 Getting Started

### 1. Prerequisites
- Node.js (v18+)
- npm

### 2. Installation
```bash
# Clone the repository
cd IFA-Coordinators

# Install server dependencies
cd server
npm install

# Install client dependencies
cd ../client
npm install
```

### 3. Running the App
```bash
# Start the frontend (Port 5173)
cd ../client
npm run dev
```

### 4. Admin Access
- Navigate to `/login`
- **Password**: `KDave237`

## �️ Page Routes

| Route | Component | Description | Access |
|-------|-----------|-------------|--------|
| `/` | `PublicBoard` | Displays current and next month's coordination schedule with meeting cards for Friday (Prayer/Teaching) and Sunday services | Public |
| `/admin` | `AdminDashboard` | Full CRUD management for coordinators, board planning, star credits, manual assignments, month generation/regeneration, Joined Service toggles, and audit logs | Admin Only |
| `/admin` (not logged in) | `Login` | Password authentication form for admin access | Public (redirects to Admin after login) |

## �🔒 Constraints Logic
- **Monthly Exclusion**: A coordinator cannot be scheduled more than once in the same calendar month.
- **Weekly Shuffle**: A coordinator cannot handle both Friday and Sunday of the same week.
- **Weighting**: Candidates with more stars have a higher probability of being picked, ensuring those who haven't served recently are prioritized.
- **Duplicate Guard**: Prevents duplicate coordinator names in the same month and day-type, with immediate resolution options.

## 📦 Persistence
- Production data is stored in Supabase PostgreSQL.
- Ensure `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SERVICE_ROLE_KEY` are configured in environment.
### Audit Logs
- Recorded in `public.audit_logs` with action, resolution, trigger, month/date, type, and coordinator changes.
- Programmatic write via `/api/audit`.
### Lead Records
- Stored in `public.lead_logs` with unique `(date, type)` per meeting.
- Automatically updated whenever boards are saved (manual, toggle, or generation).

### Annual coordination archives

The year is determined by Africa/Douala (UTC+1). On January 1 the current
year's completed-meeting counters start at zero; past boards remain in the
admin **Archives** tab, grouped by year and read-only. Existing dates are the
archive keys, so no database migration, yearly maintenance job, data copy, or
deletion is required. Future months can still be prepared before January.
Joined services, youth Sundays, and unassigned or not-yet-completed meetings
do not increment coordinator counts. Star credits are unchanged by rollover.
Historical names use existing lead-log snapshots when available, otherwise the
current roster name. Legacy databases without the optional lead_logs table use
roster names; archives do not require creating that table. If the archive read
is unavailable, the dashboard loads current/future boards separately and shows
an archive warning rather than reporting an empty history. The public board
only shows the current and next month.

Run rollover tests from the repository root:

    node --experimental-strip-types --test tests/annual-archives.test.mjs

The API test uses a loopback-only fake database; it does not contact Supabase.
