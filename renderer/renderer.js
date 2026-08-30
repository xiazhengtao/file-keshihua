const graph = document.getElementById("graph");
const emptyState = document.getElementById("emptyState");
const chooseFolderButton = document.getElementById("chooseFolderButton");
const folderInput = document.getElementById("folderInput");
const pathInput = document.getElementById("pathInput");
const loadPathButton = document.getElementById("loadPathButton");
const projectMeta = document.getElementById("projectMeta");
const nodeDetails = document.getElementById("nodeDetails");
const renameForm = document.getElementById("renameForm");
const renameInput = document.getElementById("renameInput");
const renameButton = document.getElementById("renameButton");
const openPathButton = document.getElementById("openPathButton");
const showInFolderButton = document.getElementById("showInFolderButton");
const searchInput = document.getElementById("searchInput");
const searchResultSelect = document.getElementById("searchResultSelect");
const expandSelect = document.getElementById("expandSelect");
const zoomInButton = document.getElementById("zoomInButton");
const zoomOutButton = document.getElementById("zoomOutButton");
const resetViewButton = document.getElementById("resetViewButton");
const fitViewButton = document.getElementById("fitViewButton");
const toast = document.getElementById("toast");

const NODE_WIDTH = 176;
const NODE_HEIGHT = 58;
const LEVEL_GAP = 84;
const ROW_GAP = 22;
const AUTO_COLLAPSE_LIMIT = 5;
const NODE_TEXT_X = 50;
const NODE_ACTION_X = NODE_WIDTH - 33;
const MATRIX_CHILD_ROWS = 4;
const MATRIX_HEADER_HEIGHT = 58;
const MATRIX_PADDING = 10;
const MATRIX_TILE_WIDTH = 152;
const MATRIX_TILE_HEIGHT = 40;
const MATRIX_TILE_GAP = 8;
const MATRIX_COLLAPSED_COLUMNS = 4;
const SVG_NS = "http://www.w3.org/2000/svg";

let projectData = null;
let selectedNode = null;
let collapsedNodeIds = new Set();
let expandedMatrixNodeIds = new Set();
let expandedWideMatrixNodeIds = new Set();
let matrixSortModes = new Map();
let view = { x: 40, y: 40, scale: 1 };
let graphBounds = null;
let isPanning = false;
let panStart = null;

chooseFolderButton.addEventListener("click", async () => {
  if (window.projectApi?.chooseFolder) {
    try {
      const folderPath = await window.projectApi.chooseFolder();
      if (folderPath) {
        pathInput.value = folderPath;
        await loadProject(folderPath);
      }
    } catch (error) {
      showToast(error.message || "无法选择文件夹。");
    }
    return;
  }

  folderInput.click();
});

folderInput.addEventListener("change", () => {
  if (folderInput.files.length > 0) {
    loadBrowserFolder(Array.from(folderInput.files));
  }
  folderInput.value = "";
});

loadPathButton.addEventListener("click", async () => {
  const folderPath = pathInput.value.trim();
  if (folderPath) {
    await loadProject(folderPath);
  }
});

pathInput.addEventListener("keydown", async (event) => {
  if (event.key === "Enter") {
    const folderPath = pathInput.value.trim();
    if (folderPath) {
      await loadProject(folderPath);
    }
  }
});

openPathButton.addEventListener("click", async () => {
  if (!selectedNode) {
    return;
  }

  try {
    await requestApi("/api/open-path", { targetPath: selectedNode.path });
  } catch (error) {
    showToast(error.message || "\u65e0\u6cd5\u6253\u5f00\u8be5\u8def\u5f84\u3002");
  }
});

showInFolderButton.addEventListener("click", async () => {
  if (!selectedNode) {
    return;
  }

  try {
    await requestApi("/api/show-in-folder", { targetPath: selectedNode.path });
  } catch (error) {
    showToast(error.message || "\u65e0\u6cd5\u5b9a\u4f4d\u8be5\u8def\u5f84\u3002");
  }
});

renameForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  await renameSelectedNode();
});

searchInput.addEventListener("input", () => {
  updateSearchResults(searchInput.value.trim().toLowerCase(), { autoFocusSingle: true });
});

searchResultSelect.addEventListener("change", () => {
  if (searchResultSelect.value) {
    focusSearchResult(searchResultSelect.value);
  }
});

expandSelect.addEventListener("change", () => {
  applyExpandOption(expandSelect.value);
  expandSelect.value = "";
});

zoomInButton.addEventListener("click", () => {
  setZoom(view.scale * 1.16);
});

zoomOutButton.addEventListener("click", () => {
  setZoom(view.scale / 1.16);
});

resetViewButton.addEventListener("click", () => {
  view = { x: 40, y: 40, scale: 1 };
  applyView();
});

fitViewButton.addEventListener("click", fitView);

graph.addEventListener("wheel", (event) => {
  if (!projectData) {
    return;
  }

  event.preventDefault();
  const direction = event.deltaY > 0 ? 0.92 : 1.08;
  setZoom(view.scale * direction, event.offsetX, event.offsetY);
});

graph.addEventListener("pointerdown", (event) => {
  if (!projectData || event.target.closest(".node-group, .matrix-child, .matrix-panel")) {
    return;
  }

  isPanning = true;
  panStart = { x: event.clientX - view.x, y: event.clientY - view.y };
  graph.setPointerCapture(event.pointerId);
});

graph.addEventListener("pointermove", (event) => {
  if (!isPanning) {
    return;
  }

  view.x = event.clientX - panStart.x;
  view.y = event.clientY - panStart.y;
  applyView();
});

graph.addEventListener("pointerup", (event) => {
  isPanning = false;
  graph.releasePointerCapture(event.pointerId);
});

async function loadProject(folderPath, options = {}) {
  setLoading(true);
  try {
    projectData = await requestApi("/api/scan", { folderPath });
    projectData.canOpenPaths = true;
    projectData.source = "path";
    collapsedNodeIds = new Set();
    expandedMatrixNodeIds = new Set();
    expandedWideMatrixNodeIds = new Set();
    matrixSortModes = new Map();
    initializeCollapsedNodes(projectData.tree, 0);
    selectedNode = options.selectPath
      ? findNodeById(projectData.tree, options.selectPath) || projectData.tree
      : projectData.tree;
    renderProject({ fit: true });
    renderProjectMeta();
    renderNodeDetails(selectedNode);
    renderExpandOptions();
    emptyState.classList.add("is-hidden");
    showToast(options.toastMessage || (projectData.truncated
      ? "\u9879\u76ee\u8f83\u5927\uff0c\u5df2\u622a\u53d6\u90e8\u5206\u8282\u70b9\u663e\u793a\u3002"
      : "\u7ed3\u6784\u56fe\u5df2\u751f\u6210\u3002"));
  } catch (error) {
    showToast(error.message || "\u8bfb\u53d6\u9879\u76ee\u5931\u8d25\u3002");
  } finally {
    setLoading(false);
  }
}

