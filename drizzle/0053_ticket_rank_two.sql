CREATE UNIQUE INDEX hub_ticket_origin_action
 ON hub_tickets(json_extract(data,'$.parentAction.ticketId'), json_extract(data,'$.parentAction.actionId'))
 WHERE json_extract(data,'$.parentAction.ticketId') IS NOT NULL;
--> statement-breakpoint
CREATE TRIGGER hub_ticket_prevent_child_reopen
 BEFORE UPDATE OF data ON hub_tickets
 WHEN json_extract(OLD.data,'$.status')='Clôturé' AND json_extract(NEW.data,'$.status')<>'Clôturé'
 AND EXISTS (
  SELECT 1 FROM hub_tickets parent WHERE parent.id=json_extract(OLD.data,'$.parentAction.ticketId')
  AND (json_extract(parent.data,'$.status')='Clôturé' OR COALESCE(json_extract(parent.data,'$.archivedAt'),'')<>'')
 )
BEGIN
 SELECT RAISE(ABORT,'TICKET_PARENT_CLOSED');
END;
--> statement-breakpoint
CREATE TRIGGER hub_ticket_require_closed_children
 BEFORE UPDATE OF data ON hub_tickets
 WHEN json_extract(NEW.data,'$.status')='Clôturé' AND EXISTS (
  SELECT 1 FROM json_each(NEW.data,'$.actions') action
  WHERE action.value->>'childTicketId' IS NOT NULL AND action.value->>'done' IS NOT 1
 )
BEGIN
 SELECT RAISE(ABORT,'TICKET_CHILD_OPEN');
END;
--> statement-breakpoint
CREATE TRIGGER hub_ticket_protect_link_rh
 BEFORE UPDATE OF data ON hub_tickets
 WHEN (EXISTS (SELECT 1 FROM json_each(NEW.data,'$.teams') WHERE value='rh'))
  <> (EXISTS (SELECT 1 FROM json_each(OLD.data,'$.teams') WHERE value='rh'))
 AND (json_extract(OLD.data,'$.parentAction.ticketId') IS NOT NULL
  OR EXISTS (SELECT 1 FROM json_each(OLD.data,'$.actions') WHERE value->>'childTicketId' IS NOT NULL))
BEGIN
 SELECT RAISE(ABORT,'TICKET_LINK_RH');
END;
--> statement-breakpoint
CREATE TRIGGER hub_ticket_sync_origin_action
 AFTER UPDATE OF data ON hub_tickets
 WHEN json_extract(NEW.data,'$.parentAction.ticketId') IS NOT NULL AND (
  (json_extract(NEW.data,'$.status')='Clôturé') IS NOT (json_extract(OLD.data,'$.status')='Clôturé')
  OR json_extract(NEW.data,'$.pilot') IS NOT json_extract(OLD.data,'$.pilot')
  OR json_extract(NEW.data,'$.due') IS NOT json_extract(OLD.data,'$.due')
 )
BEGIN
 UPDATE hub_tickets SET data=json_set(data,'$.actions',json((
  SELECT json_group_array(json(CASE WHEN action.value->>'id'=json_extract(NEW.data,'$.parentAction.actionId')
   AND action.value->>'childTicketId'=NEW.id THEN json_set(action.value,
    '$.done',json(CASE WHEN json_extract(NEW.data,'$.status')='Clôturé' THEN 'true' ELSE 'false' END),
    '$.pilot',json_extract(NEW.data,'$.pilot'),'$.due',json_extract(NEW.data,'$.due'))
   ELSE action.value END)) FROM json_each(hub_tickets.data,'$.actions') action
 ))),revision=revision+1,updated_at=NEW.updated_at
 WHERE id=json_extract(NEW.data,'$.parentAction.ticketId') AND EXISTS (
  SELECT 1 FROM json_each(hub_tickets.data,'$.actions') action
  WHERE action.value->>'id'=json_extract(NEW.data,'$.parentAction.actionId') AND action.value->>'childTicketId'=NEW.id
 );
END;
