-- 03: Private uploads storage bucket (all file reads/writes are proxied and authorized by /api/public/uploads)
INSERT INTO storage.buckets (id, name, public)
VALUES ('uploads', 'uploads', false)
ON CONFLICT (id) DO UPDATE SET public = false;

-- Ensure no direct browser read/write policies exist on storage.objects for the private uploads bucket
DROP POLICY IF EXISTS "Anyone can view uploads" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can upload files to uploads" ON storage.objects;
