CREATE TABLE IF NOT EXISTS public.kompas_collections (
  user_id text NOT NULL,
  collection text NOT NULL CHECK (collection IN (
    'articles','customers','suppliers','stock','purchaseOrders',
    'purchaseLines','salesOrders','salesLines','invoices','payments'
  )),
  data jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(data) = 'array'),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, collection)
)
