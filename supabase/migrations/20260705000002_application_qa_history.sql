-- Archive of previous "request more info" rounds, so asking a follow-up question
-- never discards the applicant's earlier answer. The active round still lives in
-- info_request_question / info_requested_at / applicant_reply / applicant_replied_at;
-- requestApplicationInfo pushes the current round in here before overwriting it
-- with a new question, whenever one is already pending or answered.

ALTER TABLE public.artist_applications
  ADD COLUMN IF NOT EXISTS info_request_history JSONB NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.artist_applications.info_request_history IS
  'Archive of previous question/reply rounds, oldest first. Each element:
   { question, askedAt, reply, repliedAt }.';
