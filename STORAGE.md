# Storage recovery

Use a dedicated Supabase project. Run supabase.sql in its SQL editor. Keep the secret API key server-side. Set KG_SUPABASE_URL and KG_SUPABASE_SECRET_KEY in the ignored local .env.local file. Never publish the file or the originals directory.

Run `node --env-file=.env.local originals/restore.cjs` from the private workstation. It uploads processed JPEGs first, then publishes the catalogue. Keep the generated private plan for retries. Check the photo count before adding both variables to Vercel and redeploying. A partial configuration fails closed. Without either variable the app uses Blob.

Keep registration paused until recovery. Once Blob is readable, stop writes on both sides and supply BLOB_READ_WRITE_TOKEN privately to the local process. Run node --env-file=.env.local migrate-profiles.cjs. Verify counts against the source, confirm owner access and reconcile conflicts manually. This copies profiles, owner ID, rankings and practice scores without overwriting existing rows. Active rooms and daily sets reference old photo IDs and are excluded. Switch over on a fresh game day in India after the last old daily game. Set KG_ACCOUNTS_RESTORED=yes only after checking the recovered profiles. Redeploy and test login, daily play, photos and multiplayer. Keep the original store intact.
