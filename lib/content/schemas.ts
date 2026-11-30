/**
 * Zod schemas for the owner-editable content files under content/*.json.
 * Shared by the admin Pages Functions (server-side validation, always
 * authoritative) and the admin UI (client-side pre-save feedback only).
 */
import { z } from "zod";

export const MenuTagSchema = z.enum(["veg", "spicy", "signature", "availability"]);

export const MenuItemSchema = z.object({
  id: z
    .string()
    .min(1)
    .regex(/^[a-z0-9-]+$/, "lowercase-kebab-case id"),
  name: z.string().min(1),
  mal: z.string().min(1).optional(),
  desc: z.string().min(1).optional(),
  price: z.number().positive().max(500).optional(),
  tags: z.array(MenuTagSchema).optional(),
});

export const MenuSectionSchema = z.object({
  id: z
    .string()
    .min(1)
    .regex(/^[a-z0-9-]+$/, "lowercase-kebab-case id"),
  title: z.string().min(1),
  blurb: z.string().min(1),
  items: z.array(MenuItemSchema),
});

export const MenuFileSchema = z
  .object({
    sections: z.array(MenuSectionSchema).min(1),
    disclaimer: z.string().min(1),
  })
  .superRefine((data, ctx) => {
    const sectionIds = new Set<string>();
    const itemIds = new Set<string>();
    data.sections.forEach((section, sIdx) => {
      if (sectionIds.has(section.id)) {
        ctx.addIssue({
          code: "custom",
          message: `Duplicate section id "${section.id}"`,
          path: ["sections", sIdx, "id"],
        });
      }
      sectionIds.add(section.id);
      section.items.forEach((item, iIdx) => {
        if (itemIds.has(item.id)) {
          ctx.addIssue({
            code: "custom",
            message: `Duplicate item id "${item.id}"`,
            path: ["sections", sIdx, "items", iIdx, "id"],
          });
        }
        itemIds.add(item.id);
      });
    });
  });

export const MenuSpotlightStepSchema = z.object({
  label: z.string().min(1),
  title: z.string().min(1),
  detail: z.string().min(1),
});

export const MenuSpotlightChoiceGroupSchema = z.object({
  label: z.string().min(1),
  options: z.array(z.string().min(1)).min(1),
});

export const MenuSpotlightSchema = z.object({
  id: z.string().min(1),
  eyebrow: z.string().min(1),
  title: z.string().min(1),
  price: z.number().positive().optional(),
  subtitle: z.string().min(1).optional(),
  description: z.string().min(1),
  steps: z.array(MenuSpotlightStepSchema).optional(),
  choiceGroups: z.array(MenuSpotlightChoiceGroupSchema).optional(),
  href: z.string().min(1).optional(),
});

export const MenuMetaFileSchema = z.object({
  pageCopy: z.object({
    eyebrowLeft: z.string().min(1),
    eyebrowRight: z.string().min(1),
    discoveryTagline: z.string().min(1),
    intro: z.string().min(1),
  }),
  navLabels: z.record(z.string(), z.string().min(1)),
  spotlightsEnabled: z.boolean(),
  spotlights: z.array(MenuSpotlightSchema),
});

export const SpecialsFileSchema = z.object({
  featuredSpecialIds: z.array(z.string().min(1)).min(1).max(8),
});

const DaySchema = z.enum([
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
]);

const SessionSchema = z.object({
  open: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "HH:MM 24h"),
  close: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "HH:MM 24h"),
});

const HoursDaySchema = z.object({
  sessions: z.array(SessionSchema),
  highlight: z.boolean().optional(),
});

