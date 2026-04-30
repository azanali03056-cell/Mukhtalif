# Mukhtalif Security Specification

## Data Invariants
1. A Transformation must be linked to a valid `userId`.
2. A user can only access their own Transformations.
3. `mode` must be either 'freelancer' or 'student'.
4. `input` length must be between 1 and 10,000 characters.
5. `timestamp` must be the server time.

## Dirty Dozen Payloads (Rejection Targets)
1. Write Transformation with someone else's `userId`.
2. Write Transformation with an invalid `mode` (e.g., 'admin').
3. Write Transformation without required fields.
4. Inject a 1MB string into the `input` field.
5. Attempt to update `userId` on existing Transformation.
6. Attempt to update `timestamp` on existing Transformation.
7. Read all Transformations (list) without filtering by `userId`.
8. Write User profile with an `isAdmin: true` field.
9. Attempt to delete another user's transformation.
10. Write transformation with future timestamp.
11. Read another user's transformation directly.
12. Write transformation with empty structuredOutput.
