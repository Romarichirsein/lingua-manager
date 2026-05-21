-- Canonicalize legacy transaction statuses.
-- Temporary compatibility in code still maps PAID -> SUCCESS,
-- but this migration normalizes persisted historical rows.

UPDATE "PaymentTransaction"
SET "status" = 'SUCCESS'
WHERE UPPER("status") = 'PAID';

