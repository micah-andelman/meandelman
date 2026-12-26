#!/usr/bin/env bash
# Build dist/ and deploy to Cloudflare Pages (meandelman.com).
# CSS/JS links get a content hash (?v=...) so browsers never run a stale copy:
# the domain lets browsers cache .js/.css for 4 hours.
set -euo pipefail
cd "$(dirname "$0")"
# Start from an empty dist/ so files removed from the repo stop being served.
rm -rf dist
mkdir -p dist
python photos.py
cp styles.css layout.js main.js extras.js visuals.js otv3d.js hippo3d.js brimcam-elec.js brimcam-elec.css favicon.svg og-v3.png favicon.ico favicon-48.png favicon-96.png favicon-192.png favicon-512.png apple-touch-icon.png micahandelman-resume.pdf _redirects og.png og-buildfest.jpg og-otv-v3.jpg og-brimcam-v2.jpg og-brimcam-v3.jpg og-pluto.jpg og-pluto-v2.jpg og-hippocampus.jpg og-science.jpg og-v4.jpg og-buildfest-v2.jpg og-otv-v5.jpg og-brimcam-v5.jpg og-pluto-v3.jpg og-hippocampus-v2.jpg og-science-v3.jpg og-science-v2.jpg sitemap.xml robots.txt _headers dist/
cp -r fonts dist/
cp -r img dist/
[ -d photos ] && cp -r photos dist/
cp -r vendor dist/
cp -r models dist/
css=$(md5sum styles.css | cut -c1-8)
js=$(md5sum main.js | cut -c1-8)
xjs=$(md5sum extras.js | cut -c1-8)
vjs=$(md5sum visuals.js | cut -c1-8)
ljs=$(md5sum layout.js | cut -c1-8)
ojs=$(md5sum otv3d.js models/otv.glb | md5sum | cut -c1-8)
bjs=$(md5sum brimcam-elec.js | cut -c1-8)
hjs=$(md5sum hippo3d.js models/brain.bin | md5sum | cut -c1-8)
bcss=$(md5sum brimcam-elec.css | cut -c1-8)
# Every page gets the same hashed links and photo hookups.
for page in index.html buildfest.html otv.html brimcam.html pluto.html hippocampus.html science.html 404.html; do
  sed -e "s#href=\"\(/\?\)styles.css\"#href=\"\1styles.css?v=$css\"#" -e "s#src=\"\(/\?\)main.js\"#src=\"\1main.js?v=$js\"#" -e "s#src=\"\(/\?\)extras.js\"#src=\"\1extras.js?v=$xjs\"#" -e "s#src=\"\(/\?\)visuals.js\"#src=\"\1visuals.js?v=$vjs\"#" -e "s#src=\"\(/\?\)layout.js\"#src=\"\1layout.js?v=$ljs\"#" -e "s#src=\"\(/\?\)otv3d.js\"#src=\"\1otv3d.js?v=$ojs\"#" -e "s#src=\"hippo3d.js\"#src=\"hippo3d.js?v=$hjs\"#" -e "s#src=\"brimcam-elec.js\"#src=\"brimcam-elec.js?v=$bjs\"#" -e "s#href=\"brimcam-elec.css\"#href=\"brimcam-elec.css?v=$bcss\"#" "$page" > "dist/$page"
  # Attach each photos/<part>.jpg to the diagram note with the same key.
  for f in photos/*.jpg; do
    [ -e "$f" ] || continue
    k=$(basename "$f" .jpg)
    sed -i "s#<template data-k=\"$k\">#<template data-k=\"$k\" data-photo=\"$f\">#" "dist/$page"
  done
done
# The résumé keeps its name, so its links carry a content hash: the domain lets browsers keep
# PDFs for 4 hours, and a new hash makes them fetch an updated copy right away.
rpdf=$(md5sum micahandelman-resume.pdf | cut -c1-8)
sed -i "s#micahandelman-resume.pdf\"#micahandelman-resume.pdf?v=$rpdf\"#g" dist/*.html
# This month's revision letter and date in every title block.
python stamp.py
# Minify the shipped CSS and JS (sources stay readable in the repo).
for f in layout.js main.js extras.js visuals.js otv3d.js hippo3d.js brimcam-elec.js styles.css brimcam-elec.css; do npx -y esbuild@0.24.2 "$f" --minify --log-level=warning --outfile="dist/$f" --allow-overwrite; done
npx wrangler pages deploy dist --project-name meandelman --branch main --commit-dirty=true
