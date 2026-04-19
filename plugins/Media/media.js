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
  const PLUGIN_VERSION = "0.6.0";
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
  const TYPE_OPTIONS = [
    { value: "all", label: "All" },
    { value: "scene", label: "Scenes" },
    { value: "image", label: "Images" },
  ];
  const TYPE_VALUES = TYPE_OPTIONS.map((option) => option.value);
  const VIEW_OPTIONS = [
    { value: "grid", label: "Grid" },
    { value: "list", label: "List" },
    { value: "wall", label: "Wall" },
  ];
  const VIEW_VALUES = VIEW_OPTIONS.map((option) => option.value);
  const PER_PAGE_OPTIONS = [25, 50, 100];
  const DEFAULT_STATE = {
    q: "",
    page: 1,
    perPage: 25,
    sort: "date",
    direction: "DESC",
    type: "all",
    view: "grid",
  };
  const MEDIA_QUERY = `
    query MediaFind(
      $filter: FindFilterType
      $includeScenes: Boolean!
      $includeImages: Boolean!
    ) {
      findScenes(filter: $filter) @include(if: $includeScenes) {
        count
        scenes {
          id
          title
          details
          date
          rating100
          o_counter
          play_count
          organized
          created_at
          updated_at
          studio {
            id
            name
          }
          performers {
            id
            name
          }
          tags {
            id
            name
          }
          galleries {
            id
            title
          }
          paths {
            screenshot
            preview
            webp
            vtt
          }
          files {
            path
            size
            width
            height
            duration
          }
        }
      }
      findImages(filter: $filter) @include(if: $includeImages) {
        count
        images {
          id
          title
          details
          date
          rating100
          o_counter
          organized
          created_at
          updated_at
          studio {
            id
            name
          }
          performers {
            id
            name
          }
          tags {
            id
            name
          }
          galleries {
            id
            title
          }
          paths {
            thumbnail
            preview
            image
          }
          files {
            path
            size
            width
            height
          }
          visual_files {
            __typename
            ... on ImageFile {
              path
              size
              width
              height
            }
            ... on VideoFile {
              path
              size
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
    const type = params.get("type") || DEFAULT_STATE.type;
    const view = params.get("view") || DEFAULT_STATE.view;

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
      type: TYPE_VALUES.includes(type) ? type : DEFAULT_STATE.type,
      view: VIEW_VALUES.includes(view) ? view : DEFAULT_STATE.view,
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
    if (state.type !== DEFAULT_STATE.type) {
      params.set("type", state.type);
    }
    if (state.view !== DEFAULT_STATE.view) {
      params.set("view", state.view);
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
        {
          filter: buildFindFilter(state, fetchLimit),
          includeScenes: state.type === "all" || state.type === "scene",
          includeImages: state.type === "all" || state.type === "image",
        },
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
    }, [
      state.q,
      state.page,
      state.perPage,
      state.sort,
      state.direction,
      state.type,
    ]);

    return result;
  }

  function firstItem(items) {
    return items && items.length ? items[0] : undefined;
  }

  function getObjectFile(object) {
    return firstItem(object.files) || firstItem(object.visual_files) || {};
  }

  function getObjectPath(object) {
    const file = getObjectFile(object);
    return (file && file.path) || object.path || "";
  }

  function getObjectPreview(type, object) {
    if (type === "scene") {
      return (
        (object.paths &&
          (object.paths.screenshot || object.paths.webp || object.paths.preview)) ||
        ""
      );
    }
    return (
      (object.paths &&
        (object.paths.preview || object.paths.thumbnail || object.paths.image)) ||
      ""
    );
  }

  function getObjectTitle(type, object) {
    const fallback = type === "scene" ? `Scene ${object.id}` : `Image ${object.id}`;
    return object.title || getObjectPath(object) || fallback;
  }

  function namesSummary(items, maxItems) {
    if (!items || !items.length) {
      return "";
    }

    const names = items
      .slice(0, maxItems)
      .map((item) => item.name || item.title)
      .filter(Boolean);
    const more = items.length - names.length;
    return more > 0 ? `${names.join(", ")} +${more}` : names.join(", ");
  }

  function normalizeMediaItem(type, object) {
    const file = getObjectFile(object);
    const width = file.width || 0;
    const height = file.height || 0;
    const path = getObjectPath(object);
    const title = getObjectTitle(type, object);

    return {
      type,
      id: object.id,
      title,
      detailUrl: type === "scene" ? `/scenes/${object.id}` : `/images/${object.id}`,
      preview: getObjectPreview(type, object),
      date: object.date || object.created_at || "",
      rating100: object.rating100 || 0,
      created_at: object.created_at || "",
      updated_at: object.updated_at || "",
      path,
      details: object.details || "",
      width,
      height,
      duration: type === "scene" ? file.duration || 0 : 0,
      size: file.size || 0,
      studioName: object.studio && object.studio.name ? object.studio.name : "",
      performerCount: object.performers ? object.performers.length : 0,
      performerSummary: namesSummary(object.performers, 2),
      tagCount: object.tags ? object.tags.length : 0,
      tagSummary: namesSummary(object.tags, 3),
      galleryCount: object.galleries ? object.galleries.length : 0,
      gallerySummary: namesSummary(object.galleries, 2),
      organized: !!object.organized,
      oCounter: object.o_counter || 0,
      playCount: type === "scene" ? object.play_count || 0 : 0,
    };
  }

  function getTitle(item) {
    return item.title;
  }

  function getSortValue(item, sort) {
    if (sort === "title") {
      return item.title.toLocaleLowerCase();
    }
    if (sort === "path") {
      return item.path.toLocaleLowerCase();
    }
    if (sort === "rating100") {
      return item.rating100 || 0;
    }
    return item[sort] || "";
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

      return compareValues(`${a.type}:${a.id}`, `${b.type}:${b.id}`);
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
        const preferredWidth = 300;
        const columns = Math.max(1, Math.floor(containerWidth / preferredWidth));
        const gap = 16;
        const nextWidth = Math.max(
          240,
          Math.floor((containerWidth - gap * columns) / columns)
        );
        setWidth(Math.min(360, nextWidth));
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
        e("label", { className: "form-label" }, "Type"),
        e(
          "select",
          {
            className: "form-control",
            value: state.type,
            onChange: (event) => updateState({ type: event.target.value }),
          },
          TYPE_OPTIONS.map((option) =>
            e("option", { key: option.value, value: option.value }, option.label)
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
        { className: "stash-media-control" },
        e("label", { className: "form-label" }, "View"),
        e(
          "select",
          {
            className: "form-control",
            value: state.view,
            onChange: (event) => updateState({ view: event.target.value }),
          },
          VIEW_OPTIONS.map((option) =>
            e("option", { key: option.value, value: option.value }, option.label)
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

  function formatResolution(width, height) {
    return width && height ? `${width} x ${height}` : "";
  }

  function formatFileSize(size) {
    const value = Number(size || 0);
    if (!value) {
      return "";
    }

    const units = ["B", "KB", "MB", "GB", "TB"];
    let amount = value;
    let index = 0;
    while (amount >= 1024 && index < units.length - 1) {
      amount /= 1024;
      index += 1;
    }

    const fixed = amount >= 10 || index === 0 ? 0 : 1;
    return `${amount.toFixed(fixed)} ${units[index]}`;
  }

  function countLabel(count, singular, plural) {
    if (!count) {
      return "";
    }
    return `${count} ${count === 1 ? singular : plural}`;
  }

  function MediaChip(props) {
    if (!props.children) {
      return null;
    }

    return e(
      "span",
      {
        className: props.className
          ? `stash-media-chip ${props.className}`
          : "stash-media-chip",
        title: props.title || "",
      },
      props.children
    );
  }

  function mediaKey(item) {
    return `${item.type}:${item.id}`;
  }

  function selectedField(type) {
    return type === "scene" ? "selectedScenes" : "selectedImages";
  }

  function selectionCount(selection) {
    return selection.selectedScenes.length + selection.selectedImages.length;
  }

  function isItemSelected(selection, item) {
    return selection[selectedField(item.type)].includes(item.id);
  }

  function setItemSelection(selection, item, selected) {
    const field = selectedField(item.type);
    const values = selection[field];
    const exists = values.includes(item.id);
    if (selected && !exists) {
      selection[field] = values.concat(item.id);
    } else if (!selected && exists) {
      selection[field] = values.filter((id) => id !== item.id);
    }
  }

  function makeSelectionCopy(selection) {
    return {
      selectedScenes: selection.selectedScenes.slice(),
      selectedImages: selection.selectedImages.slice(),
      lastKey: selection.lastKey,
    };
  }

  function selectedIdText(selection) {
    return selection.selectedScenes
      .map((id) => `scene:${id}`)
      .concat(selection.selectedImages.map((id) => `image:${id}`))
      .join("\n");
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }

    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "readonly");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand("copy");
    document.body.removeChild(textarea);
    return Promise.resolve();
  }

  function absoluteUrl(path) {
    return new URL(path, window.location.origin).href;
  }

  function openDetailInNewTab(item) {
    window.open(item.detailUrl, "_blank", "noopener");
  }

  function detailRows(item) {
    const isScene = item.type === "scene";
    return [
      ["Type", typeLabel(item)],
      ["Date", item.date],
      ["Rating", item.rating100 ? String(item.rating100) : ""],
      ["Resolution", formatResolution(item.width, item.height)],
      ["Duration", isScene && item.duration ? formatSeconds(item.duration) : ""],
      ["Size", formatFileSize(item.size)],
      ["Studio", item.studioName],
      ["Performers", item.performerSummary],
      ["Tags", item.tagSummary],
      ["Galleries", item.gallerySummary],
      ["Organized", item.organized ? "Yes" : ""],
      ["O Counter", item.oCounter ? String(item.oCounter) : ""],
      ["Play Count", isScene && item.playCount ? String(item.playCount) : ""],
      ["Path", item.path],
    ].filter((row) => row[1]);
  }

  function MediaItemActions(props) {
    const item = props.item;
    const className = props.compact
      ? "stash-media-item-actions compact"
      : "stash-media-item-actions";

    return e(
      "div",
      { className },
      props.hidePreview
        ? null
        : e(
            "button",
            {
              className: "btn btn-secondary btn-sm",
              onClick: () => props.onPreview(item),
              type: "button",
            },
            "Preview"
          ),
      e(
        "button",
        {
          className: "btn btn-secondary btn-sm",
          onClick: () => props.onOpenDetail(item),
          type: "button",
        },
        "New tab"
      ),
      e(
        "button",
        {
          className: "btn btn-secondary btn-sm",
          disabled: !item.path,
          onClick: () => props.onCopyPath(item),
          type: "button",
        },
        "Copy path"
      ),
      e(
        "button",
        {
          className: "btn btn-secondary btn-sm",
          onClick: () => props.onCopyLink(item),
          type: "button",
        },
        "Copy link"
      )
    );
  }

  function MediaPreviewModal(props) {
    const item = props.item;
    React.useEffect(() => {
      if (!item) {
        return undefined;
      }

      const onKeyDown = (event) => {
        if (event.key === "Escape") {
          props.onClose();
        }
      };
      document.addEventListener("keydown", onKeyDown);
      return () => document.removeEventListener("keydown", onKeyDown);
    }, [item, props]);

    if (!item) {
      return null;
    }

    return e(
      "div",
      {
        className: "stash-media-preview-backdrop",
        onMouseDown: props.onClose,
        role: "presentation",
      },
      e(
        "div",
        {
          className: "stash-media-preview-modal",
          onMouseDown: (event) => event.stopPropagation(),
          role: "dialog",
          "aria-modal": "true",
          "aria-label": `${typeLabel(item)} preview`,
        },
        e(
          "div",
          { className: "stash-media-preview-media" },
          item.preview
            ? e("img", { alt: "", src: item.preview })
            : e("div", { className: "stash-media-no-thumb" }, "No preview")
        ),
        e(
          "div",
          { className: "stash-media-preview-body" },
          e(
            "div",
            { className: "stash-media-preview-heading" },
            e("span", { className: `stash-media-list-type ${item.type}` }, typeLabel(item)),
            e(
              "button",
              {
                className: "btn btn-secondary btn-sm",
                onClick: props.onClose,
                type: "button",
              },
              "Close"
            )
          ),
          e("h4", { title: item.title }, item.title),
          item.details
            ? e("p", { className: "stash-media-preview-details" }, item.details)
            : null,
          e(
            "dl",
            { className: "stash-media-preview-meta" },
            detailRows(item).map((row) =>
              e(
                React.Fragment,
                { key: row[0] },
                e("dt", null, row[0]),
                e("dd", { title: row[1] }, row[1])
              )
            )
          ),
          e(MediaItemActions, {
            hidePreview: true,
            item,
            onOpenDetail: props.onOpenDetail,
            onCopyPath: props.onCopyPath,
            onCopyLink: props.onCopyLink,
          }),
          e(
            "a",
            { className: "btn btn-primary stash-media-preview-detail", href: item.detailUrl },
            "Open detail page"
          )
        )
      )
    );
  }

  function MediaCard(props) {
    const item = props.item;
    const isScene = item.type === "scene";
    const resolution = formatResolution(item.width, item.height);
    const size = formatFileSize(item.size);
    const summary = item.details || "";
    const ratingText = item.rating100 ? `${item.rating100}` : "";
    const specItems = [
      isScene && item.duration ? formatSeconds(item.duration) : "",
      resolution,
      size,
    ].filter(Boolean);
    const chipItems = [
      item.studioName
        ? e(MediaChip, { key: "studio", className: "studio" }, item.studioName)
        : null,
      item.performerCount
        ? e(
            MediaChip,
            { key: "performers", title: item.performerSummary },
            countLabel(item.performerCount, "performer", "performers")
          )
        : null,
      item.tagCount
        ? e(
            MediaChip,
            { key: "tags", title: item.tagSummary },
            countLabel(item.tagCount, "tag", "tags")
          )
        : null,
      item.galleryCount
        ? e(
            MediaChip,
            { key: "galleries", title: item.gallerySummary },
            countLabel(item.galleryCount, "gallery", "galleries")
          )
        : null,
      item.organized
        ? e(MediaChip, { key: "organized", className: "organized" }, "Organized")
        : null,
      item.oCounter
        ? e(MediaChip, { key: "ocounter" }, `O ${item.oCounter}`)
        : null,
      isScene && item.playCount
        ? e(MediaChip, { key: "plays" }, `${item.playCount} plays`)
        : null,
    ].filter(Boolean);

    return e(
      "article",
      {
        className: `stash-media-simple-card ${item.type}${
          props.selected ? " selected" : ""
        }`,
      },
      e(
        "label",
        {
          className: "stash-media-select",
          title: "Select",
          onClick: (event) => event.stopPropagation(),
        },
        e("input", {
          checked: !!props.selected,
          type: "checkbox",
          onChange: (event) =>
            props.onSelectedChanged(
              event.target.checked,
              !!(event.shiftKey || (event.nativeEvent && event.nativeEvent.shiftKey))
            ),
        })
      ),
      e(
        "a",
        {
          className: "stash-media-card-link",
          href: item.detailUrl,
        },
        e(
          "div",
          { className: "stash-media-thumb" },
          item.preview
            ? e("img", {
                alt: "",
                loading: "lazy",
                src: item.preview,
              })
            : e("div", { className: "stash-media-no-thumb" }, "No preview"),
          e(
            "span",
            {
              className: `stash-media-type-badge ${item.type}`,
            },
            isScene ? "Scene" : "Image"
          ),
          ratingText
            ? e("span", { className: "stash-media-rating-badge" }, ratingText)
            : null,
          specItems.length
            ? e(
                "span",
                { className: "stash-media-specs" },
                specItems.join(" | ")
              )
            : null
        ),
        e(
          "div",
          { className: "stash-media-card-body" },
          e(
            "div",
            { className: "stash-media-card-title", title: item.title },
            item.title
          ),
          e(
            "div",
            { className: "stash-media-card-meta" },
            [item.date, item.path].filter(Boolean).join(" | ")
          ),
          summary
            ? e(
                "div",
                {
                  className: "stash-media-card-summary",
                  title: summary,
                },
                summary
              )
            : null,
          chipItems.length
            ? e("div", { className: "stash-media-chip-row" }, chipItems)
            : null
        )
      ),
      e(MediaItemActions, {
        item,
        onPreview: props.onPreview,
        onOpenDetail: props.onOpenDetail,
        onCopyPath: props.onCopyPath,
        onCopyLink: props.onCopyLink,
      })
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
            key: `${item.type}-${item.id}`,
            style: { width: `${cardWidth}px` },
          },
          e(MediaCard, {
            item,
            selected: props.isSelected(item),
            onSelectedChanged: (selected, shiftKey) =>
              props.onSelectChange(item, selected, shiftKey),
            onPreview: props.onPreview,
            onOpenDetail: props.onOpenDetail,
            onCopyPath: props.onCopyPath,
            onCopyLink: props.onCopyLink,
          })
        )
      )
    );
  }

  function typeLabel(item) {
    return item.type === "scene" ? "Scene" : "Image";
  }

  function MediaList(props) {
    return e(
      "div",
      { className: "stash-media-list-wrap" },
      e(
        "table",
        { className: "table table-striped stash-media-list" },
        e(
          "thead",
          null,
          e(
            "tr",
            null,
            e("th", null, ""),
            e("th", null, "Type"),
            e("th", null, "Title"),
            e("th", null, "Date"),
            e("th", null, "Rating"),
            e("th", null, "Resolution"),
            e("th", null, "Path"),
            e("th", null, "Actions")
          )
        ),
        e(
          "tbody",
          null,
          props.items.map((item) =>
            e(
              "tr",
              {
                className: props.isSelected(item) ? "selected" : "",
                key: `${item.type}-${item.id}`,
              },
              e(
                "td",
                { className: "stash-media-list-select" },
                e("input", {
                  checked: props.isSelected(item),
                  type: "checkbox",
                  onChange: (event) =>
                    props.onSelectChange(
                      item,
                      event.target.checked,
                      !!(
                        event.shiftKey ||
                        (event.nativeEvent && event.nativeEvent.shiftKey)
                      )
                    ),
                })
              ),
              e(
                "td",
                null,
                e(
                  "span",
                  { className: `stash-media-list-type ${item.type}` },
                  typeLabel(item)
                )
              ),
              e(
                "td",
                { className: "stash-media-list-title" },
                e("a", { href: item.detailUrl }, item.title)
              ),
              e("td", null, item.date || ""),
              e("td", null, item.rating100 || ""),
              e("td", null, formatResolution(item.width, item.height)),
              e("td", { className: "stash-media-list-path", title: item.path }, item.path),
              e(
                "td",
                null,
                e(MediaItemActions, {
                  compact: true,
                  item,
                  onPreview: props.onPreview,
                  onOpenDetail: props.onOpenDetail,
                  onCopyPath: props.onCopyPath,
                  onCopyLink: props.onCopyLink,
                })
              )
            )
          )
        )
      )
    );
  }

  function MediaWall(props) {
    return e(
      "div",
      { className: "stash-media-wall" },
      props.items.map((item) =>
        e(
          "div",
          {
            className: `stash-media-wall-item ${item.type}${
              props.isSelected(item) ? " selected" : ""
            }`,
            key: `${item.type}-${item.id}`,
            title: item.title,
          },
          e(
            "label",
            {
              className: "stash-media-wall-select",
              title: "Select",
              onClick: (event) => event.stopPropagation(),
            },
            e("input", {
              checked: props.isSelected(item),
              type: "checkbox",
              onChange: (event) =>
                props.onSelectChange(
                  item,
                  event.target.checked,
                  !!(
                    event.shiftKey ||
                    (event.nativeEvent && event.nativeEvent.shiftKey)
                  )
                ),
            })
          ),
          e(
            "a",
            { className: "stash-media-wall-link", href: item.detailUrl },
            item.preview
              ? e("img", {
                  alt: "",
                  loading: "lazy",
                  src: item.preview,
                })
              : e("span", { className: "stash-media-wall-empty" }, "No preview")
          ),
          e("span", { className: `stash-media-wall-type ${item.type}` }, typeLabel(item)),
          item.rating100
            ? e("span", { className: "stash-media-wall-rating" }, String(item.rating100))
            : null,
          e("span", { className: "stash-media-wall-title" }, item.title),
          e(
            "button",
            {
              className: "btn btn-secondary btn-sm stash-media-wall-preview",
              onClick: () => props.onPreview(item),
              type: "button",
            },
            "Preview"
          )
        )
      )
    );
  }

  function MediaContent(props) {
    if (props.view === "list") {
      return e(MediaList, {
        items: props.items,
        isSelected: props.isSelected,
        onSelectChange: props.onSelectChange,
        onPreview: props.onPreview,
        onOpenDetail: props.onOpenDetail,
        onCopyPath: props.onCopyPath,
        onCopyLink: props.onCopyLink,
      });
    }
    if (props.view === "wall") {
      return e(MediaWall, {
        items: props.items,
        isSelected: props.isSelected,
        onSelectChange: props.onSelectChange,
        onPreview: props.onPreview,
        onOpenDetail: props.onOpenDetail,
        onCopyPath: props.onCopyPath,
        onCopyLink: props.onCopyLink,
      });
    }
    return e(MediaGrid, {
      items: props.items,
      isSelected: props.isSelected,
      onSelectChange: props.onSelectChange,
      onPreview: props.onPreview,
      onOpenDetail: props.onOpenDetail,
      onCopyPath: props.onCopyPath,
      onCopyLink: props.onCopyLink,
    });
  }

  function getCountSummary(state, totalCount, sceneCount, imageCount) {
    if (state.type === "scene") {
      return `${sceneCount} ${sceneCount === 1 ? "scene" : "scenes"}`;
    }
    if (state.type === "image") {
      return `${imageCount} ${imageCount === 1 ? "image" : "images"}`;
    }
    return `${totalCount} media items (${sceneCount} scenes, ${imageCount} images)`;
  }

  function SelectionToolbar(props) {
    const count = selectionCount(props.selection);
    if (!count) {
      return null;
    }

    const sceneCount = props.selection.selectedScenes.length;
    const imageCount = props.selection.selectedImages.length;

    return e(
      "div",
      { className: "stash-media-selection-bar" },
      e(
        "div",
        { className: "stash-media-selection-count" },
        `${count} selected (${sceneCount} scenes, ${imageCount} images)`
      ),
      e(
        "div",
        { className: "stash-media-selection-actions" },
        e(
          "button",
          {
            className: "btn btn-secondary",
            onClick: props.onSelectPage,
            type: "button",
          },
          "Select page"
        ),
        e(
          "button",
          {
            className: "btn btn-secondary",
            onClick: props.onClear,
            type: "button",
          },
          "Clear"
        ),
        e(
          "button",
          {
            className: "btn btn-secondary",
            onClick: props.onCopyIds,
            type: "button",
          },
          "Copy IDs"
        ),
        e(
          "button",
          {
            className: "btn btn-secondary",
            onClick: props.onOpenSelected,
            type: "button",
          },
          "Open details"
        ),
        sceneCount
          ? e(
              "button",
              {
                className: "btn btn-secondary",
                onClick: () => window.location.assign("/scenes"),
                type: "button",
              },
              "Scenes page"
            )
          : null,
        imageCount
          ? e(
              "button",
              {
                className: "btn btn-secondary",
                onClick: () => window.location.assign("/images"),
                type: "button",
              },
              "Images page"
            )
          : null
      )
    );
  }

  function MediaPage() {
    const [state, setState] = React.useState(() =>
      readMediaState(window.location.search)
    );
    const [selection, setSelection] = React.useState({
      selectedScenes: [],
      selectedImages: [],
      lastKey: null,
    });
    const [copyStatus, setCopyStatus] = React.useState("");
    const [previewItem, setPreviewItem] = React.useState(null);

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
    const sceneCount = scenesPayload.count || 0;
    const imageCount = imagesPayload.count || 0;
    const totalCount = sceneCount + imageCount;
    const pageCount = Math.ceil(totalCount / state.perPage);
    const loading = mediaResult.loading;
    const error = mediaResult.error;

    const mergedItems = React.useMemo(() => {
      const items = scenes
        .map((scene) => normalizeMediaItem("scene", scene))
        .concat(images.map((image) => normalizeMediaItem("image", image)));
      items.sort(compareMediaItems(state.sort, state.direction));
      const start = (state.page - 1) * state.perPage;
      return items.slice(start, start + state.perPage);
    }, [scenes, images, state.sort, state.direction, state.page, state.perPage]);

    const isSelected = React.useCallback(
      (item) => isItemSelected(selection, item),
      [selection]
    );

    const changeSelection = React.useCallback(
      (item, selected, shiftKey) => {
        setCopyStatus("");
        setSelection((previous) => {
          const next = makeSelectionCopy(previous);
          const currentKey = mediaKey(item);

          if (shiftKey && previous.lastKey) {
            const startIndex = mergedItems.findIndex(
              (candidate) => mediaKey(candidate) === previous.lastKey
            );
            const endIndex = mergedItems.findIndex(
              (candidate) => mediaKey(candidate) === currentKey
            );

            if (startIndex !== -1 && endIndex !== -1) {
              const first = Math.min(startIndex, endIndex);
              const last = Math.max(startIndex, endIndex);
              for (let index = first; index <= last; index += 1) {
                setItemSelection(next, mergedItems[index], selected);
              }
              next.lastKey = currentKey;
              return next;
            }
          }

          setItemSelection(next, item, selected);
          next.lastKey = currentKey;
          return next;
        });
      },
      [mergedItems]
    );

    const selectCurrentPage = React.useCallback(() => {
      setCopyStatus("");
      setSelection((previous) => {
        const next = makeSelectionCopy(previous);
        mergedItems.forEach((item) => setItemSelection(next, item, true));
        next.lastKey = mergedItems.length ? mediaKey(mergedItems[mergedItems.length - 1]) : null;
        return next;
      });
    }, [mergedItems]);

    const clearSelection = React.useCallback(() => {
      setCopyStatus("");
      setSelection({
        selectedScenes: [],
        selectedImages: [],
        lastKey: null,
      });
    }, []);

    const copySelectedIds = React.useCallback(() => {
      const text = selectedIdText(selection);
      if (!text) {
        return;
      }

      copyText(text)
        .then(() => setCopyStatus("Copied selected IDs."))
        .catch((error) => {
          console.error("[Media] Failed to copy selected IDs.", error);
          setCopyStatus("Could not copy selected IDs.");
        });
    }, [selection]);

    const openSelected = React.useCallback(() => {
      const urls = selection.selectedScenes
        .map((id) => `/scenes/${id}`)
        .concat(selection.selectedImages.map((id) => `/images/${id}`));

      urls.forEach((url) => {
        window.open(url, "_blank", "noopener");
      });
    }, [selection]);

    const previewMediaItem = React.useCallback((item) => {
      setPreviewItem(item);
    }, []);

    const closePreview = React.useCallback(() => {
      setPreviewItem(null);
    }, []);

    const openMediaDetail = React.useCallback((item) => {
      openDetailInNewTab(item);
    }, []);

    const copyMediaPath = React.useCallback((item) => {
      if (!item.path) {
        return;
      }

      copyText(item.path)
        .then(() => setCopyStatus("Copied media path."))
        .catch((error) => {
          console.error("[Media] Failed to copy media path.", error);
          setCopyStatus("Could not copy media path.");
        });
    }, []);

    const copyMediaLink = React.useCallback((item) => {
      copyText(absoluteUrl(item.detailUrl))
        .then(() => setCopyStatus("Copied media link."))
        .catch((error) => {
          console.error("[Media] Failed to copy media link.", error);
          setCopyStatus("Could not copy media link.");
        });
    }, []);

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
      e(MediaPreviewModal, {
        item: previewItem,
        onClose: closePreview,
        onOpenDetail: openMediaDetail,
        onCopyPath: copyMediaPath,
        onCopyLink: copyMediaLink,
      }),
      e(MediaToolbar, { state, onChange: changeState }),
      e(SelectionToolbar, {
        selection,
        onSelectPage: selectCurrentPage,
        onClear: clearSelection,
        onCopyIds: copySelectedIds,
        onOpenSelected: openSelected,
      }),
      copyStatus
        ? e("div", { className: "stash-media-selection-status" }, copyStatus)
        : null,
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
                getCountSummary(state, totalCount, sceneCount, imageCount)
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
              ? e(MediaContent, {
                  items: mergedItems,
                  view: state.view,
                  isSelected,
                  onSelectChange: changeSelection,
                  onPreview: previewMediaItem,
                  onOpenDetail: openMediaDetail,
                  onCopyPath: copyMediaPath,
                  onCopyLink: copyMediaLink,
                })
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
