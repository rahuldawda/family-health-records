-- STORY-117 (OD-036, OD-040): the server's switch for values without a check goes ON. Nothing else changes: the gate that downgrades a doubtful value to `pending`
-- (20261222080000, 20261222107000) is what it was, and values already stored as `pending` are not moved.
-- To turn it off again without a deploy, the service role runs: update app.settings set auto_accept_enabled = false;  (docs/architecture/auto-accept-floors.md, section 6)
update app.settings set auto_accept_enabled = true;
