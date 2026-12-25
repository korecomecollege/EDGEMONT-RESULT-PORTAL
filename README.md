# EDGEMONT INTERNATIONAL SCHOOL — Result Portal

Independent result management application for Edgemont International School.

## Academic structure
- Junior Secondary: JSS1, JSS2 and JSS3. No arms or departments.
- Senior Secondary: SS1, SS2 and SS3. No arms; each class is separated into Science, Arts and Commercial.

## Core features
- Student admission numbers generated in the format EDGEMONT00001.
- Student PIN-based result access.
- Teacher subject assignments, draft score entry and result submission.
- Administrator review, approval and publication.
- Class-teacher assignment and comments.
- Class-specific subject allocation and submission monitoring.
- Student result downloads and class broadsheets.

## Setup
1. Create a dedicated Edgemont MySQL-compatible database (TiDB Cloud is supported).
2. Copy `.env.example` to `.env` and provide Edgemont-only credentials and a unique JWT secret.
3. Import `database/schema.sql` into the Edgemont database.
4. Create Edgemont's subject catalog in Admin > Subject management. Allocate subjects to the relevant SS departments, then configure each class in Class-specific subject allocation. JSS subjects are allocated directly by class.\n5. Install dependencies with `npm install`.
6. Create the first administrator from a trusted local terminal with `npm run create-admin`; choose a unique username and a strong password of at least 12 characters.
7. Start locally with `npm start`.

Never use credentials, databases, backups, or production infrastructure belonging to another school. Do not commit `.env`, student records, database dumps, or private credentials.

## Finance Portal (manual payment release)
The Finance Portal is available at `/finance.html` as a dedicated workspace for Admin accounts only. Finance access is enforced on the page and every Finance API endpoint. Teachers and students cannot access Finance functions. Its database foundation is provided by `database/migrations/20261224_finance_foundation.sql`; apply this migration to the dedicated `edgemont_results` database after taking a backup. The migration adds fee categories and class/session/term fee structures, student bills and line items, manually recorded payments, bill allocations, receipt numbering and finance audit logs, 

The first release records every payment manually. Supported methods are Cash, Transfer and POS. The database includes provider-neutral gateway event storage, but no specific Nigerian payment gateway has been connected or verified yet. Parents do not need access to the school portal to pay. The Admin records the payment after checking the cash received, POS confirmation or the school's actual bank transaction records. A transfer screenshot or alert alone is not proof of settlement.

The Finance Portal generates a unique payment reference and receipt number automatically; staff must not type either value. Staff enter the actual transaction date and time. `paid_at` stores that transaction timestamp, `paid_date` supports date-based reporting, and `recorded_at` separately records when the payment was entered. All manually recorded timestamps use Africa/Lagos local time. Transfer entries require the originating bank and bank transaction reference. Confirmed payments are not to be deleted; corrections must be represented by reversals or adjustments with an audit record.

The Finance Dashboard calculates today's confirmed collections from `payments` using the transaction date and display the daily total prominently at the top, with a breakdown by Cash, Transfer and POS. The calculation must include confirmed partial payments and exclude pending, failed or reversed payments. Use the school's local date (Africa/Lagos) to determine today. Paystack and automatic bank reconciliation are outside the first-release scope and may be added later.

## Deployment
Deploy this repository as a separate application with its own environment variables and database. The application serves the frontend and API from the same origin.

## Automated validation
GitHub Actions checks dependency installation, JavaScript syntax, and Express application loading on pushes to the adaptation branch and on pull requests.

Dependency remediation is tracked in the dedicated GitHub Actions workflow.