function loadBrowserFolder(files) {
  projectData = buildTreeFromFiles(files);
  selectedNode = projectData.tree;
  collapsedNodeIds = new Set();
  expandedMatrixNodeIds = new Set();
  expandedWideMatrixNodeIds = new Set();
  matrixSortModes = new Map();
  initializeCollapsedNodes(projectData.tree, 0);
  renderProject({ fit: true });
  renderProjectMeta();
  renderNodeDetails(selectedNode);
  renderExpandOptions();
  updateGraphActionButtons();
  emptyState.classList.add("is-hidden");
  showToast("\u7ed3\u6784\u56fe\u5df2\u751f\u6210\u3002\u9700\u8981\u6253\u5f00/\u5b9a\u4f4d\u65f6\uff0c\u8bf7\u7528\u7edd\u5bf9\u8def\u5f84\u8f7d\u5165\u3002");
}

function buildTreeFromFiles(files) {
  const firstPath = files[0].webkitRelativePath || files[0].name;
  const rootName = firstPath.split("/")[0] || "Selected folder";
  const root = createBrowserNode(rootName, rootName, "directory");
  const directories = new Map([[rootName, root]]);
  let nodeCount = 1;

  files.forEach((file) => {
    const parts = (file.webkitRelativePath || file.name).split("/").filter(Boolean);
    if (!parts.length) {
      return;
    }

    let parent = root;
    let currentPath = parts[0];

    for (let index = 1; index < parts.length - 1; index += 1) {
      currentPath = `${currentPath}/${parts[index]}`;
      let directory = directories.get(currentPath);
      if (!directory) {
        directory = createBrowserNode(parts[index], currentPath, "directory");
        directories.set(currentPath, directory);
        parent.children.push(directory);
        nodeCount += 1;
      }
      parent = directory;
    }

    const filePath = parts.join("/");
    parent.children.push({
      id: filePath,
      name: parts[parts.length - 1],
      path: filePath,
      relativePath: filePath,
      type: "file",
      extension: getExtension(parts[parts.length - 1]),
      size: file.size,
      createdAt: "",
      modifiedAt: new Date(file.lastModified).toISOString(),
      children: []
    });
    nodeCount += 1;
  });

  finalizeBrowserDirectory(root);

  return {
    rootPath: rootName,
    generatedAt: new Date().toISOString(),
    truncated: false,
    nodeCount,
    canOpenPaths: false,
    source: "browser",
    tree: root
  };
}

function createBrowserNode(name, relativePath, type) {
  return {
    id: relativePath,
    name,
    path: relativePath,
    relativePath,
    type,
    extension: "",
    size: 0,
    createdAt: "",
    modifiedAt: "",
    children: []
  };
}

function finalizeBrowserDirectory(node) {
  node.children.sort((a, b) => {
    if (a.type !== b.type) {
      return a.type === "directory" ? -1 : 1;
    }

    return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  });

  node.size = node.children.reduce((sum, child) => {
    if (child.type === "directory") {
      finalizeBrowserDirectory(child);
    }

    return sum + child.size;
  }, 0);

  const modifiedTimes = node.children
    .map((child) => Date.parse(child.modifiedAt))
    .filter(Number.isFinite);

  node.modifiedAt = modifiedTimes.length
    ? new Date(Math.max(...modifiedTimes)).toISOString()
    : "";
}

function renderProject({ fit = false, anchor = null } = {}) {
  graph.replaceChildren();

  const renderRoot = createRenderNode(projectData.tree, 0);
  measureItem(renderRoot);

  const items = [];
  const links = [];
  positionItem(renderRoot, 0, 0, items, links);

  const minX = Math.min(...items.map((item) => item.x));
  const maxX = Math.max(...items.map((item) => item.x + item.layout.width));
  const minY = Math.min(...items.map((item) => item.y));
  const maxY = Math.max(...items.map((item) => item.y + item.layout.height));
  graphBounds = { minX, maxX, minY, maxY, width: maxX - minX, height: maxY - minY };

  const viewport = createSvgElement("g", { id: "viewport" });
  const linkLayer = createSvgElement("g", { class: "links" });
  const itemLayer = createSvgElement("g", { class: "nodes" });

  links.forEach((link) => {
    linkLayer.appendChild(createSvgElement("path", {
      class: "link",
      d: elbowPath(link.parent, link.child)
    }));
  });

  items.forEach((item) => {
    itemLayer.appendChild(createRenderElement(item));
  });

  viewport.append(linkLayer, itemLayer);
  graph.appendChild(viewport);

  if (fit) {
    fitView();
  } else if (anchor) {
    restoreViewAnchor(anchor);
  } else {
    applyView();
  }
  updateSearchResults(searchInput.value.trim().toLowerCase(), { autoFocusSingle: false });
}

function createRenderNode(node, depth) {
  const item = {
    kind: "node",
    node,
    depth,
    layout: { width: NODE_WIDTH, height: NODE_HEIGHT },
    children: []
  };

  if (!node.children.length || collapsedNodeIds.has(node.id)) {
    return item;
  }

  if (shouldUseMatrixPanel(node, depth)) {
    item.children.push(createMatrixPanel(node, depth + 1));
  } else {
    item.children = node.children.map((child) => createRenderNode(child, depth + 1));
  }

  return item;
}

function createMatrixPanel(node, depth) {
  const rowCount = getMatrixRowCount(node);
  const sortMode = getMatrixSortMode(node);
  const sortedChildren = sortMatrixChildren(node.children, sortMode);
  const totalColumns = Math.max(1, Math.ceil(node.children.length / rowCount));
  const isWideCollapsible = totalColumns > MATRIX_COLLAPSED_COLUMNS;
  const isWideExpanded = expandedWideMatrixNodeIds.has(node.id);
  const visibleColumns = isWideCollapsible && !isWideExpanded
    ? MATRIX_COLLAPSED_COLUMNS
    : totalColumns;
  const visibleTileLimit = visibleColumns * rowCount;
  const width = getMatrixWidth(visibleColumns);
  const height = MATRIX_HEADER_HEIGHT
    + MATRIX_PADDING
    + rowCount * MATRIX_TILE_HEIGHT
    + (rowCount - 1) * MATRIX_TILE_GAP
    + MATRIX_PADDING;
  const item = {
    kind: "matrix",
    node,
    depth,
    ownerDepth: Math.max(0, depth - 1),
    layout: { width: Math.max(NODE_WIDTH, width), height },
    rowCount,
    totalColumns,
    visibleColumns,
    isWideCollapsible,
    isWideExpanded,
    sortMode,
    tiles: [],
    visibleTiles: [],
    children: []
  };

  item.tiles = sortedChildren.map((child, index) => createMatrixTile(child, depth, index, sortMode));
  item.visibleTiles = item.tiles.slice(0, visibleTileLimit);
  item.children = item.visibleTiles
    .filter((tile) => tile.children.length > 0)
    .sort((a, b) => getMatrixTileVisualOrder(a.index, item.rowCount) - getMatrixTileVisualOrder(b.index, item.rowCount))
    .flatMap((tile) => tile.children);
  return item;
}

