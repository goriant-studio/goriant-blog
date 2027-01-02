// Who writes Goriant (web-seo-task.md W2.2). Used by the About page and by BlogPosting `author`.
// `name` is empty on purpose until the owner fills it in: with no name, posts keep the studio (Organization)
// as author, so no made-up person ever reaches structured data. Fill `name` (and `image` if you want a photo)
// to switch every post to a Person author with a byline linking to the About page.
export const author = {
  /** Real name or the public handle you want Google to show, e.g. "Lam Le". */
  name: "",
  /** Optional square photo, site-relative (e.g. "/images/author.jpg"). */
  image: "",
};

/** Profiles of the studio, shown on the About page and sent as schema.org `sameAs`. */
export const studioProfiles = [
  { label: "Facebook", href: "https://www.facebook.com/goriantgaming" },
  { label: "YouTube", href: "https://www.youtube.com/@goriantgaming" },
  { label: "itch.io", href: "https://mrkingdom75.itch.io/" },
  { label: "GitHub", href: "https://github.com/goriant-studio" },
];

export const aboutPath = (lang: "en" | "vi") => `/${lang}/about/`;

/** W0.9: single Organization + WebSite JSON-LD graph shared by index.astro and BaseLayout.astro. */
export function studioHomeJsonLd(site: URL) {
  const orgId = `${site.origin}/#org`;
  return [
    {
      "@type": "Organization",
      "@id": orgId,
      name: "Goriant",
      alternateName: "Goriant Gaming",
      url: `${site.origin}/`,
      logo: new URL("/favicon.png", site).href,
      sameAs: studioProfiles.map((p) => p.href),
    },
    {
      "@type": "WebSite",
      "@id": `${site.origin}/#website`,
      name: "Goriant",
      url: `${site.origin}/`,
      inLanguage: ["en", "vi"],
      publisher: { "@id": orgId },
    },
  ];
}

/** schema.org author of a post: a Person once `author.name` is set, otherwise the studio. */
export function postAuthor(lang: "en" | "vi", site: URL) {
  const url = new URL(aboutPath(lang), site).href;
  if (author.name) {
    return {
      "@type": "Person",
      name: author.name,
      url,
      ...(author.image ? { image: new URL(author.image, site).href } : {}),
      worksFor: { "@id": `${site.origin}/#org` },
    };
  }
  return { "@type": "Organization", "@id": `${site.origin}/#org`, name: "Goriant", url };
}
