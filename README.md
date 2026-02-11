# GGIPL - Finance & Warehouse Management System

A comprehensive ERP-like solution for managing Purchase Orders, Invoices, Travel Expenses, and Warehouse operations. This system is built to handle complex financial workflows, including GST calculations, IRN generation (mocked), and strict audit logging.

## 🚀 Technology Stack

### Backend (`/api`)
- **Runtime**: Node.js
- **Framework**: Express.js
- **Database**: PostgreSQL
- **ORM**: Prisma
- **Language**: TypeScript
- **Authentication**: JWT & Bcrypt

### Frontend (`/web`)
- **Framework**: Next.js 14 (App Router)
- **Styling**: Tailwind CSS
- **Language**: TypeScript
- **Icons**: Lucide React

---

## 🛠️ Prerequisites

- **Node.js** (v18 or higher recommended)
- **PostgreSQL** (running locally or via a cloud provider)
- **npm** or **yarn**

---

## ⚙️ Installation & Setup

### 1. Database Setup
Ensure you have a PostgreSQL database running. Create a new database if needed.

### 2. Backend Setup (`/api`)

1. Navigate to the api directory:
   ```bash
   cd api
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Configure Environment Variables:
   Copy `.env.example` to `.env` and update the values.
   ```bash
   cp .env.example .env
   ```
   *Update `DATABASE_URL` with your PostgreSQL connection string.*

4. Initialize Database:
   ```bash
   npx prisma generate
   npx prisma migrate dev
   npx prisma db seed # (Optional: seeds initial data)
   ```

5. Start the Development Server:
   ```bash
   npm run dev
   ```
   *The API will run at `http://localhost:4000` by default.*

### 3. Frontend Setup (`/web`)

1. Navigate to the web directory:
   ```bash
   cd web
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Configure Environment Variables:
   Copy `.env.example` to `.env` and update the values.
   ```bash
   cp .env.example .env
   ```
   *Ensure `NEXT_PUBLIC_API_BASE_URL` points to your running backend (e.g., `http://localhost:4000/api`).*

4. Start the Development Server:
   ```bash
   npm run dev
   ```
   *The application will run at `http://localhost:3000`.*

---

## 📜 Key Scripts

### Backend (`/api`)
- `npm run dev`: Start development server (watch mode).
- `npm run build`: Compile TypeScript to JavaScript.
- `npm start`: Run the compiled production server.
- `npx prisma studio`: Open database GUI.

### Frontend (`/web`)
- `npm run dev`: Start Next.js development server.
- `npm run build`: Build for production.
- `npm start`: Start production server.

---

## 🚢 Deployment

### Backend
1. Build the project: `npm run build`
2. Set `NODE_ENV=production`
3. Run migrations: `npx prisma migrate deploy`
4. Start the server: `npm start`
*Process managers like PM2 are recommended for keeping the server alive.*

### Frontend
1. Build the project: `npm run build`
2. Start the Next.js server: `npm start`
*Can be deployed to Vercel, Netlify, or a VPS.*

---

## 🔒 System Freeze & Business Logic Rules

### Finance Freeze v1
- **Date**: 2026-02-08
- **Scope frozen**: Invoices, Credit Notes, Purchase Orders, Ledger, GST Summary

### System Notes
- **IRN Mocking**: IRN generation is currently mocked. Check `IRN_MODE` in `.env`.
- **Deletes**: Financial records can ONLY be deleted if they are in `DRAFT` status.
- **Cancellations**: Issued records (with IRN) must be `CANCELLED`, not deleted.
- **Immutability**: Post-issue edits are restricted to metadata only. Core financial data becomes immutable after issuance.
