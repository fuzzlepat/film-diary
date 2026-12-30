# Film Diary

A private, dark-mode film journal with rewatches, ratings, reviews, bilingual trailer links, and revocable film lists.

## Local setup

1. Install Node.js 22 or newer and npm.
2. Run `npm install`.
3. Create a Supabase project. Apply `supabase/migrations/202612300001_film_diary.sql` once in its SQL Editor or apply the migration with the Supabase CLI.
4. Copy `.env.example` to `.env.local`. Set the public Supabase project URL and publishable key, plus the TMDB API Read Access Token. The TMDB token is read by the server.
5. In Supabase Auth, enable the email provider and allow `http://localhost:3000` as a redirect URL. Set the Supabase Site URL to the address of the deployed app when deploying.
6. Run `npm run dev` and open [localhost:3000](http://localhost:3000). Create an account and confirm your email if requested by Supabase.

For friends to open a list link, deploy the app at an HTTPS URL they can reach. Apply the same environment variables to that deployment. Sign in, open a list, enable sharing, and then copy its link.

## Checks

Run `npm run typecheck` and `npm run build`.

1. Search for a film in TMDB. Open it and log two viewings on different dates, then edit one and confirm the other remains intact. Filter the diary by genre and title and verify rating and date sorting.
2. Open a film with German and English trailers. Confirm each opens in the correct language. Share each and check the URL. Add a manual HTTPS trailer link and check it again after refreshing. Clear the override to restore the TMDB trailer.
3. Create a list with an unwatched film, reorder it, and save a recommendation. Enable sharing and open the link in a signed-out window. The shared page shows list recommendations and trailer links. It does not expose diary data.
4. Revoke the link and refresh the signed-out window to verify access is gone. Enable sharing again and check that the new URL differs.
5. Sign in with a second account and confirm it cannot read or modify the first account’s diary, lists, or trailer overrides.

## Data

Supabase row-level policies protect diary entries, lists, and manual trailer overrides. A public database function returns a limited list view for an active sharing token. Public list pages are dynamic so refreshing a revoked link checks the current database state. Treat shared URLs as bearer links.

Movie metadata and trailers come from TMDB. Listings can have missing credits or missing trailers. Official language-matched trailers take precedence, with playback subject to the source platform. Manually entered trailer links override provider links for that film and language, including on shared lists.


## Install on your phone

Use the deployed HTTPS address with Supabase and TMDB configured. Run a production build when testing installation and the offline screen.

- **iPhone:** Open the address in Safari. Tap **Share**, then **Add to Home Screen**. Enable **Open as Web App** if offered and tap **Add**.
- **Android:** Open the address in Chrome. Open the browser menu, then choose **Install app** or **Add to Home screen** and follow the prompt.

Film Diary then opens from its home-screen icon. Diary data syncs through your Supabase account. An internet connection is required to load or edit the diary, browse films, and play trailers. The offline screen stores no diary data.

On a phone, check that the icon appears, the app opens in its own window, and the bottom navigation stays above the system gesture area. After a successful online visit, try reopening the app offline and confirm it shows the reconnect screen.