function createMatrixTile(node, depth, index, sortMode = "name") {
  const tile = {
    kind: "tile",
    node,
    depth,
    index,
    sortMode,
    layout: { width: MATRIX_TILE_WIDTH, height: MATRIX_TILE_HEIGHT },
    children: []
  };

  if (node.type === "directory" && node.children.length && expandedMatrixNodeIds.has(node.id)) {
    tile.children.push(createMatrixPanel(node, depth + 1));
  }

  return tile;
}

function measureItem(item) {
  if (item.kind === "tile") {
    item.subtreeHeight = item.layout.height;
    return item.subtreeHeight;
  }

  item.children.forEach(measureItem);

  if (!item.children.length) {
    item.subtreeHeight = item.layout.height;
    return item.subtreeHeight;
  }

  const childrenHeight = item.children.reduce((sum, child, index) => {
    return sum + child.subtreeHeight + (index === item.children.length - 1 ? 0 : ROW_GAP);
  }, 0);

  item.subtreeHeight = Math.max(item.layout.height, childrenHeight);
  return item.subtreeHeight;
}

function positionItem(item, x, top, items, links) {
  item.x = x;
  item.y = top + (item.subtreeHeight - item.layout.height) / 2;
  items.push(item);

  if (item.kind === "matrix") {
    positionMatrixTiles(item, items);
  }

  if (!item.children.length) {
    return;
  }

  const childrenHeight = item.children.reduce((sum, child, index) => {
    return sum + child.subtreeHeight + (index === item.children.length - 1 ? 0 : ROW_GAP);
  }, 0);
  let childTop = top + Math.max(0, (item.subtreeHeight - childrenHeight) / 2);
  const childX = x + item.layout.width + LEVEL_GAP;

  item.children.forEach((child) => {
    positionItem(child, childX, childTop, items, links);
    links.push({ parent: child.parentTile || item, child });
    childTop += child.subtreeHeight + ROW_GAP;
  });
}

function positionMatrixTiles(matrix, items) {
  matrix.visibleTiles.forEach((tile) => {
    const column = Math.floor(tile.index / matrix.rowCount);
    const row = tile.index % matrix.rowCount;
    tile.x = matrix.x + MATRIX_PADDING + column * (MATRIX_TILE_WIDTH + MATRIX_TILE_GAP);
    tile.y = matrix.y + MATRIX_HEADER_HEIGHT + MATRIX_PADDING + row * (MATRIX_TILE_HEIGHT + MATRIX_TILE_GAP);
    tile.parentMatrix = matrix;
    tile.children.forEach((child) => {
      child.parentTile = tile;
    });
    items.push(tile);
  });
}

function createRenderElement(item) {
  if (item.kind === "matrix") {
    return createMatrixPanelElement(item);
  }

  if (item.kind === "tile") {
    return createMatrixTileElement(item);
  }

  return createNormalNodeElement(item);
}

function createNormalNodeElement(item) {
  const node = item.node;
  const isCollapsible = isCollapsibleNode(node, item.depth);
  const isCollapsed = collapsedNodeIds.has(node.id);
  const depthClass = `depth-${item.depth % 7}`;
  const group = createSvgElement("g", {
    class: `node-group ${node.type} ${depthClass}${selectedNode?.id === node.id ? " selected" : ""}`,
    transform: `translate(${item.x}, ${item.y})`,
    "data-id": node.id,
    "data-node-id": node.id,
    "data-label": getResultLabel(node),
    "data-search": getSearchText(node),
    tabindex: "0"
  });

  const titleMaxWidth = isCollapsible ? NODE_ACTION_X - NODE_TEXT_X - 10 : NODE_WIDTH - NODE_TEXT_X - 14;
  const title = truncateEndByWidth(node.name, titleMaxWidth, 13);
  const subtitle = node.type === "directory"
    ? `${node.children.length} \u9879${isCollapsed ? " · \u5df2\u9690\u85cf" : ""}`
    : `${node.extension || "file"} · ${formatBytes(node.size)}`;
  const visibleSubtitle = truncateEndByWidth(subtitle, titleMaxWidth, 11);

  group.appendChild(createSvgElement("rect", {
    class: "node-card",
    width: item.layout.width,
    height: item.layout.height
  }));
  appendNodeIcon(group, node, 12, 17, 28, 24, 26, 33);
  group.appendChild(createSvgText(NODE_TEXT_X, 23, title, "node-name"));
  group.appendChild(createSvgText(NODE_TEXT_X, 42, visibleSubtitle, "node-subtitle"));

  if (isCollapsible) {
    group.appendChild(createEyeButton(node, isCollapsed));
  }

  group.addEventListener("click", () => handleNodeActivation(node, item.depth));
  group.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      handleNodeActivation(node, item.depth);
    }
  });

  return group;
}

function createMatrixPanelElement(item) {
  const node = item.node;
  const isCollapsed = collapsedNodeIds.has(node.id);
  const group = createSvgElement("g", {
    class: `matrix-panel depth-${item.depth % 7}${selectedNode?.id === node.id ? " selected" : ""}`,
    transform: `translate(${item.x}, ${item.y})`,
    "data-node-id": node.id,
    "data-search": getSearchText(node),
    tabindex: "0"
  });
  const headerDepthClass = `depth-${item.ownerDepth % 7}`;
  const headerTitleMaxWidth = canShowMatrixSortControl(item)
    ? getMatrixSortControlX() - NODE_TEXT_X - 10
    : item.isWideCollapsible
    ? getMatrixColumnToggleX() - NODE_TEXT_X - 10
    : item.layout.width - NODE_TEXT_X - 50;
  const title = truncateEndByWidth(node.name, headerTitleMaxWidth, 13);
  const subtitle = truncateEndByWidth(`${node.children.length} \u9879`, headerTitleMaxWidth, 11);

  group.appendChild(createSvgElement("rect", {
    class: "matrix-panel-card",
    width: item.layout.width,
    height: item.layout.height
  }));
  group.appendChild(createSvgElement("rect", {
    class: `matrix-header ${headerDepthClass}`,
    width: item.layout.width,
    height: MATRIX_HEADER_HEIGHT
  }));
  const headerContent = createSvgElement("g", { class: headerDepthClass });
  appendNodeIcon(headerContent, node, 12, 17, 28, 24, 26, 33);
  headerContent.appendChild(createSvgText(NODE_TEXT_X, 23, title, "node-name"));
  headerContent.appendChild(createSvgText(NODE_TEXT_X, 42, subtitle, "node-subtitle"));
  const sortControl = createMatrixSortControl(item);
  if (sortControl) {
    headerContent.appendChild(sortControl);
  }
  if (item.isWideCollapsible) {
    headerContent.appendChild(createMatrixColumnToggleButton(item));
  }
  headerContent.appendChild(createEyeButton(node, isCollapsed, item.layout.width - 33));
  group.appendChild(headerContent);

  group.addEventListener("click", () => selectNode(node));
  group.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      selectNode(node);
    }
  });

  return group;
}

