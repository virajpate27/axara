-- Step 1 of 2: add the 'developer' role.
-- (A new enum value cannot be used in the same transaction that adds it,
--  so everything that uses it lives in the next migration.)
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'developer';
