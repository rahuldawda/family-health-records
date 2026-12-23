-- STORY-112 AC7 (security RQ1): the labels and the Activity entry follow a report only when it enters or leaves the Trash. A removal on request can re-date a report
-- that is already there (docs/ops/REMOVAL.md), and the old condition logged that as a `restore`. The trigger's condition is the only change.
drop trigger documents_trash_effects on public.documents;
create trigger documents_trash_effects after update of deleted_at on public.documents
  for each row when ((old.deleted_at is null) is distinct from (new.deleted_at is null)) execute function app.documents_trash_effects();
