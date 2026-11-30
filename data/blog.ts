/**
 * Blog posts. Content lives in content/blog.json — edit via /admin ("Blog"
 * tab) or the file directly, never hardcode posts in components.
 */
import blogJson from "@/content/blog.json";
import { BlogFileSchema, type BlogPost } from "@/lib/content/schemas";

// Parsed, not cast: a malformed post, or a published post that still has a
// TODO( note, fails the build instead of reaching the live site.
const blogFile = BlogFileSchema.parse(blogJson);

export const blogSettings = {
  showOnHome: blogFile.showOnHome,
  homeEyebrow: blogFile.homeEyebrow,
  homeHeading: blogFile.homeHeading,
};

// Every post, drafts included, newest first; posts sharing a date keep their
// order in the file. Public pages must use blogPosts instead.
export const allBlogPosts: BlogPost[] = blogFile.posts
  .map((post, index) => ({ post, index }))
  .sort((a, b) => b.post.publishedAt.localeCompare(a.post.publishedAt) || a.index - b.index)
  .map(({ post }) => post);

// Published posts only: the only list any public page, the sitemap or the
// home page may use. A draft gets no page, sitemap entry or card.
export const blogPosts: BlogPost[] = allBlogPosts.filter((post) => post.status === "published");

export function getPost(slug: string): BlogPost | undefined {
  return blogPosts.find((post) => post.slug === slug);
}

export function postPath(slug: string): string {
  return `/blog/${slug}/`;
}
