# Wedding photography website: setup guide

## Files

| File | What it does |
|---|---|
| `index.html`, `style.css`, `script.js` | Public website |
| `animation.css`, `animation.js` | Petals, lights, rings and camera flash |
| `admin.html`, `admin.css`, `admin.js` | Photo upload and delete page |
| `supabase-config.js` | Your keys and business details |
| `setup.sql` | Database, storage and security rules |

## 1. Create the Supabase project
1. Go to https://supabase.com and sign up (free).
2. Click **New project**. Give it a name and a database password. Save the password.
3. Pick the region closest to your clients (for India, Mumbai).
4. Click **Create** and wait a few minutes. If you see a **Data API** option, keep it on.

## 2. Run setup.sql
1. In the left menu open **SQL Editor** and start a new query.
2. Open `setup.sql`, copy everything, paste it, and click **Run**.
3. If Supabase warns about "destructive operations", confirm. The script only replaces its own rules.
4. You should see "Success".

## 3. Create the admin user
1. Open **Authentication > Users**.
2. Click **Add user > Create new user**.
3. Enter your email and a strong password, tick **Auto Confirm User**, and create.

## 4. Add that user to "admins"
In **SQL Editor**, run this with your own email:

```sql
insert into public.admins (user_id)
select id from auth.users where email = 'you@example.com'
on conflict do nothing;

select email from auth.users where id in (select user_id from public.admins);
```

The result must show your email. If it is empty, the email is spelled differently from step 3.

## 5. Turn off new sign-ups
1. Open **Authentication > Sign In / Providers**.
2. Turn **off** "Allow new users to sign up" and save.
3. Keep the **Email** provider on. Keep anonymous sign-ins off.

## 6. Add your keys and details
1. In your project, click **Connect** at the top (or **Settings > API Keys**).
2. Copy the **Project URL** and the **publishable key** (starts with `sb_publishable_`).
3. Open `supabase-config.js` in any text editor and paste them in.
4. In the same file, fill in your studio name, phone, email, WhatsApp number and Instagram. Keep the quote marks.

**Never** use the secret key or service_role key.

Then edit `index.html` and replace:
- `[PHOTOGRAPHER NAME]`, `[X]`, `[CITY]` in the About section
- `[PRICE]` and the package contents (these are only examples; write what you really offer)
- the review placeholders, with real reviews your clients have allowed you to use. No reviews yet? Delete that block.

For your own photo, save it as `photographer.jpg` in the same folder (portrait shape, about 800 x 1000).

## 7. Test
1. Double-click `admin.html` and log in.
2. Upload two or three photos in different categories.
3. Double-click `index.html`. Check the photos, the filters and the full-screen view.
4. Fill in the enquiry form and check that WhatsApp opens with the details.
5. Tap the WhatsApp, Instagram, phone and email links.
6. Delete a test photo in the admin page, refresh the website, and check that it is gone.
7. Security check: in **Authentication > Users**, create a second user but do **not** add it to admins. Logging in with it must say "This account is not an admin". Delete that user afterwards.

## 8. Put it online for free (Cloudflare Pages)
1. Sign up at https://dash.cloudflare.com.
2. Open **Workers & Pages**.
3. Click **Create application > Get started > Drag and drop your files**.
4. Type a project name, drag in the folder with your website files, and click **Deploy site**.
5. Your website is at `https://your-project-name.pages.dev` and the admin page is at `/admin.html` on the same address.

To change something later, edit the file, open the project, click **Create a new deployment** and drag the whole folder again. Uploading photos does not need a new deployment.

## Free plan limits to know
- Supabase gives 1 GB of file storage and 5 GB of data transfer on the free plan.
- A free project is **paused after about a week of very low activity**. The gallery stops loading until you restore it from the Supabase dashboard. Watch for Supabase's warning email.
- The free plan has no daily backups. Keep your original photos safe on your own drive.

## If something goes wrong

| You see | Fix |
|---|---|
| "Add your Project URL and publishable key" | Step 6 |
| "This account is not an admin" | Step 4 |
| "Email not confirmed" | Create the user again with **Auto Confirm User** ticked |
| "permission denied for table" or "row-level security" | Run `setup.sql` again, then check step 4 |
| "Photos could not be loaded" | Check whether the project is paused; check the URL and key |
| Old version still showing | Refresh with Ctrl + F5 |

## Good to know
- Each upload saves two files: the photo (longest side up to 2000px) and a small preview, so the gallery loads quickly.
- Hidden photo data, including GPS location, is removed during resizing.
- The gallery shows your newest 1000 photos.
- To rename or add a category, change `CATEGORIES` in `supabase-config.js`, then the Occasion list and service cards in `index.html`.
