# Start Building with Claude Code — companion code

Finished code for every project in the **Start Building with Claude Code** book series by Ams Kanan.

You don't need this code to follow the books. Use it when:

- you're stuck and want to compare your project with a working version
- something broke and you want to start a chapter again from a clean copy
- you're starting a later book and want the finished project from the book before

## How to download

1. Click the green **Code** button at the top of this page.
2. Click **Download ZIP**.
3. Unzip it and open the folder for your chapter.

To see a website, double-click its `index.html` file. It opens in your browser.

## What's inside

### Book 1: Start Building Websites

| Folder | Chapter |
| --- | --- |
| `book-1-websites/luna-yoga/ch06-home-page` | Chapter 6: the Luna Yoga home page |
| `book-1-websites/luna-yoga/ch07-more-pages` | Chapter 7: more pages and a mobile menu |
| `book-1-websites/luna-yoga/ch08-forms-and-timetable` | Chapter 8: contact form, map, timetable filter and prices |
| `book-1-websites/luna-yoga/ch10-seo` | Chapter 10: search engines and share previews |
| `book-1-websites/luna-yoga/ch12-final-secure` | Chapter 12: the finished, secured website |
| `book-1-websites/small-builds/` | Chapter 11: link-in-bio, event page, blog, café menu, portfolio |

To see an **app** (Books 2 and 3), you need a small local web server: ask Claude Code to "start a local web server in this folder and open it in the preview". Until you connect Supabase in `config.js`, the apps run in **demo mode** with sample data saved in your browser.

### Book 2: Start Building Apps

| Folder | What it is |
| --- | --- |
| `book-2-apps/luna-booking` | The finished Luna Yoga booking app (Chapters 3 to 11) |
| `book-2-apps/luna-booking/supabase/schema.sql` | Database setup: tables, Row Level Security, book_class |
| `book-2-apps/luna-booking/supabase/tests` | 19 automatic checks of the database rules |
| `book-2-apps/luna-booking/tests/security-test.html` | Chapter 11's security test page (run locally only) |
| `book-2-apps/small-builds` | Chapter 10: habit tracker, shared shopping list, party RSVP |

### Book 3: Start Building SaaS

| Folder | What it is |
| --- | --- |
| `book-3-saas/bookflow` | The finished BookFlow SaaS: landing page, dashboard, booking pages |
| `book-3-saas/bookflow/supabase/schema.sql` | Multi-studio database setup |
| `book-3-saas/bookflow/supabase/tests` | 43 automatic checks of the walls between studios |
| `book-3-saas/bookflow/netlify/functions` | Stripe checkout, billing portal, webhook and welcome email |
| `book-3-saas/bookflow/tests` | 12 automatic checks of the server functions (no real keys needed) |

BookFlow needs these environment variables in Netlify (never in files): `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_PRICE_STARTER`, `STRIPE_PRICE_PRO`, `STRIPE_WEBHOOK_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`.

## About the books

The books teach complete beginners to build real websites, apps and online businesses with Claude Code, without learning to code first. Find them on Amazon by searching for "Ams Kanan".

Luna Yoga, Olive & Thyme, Rosa Vega, BookFlow, Riverside Pilates and every person and address in these projects are made up.

These books and this code are not affiliated with or endorsed by Anthropic. Claude and Claude Code are trademarks of Anthropic.

## Licence

MIT: you can use, change and share this code freely, including for your own and your clients' websites.
