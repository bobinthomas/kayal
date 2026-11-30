/**
 * Curated review quotes for the home-page review strip.
 * Content lives in content/reviews.json — edit via /admin or the file
 * directly, never hardcode review data in this module.
 */
import reviewsJson from "@/content/reviews.json";

export type Review = {
  quote: string;
  author: string;
  source: string;
};

type ReviewsFileShape = {
  reviews: Review[];
  googleRating?: number;
  googleReviewCount?: number;
  ratingAsOf?: string;
};

const file: ReviewsFileShape = reviewsJson;

export const reviews: Review[] = file.reviews;

/** Google rating, shown only when rating, count and date are all set. */
export const googleRating = file.googleRating;
export const googleReviewCount = file.googleReviewCount;
export const ratingAsOf = file.ratingAsOf;
