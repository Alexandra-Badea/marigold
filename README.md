# Marigold

A website for Marigold Coffee & Bakes, a café and bakery in London: a 3D cup tells the café's story as you scroll, and under it is everything people open a café's website for. Built with HTML, CSS and WebGL, with no libraries.

**Live:** [marigold.pagesbyalexa.com](https://marigold.pagesbyalexa.com/)

![The opening of the page](docs/hero.webp)

> Marigold is a made-up café. The page is real: the menu filters, ordering ahead works up to the last step (which says ordering on the website opens soon and gives the phone number, in the range Ofcom keeps for film and TV), and the page asks search engines not to index it.
>
> Designed and built by Alexandra Badea · [Pages by Alexa](https://pagesbyalexa.com)

## What's on the page

- **A story told as you scroll.** The camera moves round a marigold-glazed stoneware cup in three moments: the beans, the pour seen from above as milk draws a heart in the latte, and the cup ready to drink.
- **Open now, in London time.** The header says whether the café is open and until when, wherever the visitor is, and today's row lights up in the opening hours.
- **A menu people can read.** Coffee, bakes and brunch in tabs, with vegan and gluten-free filters, in text rather than a PDF.
- **Order ahead.** Pick a coffee, a milk and a time; a takeaway cup turns to show the order printed on its sleeve, with the price and when it's ready.
- **Made for phones.** A bar at the bottom to call, see the menu or order ahead, a map that tilts into place, and a number you can tap to call.

![The menu](docs/menu.webp)

![On a phone](docs/phone.webp)

## Made in code

The cup, saucer, beans, steam and milk are modelled and lit in the browser by a small 3D engine written for this site (`site/gl.js` and `site/scene.js`), so the page stays light. There are no photographs, stock images or AI images.

## Run it

You need Node 20 or newer. Nothing to install.

```
npm run dev      # builds dist/ and serves it at http://localhost:4321
npm run build    # just dist/
```

`build.mjs` puts the page's scripts into one, adds the font and copies the pictures. On Vercel it runs by itself (`vercel.json`).

The live site is served from [personal-site](https://github.com/Alexandra-Badea/personal-site) (`previews/marigold/`), where the videos of it are recorded too; the videos are in [pages-by-alexa-social](https://github.com/Alexandra-Badea/pages-by-alexa-social).
