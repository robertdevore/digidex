CREATE INDEX IF NOT EXISTS records_due ON records(workspace,json_extract(data,'$.fields.due_date'));
CREATE INDEX IF NOT EXISTS records_follow_up ON records(workspace,json_extract(data,'$.fields.follow_up'));
CREATE INDEX IF NOT EXISTS records_review ON records(workspace,json_extract(data,'$.fields.review_date'));
CREATE INDEX IF NOT EXISTS records_status ON records(workspace,json_extract(data,'$.status'));
PRAGMA user_version=2;