function createMatrixSortControl(item) {
  if (!canShowMatrixSortControl(item)) {
    return null;
  }

  const controlWidth = 126;
  const controlHeight = 30;
  const controlX = getMatrixSortControlX();

  const foreignObject = createSvgElement("foreignObject", {
    x: controlX,
    y: 14,
    width: controlWidth,
    height: controlHeight
  });
  const select = document.createElement("select");
  select.className = "matrix-sort-select";
  select.title = "排序";
  select.value = item.sortMode;
  [
    ["name", "名称"],
    ["size", "大小"],
    ["modified", "修改时间"],
    ["created", "创建时间"]
  ].forEach(([value, label]) => {
    select.appendChild(createOption(value, label));
  });
  select.value = item.sortMode;

  ["click", "pointerdown", "mousedown", "keydown"].forEach((eventName) => {
    select.addEventListener(eventName, (event) => event.stopPropagation());
  });
  select.addEventListener("change", () => {
    setMatrixSortMode(item.node, select.value);
  });

  foreignObject.appendChild(select);
  return foreignObject;
}

function canShowMatrixSortControl(item) {
  const controlWidth = 126;
  const rightLimit = item.isWideCollapsible
    ? getMatrixColumnToggleX() - 10
    : item.layout.width - 42;

  return item.node.children.length >= 2 && getMatrixSortControlX() + controlWidth <= rightLimit;
}

function getMatrixSortControlX() {
  return NODE_TEXT_X + 128;
}

function createMatrixColumnToggleButton(item) {
  const buttonWidth = 64;
  const buttonHeight = 24;
  const buttonX = getMatrixColumnToggleX();
  const button = createSvgElement("g", {
    class: `matrix-column-toggle${item.isWideExpanded ? " is-expanded" : ""}`,
    transform: `translate(${buttonX}, 17)`,
    role: "button",
    tabindex: "0"
  });
  const title = createSvgElement("title");
  title.textContent = item.isWideExpanded ? "折叠多余列" : "展开全部列";

  button.appendChild(title);
  button.appendChild(createSvgElement("rect", {
    class: "matrix-column-toggle-hit",
    width: buttonWidth,
    height: buttonHeight
  }));
  button.appendChild(createSvgText(buttonWidth / 2, 16, item.isWideExpanded ? "折叠" : "展开", "matrix-column-toggle-text", "middle"));

  button.addEventListener("click", (event) => {
    event.stopPropagation();
    toggleMatrixColumns(item.node);
  });
  button.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      event.stopPropagation();
      toggleMatrixColumns(item.node);
    }
  });

  return button;
}

function getMatrixColumnToggleX() {
  const buttonWidth = 64;
  return MATRIX_PADDING
    + (MATRIX_COLLAPSED_COLUMNS - 1) * (MATRIX_TILE_WIDTH + MATRIX_TILE_GAP)
    + MATRIX_TILE_WIDTH / 2
    - buttonWidth / 2;
}

function createMatrixTileElement(item) {
  const node = item.node;
  const isExpandable = node.type === "directory" && node.children.length > 0;
  const isExpanded = expandedMatrixNodeIds.has(node.id);
  const isCollapsed = !isExpanded;
  const actionSpace = isExpandable ? 28 : 0;
  const titleMaxWidth = MATRIX_TILE_WIDTH - 42 - actionSpace;
  const title = truncateEndByWidth(node.name, titleMaxWidth, 12);
  const subtitle = getMatrixTileSubtitle(node, item.sortMode, isCollapsed);
  const visibleSubtitle = truncateEndByWidth(subtitle, titleMaxWidth, 10);
  const group = createSvgElement("g", {
    class: `matrix-child ${node.type} depth-${item.depth % 7}${selectedNode?.id === node.id ? " selected" : ""}`,
    transform: `translate(${item.x}, ${item.y})`,
    "data-id": node.id,
    "data-node-id": node.id,
    "data-label": getResultLabel(node),
    "data-search": getSearchText(node),
    tabindex: "0"
  });

  group.appendChild(createSvgElement("rect", {
    class: "matrix-child-card",
    width: item.layout.width,
    height: item.layout.height
  }));
  appendNodeIcon(group, node, 8, 10, 24, 20, 20, 24, true);
  group.appendChild(createSvgText(40, 16, title, "matrix-child-name"));
  group.appendChild(createSvgText(40, 31, visibleSubtitle, "matrix-child-subtitle"));

  if (isExpandable) {
    group.appendChild(createEyeButton(node, isCollapsed, MATRIX_TILE_WIDTH - 29, 8, "small", true));
  }

  group.addEventListener("click", (event) => {
    event.stopPropagation();
    handleNodeActivation(node, item.depth, true);
  });
  group.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      event.stopPropagation();
      handleNodeActivation(node, item.depth, true);
    }
  });

  return group;
}

function appendNodeIcon(group, node, x, y, width, height, textX, textY, small = false) {
  group.appendChild(createSvgElement("rect", {
    class: small ? "matrix-child-pill" : "node-pill",
    x,
    y,
    width,
    height,
    rx: small ? 5 : 6
  }));

  if (node.type === "directory") {
    const mark = createFolderMark();
    mark.setAttribute("transform", small ? `translate(${x + 4}, ${y + 3})` : "translate(17, 22)");
    group.appendChild(mark);
    return;
  }

  group.appendChild(createSvgText(
    textX,
    textY,
    getNodeBadge(node),
    small ? "matrix-child-pill-text" : "node-pill-text",
    "middle"
  ));
}

function getNodeBadge(node) {
  return (node.extension || "F").replace(".", "").slice(0, 2).toUpperCase();
}

