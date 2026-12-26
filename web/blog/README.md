miniCycle Blog Authoring Guide

Overview
- Write posts in Markdown under web/blog/posts
- Include YAML frontmatter at the top for metadata
- Images live in web/blog/assets
- Use a SoundCloud shortcode to embed audio players
- Run the build script to generate HTML pages next to your Markdown

Folder layout
- web/blog/
  - posts/               # your .md files here
  - assets/              # images/covers used by posts
  - styles/blog.css      # shared CSS for index + posts
  - styles/fonts.css     # self-hosted Inter + the blog's icons (see "Fonts and icons")
  - fonts/               # the font files and their licences
  - scripts/prefs.js     # theme + text size toggle (shared)
  - scripts/build.mjs    # Markdown → HTML + SoundCloud embed
  - package.json         # local build dependencies

Create a post
1) Copy posts/POST_TEMPLATE.md to posts/YYYY-MM-DD-your-title.md
2) Fill in frontmatter:
---
title: Your Post Title
date: Oct 2, 2025
excerpt: 1–2 sentences that show on the index.
tags: [Workflow, Productivity]
cover: assets/cover.jpg
---

3) Write your article in Markdown.
   - Links: [miniCycle](https://minicycle.app)
   - Relative links (local): [/product.html] or ../product.html
   - Images: place under web/blog/assets and reference as ../assets/img.png
   - Captions (optional):
     <figure>
       <img src="../assets/img.png" alt="desc" />
       <figcaption>Caption text.</figcaption>
     </figure>
   - SoundCloud audio:
     {{soundcloud: https://soundcloud.com/USER/TRACK}}

Build posts
- From web/blog:
  - npm install  # first time only
  - npm run build
- Outputs web/blog/posts/*.html alongside your .md files

Link from index
- Edit web/blog.html and set the card link to blog/posts/your-slug.html

Fonts and icons
- Everything is served from this site; the blog's security policy (web/netlify.toml)
  allows no outside font or icon host, so a link to Google Fonts or cdnjs will not load.
- Inter: Latin subset, weights 300/400/600/700, from @fontsource/inter.
- Icons: Font Awesome Free 6.4.2, cut down to the five icons the blog uses
  (fa-regular calendar, clock, moon, sun; fa-solid circle-half-stroke). Any other
  fa- class renders as an empty box, and `npm run test:site` fails on it.
- To add an icon: look up its code point in Font Awesome 6.4.2's all.min.css, rebuild
  the subset from the package's .ttf (its .woff2 does not subset) with every code point
  the blog needs, e.g.
    pyftsubset fa-regular-400.ttf --unicodes=U+F133,U+F017,U+F186,U+F185 \
      --flavor=woff2 --output-file=fonts/fa-regular-subset.woff2
  then add its `.fa-name::before { content: "\fXXX"; }` rule to styles/fonts.css.

Tips
- Keep titles under ~65 chars for good SEO
- Use a short excerpt (140–200 chars) to help readers scan
- Use descriptive alt text for all images
- Prefer lossless PNG or optimized JPEG/WebP under ~200–400 KB

Troubleshooting
- If images don’t appear, check the path: posts pages are at web/blog/posts/, so images should be referenced as ../assets/<file>
- If SoundCloud doesn’t load, confirm the track URL works in a browser and is public.
  The blog's security policy in web/netlify.toml does not allow outside frames, so an
  embed stays blank on the live site until that policy allows https://w.soundcloud.com
- If build fails, ensure Node 18+ and that npm install succeeded
