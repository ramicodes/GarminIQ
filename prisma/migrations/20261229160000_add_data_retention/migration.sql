-- Null keeps everything until the user deletes it, so existing accounts lose nothing.
ALTER TABLE "users" ADD COLUMN "retentionDays" INTEGER;
