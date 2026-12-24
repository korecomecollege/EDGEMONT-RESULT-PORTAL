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

## Finance module (foundation)
The Finance Portal is being added as an integrated module in the Edgemont administrator workspace. Its database foundation is provided by `database/migrations/20261224_finance_foundation.sql`; apply this migration to the dedicated `edgemont_results` database after taking a backup. The migration adds fee categories and class/session/term fee structures, student bills and line items, manual/online payment records, bill allocations, receipt numbering, gateway webhook idempotency records, finance audit logs, and the `FinanceOfficer` account role.

The finance ledger is designed for NGN. Online gateway credentials and provider webhooks will be configured separately; do not store gateway secret keys in source control. A payment is not considered paid until the server verifies the gateway result. Confirmed transactions are not to be deleted; corrections must be represented by reversals or adjustments with an audit record.

## Deployment
Deploy this repository as a separate application with its own environment variables and database. The application serves the frontend and API from the same origin.

## Automated validation
GitHub Actions checks dependency installation, JavaScript syntax, and Express application loading on pushes to the adaptation branch and on pull requests.

Dependency remediation is tracked in the dedicated GitHub Actions workflow.
