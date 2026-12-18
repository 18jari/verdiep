-- Reference snapshot only. The versioned files in migrations/ are authoritative.
DO $$ BEGIN
  CREATE ROLE authenticated NOLOGIN;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE SCHEMA IF NOT EXISTS auth;

CREATE OR REPLACE FUNCTION auth.user_id()
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    NULLIF(current_setting('request.jwt.claim.sub', true), ''),
    NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
  )
$$;

CREATE TABLE IF NOT EXISTS public.kompas_collections (
  user_id text NOT NULL,
  collection text NOT NULL CHECK (collection IN (
    'articles','customers','suppliers','stock','purchaseOrders',
    'purchaseLines','salesOrders','salesLines','invoices','payments'
  )),
  data jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(data) = 'array'),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, collection)
);

ALTER TABLE public.kompas_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kompas_collections FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS kompas_owner_only ON public.kompas_collections;
CREATE POLICY kompas_owner_only ON public.kompas_collections
  FOR ALL TO authenticated
  USING (user_id = auth.user_id())
  WITH CHECK (user_id = auth.user_id());

REVOKE ALL ON public.kompas_collections FROM PUBLIC;
GRANT USAGE ON SCHEMA public, auth TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.kompas_collections TO authenticated;
GRANT EXECUTE ON FUNCTION auth.user_id() TO authenticated;
