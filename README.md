# SJAM Gig Perfect and Tour Perfect

Gig planning for venues, crews and artists, by SJAM Audio. Pilot venue: Little Buildings.

**Live site:** https://mookslayer1.github.io/SJAM-Audio-Gig-Perfect/

## Two front doors, one system

- **Gig Perfect** (venues, crews, promoters): https://gigperfect.sjamaudio.com/
- **Tour Perfect** (touring artists and tour managers): https://gigperfect.sjamaudio.com/tour/ — the Cast Iron Shoes tour planner, moved here on 9 Dec 2026. It keeps its own look and features (Plan, Map, Money, Stays, Ask, PDFs, tour poster, contact cards) and stores each tour in `tour_items`, visible only to that tour's members.

Both share one Supabase project and one set of logins. Tour members are added with `tour_invites` and accepted on sign-in, like venue invites.

## What Gig Perfect does (Phase 1)

- **Home:** swipe through the next gigs, with times, ticket sales, contact and each person's own to-do list
- **Calendar:** month view with status colours; tap an empty day to pencil a gig
- **Gig planner:** details, line-up and running order, tech sheet with a stock check, hospitality, door counter and guest list, deals and venue figures, engineer show notes
- **Acts:** profiles with versioned tech packs (input list, monitors, backline, stage plot) and riders; allergies and access needs stored separately, with consent
- **Venue pack:** printable, editable by management and engineers
- **Stock:** the venue's mics, DIs, stands, wedges and backline, plus engineers' personal kit
- **People:** invite staff, promoters and artists by email and set their role

Each role sees only what it needs: artists never see venue finances or other acts' fees, and bar and door staff never see deals. This is enforced by row-level security in the database, not only hidden on screen.

| Role | Sees |
| --- | --- |
| Venue management | Everything |
| Engineer | Confirmed gigs, tech sheets, stock, show notes, venue pack |
| Bar staff | Confirmed gigs, expected numbers, riders, allergies |
| Door staff | Confirmed gigs, door counter, guest list |
| Promoter | Their own gigs, deals for those gigs, guest lists |
| Artist / artist management | Their own gigs, their own tech pack, rider, deal and guest list |

## How it's built

- Plain HTML, CSS and JavaScript modules (no build step), hosted on GitHub Pages
- Supabase (Postgres, auth, row-level security) in the SJAM Audio organisation, project `bkiitzmtlcudcbqzeyom` (EU, Frankfurt)
- Sign-in by emailed link or code, no passwords
- A nightly job deletes allergy details 7 days after an act's last gig (unless kept on their profile) and guest lists 30 days after the gig

## One-off setup (do these once)

1. **GitHub Pages:** repo Settings → Pages → Build and deployment → Source: *Deploy from a branch*, Branch: `main`, folder `/ (root)` → Save.
2. **Supabase sign-in links:** Supabase dashboard → Authentication → URL Configuration.
   - Site URL: `https://mookslayer1.github.io/SJAM-Audio-Gig-Perfect/`
   - Redirect URLs: add `https://mookslayer1.github.io/SJAM-Audio-Gig-Perfect/**`
3. **Sign-in code in emails** (so people can sign in on a different device from the one they requested the link on): Authentication → Emails → *Magic Link* template → add a line such as `<p>Or enter this code: {{ .Token }}</p>`.
4. **Email sending:** Supabase's built-in email service has a very low hourly limit and is meant for testing. Before inviting the whole team, set up custom SMTP (for example Resend or Postmark) under Authentication → Emails → SMTP settings.

## First use at Little Buildings

1. Open the site, sign in with your email, and create the venue **Little Buildings**. You become its manager.
2. Fill in the **Venue** pack and the **Stock** list.
3. Go to **People** and invite staff, promoters and artists. The app copies an invite message for you to send; they sign in with that email and land in the venue with the right role.
4. Add gigs from **Home** or **Calendar**, then add acts on each gig's **Line-up** tab.

## Coming next

Phase 2: AI tech-spec reader and chat intake (needs an Anthropic API key stored as a Supabase secret), Rebook for returning acts, reminder emails. Phase 3: ticket totals from ticketing platforms, public listings, calendar feed. Before selling to other venues, move hosting to a service that allows commercial use (Cloudflare Pages, Netlify or Vercel).

© SJAM Audio. All rights reserved.
