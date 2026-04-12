-- Fix tally card RLS policies to work with app user IDs passed in created_by/recorded_by.
-- Run this in Supabase SQL editor for existing environments.

ALTER TABLE public.tally_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tally_entries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated users to read tally cards" ON public.tally_cards;
DROP POLICY IF EXISTS "Allow head office staff to create tally cards" ON public.tally_cards;
DROP POLICY IF EXISTS "Allow card creator to update tally cards" ON public.tally_cards;

CREATE POLICY "Allow authenticated users to read tally cards"
  ON public.tally_cards FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Allow head office staff to create tally cards"
  ON public.tally_cards FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.qcc_users qu
      JOIN public.user_roles ur ON qu.role_id = ur.id
      WHERE qu.id = created_by
      AND ur.name IN (
        'Admin',
        'Head Office Central Stores Keeper',
        'Regional Store Keeper',
        'District Store Keeper',
        'District Officer'
      )
    )
  );

CREATE POLICY "Allow card creator to update tally cards"
  ON public.tally_cards FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.qcc_users qu
      JOIN public.user_roles ur ON qu.role_id = ur.id
      WHERE qu.id = tally_cards.created_by
      AND ur.name IN (
        'Admin',
        'Head Office Central Stores Keeper',
        'Regional Store Keeper',
        'District Store Keeper',
        'District Officer'
      )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.qcc_users qu
      JOIN public.user_roles ur ON qu.role_id = ur.id
      WHERE qu.id = created_by
      AND ur.name IN (
        'Admin',
        'Head Office Central Stores Keeper',
        'Regional Store Keeper',
        'District Store Keeper',
        'District Officer'
      )
    )
  );

DROP POLICY IF EXISTS "Allow authenticated users to read tally entries" ON public.tally_entries;
DROP POLICY IF EXISTS "Allow head office staff to create tally entries" ON public.tally_entries;

CREATE POLICY "Allow authenticated users to read tally entries"
  ON public.tally_entries FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Allow head office staff to create tally entries"
  ON public.tally_entries FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.qcc_users qu
      JOIN public.user_roles ur ON qu.role_id = ur.id
      WHERE qu.id = recorded_by
      AND ur.name IN (
        'Admin',
        'Head Office Central Stores Keeper',
        'Regional Store Keeper',
        'District Store Keeper',
        'District Officer'
      )
    )
  );
