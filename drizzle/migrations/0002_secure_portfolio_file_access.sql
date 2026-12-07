DROP POLICY IF EXISTS "Portfolio files are publicly readable" ON storage.objects;
CREATE POLICY "Portfolio owner can read files"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'portfolio-files'
  AND owner_id = (SELECT auth.uid()::text)
  AND lower(coalesce(auth.jwt() ->> 'email', '')) = 'kavyabairathlavath@gmail.com'
);

DROP POLICY IF EXISTS "Portfolio owner can upload files" ON storage.objects;
CREATE POLICY "Portfolio owner can upload files"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'portfolio-files'
  AND owner_id = (SELECT auth.uid()::text)
  AND lower(coalesce(auth.jwt() ->> 'email', '')) = 'kavyabairathlavath@gmail.com'
);

DROP POLICY IF EXISTS "Portfolio owner can replace files" ON storage.objects;
CREATE POLICY "Portfolio owner can replace files"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'portfolio-files'
  AND owner_id = (SELECT auth.uid()::text)
  AND lower(coalesce(auth.jwt() ->> 'email', '')) = 'kavyabairathlavath@gmail.com'
)
WITH CHECK (
  bucket_id = 'portfolio-files'
  AND owner_id = (SELECT auth.uid()::text)
  AND lower(coalesce(auth.jwt() ->> 'email', '')) = 'kavyabairathlavath@gmail.com'
);

DROP POLICY IF EXISTS "Portfolio owner can remove files" ON storage.objects;
CREATE POLICY "Portfolio owner can remove files"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'portfolio-files'
  AND owner_id = (SELECT auth.uid()::text)
  AND lower(coalesce(auth.jwt() ->> 'email', '')) = 'kavyabairathlavath@gmail.com'
);