/**
 * EQ for YouTube - Popup Script (v2.4 - Visualizer & Reverb Fix)
 * * Main script for the extension popup UI that handles:
 * 1. User interactions with EQ controls
 * 2. [FIXED] Reverb controls now use "theater" preset internally
 * 3. Communication with the content script
 * 4. Updating the visualization (now fixed)
 * 5. Presets now save/load reverb settings
 */

// Global state
let eqSettings = {
  isActive: true,
  themeIsDark: false,
  bands: [
    { id: 1, frequency: 60, gain: 0, q: 0.8, isActive: true, color: "#EC407A" },
    { id: 2, frequency: 250, gain: 0, q: 1.0, isActive: true, color: "#7E57C2" },
    { id: 3, frequency: 1000, gain: 0, q: 1.2, isActive: true, color: "#29B6F6" },
    { id: 4, frequency: 4000, gain: 0, q: 1.5, isActive: true, color: "#66BB6A" },
    { id: 5, frequency: 8000, gain: 0, q: 1.0, isActive: true, color: "#FFCA28" },
    { id: 6, frequency: 16000, gain: 0, q: 0.8, isActive: true, color: "#FF7043" }
  ],
  // [MODIFIED] This object now holds the complete state
  // 'preset' is for the content script, 'mix' and 'spaciousness' for UI
  reverb: {
    preset: 'none', // This will be 'none' or 'theater'
    mix: 0.0,
    spaciousness: 0.0
  }
};

let eqVisualizer = null;
let isInitialized = false;
let updateTimeout = null;

let isUpdatingFromVisualizer = false;

// DOM Elements
const presetSelector = document.getElementById('preset-selector');
const savePresetButton = document.getElementById('save-preset');
const themeToggle = document.getElementById('toggle-theme');
const powerButton = document.getElementById('power-button');
const powerStatus = document.getElementById('power-status');
const resetButton = document.getElementById('reset-button');
const bandControlsContainer = document.getElementById('band-controls');
const toggleAdvancedControls = document.getElementById('toggle-advanced-controls');
const presetModal = document.getElementById('preset-modal');
const closeModalButton = document.getElementById('close-modal');
const cancelPresetButton = document.getElementById('cancel-preset');
const savePresetConfirmButton = document.getElementById('save-preset-confirm');
const presetNameInput = document.getElementById('preset-name');

// Reverb DOM Elements
const reverbMixSlider = document.getElementById('reverb-mix-slider');
const reverbMixValue = document.getElementById('reverb-mix-value');
const reverbSpaceSlider = document.getElementById('reverb-space-slider');
const reverbSpaceValue = document.getElementById('reverb-space-value');
const reverbSpaceRow = document.getElementById('reverb-space-row');


// Initialize the popup when DOM is loaded
document.addEventListener('DOMContentLoaded', async () => {
  // Initialize EQ visualizer
  eqVisualizer = new EQVisualizer('eq-graph');
  
  // Load settings
  loadSettings();
  
  // Setup event listeners
  setupEventListeners();
});

/**
 * Load settings from storage
 */
function loadSettings() {
  chrome.storage.local.get('eqSettings', async (result) => {
    if (result.eqSettings) {
      // Merge saved settings with defaults to ensure all properties exist
      eqSettings = {
        ...eqSettings, // Start with defaults
        ...result.eqSettings, // Overwrite with saved settings
        // Ensure bands and reverb objects are properly merged
        bands: eqSettings.bands.map((defaultBand, index) => ({
          ...defaultBand,
          ...(result.eqSettings.bands && result.eqSettings.bands[index] ? result.eqSettings.bands[index] : {}),
          color: defaultBand.color // Ensure default colors are preserved
        })),
        reverb: {
          ...eqSettings.reverb, // Default reverb
          ...(result.eqSettings.reverb ? result.eqSettings.reverb : {}) // Saved reverb
        }
      };
      
      // [FIX] Ensure reverb.preset is correctly set based on mix
      // This handles loading old settings where preset might be 'none' but mix is > 0
      eqSettings.reverb.preset = (eqSettings.reverb.mix > 0) ? 'theater' : 'none';
    }
    
    // Apply theme setting
    setTheme(eqSettings.themeIsDark || false);
    
    // Check status of the active YouTube tab
    checkTabStatus();

    // Load presets
    await presetManager.loadPresets();
    presetManager.populatePresetSelector(presetSelector);

    // Initialize the UI with current settings
    if (!isInitialized) {
      initializeUI();
      isInitialized = true;
    }
  });
}

