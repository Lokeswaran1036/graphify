/** Allow-list sanitiser and text helpers for the rich-text letters. Everything rendered or printed goes through `sanitizeHtml`. */

const ALLOWED = new Set(["P", "BR", "B", "STRONG", "I", "EM", "U", "UL", "OL", "LI", "HR", "DIV", "SPAN", "MARK", "H1", "H2", "H3", "H4", "BLOCKQUOTE", "TABLE", "THEAD", "TBODY", "TR", "TH", "TD", "SUB", "SUP", "A"]);
const DROPPED = new Set(["SCRIPT", "STYLE", "IFRAME", "FRAME", "FRAMESET", "OBJECT", "EMBED", "LINK", "META", "BASE", "FORM", "INPUT", "BUTTON", "TEXTAREA", "SELECT", "SVG", "MATH", "TEMPLATE", "NOSCRIPT", "APPLET", "TITLE", "HEAD", "IMG"]);
const BLOCK = new Set(["P", "DIV", "LI", "TR", "H1", "H2", "H3", "H4", "BLOCKQUOTE", "HR", "UL", "OL"]);

function parse(html: string): HTMLElement {
  return new DOMParser().parseFromString(`<body>${html}</body>`, "text/html").body;
}

function clean(parent: Node) {
  for (const node of Array.from(parent.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) continue;
    if (node.nodeType !== Node.ELEMENT_NODE) {
      parent.removeChild(node);
      continue;
    }
    const el = node as HTMLElement;
    if (DROPPED.has(el.tagName)) {
      parent.removeChild(el);
      continue;
    }
    clean(el);
    if (!ALLOWED.has(el.tagName)) {
      while (el.firstChild) parent.insertBefore(el.firstChild, el);
      parent.removeChild(el);
      continue;
    }
    for (const a of Array.from(el.attributes)) {
      const keep =
        (el.tagName === "A" && a.name === "href" && /^(https?:|mailto:)/i.test(a.value.trim())) ||
        (el.tagName === "MARK" && a.name === "class" && a.value === "ph");
      if (!keep) el.removeAttribute(a.name);
    }
  }
}

export function sanitizeHtml(html: string): string {
  const body = parse(String(html ?? ""));
  clean(body);
  return body.innerHTML;
}

/** Plain text with a line break after block elements. */
export function htmlToText(html: string): string {
  const body = parse(html);
  body.querySelectorAll("br").forEach((n) => n.replaceWith("\n"));
  body.querySelectorAll("*").forEach((n) => {
    if (BLOCK.has(n.tagName)) n.append("\n");
  });
  return (body.textContent ?? "").replace(/\n{3,}/g, "\n\n").trim();
}

const PLACEHOLDER_RE = /\[[A-Za-z][A-Za-z ]*\]/g;
export const countPlaceholders = (html: string) => (htmlToText(html).match(PLACEHOLDER_RE) ?? []).length;

/** Removes the yellow highlight but keeps the text. */
export function unmark(html: string): string {
  const body = parse(sanitizeHtml(html));
  body.querySelectorAll("mark").forEach((m) => m.replaceWith(document.createTextNode(m.textContent ?? "")));
  return body.innerHTML;
}

/** Print-ready version: sanitised, highlights turned into plain spans. */
export function printableHtml(html: string): string {
  const body = parse(sanitizeHtml(html));
  body.querySelectorAll("mark").forEach((m) => {
    const s = document.createElement("span");
    s.textContent = m.textContent;
    m.replaceWith(s);
  });
  return body.innerHTML;
}
