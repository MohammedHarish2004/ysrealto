# Y's rialto Managing System

A modern, simplified Zoho Books-style rental invoice and payment management application designed for managing property co-owners, corporate & individual tenants, monthly rental invoices, payments, TDS deductions, receipts, emails, reports, and database backups.

---

## 1. System Architecture & Tech Stack

### Frontend
- **Framework:** React 19 with Vite
- **Styling:** Tailwind CSS (Modern Navy & Light Accounting Theme)
- **Routing:** React Router DOM (v7)
- **Icons:** Lucide React
- **HTTP Client:** Fetch API (Native browser API – No Axios)
- **Format:** Pure JavaScript & JSX (No TypeScript)

### Backend
- **Runtime:** Node.js (v24.x)
- **Server:** Express.js with ES Modules (`"type": "module"`)
- **Database:** SQLite3 with Foreign Keys & WAL mode enabled
- **Financial Architecture:** Integer paise calculation for strict financial accuracy (No floating-point roundoff issues)
- **Currency:** Indian Rupees (INR – `₹`) throughout the application (Examples: `₹10,000.00`, `₹2,500.00`)

---

## 2. Seven Development Phases Plan

| Phase | Module | Scope | Status |
| :--- | :--- | :--- | :--- |
| **Phase 1** | **Project Setup & Dashboard** | Full layout, responsive dark navy sidebar, database schema, SQLite migrations, live Dashboard connected to real SQLite queries, 9 metric cards, 4 summary sections. | **COMPLETED & TESTED** |
| **Phase 2** | **Master Data** | Owners with single bank details text area, Line Items catalog, Customer line items with live equal distribution preview among active owners, permanent base invoice numbers (301, 302), and Master Activity Logs. | **COMPLETED & TESTED** |
| **Phase 3** | **Invoices** | Permanent invoice numbering (e.g., `301-P`, `301-S`), monthly cron & manual generation, PDF generation matching Y's Rialto format, regeneration logs. | *Pending Approval* |
| **Phase 4** | **Payments & Receipts** | Recording full/partial payments, TDS deduction tracking, sequential receipts, receipt PDF generation, balance calculation. | *Pending Approval* |
| **Phase 5** | **Email Management** | Nodemailer integration, bulk invoice PDF attachments, preview/confirmation before dispatch, delivery logs. | *Pending Approval* |
| **Phase 6** | **Settings & Backups** | Billing date preferences, starting invoice numbers, digital signature upload, automated daily & manual SQLite backups and safe restoration. | *Pending Approval* |
| **Phase 7** | **Reports & Final Testing** | Monthly, customer-wise, owner-wise, payment, TDS, and outstanding ledger reports with Excel and PDF exports. | *Pending Approval* |

---

## 3. Project Structure

```
Y-rialto-Managing-System/
├── client/
│   ├── public/
│   │   └── logo.jpg               # Y's Rialto official brand logo
│   ├── src/
│   │   ├── assets/
│   │   │   └── logo.jpg
│   │   ├── components/
│   │   │   ├── Badge.jsx          # Green (paid), Orange (pending), Red (overdue)
│   │   │   ├── Button.jsx         # Blue primary buttons, loading spinners
│   │   │   ├── Card.jsx           # Clean accounting cards
│   │   │   ├── ConfirmDialog.jsx  # Confirmation dialogs
│   │   │   ├── EmptyState.jsx     # Clean empty state presentations
│   │   │   ├── Loader.jsx         # Skeletons and spinners
│   │   │   └── StatCard.jsx       # 9 Metric cards
│   │   ├── context/
│   │   │   └── ToastContext.jsx   # Toast notifications system
│   │   ├── layouts/
│   │   │   └── MainLayout.jsx     # Dark navy sidebar & light header
│   │   ├── pages/
│   │   │   ├── Dashboard.jsx      # Phase 1 Live Dashboard
│   │   │   └── ModulePlaceholder.jsx # Phase locked status for upcoming modules
│   │   ├── services/
│   │   │   └── api.js             # Native Fetch API service
│   │   ├── utils/
│   │   │   └── currency.js        # INR currency & date formatters
│   │   ├── App.jsx                # Router configuration
│   │   ├── index.css              # Tailwind styling
│   │   └── main.jsx
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
│
├── server/
│   ├── config/
│   │   └── index.js               # Environment and path configurations
│   ├── controllers/
│   │   └── dashboardController.js # Real-time SQLite aggregate queries
│   ├── database/
│   │   ├── db.js                  # Promise-based SQLite3 wrapper with WAL
│   │   ├── migrate.js             # Automated migration runner
│   │   ├── migrations/
│   │   │   └── 001_initial_schema.sql # 17 required tables & indexes
│   │   └── ys_rialto.db           # SQLite database file
│   ├── routes/
│   │   ├── dashboardRoutes.js     # /api/dashboard/stats
│   │   └── index.js               # Health check and mounted routes
│   ├── storage/
│   │   ├── backups/
│   │   ├── email-attachments/
│   │   ├── invoices/
│   │   ├── receipts/
│   │   └── signatures/
│   ├── utils/
│   │   └── currency.js            # INR paise math helpers
│   ├── app.js                     # Express server entry point
│   ├── package.json
│   └── test-phase1.js             # Automated verification suite
│
├── package.json                   # Root package scripts
└── README.md
```

