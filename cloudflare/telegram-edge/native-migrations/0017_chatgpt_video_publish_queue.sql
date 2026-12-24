-- Add a short-lived source URL for owner-requested video posts.
-- The Worker clears this field on every terminal outcome; it is never logged.
ALTER TABLE native_chatgpt_publish_queue
ADD COLUMN video_url TEXT CHECK (
    video_url IS NULL OR length(video_url) BETWEEN 1 AND 2048
);