export const RestaurantFileSchema = z.object({
  name: z.string().min(1),
  legalName: z.string().min(1),
  tagline: z.string().min(1),
  positioning: z.string().min(1),
  cuisine: z.array(z.string().min(1)).min(1),
  priceRange: z.string().min(1),
  address: z.object({
    street: z.string().min(1),
    suburb: z.string().min(1),
    state: z.string().min(1),
    postcode: z.string().min(1),
    country: z.string().length(2),
    full: z.string().min(1),
  }),
  geo: z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
  }),
  phone: z.object({
    display: z.string().min(1),
    tel: z.string().regex(/^\+?[0-9]{6,15}$/),
  }),
  altMobile: z.object({
    display: z.string().min(1),
    tel: z.string().regex(/^\+?[0-9]{6,15}$/),
  }),
  email: z.string().email(),
  whatsapp: z.object({
    number: z.string().regex(/^[0-9]{6,15}$/),
    joinMessage: z.string().min(1),
    bookingMessage: z.string().min(1),
    consentCopy: z.string().min(1),
  }),
  socials: z.object({
    facebook: z.string().url(),
    // TODO(bobin): confirm kayalrestaurant is the primary account
    instagram: z.string().url(),
    // Optional second account for catering. Rendered only when set.
    instagramCatering: z.string().url().optional(),
  }),
  hours: z.record(DaySchema, HoursDaySchema),
  policies: z.object({
    bookingOnly: z.string().min(1),
    lastOrders: z.string().min(1),
    sitting: z.string().min(1),
  }),
  findingUs: z.object({
    headline: z.string().min(1),
    blurb: z.string().min(1),
    parkingNote: z.string().min(1),
  }),
});

export const ReviewSchema = z.object({
  quote: z.string().min(1).max(600),
  author: z.string().min(1),
  source: z.string().min(1),
});

