# CATCH THAT BOY!

A browser-based 3D Nigerian sibling-chase game prototype built with Three.js and Vite.

## Features in this build
- Procedural 3D characters and warm, furnished Nigerian-home-inspired rooms.
- Two selectable modes with the correct playable sibling: escape as the younger sibling, or chase as the older sibling.
- Keyboard and touch controls.
- Three-lane movement, jumping, sliding, collision, object dropping and throwing.
- Score, combo, chase proximity, pause, restart, synthesized original chase soundtrack and locally saved personal best.
- Room rotation through living room, kitchen, bedroom and hallway.
- No backend, login, database or paid API required.

## Requirements
- Node.js 20.19+ or 22.12+
- Internet connection for installing packages and loading the Google Fonts stylesheet.
- A modern browser with WebGL enabled.

## Run locally
```bash
npm install
npm run dev
```
Open the local URL printed by Vite.

## Build for deployment
```bash
npm run build
npm run preview
```
Vite outputs the production site into `dist/`.

## Deploy to Vercel
1. Create a GitHub repository and upload the contents of this folder.
2. Sign in to Vercel and choose **Add New → Project**.
3. Import the repository.
4. Framework preset: **Vite**.
5. Build command: `npm run build`.
6. Output directory: `dist`.
7. Click Deploy.

No environment variables are required.

## Controls
- A / Left arrow: move left
- D / Right arrow: move right
- Space / Up arrow: jump
- S / Down arrow: slide
- X or E: drop / throw an object
- Escape: pause / resume
- Mobile: swipe to move, jump or slide; on-screen buttons are also available.

## Current prototype scope
This is a playable first release focused on the core chase loop and first house environments. It does not yet contain the full 15-level, three-season campaign, finished custom character animation, voice acting, global leaderboard, online accounts or multiplayer. The current characters and furniture are generated from 3D primitives as an original lightweight placeholder art style; replace them with properly licensed or original rigged assets as the project grows.

## Important
The game uses browser localStorage for the personal-best record. Clearing browser site data may erase it. A global leaderboard or cross-device save requires a backend and server-side score validation.

All source files are at the repository root to make uploading from a mobile browser easier.
