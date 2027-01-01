"use strict";

(() => {
  const MAX_FILE_SIZE = 25 * 1024 * 1024;
  const files = [];
  let results = [];

  const elements = {
    fileInput: document.querySelector("#file-input"),
    dropzone: document.querySelector("#dropzone"),
    fileList: document.querySelector("#file-list"),
    emptyFiles: document.querySelector("#empty-files"),
    fileCount: document.querySelector("#file-count"),
    clearFiles: document.querySelector("#clear-files"),
    convertButton: document.querySelector("#convert-button"),
    activity: document.querySelector(".activity"),
    activityMessage: document.querySelector("#activity-message"),
    preview: document.querySelector("#filename-preview"),
    previewIndex: document.querySelector("#preview-index"),
    resultsPanel: document.querySelector("#results-panel"),
    resultList: document.querySelector("#result-list"),
    resultSummary: document.querySelector("#result-summary"),
    downloadZip: document.querySelector("#download-zip"),
    progressArea: document.querySelector("#progress-area"),
    progressMessage: document.querySelector("#progress-message"),
    progressCount: document.querySelector("#progress-count"),
    progressFill: document.querySelector("#progress-fill"),
    splitCells: document.querySelector("#split-cells"),
  };

  function setActivity(message, state = "ready") {
    elements.activityMessage.textContent = message;
    elements.activity.dataset.state = state;
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function createElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function renderFiles() {
    elements.fileList.replaceChildren();
    elements.emptyFiles.hidden = files.length > 0;
    elements.fileList.append(elements.emptyFiles);
    for (const [index, file] of files.entries()) {
      const row = createElement("div", "file-row");
      row.append(createElement("span", "python-file-icon", "PY"));

      const info = createElement("span", "file-info");
      info.append(
        createElement("span", "file-name", file.name),
        createElement("span", "file-size", formatBytes(file.size)),
      );
      row.append(info);

      const remove = createElement("button", "remove-file", "×");
      remove.type = "button";
      remove.setAttribute("aria-label", `Remove ${file.name}`);
      remove.addEventListener("click", () => {
        files.splice(index, 1);
        renderFiles();
        updateControls();
      });
      row.append(remove);
      elements.fileList.append(row);
    }

    elements.fileCount.textContent = `${files.length} ${files.length === 1 ? "file" : "files"}`;
    elements.clearFiles.disabled = files.length === 0;
    elements.convertButton.disabled = files.length === 0;
    updatePreview();
  }

  function updateControls() {
    const format = document.querySelector('input[name="format"]:checked').value;
    document.querySelector("#number-controls").hidden = format !== "number";
    document.querySelector("#fixed-controls").hidden = format !== "fixed";
    document.querySelector("#prefix-controls").hidden = format !== "prefix";
    document.querySelectorAll("[data-format-card]").forEach((card) => {
      card.classList.toggle("selected", card.dataset.formatCard === format);
    });
    updatePreview();
  }

  function boundedInteger(selector, fallback, min, max) {
    const input = document.querySelector(selector);
    const parsed = input.value.trim() ? Number(input.value) : Number.NaN;
    return Number.isSafeInteger(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
  }

  function safePart(value, fallback = "") {
    return String(value)
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
      .replace(/[. ]+$/g, "")
      .trim() || fallback;
  }

  function filenameFor(file, index, format) {
    if (format === "original") {
      return `${file.name.replace(/\.py$/i, "")}.ipynb`;
    }

    if (format === "number") {
      const start = boundedInteger("#number-start", 1, 0, Number.MAX_SAFE_INTEGER);
      const digits = boundedInteger("#number-digits", 2, 1, 12);
      return `${String(start + index).padStart(digits, "0")}.ipynb`;
    }

    if (format === "fixed") {
      const start = boundedInteger("#fixed-start", 1, 0, Number.MAX_SAFE_INTEGER);
      const digits = boundedInteger("#fixed-digits", 2, 1, 12);
      const value = safePart(document.querySelector("#fixed-value").value, "value");
      const separator = safePart(document.querySelector("#fixed-separator").value);
      return `${String(start + index).padStart(digits, "0")}${separator}${value}.ipynb`;
    }

    const start = boundedInteger("#prefix-start", 1, 0, Number.MAX_SAFE_INTEGER);
    const digits = boundedInteger("#prefix-digits", 2, 1, 12);
    const prefix = safePart(document.querySelector("#prefix-value").value, "Program");
    const separator = safePart(document.querySelector("#prefix-separator").value);
    return `${prefix}${separator}${String(start + index).padStart(digits, "0")}.ipynb`;
  }

  function uniqueOutputNames(sourceFiles, format) {
    const used = new Set();
    return sourceFiles.map((file, index) => {
      const base = filenameFor(file, index, format);
      const stem = base.slice(0, -".ipynb".length);
      let candidate = base;
      let suffix = 2;
      while (used.has(candidate.toLocaleLowerCase())) {
        candidate = `${stem}_${suffix}.ipynb`;
        suffix += 1;
      }
      used.add(candidate.toLocaleLowerCase());
      return candidate;
    });
  }

  function updatePreview() {
    const format = document.querySelector('input[name="format"]:checked').value;
    const previewFile = files[0] || { name: "script.py" };
    elements.preview.textContent = filenameFor(previewFile, 0, format);
    elements.previewIndex.textContent = files.length ? `1 of ${files.length}` : "example";
  }

  function sourceLines(source) {
    return source.match(/[^\n]*\n|[^\n]+$/g) || [];
  }

  function markdownText(source) {
    return sourceLines(source)
      .map((line) => line.replace(/^([ \t]*)# ?/, "$1"))
      .join("");
  }

  function notebookCell(type, source) {
    if (type === "markdown") {
      return { cell_type: "markdown", metadata: {}, source: sourceLines(source) };
    }
    return {
      cell_type: "code",
      execution_count: null,
      metadata: {},
      outputs: [],
      source: sourceLines(source),
    };
  }

  function convertPythonToNotebook(source, splitCells) {
    let cells;
    if (!splitCells) {
      cells = [notebookCell("code", source)];
    } else {
      const marker = /^\s*#\s*%%(?:\s*\[(markdown)\])?.*$/i;
      const lines = sourceLines(source);
      const firstMarker = lines.findIndex((line) => marker.test(line.replace(/\r?\n$/, "")));
      if (firstMarker === -1) {
        cells = [notebookCell("code", source)];
      } else {
        cells = [];
        const preamble = lines.slice(0, firstMarker).join("");
        if (preamble.trim()) cells.push(notebookCell("code", preamble));

        let currentType = "code";
        let currentLines = [];
        let markerSeen = false;
        const flush = () => {
          const text = currentLines.join("");
          cells.push(notebookCell(currentType, currentType === "markdown" ? markdownText(text) : text));
          currentLines = [];
        };
        for (const line of lines.slice(firstMarker)) {
          const cleanLine = line.replace(/\r?\n$/, "");
          const match = cleanLine.match(marker);
          if (match) {
            if (markerSeen) flush();
            currentType = match[1] ? "markdown" : "code";
            markerSeen = true;
            continue;
          }
          currentLines.push(line);
        }
        if (markerSeen) flush();
        if (cells.length === 0) cells.push(notebookCell("code", ""));
      }
    }

    return {
      cells,
      metadata: {
        kernelspec: { display_name: "Python 3", language: "python", name: "python3" },
        language_info: { name: "python", version: "3" },
      },
      nbformat: 4,
      nbformat_minor: 5,
    };
  }

  function addFiles(fileList) {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) {
      setActivity("No files were selected.", "error");
      return;
    }

    let added = 0;
    const messages = [];
    for (const file of incoming) {
      if (!file.name.toLowerCase().endsWith(".py")) {
        messages.push(`${file.name}: rejected — only .py files are supported.`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        messages.push(`${file.name}: rejected — exceeds the 25 MB per-file limit.`);
        continue;
      }
      const isDuplicate = files.some((existing) =>
        existing.name === file.name &&
        existing.size === file.size &&
        existing.lastModified === file.lastModified
      );
      if (isDuplicate) {
        messages.push(`${file.name}: duplicate upload ignored.`);
        continue;
      }
      files.push(file);
      added += 1;
    }

    renderFiles();
    if (messages.length) {
      setActivity(messages.join(" "), added ? "ready" : "error");
    } else if (added) {
      setActivity(`${added} ${added === 1 ? "Python file is" : "Python files are"} ready to convert.`);
    }
  }

  function safeDownloadName(name) {
    return name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_");
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = safeDownloadName(filename);
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function downloadNotebook(result) {
    const blob = new Blob([result.content], { type: "application/x-ipynb+json;charset=utf-8" });
    downloadBlob(blob, result.filename);
  }

  function renderResults() {
    elements.resultsPanel.hidden = false;
    elements.resultList.replaceChildren();
    const succeeded = results.filter((result) => result.content);
    const failed = results.length - succeeded.length;
    elements.resultSummary.textContent =
      `${succeeded.length} ${succeeded.length === 1 ? "notebook created" : "notebooks created"}` +
      (failed ? ` · ${failed} ${failed === 1 ? "file failed" : "files failed"} — see details below` : "");
    elements.downloadZip.disabled = succeeded.length === 0;

    for (const result of results) {
      const row = createElement("div", `result-row${result.error ? " failed" : ""}`);
      row.append(createElement("span", "result-status", result.error ? "!" : "✓"));
      const details = createElement("div", "result-details");
      details.append(
        createElement("span", "result-name", result.filename || result.sourceName),
        createElement("span", "result-source", result.sourceName),
      );
      if (result.error) details.append(createElement("span", "result-error", result.error));
      if (result.notice) details.append(createElement("span", "result-source", result.notice));
      row.append(details);
      if (!result.error) {
        const download = createElement("button", "download-one");
        download.type = "button";
        download.setAttribute("aria-label", `Download ${result.filename}`);
        download.innerHTML = '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 3v9m0 0 3.5-3.5M10 12 6.5 8.5M4 13v3a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
        download.addEventListener("click", () => downloadNotebook(result));
        row.append(download);
      }
      elements.resultList.append(row);
    }
  }

  async function convertFiles() {
    if (!files.length) {
      setActivity("Add at least one .py file before converting.", "error");
      return;
    }

    const format = document.querySelector('input[name="format"]:checked').value;
    const outputNames = uniqueOutputNames(files, format);
    const sourceFiles = [...files];
    results = [];
    renderResults();
    elements.resultSummary.textContent = "Converting files locally…";
    elements.downloadZip.disabled = true;
    elements.progressArea.hidden = false;
    elements.progressFill.style.width = "0%";
    elements.convertButton.disabled = true;
    elements.convertButton.classList.add("is-busy");
    elements.convertButton.querySelector("span").textContent = "Converting…";
    setActivity("Converting files in your browser. Your source code stays on this device.", "working");
    let successCount = 0;

    try {
      for (let index = 0; index < sourceFiles.length; index += 1) {
        const file = sourceFiles[index];
        const filename = outputNames[index];
        elements.progressMessage.textContent = `Reading ${file.name}`;
        elements.progressCount.textContent = `${index} / ${sourceFiles.length}`;
        try {
          const source = await file.text();
          const notebook = convertPythonToNotebook(source, elements.splitCells.checked);
          results.push({ sourceName: file.name, filename, content: JSON.stringify(notebook, null, 2) });
          successCount += 1;
          if (source.length === 0) {
            results[results.length - 1].notice = "Empty source file; an empty code cell was created.";
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          results.push({ sourceName: file.name, filename, error: `Could not read or convert this file: ${message}` });
        }
        const completed = index + 1;
        elements.progressCount.textContent = `${completed} / ${sourceFiles.length}`;
        elements.progressMessage.textContent = `Processed ${file.name}`;
        elements.progressFill.style.width = `${(completed / sourceFiles.length) * 100}%`;
        renderResults();
        await new Promise((resolve) => window.setTimeout(resolve, 0));
      }
    } finally {
      elements.convertButton.disabled = files.length === 0;
      elements.convertButton.classList.remove("is-busy");
      elements.convertButton.querySelector("span").textContent = "Convert to notebooks";
    }

    const failedCount = sourceFiles.length - successCount;
    const emptyCount = results.filter((result) => result.notice).length;
    let status = `${successCount} of ${sourceFiles.length} file${sourceFiles.length === 1 ? "" : "s"} converted`;
    if (failedCount) status += `; ${failedCount} failed`;
    if (emptyCount) status += `; ${emptyCount} empty file${emptyCount === 1 ? "" : "s"} converted to empty notebooks`;
    setActivity(status + ".", failedCount ? "error" : "success");
  }

  async function downloadZip() {
    const successful = results.filter((result) => result.content);
    if (!successful.length) {
      setActivity("There are no successful notebooks to include in a ZIP.", "error");
      return;
    }
    if (typeof window.JSZip !== "function") {
      setActivity("ZIP download is unavailable because JSZip could not be loaded. Check your connection and reload.", "error");
      return;
    }

    elements.downloadZip.disabled = true;
    elements.downloadZip.textContent = "Building ZIP…";
    setActivity(`Packing ${successful.length} notebook${successful.length === 1 ? "" : "s"} into a ZIP file…`, "working");
    try {
      const zip = new window.JSZip();
      for (const result of successful) zip.file(result.filename, result.content);
      const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } });
      const date = new Date();
      const dateString = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
      downloadBlob(blob, `python-notebooks-${dateString}.zip`);
      setActivity(`ZIP ready with all ${successful.length} generated notebook${successful.length === 1 ? "" : "s"}.`, "success");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setActivity(`ZIP generation failed: ${message}`, "error");
    } finally {
      elements.downloadZip.disabled = successful.length === 0;
      elements.downloadZip.innerHTML = '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 3v9m0 0 3.5-3.5M10 12 6.5 8.5M4 13v3a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg> Download all as ZIP';
    }
  }

  elements.fileInput.addEventListener("change", (event) => {
    addFiles(event.target.files);
    elements.fileInput.value = "";
  });
  elements.fileInput.addEventListener("cancel", () => {
    setActivity("No files were selected.", "error");
  });
  elements.clearFiles.addEventListener("click", () => {
    files.length = 0;
    renderFiles();
    setActivity("Upload queue cleared.");
  });
  elements.convertButton.addEventListener("click", convertFiles);
  elements.downloadZip.addEventListener("click", downloadZip);
  document.querySelectorAll('input[name="format"]').forEach((input) => {
    input.addEventListener("change", updateControls);
  });
  document.querySelectorAll(".format-controls input").forEach((input) => {
    input.addEventListener("input", updatePreview);
    input.addEventListener("change", updatePreview);
  });
  elements.dropzone.addEventListener("dragover", (event) => {
    event.preventDefault();
    elements.dropzone.classList.add("is-dragging");
  });
  elements.dropzone.addEventListener("dragleave", (event) => {
    if (!elements.dropzone.contains(event.relatedTarget)) elements.dropzone.classList.remove("is-dragging");
  });
  elements.dropzone.addEventListener("drop", (event) => {
    event.preventDefault();
    elements.dropzone.classList.remove("is-dragging");
    addFiles(event.dataTransfer.files);
  });

  renderFiles();
  updateControls();
})();