/**
 * Check the status of the active tab
 */
function checkTabStatus() {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs.length === 0 || !tabs[0].url || !tabs[0].url.includes('youtube.com')) {
      updateStatus('error', 'Not on YouTube');
      return;
    }
    
    // Get status from content script
    chrome.tabs.sendMessage(tabs[0].id, { action: 'getStatus' }, (response) => {
      if (chrome.runtime.lastError || !response) {
        updateStatus('error', 'Connection failed. Reload tab.');
        return;
      }
      
      if (response && response.isReady) {
        updateStatus('success', 'Connected');
        
        // Update power status
        eqSettings.isActive = response.isActive;
        updatePowerButtonUI();
        
        // Start the spectrum visualizer
        eqVisualizer.startSpectrumAnimation();
      } else {
        updateStatus('error', 'Waiting for YouTube');
      }
    });
  });
}

/**
 * Initialize the UI with current settings
 */
function initializeUI() {
  // Initialize band controls (the "tiny sidebars")
  renderBandControls();
  
  // [FIXED] This will now work because utils.js is loaded
  eqVisualizer.initHandles(eqSettings.bands);
  
  // Set preset selector, now checking reverb too
  const currentPresetId = presetManager.identifyActivePreset(eqSettings.bands, eqSettings.reverb);
  presetSelector.value = currentPresetId;
  presetManager.currentPreset = currentPresetId;

  // Initialize Reverb controls
  const reverb = eqSettings.reverb;
  reverbMixSlider.value = reverb.mix;
  reverbMixValue.textContent = formatPercentage(reverb.mix);
  reverbSpaceSlider.value = reverb.spaciousness;
  reverbSpaceValue.textContent = formatPercentage(reverb.spaciousness);
  
  // Set initial state of reverb sliders (disabled/enabled)
  updateReverbUIState(reverb.mix);

  // Load advanced panel state
  loadAdvancedPanelState();
}

/**
 * Render all band controls
 */
function renderBandControls() {
  bandControlsContainer.innerHTML = '';
  
  eqSettings.bands.forEach(band => {
    const bandControl = createBandControl(band);
    bandControlsContainer.appendChild(bandControl);
  });

  // After creating, attach listeners
  attachBandControlListeners();
}

/**
 * Create a single band control element
 * @param {Object} band - Band settings
 * @returns {HTMLElement} Band control element
 */
function createBandControl(band) {
  const bandDiv = document.createElement('div');
  bandDiv.className = `band-control${band.isActive ? '' : ' disabled'}`;
  bandDiv.dataset.bandId = band.id;
  
  // Using new HTML structure
  bandDiv.innerHTML = `
    <div class="band-header">
      <div class="band-name">
        <span class="band-color" style="background-color: ${band.color};"></span>
        <span class="band-title">Band ${band.id}</span>
      </div>
      <!-- On/Off Toggle Switch -->
      <label class="switch band-toggle">
        <input type="checkbox" id="toggle-band-${band.id}" ${band.isActive ? 'checked' : ''}>
        <span class="slider round"></span>
      </label>
    </div>
    <div class="band-params">
      <!-- Frequency Slider -->
      <div class="param-row">
        <div class="param-header">
          <label class="param-label" for="freq-band-${band.id}">Freq</label>
          <span class="param-value" id="freq-value-${band.id}">${formatFrequency(band.frequency)}</span>
        </div>
        <input type="range" id="freq-band-${band.id}" class="param-slider freq-slider" 
               min="20" max="20000" step="1" value="${band.frequency}" data-param-type="frequency">
      </div>
      <!-- Gain Slider -->
      <div class="param-row">
        <div class="param-header">
          <label class="param-label" for="gain-band-${band.id}">Gain</label>
          <span class="param-value" id="gain-value-${band.id}">${formatGain(band.gain)}</span>
        </div>
        <input type="range" id="gain-band-${band.id}" class="param-slider gain-slider" 
               min="-12" max="12" step="0.1" value="${band.gain}" data-param-type="gain">
      </div>
      <!-- Q Slider -->
      <div class="param-row">
        <div class="param-header">
          <label class="param-label" for="q-band-${band.id}">Q</label>
          <span class="param-value" id="q-value-${band.id}">${formatQ(band.q)}</span>
        </div>
        <input type="range" id="q-band-${band.id}" class="param-slider q-slider" 
               min="0.1" max="10" step="0.1" value="${band.q}" data-param-type="q">
      </div>
    </div>
  `;
  
  return bandDiv;
}