export const ReviewsFileSchema = z.object({
  reviews: z.array(ReviewSchema),
  // Google rating shown on the home page only when all three are set.
  // TODO(bobin): decide whether to show it (Google showed 3.8 from 990 reviews on 19 Nov 2026).
  googleRating: z.number().min(0).max(5).optional(),
  googleReviewCount: z.number().int().min(0).optional(),
  ratingAsOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const CopyFileSchema = z.object({
  marqueeDishes: z.array(z.string().min(1)).min(1),
  cateringCategories: z.array(
    z.object({
      title: z.string().min(1),
      blurb: z.string().min(1),
    }),
  ),
});

const AboutPhotoSchema = z.object({
  image: z.string().regex(/^\/images\/.+/, "must be a /images/... path"),
  alt: z.string().min(1),
});

export const AboutFileSchema = z.object({
  hero: z.object({
    eyebrow: z.string().min(1),
    title: z.string().min(1),
    image: z.string().regex(/^\/images\/.+/, "must be a /images/... path"),
  }),
  origin: z.object({
    heading: z.string().min(1),
    intro: z.string().min(1),
    aboutParagraph: z.string().min(1),
    chefBio: z.string().min(1),
  }),
  kizhiPorotta: z.object({
    heading: z.string().min(1),
    story: z.string().min(1),
    photo: AboutPhotoSchema,
  }),
  chattiChoru: z.object({
    heading: z.string().min(1),
    story: z.string().min(1),
    bestSellerLine: z.string().min(1),
    photo: AboutPhotoSchema,
  }),
  miniMart: z.object({
    heading: z.string().min(1),
    text: z.string().min(1),
  }),
});

const HomeHeroSlideBaseFields = {
  id: z
    .string()
    .min(1)
    .regex(/^[a-z0-9-]+$/, "lowercase-kebab-case id"),
  theme: z.enum(["light", "dark"]),
  heroWord: z.string().min(1).max(30),
  image: z.string().regex(/^\/images\/.+/, "must be a /images/... path"),
};

export const HomeHeroDishSlideSchema = z.object({
  ...HomeHeroSlideBaseFields,
  kind: z.literal("dish"),
  menuItemId: z.string().min(1),
});

export const HomeHeroCustomSlideSchema = z.object({
  ...HomeHeroSlideBaseFields,
  kind: z.literal("custom"),
  description: z.string().min(1).max(200),
  linkUrl: z.string().regex(/^(\/|https?:\/\/)\S+$/, "must be a relative path or absolute URL"),
  linkLabel: z.string().min(1).max(30),
});

// Slides saved before "kind" existed are all dish slides — default it in so
// old content/home-hero.json data keeps validating unchanged.
export const HomeHeroSlideSchema = z.preprocess(
  (slide) =>
    slide && typeof slide === "object" && !("kind" in slide) ? { ...slide, kind: "dish" } : slide,
  z.discriminatedUnion("kind", [HomeHeroDishSlideSchema, HomeHeroCustomSlideSchema]),
);

export const HomeHeroFileSchema = z.object({
  slides: z.array(HomeHeroSlideSchema).min(1).max(6),
});

const ShowcaseImagePathSchema = z.string().regex(/^\/images\/.+/, "must be a /images/... path");

export const HomeShowcaseFileSchema = z.object({
  signatureDishes: z.object({
    "kizhi-porotta": ShowcaseImagePathSchema,
    "meen-pollichathu": ShowcaseImagePathSchema,
    "thalassery-biryani": ShowcaseImagePathSchema,
    "kerala-fish-curry": ShowcaseImagePathSchema,
    "fish-tikka": ShowcaseImagePathSchema,
  }),
  mangoSlides: z.object({
    "chatti-choru": ShowcaseImagePathSchema,
    "kappa-biryani": ShowcaseImagePathSchema,
    "thalassery-biryani": ShowcaseImagePathSchema,
    avial: ShowcaseImagePathSchema,
  }),
});

// Trims whitespace and normalizes lookalike dash characters (en/em dash,
// etc. — easy to pick up copy-pasting an id out of a rich-text UI) to a
// plain hyphen before validation, so a pasted "GTM‑XXXXXXX" with a
// non-ASCII dash or stray trailing space doesn't fail a regex that looks
// correct to the eye.
const emptyToUndefined = (value: unknown) => {
  if (typeof value !== "string") return value;
  const normalized = value.trim().replace(/[‐-―]/g, "-");
  return normalized === "" ? undefined : normalized;
};

export const PopupFileSchema = z
  .object({
    enabled: z.boolean(),
    image: z.preprocess(
      emptyToUndefined,
      z.string().regex(/^\/images\/.+/, "must be a /images/... path").optional(),
    ),
    text: z.preprocess(emptyToUndefined, z.string().max(280).optional()),
    linkUrl: z.preprocess(
      emptyToUndefined,
      z.string().regex(/^(\/|https?:\/\/)\S+$/, "must be a relative path or absolute URL").optional(),
    ),
  })
  .refine((data) => !data.enabled || Boolean(data.image) || Boolean(data.text), {
    message: "Enabling the popup requires an image or text",
    path: ["enabled"],
  });

export type PopupFile = z.infer<typeof PopupFileSchema>;

// Blog posts — one page per post at /blog/<slug>/. `body` is plain text:
// blank line = new paragraph, "## " = subheading, "- " lines = bullet list,
// [text](url) = link (see lib/blog.ts).
export const BlogPostSchema = z.object({
  slug: z
    .string()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "lowercase letters, numbers and single hyphens only"),
  title: z.string().min(1).max(110),
  category: z.string().min(1).max(24),
  image: z.string().regex(/^\/images\/.+/, "must be a /images/... path"),
  imageAlt: z.preprocess(emptyToUndefined, z.string().max(140).optional()),
  publishedAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD")
    .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), "not a real date"),
  excerpt: z.string().min(1).max(240),
  body: z.string().min(1).max(20000),
  seoTitle: z.preprocess(emptyToUndefined, z.string().max(70).optional()),
  seoDescription: z.preprocess(emptyToUndefined, z.string().max(160).optional()),
  // Drafts are kept in the file but never built: no page, sitemap entry or card.
  // Posts saved before this field existed have no status and stay published.
  status: z.enum(["draft", "published"]).default("published"),
});

