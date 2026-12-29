(() => {
  'use strict';

  const state = {
    captures: [],
    recipes: [],
    selectedId: null,
    viewMode: 'primary', // 'primary' | 'secondary' | 'developed' | 'bokeh'
    developedDataUrl: null,
    developedStats: null,
    filters: {
      lens: 'all',
      format: 'all',
      style: 'all',
      recipe: 'all',
      q: '',
    },
    adjustments: defaultAdjustments(),
    selectedRecipeId: 'sensor_dng_neutral',
    pairPollTimer: null,
    developDebounce: null,
    sse: null,
    depthCaptureId: null,
    depthExampleCaptureId: null,
    depthRequest: null,
    bokehUrl: null,
    analysisByCapture: new Map(),
    analysisLoadingId: null,
    analysisError: null,
  };

  function defaultAdjustments() {
    return {
      exposureEv: 0,
      contrast: 0,
      highlights: 0,
      shadows: 0,
      whites: 0,
      blacks: 0,
      filmicCurve: 0,
      tempShift: 0,
      tintShift: 0,
      vibrance: 0,
      saturation: 0,
      colorChrome: 0,
      monochrome: false,
      bwFilter: 'none',
      splitShadowHue: 220,
      splitShadowStrength: 0,
      splitHighlightHue: 42,
      splitHighlightStrength: 0,
      clarity: 0,
      grainAmount: 0,
      grainSize: 1.0,
      grainRoughness: 0.5,
      halation: 0,
      bloom: 0,
      vignette: 0,
      fadeBlacks: 0,
      chromaticAberration: 0,
    };
  }

  const $ = (id) => document.getElementById(id);

  function showToast(msg) {
    const box = $('toastContainer');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 3400);
  }

  async function apiFetch(path, opts = {}) {
    const res = await fetch(path, {
      headers: {
        'Content-Type': 'application/json',
        ...(opts.headers || {}),
      },
      ...opts,
    });
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = { raw: text };
    }
    if (!res.ok) {
      throw new Error((json && (json.message || json.error)) || `HTTP ${res.status}`);
    }
    return json;
  }

  function formatShutter(sec) {
    if (!sec || sec <= 0) return '—';
    if (sec >= 1) return `${sec.toFixed(1)}s`;
    const denom = Math.round(1 / sec);
    return `1/${denom}s`;
  }

  function formatBytes(bytes) {
    if (!bytes) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function loadManifest() {
    try {
      const m = await apiFetch('/.well-known/suite-service.json');
      $('serverMeta').textContent = `${m.displayName} v${m.version} · ${m.capabilities.length} capacidades · ${m.license}`;
    } catch {
      // ignore
    }
  }

  async function loadRecipes() {
    const data = await apiFetch('/v1/recipes');
    state.recipes = data.recipes || [];
    renderRecipeSelectors();
  }

  function renderRecipeSelectors() {
    const filterContainer = $('recipeFilters');
    filterContainer.innerHTML = '';

    const allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.className = `filter-btn ${state.filters.recipe === 'all' ? 'active' : ''}`;
    allBtn.dataset.recipe = 'all';
    allBtn.textContent = 'Todas as receitas';
    filterContainer.appendChild(allBtn);

    const select = $('recipeSelect');
    const prevValue = select.value || state.selectedRecipeId;
    select.innerHTML = '';

    state.recipes.forEach((recipe) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `filter-btn ${state.filters.recipe === recipe.id ? 'active' : ''}`;
      btn.dataset.recipe = recipe.id;
      btn.innerHTML = `<span>${escapeHtml(recipe.name)}</span><span class="tabular text-muted">${escapeHtml(recipe.shortCode)}</span>`;
      filterContainer.appendChild(btn);

      const opt = document.createElement('option');
      opt.value = recipe.id;
      opt.textContent = `${recipe.shortCode} · ${recipe.name}${recipe.isBuiltIn ? '' : ' ★'}`;
      select.appendChild(opt);
    });

    if ([...select.options].some((o) => o.value === prevValue)) {
      select.value = prevValue;
    }
    updateRecipeDescription();
  }

  function updateRecipeDescription() {
    const r = state.recipes.find((item) => item.id === $('recipeSelect').value);
    $('recipeDescription').textContent = r
      ? `${r.inspiredBy} — ${r.description}`
      : '';
  }

  async function loadCaptures() {
    const params = new URLSearchParams();
    if (state.filters.lens !== 'all') {
      if (state.filters.lens === 'dual') {
        params.set('dual', '1');
      } else {
        params.set('lens', state.filters.lens);
      }
    }
    if (state.filters.format !== 'all') params.set('format', state.filters.format);
    if (state.filters.style !== 'all') params.set('style', state.filters.style);
    if (state.filters.recipe !== 'all') params.set('recipe', state.filters.recipe);
    if (state.filters.q.trim()) params.set('q', state.filters.q.trim());

    const qs = params.toString();
    const data = await apiFetch(`/v1/captures${qs ? `?${qs}` : ''}`);
    state.captures = data.captures || [];
    state.depthExampleCaptureId = data.depthExampleCaptureId || null;
    $('captureCountBadge').textContent = `${state.captures.length} capturas`;
    renderContactSheet();

    if (state.selectedId && !state.captures.some((c) => c.id === state.selectedId)) {
      state.selectedId = state.captures.length ? state.captures[0].id : null;
    } else if (!state.selectedId && state.captures.length) {
      state.selectedId = state.captures[0].id;
    }
    renderInspector();
  }

  function renderContactSheet() {
    const grid = $('contactGrid');
    const empty = $('emptyState');
    grid.innerHTML = '';

    if (!state.captures.length) {
      empty.classList.remove('hidden');
      return;
    }
    empty.classList.add('hidden');

    state.captures.forEach((cap) => {
      const card = document.createElement('article');
      card.className = `capture-card ${cap.id === state.selectedId ? 'selected' : ''}`;
      card.setAttribute('role', 'listitem');
      const recipe = state.recipes.find((r) => r.id === (cap.recipeId || cap.lutId));

      card.innerHTML = `
        <div class="card-thumb-wrap">
          <img class="card-thumb" src="/v1/captures/${encodeURIComponent(cap.id)}/image" alt="${escapeHtml(cap.missionTitle || cap.locationTag || cap.id)}" loading="lazy" />
          <div class="card-badges">
            <span class="badge tabular">${cap.equiv35mm}mm</span>
            ${cap.hasRaw ? '<span class="badge badge-raw">RAW DNG</span>' : ''}
            ${cap.hasSecondary ? '<span class="badge badge-dual">DUAL</span>' : ''}
            ${recipe ? `<span class="badge badge-recipe">${escapeHtml(recipe.shortCode)}</span>` : ''}
          </div>
        </div>
        <div class="card-body">
          <div class="card-title">${escapeHtml(cap.missionTitle || cap.locationTag || cap.id)}</div>
          <div class="card-location">${escapeHtml(cap.locationTag || cap.deviceName)}</div>
          <div class="card-exif tabular">
            <span>f/${Number(cap.aperture).toFixed(1)} · ${formatShutter(cap.shutterSpeedSec)} · ISO ${cap.iso}</span>
            <span class="text-amber">${cap.critiqueScore}/100</span>
          </div>
        </div>
      `;

      card.addEventListener('click', () => selectCapture(cap.id));
      grid.appendChild(card);
    });
  }

  function selectCapture(id) {
    state.selectedId = id;
    state.viewMode = 'primary';
    state.developedDataUrl = null;
    state.developedStats = null;

    const cap = state.captures.find((c) => c.id === id);
    if (cap) {
      const targetRecipe = cap.recipeId || cap.lutId || 'sensor_dng_neutral';
      const found = state.recipes.find((r) => r.id === targetRecipe);
      if (found) {
        state.selectedRecipeId = found.id;
        $('recipeSelect').value = found.id;
        applyAdjustmentsToUI(found.adjustments);
      } else {
        state.selectedRecipeId = 'sensor_dng_neutral';
        $('recipeSelect').value = 'sensor_dng_neutral';
        applyAdjustmentsToUI(defaultAdjustments());
      }
      updateRecipeDescription();
    }

    renderContactSheet();
    renderInspector();
  }

  function applyAdjustmentsToUI(adj) {
    state.adjustments = { ...defaultAdjustments(), ...(adj || {}) };
    $('slExposure').value = state.adjustments.exposureEv ?? 0;
    $('slHighlights').value = state.adjustments.highlights ?? 0;
    $('slShadows').value = state.adjustments.shadows ?? 0;
    $('slClarity').value = state.adjustments.clarity ?? 0;
    $('slHalation').value = state.adjustments.halation ?? 0;
    $('slGrain').value = state.adjustments.grainAmount ?? 0;
    $('slSaturation').value = state.adjustments.saturation ?? 0;
    $('chkMonochrome').checked = Boolean(state.adjustments.monochrome);
    $('bwFilterSelect').value = state.adjustments.bwFilter || 'none';
    syncSliderOutputs();
  }

  function syncSliderOutputs() {
    $('valExposure').textContent = `${Number($('slExposure').value) >= 0 ? '+' : ''}${Number($('slExposure').value).toFixed(1)}`;
    $('valHighlights').textContent = Number($('slHighlights').value).toFixed(2);
    $('valShadows').textContent = Number($('slShadows').value).toFixed(2);
    $('valClarity').textContent = Number($('slClarity').value).toFixed(2);
    $('valHalation').textContent = Number($('slHalation').value).toFixed(2);
    $('valGrain').textContent = Number($('slGrain').value).toFixed(2);
    $('valSaturation').textContent = Number($('slSaturation').value).toFixed(2);
  }

  function readAdjustmentsFromUI() {
    state.adjustments = {
      ...state.adjustments,
      exposureEv: parseFloat($('slExposure').value),
      highlights: parseFloat($('slHighlights').value),
      shadows: parseFloat($('slShadows').value),
      clarity: parseFloat($('slClarity').value),
      halation: parseFloat($('slHalation').value),
      grainAmount: parseFloat($('slGrain').value),
      saturation: parseFloat($('slSaturation').value),
      monochrome: $('chkMonochrome').checked,
      bwFilter: $('bwFilterSelect').value,
    };
    return state.adjustments;
  }

  function renderInspector() {
    const cap = state.captures.find((c) => c.id === state.selectedId);
    if (state.depthCaptureId !== (cap?.id ?? null)) {
      state.depthCaptureId = cap?.id ?? null;
      $('depthFile').value = '';
      clearBokeh();
    }
    if (!cap) {
      $('inspectorEmpty').classList.remove('hidden');
      $('inspectorContent').classList.add('hidden');
      return;
    }
    $('inspectorEmpty').classList.add('hidden');
    $('inspectorContent').classList.remove('hidden');

    $('secondaryBtn').disabled = !cap.hasSecondary;
    $('developedBtn').disabled = !state.developedDataUrl;
    $('bokehBtn').disabled = !state.bokehUrl;
    $('exampleBokehBtn').classList.toggle('hidden', cap.id !== state.depthExampleCaptureId);
    document.querySelectorAll('#cameraToggle .seg-btn').forEach((btn) => {
      const active = btn.dataset.view === state.viewMode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    const img = $('previewImage');
    if (state.viewMode === 'secondary' && cap.hasSecondary) {
      img.src = `/v1/captures/${encodeURIComponent(cap.id)}/secondary`;
    } else if (state.viewMode === 'developed' && state.developedDataUrl) {
      img.src = state.developedDataUrl;
    } else if (state.viewMode === 'bokeh' && state.bokehUrl) {
      img.src = state.bokehUrl;
    } else {
      img.src = `/v1/captures/${encodeURIComponent(cap.id)}/image`;
    }

    $('previewTags').innerHTML = [
      `<span class="badge tabular">${cap.equiv35mm}mm · f/${Number(cap.aperture).toFixed(1)}</span>`,
      cap.hasRaw ? '<span class="badge badge-raw">DNG 12/16-BIT</span>' : '',
      state.viewMode === 'developed' ? '<span class="badge badge-recipe">RUST DEVELOPED</span>' : '',
    ].join('');

    $('inspectTitle').textContent = cap.missionTitle || cap.locationTag || cap.id;
    $('inspectSubtitle').textContent = `${cap.locationTag || 'Sem local'} · ${cap.deviceName}`;
    $('inspectScore').textContent = `${cap.critiqueScore}/100`;
    $('inspectFormat').textContent = `${(cap.format || 'jpeg').toUpperCase()} · ${formatBytes(cap.fileSizeBytes)}`;

    if (state.developedStats) {
      $('developLatencyBadge').textContent = `Rust · ${state.developedStats.processingMs.toFixed(1)} ms`;
      $('histStats').textContent = `Clip ${state.developedStats.clippedHighlightsPct.toFixed(1)}% · Crush ${state.developedStats.crushedShadowsPct.toFixed(1)}%`;
      renderRgbHistogram(
        state.developedStats.lumaHistogram,
        state.developedStats.redHistogram,
        state.developedStats.greenHistogram,
        state.developedStats.blueHistogram
      );
    } else {
      $('developLatencyBadge').textContent = 'Rust · pronto';
      $('histStats').textContent = 'Luma original';
      renderRgbHistogram(cap.histogram || [], null, null, null);
    }

    const dngInfo = cap.dngMetadata
      ? `${cap.dngMetadata.endianness} · ${cap.dngMetadata.ifdCount} IFDs${cap.dngMetadata.hasDngVersion ? ' · DNG 1.4' : ''}`
      : cap.hasRaw
        ? 'TIFF/DNG válido'
        : 'Somente JPEG';

    const exifItems = [
      ['Lente', `${cap.lensId} (${cap.equiv35mm}mm)`],
      ['Abertura', `f/${Number(cap.aperture).toFixed(1)}`],
      ['Obturador', formatShutter(cap.shutterSpeedSec)],
      ['ISO', `${cap.iso}`],
      ['Balanço WB', `${cap.whiteBalanceKelvin}K`],
      ['Foco MF/AF', cap.focusDistanceMeters >= 50 ? '∞ Hiperfocal' : `${Number(cap.focusDistanceMeters).toFixed(1)}m`],
      ['Comp. EV', `${Number(cap.evCompensation) >= 0 ? '+' : ''}${Number(cap.evCompensation).toFixed(1)} EV`],
      ['Resolução', `${cap.width}×${cap.height}`],
      ['Cabeçalho DNG', dngInfo],
      ['Ponte Status', cap.googlePhotosStatus || 'pending'],
    ];

    $('exifGrid').innerHTML = exifItems
      .map(([k, v]) => `<div class="exif-item"><div class="exif-k">${escapeHtml(k)}</div><div class="exif-v">${escapeHtml(v)}</div></div>`)
      .join('');

    renderRichMetadata(cap);

    const swatchRow = $('swatchRow');
    swatchRow.innerHTML = '';
    (cap.dominantColors || []).forEach((hex) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'swatch';
      el.style.background = hex;
      el.title = `Copiar ${hex}`;
      el.addEventListener('click', () => {
        navigator.clipboard?.writeText(hex);
        showToast(`Cor ${hex} copiada`);
      });
      swatchRow.appendChild(el);
    });

    $('critiqueText').textContent = cap.critiqueSummary || 'Sem notas de crítica.';

    $('downloadPrimaryBtn').href = `/v1/captures/${encodeURIComponent(cap.id)}/image`;
    $('downloadPrimaryBtn').setAttribute('download', `${cap.id}`);

    const rawBtn = $('downloadRawBtn');
    if (cap.hasRaw) {
      rawBtn.href = `/v1/captures/${encodeURIComponent(cap.id)}/raw`;
      rawBtn.setAttribute('download', `${cap.id}.dng`);
      rawBtn.classList.remove('disabled');
    } else {
      rawBtn.removeAttribute('href');
      rawBtn.classList.add('disabled');
    }

    const xmpBtn = $('downloadXmpBtn');
    xmpBtn.href = `/v1/captures/${encodeURIComponent(cap.id)}/xmp`;
    xmpBtn.setAttribute('download', `${cap.id}.xmp`);

    renderAnalysisPanel(cap);
  }

  function renderKv(containerId, pairs) {
    const el = $(containerId);
    if (!el) return;
    el.innerHTML = pairs
      .map(
        ([k, v, span2]) =>
          `<div class="meta-kv ${span2 ? 'span-2' : ''}"><div class="meta-kv-k">${escapeHtml(k)}</div><div class="meta-kv-v">${escapeHtml(v)}</div></div>`
      )
      .join('');
  }

  function renderRichMetadata(cap) {
    const acc = $('richMetaAccordions');
    const m = cap.metadata;
    if (!m) {
      acc.classList.add('hidden');
      return;
    }
    acc.classList.remove('hidden');

    renderKv('metaCameraGrid', [
      ['Câmera', `${m.cameraMake} ${m.cameraModel}`, true],
      ['Lente Física', m.lensModel, true],
      ['Sensor', m.sensorSize],
      ['Resolução', `${Number(m.megapixels).toFixed(1)} MP`],
      ['Profundidade', m.bitDepth],
      ['Espaço de Cor', m.colorSpace],
      ['OIS Estabilizador', m.oisActive ? 'Ativo' : 'Inativo'],
      ['Camera2 API', m.hardwareLevel],
    ]);

    renderKv('metaOpticsGrid', [
      ['Focal Real / 35mm', `${Number(m.physicalFocalMm).toFixed(1)}mm (${cap.equiv35mm}mm)`],
      ['Luminância EV100', `${Number(m.ev100).toFixed(1)} EV`],
      ['Fotometria', m.meteringMode],
      ['Modo de Foco', m.focusMode],
      ['Faixa de Nitidez (DoF)', `${Number(m.dofNearMeters).toFixed(1)}m → ${m.dofFarMeters}`],
      ['Hiperfocal', `${Number(m.hyperfocalMeters).toFixed(1)}m`],
      ['Bracketing', m.bracketingMode],
      ['Delta Dual-Cam', m.dualSyncDeltaMs != null ? `${m.dualSyncDeltaMs} ms` : 'Single-Cam'],
    ]);

    renderKv('metaLocationGrid', [
      ['Spot', m.spotName, true],
      ['Bairro / Cidade', `${m.neighborhood} · ${m.city}/${m.state}`, true],
      ['Coordenadas GPS', `${Number(m.latitude).toFixed(5)}, ${Number(m.longitude).toFixed(5)}`, true],
      ['Altitude', `${Math.round(m.altitudeMeters)} m`],
      ['Bússola', `${Math.round(m.compassHeadingDeg)}° ${m.compassCardinal}`],
      ['Inclinação / Nível', `Pitch ${Number(m.pitchDeg).toFixed(1)}° · Roll ${Number(m.rollDeg).toFixed(1)}°`, true],
      ['Contexto', m.transportContext],
      ['Fase Solar', `${m.solarPhase} (${Number(m.solarElevationDeg).toFixed(1)}°)`],
      ['Atmosfera / Clima', m.weatherAtmosphere, true],
    ]);

    renderKv('metaIptcGrid', [
      ['Harmonia Cromática', m.colorHarmony, true],
      ['Range Dinâmico', `${Number(m.dynamicRangeStops).toFixed(1)} stops`],
      ['Nitidez Foco', `${m.focusSharpnessScore}/100`],
      ['Clipping / Crush', `${Number(m.clippedHighlightsPct).toFixed(1)}% / ${Number(m.crushedShadowsPct).toFixed(1)}%`, true],
    ]);

    const kwEl = $('metaKeywords');
    kwEl.innerHTML = (m.keywords || [])
      .map((kw) => `<span class="kw-chip">#${escapeHtml(kw)}</span>`)
      .join('');
    $('metaFieldNotes').textContent = m.fieldNotes || '';
  }

  function buildHistogramPath(bins, w, h) {
    if (!bins || !bins.length) return '';
    const max = Math.max(1, ...bins);
    const step = w / Math.max(1, bins.length - 1);
    let d = `M 0 ${h}`;
    bins.forEach((v, idx) => {
      const x = (idx * step).toFixed(1);
      const y = (h - (v / max) * (h - 6)).toFixed(1);
      d += ` L ${x} ${y}`;
    });
    d += ` L ${w} ${h} Z`;
    return d;
  }

  function renderRgbHistogram(luma, red, green, blue) {
    const w = 360;
    const h = 76;
    const layers = [];
    if (red && green && blue) {
      layers.push(`<path d="${buildHistogramPath(red, w, h)}" fill="rgba(229,72,77,0.34)" stroke="#E5484D" stroke-width="1"/>`);
      layers.push(`<path d="${buildHistogramPath(green, w, h)}" fill="rgba(34,197,94,0.28)" stroke="#22C55E" stroke-width="1"/>`);
      layers.push(`<path d="${buildHistogramPath(blue, w, h)}" fill="rgba(56,189,248,0.32)" stroke="#38BDF8" stroke-width="1"/>`);
    }
    if (luma && luma.length) {
      layers.push(`<path d="${buildHistogramPath(luma, w, h)}" fill="rgba(244,245,247,0.18)" stroke="#F5A623" stroke-width="1.3"/>`);
    }
    $('histogramBox').innerHTML = `
      <svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
        <line x1="${w * 0.25}" y1="0" x2="${w * 0.25}" y2="${h}" stroke="rgba(255,255,255,0.06)" />
        <line x1="${w * 0.5}" y1="0" x2="${w * 0.5}" y2="${h}" stroke="rgba(255,255,255,0.08)" />
        <line x1="${w * 0.75}" y1="0" x2="${w * 0.75}" y2="${h}" stroke="rgba(255,255,255,0.06)" />
        ${layers.join('')}
      </svg>
    `;
  }

  async function runRawDevelop() {
    const cap = state.captures.find((c) => c.id === state.selectedId);
    if (!cap) return;

    const btn = $('runDevelopBtn');
    btn.disabled = true;
    $('rustBadge').textContent = 'Motor RAW Rust · Processando…';

    try {
      const adj = readAdjustmentsFromUI();
      const res = await apiFetch('/v1/raw/develop', {
        method: 'POST',
        body: JSON.stringify({
          captureId: cap.id,
          recipeId: $('recipeSelect').value,
          adjustments: adj,
          width: 640,
          height: 426,
        }),
      });
      state.developedDataUrl = `data:${res.contentType};base64,${res.previewBase64}`;
      state.developedStats = res.stats;
      state.viewMode = 'developed';
      $('rustBadge').textContent = `Motor RAW Rust · ${res.stats.processingMs.toFixed(1)} ms`;
      renderInspector();
    } catch (err) {
      showToast(`Erro no Motor RAW: ${err.message}`);
      $('rustBadge').textContent = 'Motor RAW Rust · Erro';
    } finally {
      btn.disabled = false;
    }
  }

  function scheduleDevelop() {
    clearTimeout(state.developDebounce);
    state.developDebounce = setTimeout(runRawDevelop, 140);
  }

  function clearBokeh() {
    state.depthRequest?.abort();
    state.depthRequest = null;
    if (state.bokehUrl) URL.revokeObjectURL(state.bokehUrl);
    state.bokehUrl = null;
    if (state.viewMode === 'bokeh') state.viewMode = 'primary';
    const file = $('depthFile').files[0];
    $('runBokehBtn').disabled = !file;
    $('depthFileName').textContent = file?.name || 'Nenhum mapa selecionado';
    $('exampleBokehBtn').disabled = false;
    $('saveBokehBtn').removeAttribute('href');
    $('saveBokehBtn').classList.add('hidden');
    $('depthStatus').textContent = '';
  }

  async function runBokeh(example = false) {
    const captureId = state.depthCaptureId;
    const file = $('depthFile').files[0];
    if (!captureId || (!example && !file) || state.depthRequest) return;
    if (file?.size > 16 * 1024 * 1024 && !example) {
      $('depthStatus').textContent = 'O mapa precisa ter até 16 MiB.';
      return;
    }

    const request = new AbortController();
    state.depthRequest = request;
    $('runBokehBtn').disabled = true;
    $('exampleBokehBtn').disabled = true;
    $('depthStatus').textContent = 'Calculando o desfoque…';
    const query = new URLSearchParams({
      focus: Number($('depthFocus').value) / 100,
      focusBand: Number($('depthBand').value) / 100,
      radius: $('depthRadius').value,
      nearIsWhite: !example && $('depthNearWhite').checked,
    });
    try {
      const capturePath = `/v1/captures/${encodeURIComponent(captureId)}`;
      let map = file;
      if (example) {
        const response = await fetch(`${capturePath}/depth-example`, { signal: request.signal });
        if (!response.ok) throw new Error('Mapa de exemplo indisponível para esta captura.');
        map = await response.blob();
      }
      const response = await fetch(`${capturePath}/bokeh?${query}`, {
        method: 'POST',
        headers: { 'Content-Type': 'image/png' },
        body: map,
        signal: request.signal,
      });
      if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.message || `Falha no render (HTTP ${response.status}).`);
      }
      if (response.headers.get('Content-Type') !== 'image/png') {
        throw new Error('O Companion retornou um formato inesperado.');
      }
      const png = await response.blob();
      if (state.depthRequest !== request || state.selectedId !== captureId) return;

      if (state.bokehUrl) URL.revokeObjectURL(state.bokehUrl);
      state.bokehUrl = URL.createObjectURL(png);
      state.viewMode = 'bokeh';
      $('saveBokehBtn').href = state.bokehUrl;
      $('saveBokehBtn').download = `obtura-${captureId}-desfoque.png`;
      $('saveBokehBtn').classList.remove('hidden');
      $('depthStatus').textContent = example
        ? 'PNG pronto com estimativa Depth Anything V2 Small. Compare com Primária.'
        : 'PNG pronto. Compare com Primária.';
      renderInspector();
    } catch (error) {
      if (state.depthRequest === request) $('depthStatus').textContent = error.message;
    } finally {
      if (state.depthRequest === request) {
        state.depthRequest = null;
        $('runBokehBtn').disabled = !$('depthFile').files.length;
        $('exampleBokehBtn').disabled = false;
      }
    }
  }

  /* Instant Photographic Analysis */
  function clampValue(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function castLabel(cast) {
    const labels = {
      neutral: 'Neutro',
      warm: 'Quente',
      cool: 'Frio',
      green: 'Verde',
      magenta: 'Magenta',
    };
    return labels[cast] || '—';
  }

  function formatSuggestedAdjustments(adj) {
    if (!adj) return 'Sem ajustes sugeridos.';
    const parts = [];
    const ev = Number(adj.exposureEv || 0);
    parts.push(`EV ${ev > 0 ? '+' : ''}${ev.toFixed(1)}`);
    const fields = [
      ['highlights', 'Altas', true],
      ['shadows', 'Sombras', true],
      ['contrast', 'Contraste', true],
      ['tempShift', 'Temp', true],
      ['tintShift', 'Tint', true],
      ['saturation', 'Sat', true],
      ['clarity', 'Claridade', true],
      ['grainAmount', 'Grão', false],
      ['halation', 'Halation', false],
      ['vignette', 'Vinheta', true],
    ];
    fields.forEach(([key, label, signed]) => {
      const value = Number(adj[key] || 0);
      if (!value) return;
      parts.push(`${label} ${signed && value > 0 ? '+' : ''}${Math.round(value)}`);
    });
    if (parts.length === 1 && ev === 0) {
      return 'Sem ajustes corretivos — a imagem já está equilibrada.';
    }
    return parts.join(' · ');
  }

  function suggestedToEngineAdjustments(adj) {
    const pct = (value) => clampValue(Number(value || 0) / 100, -1, 1);
    return {
      exposureEv: clampValue(Number(adj.exposureEv || 0), -2.5, 2.5),
      highlights: pct(adj.highlights),
      shadows: pct(adj.shadows),
      contrast: clampValue(pct(adj.contrast), -0.95, 1.5),
      tempShift: pct(adj.tempShift),
      tintShift: pct(adj.tintShift),
      saturation: pct(adj.saturation),
      clarity: clampValue(pct(adj.clarity), -0.8, 1),
      grainAmount: clampValue(Number(adj.grainAmount || 0) / 100, 0, 1),
      halation: clampValue(Number(adj.halation || 0) / 100, 0, 1),
      vignette: pct(adj.vignette),
    };
  }

  function buildAnalysisHtml(report) {
    const s = report.imageStats || {};
    const score = Number(report.score || 0);
    const scoreClass = score >= 85 ? 'score-high' : score >= 65 ? 'score-mid' : 'score-low';
    const statItems = [
      ['Luma média', `${Number(s.meanLuma || 0).toFixed(0)}/255`],
      ['Altas luzes', `${Number(s.highlightClippingPct || 0).toFixed(1)}%`],
      ['Sombras', `${Number(s.shadowCrushingPct || 0).toFixed(1)}%`],
      ['Contraste', `${Number(s.contrast || 0).toFixed(0)}/100`],
      ['Saturação', `${Number(s.saturation || 0).toFixed(0)}/100`],
      ['Nitidez', `${Number(s.sharpness || 0).toFixed(0)}`],
      ['Ruído', `${Number(s.noise || 0).toFixed(1)}`],
      ['Balanço', castLabel(s.colorCast)],
    ];
    const renderList = (items) =>
      (items || []).map((item) => `<li>${escapeHtml(item)}</li>`).join('');
    return `
      <div class="analysis-summary">
        <div class="analysis-score ${scoreClass} tabular">${score}<span>/100</span></div>
        <div class="analysis-verdict">${escapeHtml(report.verdict || '')}</div>
      </div>
      <div class="analysis-stats-grid">
        ${statItems
          .map(
            ([label, value]) =>
              `<div class="analysis-stat"><div class="analysis-stat-k">${escapeHtml(label)}</div><div class="analysis-stat-v tabular">${escapeHtml(value)}</div></div>`
          )
          .join('')}
      </div>
      <div class="analysis-section">
        <div class="analysis-section-title">Pontos fortes</div>
        <ul class="analysis-list analysis-list-good">${renderList(report.strengths)}</ul>
      </div>
      <div class="analysis-section">
        <div class="analysis-section-title">Melhorias</div>
        <ul class="analysis-list analysis-list-improve">${renderList(report.improvements)}</ul>
      </div>
      <div class="analysis-section">
        <div class="analysis-section-title">Dicas rápidas</div>
        <ul class="analysis-list">${renderList(report.quickTips)}</ul>
      </div>
      <div class="analysis-section">
        <div class="analysis-section-title">Ajustes sugeridos</div>
        <div class="analysis-adjustments tabular">${escapeHtml(formatSuggestedAdjustments(report.suggestedAdjustments))}</div>
        <button class="btn btn-secondary btn-full mt-8" type="button" data-apply-analysis="1">Carregar ajustes sugeridos no editor</button>
      </div>
    `;
  }

  function renderAnalysisPanel(cap) {
    const btn = $('analyzeBtn');
    const status = $('analysisStatus');
    const errorEl = $('analysisError');
    const metaEl = $('analysisMeta');
    const resultEl = $('analysisResult');
    if (!btn || !cap) return;

    const loading = state.analysisLoadingId === cap.id;
    btn.disabled = loading;
    btn.setAttribute('aria-busy', loading ? 'true' : 'false');
    btn.textContent = loading ? 'Analisando…' : 'Analisar foto';

    const error =
      state.analysisError && state.analysisError.captureId === cap.id
        ? state.analysisError.message
        : null;
    if (error) {
      errorEl.textContent = error;
      errorEl.classList.remove('hidden');
    } else {
      errorEl.textContent = '';
      errorEl.classList.add('hidden');
    }

    const report = state.analysisByCapture.get(cap.id);
    if (loading) {
      status.textContent = 'Medindo histograma, nitidez e balanço de cor…';
    } else if (report) {
      status.textContent = `Análise concluída em ${Number(report.elapsedMs || 0).toFixed(1)} ms.`;
    } else {
      status.textContent = '';
    }

    if (!report) {
      metaEl.textContent = 'Rust · — ms';
      resultEl.classList.add('hidden');
      resultEl.innerHTML = '';
      return;
    }
    metaEl.textContent = `Rust · ${Number(report.elapsedMs || 0).toFixed(1)} ms`;
    resultEl.innerHTML = buildAnalysisHtml(report);
    resultEl.classList.remove('hidden');
  }

  async function runCaptureAnalysis() {
    const cap = state.captures.find((c) => c.id === state.selectedId);
    if (!cap || state.analysisLoadingId) return;
    const id = cap.id;
    state.analysisLoadingId = id;
    state.analysisError = null;
    renderAnalysisPanel(cap);
    try {
      const report = await apiFetch(`/v1/captures/${encodeURIComponent(id)}/analyze`, {
        method: 'POST',
        body: '{}',
      });
      state.analysisByCapture.set(id, report);
    } catch (err) {
      state.analysisError = {
        captureId: id,
        message: `Não foi possível analisar a foto: ${err.message}`,
      };
    } finally {
      if (state.analysisLoadingId === id) {
        state.analysisLoadingId = null;
      }
      if (state.selectedId === id) {
        const current = state.captures.find((c) => c.id === id);
        if (current) renderAnalysisPanel(current);
      }
    }
  }

  function applySuggestedAdjustments(report) {
    if (!report || !report.suggestedAdjustments) return;
    const engineAdj = suggestedToEngineAdjustments(report.suggestedAdjustments);
    applyAdjustmentsToUI({ ...state.adjustments, ...engineAdj });
    showToast('Ajustes sugeridos carregados no editor RAW');
    runRawDevelop();
  }

  async function saveCustomRecipe() {
    const name = window.prompt('Nome da nova receita de filme (ex.: Paulista Noite 800T):');
    if (!name || !name.trim()) return;
    const shortCode = name
      .trim()
      .split(/\s+/)
      .map((w) => w[0])
      .join('')
      .toUpperCase()
      .slice(0, 4) || 'CUST';

    try {
      const res = await apiFetch('/v1/recipes', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          shortCode,
          inspiredBy: 'Custom Darkroom Obtura',
          category: 'custom',
          description: 'Receita personalizada criada no Darkroom Rust.',
          bestFor: 'Uso personalizado',
          swatches: ['#090A0C', '#F5A623', '#38BDF8', '#E5484D'],
          adjustments: readAdjustmentsFromUI(),
        }),
      });
      await loadRecipes();
      if (res.recipe && res.recipe.id) {
        $('recipeSelect').value = res.recipe.id;
        updateRecipeDescription();
      }
      showToast(`Receita "${name.trim()}" salva no servidor!`);
    } catch (err) {
      showToast(`Falha ao salvar receita: ${err.message}`);
    }
  }

  /* Pairing v2 Modal */
  function openModal(id) {
    $(id).classList.remove('hidden');
  }

  function closeModal(id) {
    $(id).classList.add('hidden');
    if (id === 'pairModal' && state.pairPollTimer) {
      clearInterval(state.pairPollTimer);
      state.pairPollTimer = null;
    }
  }

  function renderQrPlaceholder(uri) {
    // Deterministic geometric matrix SVG representing the pairing URI visually
    const size = 21;
    let hash = 2166136261;
    for (let i = 0; i < uri.length; i++) {
      hash ^= uri.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const cells = [];
    const finder = (ox, oy) => {
      for (let y = 0; y < 7; y++) {
        for (let x = 0; x < 7; x++) {
          const border = x === 0 || x === 6 || y === 0 || y === 6;
          const center = x >= 2 && x <= 4 && y >= 2 && y <= 4;
          if (border || center) {
            cells.push(`<rect x="${ox + x}" y="${oy + y}" width="1" height="1" fill="#090A0C"/>`);
          }
        }
      }
    };
    finder(0, 0);
    finder(size - 7, 0);
    finder(0, size - 7);

    let seed = hash >>> 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const inFinder =
          (x < 8 && y < 8) || (x >= size - 8 && y < 8) || (x < 8 && y >= size - 8);
        if (inFinder) continue;
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        if ((seed >>> 29) & 1) {
          cells.push(`<rect x="${x}" y="${y}" width="1" height="1" fill="#090A0C"/>`);
        }
      }
    }
    $('qrVisual').innerHTML = `<svg viewBox="-1 -1 ${size + 2} ${size + 2}" width="140" height="140">${cells.join('')}</svg>`;
  }

  async function generatePairingSecret() {
    try {
      const res = await apiFetch('/v1/admin/pair/secret', { method: 'POST', body: '{}' });
      const uri = res.uri || `obtura://pair?v=2&pair=${res.secret}`;
      $('pairUriOutput').value = uri;
      const ttl = res.expiresAt ? new Date(res.expiresAt).toLocaleTimeString() : '5 min';
      $('pairSecretExpiry').textContent = `Expira às ${ttl}`;
      renderQrPlaceholder(uri);
      showToast('Novo segredo de Pareamento v2 gerado');
    } catch (err) {
      showToast(`Erro no pareamento: ${err.message}`);
    }
  }

  async function refreshPairingLists() {
    try {
      const [pendingRes, devRes] = await Promise.all([
        apiFetch('/v1/admin/pair/pending'),
        apiFetch('/v1/admin/devices'),
      ]);

      const pendingEl = $('pendingClaimsList');
      const pending = pendingRes.pending || [];
      if (!pending.length) {
        pendingEl.innerHTML = '<div class="text-muted">Nenhuma solicitação pendente. Escaneie o QR no app Obtura.</div>';
      } else {
        pendingEl.innerHTML = '';
        pending.forEach((p) => {
          const reqId = p.requestId || p.id;
          const devName = p.device || p.deviceName || 'Dispositivo';
          const row = document.createElement('div');
          row.className = 'list-item';
          row.innerHTML = `
            <div>
              <div><strong>${escapeHtml(devName)}</strong> <span class="text-muted">(${escapeHtml(p.platform || 'android')})</span></div>
              <div class="verify-code tabular">${escapeHtml(p.code)}</div>
            </div>
            <div style="display:flex;gap:6px;">
              <button class="btn btn-primary btn-sm" data-approve="${escapeHtml(reqId)}" type="button">Aprovar</button>
              <button class="btn btn-danger btn-sm" data-deny="${escapeHtml(reqId)}" type="button">Negar</button>
            </div>
          `;
          pendingEl.appendChild(row);
        });
      }

      const devEl = $('pairedDevicesList');
      const devices = devRes.devices || [];
      if (!devices.length) {
        devEl.innerHTML = '<div class="text-muted">Nenhum aparelho pareado ainda.</div>';
      } else {
        devEl.innerHTML = '';
        devices.forEach((d) => {
          const row = document.createElement('div');
          row.className = 'list-item';
          row.innerHTML = `
            <div>
              <div><strong>${escapeHtml(d.name)}</strong> <span class="badge">${escapeHtml(d.role)}</span></div>
              <div class="text-muted tabular">${escapeHtml(d.platform || 'android')} · ID ${escapeHtml(d.id)}</div>
            </div>
            <button class="btn btn-danger btn-sm" data-revoke="${escapeHtml(d.id)}" type="button">Revogar</button>
          `;
          devEl.appendChild(row);
        });
      }
    } catch (err) {
      showToast(`Erro ao consultar pareamento: ${err.message}`);
    }
  }

  /* Revela / Google Photos Bridge Modal */
  async function loadBridgeStatus() {
    try {
      const status = await apiFetch('/v1/integrations/status');
      $('sidebarBridgeMode').textContent = status.mode;
      $('bridgeModeSelect').value = status.mode;
      $('bridgeRevelaDir').value = status.revelaInboxDir || '';
      $('bridgeRcloneRemote').value = status.rcloneRemote || '';
      $('bridgeAlbumName').value = status.albumName || 'Obtura';
      $('bridgePendingSummary').textContent = `${status.pendingCount} pendentes · ${status.syncedCount} encaminhadas`;

      const runsEl = $('bridgeRunsList');
      const runs = status.recentRuns || [];
      if (!runs.length) {
        runsEl.innerHTML = '<div class="text-muted">Nenhuma execução registrada. Execute um dry-run para validar.</div>';
      } else {
        runsEl.innerHTML = runs
          .map(
            (r) => `
          <div class="list-item">
            <div>
              <div><strong>${escapeHtml(r.mode.toUpperCase())}</strong> ${r.dryRun ? '<span class="badge">DRY-RUN</span>' : ''} · <span class="text-amber tabular">${r.processedCount} itens</span></div>
              <div class="text-muted">${escapeHtml(r.message)}</div>
            </div>
            <span class="text-muted tabular">${new Date(r.timestamp).toLocaleTimeString()}</span>
          </div>`
          )
          .join('');
      }
    } catch (err) {
      showToast(`Erro ao carregar ponte: ${err.message}`);
    }
  }

  async function saveBridgeConfig() {
    try {
      await apiFetch('/v1/integrations/google-photos/config', {
        method: 'POST',
        body: JSON.stringify({
          mode: $('bridgeModeSelect').value,
          rcloneRemote: $('bridgeRcloneRemote').value.trim(),
          albumName: $('bridgeAlbumName').value.trim(),
        }),
      });
      await loadBridgeStatus();
      showToast('Configuração da ponte atualizada');
    } catch (err) {
      showToast(`Erro ao salvar ponte: ${err.message}`);
    }
  }

  async function runBridge(dryRun) {
    try {
      const res = await apiFetch('/v1/integrations/google-photos/run', {
        method: 'POST',
        body: JSON.stringify({ dryRun }),
      });
      await Promise.all([loadBridgeStatus(), loadCaptures()]);
      showToast(res.run ? res.run.message : 'Ponte executada');
    } catch (err) {
      showToast(`Erro ao executar ponte: ${err.message}`);
    }
  }

  /* SSE Real-Time Stream */
  function connectSSE() {
    if (state.sse) state.sse.close();
    const badge = $('sseBadge');
    const es = new EventSource('/v1/sync/events');
    state.sse = es;

    es.addEventListener('connected', () => {
      badge.textContent = 'SSE · Ativo';
      badge.classList.add('online');
      badge.classList.remove('offline');
    });

    es.addEventListener('capture_created', (ev) => {
      showToast('Nova captura recebida via malha!');
      loadCaptures();
      try {
        const d = JSON.parse(ev.data);
        if (d.captureId) state.selectedId = d.captureId;
      } catch {
        // ignore
      }
    });

    es.addEventListener('recipe_updated', () => {
      loadRecipes();
    });

    es.addEventListener('bridge_updated', () => {
      loadBridgeStatus();
    });

    es.onerror = () => {
      badge.textContent = 'SSE · Reconectando…';
      badge.classList.remove('online');
      badge.classList.add('offline');
    };
  }

  /* Event Wiring */
  function bindEvents() {
    $('searchInput').addEventListener('input', (e) => {
      state.filters.q = e.target.value;
      loadCaptures();
    });

    $('lensFilters').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-lens]');
      if (!btn) return;
      state.filters.lens = btn.dataset.lens;
      document.querySelectorAll('#lensFilters .filter-btn').forEach((b) => b.classList.toggle('active', b === btn));
      loadCaptures();
    });

    $('formatFilters').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-format]');
      if (!btn) return;
      state.filters.format = btn.dataset.format;
      document.querySelectorAll('#formatFilters .chip').forEach((b) => b.classList.toggle('active', b === btn));
      loadCaptures();
    });

    $('styleFilters').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-style]');
      if (!btn) return;
      state.filters.style = btn.dataset.style;
      document.querySelectorAll('#styleFilters .chip').forEach((b) => b.classList.toggle('active', b === btn));
      loadCaptures();
    });

    $('recipeFilters').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-recipe]');
      if (!btn) return;
      state.filters.recipe = btn.dataset.recipe;
      document.querySelectorAll('#recipeFilters .filter-btn').forEach((b) => b.classList.toggle('active', b === btn));
      loadCaptures();
    });

    $('refreshBtn').addEventListener('click', () => {
      loadCaptures();
      loadBridgeStatus();
    });

    $('cameraToggle').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn || btn.disabled) return;
      state.viewMode = btn.dataset.view;
      renderInspector();
    });

    $('recipeSelect').addEventListener('change', (e) => {
      const recipe = state.recipes.find((r) => r.id === e.target.value);
      updateRecipeDescription();
      if (recipe) {
        applyAdjustmentsToUI(recipe.adjustments);
        runRawDevelop();
      }
    });

    ['slExposure', 'slHighlights', 'slShadows', 'slClarity', 'slHalation', 'slGrain', 'slSaturation'].forEach((id) => {
      $(id).addEventListener('input', () => {
        syncSliderOutputs();
        scheduleDevelop();
      });
    });

    $('chkMonochrome').addEventListener('change', scheduleDevelop);
    $('bwFilterSelect').addEventListener('change', scheduleDevelop);
    $('runDevelopBtn').addEventListener('click', runRawDevelop);
    $('runBokehBtn').addEventListener('click', () => runBokeh());
    $('exampleBokehBtn').addEventListener('click', () => runBokeh(true));
    $('depthFile').addEventListener('change', () => {
      clearBokeh();
      renderInspector();
    });
    $('depthSettings').addEventListener('input', () => {
      $('depthFocusValue').value = `${$('depthFocus').value}%`;
      $('depthBandValue').value = `±${$('depthBand').value}%`;
      $('depthRadiusValue').value = `${$('depthRadius').value} px`;
      clearBokeh();
      renderInspector();
    });
    $('analyzeBtn').addEventListener('click', runCaptureAnalysis);
    $('analysisResult').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-apply-analysis]');
      if (!btn) return;
      const cap = state.captures.find((c) => c.id === state.selectedId);
      const report = cap ? state.analysisByCapture.get(cap.id) : null;
      if (report) applySuggestedAdjustments(report);
    });
    $('saveRecipeBtn').addEventListener('click', saveCustomRecipe);
    $('resetAdjustBtn').addEventListener('click', () => {
      $('recipeSelect').value = 'sensor_dng_neutral';
      updateRecipeDescription();
      applyAdjustmentsToUI(defaultAdjustments());
      runRawDevelop();
    });

    // Modals
    $('openPairBtn').addEventListener('click', async () => {
      openModal('pairModal');
      await refreshPairingLists();
      if (!$('pairUriOutput').value) {
        await generatePairingSecret();
      }
      state.pairPollTimer = setInterval(refreshPairingLists, 2500);
    });

    $('generateSecretBtn').addEventListener('click', generatePairingSecret);
    $('refreshPairBtn').addEventListener('click', refreshPairingLists);
    $('copyPairUriBtn').addEventListener('click', () => {
      const v = $('pairUriOutput').value;
      if (!v) return;
      navigator.clipboard?.writeText(v);
      showToast('URI de pareamento copiada');
    });

    $('pendingClaimsList').addEventListener('click', async (e) => {
      const approveBtn = e.target.closest('[data-approve]');
      const denyBtn = e.target.closest('[data-deny]');
      if (approveBtn) {
        await apiFetch(`/v1/admin/pair/approve/${encodeURIComponent(approveBtn.dataset.approve)}`, {
          method: 'POST',
          body: JSON.stringify({ role: 'owner' }),
        });
        showToast('Dispositivo aprovado!');
        refreshPairingLists();
      } else if (denyBtn) {
        await apiFetch(`/v1/admin/pair/deny/${encodeURIComponent(denyBtn.dataset.deny)}`, {
          method: 'POST',
          body: '{}',
        });
        showToast('Solicitação negada');
        refreshPairingLists();
      }
    });

    $('pairedDevicesList').addEventListener('click', async (e) => {
      const revokeBtn = e.target.closest('[data-revoke]');
      if (!revokeBtn) return;
      await apiFetch(`/v1/admin/devices/${encodeURIComponent(revokeBtn.dataset.revoke)}`, {
        method: 'DELETE',
      });
      showToast('Token do dispositivo revogado');
      refreshPairingLists();
    });

    $('openBridgeBtn').addEventListener('click', async () => {
      openModal('bridgeModal');
      await loadBridgeStatus();
    });

    $('saveBridgeBtn').addEventListener('click', saveBridgeConfig);
    $('runBridgeDryBtn').addEventListener('click', () => runBridge(true));
    $('runBridgeNowBtn').addEventListener('click', () => runBridge(false));

    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });

    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) closeModal(backdrop.id);
      });
    });

    document.addEventListener('keydown', (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if (!state.captures.length) return;
      const idx = state.captures.findIndex((c) => c.id === state.selectedId);
      if (e.key === 'ArrowRight' && idx < state.captures.length - 1) {
        selectCapture(state.captures[idx + 1].id);
      } else if (e.key === 'ArrowLeft' && idx > 0) {
        selectCapture(state.captures[idx - 1].id);
      } else if (e.key === 'Escape') {
        closeModal('pairModal');
        closeModal('bridgeModal');
      }
    });
  }

  async function init() {
    bindEvents();
    await Promise.all([loadManifest(), loadRecipes(), loadBridgeStatus()]);
    await loadCaptures();
    connectSSE();
  }

  init();
})();
