<script>
  import {
    buildCsvDocument,
    buildExportSvg,
    buildHtmlDocument,
    buildRecipeUrl,
    defaultState,
    deriveRenderPlan,
    downloadFile,
    maxLineWeightScale,
    serializeRecipe,
    renderSvg,
    printableArea,
    surfaceFromPreset,
  } from "@mondrian/matrix";
  import {
    HUE_PRESETS, WEIGHT_PRESETS, colourState, readColour, colourSearch,
    togglePalette, invertedNeutral, withPreviewFills,
  } from "./colour.js";
  import { VARIATIONS, readVariation, variationSearch, variationWork } from "./variations.js";
  import { draftKey, hasRecipe, encodeDraft, decodeDraft, editorSearch } from "./draft.js";
  import { createHistory } from "./history.js";
  import { CLIP_SHAPES, normalizeClipShape, clipPlan } from "./clip.js";
  import { onMount } from "svelte";
  import { FORMATS, formatFrame, formatSearch, liquidFillSvg } from "./formats.js";
  import { CORNERS, resizeCorner, customSelection, restoreSelection } from "./resize.js";

  // Matrix renders the measured work; changing format only stretches its preview.
  // U7-T4: one shared preset drives the visible paper and the print dimensions.
  const presetOptions = [
    ["sticker-50", "Sticker 50 × 50 mm"],
    ["sticker-70", "Sticker 70 × 70 mm"],
    ["sticker-100x70", "Sticker 100 × 70 mm"],
    ["a6", "A6 · 105 × 148 mm"],
    ["a5", "A5 · 148 × 210 mm"],
    ["a4", "A4 · 210 × 297 mm"],
  ];
  let selectedPreset = $state("sticker-50");
  let surface = $derived(surfaceFromPreset(selectedPreset));
  let printMessage = $state("");
  let { work, galleryHref, galleryIndexHref, calibrateHref } = $props();
  let area = $derived(printableArea(surface));
  // Derive the initial frame from the reactive work prop; edits override it.
  let editedSelection = $state(null);
  let original = $derived({
    selection: formatFrame(work, "original", surface),
    variationId: "original",
    colour: colourState(work),
    clipShape: "rect",
  });
  let selection = $derived(editedSelection ?? original.selection);
  let formatId = $derived(selection.formatId);
  let studyHref = $state("");
  let stage;
  let drag = null;
  const cornerLabels = { nw: "Top left", ne: "Top right", sw: "Bottom left", se: "Bottom right" };
  let variationId = $state("original");
  // Matrix uses structuredClone, which cannot clone Svelte proxies.
  let source = $derived($state.snapshot(work));
  let variedWork = $derived(variationWork(source, variationId));
  let colour = $state({ theta: 0, paletteMode: "direct", lineWeightScale: 1 });
  let inverted = $derived(colour.paletteMode === "inverted");
  let maxWeight = $derived(maxLineWeightScale(variedWork));
  let clipShape = $state("rect");
  let plan = $derived(clipPlan(deriveRenderPlan(variedWork, colour.lineWeightScale), clipShape));
  let edits;
  let canUndo = $state(false);
  let compareOwner = $state(null);
  let comparing = $derived(compareOwner !== null);
  // Comparison only affects the preview. Keep the active recipe untouched.
  let frame = $derived((comparing ? original.selection : selection).frame);
  let previewColour = $derived(comparing ? original.colour : colour);
  let previewInverted = $derived(!comparing && inverted);
  let svg = $derived(liquidFillSvg(renderSvg(comparing ? deriveRenderPlan(work) : plan)));
  let painting;

  function snapshot() {
    return { selection, variationId, colour, clipShape };
  }

  let storageKey;
  let draftStatus = $state("");
  const storageWarning = "Saving unavailable. Download SVG to keep your study.";

  // Tied to this history entry, not the shareable recipe or other visits.
  function rememberClip() {
    window.history.replaceState({
      ...window.history.state,
      neoplastixClip: { workId: work.id, search: window.location.search, clipShape },
    }, "", window.location.href);
  }

  function entryClip() {
    const entry = window.history.state?.neoplastixClip;
    return entry?.workId === work.id && entry.search === window.location.search
      ? normalizeClipShape(entry.clipShape) : "rect";
  }

  function saveDraft() {
    rememberClip();
    try {
      window.localStorage.setItem(storageKey, encodeDraft(work.id, snapshot()));
      draftStatus = "Draft saved on this device.";
    } catch {
      draftStatus = storageWarning;
    }
  }

  function recordEdit() {
    if (edits.commit(snapshot())) saveDraft();
    canUndo = edits.canUndo;
  }

  function applyEdit(next) {
    editedSelection = next.selection;
    variationId = next.variationId;
    colour = next.colour;
    clipShape = next.clipShape;
    replaceSearch(editorSearch(window.location.search, next));
  }

  function undo() {
    if (drag || comparing) return;
    const previous = edits.undo();
    if (previous) {
      applyEdit(previous);
      saveDraft();
    }
    canUndo = edits.canUndo;
  }

  function reset() {
    if (drag || comparing) return;
    applyEdit(original);
    recordEdit();
  }

  function startCompare(event) {
    if (drag || comparing || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    compareOwner = event.pointerId;
  }

  function compareByKey(event) {
    if (event.key !== " " && event.key !== "Enter") return;
    event.preventDefault();
    if (!drag && !comparing && !event.repeat) compareOwner = event.key;
  }

  function stopCompare(event) {
    if (event.type === "blur" || (event.pointerId ?? event.key) === compareOwner) {
      compareOwner = null;
    }
  }

  // Range inputs update the URL live, but only their change event records a step.
  let rangeStart;
  function startRange() {
    rangeStart = { colour, search: window.location.search };
  }

  function cancelRange() {
    if (!rangeStart) return;
    colour = rangeStart.colour;
    replaceSearch(rangeStart.search);
    rangeStart = null;
  }

  function finishRange() {
    rangeStart = null;
    recordEdit();
  }

  function changeColour(patch, continuous = false) {
    if (drag || comparing) return;
    colour = colourState(variedWork, { ...colour, ...patch });
    replaceSearch(colourSearch(window.location.search, colour));
    if (!continuous) recordEdit();
  }

  function chooseClip(shape) {
    if (drag || comparing) return;
    clipShape = normalizeClipShape(shape);
    recordEdit();
  }

  function toggleInversion() {
    changeColour({ paletteMode: togglePalette(colour.paletteMode) });
  }

  function chooseVariation(id) {
    if (drag || comparing) return;
    variationId = id;
    replaceSearch(variationSearch(window.location.search, id));
    recordEdit();
  }

  function syncStudyLink(search) {
    const link = new URL(galleryHref, window.location.href);
    link.search = search;
    studyHref = link.href;
  }

  function replaceSearch(search) {
    const url = new URL(window.location.href);
    url.search = search;
    // Keep the shareable URL current without adding a Back-button step per click.
    window.history.replaceState(window.history.state, "", url);
    syncStudyLink(url.search);
  }

  function writeSelection() {
    replaceSearch(formatSearch(window.location.search, selection));
    recordEdit();
  }

  function chooseFormat(id) {
    if (drag || comparing) return;
    editedSelection = formatFrame(work, id, surface);
    writeSelection();
  }

  function startResize(event, corner) {
    if (drag || comparing || event.button !== 0) return;
    const bounds = stage.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    event.preventDefault();
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
    // Measure once so movement stays relative to the starting frame.
    drag = {
      pointerId: event.pointerId,
      corner,
      startX: event.clientX,
      startY: event.clientY,
      bounds,
      initial: $state.snapshot(selection),
    };
  }

  function resizedSelection(initial, corner, dx, dy) {
    const next = resizeCorner(initial.frame, corner, dx, dy, area);
    // Pushing a corner against a bound must not convert a preset to Custom.
    const changed = Object.keys(next).some(key => Math.abs(next[key] - initial.frame[key]) > 1e-9);
    return changed ? customSelection(next, surface) : initial;
  }

  function moveResize(event) {
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = (event.clientX - drag.startX) / drag.bounds.width;
    const dy = (event.clientY - drag.startY) / drag.bounds.height;
    editedSelection = resizedSelection(drag.initial, drag.corner, dx, dy);
  }

  function finishResize(event, cancel = false) {
    if (!drag || drag.pointerId !== event.pointerId) return;
    const initial = drag.initial;
    // Clear first: releasing capture also fires lostpointercapture.
    drag = null;
    if (cancel) editedSelection = initial;
    else if (selection.formatId === "custom") writeSelection();
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function resizeByKey(event, corner) {
    const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const direction = directions[event.key];
    if (!direction || drag || comparing) return;
    event.preventDefault();
    const step = event.shiftKey ? 0.05 : 0.01;
    const next = resizedSelection(selection, corner, direction[0] * step, direction[1] * step);
    if (next === selection) return;
    editedSelection = next;
    writeSelection();
  }

  onMount(() => {
    storageKey = draftKey(work.id, window.location.pathname);

    function restoreFromUrl() {
      draftStatus = "";
      loadSettings(window.location.search, entryClip());
    }

    function loadSettings(search, shape) {
      drag = null;
      compareOwner = null;
      rangeStart = null;
      editedSelection = restoreSelection(work, search, surface);
      variationId = readVariation(search);
      colour = readColour(variedWork, search);
      clipShape = normalizeClipShape(shape);
      syncStudyLink(window.location.search);
      edits = createHistory(snapshot());
      canUndo = false;
    }
    // Only the first visit may resume a draft. Back and Forward use their own URL.
    let saved = null;
    if (!hasRecipe(window.location.search)) {
      try {
        saved = decodeDraft(window.localStorage.getItem(storageKey), work.id);
      } catch {
        draftStatus = storageWarning;
      }
    }
    loadSettings(saved?.search ?? window.location.search, saved?.clipShape ?? entryClip());
    if (saved) {
      replaceSearch(editorSearch(window.location.search, snapshot()));
      rememberClip();
      draftStatus = "Draft restored from this device.";
    }
    window.addEventListener("popstate", restoreFromUrl);
    return () => window.removeEventListener("popstate", restoreFromUrl);
  });

  // U7-T4: print only the paper silhouette and preserve its physical size with @page.
  function printComposition() {
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      printMessage = "El navegador ha bloqueado la ventana de impresión.";
      return;
    }
    const { width, height } = surface;
    const html = "<!doctype html><html><head><meta charset=\"utf-8\"><title>" + work.title + " · " + selectedPreset + "</title><style>" +
      "@page{size:" + width + "mm " + height + "mm;margin:0}" +
      "html,body{margin:0;width:" + width + "mm;height:" + height + "mm;background:#fff}" +
      "body{display:grid;place-items:center;overflow:hidden}" +
      ".paper{width:" + width + "mm;height:" + height + "mm;display:grid;place-items:center}" +
      ".paper svg{display:block;width:100%;height:100%;background:#f7f7f7}" +
      ".plane[data-role=\"red\"]{fill:hsl(8 82% 48%)}.plane[data-role=\"yellow\"]{fill:hsl(48 88% 55%)}.plane[data-role=\"blue\"]{fill:hsl(220 70% 38%)}.plane[data-role=\"black\"]{fill:#111}.plane[data-role=\"white\"]{fill:#f7f7f7}.plane[data-role=\"gray\"]{fill:#9a9a9a}.line{fill:#111}" +
      "@media print{body{print-color-adjust:exact;-webkit-print-color-adjust:exact}}" +
      "</style></head><body><main class=\"paper\">" + exportSvg() + "</main></body></html>";
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    printMessage = "Elige tamaño real / 100% en el diálogo, sin ajustar a página.";
    setTimeout(() => printWindow.print(), 100);
  }

  const groups = [
    { title: "Format" },
    { title: "Variations" },
    { title: "Colour and lines" },
    { title: "Plane clip lab" },
  ];

  function exportSvg() {
    const markup = buildExportSvg(plan, {
      sourceCredit: `${work.title} (${work.year})`,
      variationId,
      recipe: serializeRecipe(currentRecipe()),
    });
    return withPreviewFills(liquidFillSvg(markup), painting, clipShape);
  }

  function downloadSvg() {
    downloadFile(exportSvg(), `${work.id}-study.svg`, "image/svg+xml;charset=utf-8");
  }

  function downloadHtml() {
    const html = buildHtmlDocument({
      svgMarkup: exportSvg(),
      title: work.title,
      credit: `${work.title} (${work.year})`,
      recipeUrl: window.location.href,
    });
    downloadFile(html, `${work.id}-study.html`, "text/html;charset=utf-8");
  }

  function downloadCsv() {
    downloadFile(buildCsvDocument(plan), `${work.id}-study.csv`, "text/csv;charset=utf-8");
  }

  // Rasterize the export SVG. The canvas exists only for the PNG file.
  function downloadPng() {
    const width = 1200;
    const height = Math.max(1, Math.round(width / selection.aspect));
    const svgBlob = new Blob([exportSvg()], { type: "image/svg+xml" });
    const svgUrl = URL.createObjectURL(svgBlob);
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) {
        URL.revokeObjectURL(svgUrl);
        return;
      }
      context.fillStyle = "#fff";
      context.fillRect(0, 0, width, height);
      context.drawImage(image, 0, 0, width, height);
      canvas.toBlob((pngBlob) => {
        if (pngBlob) downloadFile(pngBlob, `${work.id}-study.png`, "image/png");
        URL.revokeObjectURL(svgUrl);
      }, "image/png");
    };
    image.onerror = () => URL.revokeObjectURL(svgUrl);
    image.src = svgUrl;
  }

  function currentRecipe() {
    return {
      surface,
      compositionState: {
        ...defaultState(work, surface),
        ...colour,
        variationId,
        formatId: selection.formatId,
        frame: selection.frame,
      },
    };
  }

  function openRecipeQr() {
    window.open(buildRecipeUrl({ recipe: currentRecipe(), pathname: window.location.pathname }), "_blank", "noopener,noreferrer");
  }
