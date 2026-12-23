// Chrome runs background code as a service worker, which cannot list several
// scripts in the manifest the way Firefox's background scripts do.
importScripts("store.js", "background.js");
