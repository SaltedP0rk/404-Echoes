# 404 // ECHOES — Alpha 0.8.8 playtest

## Deploy on GitHub Pages
1. Create a public repository named `404-echoes`. Do not add an open-source license unless you intend to grant those rights.
2. Extract the release ZIP. Upload the files INSIDE the release folder directly to the repository root (not the ZIP or containing folder). Commit to `main`.
3. Settings > Pages > Build and deployment > Deploy from a branch > main > / (root) > Save.
4. Once deployment completes, visit the URL shown in Settings > Pages. Use HTTPS. Share that URL with testers.
5. Test a named Standard save, reload, export and import into an empty slot on each device before distributing widely.

All art and game code are embedded in index.html. No build step, npm or server required. The manifest and service worker enable installation/offline caching. First online load required. Close and reopen all game tabs after an update; never update during unsaved gameplay. For future versions, increment the service worker CACHE version and deploy the full release together. Keep the same site origin and save key. Separate browser profiles/installed apps may have separate storage; back up before switching. No cloud sync. Older local HTML saves do not automatically migrate to the hosted origin.

Standard backup files are trusted, user-controlled checkpoints, not a secure anti-cheat format. Import only your own trusted saves. Hardcore export/import is intentionally disabled. Browser data deletion may erase saves. The game code and art are visible in a public repository; an unadvertised link is not access control. Do not publish private tester data in the repository.

Playtester instructions: `playtest.html`. Feedback and reports are manual, not sent to a server.

Gameplay is unchanged from Alpha 0.8.7. This release focuses on distribution and backup tools. Actual iPhone/Android installation and persistence require device testing.
