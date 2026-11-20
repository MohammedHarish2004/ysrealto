# Y's Rialto — Managing System

A modern, high-precision property rental billing, co-owner revenue distribution, and accounting application designed specifically for commercial and residential property management (such as **Y's Rialto**).

---

## 1. What This Software Does

The application streamlines property rental management across co-owned real estate:

* **Multi-Owner Rental Splitting:** Automatically distributes tenant rent equally or proportionally across active property co-owners, generating individualized owner invoices with dedicated bank account details and permanent suffix numbers (e.g., `301P`, `301S`, `301M`, `301H`, `301Y`).
* **Automated & Manual Invoicing:** One-click batch generation of monthly rental invoices with automated due date calculation, line item catalogs, and GST/maintenance splits.
* **Digital Signature Certificate (DSC) Signing:** Direct integration with Windows USB cryptographic hardware tokens (e.g., **PROXKey**, ePass2003) to digitally sign PDF invoices according to legal standards.
* **Payments & TDS Ledger:** Records tenant receipts with support for Section 194I TDS deductions (e.g., 10% / 2%), maintaining customer ledgers, credit tracking, and sequential payment receipts.
* **Automated Email Dispatch:** Sends branded invoice and receipt PDFs directly to tenants via SMTP with bulk queuing and delivery logging.
* **Real-time Financial Dashboard & Reports:** Live SQLite analytics with revenue metrics, outstanding aging, customer ledgers, owner disbursement statements, and monthly tax summaries with Excel/PDF exports.
* **Database & File Backups:** One-click full ZIP backups containing the SQLite database, invoices, and receipts, with safe restoration mechanisms.
* **Office LAN Sharing:** Runs on `0.0.0.0:5000`, enabling team members across the office local network to access and use the system simultaneously from their browsers.

---

## 2. Tech Stack

### Desktop Application
* **Framework:** [Electron](https://www.electronjs.org/) (v45+)
* **Packaging:** `electron-builder` with custom NSIS installer target
* **Embedded Runtime:** Portable Node.js runtime bundled directly into installer

### Frontend
* **Framework:** React 19 (Vite)
* **Styling:** Tailwind CSS (Navy & Clean Accounting Theme)
* **Routing:** React Router DOM (v7)
* **Icons:** Lucide React
* **State & Networking:** React Context & Native Fetch API

### Backend Server
* **Runtime:** Node.js (v24.x)
* **Server Framework:** Express.js (ES Modules)
* **Database:** SQLite3 with Foreign Keys & WAL (Write-Ahead Logging) mode
* **Financial Precision:** Strict integer paise math (prevents floating-point rounding errors)
* **PDF Engine:** PDFKit & `pdf-lib` with custom vector styling and fonts
* **Email Service:** Nodemailer (SMTP with secure TLS attachments)
* **DSC Signer:** Native Windows PowerShell PKI crypto bridge for USB smartcard tokens

---

## 3. Project Directory Structure

```
Y-Rialto/
├── build/                     # Application icons (icon.ico, icon.png, icon_logo.png)
├── client/                    # React frontend application
│   ├── public/                # Static public assets (brand logos)
│   ├── src/
│   │   ├── components/        # Reusable UI components (Buttons, Modals, Cards, Tables)
│   │   ├── context/           # Auth and Toast notification state
│   │   ├── layouts/           # Main navigation layout
│   │   ├── pages/             # Modules: Dashboard, Invoices, Receipts, TDS, Reports, etc.
│   │   ├── services/          # API client
│   │   └── utils/             # Currency and date formatters
│   └── package.json
├── server/                    # Express backend & SQLite storage
│   ├── assets/                # Logos and fonts for PDF generation
│   ├── controllers/           # API controllers for all modules
│   ├── database/              # SQLite migrations and db connector
│   ├── routes/                # Express API route endpoints
│   ├── scripts/               # PowerShell DSC token signing scripts
│   ├── storage/               # Local persistence (db, invoices, receipts, backups)
│   ├── utils/                 # PDF generators, email dispatcher, token detector
│   └── package.json
├── Ys Rialto EXE/             # Output folder for compiled Windows .exe installer
├── main.js                    # Electron main desktop process
├── preload.cjs                # Electron preload bridge
├── package.json               # Root project scripts & electron-builder configuration
└── README.md
```

---

## 4. Development & Running

### Prerequisites
* **Node.js:** v18 or higher (v24 recommended)
* **npm:** v9 or higher
* **OS:** Windows 10 / 11 (required for USB DSC signing)

### Quick Start for Development

1. **Install root and subproject dependencies:**
   ```bash
   npm install
   npm --prefix server install
   npm --prefix client install
   ```

2. **Run in Web Browser Mode:**
   * Start Backend (Terminal 1):
     ```bash
     npm run server:dev
     ```
   * Start Frontend (Terminal 2):
     ```bash
     npm run client
     ```
   * Access web app at `http://localhost:5173`.

3. **Run as Desktop App (Development):**
   ```bash
   npm start
   ```

---

## 5. Building the Standalone Windows Installer (.EXE)

The application can be compiled into a single self-contained Windows setup installer (`.exe`) that can be distributed and installed on any Windows computer **without requiring Node.js to be pre-installed**.

### Step 1: Build the Installer
From the project root directory, run:
```bash
npm run dist
```

### What This Command Does Behind the Scenes:
1. **`npm run prepare:node`**: Copies the host Node.js runtime into `bin/node.exe` to bundle a dedicated, isolated server runtime inside the application.
2. **`npm run build:client`**: Runs Vite production build to compile and optimize React JSX into `client/dist`.
3. **`electron-builder`**: 
   * Packages the Electron desktop shell, backend server, and client bundles.
   * Embeds your custom high-resolution application icons (`build/icon.ico`).
   * Builds the NSIS setup executable with desktop and start menu shortcuts.

### Output Location:
Once the build completes, your ready-to-distribute installer will be located at:
```
Ys Rialto EXE\Y's Rialto Setup 1.0.0.exe
```

### Installing on Target PCs:
1. Double-click `Y's Rialto Setup 1.0.0.exe`.
2. Select your installation destination and click **Install**.
3. Launch **Y's Rialto** from the desktop shortcut. The desktop app starts the background server automatically and opens the dashboard.

---

## 6. LAN (Office Network) Multi-Device Access

The desktop application starts its backend server bound to `0.0.0.0:5000`. This allows team members on other PCs, laptops, or tablets connected to the same office Wi-Fi or local area network to use the system simultaneously.

1. Find the local IP address of the host machine running the desktop app:
   * Open Command Prompt and type:
     ```cmd
     ipconfig
     ```
   * Look for the **IPv4 Address** (e.g., `192.168.1.45`).
2. On any other computer or mobile device on the same network, open a web browser and navigate to:
   ```
   http://192.168.1.45:5000
   ```
3. All changes made from any LAN device sync instantly to the central SQLite database on the host machine.
