# Home page intro and FAQ: draft for review

Not live. This is proposed copy for the home page, aimed at "Kerala restaurant in Sydney" and "Indian restaurant in Moorebank, near Liverpool". Facts come only from `content/*.json` and existing pages. Every unknown is marked `TODO(bobin)`.

If you want this on the site, the plan's optional step adds two fields to the copy content (`homeIntro` and `homeFaq`) with admin inputs, rendered on `/` only when filled, plus FAQPage structured data only when there are FAQ items. That step has not been built yet.

## Two conflicts to resolve first

1. **Parking.** `content/restaurant.json` says two different things:
   - `findingUs.blurb`: "On-site parking out front (around 10+ spots), with street parking nearby." This shows on the home page (Visit section) and on `/contact/`.
   - `findingUs.parkingNote`: "On-site parking for about 5 cars, plus street parking on Nuwarra Road." This shows on `/contact/`, directly under the blurb.

   `/contact/` therefore shows both numbers. TODO(bobin): confirm the real number of on-site spaces and update both fields in `/admin` → Restaurant.

2. **Takeaway.** The site says dine-in is by booking only (`policies.bookingOnly`), and nothing on the site offers takeaway outside the Onam sadya. Google Business Profile offers collection and delivery, and DoorDash and Uber Eats list Kayal. TODO(bobin): decide whether takeaway and delivery are offered. Then either add them to the site, or turn them off on Google Business Profile and the delivery apps, so customers see one answer everywhere.

---

## Proposed home intro (about 320 words)

Suggested H2: **A Kerala restaurant in Moorebank, Sydney**

```text
Kayal Foods is a Kerala restaurant at 128 Nuwarra Road, Moorebank, in Sydney's south-west and a short drive from Liverpool. We cook the food of Kerala, the coastal state at the south-western tip of India, alongside the North Indian dishes many families already love.

Kayal means backwater. It is the slow water between Kerala's rice paddies and the sea, and it is where our kind of cooking comes from: fish curry in a clay pot, tapioca with beef on a rainy afternoon, and lunch tied up in a banana leaf.

Our kitchen is led by a chef with around seventeen years of cooking in Kerala before bringing the village table to Sydney.

On the Kerala side of the menu you will find Kizhi Porotta, porotta and curry steamed in banana leaf, and Meen Pollichathu, fish cooked in a banana-leaf parcel. There is also Thattukada Chicken Fry, Kappa Biryani and Kerala Fish Curry.

At lunch, we serve three traditional Kerala rice meals: Chattichoru in a clay pot, Pothichoru wrapped in banana leaf, and Nadan Oonu with matta rice, curries and seasonal sides. All three are lunch only.

Our specials include rabbit, duck, buffalo and deer dishes cooked the naadan way, served as per availability. If you are coming for one in particular, message us on WhatsApp to check today's pot.

The other half of the menu covers North Indian favourites: tandoori chicken, butter chicken, paneer dishes, biryanis and naan. That makes Kayal an easy choice for groups where not everyone knows Kerala food yet.

We also cater across Sydney, from Onam sadyas to weddings and office lunches, and each Onam season our sadya page has the details for that year's banana-leaf feast. Our small grocery corner stocks matta rice, spice mixes and pickles, so you can take a little of Kerala home.

Dine-in is by booking only: call or WhatsApp us and we will keep your table ready.
```

Notes on the intro:

- The Onam sentence avoids saying the sadya runs every year, since only the 2026 sadya is documented on the site. TODO(bobin): if it is an annual event, say so.
- The grocery corner line is from `content/about.json` (miniMart). TODO(bobin): confirm it is still running.
- The chef line is from `content/about.json`. TODO(bobin): add the chef's name if you are happy to publish it.
- "a short drive from Liverpool": Moorebank borders Liverpool. TODO(bobin): confirm you are happy to name Liverpool, since people search "Indian restaurant Liverpool".

---

## Proposed FAQ (8 pairs)

Answers use only facts on the site. Unknowns are marked.

**1. Do I need to book a table?**
Yes. Dine-in is by booking only: call (02) 9734 9634 or WhatsApp us and we will keep your table ready. Tables are yours for a relaxed 90 minutes, which keeps the wait fair for the next family at the door.

**2. Is there parking?**
TODO(bobin): resolve the parking conflict above first. Suggested wording once confirmed: "Yes. There is on-site parking for about [number] cars at the front, plus street parking on Nuwarra Road."

**3. What are your opening hours?**
Lunch is 12 pm to 3 pm on weekdays and 11 am to 3 pm on Saturday and Sunday. Dinner is 5 pm to 10 pm every day. The kitchen takes last orders 45 minutes before closing.

(From `content/restaurant.json` `hours`. If this FAQ is built, render the hours from that file rather than typing them, so they never go out of date.)

**4. Do you have vegetarian options?**
Yes. Our menu has a full vegetarian section, including Daal Tadka, Palak Paneer, Malai Kofta and Aloo Gobi, plus vegetarian starters and Kerala dishes such as Chakka (jackfruit). Kizhi Porotta also comes with a vegetable filling.

TODO(bobin): confirm whether vegan or gluten-free options are available, if you want to answer that too.

**5. Is your food halal?**
TODO(bobin): nothing on the site says whether the meat is halal. Provide a confirmed answer, or drop this question.

**6. Can you cater for groups and events?**
Yes. We cater weddings, Onam sadyas and corporate events across Sydney, quoted per event. For a larger group at the restaurant, call or WhatsApp us when you book.

TODO(bobin): the largest group the dining room can seat, and whether there is a set menu for groups.

**7. Is Kayal good for children?**
TODO(bobin): high chairs, a kids' menu or milder dishes for children. The menu does have mild options, such as Butter Chicken, Fish Mollie and naan, which could be mentioned once you confirm.

**8. Do you do takeaway or delivery?**
TODO(bobin): resolve the takeaway conflict above first. If takeaway is offered: "Yes, call or WhatsApp us to order for pick-up." If not: "We are dine-in by booking only, so every dish leaves the pot at its best. For takeaway, ask us about our Onam sadya packages."

---

## Suggested placement

- Intro: below the hero, before the signature dishes section. It should use an H2, since the hero already holds the page's only H1.
- FAQ: near the bottom of the home page, above the footer. Use FAQPage structured data only for questions with confirmed answers. Leave out any question still marked TODO.
