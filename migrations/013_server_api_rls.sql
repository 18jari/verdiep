-- The server API filters rows by the shared collection key and uses the
-- database owner connection. Let that server-side role perform its queries.
ALTER TABLE public.kompas_collections NO FORCE ROW LEVEL SECURITY;