function createFolderMark() {
  const mark = createSvgElement("g", { class: "folder-mark" });
  mark.appendChild(createSvgElement("path", {
    d: "M0 3.5 H4.8 L6.2 5.2 H13.5 C14.6 5.2 15.4 6 15.4 7.1 V12.2 C15.4 13.3 14.6 14.1 13.5 14.1 H1.9 C0.8 14.1 0 13.3 0 12.2 Z"
  }));
  mark.appendChild(createSvgElement("path", { d: "M0.5 7 H15" }));
  return mark;
}

function createEyeButton(node, isCollapsed, x = NODE_ACTION_X, y = 17, size = "normal", fromMatrix = false) {
  const hitSize = size === "small" ? 22 : 24;
  const button = createSvgElement("g", {
    class: `eye-toggle${isCollapsed ? " is-collapsed" : ""}`,
    transform: `translate(${x}, ${y})`,
    role: "button",
    tabindex: "0"
  });
  const title = createSvgElement("title");
  title.textContent = isCollapsed ? "\u663e\u793a\u5b50\u9879" : "\u9690\u85cf\u5b50\u9879";

  button.appendChild(title);
  button.appendChild(createSvgElement("rect", {
    class: "eye-hit",
    x: 0,
    y: 0,
    width: hitSize,
    height: hitSize,
    rx: 6
  }));

  if (isCollapsed) {
    button.appendChild(createSvgElement("path", {
      class: "eye-lid",
      d: "M4.5 13.5 C8 17, 16 17, 19.5 13.5"
    }));
  } else {
    button.appendChild(createSvgElement("path", {
      class: "eye-shape",
      d: "M3.5 12 C5.8 8.2, 8.6 6.5, 12 6.5 C15.4 6.5, 18.2 8.2, 20.5 12 C18.2 15.8, 15.4 17.5, 12 17.5 C8.6 17.5, 5.8 15.8, 3.5 12 Z"
    }));
    button.appendChild(createSvgElement("circle", {
      class: "eye-dot",
      cx: 12,
      cy: 12,
      r: 2.6
    }));
  }

  button.addEventListener("click", (event) => {
    event.stopPropagation();
    toggleNodeVisibility(node, fromMatrix);
  });
  button.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      event.stopPropagation();
      toggleNodeVisibility(node, fromMatrix);
    }
  });

  return button;
}

function toggleNodeVisibility(node, fromMatrix = false) {
  selectedNode = node;
  const anchor = createViewAnchor(node);
  if (fromMatrix) {
    if (expandedMatrixNodeIds.has(node.id)) {
      clearExpandedDescendants(node, true);
    } else {
      expandedMatrixNodeIds.add(node.id);
      collapsedNodeIds.delete(node.id);
    }

    renderProject({ fit: false, anchor });
    renderNodeDetails(node);
    return;
  }

  if (collapsedNodeIds.has(node.id)) {
    collapsedNodeIds.delete(node.id);
  } else {
    collapsedNodeIds.add(node.id);
    clearExpandedDescendants(node, true);
  }

  renderProject({ fit: false, anchor });
  renderNodeDetails(node);
}

function toggleMatrixColumns(node) {
  selectedNode = node;
  const anchor = createViewAnchor(node, true);
  if (expandedWideMatrixNodeIds.has(node.id)) {
    expandedWideMatrixNodeIds.delete(node.id);
  } else {
    expandedWideMatrixNodeIds.add(node.id);
  }

  renderProject({ fit: false, anchor });
  renderNodeDetails(node);
}

async function renameSelectedNode() {
  if (!selectedNode || !projectData?.canOpenPaths) {
    return;
  }

  const newName = renameInput.value.trim();
  if (!newName || newName === selectedNode.name) {
    renderNodeDetails(selectedNode);
    return;
  }

  const oldPath = selectedNode.path;
  const oldRootPath = projectData.rootPath;
  setLoading(true);
  try {
    const result = await requestApi("/api/rename-path", {
      targetPath: oldPath,
      newName
    });
    const nextRootPath = oldPath === oldRootPath ? result.newPath : oldRootPath;
    pathInput.value = nextRootPath;
    await loadProject(nextRootPath, {
      selectPath: result.newPath,
      toastMessage: "\u91cd\u547d\u540d\u5b8c\u6210\u3002"
    });
  } catch (error) {
    showToast(error.message || "\u91cd\u547d\u540d\u5931\u8d25\u3002");
  } finally {
    setLoading(false);
  }
}

function applyExpandOption(value) {
  if (!projectData) {
    return;
  }

  if (value === "all") {
    expandAll();
    return;
  }

  if (value.startsWith("level:")) {
    const level = Number(value.replace("level:", ""));
    if (Number.isInteger(level)) {
      expandToLevel(level);
    }
  }
}

function expandAll() {
  if (!projectData) {
    return;
  }

  const anchor = selectedNode ? createViewAnchor(selectedNode) : null;
  collapsedNodeIds.clear();
  expandedMatrixNodeIds = collectExpandableDirectoryIds(projectData.tree);
  renderProject({ fit: false, anchor });
  if (selectedNode) {
    renderNodeDetails(selectedNode);
  }
}

function expandToLevel(level) {
  if (!projectData) {
    return;
  }

  const anchor = selectedNode ? createViewAnchor(selectedNode) : null;
  collapsedNodeIds = new Set();
  expandedMatrixNodeIds = new Set();
  applyLevelExpansion(projectData.tree, 0, level);
  renderProject({ fit: false, anchor });
  if (selectedNode) {
    renderNodeDetails(selectedNode);
  }
}

function applyLevelExpansion(node, depth, targetLevel) {
  if (node.type !== "directory") {
    return;
  }

  const shouldShowChildren = depth < targetLevel;
  if (isCollapsibleNode(node, depth) && !shouldShowChildren) {
    collapsedNodeIds.add(node.id);
  }

  if (depth > 0 && depth < targetLevel && node.children.length > 0) {
    expandedMatrixNodeIds.add(node.id);
  }

  node.children.forEach((child) => applyLevelExpansion(child, depth + 1, targetLevel));
}

function collectExpandableDirectoryIds(node, ids = new Set()) {
  if (node.type === "directory" && node.children.length > 0) {
    ids.add(node.id);
    node.children.forEach((child) => collectExpandableDirectoryIds(child, ids));
  }

  return ids;
}

function clearExpandedDescendants(node, includeSelf = false) {
  if (includeSelf) {
    expandedMatrixNodeIds.delete(node.id);
    expandedWideMatrixNodeIds.delete(node.id);
  }

  node.children.forEach((child) => {
    expandedMatrixNodeIds.delete(child.id);
    expandedWideMatrixNodeIds.delete(child.id);
    clearExpandedDescendants(child);
  });
}

function handleNodeActivation(node, depth, fromMatrix = false) {
  if (fromMatrix && node.type === "directory" && node.children.length) {
    if (!expandedMatrixNodeIds.has(node.id)) {
      toggleNodeVisibility(node, true);
      return;
    }
  }

  if (isCollapsibleNode(node, depth) && collapsedNodeIds.has(node.id)) {
    toggleNodeVisibility(node);
    return;
  }

  selectNode(node);
}

