(function () {
    "use strict";

    // Feature flag: set to true to re-enable drag-and-drop file loading.
    const FEATURE_FLAG_DRAG_AND_DROP = false;

    const dropzone = document.getElementById("dropzone");
    const content = document.getElementById("content");
    const header = document.getElementById("header");
    const filenameEl = document.getElementById("filename");
    const fileInput = document.getElementById("file-input");
    const openBtn = document.getElementById("open-btn");
    const searchBar = document.getElementById("search-bar");
    const searchInput = document.getElementById("search-input");
    const searchNext = document.getElementById("search-next");
    const searchStatus = document.getElementById("search-status");
    const searchClose = document.getElementById("search-close");
    const licenseDialog = document.getElementById("license-dialog");
    const licenseText = document.getElementById("license-text");
    const licenseClose = document.getElementById("license-close");
    const isMacOS = navigator.platform.toUpperCase().includes("MAC");

    let searchMatches = [];
    let activeMatchIndex = -1;
    let searchedQuery = "";

    function clearSearchHighlights() {
        content.querySelectorAll("mark.md-viewer-search-match").forEach(function (mark) {
            mark.replaceWith(...Array.from(mark.childNodes));
        });
        content.normalize();
        searchMatches = [];
        activeMatchIndex = -1;
    }

    function resetSearch() {
        clearSearchHighlights();
        searchedQuery = "";
        searchInput.value = "";
        searchStatus.textContent = "";
    }

    function openSearch() {
        if (!content.classList.contains("visible") || licenseDialog.open) return;

        searchBar.hidden = false;
        searchInput.focus();
        searchInput.select();
    }

    function closeSearch() {
        resetSearch();
        searchBar.hidden = true;
    }

    function activateMatch(index) {
        if (activeMatchIndex >= 0 && searchMatches[activeMatchIndex]) {
            searchMatches[activeMatchIndex].parts.forEach(function (part) {
                part.classList.remove("active");
            });
        }

        activeMatchIndex = index;
        const activeMatch = searchMatches[activeMatchIndex];
        activeMatch.parts.forEach(function (part) {
            part.classList.add("active");
        });
        searchStatus.textContent = (activeMatchIndex + 1) + " of " + searchMatches.length;
        activeMatch.parts[0].scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
    }

    function escapeRegExp(text) {
        return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }

    function findMatches() {
        clearSearchHighlights();
        const query = searchInput.value;
        if (!query.trim()) {
            searchedQuery = "";
            searchStatus.textContent = "Enter text to search";
            return;
        }

        searchedQuery = query;
        const textNodesByScope = new Map();
        const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
        let textNode = walker.nextNode();
        while (textNode) {
            const scope = textNode.parentElement.closest("p, h1, h2, h3, h4, h5, h6, li, th, td, pre, blockquote") || content;
            if (!textNodesByScope.has(scope)) textNodesByScope.set(scope, []);
            textNodesByScope.get(scope).push(textNode);
            textNode = walker.nextNode();
        }

        textNodesByScope.forEach(function (nodes) {
            let combinedText = "";
            const segments = nodes.map(function (node) {
                const segment = { node: node, start: combinedText.length };
                combinedText += node.nodeValue;
                segment.end = combinedText.length;
                return segment;
            });
            const rangesByNode = new Map();
            const regex = new RegExp(escapeRegExp(query), "gi");
            let match;

            while ((match = regex.exec(combinedText)) !== null) {
                const occurrence = { parts: [] };
                searchMatches.push(occurrence);
                const matchEnd = match.index + match[0].length;

                segments.forEach(function (segment) {
                    const start = Math.max(match.index, segment.start);
                    const end = Math.min(matchEnd, segment.end);
                    if (start >= end) return;

                    if (!rangesByNode.has(segment.node)) rangesByNode.set(segment.node, []);
                    rangesByNode.get(segment.node).push({
                        start: start - segment.start,
                        end: end - segment.start,
                        occurrence: occurrence
                    });
                });
            }

            segments.forEach(function (segment) {
                const ranges = rangesByNode.get(segment.node);
                if (!ranges) return;

                const text = segment.node.nodeValue;
                const fragment = document.createDocumentFragment();
                let lastIndex = 0;

                ranges.forEach(function (range) {
                    fragment.append(document.createTextNode(text.slice(lastIndex, range.start)));
                    const marker = document.createElement("mark");
                    marker.className = "md-viewer-search-match";
                    marker.textContent = text.slice(range.start, range.end);
                    range.occurrence.parts.push(marker);
                    fragment.append(marker);
                    lastIndex = range.end;
                });

                fragment.append(document.createTextNode(text.slice(lastIndex)));
                segment.node.parentNode.replaceChild(fragment, segment.node);
            });
        });

        if (searchMatches.length === 0) {
            searchStatus.textContent = "No matches found";
            return;
        }

        activateMatch(0);
    }

    function findNextMatch() {
        if (searchMatches.length === 0 || searchedQuery !== searchInput.value) {
            findMatches();
            return;
        }

        activateMatch((activeMatchIndex + 1) % searchMatches.length);
    }

    function navigateToAnchor(fragment) {
        if (!fragment) return;

        let id = fragment.replace(/^#/, "");
        try {
            id = decodeURIComponent(id);
        } catch (error) {
            // Use the original fragment when it contains malformed encoding.
        }

        const normalizedId = id.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        const target = Array.from(content.querySelectorAll("[id]")).find(function (element) {
            return element.id === id || element.id.normalize("NFD").replace(/[\u0300-\u036f]/g, "") === normalizedId;
        });
        if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    function showContent(text, name, fragment) {
        resetSearch();
        dropzone.style.display = "none";
        header.classList.add("visible");
        content.classList.add("visible");
        filenameEl.textContent = name || "Document";
        content.innerHTML = window.parseMarkdown(text);
        navigateToAnchor(fragment);
    }

    async function openTauriFileDialog() {
        const tauri = window.__TAURI__;
        if (!tauri || !tauri.dialog || !tauri.dialog.open) return;

        try {
            const path = await tauri.dialog.open({
                multiple: false,
                directory: false,
                filters: [{ name: "Markdown", extensions: ["md", "markdown", "txt"] }]
            });
            if (typeof path !== "string") return;

            const file = await tauri.core.invoke("open_markdown_file", { path: path });
            showContent(file.text, file.name);
        } catch (error) {
            alert(String(error || "Could not open file."));
        }
    }

    content.addEventListener("click", async function (event) {
        const target = event.target;
        if (!(target instanceof Element)) return;

        const link = target.closest("a[href]");
        if (!link || !content.contains(link)) return;

        const href = link.getAttribute("href") || "";
        if (!href) return;

        const schemeMatch = /^([a-z][a-z0-9+.-]*):/i.exec(href);
        const scheme = schemeMatch ? schemeMatch[1].toLowerCase() : "";
        const opener = window.__TAURI__ && window.__TAURI__.opener;
        if (scheme === "http" || scheme === "https" || scheme === "mailto") {
            if (!opener || !opener.openUrl) return;

            event.preventDefault();
            try {
                await opener.openUrl(link.href);
            } catch (error) {
                alert("Could not open link: " + String(error || "Unknown error."));
            }
            return;
        }

        if (href.startsWith("#")) {
            event.preventDefault();
            navigateToAnchor(href);
            return;
        }

        const tauri = window.__TAURI__;
        if (!tauri || !tauri.core || !tauri.core.invoke) return;

        event.preventDefault();
        const hashIndex = href.indexOf("#");
        const encodedPath = hashIndex === -1 ? href : href.slice(0, hashIndex);
        const fragment = hashIndex === -1 ? "" : href.slice(hashIndex + 1);
        let relativePath;
        try {
            relativePath = decodeURIComponent(encodedPath);
        } catch (error) {
            alert("Could not open link: invalid path encoding.");
            return;
        }

        try {
            const file = await tauri.core.invoke("open_local_link", { relativePath: relativePath });
            if (file) showContent(file.text, file.name, fragment);
        } catch (error) {
            alert("Could not open link: " + String(error || "Unknown error."));
        }
    });

    function readFile(file) {
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function (event) {
            showContent(event.target.result, file.name);
        };
        reader.onerror = function () {
            alert("Could not read file.");
        };
        reader.readAsText(file);
    }

    async function openPendingTauriFile() {
        const tauri = window.__TAURI__;
        if (!tauri || !tauri.core || !tauri.core.invoke) return;

        try {
            const file = await tauri.core.invoke("open_pending_file");
            if (file) showContent(file.text, file.name);
        } catch (error) {
            alert(String(error || "Could not read file."));
        }
    }

    async function listenForTauriFileOpens() {
        const tauri = window.__TAURI__;
        if (!tauri || !tauri.event || !tauri.event.listen) return;

        await tauri.event.listen("markdown-file-open-requested", function () {
            openPendingTauriFile();
        });
    }

    async function showLicense() {
        const tauri = window.__TAURI__;
        if (!tauri || !tauri.core || !tauri.core.invoke) return;

        try {
            licenseText.textContent = await tauri.core.invoke("get_license_text");
        } catch (error) {
            licenseText.textContent = "Could not load the project license.";
        }
        licenseDialog.showModal();
    }

    async function listenForTauriMenuEvents() {
        const tauri = window.__TAURI__;
        if (!tauri || !tauri.event || !tauri.event.listen) return;

        await tauri.event.listen("show-find", openSearch);
        await tauri.event.listen("show-license", showLicense);
    }

    if (FEATURE_FLAG_DRAG_AND_DROP) {
        dropzone.addEventListener("dragover", function (event) {
            event.preventDefault();
            dropzone.classList.add("dragover");
        });

        dropzone.addEventListener("dragleave", function () {
            dropzone.classList.remove("dragover");
        });

        dropzone.addEventListener("drop", function (event) {
            event.preventDefault();
            dropzone.classList.remove("dragover");
            readFile(event.dataTransfer.files[0]);
        });
    }

    openBtn.addEventListener("click", function () {
        fileInput.value = "";
        const tauri = window.__TAURI__;
        if (tauri && tauri.dialog && tauri.dialog.open) {
            openTauriFileDialog();
        } else {
            fileInput.click();
        }
    });

    fileInput.addEventListener("change", function () {
        readFile(fileInput.files[0]);
    });

    searchBar.addEventListener("submit", function (event) {
        event.preventDefault();
        findMatches();
    });

    searchInput.addEventListener("input", function () {
        clearSearchHighlights();
        searchedQuery = "";
        searchStatus.textContent = "";
    });

    searchNext.addEventListener("click", findNextMatch);
    searchClose.addEventListener("click", closeSearch);

    searchBar.addEventListener("keydown", function (event) {
        if (event.key === "Escape") {
            event.preventDefault();
            closeSearch();
        }
    });

    document.addEventListener("keydown", function (event) {
        if (
            event.key.toLowerCase() === "f" &&
            (isMacOS ? event.metaKey : event.ctrlKey) &&
            !event.altKey &&
            !event.shiftKey &&
            content.classList.contains("visible")
        ) {
            event.preventDefault();
            openSearch();
        }
    });

    licenseClose.addEventListener("click", function () {
        licenseDialog.close();
    });

    licenseDialog.addEventListener("click", function (event) {
        if (event.target === licenseDialog) licenseDialog.close();
    });

    (async function () {
        await listenForTauriFileOpens();
        await listenForTauriMenuEvents();
        await openPendingTauriFile();
    })();

    if (FEATURE_FLAG_DRAG_AND_DROP) {
        document.addEventListener("dragover", function (event) {
            event.preventDefault();
        });

        document.addEventListener("drop", function (event) {
            event.preventDefault();
        });
    }
})();
