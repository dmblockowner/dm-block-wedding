      -- =====================================================================
      --  Wedding photography website: database and storage setup
      --  Run this whole file in Supabase > SQL Editor. Safe to run again.
      -- =====================================================================


      -- 1. TABLES -----------------------------------------------------------

      create table if not exists public.photos (
        id          uuid        primary key default gen_random_uuid(),
        title       text        not null default '',
        category    text        not null check (category <> ''),
        image_url   text        not null,
        file_path   text        not null unique,
        created_at  timestamptz not null default now()
      );

      create table if not exists public.admins (
        user_id uuid primary key references auth.users (id) on delete cascade
      );

      create index if not exists photos_created_at_idx
        on public.photos (created_at desc);


      -- 2. PERMISSIONS ------------------------------------------------------
      -- Newer Supabase projects do not expose new tables automatically,
      -- so we grant exactly what the website needs.

      revoke all on public.photos, public.admins from anon, authenticated;

      grant usage on schema public to anon, authenticated;
      grant select on public.photos to anon, authenticated;
      grant insert, update, delete on public.photos to authenticated;
      grant select on public.admins to authenticated;
      grant all on public.photos, public.admins to service_role;


      -- 3. ROW LEVEL SECURITY ON TABLES -------------------------------------

      alter table public.photos enable row level security;
      alter table public.admins enable row level security;

      -- A logged-in user can only see their own row in "admins".
      -- Nobody can add admins from the website.
      drop policy if exists "admins_read_own" on public.admins;
      create policy "admins_read_own" on public.admins
        for select to authenticated
        using (user_id = (select auth.uid()));

      drop policy if exists "photos_public_read" on public.photos;
      create policy "photos_public_read" on public.photos
        for select to anon, authenticated
        using (true);

      drop policy if exists "photos_admin_insert" on public.photos;
      create policy "photos_admin_insert" on public.photos
        for insert to authenticated
        with check (exists (
          select 1 from public.admins a where a.user_id = (select auth.uid())
        ));

      drop policy if exists "photos_admin_update" on public.photos;
      create policy "photos_admin_update" on public.photos
        for update to authenticated
        using (exists (
          select 1 from public.admins a where a.user_id = (select auth.uid())
        ))
        with check (exists (
          select 1 from public.admins a where a.user_id = (select auth.uid())
        ));

      drop policy if exists "photos_admin_delete" on public.photos;
      create policy "photos_admin_delete" on public.photos
        for delete to authenticated
        using (exists (
          select 1 from public.admins a where a.user_id = (select auth.uid())
        ));


      -- 4. STORAGE BUCKET ---------------------------------------------------
      -- Public bucket: anyone with a photo's link can view it.
      -- Limits: 5 MB per file, images only.

      insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
      values ('gallery', 'gallery', true, 5242880,
              array['image/jpeg', 'image/png', 'image/webp'])
      on conflict (id) do update
        set public             = excluded.public,
            file_size_limit    = excluded.file_size_limit,
            allowed_mime_types = excluded.allowed_mime_types;


      -- 5. STORAGE SECURITY -------------------------------------------------
      -- Visitors view photos through public links, so they need no policy.
      -- Only admins can list, upload, replace or delete files.

      drop policy if exists "gallery_admin_select" on storage.objects;
      create policy "gallery_admin_select" on storage.objects
        for select to authenticated
        using (bucket_id = 'gallery' and exists (
          select 1 from public.admins a where a.user_id = (select auth.uid())
        ));

      drop policy if exists "gallery_admin_insert" on storage.objects;
      create policy "gallery_admin_insert" on storage.objects
        for insert to authenticated
        with check (bucket_id = 'gallery' and exists (
          select 1 from public.admins a where a.user_id = (select auth.uid())
        ));

      drop policy if exists "gallery_admin_update" on storage.objects;
      create policy "gallery_admin_update" on storage.objects
        for update to authenticated
        using (bucket_id = 'gallery' and exists (
          select 1 from public.admins a where a.user_id = (select auth.uid())
        ))
        with check (bucket_id = 'gallery' and exists (
          select 1 from public.admins a where a.user_id = (select auth.uid())
        ));

      drop policy if exists "gallery_admin_delete" on storage.objects;
      create policy "gallery_admin_delete" on storage.objects
        for delete to authenticated
        using (bucket_id = 'gallery' and exists (
          select 1 from public.admins a where a.user_id = (select auth.uid())
        ));


      -- 6. MAKE YOURSELF ADMIN ----------------------------------------------
      -- First create the user in Authentication > Users.
      -- Then run ONLY the lines below, after removing the "--" at the start
      -- of each and putting in your own email.

      -- insert into public.admins (user_id)
      -- select id from auth.users where email = 'you@example.com'
      -- on conflict do nothing;