---

## 4. Installation & Quick Start

### Prerequisites
- **Node.js:** v18+ (tested on v24.22.1)
- **npm:** v9+

### 1. Install Dependencies
Dependencies have been installed in both `server/` and `client/`:
```bash
# Server dependencies
cd server
npm install

# Client dependencies
cd ../client
npm install
```

### 2. Database Migrations
Migrations run automatically when the Express server starts, or you can run them manually:
```bash
npm run migrate
```
This initializes all 17 tables and indexes in `server/database/ys_rialto.db`:
- `owners`, `customers`, `line_items`, `customer_line_items`, `customer_invoice_numbers`
- `invoices`, `invoice_items`, `payments`, `settings`, `email_logs`, `invoice_sequences`
- `backup_logs`, `customer_activity_logs`, `invoice_pdf_logs`, `receipt_pdf_logs`, `activity_logs`, `monthly_generation_logs`

### 3. Run Automated Tests
```bash
npm test
```
Validates:
- Integer paise financial conversion (`formatINR`)
- SQLite foreign key constraints (`PRAGMA foreign_keys = 1`)
- Table existence across all 17 modules
- Unseeded database zero-fake-records rule (all metrics return 0)
- Express `/api/health` and `/api/dashboard/stats` responses

### 4. Running the Application

**Terminal 1 - Backend Server (Port 5000):**
```bash
npm run server:dev
# Server will run at http://localhost:5000
```

**Terminal 2 - Frontend Client (Port 3000):**
```bash
npm run client
# Frontend will run at http://localhost:3000
```

---

## 5. Phase 1 Features Implemented & Verified

### Dashboard Cards (All 9 Required Cards Connected to SQLite):
1. **Total Owners:** Count of all registered owners + active owner count.
2. **Total Customers:** Count of registered tenant companies + active count.
3. **Total Invoices This Month:** Total invoices generated for current billing month + billing amount.
4. **Total Invoice Amount:** Cumulative all-time invoice amount in Indian Rupees (`₹`).
5. **Total Payments Received:** Cleared tenant payments.
6. **Total Outstanding:** Total uncollected balance across all invoices.
7. **Total TDS:** Total tax deducted at source.
8. **Pending Invoices:** Total unpaid or partially paid invoices.
9. **Overdue Invoices:** Invoices past due date requiring collection.

### Dashboard Sections (All 4 Required Sections):
1. **Recent Invoices:** Table displaying latest generated invoices with customer, owner, date, INR amount, and status badges.
2. **Recent Payments:** Table displaying latest receipts, payment mode (Bank Transfer, Cash, Cheque), amount received, and TDS.
3. **Upcoming Due Dates:** Prioritized list of upcoming payment deadlines.
4. **Monthly Invoice Summary:** Month-on-month summary of invoice count, total billed, collected, and outstanding.

### Design Standards Enforced:
- **Light Accounting Background:** Clean slate-50 canvas.
- **Dark Navy Sidebar:** Brand styling with Y's Rialto logo.
- **Blue Primary Buttons:** Modern, accessible interactive buttons.
- **Status Badges:** Green for Paid, Orange for Pending / Partially Paid, Red for Overdue.
- **Strict Financial Integrity:** All amounts computed with integer paise and formatted in Indian standard (`₹10,000.00`).
- **Zero Fake Data:** Clean unseeded database showing genuine zero counters.
