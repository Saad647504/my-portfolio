# Saad Bachaoui, portfolio

A circuit board seen from above that turns out to be a city. Each landmark is a project.

**Live site:** https://saad647504.github.io/my-portfolio/

It is plain HTML, CSS and JavaScript. There is no framework, no build step and nothing to install except Node.js, which is only used to preview the site on your computer.

## Run it

You need [Node.js](https://nodejs.org) 18 or newer. There is nothing to install.

```bash
git clone https://github.com/Saad647504/my-portfolio.git
cd my-portfolio
npm run dev      # then open http://localhost:5173
npm run check    # looks for missing or oversized files
```

Opening `index.html` by double-clicking doesn't work, because browsers block JavaScript modules and 3D pictures from `file://`.

## Where things are

```
docs/                     the website. GitHub Pages publishes this folder
  index.html              every word on the site, and the page structure
  css/style.css           colours, type, spacing, phone layout
  js/app.js               the main program: board, scrolling, films, titles, demos, details, About
  js/board.glsl.js        the graphics-card program that paints the board and the Valex towers
  js/clock.js             the ProcrastiMate clock tower
  js/desk.js              the desk behind the board (About and Contact)
  assets/board            the circuit board, for wide and tall screens
  assets/scenes           still pictures of the projects, the parts of the plane, and the soft shading behind the titles
  assets/film             the camera flights (10 videos, 61 MB in total)
  assets/clock, desk      the layers of the clock tower and of the desk
  assets/fonts, icons     Mona Sans, browser icon, picture for shared links
tools/serve.mjs           the preview server
tools/check.mjs           a check to run before you publish
```

## How it works, in short

**One page, stacked scenes.** Every scene is always on the page, on top of the others. The program shows one and hides the rest. `at` says where the visitor is: 0 home, 1 Bombardier, 2 Valex, 3 UART, 4 ProcrastiMate.

**The board is drawn live.** The graphics card runs a small program (a *shader*) for every pixel, 60 times a second. That is how the copper can light up, the fog can move and the clock can show your real time.

**The plane is a small game.** Inside the hangar, each part of the plane has its own cut-out picture. The program keeps one number for how bright it glows and one for how far it pops out, and moves both a little every frame. The invisible outlines you click on are an SVG that sits exactly on top.

**The flights are videos.** They start and end on exactly the same picture as the live scene, so you don't see the change. Each video is downloaded only when the visitor gets close to needing it.

**The desk is flat pictures in a 3D space.** The city, the window, the monitor and the lamp each stand at their own distance, so they move differently when the camera pulls back. The monitor shows the live board, not a picture of it.

**The loop.** `frame()` runs before every screen refresh and calls `step()`, which moves everything forward by a tiny bit of time and draws it. If a computer is too slow, the picture gets a little softer instead of stuttering.

**Addresses.** `#valex`, `#valex-details`, `#about` and `#contact` are real links that can be shared.

**If something is missing.** With no 3D graphics or no JavaScript, visitors get a plain page with the same text. If a video doesn't load, fog takes its place. If someone's computer asks for less motion, the camera moves are skipped.

## Size

The whole site is about 69 MB, mostly video. The home page needs about 2.5 MB before you see it. Everything else follows in the background, close to when it's needed.

GitHub Pages publishes the `docs` folder of `main`.

## Credits

Typeface: Mona Sans by GitHub, SIL Open Font License (`MONA-SANS-LICENSE.txt`).
