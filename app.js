(() => {
  "use strict";

  const DATA = window.ANKI_GUIDE_DATA;
  const root = document.getElementById("treeRoot");
  if (!DATA || !root) {
    if (root) root.innerHTML = '<p class="empty">Não consegui abrir os decks. Confira se todos os arquivos estão juntos na mesma pasta.</p>';
    return;
  }

  const byId = (id) => document.getElementById(id);
  const normalize = (value) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[ch]);
  const childrenOf = (node) => Array.isArray(node.children) ? node.children : [];
  const expanded = new Set();
  const allNodes = [];

  // A branch is marked to study in full whenever it contains at least one selected A/B card.
  // The counts are rebuilt from the individual card classifications, not from summary totals.
  const selectedInBranch = new Map();
  for (const card of DATA.cards) {
    if (card.class !== "A" && card.class !== "B") continue;
    const parts = card.path.split("::");
    for (let i = 1; i <= parts.length; i++) {
      const branchPath = parts.slice(0, i).join("::");
      const key = `${card.matter}\u0000${branchPath}`;
      selectedInBranch.set(key, (selectedInBranch.get(key) || 0) + 1);
    }
  }

  function findMatterNode(nodes, matter) {
    for (const node of nodes || []) {
      if (node.name === matter) return node;
      const found = findMatterNode(childrenOf(node), matter);
      if (found) return found;
    }
    return null;
  }

  const subjectRoots = DATA.matters.map((matter) => ({
    matter,
    node: findMatterNode(DATA.trees[matter], matter)
  })).filter((item) => item.node);

  function hasStudyCards(node, matter) {
    return (selectedInBranch.get(`${matter}\u0000${node.path}`) || 0) > 0;
  }

  function registerNodes(node) {
    allNodes.push(node);
    for (const child of childrenOf(node)) registerNodes(child);
  }
  subjectRoots.forEach(({node}) => registerNodes(node));

  function nodeMatches(node, matter, query) {
    if (!query) return true;
    const own = normalize(`${matter} ${node.name} ${node.path}`).includes(query);
    return own || childrenOf(node).some((child) => nodeMatches(child, matter, query));
  }

  function renderNode(node, matter, query = "", revealAll = false) {
    const ownMatch = !query || normalize(`${matter} ${node.name} ${node.path}`).includes(query);
    if (!revealAll && !ownMatch && !childrenOf(node).some((child) => nodeMatches(child, matter, query))) return "";

    const children = childrenOf(node);
    const hasChildren = children.length > 0;
    const isExpanded = hasChildren && (query.length > 0 || expanded.has(String(node.uid)));
    const study = hasStudyCards(node, matter);
    const badge = study
      ? '<span class="status study">✓ ESTUDAR INTEIRO</span>'
      : '<span class="status skip">— NÃO ESTUDAR</span>';

    const childHtml = children
      .map((child) => renderNode(child, matter, query, revealAll || ownMatch))
      .join("");

    return `
      <div class="deck-node">
        <div class="deck-line">
          ${hasChildren
            ? `<button class="toggle" type="button" data-toggle="${escapeHtml(node.uid)}" aria-expanded="${isExpanded}" aria-label="${isExpanded ? "Fechar" : "Abrir"} ${escapeHtml(node.name)}">${isExpanded ? "▾" : "▸"}</button>`
            : '<span class="toggle blank" aria-hidden="true"></span>'}
          <span class="folder" aria-hidden="true">${hasChildren ? "▰" : "▱"}</span>
          <span class="deck-name">${escapeHtml(node.name)}</span>
          ${badge}
        </div>
        ${hasChildren ? `<div class="deck-children ${isExpanded ? "" : "closed"}">${childHtml}</div>` : ""}
      </div>`;
  }

  function render() {
    const search = normalize(byId("treeSearch").value.trim());
    const markup = subjectRoots.map(({matter, node}) => {
      if (!nodeMatches(node, matter, search)) return "";
      const ancestorPath = node.path.split("::").slice(0, -1).join(" › ");
      const headingStatus = hasStudyCards(node, matter)
        ? '<span class="status study">✓ ESTUDAR INTEIRO</span>'
        : '<span class="status skip">— NÃO ESTUDAR</span>';
      const children = childrenOf(node).map((child) => renderNode(child, matter, search)).join("");
      return `
        <section class="subject">
          <div class="subject-heading">
            <div class="crumb">${escapeHtml(ancestorPath)}</div>
            <div class="subject-title-row"><h2>${escapeHtml(matter)}</h2>${headingStatus}</div>
          </div>
          <div class="subject-tree">${children}</div>
        </section>`;
    }).join("");
    root.innerHTML = markup || '<div class="empty">Não encontrei esse nome. Tente escrever de outro jeito.</div>';
  }

  root.addEventListener("click", (event) => {
    const button = event.target.closest("[data-toggle]");
    if (!button) return;
    const id = String(button.dataset.toggle);
    if (expanded.has(id)) expanded.delete(id);
    else expanded.add(id);
    render();
  });

  byId("treeSearch").addEventListener("input", render);
  byId("expandAll").addEventListener("click", () => {
    allNodes.forEach((node) => { if (childrenOf(node).length) expanded.add(String(node.uid)); });
    render();
  });
  byId("collapseAll").addEventListener("click", () => {
    expanded.clear();
    render();
  });

  render();
})();