function selectNode(node) {
  selectedNode = node;
  document.querySelectorAll(".node-group.selected, .matrix-child.selected, .matrix-panel.selected").forEach((element) => {
    element.classList.remove("selected");
  });

  graph.querySelectorAll(`[data-node-id="${cssEscape(node.id)}"]`).forEach((element) => {
    element.classList.add("selected");
  });
  renderNodeDetails(node);
}

function createViewAnchor(node, preferMatrix = false) {
  const element = preferMatrix
    ? graph.querySelector(`.matrix-panel[data-node-id="${cssEscape(node.id)}"]`) || graph.querySelector(`[data-id="${cssEscape(node.id)}"]`)
    : graph.querySelector(`[data-id="${cssEscape(node.id)}"]`);
  if (!element) {
    return null;
  }

  const elementRect = element.getBoundingClientRect();
  const graphRect = graph.getBoundingClientRect();

  return {
    nodeId: node.id,
    screenX: elementRect.left - graphRect.left + elementRect.width / 2,
    screenY: elementRect.top - graphRect.top + elementRect.height / 2
  };
}

function restoreViewAnchor(anchor) {
  applyView();
  if (!anchor) {
    return;
  }

  const element = graph.querySelector(`[data-id="${cssEscape(anchor.nodeId)}"]`);
  if (!element) {
    return;
  }

  const elementRect = element.getBoundingClientRect();
  const graphRect = graph.getBoundingClientRect();
  const currentX = elementRect.left - graphRect.left + elementRect.width / 2;
  const currentY = elementRect.top - graphRect.top + elementRect.height / 2;

  view.x += anchor.screenX - currentX;
  view.y += anchor.screenY - currentY;
  applyView();
}

function initializeCollapsedNodes(node, depth) {
  node.depth = depth;
  if (depth > 0 && isCollapsibleNode(node, depth)) {
    collapsedNodeIds.add(node.id);
  }

  node.children.forEach((child) => initializeCollapsedNodes(child, depth + 1));
}

function renderExpandOptions() {
  expandSelect.replaceChildren();
  expandSelect.appendChild(createOption("", "\u5c55\u5f00\u9009\u9879"));

  if (!projectData) {
    updateGraphActionButtons();
    return;
  }

  expandSelect.appendChild(createOption("all", "\u5168\u90e8\u5c55\u5f00"));

  const maxDepth = getMaxDepth(projectData.tree);
  for (let level = 1; level <= Math.max(1, maxDepth - 1); level += 1) {
    const label = level === 1
      ? "\u7b2c 1 \u7ea7\uff1a\u6839\u6587\u4ef6\u5939\u7684\u5b50\u9879"
      : `\u5c55\u5f00\u5230\u7b2c ${level} \u7ea7`;
    expandSelect.appendChild(createOption(`level:${level}`, label));
  }

  updateGraphActionButtons();
}

function createOption(value, label) {
  const option = document.createElement("option");
  option.value = value;
  option.textContent = label;
  return option;
}

function getMaxDepth(node, depth = 0) {
  if (!node.children.length) {
    return depth;
  }

  return Math.max(...node.children.map((child) => getMaxDepth(child, depth + 1)));
}

function isCollapsibleNode(node, depth = node.depth || 0) {
  return hasMatrixPanel(node, depth);
}

function hasMatrixPanel(node, depth = node.depth || 0) {
  return depth >= 0 && node.type === "directory" && node.children.length > AUTO_COLLAPSE_LIMIT;
}

function shouldUseMatrixPanel(node, depth) {
  return hasMatrixPanel(node, depth) && !collapsedNodeIds.has(node.id);
}

function getMatrixRowCount(node) {
  return node.children.length > AUTO_COLLAPSE_LIMIT ? MATRIX_CHILD_ROWS : 1;
}

function getMatrixSortMode(node) {
  return matrixSortModes.get(node.id) || "name";
}

function setMatrixSortMode(node, sortMode) {
  const anchor = createViewAnchor(node, true);
  if (sortMode === "name") {
    matrixSortModes.delete(node.id);
  } else {
    matrixSortModes.set(node.id, sortMode);
  }

  renderProject({ fit: false, anchor });
  renderNodeDetails(node);
}

function sortMatrixChildren(children, sortMode) {
  return [...children].sort((a, b) => {
    const tieBreak = a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
    if (sortMode === "size") {
      return (b.size || 0) - (a.size || 0) || tieBreak;
    }

    if (sortMode === "modified") {
      return getSortableTime(b.modifiedAt) - getSortableTime(a.modifiedAt) || tieBreak;
    }

    if (sortMode === "created") {
      return getSortableTime(b.createdAt) - getSortableTime(a.createdAt) || tieBreak;
    }

    if (a.type !== b.type) {
      return a.type === "directory" ? -1 : 1;
    }

    return tieBreak;
  });
}

