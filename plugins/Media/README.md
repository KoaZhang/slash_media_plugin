# Media

Media adds a `/media` page to Stash and appends a Media button after Images in the top navigation.

The page mixes the same scenes and images that Stash already exposes through the native Scenes and Images pages. Items remain native Stash objects: scene cards open `/scenes/:id`, and image cards open `/images/:id`.

## Features

- Mixed scene and image grid.
- Search with the same top-level `q` filter used by Stash list queries.
- Sorting by date, title, rating, created time, updated time, or path.
- URL-backed state for `q`, `page`, `perPage`, `sort`, and `direction`.
- Pagination based on the combined scene and image counts.

## Install

Copy the `Media` directory into the Stash `plugins` directory, then reload plugins from Settings > Plugins.

After replacing an older copy, do a full browser reload. The console should include
`[Media] plugin loaded v0.1.3`; if it does not, the browser or Stash is still
serving an older plugin script.

## Scope

This first version is browse-only. It does not implement mixed bulk edit, delete, export, generate, wall view, list view, tagger view, or lightbox mode. Those actions are split by object type in the native Stash UI, so they are intentionally left out to keep the mixed page stable.
