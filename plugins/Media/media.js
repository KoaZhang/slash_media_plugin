(function () {
  "use strict";

  try {

  const PluginApi = window.PluginApi;
  if (!PluginApi) {
    console.error("[Media] PluginApi was not found.");
    return;
  }

  const React = PluginApi.React;
  const e = React.createElement;
  const PLUGIN_VERSION = "0.1.3";
  console.info(`[Media] plugin loaded v${PLUGIN_VERSION}`);

  const SORT_OPTIONS = [
    { value: "date", label: "Date" },
    { value: "title", label: "Title" },
    { value: "rating100", label: "Rating" },
    { value: "created_at", label: "Created" },
    { value: "updated_at", label: "Updated" },
    { value: "path", label: "Path" },
  ];
  const SORT_VALUES = SORT_OPTIONS.map((option) => option.value);
  const PER_PAGE_OPTIONS = [25, 50, 100];
  const DEFAULT_STATE = {
    q: "",
    page: 1,
    perPage: 25,
    sort: "date",
    direction: "DESC",
  };
  const MEDIA_QUERY = `
    query MediaFind($filter: FindFilterType) {
      findScenes(filter: $filter) {
        count
        scenes {
          id
          title
          date
          rating100
          created_at
          updated_at
          paths {
            screenshot
            preview
          }
          files {
            path
            width
            height
            duration
          }
        }
      }
      findImages(filter: $filter) {
        count
        images {
          id
          title
          date
          rating100
          created_at
          updated_at
          paths {
            thumbnail
            preview
            image
          }
          files {
            path
            width
            height
          }
          visual_files {
            __typename
            ... on ImageFile {
              path
              width
              height
            }
            ... on VideoFile {
              path
              width
              height
              duration
            }
          }
        }
      }
    }
  `;

  function clampInt(value, fallback, allowedValues) {
    const parsed = Number.parseInt(value, 10);
    if (!Number.isFinite(parsed) || parsed < 1) {
      return fallback;
    }
    if (allowedValues && !allowedValues.includes(parsed)) {
      return fallback;
    }
    return parsed;
  }

  function readMediaState(search) {
    const params = new URLSearchParams(search || "");
    const sort = params.get("sort") || DEFAULT_STATE.sort;
    const direction = (params.get("direction") || DEFAULT_STATE.direction)
      .toUpperCase();

    return {
      q: params.get("q") || DEFAULT_STATE.q,
      page: clampInt(params.get("page"), DEFAULT_STATE.page),
      perPage: clampInt(
        params.get("perPage"),
        DEFAULT_STATE.perPage,
        PER_PAGE_OPTIONS
      ),
      sort: SORT_VALUES.includes(sort) ? sort : DEFAULT_STATE.sort,
      direction: direction === "ASC" ? "ASC" : "DESC",
    };
  }

  function writeMediaState(state, replace) {
    const params = new URLSearchParams();
    if (state.q) {
      params.set("q", state.q);
    }
    if (state.page !== DEFAULT_STATE.page) {
      params.set("page", String(state.page));
    }
    if (state.perPage !== DEFAULT_STATE.perPage) {
      params.set("perPage", String(state.perPage));
    }
    if (state.sort !== DEFAULT_STATE.sort) {
      params.set("sort", state.sort);
    }
    if (state.direction !== DEFAULT_STATE.direction) {
      params.set("direction", state.direction);
    }

    const search = params.toString() ? `?${params.toString()}` : "";
    const next = `${window.location.pathname}${search}`;

    if (replace) {
      window.history.replaceState(null, "", next);
    } else {
      window.history.pushState(null, "", next);
    }
  }

  function buildFindFilter(state, fetchLimit) {
    return {
      q: state.q || undefined,
      page: 1,
      per_page: fetchLimit,
      sort: state.sort,
      direction: state.direction,
    };
  }

  function getGraphQLEndpoint() {
    const base = document.querySelector("base");
    return new URL("graphql", base ? base.href : window.location.href).toString();
  }

  async function fetchGraphQL(query, variables, signal) {
    const response = await fetch(getGraphQLEndpoint(), {
      method: "POST",
      credentials: "same-origin",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query, variables }),
      signal,
    });

    if (!response.ok) {
      throw new Error(`GraphQL request failed with HTTP ${response.status}.`);
    }

    const payload = await response.json();
    if (payload.errors && payload.errors.length) {
      throw new Error(
        payload.errors.map((error) => error.message || String(error)).join("; ")
      );
    }

    return payload.data || {};
  }

  function useMediaData(state) {
    const [result, setResult] = React.useState({
      data: null,
      error: null,
      loading: true,
    });

    React.useEffect(() => {
      let active = true;
      const controller = window.AbortController
        ? new window.AbortController()
        : null;
      const fetchLimit = state.page * state.perPage;

      setResult((previous) => ({
        data: previous.data,
        error: null,
        loading: true,
      }));

      fetchGraphQL(
        MEDIA_QUERY,
        { filter: buildFindFilter(state, fetchLimit) },
        controller ? controller.signal : undefined
      )
        .then((data) => {
          if (active) {
            setResult({ data, error: null, loading: false });
          }
        })
        .catch((error) => {
          if (error && error.name === "AbortError") {
            return;
          }
          if (active) {
            console.error("[Media] GraphQL request failed.", error);
            setResult({ data: null, error, loading: false });
          }
        });

      return () => {
        active = false;
        if (controller) {
          controller.abort();
        }
      };
    }, [state.q, state.page, state.perPage, state.sort, state.direction]);

    return result;
  }

  function getPath(item) {
    const object = item.object;
    const file =
      (object.files && object.files[0]) ||
      (object.visual_files && object.visual_files[0]);
    return (file && file.path) || object.path || "";
  }

  function getTitle(item) {
    if (item.type === "scene") {
      return item.object.title || getPath(item) || `Scene ${item.object.id}`;
    }
    return item.object.title || getPath(item) || `Image ${item.object.id}`;
  }

  function getSortValue(item, sort) {
    const object = item.object;
    if (sort === "title") {
      return getTitle(item).toLocaleLowerCase();
    }
    if (sort === "path") {
      return getPath(item).toLocaleLowerCase();
    }
    if (sort === "rating100") {
      return object.rating100 || 0;
    }
    return object[sort] || "";
  }

  function compareValues(a, b) {
    if (typeof a === "number" || typeof b === "number") {
      return Number(a || 0) - Number(b || 0);
    }
    return String(a || "").localeCompare(String(b || ""), undefined, {
      numeric: true,
      sensitivity: "base",
    });
  }

  function compareMediaItems(sort, direction) {
    const multiplier = direction === "ASC" ? 1 : -1;
    return (a, b) => {
      const primary = compareValues(getSortValue(a, sort), getSortValue(b, sort));
      if (primary !== 0) {
        return primary * multiplier;
      }

      const secondary = compareValues(getTitle(a), getTitle(b));
      if (secondary !== 0) {
        return secondary;
      }

      return compareValues(`${a.type}:${a.object.id}`, `${b.type}:${b.object.id}`);
    };
  }

  function useCardWidth() {
    const ref = React.useRef(null);
    const [width, setWidth] = React.useState(280);

    React.useEffect(() => {
      const element = ref.current;
      if (!element) {
        return undefined;
      }

      const update = () => {
        const containerWidth = element.getBoundingClientRect().width || 280;
        const preferredWidth = 280;
        const columns = Math.max(1, Math.floor(containerWidth / preferredWidth));
        const gap = 16;
        const nextWidth = Math.max(
          220,
          Math.floor((containerWidth - gap * columns) / columns)
        );
        setWidth(Math.min(340, nextWidth));
      };

      update();

      if (window.ResizeObserver) {
        const observer = new ResizeObserver(update);
        observer.observe(element);
        return () => observer.disconnect();
      }

      window.addEventListener("resize", update);
      return () => window.removeEventListener("resize", update);
    }, []);

    return [ref, width];
  }

  function LoadingMessage() {
    return e("div", { className: "stash-media-empty" }, "Loading...");
  }

  function ErrorMessage(props) {
    const error = props.error;
    return e(
      "div",
      { className: "alert alert-danger stash-media-error" },
      e("strong", null, "Media failed to load."),
      e("div", null, error && error.message ? error.message : String(error))
    );
  }

  class MediaErrorBoundary extends React.Component {
    constructor(props) {
      super(props);
      this.state = { error: null };
    }

    static getDerivedStateFromError(error) {
      return { error };
    }

    componentDidCatch(error, info) {
      console.error("[Media] Render failed.", error, info);
    }

    render() {
      if (this.state.error) {
        return e(
          "div",
          { className: "container-fluid stash-media-page" },
          e("h3", null, "Media"),
          e(ErrorMessage, { error: this.state.error })
        );
      }

      return this.props.children;
    }
  }

  function MediaToolbar(props) {
    const state = props.state;
    const [text, setText] = React.useState(state.q);

    React.useEffect(() => {
      setText(state.q);
    }, [state.q]);

    const updateState = (patch) => {
      props.onChange(Object.assign({}, state, patch, { page: 1 }));
    };

    const onSubmit = (event) => {
      event.preventDefault();
      updateState({ q: text.trim() });
    };

    return e(
      "form",
      { className: "stash-media-toolbar", onSubmit },
      e(
        "div",
        { className: "stash-media-search" },
        e(
          "label",
          { className: "form-label" },
          "Search media"
        ),
        e(
          "div",
          { className: "input-group" },
          e("input", {
            className: "form-control",
            type: "search",
            value: text,
            placeholder: "Search scenes and images",
            onChange: (event) => setText(event.target.value),
          }),
          e(
            "button",
            { className: "btn btn-primary", type: "submit" },
            "Search"
          )
        )
      ),
      e(
        "div",
        { className: "stash-media-control" },
        e("label", { className: "form-label" }, "Sort"),
        e(
          "select",
          {
            className: "form-control",
            value: state.sort,
            onChange: (event) => updateState({ sort: event.target.value }),
          },
          SORT_OPTIONS.map((option) =>
            e("option", { key: option.value, value: option.value }, option.label)
          )
        )
      ),
      e(
        "div",
        { className: "stash-media-control" },
        e("label", { className: "form-label" }, "Direction"),
        e(
          "select",
          {
            className: "form-control",
            value: state.direction,
            onChange: (event) => updateState({ direction: event.target.value }),
          },
          e("option", { value: "DESC" }, "Descending"),
          e("option", { value: "ASC" }, "Ascending")
        )
      ),
      e(
        "div",
        { className: "stash-media-control" },
        e("label", { className: "form-label" }, "Per page"),
        e(
          "select",
          {
            className: "form-control",
            value: state.perPage,
            onChange: (event) =>
              updateState({ perPage: Number.parseInt(event.target.value, 10) }),
          },
          PER_PAGE_OPTIONS.map((value) =>
            e("option", { key: value, value }, String(value))
          )
        )
      ),
      e(
        "div",
        { className: "stash-media-actions" },
        e(
          "button",
          {
            className: "btn btn-secondary",
            type: "button",
            onClick: () => {
              setText("");
              props.onChange(Object.assign({}, DEFAULT_STATE));
            },
          },
          "Reset"
        )
      )
    );
  }

  function PaginationControls(props) {
    const page = props.page;
    const pageCount = props.pageCount;
    const canGoBack = page > 1;
    const canGoForward = page < pageCount;

    const go = (nextPage) => {
      props.onChange(Math.min(Math.max(nextPage, 1), pageCount || 1));
    };

    return e(
      "div",
      { className: "stash-media-pagination" },
      e(
        "button",
        {
          className: "btn btn-secondary",
          disabled: !canGoBack,
          onClick: () => go(1),
          type: "button",
        },
        "First"
      ),
      e(
        "button",
        {
          className: "btn btn-secondary",
          disabled: !canGoBack,
          onClick: () => go(page - 1),
          type: "button",
        },
        "Previous"
      ),
      e(
        "span",
        { className: "stash-media-page-indicator" },
        `Page ${pageCount ? page : 0} of ${pageCount}`
      ),
      e(
        "button",
        {
          className: "btn btn-secondary",
          disabled: !canGoForward,
          onClick: () => go(page + 1),
          type: "button",
        },
        "Next"
      ),
      e(
        "button",
        {
          className: "btn btn-secondary",
          disabled: !canGoForward,
          onClick: () => go(pageCount),
          type: "button",
        },
        "Last"
      )
    );
  }

  function firstItem(items) {
    return items && items.length ? items[0] : undefined;
  }

  function getPreviewPath(item) {
    const object = item.object;
    if (item.type === "scene") {
      return (
        (object.paths && (object.paths.screenshot || object.paths.preview)) || ""
      );
    }
    return (
      (object.paths && (object.paths.preview || object.paths.thumbnail)) || ""
    );
  }

  function getDetailPath(item) {
    return item.type === "scene"
      ? `/scenes/${item.object.id}`
      : `/images/${item.object.id}`;
  }

  function getDate(item) {
    return item.object.date || item.object.created_at || "";
  }

  function getResolution(item) {
    const file =
      firstItem(item.object.files) || firstItem(item.object.visual_files) || {};
    if (file.width && file.height) {
      return `${file.width} x ${file.height}`;
    }
    return "";
  }

  function formatSeconds(seconds) {
    const total = Math.max(0, Math.floor(seconds || 0));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    const tail = `${String(minutes).padStart(2, "0")}:${String(secs).padStart(
      2,
      "0"
    )}`;
    return hours ? `${hours}:${tail}` : tail;
  }

  function MediaCard(props) {
    const item = props.item;
    const isScene = item.type === "scene";
    const title = getTitle(item);
    const previewPath = getPreviewPath(item);
    const file = firstItem(item.object.files) || {};
    const resolution = getResolution(item);
    const date = getDate(item);

    return e(
      "a",
      {
        className: "stash-media-card-link",
        href: getDetailPath(item),
      },
      e(
        "article",
        { className: `stash-media-simple-card ${item.type}` },
        e(
          "div",
          { className: "stash-media-thumb" },
          previewPath
            ? e("img", {
                alt: "",
                loading: "lazy",
                src: previewPath,
              })
            : e("div", { className: "stash-media-no-thumb" }, "No preview"),
          e(
            "span",
            {
              className: `stash-media-type-badge ${item.type}`,
            },
            isScene ? "Scene" : "Image"
          ),
          isScene && file.duration
            ? e(
                "span",
                { className: "stash-media-duration" },
                formatSeconds(file.duration)
              )
            : null
        ),
        e(
          "div",
          { className: "stash-media-card-body" },
          e("div", { className: "stash-media-card-title", title }, title),
          e(
            "div",
            { className: "stash-media-card-meta" },
            [date, resolution].filter(Boolean).join(" | ")
          )
        )
      )
    );
  }

  function MediaGrid(props) {
    const [gridRef, cardWidth] = useCardWidth();

    return e(
      "div",
      { className: "stash-media-grid", ref: gridRef },
      props.items.map((item) =>
        e(
          "div",
          {
            className: "stash-media-card",
            key: `${item.type}-${item.object.id}`,
            style: { width: `${cardWidth}px` },
          },
          e(MediaCard, { item })
        )
      )
    );
  }

  function MediaPage() {
    const [state, setState] = React.useState(() =>
      readMediaState(window.location.search)
    );

    React.useEffect(() => {
      const onPopState = () => setState(readMediaState(window.location.search));
      window.addEventListener("popstate", onPopState);
      return () => window.removeEventListener("popstate", onPopState);
    }, []);

    const mediaResult = useMediaData(state);
    const data = mediaResult.data || {};

    const scenesPayload =
      data && data.findScenes ? data.findScenes : {};
    const imagesPayload =
      data && data.findImages ? data.findImages : {};
    const scenes = scenesPayload.scenes || [];
    const images = imagesPayload.images || [];
    const totalCount = (scenesPayload.count || 0) + (imagesPayload.count || 0);
    const pageCount = Math.ceil(totalCount / state.perPage);
    const loading = mediaResult.loading;
    const error = mediaResult.error;

    const mergedItems = React.useMemo(() => {
      const items = scenes
        .map((scene) => ({ type: "scene", object: scene }))
        .concat(images.map((image) => ({ type: "image", object: image })));
      items.sort(compareMediaItems(state.sort, state.direction));
      const start = (state.page - 1) * state.perPage;
      return items.slice(start, start + state.perPage);
    }, [scenes, images, state.sort, state.direction, state.page, state.perPage]);

    React.useEffect(() => {
      if (!loading && pageCount > 0 && state.page > pageCount) {
        const nextState = Object.assign({}, state, { page: pageCount });
        setState(nextState);
        writeMediaState(nextState, true);
      }
    }, [loading, pageCount, state]);

    const changeState = (nextState) => {
      setState(nextState);
      writeMediaState(nextState, false);
    };
    const changePage = (page) => {
      const nextState = Object.assign({}, state, { page });
      setState(nextState);
      writeMediaState(nextState, false);
    };

    return e(
      "div",
      { className: "container-fluid stash-media-page" },
      e("h3", null, "Media"),
      e(MediaToolbar, { state, onChange: changeState }),
      error ? e(ErrorMessage, { error }) : null,
      loading ? e(LoadingMessage) : null,
      !loading && !error
        ? e(
            React.Fragment,
            null,
            e(
              "div",
              { className: "stash-media-summary" },
              e(
                "div",
                null,
                `${totalCount} media items (${scenesPayload.count || 0} scenes, ${
                  imagesPayload.count || 0
                } images)`
              ),
              pageCount > 1
                ? e(PaginationControls, {
                    page: state.page,
                    pageCount,
                    onChange: changePage,
                  })
                : null
            ),
            mergedItems.length
              ? e(MediaGrid, { items: mergedItems })
              : e(
                  "div",
                  { className: "alert alert-info stash-media-empty" },
                  "No media found."
                ),
            pageCount > 1
              ? e(PaginationControls, {
                  page: state.page,
                  pageCount,
                  onChange: changePage,
                })
              : null
          )
        : null
    );
  }

  function MediaNavItem() {
    console.info(`[Media] route render v${PLUGIN_VERSION}`);
    return e(MediaErrorBoundary, null, e(MediaPage));
  }

  function setNavActiveState(item) {
    const active = window.location.pathname.replace(/\/$/, "") === "/media";
    item.classList.toggle("active", active);
    const link = item.querySelector("a");
    if (link) {
      link.classList.toggle("active", active);
    }
  }

  function makeMediaNavElement() {
    const item = document.createElement("div");
    item.className = "nav-link col-4 col-sm-3 col-md-2 col-lg-auto";
    item.setAttribute("data-rb-event-key", "/media");
    item.setAttribute("data-stash-media-nav", "true");

    const link = document.createElement("a");
    link.className = "stash-media-nav-link";
    link.href = "/media";

    const button = document.createElement("button");
    button.type = "button";
    button.className =
      "btn minimal p-4 p-xl-2 d-flex d-xl-inline-block flex-column justify-content-between align-items-center";

    const icon = document.createElement("span");
    icon.className = "nav-menu-icon d-block d-xl-inline mb-2 mb-xl-0";
    icon.textContent = "M";

    const label = document.createElement("span");
    label.textContent = "Media";

    button.appendChild(icon);
    button.appendChild(label);
    link.appendChild(button);
    item.appendChild(link);
    setNavActiveState(item);

    return item;
  }

  function findMenuNav() {
    return document.querySelector(".top-nav .navbar-collapse .navbar-nav");
  }

  function findImagesNavItem(menuNav) {
    const direct = menuNav.querySelector('[data-rb-event-key="/images"]');
    if (direct) {
      return direct;
    }

    return Array.prototype.find.call(menuNav.children, (child) =>
      /(^|\s)Images(\s|$)/.test(child.textContent || "")
    );
  }

  function injectMediaNav() {
    const existing = document.querySelector('[data-stash-media-nav="true"]');
    if (existing) {
      setNavActiveState(existing);
      return;
    }

    const menuNav = findMenuNav();
    if (!menuNav) {
      return;
    }

    const item = makeMediaNavElement();
    const imagesItem = findImagesNavItem(menuNav);
    if (imagesItem && imagesItem.parentElement === menuNav) {
      imagesItem.insertAdjacentElement("afterend", item);
    } else {
      menuNav.appendChild(item);
    }
    console.info(`[Media] nav injected v${PLUGIN_VERSION}`);
  }

  function startMediaNavInjection() {
    injectMediaNav();

    const observer = new MutationObserver(injectMediaNav);
    observer.observe(document.body, { childList: true, subtree: true });

    window.addEventListener("popstate", injectMediaNav);
    if (PluginApi.Event && PluginApi.Event.addEventListener) {
      PluginApi.Event.addEventListener("stash:location", injectMediaNav);
    }
  }

  PluginApi.register.route("/media", MediaNavItem);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startMediaNavInjection);
  } else {
    startMediaNavInjection();
  }
  } catch (error) {
    console.error("[Media] Failed to initialise plugin.", error);
  }
})();