/**
 * Attach event listeners to all band controls ("tiny sidebars")
 */
function attachBandControlListeners() {
  document.querySelectorAll('.param-slider').forEach(slider => {
    // Logarithmic scaling for frequency slider
    if (slider.classList.contains('freq-slider')) {
      const logMin = Math.log10(slider.min);
      const logMax = Math.log10(slider.max);
      slider.logMin = logMin;
      slider.logMax = logMax;
      // Set slider position logarithmically
      const logValue = Math.log10(slider.value);
      slider.value = (logValue - logMin) / (logMax - logMin) * (slider.max - slider.min) + parseFloat(slider.min);
    }
    
    slider.addEventListener('input', (e) => {
      // *** BUGFIX: Check if update is coming from visualizer ***
      if (isUpdatingFromVisualizer) return;

      const bandId = parseInt(e.target.closest('.band-control').dataset.bandId);
      const paramType = e.target.dataset.paramType;
      let value = parseFloat(e.target.value);

      // Convert frequency back from log scale
      if (paramType === 'frequency') {
        const percent = (value - slider.min) / (slider.max - slider.min);
        value = Math.pow(10, slider.logMin + percent * (slider.logMax - slider.logMin));
      }

      updateBandParameter(bandId, paramType, value, true); // Update visualizer
    });
  });

  document.querySelectorAll('.band-toggle input[type="checkbox"]').forEach(toggle => {
    toggle.addEventListener('change', (e) => {
      const bandId = parseInt(e.target.closest('.band-control').dataset.bandId);
      const band = eqSettings.bands.find(b => b.id === bandId);
      band.isActive = e.target.checked;
      
      // Update UI
      e.target.closest('.band-control').classList.toggle('disabled', !band.isActive);
      eqVisualizer.updateCurve(); // Redraw curve
      
      // Send updates
      sendSettingsToContentScript();
    });
  });
}

/**
 * Update a band parameter from any source
 * @param {number} bandId - Band ID
 * @param {string} paramType - 'frequency', 'gain', 'q'
 * @param {number} value - New value
 * @param {boolean} updateVisualizerHandle - Whether to update the visualizer handle
 */
function updateBandParameter(bandId, paramType, value, updateVisualizerHandle = false) {
  const band = eqSettings.bands.find(b => b.id === bandId);
  if (!band) return;
  
  band[paramType] = value;
  
  // Update the display value in the UI
  // Note: formatFrequency, formatGain, formatQ are in utils.js
  // but are also included at the bottom of this file for compatibility
  const valueDisplay = document.getElementById(`${paramType}-value-${bandId}`);
  if (valueDisplay) {
    if (paramType === 'frequency') valueDisplay.textContent = formatFrequency(value);
    if (paramType === 'gain') valueDisplay.textContent = formatGain(value);
    if (paramType === 'q') valueDisplay.textContent = formatQ(value);
  }
  
  // Update the visualizer handle position
  if (updateVisualizerHandle && eqVisualizer) {
    eqVisualizer.updateHandle(band);
  }
  
  // Send updates to content script (debounced)
  clearTimeout(updateTimeout);
  updateTimeout = setTimeout(() => {
    sendSettingsToContentScript();
    
    // Update preset selector, now checking reverb too
    const currentPresetId = presetManager.identifyActivePreset(eqSettings.bands, eqSettings.reverb);
    presetSelector.value = currentPresetId;
    presetManager.currentPreset = currentPresetId;
  }, 25); // 25ms debounce for responsiveness
}

/**
 * Show/hide/disable reverb sliders based on mix value
 * @param {number} mixValue - The current reverb mix value (0-1)
 */
function updateReverbUIState(mixValue) {
  const isMixOff = mixValue <= 0.0; // Use <= 0.0 for safety
  
  reverbSpaceSlider.disabled = isMixOff;
  
  // Apply styles to the whole row for visual feedback
  reverbSpaceRow.style.opacity = isMixOff ? '0.5' : '1';
  reverbSpaceRow.style.pointerEvents = isMixOff ? 'none' : 'auto';
  
  if (isMixOff) {
    // As requested, if mix is 0, force spaciousness to 0
    reverbSpaceSlider.value = 0.0;
    reverbSpaceValue.textContent = formatPercentage(0.0);
    if (eqSettings.reverb.spaciousness !== 0.0) {
        eqSettings.reverb.spaciousness = 0.0;
    }
  }
}