</script>

<svelte:window onblur={stopCompare} />

<section class="editor-study" aria-labelledby="editor-title">
  <header class="editor-study__header">
    <div class="editor-title-block">
      <h1 id="editor-title">Create your composition</h1>
      <p>{work.title} · {work.year}</p>
      <div class="draft-notice notice">
        <p aria-hidden={!!draftStatus}>Drag a corner to resize · SVG, HTML, CSV and PNG download.</p>
        <p role="status">{draftStatus}</p>
      </div>
    </div>
    <div class="preview-heading">
      <div class="actions">
        <button type="button" disabled={!canUndo || comparing} onclick={undo}>Undo</button>
        <button type="button" disabled={comparing} onclick={reset}>Reset</button>
        <button type="button" class="compare" aria-pressed={comparing}
          onpointerdown={startCompare} onpointerup={stopCompare}
          onpointercancel={stopCompare} onlostpointercapture={stopCompare}
          onkeydown={compareByKey} onkeyup={stopCompare} onblur={stopCompare}>
          Hold to compare
        </button>
      </div>
      <nav class="actions study-links" aria-label="Editor navigation">
        <a href={studyHref || galleryHref} data-recipe-gallery-link>View SVG study</a>
        <a href={galleryIndexHref}>Gallery</a>
      </nav>
    </div>
  </header>
  <!-- Keep the preview first in DOM order for the narrow-screen layout. -->
  <div class="workspace">
    <section class="preview" aria-labelledby="preview-title">
      <h2 id="preview-title" class="visually-hidden">Your composition</h2>
      <!-- A fixed coordinate space keeps the opposite corner still during resize. -->
      <div class="editor-study__stage">
        <div class="resize-space" bind:this={stage} style:--surface-ratio={surface.width / surface.height}>
          <div class="editor-study__painting" bind:this={painting}
            style:--theta={previewColour.theta + "deg"}
            style:--theta-num={previewColour.theta}
            style:--line-weight-scale={previewColour.lineWeightScale}
            class:inverted={previewInverted}
            class:clip-active={!comparing && clipShape !== "rect"}
            style:--black={previewInverted ? invertedNeutral("black") : null}
            style:--white={previewInverted ? invertedNeutral("white") : null}
            style:--gray={previewInverted ? invertedNeutral("gray") : null}
            style:left={frame.x * 100 + "%"}
            style:top={frame.y * 100 + "%"}
            style:width={frame.width * 100 + "%"}
            style:height={frame.height * 100 + "%"}>
            {@html svg}
            {#each comparing ? [] : CORNERS as corner}
              <button type="button" class={"resize-handle " + corner}
                aria-label={"Resize " + cornerLabels[corner] + " corner with arrow keys"}
                onpointerdown={(event) => startResize(event, corner)}
                onpointermove={moveResize}
                onpointerup={(event) => { moveResize(event); finishResize(event); }}
                onpointercancel={(event) => finishResize(event, true)}
                onlostpointercapture={(event) => finishResize(event, true)}
                onkeydown={(event) => resizeByKey(event, corner)}></button>
            {/each}
          </div>
        </div>
      </div>
    </section>
    <aside inert={comparing} class="controls" aria-labelledby="controls-title">
      <h2 id="controls-title">Composition tools</h2>
      <!-- All categories start closed; native disclosure works with keyboard and mouse. -->
      <details>
        <summary>01 / Texture</summary>
        <div class="group-content">
          <p class="notice">Current source</p>
          <label class="visually-hidden" for="texture">Texture</label>
          <select id="texture" disabled><option>{work.title}</option></select>
        </div>
      </details>
      <details open>
        <summary>02 / Surface</summary>
        <div class="group-content">
          <!-- U7-T4: the same preset controls preview ratio and print size. -->
          <label for="paper-preset">Paper preset</label>
          <select id="paper-preset" bind:value={selectedPreset}>
            {#each presetOptions as [value, label]}
              <option value={value}>{label}</option>
            {/each}
          </select>
          <p class="notice">Selected: {surface.width} × {surface.height} mm · {surface.orientation}</p>
        </div>
      </details>
      {#each groups as group, i}
        <details>
          <summary>0{i + 3} / {group.title}</summary>
          <div class="group-content">
            {#if group.title === "Format"}
              <div class="options chips" role="group" aria-label="Composition format">
                {#each FORMATS as format}
                  <button type="button" aria-pressed={formatId === format.id} onclick={() => chooseFormat(format.id)}>{format.label}</button>
                {/each}
                <button type="button" aria-pressed={formatId === "custom"} disabled>Custom</button>
              </div>
              <p class="notice" aria-live="polite">Selected: {formatId === "custom" ? "Custom" : FORMATS.find((format) => format.id === formatId)?.label}</p>
            {:else if group.title === "Variations"}
              <div class="options chips" role="group" aria-label="Composition variation">
                {#each VARIATIONS as variation}
                  <button
                    type="button"
                    aria-pressed={variationId === variation.id}
                    onclick={() => chooseVariation(variation.id)}
                  >{variation.label}</button>
                {/each}
              </div>
              <button type="button" aria-pressed={inverted} onclick={toggleInversion}>Invert contrast</button>
            {:else if group.title === "Colour and lines"}
              <label class="range-preview">
                Hue · {colour.theta}°
                <input aria-label="Hue" type="range" min="0" max="359" step="1" value={colour.theta}
                  onpointerdown={startRange} onpointercancel={cancelRange} onchange={finishRange}
                  oninput={(event) => changeColour({ theta: Number(event.currentTarget.value) }, true)} />
              </label>
              <div class="options chips" role="group" aria-label="Hue presets">
                {#each HUE_PRESETS as hue}
                  <button type="button" aria-pressed={colour.theta === hue} onclick={() => changeColour({ theta: hue })}>{hue}°</button>
                {/each}
              </div>
              <button type="button" aria-pressed={inverted} onclick={toggleInversion}>Invert palette</button>
              <label class="range-preview">
                Line weight · {colour.lineWeightScale.toFixed(2)}×
                <input aria-label="Line weight" type="range" min="0.25" max={maxWeight} step="0.01" value={colour.lineWeightScale}
                  onpointerdown={startRange} onpointercancel={cancelRange} onchange={finishRange}
                  oninput={(event) => changeColour({ lineWeightScale: Number(event.currentTarget.value) }, true)} />
              </label>
              <div class="options chips" role="group" aria-label="Line weight presets">
                {#each WEIGHT_PRESETS as weight}
                  <button type="button" disabled={weight > maxWeight} aria-pressed={Math.abs(colour.lineWeightScale - weight) < 1e-9} onclick={() => changeColour({ lineWeightScale: weight })}>{weight}×</button>
                {/each}
                <button type="button" aria-pressed={Math.abs(colour.lineWeightScale - maxWeight) < 1e-9} onclick={() => changeColour({ lineWeightScale: maxWeight })}>Max</button>
              </div>
              <p class="notice">Maximum safe line weight: {maxWeight.toFixed(2)}×</p>
            {:else if group.title === "Plane clip lab"}
              <div class="options chips clip-chips" role="group" aria-label="Plane clip shape">
                {#each CLIP_SHAPES as shape}
                  <button type="button" aria-pressed={clipShape === shape.id} onclick={() => chooseClip(shape.id)}>
                    <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                      {#if shape.id === "rect"}
                        <rect x="3" y="5" width="18" height="14" />
                      {:else if shape.id === "circle"}
                        <circle cx="12" cy="12" r="9" />
                      {:else}
                        <polygon points="12,3 22,21 2,21" />
                      {/if}
                    </svg>
                    {shape.label}
                  </button>
                {/each}
              </div>
              <p class="notice">All coloured planes. Saved on this device; shared links omit clips. Download SVG, HTML or PNG to keep the silhouette.</p>
            {:else}
              <div class="options">
                {#each group.options as option}
                  <button type="button" disabled>{option}</button>
                {/each}
              </div>
            {/if}
          </div>
        </details>
      {/each}
    </aside>
    <!-- Handles stay outside the SVG used by exports. -->
    <section inert={comparing} class="output" aria-labelledby="output-title">
      <h2 id="output-title" class="visually-hidden">Your personal version</h2>
      <button type="button" disabled>Copy link</button>
      <button type="button" onclick={openRecipeQr}>QR code</button>
      <div class="actions" aria-label="Export study">
        <button type="button" onclick={downloadSvg}>SVG</button>
        <button type="button" onclick={downloadHtml}>HTML</button>
        <button type="button" onclick={downloadCsv}>CSV</button>
        <button type="button" onclick={downloadPng}>PNG</button>
      </div>
      <details class="print-settings" open>
        <summary>Print settings</summary>
        <div class="group-content options">
          <a href={calibrateHref + "?preset=" + selectedPreset}>Calibrate print</a>
          <span class="notice">Preset: {selectedPreset} · {surface.width} × {surface.height} mm</span>
        </div>
      </details>
      <button class="print" type="button" onclick={printComposition}>Print</button>
      {#if printMessage}<p class="notice" role="status">{printMessage}</p>{/if}
    </section>
  </div>
</section>

<style>
  /* Shared design tokens; keep the original SVG colours separate from chrome. */
  .editor-study {
    display: grid;
    gap: var(--nx-space-3);
    min-width: 0;
    font-family: var(--nx-font-body);
    color: var(--nx-color-ink);
    line-height: var(--nx-leading-normal);
  }
  h1, h2, p { margin: 0; }
  .editor-study__header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--nx-space-2); }
  .editor-title-block { display: grid; gap: var(--nx-space-1); min-width: 0; }
  h1 {
    font-family: var(--nx-font-headline);
    font-size: var(--nx-text-xl);
    line-height: var(--nx-leading-tight);
    letter-spacing: var(--nx-tracking-display);
  }
  h2 { font: 600 var(--nx-text-md)/var(--nx-leading-tight) var(--nx-font-subhead); }
  label, summary { font: 600 var(--nx-text-sm)/var(--nx-leading-normal) var(--nx-font-subhead); }
  /* Reserve the hint's space when a shorter save message replaces it. */
  .draft-notice { display: grid; }
  .draft-notice p { grid-area: 1 / 1; }
  .draft-notice [aria-hidden="true"] { visibility: hidden; }
  .notice { font: var(--nx-text-xs)/var(--nx-leading-normal) var(--nx-font-caption); color: var(--nx-color-muted); }
  .visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  /* Mobile first: keep the artwork above the tools. */
  .workspace { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--nx-space-3); min-height: 0; }
  .preview, .controls, .output { min-width: 0; min-height: 0; }
  .preview { display: grid; gap: var(--nx-space-2); grid-template-rows: minmax(0, 1fr); }
  .preview-heading, .output {
    display: flex; flex-wrap: wrap; align-items: center; gap: var(--nx-space-1);
    padding: var(--nx-space-1); border: var(--nx-stroke-armature) solid var(--nx-color-muted);
    background: var(--nx-color-paper);
  }
  .preview-heading { justify-content: flex-end; border: 0; padding: 0; background: transparent; min-width: 0; }
  .controls {
    display: grid; align-content: start; gap: var(--nx-space-2);
    padding: var(--nx-space-3);
    border: var(--nx-stroke-armature) solid var(--nx-color-muted);
    background: var(--nx-color-paper);
  }
  /* Size the SVG within both axes of the available stage. */
  .editor-study__stage {
    display: grid; place-items: center;
    padding: max(var(--nx-space-3), var(--nx-touch-min));
    min-height: min(40dvh, 18rem);
    background: color-mix(in srgb, var(--nx-color-ink) 5%, var(--nx-color-canvas));
    container-type: size;
  }
  /* U7-T4: show the selected paper silhouette before printing. */
  .resize-space {
    position: relative;
    width: min(100%, 40rem, 100cqh);
    aspect-ratio: var(--surface-ratio, 1);
  }
  .editor-study__painting {
    position: absolute;
    container-type: size;
    outline: var(--nx-stroke-armature) solid var(--nx-color-muted);
    background: var(--white, var(--nx-color-paper));
  }
  .editor-study__painting.clip-active { background: var(--nx-color-paper); }
  .editor-study__painting :global(svg) { display: block; width: 100%; height: 100%; }
  .inverted :global(.plane[data-role="red"]) {
    fill: hsl(calc(var(--swatch-red-h) + var(--theta-num) + 180) var(--swatch-red-s) calc(100% - var(--swatch-red-l)));
  }
  .inverted :global(.plane[data-role="yellow"]) {
    fill: hsl(calc(var(--swatch-yellow-h) + var(--theta-num) + 180) var(--swatch-yellow-s) calc(100% - var(--swatch-yellow-l)));
  }
  .inverted :global(.plane[data-role="blue"]) {
    fill: hsl(calc(var(--swatch-blue-h) + var(--theta-num) + 180) var(--swatch-blue-s) calc(100% - var(--swatch-blue-l)));
  }
  .resize-handle {
    position: absolute; z-index: 1;
    width: var(--nx-touch-min); height: var(--nx-touch-min);
    --handle-x: -50%; --handle-y: -50%;
    touch-action: none; transform: translate(var(--handle-x), var(--handle-y));
    display: grid; place-items: center;
  }
  .resize-handle.nw { top: 0; left: 0; }
  .resize-handle.ne { top: 0; left: 100%; }
  .resize-handle.sw { top: 100%; left: 0; }
  .resize-handle.se { top: 100%; left: 100%; }
  details { border-top: var(--nx-stroke-armature) solid var(--nx-color-muted); }
  summary { box-sizing: border-box; min-height: var(--nx-touch-min); padding: var(--nx-space-2); cursor: pointer; }
  summary:focus-visible, a:focus-visible, button:focus-visible { outline: 2px solid var(--nx-color-focus); outline-offset: 2px; }
  .group-content { display: grid; gap: var(--nx-space-2); padding: 0 var(--nx-space-2) var(--nx-space-2); }
  .group-content select { width: 100%; min-width: 0; }
  .actions, .options { display: flex; flex-wrap: wrap; gap: var(--nx-space-1); }
  .chips { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .clip-chips button { display: flex; align-items: center; justify-content: center; gap: var(--nx-space-1); }
  .clip-chips svg { flex: 0 0 auto; }
  button, select, .study-links a {
    box-sizing: border-box;
    min-height: var(--nx-touch-min); min-width: var(--nx-touch-min); max-width: 100%;
    padding: var(--nx-space-1) var(--nx-space-2);
    border: var(--nx-stroke-armature) solid var(--nx-color-muted);
    border-radius: var(--nx-radius-chrome);
    background: var(--nx-color-canvas); color: var(--nx-color-muted);
    font: inherit; font-size: var(--nx-text-sm); overflow-wrap: anywhere;
  }
  .study-links a { display: inline-flex; align-items: center; color: var(--nx-color-muted); background: transparent; border-color: transparent; text-decoration: underline; }
  button:not(:disabled) { cursor: pointer; color: var(--nx-color-ink); }
  button[aria-pressed="true"] { background: var(--nx-color-ink); color: var(--nx-color-canvas); border-color: var(--nx-color-ink); }
  button:disabled, select:disabled { cursor: not-allowed; opacity: 1; }
  button.resize-handle:not(:disabled) { padding: 0; border: 0; background: transparent; }
  button.resize-handle::after {
    content: ""; position: absolute; left: 50%; top: 50%;
    transform: translate(-50%, -50%); width: 12px; height: 12px;
    background: var(--nx-color-paper); border: 2px solid var(--nx-color-ink);
    box-sizing: border-box;
  }
  button.resize-handle.nw:not(:disabled), button.resize-handle.se:not(:disabled) { cursor: nwse-resize; }
  button.resize-handle.ne:not(:disabled), button.resize-handle.sw:not(:disabled) { cursor: nesw-resize; }
  button.resize-handle:focus-visible { z-index: 2; }
  /* When a frame is narrow or short, shift hit targets outward without
     moving the visible corner markers or reducing the 44px targets. */
  @container (width < 44px) {
    .resize-handle.nw, .resize-handle.sw { --handle-x: calc(-100% + 6px); }
    .resize-handle.ne, .resize-handle.se { --handle-x: -6px; }
    button.resize-handle.nw::after, button.resize-handle.sw::after { left: calc(100% - 6px); }
    button.resize-handle.ne::after, button.resize-handle.se::after { left: 6px; }
  }
  @container (height < 44px) {
    .resize-handle.nw, .resize-handle.ne { --handle-y: calc(-100% + 6px); }
    .resize-handle.sw, .resize-handle.se { --handle-y: -6px; }
    button.resize-handle.nw::after, button.resize-handle.ne::after { top: calc(100% - 6px); }
    button.resize-handle.sw::after, button.resize-handle.se::after { top: 6px; }
  }
  @media print {
    button.resize-handle { display: none; }
  }
  .compare { touch-action: none; user-select: none; }
  .range-preview { display: grid; width: 100%; }
  .range-preview input { min-height: var(--nx-touch-min); width: 100%; margin: 0; accent-color: var(--nx-color-ink); }
  .print { margin-inline-start: auto; border-color: var(--nx-color-ink); }
  .print-settings { border: 0; }
  .print-settings[open] { flex-basis: 100%; }
  /* Only the sidebar scrolls on sufficiently large desktop viewports. */
  @media (min-width: 52rem) and (min-height: 35rem) {
    .editor-study { height: 100%; grid-template-rows: auto minmax(0, 1fr); }
    .workspace {
      grid-template-columns: minmax(15rem, 1fr) minmax(0, 3fr);
      grid-template-rows: minmax(0, 1fr) auto;
      grid-template-areas: "controls preview" "controls output";
    }
    .controls { grid-area: controls; overflow-y: auto; scrollbar-gutter: stable; }
    .preview { grid-area: preview; }
    .output { grid-area: output; }
    .editor-study__stage { min-height: 0; padding: max(var(--nx-space-2), var(--nx-touch-min)); }
  }
</style>
