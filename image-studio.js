import { postJson } from '../api.js';
import { escapeHtml } from '../markdown.js';
import { uid } from '../storage.js';

const STYLES = ['Cinematic', 'Cyberpunk', 'Photorealistic', 'Digital Art', 'Anime', '3D Render', 'Minimalist Vector'];
const RATIOS = [
  { id: '1:1', label: '1:1 Square', w: 768, h: 768 },
  { id: '16:9', label: '16:9 Wide', w: 960, h: 540 },
  { id: '9:16', label: '9:16 Portrait', w: 540, h: 960 },
  { id: '4:3', label: '4:3 Classic', w: 800, h: 600 },
  { id: '3:4', label: '3:4 Poster', w: 600, h: 800 }
];

export function initImageStudio({ container, getState, save, onToast }) {
  let selectedStyle = STYLES[0];
  let selectedRatio = RATIOS[0].id;

  container.innerHTML = `
    <div class="tool-page">
      <div class="tool-inner">
        <div class="tool-header-card">
          <div class="tool-title-group">
            <h2>Thozhan <span class="gradient-text">Image Studio</span></h2>
            <p>Transform text prompts into high-resolution artwork with style presets, aspect ratios, and instant PNG export.</p>
          </div>
          <span class="status-pill connected" style="background: rgba(139,92,246,0.16); color: #c4b5fd; border-color: rgba(139,92,246,0.35);">Text-to-Image Engine</span>
        </div>

        <div class="tool-grid-2">
          <div class="tool-panel">
            <div>
              <label class="field-label" for="img-prompt-input">Image Prompt</label>
              <textarea id="img-prompt-input" class="ui-textarea" rows="4" placeholder="Describe your scene... e.g., A futuristic floating observatory above bioluminescent oceans at twilight, volumetric cyan light"></textarea>
            </div>

            <div>
              <label class="field-label">Image Style</label>
              <div id="img-style-chips" class="chip-group"></div>
            </div>

            <div>
              <label class="field-label">Aspect Ratio</label>
              <div id="img-ratio-chips" class="chip-group"></div>
            </div>

            <button id="img-generate-btn" class="primary-btn" type="button">
              <span>Generate Artwork</span>
            </button>
          </div>

          <div class="tool-panel">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:12px;">
              <h3 style="margin:0; font-size:16px;">Generated Gallery</h3>
              <button id="img-clear-btn" class="secondary-btn" type="button">Clear Gallery</button>
            </div>
            <div id="img-gallery-grid" class="image-gallery"></div>
          </div>
        </div>
      </div>
    </div>
  `;

  const promptEl = container.querySelector('#img-prompt-input');
  const styleChipsEl = container.querySelector('#img-style-chips');
  const ratioChipsEl = container.querySelector('#img-ratio-chips');
  const genBtn = container.querySelector('#img-generate-btn');
  const clearBtn = container.querySelector('#img-clear-btn');
  const galleryEl = container.querySelector('#img-gallery-grid');

  function renderChips() {
    styleChipsEl.innerHTML = STYLES.map((s) => `
      <button type="button" class="ui-chip ${s === selectedStyle ? 'active' : ''}" data-style="${escapeHtml(s)}">${escapeHtml(s)}</button>
    `).join('');
    styleChipsEl.querySelectorAll('[data-style]').forEach((b) => {
      b.addEventListener('click', () => {
        selectedStyle = b.dataset.style;
        renderChips();
      });
    });

    ratioChipsEl.innerHTML = RATIOS.map((r) => `
      <button type="button" class="ui-chip ${r.id === selectedRatio ? 'active' : ''}" data-ratio="${escapeHtml(r.id)}">${escapeHtml(r.label)}</button>
    `).join('');
    ratioChipsEl.querySelectorAll('[data-ratio]').forEach((b) => {
      b.addEventListener('click', () => {
        selectedRatio = b.dataset.ratio;
        renderChips();
      });
    });
  }

  function renderGallery() {
    const { gallery } = getState();
    if (!gallery.length) {
      galleryEl.innerHTML = `<div style="grid-column:1/-1; padding:36px 16px; text-align:center; color:var(--text-muted); border:1px dashed var(--border-subtle); border-radius:14px;">No generated images yet. Enter a prompt and click <strong>Generate Artwork</strong>.</div>`;
      return;
    }

    galleryEl.innerHTML = gallery.map((item) => `
      <div class="gallery-card">
        <img src="${item.imageDataUrl}" alt="${escapeHtml(item.prompt)}" />
        <div class="gallery-card-body">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
            <span class="status-pill ${item.mode === 'connected' ? 'connected' : 'demo'}">${item.mode === 'connected' ? 'Connected API' : 'Demo Canvas'}</span>
            <span style="font-size:11px; color:var(--text-muted);">${escapeHtml(item.style)} • ${escapeHtml(item.aspectRatio)}</span>
          </div>
          <div class="gallery-prompt" title="${escapeHtml(item.prompt)}">${escapeHtml(item.prompt)}</div>
          <div style="display:flex; gap:8px;">
            <a class="secondary-btn" style="flex:1; text-decoration:none;" href="${item.imageDataUrl}" download="thozhan-${item.id}.png">Download PNG</a>
            <button class="secondary-btn" type="button" data-del-img="${item.id}" title="Delete">🗑️</button>
          </div>
        </div>
      </div>
    `).join('');

    galleryEl.querySelectorAll('[data-del-img]').forEach((b) => {
      b.addEventListener('click', () => {
        const state = getState();
        state.gallery = state.gallery.filter((g) => g.id !== b.dataset.delImg);
        save();
        renderGallery();
      });
    });
  }

  genBtn.addEventListener('click', async () => {
    const prompt = promptEl.value.trim() || 'Futuristic neural sanctuary floating over neon twilight waves';
    genBtn.disabled = true;
    genBtn.textContent = 'Generating...';
    try {
      const resp = await postJson('/api/tools/image', {
        prompt,
        style: selectedStyle,
        aspectRatio: selectedRatio
      });

      const imageDataUrl = resp.mode === 'connected' && resp.imageDataUrl
        ? resp.imageDataUrl
        : renderProceduralArtwork(prompt, selectedStyle, selectedRatio, resp.seed || Date.now());

      const state = getState();
      state.gallery.unshift({
        id: uid('art'),
        prompt: resp.revisedPrompt || prompt,
        style: selectedStyle,
        aspectRatio: selectedRatio,
        mode: resp.mode || 'demo',
        provider: resp.provider || 'Demo Studio Canvas',
        imageDataUrl,
        createdAt: Date.now()
      });
      if (state.gallery.length > 24) state.gallery.length = 24;
      save();
      renderGallery();
      onToast(resp.mode === 'connected' ? 'Artwork generated via connected AI!' : 'Demo artwork rendered — ready to download!');
    } catch (err) {
      onToast(err.message || 'Image generation failed');
    } finally {
      genBtn.disabled = false;
      genBtn.innerHTML = '<span>Generate Artwork</span>';
    }
  });

  clearBtn.addEventListener('click', () => {
    const state = getState();
    state.gallery = [];
    save();
    renderGallery();
  });

  renderChips();
  renderGallery();
}