/**
 * [REWORKED] Handle changes to reverb sliders
 */
function handleReverbChange() {
  // Read values from UI
  let mix = parseFloat(reverbMixSlider.value);
  
  // Apply master slider logic
  updateReverbUIState(mix);
  
  // Re-read spaciousness, as updateReverbUIState might have reset it
  let spaciousness = parseFloat(reverbSpaceSlider.value);
  
  // [NEW "THEATER" FIX] Set the internal preset based on the mix
  const newPreset = (mix > 0) ? 'theater' : 'none';
  
  // Update settings object
  eqSettings.reverb.preset = newPreset;
  eqSettings.reverb.mix = mix;
  eqSettings.reverb.spaciousness = spaciousness;
  
  // Update UI text
  reverbMixValue.textContent = formatPercentage(mix);
  reverbSpaceValue.textContent = formatPercentage(spaciousness);
  
  // Send to content script (debounced)
  clearTimeout(updateTimeout);
  updateTimeout = setTimeout(() => {
    sendSettingsToContentScript();
    
    // Update preset selector, now checking reverb too
    const currentPresetId = presetManager.identifyActivePreset(eqSettings.bands, eqSettings.reverb);
    presetSelector.value = currentPresetId;
    presetManager.currentPreset = currentPresetId;
  }, 25);
}

/**
 * Send current settings to the content script
 * This now sends the *entire* eqSettings object, including the 'theater' preset
 */
function sendSettingsToContentScript() {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs.length === 0 || !tabs[0].id) return;
    
    chrome.tabs.sendMessage(tabs[0].id, {
      action: 'updateEQ',
      settings: eqSettings // Send the whole object
    }, (response) => {
       if (chrome.runtime.lastError) {
           console.warn("Could not send settings to content script. It might be reloading.");
       }
    });
    
    // Save to storage
    chrome.storage.local.set({ eqSettings });
  });
}

/**
 * Handle connection status
 */
function updateStatus(type, message) {
  // console.log(`Status [${type}]: ${message}`); // Muted for production
  if (type === 'error') {
    powerButton.classList.remove('active');
    powerStatus.style.backgroundColor = '#FF3B30'; // Red
  } else {
    // Only set to green if not already set by power button logic
    if (!powerButton.classList.contains('active')) {
       powerStatus.style.backgroundColor = '#FF3B30';
    } else {
       powerStatus.style.backgroundColor = '#34C759'; // Green
    }
  }
}

/**
 * Set the theme
 * @param {boolean} isDark - Whether to use dark mode
 */
function setTheme(isDark) {
  document.body.classList.toggle('dark-theme', isDark);
  if (eqSettings) {
    eqSettings.themeIsDark = isDark;
    chrome.storage.local.set({ eqSettings });
  }
}

/**
 * Toggle the theme
 */
function toggleTheme() {
  const isDark = !document.body.classList.contains('dark-theme');
  setTheme(isDark);
}

/**
 * Toggle the equalizer on/off
 */
function togglePower() {
  eqSettings.isActive = !eqSettings.isActive;
  updatePowerButtonUI();
  
  // Send to content script
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs.length === 0 || !tabs[0].id) return;
    
    chrome.tabs.sendMessage(tabs[0].id, {
      action: 'toggleEQ',
      isActive: eqSettings.isActive
    }, (response) => {
       if (chrome.runtime.lastError) {
           console.warn("Could not send toggle to content script.");
       }
    });
    
    // Save to storage
    chrome.storage.local.set({ eqSettings });
  });
}

/**
 * Update power button UI
 */
function updatePowerButtonUI() {
  powerButton.classList.toggle('active', eqSettings.isActive);
  powerStatus.style.backgroundColor = eqSettings.isActive ? '#34C759' : '#FF3B30';
  if(eqSettings.isActive) {
      eqVisualizer.startSpectrumAnimation();
  } else {
      eqVisualizer.stopSpectrumAnimation();
  }
}

/**
 * Reset the EQ to flat and Reverb to Off
 */
