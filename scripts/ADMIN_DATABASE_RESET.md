# Admin Database Reset

This project uses the transactional reset SQL in scripts/reset-transactional-data.sql as the official admin reset source.

## What it resets

- Chemical transaction data
- Requisition data
- Approval workflow data
- Issuance data
- Transfer workflow data
- Confirmation data
- Messages, broadcast messages, message reads, and notification rows
- Related operational audit/workflow trail rows
- Chemical stock balances are reset to 0 (master stock rows stay)

## What it keeps

- Auth records and auth sessions
- Users (qcc_users)
- Roles (user_roles)
- Chemicals and other master inventory definitions
- Lookup/master tables (locations, regions, zones, suppliers, departments, etc.)

## Reset intent

The admin reset is designed to clear only operational transactions.
It must not remove identity data, role data, session data, chemicals, or lookup/configuration data.

## Admin command

Run interactive guarded mode:

npm run admin:reset-db

Run non-interactive mode:

npm run admin:reset-db -- --yes

## Requirements

- DATABASE_URL (or SUPABASE_DB_URL / POSTGRES_URL) must be set
- psql must be installed and available in PATH

## Safety

- The reset runner requires double confirmation unless --yes is passed
- SQL is executed with ON_ERROR_STOP=1
- Always take a backup before reset
