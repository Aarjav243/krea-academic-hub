import sanitizeHtml from "sanitize-html";

// The one place user-typed HTML is cleaned. Every screen that shows page, announcement, discussion, quiz or submission HTML passes it
// through here when it is shown, so old saved data is covered too. Keeps what the editor makes; drops scripts, event handlers,
// javascript: links and iframes.
const color = [/^#[0-9a-f]{3,8}$/i, /^rgb\([\d\s,.]+\)$/i];
const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [...sanitizeHtml.defaults.allowedTags, "img", "h1", "h2", "u", "s", "sup", "sub", "span", "div", "figure", "figcaption", "video"],
  allowedAttributes: {
    a: ["href", "name", "target", "rel"],
    img: ["src", "alt", "title", "width", "height"],
    video: ["src", "controls", "width", "height"],
    "*": ["class", "style", "colspan", "rowspan"],
  },
  allowedStyles: { "*": { "text-align": [/^(left|right|center|justify)$/], color, "background-color": color } },
  allowedSchemes: ["http", "https", "mailto", "tel"],
  allowedSchemesByTag: { img: ["http", "https", "data"] },
  exclusiveFilter: (f) => f.tag === "video" && !/^\/files\/\d+$/.test(f.attribs.src ?? ""), // a Studio player may only play our own /files/N
  transformTags: { a: (tag, attribs) => ({ tagName: tag, attribs: attribs.target === "_blank" ? { ...attribs, rel: "noopener noreferrer" } : attribs }) },
};

export function cleanHtml(html: string | null | undefined): string {
  return html ? sanitizeHtml(html, OPTIONS) : "";
}