function resetEQ() {
  // Apply 'flat' preset (which contains band and reverb settings)
  applyPreset('flat');
  
  // [FIX] Explicitly set reverb settings to ensure reset
  eqSettings.reverb = { preset: 'none', mix: 0.0, spaciousness: 0.0 };
  
  // Update reverb UI
  reverbMixSlider.value = 0.0;
  reverbMixValue.textContent = formatPercentage(0.0);
  reverbSpaceSlider.value = 0.0;
  reverbSpaceValue.textContent = formatPercentage(0.0);
  
  // Hide/disable sliders on reset
  updateReverbUIState(0.0);
  
  // Send the reset settings
  sendSettingsToContentScript();
  
  // Ensure preset selector reflects the change
  presetSelector.value = 'flat';
  presetManager.currentPreset = 'flat';
}

/**
 * Apply a preset
 * @param {string} presetId - ID of the preset to apply
 */
function applyPreset(presetId) {
  const preset = presetManager.getPreset(presetId);
  if (!preset) return;
  
  // 1. Update bands with preset values
  preset.bands.forEach((presetBand, index) => {
    const band = eqSettings.bands[index];
    
    band.frequency = presetBand.frequency;
    band.gain = presetBand.gain;
    band.q = presetBand.q;
    // Use the preset's isActive status if defined, otherwise default to true
    band.isActive = presetBand.isActive !== undefined ? presetBand.isActive : true;
  });
  
  // 2. [MODIFIED] Update reverb with preset values
  if (preset.reverb) {
    eqSettings.reverb.mix = preset.reverb.mix || 0.0;
    eqSettings.reverb.spaciousness = preset.reverb.spaciousness || 0.0;
  } else {
    // Fallback for any old presets that might be malformed
    eqSettings.reverb.mix = 0.0;
    eqSettings.reverb.spaciousness = 0.0;
  }
  
  // 3. [NEW "THEATER" FIX] Set the internal preset based on the loaded mix
  eqSettings.reverb.preset = (eqSettings.reverb.mix > 0) ? 'theater' : 'none';

  // 4. Update UI
  
  // Update band sliders UI
  renderBandControls();
  // Update visualizer handles
  eqVisualizer.initHandles(eqSettings.bands);
  
  // Update reverb UI
  reverbMixSlider.value = eqSettings.reverb.mix;
  reverbMixValue.textContent = formatPercentage(eqSettings.reverb.mix);
  reverbSpaceSlider.value = eqSettings.reverb.spaciousness;
  reverbSpaceValue.textContent = formatPercentage(eqSettings.reverb.spaciousness);
  updateReverbUIState(eqSettings.reverb.mix); // Enable/disable space slider
  
  // 5. Send to content script
  sendSettingsToContentScript();
  
  // 6. Update preset selector
  presetSelector.value = presetId;
  presetManager.currentPreset = presetId;
}

/**
 * Show the save preset modal
 */
function showSavePresetModal() {
  presetNameInput.value = '';
  presetModal.classList.remove('hidden');
  presetNameInput.focus();
}

/**
 * Hide the save preset modal
 */
function hidePresetModal() {
  presetModal.classList.add('hidden');
}

/**
 * Save the current EQ and Reverb settings as a custom preset
 */
function saveCustomPreset() {
  const presetName = presetNameInput.value.trim();
  if (!presetName) return;
  
  // [MODIFIED] Save the preset (passes bands AND the full reverb object)
  const presetId = presetManager.saveUserPreset(presetName, eqSettings.bands, eqSettings.reverb);
  
  // Update the preset selector
  presetManager.populatePresetSelector(presetSelector);
  presetSelector.value = presetId;
  presetManager.currentPreset = presetId;
  
  // Hide the modal
  hidePresetModal();
}

/**
 * Setup all event listeners for UI
 */
