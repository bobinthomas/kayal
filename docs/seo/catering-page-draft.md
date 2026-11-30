# /catering/ page: proposed sections for review

Not live. This is a proposed structure for `/catering/`, which already ranks around position 2 for "kerala catering sydney". The aim is to answer the questions people ask before they enquire, so more visitors call or WhatsApp with a real event in mind.

Facts below come from the current catering page (`app/catering/page.tsx`) and `content/copy.json` `cateringCategories`. Everything else is `TODO(bobin)`. Each new section should render only once its content is filled, so a `TODO` never reaches the live page.

## What the page has today

- H1 and intro: "Onam sadya for two hundred. A chatti choru spread for the office. Wedding buffets that smell like home. We cater across Sydney, quote-based, built around your event."
- Quick facts: price "Quoted per event", guests "Tell us your guest count and we'll confirm", area "Across Sydney, ask us about your suburb".
- Menu categories (from `copy.json`): Entrees, First Course, First Course Curry Choice, Main Course, Our Specials and Desserts.
- FAQ: minimum guests, lead time, staff and equipment, area, and deposit. Every answer currently says "ask us".

The FAQ answers are honest but give nothing concrete. The sections below swap "ask us" for real answers as soon as you can supply them.

---

## Proposed sections, in page order

### 1. Hero (keep)

Keep the current H1 and intro. Suggested addition under the intro:

> TODO(bobin): one line with the strongest proof point, for example the number of events catered, a well-known venue or a typical group size. Use only something you can stand behind.

### 2. Ways we cater

Three cards, one per format:

- **Banana-leaf sadya**: seated, served course by course on banana leaves. Ideal for Onam, weddings and family celebrations.
  TODO(bobin): minimum guest count for a sadya, and whether servers, leaves and setup are included.
- **Buffet**: Kerala and North Indian dishes served buffet style. Suits weddings, birthdays and corporate events.
  TODO(bobin): what a buffet includes (chafing dishes, serving staff, plates and cutlery).
- **Drop-off trays**: party trays delivered ready to serve, for smaller gatherings and office lunches.
  TODO(bobin): confirm drop-off trays are offered, the tray sizes and the minimum order.

### 3. Packages and starting prices

TODO(bobin): two or three named packages with a starting per-head price, for example a Kerala lunch package, a wedding buffet and a sadya. Use "from $X per head" wording, so the price stays a guide and the final quote stays per event.

If you would rather not publish prices, keep "Quoted per event" and add a typical range per head instead. Pages that show at least a starting price tend to get more, and better-qualified, enquiries.

### 4. The menu, course by course (keep and expand)

Keep the six `cateringCategories`. Under each category, list three to five example dishes taken from the main menu, so guests can picture the spread.

TODO(bobin): confirm which dishes can be catered. For example, can Kizhi Porotta, Meen Pollichathu or the rabbit, duck and buffalo specials be made for large numbers?

Note: the copy mentions idiyappam, cutlets, kulfi and payasam, and none of these are in `content/menu.json`. That is fine for catering, but confirm they are offered.

### 5. Onam sadya catering

A short section linking to `/onam-sadya/`, covering a sadya at your own venue as opposed to at the restaurant.

TODO(bobin): Onam catering lead times, minimum numbers, the busiest dates, and whether the 20-dish leaf from the restaurant sadya is also available for catering.

### 6. Weddings

TODO(bobin): wedding experience (types of ceremony, largest wedding catered), whether you offer menu tastings, and any venues you regularly work with. One or two photos from real weddings would help a lot.

### 7. Corporate and office catering

TODO(bobin): office lunch options, minimum order, delivery windows, invoicing for businesses, and dietary labelling for workplaces.

### 8. Where we cater

The current wording is "Across Sydney, ask us about your suburb."

TODO(bobin): list the core suburbs or regions you serve with no extra charge, for example Liverpool, Campbelltown, Parramatta and the Hills, and the delivery fee or minimum for anywhere further. Naming suburbs helps the page show up for searches such as "Kerala catering Parramatta".

### 9. Dietary needs

TODO(bobin): vegetarian, vegan, halal, gluten-free, nut and allergy handling for catering. Publish only what you can guarantee.

### 10. How booking works

A simple four-step strip:

1. Call or WhatsApp with your date, guest count, suburb and event type.
2. We send a quote and menu. TODO(bobin): how quickly a quote comes back.
3. Confirm with a deposit. TODO(bobin): deposit amount and the deadline for final numbers.
4. We cook, deliver and serve. TODO(bobin): what happens on the day.

### 11. FAQ (keep, with firmer answers)

Keep the five current questions. Replace each "ask us" answer with the facts above as they are confirmed. Add:

- "Can we do a tasting?" TODO(bobin)
- "Do you provide banana leaves, plates and cutlery?" TODO(bobin)
- "Can you cater for halal or vegetarian guests?" TODO(bobin)

---

## Photos needed

The page has few real event photos. Useful shots to collect:

- A full sadya leaf at a catered event, shot from above
- A buffet line at a wedding or party, with the dishes labelled
- Staff serving at an event, if staff are part of the offer
- Drop-off trays packed and ready, if offered
- Wide shots of a decorated event venue, used with the client's permission

The "Catering on Instagram" link in the footer (`instagram.com/kayalcatering`) may already have usable photos. TODO(bobin): confirm you are happy to reuse them on the site.

## Structured data

Once packages and suburbs are confirmed, the catering page could add `Service` structured data with `areaServed` set to the listed suburbs and `offers` set to the starting prices. Do not add review or rating markup.