/** String fields of a post that still contain a "TODO(" note. */
export function blogPostTodoFields(post: Record<string, unknown>): string[] {
  return Object.entries(post)
    .filter(([, value]) => typeof value === "string" && value.includes("TODO("))
    .map(([key]) => key);
}

export const BlogFileSchema = z
  .object({
    showOnHome: z.boolean(),
    homeEyebrow: z.string().min(1).max(40),
    homeHeading: z.string().min(1).max(80),
    posts: z.array(BlogPostSchema).min(1),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    data.posts.forEach((post, idx) => {
      if (seen.has(post.slug)) {
        ctx.addIssue({
          code: "custom",
          message: `Duplicate web address "${post.slug}" — each post needs its own`,
          path: ["posts", idx, "slug"],
        });
      }
      seen.add(post.slug);
      if (post.status === "published") {
        for (const field of blogPostTodoFields(post)) {
          ctx.addIssue({
            code: "custom",
            message: "Remove TODO notes before publishing",
            path: ["posts", idx, field],
          });
        }
      }
    });
  });

export const TrackingFileSchema = z.object({
  gaMeasurementId: z.preprocess(
    emptyToUndefined,
    z.string().regex(/^G-[A-Z0-9]+$/, "e.g. G-XXXXXXXXXX").optional(),
  ),
  gtmContainerId: z.preprocess(
    emptyToUndefined,
    z.string().regex(/^GTM-[A-Z0-9]+$/, "e.g. GTM-XXXXXXX").optional(),
  ),
  metaPixelId: z.preprocess(
    emptyToUndefined,
    z.string().regex(/^[0-9]{6,20}$/, "digits only").optional(),
  ),
  bingUetTagId: z.preprocess(
    emptyToUndefined,
    z.string().regex(/^[0-9]{4,12}$/, "digits only").optional(),
  ),
  twitterPixelId: z.preprocess(emptyToUndefined, z.string().min(3).max(30).optional()),
  googleSiteVerification: z.preprocess(emptyToUndefined, z.string().min(3).max(200).optional()),
  bingSiteVerification: z.preprocess(emptyToUndefined, z.string().min(3).max(200).optional()),
});

export type TrackingFile = z.infer<typeof TrackingFileSchema>;

export type MenuFile = z.infer<typeof MenuFileSchema>;
export type MenuMetaFile = z.infer<typeof MenuMetaFileSchema>;
export type SpecialsFile = z.infer<typeof SpecialsFileSchema>;
export type RestaurantFile = z.infer<typeof RestaurantFileSchema>;
export type ReviewsFile = z.infer<typeof ReviewsFileSchema>;
export type CopyFile = z.infer<typeof CopyFileSchema>;
export type AboutFile = z.infer<typeof AboutFileSchema>;
export type HomeHeroFile = z.infer<typeof HomeHeroFileSchema>;
export type HomeHeroSlide = z.infer<typeof HomeHeroSlideSchema>;
export type HomeShowcaseFile = z.infer<typeof HomeShowcaseFileSchema>;
export type BlogFile = z.infer<typeof BlogFileSchema>;
export type BlogPost = z.infer<typeof BlogPostSchema>;

export const CONTENT_SCHEMAS = {
  menu: MenuFileSchema,
  "menu-meta": MenuMetaFileSchema,
  specials: SpecialsFileSchema,
  restaurant: RestaurantFileSchema,
  reviews: ReviewsFileSchema,
  copy: CopyFileSchema,
  about: AboutFileSchema,
  "home-hero": HomeHeroFileSchema,
  "home-showcase": HomeShowcaseFileSchema,
  blog: BlogFileSchema,
  popup: PopupFileSchema,
  tracking: TrackingFileSchema,
} as const;

export type ContentKey = keyof typeof CONTENT_SCHEMAS;