function setupEventListeners() {
  themeToggle.addEventListener('click', toggleTheme);
  powerButton.addEventListener('click', togglePower);
  resetButton.addEventListener('click', resetEQ);
  presetSelector.addEventListener('change', (e) => {
    applyPreset(e.target.value);
  });
  savePresetButton.addEventListener('click', showSavePresetModal);
  closeModalButton.addEventListener('click', hidePresetModal);
  cancelPresetButton.addEventListener('click', hidePresetModal);
  savePresetConfirmButton.addEventListener('click', saveCustomPreset);
  toggleAdvancedControls.addEventListener('click', toggleAdvanced);
  
  // Reverb event listeners
  reverbMixSlider.addEventListener('input', handleReverbChange);
  reverbSpaceSlider.addEventListener('input', handleReverbChange);
  
  // Listen for graph handle changes
  document.addEventListener('eq-change', (e) => {
    const { band, parameter } = e.detail;
    
    // Set flag to prevent slider 'input' event from firing back
    isUpdatingFromVisualizer = true;
    
    const bandDiv = document.querySelector(`.band-control[data-band-id="${band.id}"]`);
    if (bandDiv) {
      if (parameter === 'position') {
        // Update frequency slider
        const freqInput = bandDiv.querySelector('input[data-param-type="frequency"]');
        if (freqInput) {
          // Convert linear freq to log position for slider
          const logValue = Math.log10(band.frequency);
          const percent = (logValue - freqInput.logMin) / (freqInput.logMax - freqInput.logMin);
          freqInput.value = percent * (freqInput.max - freqInput.min) + parseFloat(freqInput.min);
          // Update display
          document.getElementById(`freq-value-${band.id}`).textContent = formatFrequency(band.frequency);
        }
        
        // Update gain slider
        const gainInput = bandDiv.querySelector('input[data-param-type="gain"]');
        if (gainInput) {
          gainInput.value = band.gain;
          // Update display
          document.getElementById(`gain-value-${band.id}`).textContent = formatGain(band.gain);
        }
      } else if (parameter === 'q') {
        // Update Q slider
        const qInput = bandDiv.querySelector('input[data-param-type="q"]');
        if (qInput) {
          qInput.value = band.q;
          // Update display
          document.getElementById(`q-value-${band.id}`).textContent = formatQ(band.q);
        }
      }
    }
    
    // Release the flag after a tiny delay
    setTimeout(() => {
        isUpdatingFromVisualizer = false;
    }, 0);
  });
  
  // Listen for final change from graph to send to content script
  document.addEventListener('eq-change-complete', () => {
    sendSettingsToContentScript();
    
    // Update preset selector, now checking reverb too
    const currentPresetId = presetManager.identifyActivePreset(eqSettings.bands, eqSettings.reverb);
    presetSelector.value = currentPresetId;
    presetManager.currentPreset = currentPresetId;
  });
  
  presetNameInput.addEventListener('keyup', (e) => {
    if (e.key === 'Enter') saveCustomPreset();
    else if (e.key === 'Escape') hidePresetModal();
  });
}

/**
 * Toggle the advanced controls panel
 */
function toggleAdvanced() {
  const isExpanded = bandControlsContainer.classList.toggle('expanded');
  bandControlsContainer.classList.toggle('collapsed', !isExpanded);
  toggleAdvancedControls.classList.toggle('expanded', isExpanded);
  
  const toggleIcon = toggleAdvancedControls.querySelector('.toggle-icon');
  if (toggleIcon) {
    toggleIcon.style.transform = isExpanded ? 'rotate(180deg)' : 'rotate(0deg)';
  }
  
  // Save preference
  eqSettings.advancedExpanded = isExpanded;
  chrome.storage.local.set({ eqSettings });
}

/**
 * Load advanced panel state
 */
function loadAdvancedPanelState() {
  if (eqSettings.advancedExpanded) {
    bandControlsContainer.classList.add('expanded');
    bandControlsContainer.classList.remove('collapsed');
    toggleAdvancedControls.classList.add('expanded');
    const toggleIcon = toggleAdvancedControls.querySelector('.toggle-icon');
    if (toggleIcon) {
      toggleIcon.style.transform = 'rotate(180deg)';
    }
  }
}

// --- Utility Functions (from original popup.js) ---
// These are kept here for compatibility, as popup.js itself uses them
// (while eq-visualizer.js uses the ones from utils.js)

function formatFrequency(frequency) {
  if (frequency >= 1000) {
    // Use 'k' to match utils.js
    return `${(frequency / 1000).toFixed(1)}k`;
  }
  // Use 'Hz' to match utils.js
  return `${Math.round(frequency)}Hz`;
}
function formatGain(gain) {
  const prefix = gain > 0 ? '+' : '';
  // Use 'dB' to match utils.js
  return `${prefix}${gain.toFixed(1)}dB`;
}
function formatQ(q) {
  return q.toFixed(1);
}

/**
 * Format a value (0-1) as a percentage
 * (This function is not in the provided utils.js)
 */
function formatPercentage(value) {
  return `${Math.round(value * 100)}%`;
}