function renderProceduralArtwork(prompt, style, ratioId, seed) {
  const ratio = RATIOS.find((r) => r.id === ratioId) || RATIOS[0];
  const canvas = document.createElement('canvas');
  canvas.width = ratio.w;
  canvas.height = ratio.h;
  const ctx = canvas.getContext('2d');

  let s = Math.abs(Number(seed) || 1337) % 2147483647;
  const rand = () => {
    s = (s * 48271) % 2147483647;
    return (s - 1) / 2147483646;
  };

  const palettes = {
    Cinematic: ['#050816', '#312e81', '#0ea5e9', '#22d3ee'],
    Cyberpunk: ['#090214', '#9333ea', '#ec4899', '#06b6d4'],
    Photorealistic: ['#06131f', '#1d4ed8', '#38bdf8', '#fde68a'],
    'Digital Art': ['#0b061d', '#7c3aed', '#2563eb', '#2dd4bf'],
    Anime: ['#110a2e', '#db2777', '#60a5fa', '#fef08a'],
    '3D Render': ['#040712', '#4f46e5', '#06b6d4', '#e0f2fe'],
    'Minimalist Vector': ['#070b18', '#6366f1', '#3b82f6', '#22d3ee']
  };
  const pal = palettes[style] || palettes.Cinematic;

  // Base deep gradient
  const bg = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  bg.addColorStop(0, pal[0]);
  bg.addColorStop(0.55, pal[1]);
  bg.addColorStop(1, '#03050c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Volumetric glow orbs
  for (let i = 0; i < 6; i++) {
    const x = rand() * canvas.width;
    const y = rand() * canvas.height;
    const r = (0.18 + rand() * 0.32) * Math.min(canvas.width, canvas.height);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, pal[2 + (i % 2)] + '88');
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Geometric futuristic horizon / rings
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  for (let i = 0; i < 5; i++) {
    ctx.lineWidth = 1 + rand() * 2.5;
    ctx.beginPath();
    ctx.arc(canvas.width * (0.35 + rand() * 0.3), canvas.height * (0.35 + rand() * 0.25), 60 + i * 48, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Flowing neural wave ribbons
  for (let w = 0; w < 4; w++) {
    ctx.beginPath();
    const baseY = canvas.height * (0.45 + w * 0.11);
    ctx.moveTo(0, baseY);
    for (let x = 0; x <= canvas.width; x += 24) {
      const y = baseY + Math.sin(x * 0.012 + w * 1.3 + rand() * 0.15) * (26 + w * 8);
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = w % 2 === 0 ? 'rgba(34, 211, 238, 0.35)' : 'rgba(168, 85, 247, 0.35)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }

  // Starfield / particles
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = `rgba(255,255,255,${(0.2 + rand() * 0.7).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(rand() * canvas.width, rand() * canvas.height, 0.8 + rand() * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle watermark badge in bottom-left
  ctx.fillStyle = 'rgba(4, 6, 14, 0.65)';
  ctx.fillRect(16, canvas.height - 46, Math.min(canvas.width - 32, 340), 30);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 12px Inter, Segoe UI, sans-serif';
  ctx.fillText(`THOZHAN STUDIO (${style}) • ${prompt.slice(0, 34)}`, 26, canvas.height - 27);

  return canvas.toDataURL('image/png');
}
