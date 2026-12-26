-- Add an optional, short-lived ZSky image URL to the existing ChatGPT-to-DANIK queue.
-- The Worker clears this field for every terminal outcome; it is never logged.
-- A row cannot carry both an image and a video URL.
ALTER TABLE native_chatgpt_publish_queue
ADD COLUMN image_url TEXT CHECK (
    image_url IS NULL OR (
      length(image_url) BETWEEN 1 AND 2048
      AND video_url IS NULL
    )
);
