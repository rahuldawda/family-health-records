-- Owner decision O1 (22 Dec 2026): "Auto-accept is fine if the app is confident of what it has read. If there is doubt (accuracy floor), manual confirmation remains."
-- The floors are in packages/core/src/extraction/thresholds.json, chosen from the golden run (docs/architecture/auto-accept-floors.md). This turns the server switch of
-- 20261222050000 (P-M1) on: from here the insert policy admits `auto_accepted` values with origin `parser`. It admits nothing else: a Gemini Nano value, a `confirmed` or
-- `rejected` insert, and every value of a client that is not the document's open upload are refused exactly as before, and clients still cannot read or write app.settings.
-- The floor itself is enforced on the device by routeValue (core); this switch is the server's own off button.
-- To turn auto-accept off again without a deploy: the service role runs `update app.settings set auto_accept_enabled = false;` (existing auto_accepted values stay, drawn as unverified).
update app.settings set auto_accept_enabled = true;
