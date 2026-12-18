CREATE POLICY kompas_owner_only ON public.kompas_collections
  FOR ALL TO authenticated
  USING (user_id = auth.user_id())
  WITH CHECK (user_id = auth.user_id())