function getSortableTime(value) {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function getMatrixTileSubtitle(node, sortMode, isCollapsed) {
  const hiddenText = isCollapsed ? "\u5df2\u9690\u85cf" : "";
  if (node.type === "directory") {
    const parts = [`${node.children.length} \u9879`];
    if (sortMode === "size") {
      parts.push(formatBytes(node.size));
    } else if (sortMode === "modified") {
      parts.push(formatShortDate(node.modifiedAt));
    } else if (sortMode === "created") {
      parts.push(formatShortDate(node.createdAt));
    }
    if (hiddenText) {
      parts.push(hiddenText);
    }
    return parts.filter(Boolean).join(" · ");
  }

  if (sortMode === "modified") {
    return `${node.extension || "file"} · ${formatShortDate(node.modifiedAt)}`;
  }

  if (sortMode === "created") {
    return `${node.extension || "file"} · ${formatShortDate(node.createdAt)}`;
  }

  return `${node.extension || "file"} · ${formatBytes(node.size)}`;
}

function getMatrixWidth(columns) {
  return MATRIX_PADDING * 2
    + columns * MATRIX_TILE_WIDTH
    + Math.max(0, columns - 1) * MATRIX_TILE_GAP;
}

function getMatrixTileVisualOrder(index, rowCount) {
  const row = index % rowCount;
  const column = Math.floor(index / rowCount);
  return row * 10000 + column;
}

function renderProjectMeta() {
  projectMeta.innerHTML = "";
  projectMeta.append(
    metaRow("\u8def\u5f84", projectData.rootPath),
    metaRow("\u6765\u6e90", projectData.source === "browser" ? "\u6d4f\u89c8\u5668\u6587\u4ef6\u5939\u9009\u62e9" : "\u672c\u5730\u7edd\u5bf9\u8def\u5f84"),
    metaRow("\u8282\u70b9", `${projectData.nodeCount}${projectData.truncated ? " +" : ""}`),
    metaRow("\u751f\u6210\u65f6\u95f4", formatDate(projectData.generatedAt))
  );
}

function renderNodeDetails(node) {
  const absolutePath = projectData.canOpenPaths ? node.path : "-";
  const relativePath = node.relativePath || node.path || node.name;

  nodeDetails.innerHTML = "";
  nodeDetails.append(
    detailRow("\u540d\u79f0", node.name),
    detailRow("\u7c7b\u578b", node.type === "directory" ? "\u6587\u4ef6\u5939" : "\u6587\u4ef6"),
    detailRow("\u7edd\u5bf9\u8def\u5f84", absolutePath),
    detailRow("\u76f8\u5bf9\u8def\u5f84", relativePath),
    detailRow("\u5927\u5c0f", formatBytes(node.size)),
    detailRow("\u4fee\u6539\u65f6\u95f4", formatDate(node.modifiedAt)),
    detailRow("\u521b\u5efa\u65f6\u95f4", formatDate(node.createdAt))
  );

  if (node.error) {
    nodeDetails.append(detailRow("\u8bfb\u53d6\u9519\u8bef", node.error));
  }

  renameInput.value = node.name;
  renameInput.disabled = !projectData.canOpenPaths;
  renameButton.disabled = !projectData.canOpenPaths;
  renameInput.title = projectData.canOpenPaths ? "" : "\u6d4f\u89c8\u5668\u9009\u62e9\u6a21\u5f0f\u65e0\u6cd5\u91cd\u547d\u540d";
  renameButton.title = renameInput.title;
  openPathButton.disabled = !projectData.canOpenPaths;
  showInFolderButton.disabled = !projectData.canOpenPaths;
  openPathButton.title = projectData.canOpenPaths ? "" : "\u6d4f\u89c8\u5668\u9009\u62e9\u6a21\u5f0f\u65e0\u6cd5\u83b7\u5f97\u7cfb\u7edf\u7edd\u5bf9\u8def\u5f84";
  showInFolderButton.title = projectData.canOpenPaths ? "" : "\u6d4f\u89c8\u5668\u9009\u62e9\u6a21\u5f0f\u65e0\u6cd5\u83b7\u5f97\u7cfb\u7edf\u7edd\u5bf9\u8def\u5f84";
}

function metaRow(label, value) {
  const row = document.createElement("div");
  row.className = "meta-row";
  row.innerHTML = `<span>${label}</span><strong></strong>`;
  row.querySelector("strong").textContent = value;
  return row;
}

function detailRow(label, value) {
  const row = document.createElement("div");
  row.className = "detail-row";
  row.innerHTML = `<span>${label}</span><strong></strong>`;
  row.querySelector("strong").textContent = value || "-";
  return row;
}

function elbowPath(parent, child) {
  const startX = parent.kind === "tile" && parent.parentMatrix
    ? parent.parentMatrix.x + parent.parentMatrix.layout.width
    : parent.x + parent.layout.width;
  const startY = parent.y + parent.layout.height / 2;
  const endX = child.x;
  const endY = child.y + child.layout.height / 2;
  const midX = startX + (endX - startX) / 2;

  return `M ${startX} ${startY} C ${midX} ${startY}, ${midX} ${endY}, ${endX} ${endY}`;
}

function updateSearchResults(query, { autoFocusSingle = false } = {}) {
  const matches = query ? collectSearchMatches(projectData?.tree, query) : [];
  const groups = Array.from(graph.querySelectorAll(".node-group, .matrix-child"));

  groups.forEach((group) => {
    const matched = Boolean(query && group.dataset.search?.includes(query));
    group.classList.toggle("match", matched);
  });

  graph.querySelectorAll(".matrix-panel").forEach((panel) => {
    const matched = Boolean(query && panel.dataset.search?.includes(query));
    panel.classList.toggle("match", matched);
  });

  renderSearchResultOptions(matches, query);

  if (autoFocusSingle && matches.length === 1) {
    focusSearchResult(matches[0].id);
  }
}

function renderSearchResultOptions(matches, query) {
  searchResultSelect.replaceChildren();

  if (!query) {
    searchResultSelect.appendChild(createOption("", "\u65e0\u7ed3\u679c"));
    searchResultSelect.disabled = true;
    return;
  }

  if (!matches.length) {
    searchResultSelect.appendChild(createOption("", "\u672a\u627e\u5230"));
    searchResultSelect.disabled = true;
    return;
  }

  const summary = matches.length === 1 ? "1 \u4e2a\u7ed3\u679c" : `${matches.length} \u4e2a\u7ed3\u679c`;
  searchResultSelect.appendChild(createOption("", summary));
  matches.forEach((match, index) => {
    searchResultSelect.appendChild(createOption(match.id, `${index + 1}. ${match.label}`));
  });
  searchResultSelect.disabled = false;
}

function focusSearchResult(nodeId) {
  const node = findNodeById(projectData?.tree, nodeId);
  if (node) {
    revealNodePath(nodeId);
    selectedNode = node;
    renderProject({ fit: false });
    selectNode(node);
    searchResultSelect.value = nodeId;
  }

  const element = graph.querySelector(`.matrix-panel[data-node-id="${cssEscape(nodeId)}"]`)
    || graph.querySelector(`[data-id="${cssEscape(nodeId)}"]`);
  if (!element) {
    return;
  }

  moveElementToCanvasCenter(element);
}

function moveElementToCanvasCenter(element) {
  const elementRect = element.getBoundingClientRect();
  const graphRect = graph.getBoundingClientRect();
  const elementCenterX = elementRect.left - graphRect.left + elementRect.width / 2;
  const elementCenterY = elementRect.top - graphRect.top + elementRect.height / 2;
  const worldCenterX = (elementCenterX - view.x) / view.scale;
  const worldCenterY = (elementCenterY - view.y) / view.scale;
  const worldWidth = Math.max(1, elementRect.width / view.scale);
  const worldHeight = Math.max(1, elementRect.height / view.scale);
  const fitScale = Math.min(
    (graph.clientWidth * 0.62) / worldWidth,
    (graph.clientHeight * 0.62) / worldHeight
  );
  const nextScale = Math.max(0.42, Math.min(1.18, fitScale));

  view.scale = nextScale;
  view.x = graph.clientWidth / 2 - worldCenterX * view.scale;
  view.y = graph.clientHeight / 2 - worldCenterY * view.scale;
  applyView();
}

function collectSearchMatches(node, query, matches = []) {
  if (!node) {
    return matches;
  }

  if (getSearchText(node).includes(query)) {
    matches.push({
      id: node.id,
      label: getResultLabel(node)
    });
  }

  node.children.forEach((child) => collectSearchMatches(child, query, matches));
  return matches;
}

function revealNodePath(nodeId) {
  const path = findPathToNode(projectData?.tree, nodeId);
  if (!path.length) {
    return;
  }

  path.slice(0, -1).forEach((ancestor, index) => {
    const nextNode = path[index + 1];
    collapsedNodeIds.delete(ancestor.id);
    if (ancestor.type === "directory" && ancestor.children.length > 0) {
      expandedMatrixNodeIds.add(ancestor.id);
      if (isChildBeyondFoldedColumns(ancestor, nextNode)) {
        expandedWideMatrixNodeIds.add(ancestor.id);
      }
    }
  });
}

function isChildBeyondFoldedColumns(parent, child) {
  const rowCount = getMatrixRowCount(parent);
  const sortedChildren = sortMatrixChildren(parent.children, getMatrixSortMode(parent));
  const childIndex = sortedChildren.findIndex((item) => item.id === child.id);
  if (childIndex < 0) {
    return false;
  }

  const childColumn = Math.floor(childIndex / rowCount);
  return childColumn >= MATRIX_COLLAPSED_COLUMNS;
}

function findPathToNode(node, nodeId, path = []) {
  if (!node) {
    return [];
  }

  const nextPath = [...path, node];
  if (node.id === nodeId) {
    return nextPath;
  }

  for (const child of node.children) {
    const childPath = findPathToNode(child, nodeId, nextPath);
    if (childPath.length) {
      return childPath;
    }
  }

  return [];
}

function findNodeById(node, nodeId) {
  if (!node) {
    return null;
  }

  if (node.id === nodeId) {
    return node;
  }

  for (const child of node.children) {
    const match = findNodeById(child, nodeId);
    if (match) {
      return match;
    }
  }

  return null;
}

function getSearchText(node) {
  const name = node.name || "";
  const extension = node.extension || getExtension(name);
  const stem = extension && name.toLowerCase().endsWith(extension.toLowerCase())
    ? name.slice(0, -extension.length)
    : name;

  return [
    name,
    stem,
    extension,
    extension.replace(".", ""),
    node.relativePath,
    node.path
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function getResultLabel(node) {
  return node.relativePath || node.path || node.name;
}

function setZoom(nextScale, originX = graph.clientWidth / 2, originY = graph.clientHeight / 2) {
  const clamped = Math.max(0.18, Math.min(2.6, nextScale));
  const worldX = (originX - view.x) / view.scale;
  const worldY = (originY - view.y) / view.scale;

  view.scale = clamped;
  view.x = originX - worldX * view.scale;
  view.y = originY - worldY * view.scale;
  applyView();
}

function fitView() {
  if (!graphBounds) {
    return;
  }

  const padding = 58;
  const widthScale = (graph.clientWidth - padding * 2) / graphBounds.width;
  const heightScale = (graph.clientHeight - padding * 2) / graphBounds.height;
  view.scale = Math.max(0.18, Math.min(1.15, widthScale, heightScale));
  view.x = padding - graphBounds.minX * view.scale;
  view.y = (graph.clientHeight - graphBounds.height * view.scale) / 2 - graphBounds.minY * view.scale;
  applyView();
}

function applyView() {
  const viewport = document.getElementById("viewport");
  if (viewport) {
    viewport.setAttribute("transform", `translate(${view.x}, ${view.y}) scale(${view.scale})`);
  }
}

function createSvgElement(tagName, attrs = {}) {
  const element = document.createElementNS(SVG_NS, tagName);
  Object.entries(attrs).forEach(([key, value]) => element.setAttribute(key, value));
  return element;
}

function createSvgText(x, y, value, className, anchor = "start") {
  const text = createSvgElement("text", {
    x,
    y,
    class: className,
    "text-anchor": anchor
  });
  text.textContent = value;
  return text;
}

function truncateEndByWidth(value, maxWidth, fontSize) {
  if (estimateTextWidth(value, fontSize) <= maxWidth) {
    return value;
  }

  let result = value;
  while (result.length > 1 && estimateTextWidth(`${result}...`, fontSize) > maxWidth) {
    result = result.slice(0, -1);
  }

  return `${result}...`;
}

function estimateTextWidth(value, fontSize) {
  return Array.from(value).reduce((width, character) => {
    if (/[\u4e00-\u9fff]/.test(character)) {
      return width + fontSize;
    }

    if (/[A-Z0-9_.-]/.test(character)) {
      return width + fontSize * 0.62;
    }

    return width + fontSize * 0.54;
  }, 0);
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "0 B";
  }

  const units = ["B", "KB", "MB", "GB", "TB"];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** exponent;
  return `${value.toFixed(value >= 10 || exponent === 0 ? 0 : 1)} ${units[exponent]}`;
}

function formatDate(value) {
  if (!value) {
    return "-";
  }

  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

function formatShortDate(value) {
  if (!value) {
    return "-";
  }

  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date(value));
}

function setLoading(isLoading) {
  chooseFolderButton.disabled = isLoading;
  loadPathButton.disabled = isLoading;
  pathInput.disabled = isLoading;
  renameInput.disabled = isLoading || !projectData?.canOpenPaths;
  renameButton.disabled = isLoading || !projectData?.canOpenPaths;
  updateGraphActionButtons(isLoading);
  chooseFolderButton.textContent = isLoading ? "\u6b63\u5728\u626b\u63cf..." : "\u9009\u62e9\u9879\u76ee\u6587\u4ef6\u5939";
}

function updateGraphActionButtons(isLoading = false) {
  expandSelect.disabled = isLoading || !projectData;
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("is-visible");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => {
    toast.classList.remove("is-visible");
  }, 2600);
}

function cssEscape(value) {
  if (window.CSS?.escape) {
    return window.CSS.escape(value);
  }

  return value.replace(/["\\]/g, "\\$&");
}

function getExtension(fileName) {
  const dotIndex = fileName.lastIndexOf(".");
  return dotIndex > 0 ? fileName.slice(dotIndex).toLowerCase() : "";
}

async function requestApi(url, body = {}) {
  if (window.projectApi) {
    if (url === "/api/scan") {
      return window.projectApi.scan(body.folderPath);
    }

    if (url === "/api/rename-path") {
      return window.projectApi.renamePath(body.targetPath, body.newName);
    }

    if (url === "/api/open-path") {
      return window.projectApi.openPath(body.targetPath);
    }

    if (url === "/api/show-in-folder") {
      return window.projectApi.showInFolder(body.targetPath);
    }
  }

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });

  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error || "\u8bf7\u6c42\u5931\u8d25\u3002");
  }

  return payload;
}
