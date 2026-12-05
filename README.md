# Nina's Mishti Corner website

A mobile-first website where customers can browse the sandesh menu, see what's in stock, and place orders. Orders arrive on WhatsApp. Plain HTML, CSS and JavaScript, with no build step.

```
index.html          the shop (menu, cart, checkout)
admin.html          owner page: update stock and prices, manage orders (needs Supabase)
js/config.js        phone numbers, minimum order, Supabase keys
js/menu-data.js     the menu: names, descriptions, prices, photos
js/app.js           shop logic
js/store.js         loads live stock and saves orders (Supabase)
js/admin.js         admin page logic
supabase/schema.sql database tables, security rules and order function
images/             product photos (taken from the menu PDF)
```

## Run it locally

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000. To try it on your phone, open `http://<your-computer's-IP>:8000` on the same Wi-Fi.

## Two ways to run it

### 1. Without a backend (works right away)

Leave `supabaseUrl` and `supabaseAnonKey` blank in `js/config.js`.

- Customers see the menu with the availability set in `js/menu-data.js` (`available: true/false`).
- "Place order" opens WhatsApp with the full order already typed out, ready to send to Nina.
- To mark something sold out, change `available` in `menu-data.js` and redeploy.

### 2. With Supabase (live stock, saved orders, admin page)

Supabase's free tier is enough for this site.

1. Create a project at https://supabase.com.
2. Open **SQL Editor → New query**, paste in all of `supabase/schema.sql`, and run it.
3. In the same editor, add the owner's email as an admin:
   ```sql
   insert into public.admins (email) values ('nina@example.com');
   ```
4. Go to **Authentication → Users → Add user**, create a user with that email and a password, and tick "Auto confirm".
5. Go to **Authentication → Sign In / Providers** and turn off **Allow new users to sign up**. Only the account you just created should exist.
6. Go to **Project Settings → API**. Copy the **Project URL** and the **anon / publishable key** into `js/config.js`. The anon key is designed to be public. The database security rules decide what it can do.

Once that's done:

- The shop loads live availability, stock and prices from the database.
- Placing an order saves it, reserves the stock (so you can't oversell), and then offers a "Send on WhatsApp" button with the order number.
- `admin.html` (linked as "Owner login" in the footer) lets Nina:
  - mark items available or unavailable, set stock counts (blank means made to order, no limit), and change prices
  - see orders, call or WhatsApp the customer, and move each order through New → Confirmed → Ready → Delivered. Cancelling an order puts its stock back.

## Editing the menu

All menu content is in `js/menu-data.js`. To add an item:

1. Add an entry to `MENU_ITEMS` with a new unique `id`.
2. Put a photo in `images/` and set `image`. If there's no photo, the card shows an illustrated tile in the `tint` colour.
3. If you're using Supabase, add a matching row to the `inventory` table (Table Editor, or copy one of the `insert` lines from `schema.sql`).

The minimum order (6 pieces), WhatsApp number and GPay number are in `js/config.js`. If you change `minPieces`, also change `min_pieces` in `place_order()` in `schema.sql`.

## Putting it online

The site is just static files, so any static host works. The simplest options:

- **Netlify Drop**: go to https://app.netlify.com/drop and drag this folder onto the page. You get a URL straight away and can add a custom domain later.
- **GitHub Pages**: push this folder to a GitHub repo, then turn on Pages under Settings → Pages.
- **Vercel or Cloudflare Pages**: import the repo. There's no build command, and the output directory is the repo root.

Then put the link in the Instagram bio.
