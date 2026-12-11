<script>
  import {
    buildCsvDocument,
    buildExportSvg,
    buildHtmlDocument,
    buildRecipeUrl,
    defaultState,
    deriveRenderPlan,
    downloadFile,
    renderSvg,
    surfaceFromPreset,
  } from "@mondrian/matrix";
  import { onMount } from "svelte";
  import { FORMATS, readFormat, formatFrame, formatSearch, liquidFillSvg } from "./formats.js";

  // Matrix renders the measured work; changing format only stretches its preview.
  let { work, galleryHref, galleryIndexHref } = $props();
  let formatId = $state("original");
  let studyHref = $state("");
  // The preview and URL use the same frame whenever the selected format changes.
  let selection = $derived(formatFrame(work, formatId));
  let plan = $derived(deriveRenderPlan(work));
  let svg = $derived(liquidFillSvg(renderSvg(plan)));
  // Download the same liquid-fill SVG the stage shows, with export styles inlined.
  let exportSvg = $derived(
    liquidFillSvg(
      buildExportSvg(plan, {
        sourceCredit: `${work.title} (${work.year})`,
        variationId: "original",
        recipe: "",
        appVersion: "0.0.0",
      }),
    ),
  );

  function syncStudyLink(search) {
    const link = new URL(galleryHref, window.location.href);
    link.search = search;
    studyHref = link.href;
  }

  function chooseFormat(id) {
    formatId = id;
    const url = new URL(window.location.href);
    url.search = formatSearch(url.search, selection);
    // Keep the shareable URL current without adding a Back-button step per click.
    window.history.replaceState(window.history.state, "", url);
    syncStudyLink(url.search);
  }

  onMount(() => {
    // Browser URL is authoritative for the statically generated Create route.
    function restoreFormat() {
      formatId = readFormat(window.location.search);
      syncStudyLink(window.location.search);
    }
    restoreFormat();
    window.addEventListener("popstate", restoreFormat);
    return () => window.removeEventListener("popstate", restoreFormat);
  });

  // Format has its own controls below; the other groups are still placeholders.
  const groups = [
    { title: "Surface", options: ["Sticker 50 × 50 mm", "Sticker 70 × 70 mm", "Sticker 100 × 70 mm", "A6", "A5", "A4", "Landscape", "Digital square", "Digital 4:5", "Digital 16:9", "Digital 9:16", "Custom surface"] },
    { title: "Format" },
    { title: "Variations", options: ["Original", "Mirror horizontal", "Mirror vertical", "Rotate 180°", "Invert contrast"] },
    { title: "Colour and lines", options: ["Hue", "Invert palette", "Line weight"] },
    { title: "Plane clip lab", options: ["Rectangle", "Circle", "Triangle"] },
  ];

  function downloadSvg() {
    downloadFile(exportSvg, `${work.id}-study.svg`, "image/svg+xml;charset=utf-8");
  }

  function downloadHtml() {
    const html = buildHtmlDocument({
      svgMarkup: exportSvg,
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
    const svgBlob = new Blob([exportSvg], { type: "image/svg+xml" });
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

  /** U7-T3: open the compact recipe URL — never SVG or work JSON. */
  function openRecipeQr() {
    const surface = surfaceFromPreset("sticker-50");
    const base = defaultState(work, surface);
    const recipe = {
      surface,
      compositionState: {
        ...base,
        formatId: selection.formatId,
        frame: selection.frame,
      },
    };
    window.open(buildRecipeUrl({ recipe }), "_blank", "noopener,noreferrer");
  }
</script>

<section class="editor-study" aria-labelledby="editor-title">
  <header class="editor-study__header">
    <div class="editor-title-block">
      <h1 id="editor-title">Create your composition</h1>
      <p>{work.title} · {work.year}</p>
      <p class="notice">Format controls available · SVG, HTML, CSV and PNG download.</p>
    </div>
    <div class="preview-heading">
      <!-- History controls remain disabled until their behavior is implemented. -->
      <div class="actions">
        {#each ["Undo", "Reset", "Hold to compare"] as action}
          <button type="button" disabled>{action}</button>
        {/each}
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
      <!-- CSS fits the selected aspect ratio inside the available stage. -->
      <div class="editor-study__stage">
        <div class="editor-study__painting" style:--work-ratio={selection.aspect}>
          {@html svg}
        </div>
      </div>
    </section>
    <aside class="controls" aria-labelledby="controls-title">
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
      {#each groups as group, i}
        <details>
          <summary>0{i + 2} / {group.title}</summary>
          <div class="group-content">
            {#if group.title === "Format"}
              <div class="options chips" role="group" aria-label="Composition format">
                {#each FORMATS as format}
                  <button type="button" aria-pressed={formatId === format.id} onclick={() => chooseFormat(format.id)}>{format.label}</button>
                {/each}
                <button type="button" disabled>Custom</button>
              </div>
              <p class="notice" aria-live="polite">Selected: {FORMATS.find((format) => format.id === formatId)?.label}</p>
            {:else if group.title === "Surface"}
              <div class="options">
                {#each group.options as option}
                  <button type="button" disabled>{option}</button>
                {/each}
              </div>
            {:else}
              <div class="options" class:chips={group.title === "Variations"}>
                {#each group.options as option}
                  {#if option === "Hue" || option === "Line weight"}
                    <label class="range-preview">{option}<input type="range" disabled /></label>
                  {:else}
                    <button type="button" disabled>{option}</button>
                  {/if}
                {/each}
              </div>
            {/if}
          </div>
        </details>
      {/each}
    </aside>
    <!-- Reserve space for sharing, export and print; Seat 7 owns output integration. -->
    <section class="output" aria-labelledby="output-title">
      <h2 id="output-title" class="visually-hidden">Your personal version</h2>
      <button type="button" disabled>Copy link</button>
      <button type="button" onclick={openRecipeQr}>QR code</button>
      <div class="actions" aria-label="Export study">
        <button type="button" onclick={downloadSvg}>SVG</button>
        <button type="button" onclick={downloadHtml}>HTML</button>
        <button type="button" onclick={downloadCsv}>CSV</button>
        <button type="button" onclick={downloadPng}>PNG</button>
      </div>
      <details class="print-settings">
        <summary>Print settings</summary>
        <div class="group-content options">
          <button type="button" disabled>Crop marks</button>
          <button type="button" disabled>Calibrate print</button>
        </div>
      </details>
      <button class="print" type="button" disabled>Print</button>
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
    padding: var(--nx-space-3);
    min-height: min(40dvh, 18rem);
    background: color-mix(in srgb, var(--nx-color-ink) 5%, var(--nx-color-canvas));
    container-type: size;
  }
  .editor-study__painting {
    width: min(100%, 40rem, calc(100cqh * var(--work-ratio)));
    aspect-ratio: var(--work-ratio);
    overflow: hidden;
    outline: var(--nx-stroke-armature) solid var(--nx-color-muted);
    background: var(--white, var(--nx-color-paper));
  }
  .editor-study__painting :global(svg) { display: block; width: 100%; height: 100%; }
  details { border-top: var(--nx-stroke-armature) solid var(--nx-color-muted); }
  summary { box-sizing: border-box; min-height: var(--nx-touch-min); padding: var(--nx-space-2); cursor: pointer; }
  summary:focus-visible, a:focus-visible, button:focus-visible { outline: 2px solid var(--nx-color-focus); outline-offset: 2px; }
  .group-content { display: grid; gap: var(--nx-space-2); padding: 0 var(--nx-space-2) var(--nx-space-2); }
  .group-content select { width: 100%; min-width: 0; }
  .actions, .options { display: flex; flex-wrap: wrap; gap: var(--nx-space-1); }
  .chips { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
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
    .editor-study__stage { min-height: 0; padding: var(--nx-space-2); }
  }
</style>
