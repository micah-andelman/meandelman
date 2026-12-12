"""Check the built site in dist/ for broken internal links and missing assets.

Run after build.sh. Exits 1 and lists every problem if anything an HTML page,
the stylesheet, the sitemap or _redirects points at is missing from dist/.
Some missing files are warnings, not errors, because they're optional on
purpose: asset paths that only appear inside JS, anything in OPTIONAL below,
and anything inside a [data-media] section (main.js hides those sections
until every file in them loads).

    python3 check.py
"""
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

DIST = Path(__file__).parent / "dist"
SITE = "meandelman.com"
LINK_ATTRS = {"href", "src", "poster", "data-photo", "data-src", "data"}
# Paths a page links to on purpose before the file exists: reported as warnings, not errors.
# Remove an entry once its file is committed.
OPTIONAL = {
    "img/brimcam/pov.mp4",  # BrimCam POV clip; the 3D scene only cuts to it when it loads
}
errors, warnings = [], []


class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.refs, self.ids = [], set()
        self.optional = set()  # refs inside a [data-media] section
        self.media = None  # [tag, depth] of the open [data-media] element

    def handle_endtag(self, tag):
        if self.media and tag == self.media[0]:
            self.media[1] -= 1
            if self.media[1] == 0:
                self.media = None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if self.media and tag == self.media[0]:
            self.media[1] += 1
        elif self.media is None and "data-media" in a:
            self.media = [tag, 1]
        before = len(self.refs)
        self._collect(tag, attrs)
        if self.media:
            self.optional.update(self.refs[before:])

    def _collect(self, tag, attrs):
        a = dict(attrs)
        if a.get("id"):
            self.ids.add(a["id"])
        if tag == "a" and a.get("name"):
            self.ids.add(a["name"])
        for k, v in attrs:
            if v is None:
                continue
            if k in LINK_ATTRS:
                self.refs.append(v)
            elif k in ("srcset", "imagesrcset"):
                self.refs += [c.strip().split()[0] for c in v.split(",") if c.strip()]
            elif k == "content" and tag == "meta" and SITE in v and v.startswith("http"):
                self.refs.append(v)  # og:image, twitter:image, canonical-style metas
            elif k == "style":
                self.refs += re.findall(r"url\(\s*['\"]?([^'\")]+)", v)


def redirects():
    """Source paths that _redirects answers, so links to them count as fine."""
    out, f = set(), DIST / "_redirects"
    if not f.exists():
        errors.append("_redirects: missing from dist/")
        return out
    for n, line in enumerate(f.read_text(encoding="utf-8").splitlines(), 1):
        parts = line.split("#", 1)[0].split()
        if len(parts) >= 2:
            out.add(parts[0])
            check(parts[1], "/", f"_redirects:{n}", {})
    return out


def target(path, base):
    """The file in dist/ that a site path resolves to, or None."""
    p = path if path.startswith("/") else base.rsplit("/", 1)[0] + "/" + path
    parts = []
    for seg in p.split("/"):
        if seg == "..":
            if parts:
                parts.pop()
        elif seg not in ("", "."):
            parts.append(seg)
    rel = "/".join(parts)
    for cand in (rel, rel + ".html", rel + "/index.html", "index.html" if not rel else None):
        if cand is not None and (DIST / cand).is_file():
            return cand
    return None


def check(ref, base, where, ids_by_page, redirect_sources=frozenset(), optional=frozenset()):
    ref = ref.strip()
    if not ref or ref.startswith(("mailto:", "tel:", "data:", "javascript:", "blob:", "%23")):
        return
    u = urlsplit(ref)
    if u.scheme or u.netloc:
        if u.netloc.removeprefix("www.") != SITE:
            return  # external links aren't checked
    path = unquote(u.path)
    if not path:  # "#section" on the same page
        page = base.lstrip("/")
    else:
        if ("/" + path.lstrip("/")) in redirect_sources:
            return
        page = target(path, base)
        if page is None and path.lstrip("/") in OPTIONAL:
            warnings.append(f"{where}: {ref} is not in dist/ yet (listed as optional in check.py)")
            return
        if page is None and ref in optional:
            warnings.append(f"{where}: {ref} is not in dist/ yet (inside a [data-media] section, hidden until its files load)")
            return
        if page is None:
            errors.append(f"{where}: {ref} -> nothing in dist/ at that path")
            return
    if u.fragment and page in ids_by_page and u.fragment not in ids_by_page[page]:
        errors.append(f"{where}: {ref} -> no id=\"{u.fragment}\" on {page}")


def main():
    if not DIST.is_dir():
        sys.exit("dist/ not found: run ./build.sh first")
    pages = {}
    for f in sorted(DIST.glob("*.html")):
        p = Page()
        p.feed(f.read_text(encoding="utf-8"))
        pages[f.name] = p
    ids = {name: p.ids for name, p in pages.items()}
    sources = redirects()
    for name, p in pages.items():
        # 404.html is served at whatever address was broken, so its links must be absolute.
        for ref in p.refs:
            if name == "404.html" and not urlsplit(ref).scheme and not ref.startswith(("/", "#", "mailto:", "tel:", "data:")):
                errors.append(f"404.html: {ref} is relative; it breaks when the 404 page is served at /a/b")
            check(ref, "/" + name, name, ids, sources, p.optional)
    for css in sorted(DIST.glob("**/*.css")):
        rel = "/" + css.relative_to(DIST).as_posix()
        for ref in re.findall(r"url\(\s*['\"]?([^'\")]+)", css.read_text(encoding="utf-8")):
            check(ref, rel, rel.lstrip("/"), ids)
    sm = DIST / "sitemap.xml"
    if sm.exists():
        for loc in re.findall(r"<loc>([^<]+)</loc>", sm.read_text(encoding="utf-8")):
            check(loc, "/", "sitemap.xml", ids, sources)
    # Asset paths written as strings in the scripts: warn only.
    asset = re.compile(r"""["'`]/?((?:img|models|vendor|fonts|photos)/[\w./-]+\.\w+)["'`]""")
    for js in sorted(DIST.glob("*.js")):
        for ref in sorted(set(asset.findall(js.read_text(encoding="utf-8")))):
            if not (DIST / ref).is_file():
                warnings.append(f"{js.name}: \"{ref}\" is not in dist/ (fine if the script treats it as optional)")
    for w in dict.fromkeys(warnings):
        print(f"warning: {w}")
    for e in dict.fromkeys(errors):
        print(f"error: {e}")
    n = sum(len(p.refs) for p in pages.values())
    print(f"checked {len(pages)} pages, {n} links: {len(set(errors))} errors, {len(set(warnings))} warnings")
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    main()
