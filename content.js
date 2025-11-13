/**
 * EQ for YouTube - Content Script (v3.2 - Reverb Volume Fix)
 *
 * This script is injected at document_idle and handles:
 * 1. (EQ) Finding and capturing the audio from the video element
 * 2. (EQ) Setting up the Web Audio API for real-time audio processing
 * 3. (REVERB) Adding a parallel ConvolverNode for reverb effects
 * 4. (REVERB) Synthetically generating impulse responses for reverb presets
 * 5. (Resumer) Saves and restores video playback position.
 * 6. (Resumer) Adds progress bars to thumbnails.
 * 7. (One Click Copy) Replaces the 'Share' button with a 'Copy' button.
 * 8. (MP3 Download) Adds a "Download MP3" button.
 * 9. (AdBlock Bypass) Detects adblock wall and replaces player.
 *
 * !! IMPORTANT CONFLICT !!
 * The "EQ" (1, 2) and "AdBlock Bypass" (9) scripts are INCOMPATIBLE.
 * - The EQ needs the original <video> element to work.
 * - The AdBlock Bypass *removes* the original <video> element and replaces it with an <iframe>.
 *
 * As a result:
 * - If the AdBlock Bypass is triggered (because YouTube detects an adblocker), the EQ/Reverb will NOT work.
 * - If the AdBlock Bypass is NOT triggered, the EQ/Reverb *will* work.
 */

// =================================================================
// SCRIPT 1: EQ for YouTube & Reverb
// =================================================================

// Audio Context and nodes
let audioContext = null;
let videoElement = null;
let sourceNode = null;
let analyserNode = null;
let eqMasterGainNode = null; // Renamed from gainNode
let filterNodes = [];

// === NEW REVERB NODES ===
let convolverNode = null;
let reverbWetGainNode = null; // Controls how much reverb
let reverbDryGainNode = null; // Controls how much original signal
let reverbMasterGainNode = null; // Mixes wet and dry before output

let isProcessingActive = true;
let currentChannelId = null;
let eqSettings = null; // Will store EQ bands + reverb settings
let isExtensionReady = false;

// Default reverb settings (will be overwritten by storage)
let currentReverbSettings = {
  preset: 'none',
  mix: 0.0, // 0% reverb
  spaciousness: 0.5 // 50% decay
};

// Initialize the extension when the page is fully loaded
window.addEventListener('load', initializeExtension);

// Listen for messages from the popup or background script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  switch (message.action) {
    case 'updateEQ':
      // This message now updates BOTH EQ and Reverb
      updateEqualizerSettings(message.settings);
      sendResponse({ success: true });
      break;
      
    case 'getStatus':
      const status = {
        isReady: isExtensionReady,
        isActive: isProcessingActive,
        channelInfo: getChannelInfo(),
        audioConnected: audioContext !== null
      };
      sendResponse(status);
      break;
      
    case 'toggleEQ':
      toggleEqualizer(message.isActive);
      sendResponse({ success: true, isActive: isProcessingActive });
      break;
      
    case 'getAudioData':
      if (analyserNode) {
        const audioData = getAudioData();
        sendResponse({ success: true, audioData });
      } else {
        sendResponse({ success: false, error: 'Analyzer not ready' });
      }
      break;
      
    case 'resetAudioNodes':
      resetAudioNodes();
      sendResponse({ success: true });
      break;
  }
  return true; // Keep the messaging channel open for async responses
});

/**
 * Initialize the extension and set up audio processing
 */
function initializeExtension() {
  // Try to find the video element repeatedly until found
  const findVideoInterval = setInterval(() => {
    const video = document.querySelector('video');
    if (video && video.src) {
      videoElement = video;
      clearInterval(findVideoInterval);
      setupAudioProcessing();
      detectChannelChanges();
      isExtensionReady = true;
      
      // Send ready message to background
      chrome.runtime.sendMessage({
        type: 'contentReady',
        channelInfo: getChannelInfo()
      });
    }
  }, 1000);
}

/**
 * Get the current YouTube channel information
 */
function getChannelInfo() {
  let channelName = 'Unknown Channel';
  let channelId = null;
  
  // Try to extract channel name and ID from the page
  try {
    // Method 1: From channel link in video info
    const channelLink = document.querySelector('a.yt-simple-endpoint.style-scope.ytd-channel-name');
    if (channelLink) {
      channelName = channelLink.textContent.trim();
      const href = channelLink.getAttribute('href');
      if (href) {
        channelId = href.split('/').pop();
      }
    }
    
    // Method 2: From metadata
    if (!channelId) {
      const metaChannelLink = document.querySelector('link[rel="canonical"]');
      if (metaChannelLink) {
        const url = new URL(metaChannelLink.href);
        const pathParts = url.pathname.split('/');
        if (pathParts.includes('channel')) {
          const idIndex = pathParts.indexOf('channel') + 1;
          if (idIndex < pathParts.length) {
            channelId = pathParts[idIndex];
          }
        }
      }
    }
    
    // Method 3: From video owner renderer
    if (!channelId) {
      const ownerRenderer = document.querySelector('ytd-video-owner-renderer');
      if (ownerRenderer) {
        const channelElement = ownerRenderer.querySelector('#channel-name');
        if (channelElement) {
          channelName = channelElement.textContent.trim();
          const channelLinkElem = ownerRenderer.querySelector('a');
          if (channelLinkElem) {
            const href = channelLinkElem.getAttribute('href');
            if (href) {
              channelId = href.split('/').pop();
            }
          }
        }
      }
    }
  } catch (error) {
    console.error('Error extracting channel info:', error);
  }
  
  // Update current channel ID
  currentChannelId = channelId;
  
  return {
    name: channelName,
    id: channelId
  };
}

/**
 * Set up audio processing using Web Audio API
 */
function setupAudioProcessing() {
  // Check if bypass script has already replaced the player
  if (document.getElementById('youtube-iframe')) {
      console.warn('[EQ] AdBlock Bypass is active. Equalizer will be disabled.');
      return;
  }
  
  try {
    // Create audio context if not already created
    if (!audioContext) {
      audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
    
    // Create source node from video element
    sourceNode = audioContext.createMediaElementSource(videoElement);
    
    // Create analyzer node for visualization
    analyserNode = audioContext.createAnalyser();
    analyserNode.fftSize = 2048;
    analyserNode.smoothingTimeConstant = 0.8;
    
    // Create master gain node (for EQ)
    eqMasterGainNode = audioContext.createGain();
    eqMasterGainNode.gain.value = 1.0;
    
    // Create 6 filter nodes (one for each band)
    for (let i = 0; i < 6; i++) {
      const filterNode = audioContext.createBiquadFilter();
      
      // Set filter type based on position
      if (i === 0) {
        filterNode.type = 'lowshelf';
      } else if (i === 5) {
        filterNode.type = 'highshelf';
      } else {
        filterNode.type = 'peaking';
      }
      
      // Set initial filter values
      filterNode.gain.value = 0;
      filterNode.Q.value = 1.0;
      
      // Default frequencies spread logarithmically
      const defaultFrequencies = [60, 250, 1000, 4000, 8000, 16000];
      filterNode.frequency.value = defaultFrequencies[i];
      
      filterNodes.push(filterNode);
    }
    
    // === NEW REVERB NODES ===
    convolverNode = audioContext.createConvolver();
    reverbWetGainNode = audioContext.createGain();
    reverbDryGainNode = audioContext.createGain();
    reverbMasterGainNode = audioContext.createGain(); // Final mix
    
    // Set default reverb gains (initially 0% reverb, 100% dry)
    reverbWetGainNode.gain.value = 0.0;
    // [FIX #1] Set dry gain to 1.0 (100%) by default.
    reverbDryGainNode.gain.value = 1.0; 

    // === RE-WIRE AUDIO CHAIN ===
    // source -> EQ filters -> eqMasterGain
    sourceNode.connect(filterNodes[0]);
    for (let i = 0; i < filterNodes.length - 1; i++) {
      filterNodes[i].connect(filterNodes[i + 1]);
    }
    filterNodes[filterNodes.length - 1].connect(eqMasterGainNode);
    
    // eqMasterGain splits into WET and DRY paths
    
    // DRY path: eqMasterGain -> reverbDryGain -> reverbMasterGain
    eqMasterGainNode.connect(reverbDryGainNode);
    reverbDryGainNode.connect(reverbMasterGainNode);
    
    // WET path: eqMasterGain -> convolverNode -> reverbWetGain -> reverbMasterGain
    eqMasterGainNode.connect(convolverNode);
    convolverNode.connect(reverbWetGainNode);
    reverbWetGainNode.connect(reverbMasterGainNode);
    
    // Final mixed signal goes to analyser and destination
    reverbMasterGainNode.connect(analyserNode);
    analyserNode.connect(audioContext.destination);
    
    // Load settings after connecting
    loadChannelSettings();
    
  } catch (error) {
    console.error('Error setting up audio processing:', error);
    isExtensionReady = false;
  }
}

/**
 * Update equalizer settings based on the provided configuration
 */
function updateEqualizerSettings(settings) {
  if (!isExtensionReady || !filterNodes.length) return;
  
  eqSettings = settings;
  const bands = settings.bands;
  
  // Apply changes to each filter node
  bands.forEach((band, index) => {
    if (index < filterNodes.length) {
      const filter = filterNodes[index];
      
      // Update filter parameters
      filter.frequency.value = band.frequency;
      
      // Handle band on/off state
      if (band.isActive === false) {
        filter.gain.value = 0;
      } else {
        filter.gain.value = band.gain;
      }
      
      // Only set Q for peaking filters (not the first and last)
      if (index > 0 && index < 5) {
        filter.Q.value = band.q;
      }
    }
  });

  // === NEW REVERB LOGIC ===
  // Check if reverb settings are included and update them
  if (settings.reverb) {
    updateReverbSettings(settings.reverb);
  }
  
  // Save settings for current channel
  if (currentChannelId) {
    saveChannelSettings(settings); // This now saves EQ + Reverb
  }
}

/**
 * Update reverb settings (mix, spaciousness, preset)
 * This is called by updateEqualizerSettings
 */
function updateReverbSettings(reverbSettings) {
  if (!isExtensionReady || !audioContext || !convolverNode || !reverbWetGainNode || !reverbDryGainNode) {
    return;
  }

  // Check if we need to generate a new impulse response
  const irChanged = 
    reverbSettings.preset !== currentReverbSettings.preset ||
    reverbSettings.spaciousness !== currentReverbSettings.spaciousness;

  // Update mix (wet/dry) - this can change frequently
  currentReverbSettings.mix = reverbSettings.mix || 0.0;
  
  // Use a curve for a more natural mix slider
  reverbWetGainNode.gain.value = currentReverbSettings.mix;
  
  // [FIX #2] This is the core of the fix.
  // Instead of cutting the dry signal by 0.75 * mix, we now only cut it by 0.33 * mix.
  // This keeps the original "dry" signal much, much louder,
  // preventing the "volume drop" feeling.
  reverbDryGainNode.gain.value = 1.0 - (currentReverbSettings.mix * 0.33);

  // Update preset and spaciousness (generate new IR) - this is expensive
  if (irChanged) {
    currentReverbSettings.preset = reverbSettings.preset || 'none';
    currentReverbSettings.spaciousness = reverbSettings.spaciousness || 0.5;
    
    if (currentReverbSettings.preset === 'none' || currentReverbSettings.mix === 0) {
      // Set buffer to null to disable convolution
       convolverNode.buffer = null;
    } else {
      // Generate and apply new impulse response
      try {
        const impulseBuffer = createSyntheticImpulseResponse(
          audioContext,
          currentReverbSettings.preset,
          currentReverbSettings.spaciousness
        );
        convolverNode.buffer = impulseBuffer;
      } catch (e) {
        console.error("[EQ] Error generating impulse response:", e);
        convolverNode.buffer = null;
      }
    }
  }
}

/**
 * Generates a synthetic impulse response for the ConvolverNode
 * @param {AudioContext} audioContext
 * @param {string} preset - 'studio', 'live', 'theater', 'hall', 'stadium'
 * @param {number} spaciousness - 0.0 to 1.0, controls decay time
 * @returns {AudioBuffer}
 */
function createSyntheticImpulseResponse(audioContext, preset, spaciousness) {
  const sampleRate = audioContext.sampleRate;
  
  // Map spaciousness (0-1) to decay time (0.5s to 4.5s)
  let baseDecayTime = 0.5 + (spaciousness * 4.0);
  
  // Apply preset multipliers
  switch(preset) {
    case 'studio':
      baseDecayTime *= 0.8;
      break;
    case 'live':
      baseDecayTime *= 1.2;
      break;
    case 'theater':
      baseDecayTime *= 1.8;
      break;
    case 'hall':
      baseDecayTime *= 2.5;
      break;
    case 'stadium':
      baseDecayTime *= 4.0;
      break;
    default:
      baseDecayTime *= 1.0;
  }
  
  // Ensure decay time is within reasonable bounds
  const decayTime = Math.max(0.1, Math.min(baseDecayTime, 6.0));
  const totalSamples = Math.floor(sampleRate * decayTime);
  
  if (totalSamples <= 0) {
    return audioContext.createBuffer(2, 1, sampleRate); // Return tiny empty buffer
  }
  
  const impulseBuffer = audioContext.createBuffer(2, totalSamples, sampleRate);
  const leftChannel = impulseBuffer.getChannelData(0);
  const rightChannel = impulseBuffer.getChannelData(1);

  for (let i = 0; i < totalSamples; i++) {
    // Simple exponential decay (using a power curve for a more natural tail)
    const decay = Math.pow(1 - (i / totalSamples), 3.0);
    
    // Generate random noise
    const noise = (Math.random() * 2 - 1);
    
    // Apply decay to noise
    // We use slightly different noise for left/right to create a stereo feel
    leftChannel[i] = noise * decay;
    rightChannel[i] = (Math.random() * 2 - 1) * decay;
  }

  return impulseBuffer;
}


/**
 * Toggle the equalizer on and off
 */
function toggleEqualizer(isActive) {
  isProcessingActive = isActive;
  
  if (!isExtensionReady || !sourceNode) return;
  
  try {
      if (isProcessingActive) {
        // Reactivate EQ
        sourceNode.disconnect();
        sourceNode.connect(filterNodes[0]); // Connects to start of EQ+Reverb chain
      } else {
        // Bypass all filters and reverb
        sourceNode.disconnect();
        sourceNode.connect(analyserNode); // Connects directly to analyser
        // analyserNode is already connected to destination
      }
  } catch (e) {
      console.error('[EQ] Error toggling EQ:', e);
  }
}

/**
 * Get current audio data for visualization
 */
function getAudioData() {
  if (!analyserNode) return null;
  
  const bufferLength = analyserNode.frequencyBinCount;
  const dataArray = new Uint8Array(bufferLength);
  analyserNode.getByteFrequencyData(dataArray);
  
  return {
    dataArray: Array.from(dataArray),
    bufferLength
  };
}

/**
 * Reset and recreate audio nodes
 */
function resetAudioNodes() {
  if (audioContext) {
    // Disconnect all nodes
    if (sourceNode) sourceNode.disconnect();
    filterNodes.forEach(node => node.disconnect());
    if (eqMasterGainNode) eqMasterGainNode.disconnect();
    if (convolverNode) convolverNode.disconnect();
    if (reverbWetGainNode) reverbWetGainNode.disconnect();
    if (reverbDryGainNode) reverbDryGainNode.disconnect();
    if (reverbMasterGainNode) reverbMasterGainNode.disconnect();
    if (analyserNode) analyserNode.disconnect();
    
    // Clear references
    filterNodes = [];
    sourceNode = null;
    eqMasterGainNode = null;
    analyserNode = null;
    convolverNode = null;
    reverbWetGainNode = null;
    reverbDryGainNode = null;
    reverbMasterGainNode = null;
    
    // Re-initialize audio processing
    setupAudioProcessing();
  }
}

/**
 * Monitor for channel changes
 */
function detectChannelChanges() {
  // Check for URL changes which could indicate channel change
  let currentUrl = window.location.href;
  
  setInterval(() => {
    if (currentUrl !== window.location.href) {
      currentUrl = window.location.href;
      
      // Wait for the page to load new content
      setTimeout(() => {
        const newChannelInfo = getChannelInfo();
        
        // If channel has changed, load appropriate settings
        if (newChannelInfo.id !== currentChannelId) {
          currentChannelId = newChannelInfo.id;
          loadChannelSettings();
          
          // Notify popup of channel change
          chrome.runtime.sendMessage({
            type: 'channelChanged',
            channelInfo: newChannelInfo
          });
        }
      }, 1500);
    }
  }, 1000);
}

/**
 * Load channel-specific EQ settings
 */
function loadChannelSettings() {
  if (!currentChannelId) {
    // No channel ID, try to load global settings
    chrome.storage.local.get('eqSettings', (result) => {
        if (result.eqSettings) {
            updateEqualizerSettings(result.eqSettings);
        }
    });
    return;
  }
  
  chrome.storage.local.get('eqSettings', (result) => {
    if (result.eqSettings) {
      const globalSettings = result.eqSettings;
      const channelSettings = globalSettings.channelSettings || {};
      
      let settingsToApply = globalSettings; // Default to global
      
      // Check if we have settings for this channel
      if (channelSettings[currentChannelId]) {
        settingsToApply = channelSettings[currentChannelId];
      }
      
      // Apply settings (this will now apply EQ *and* Reverb)
      updateEqualizerSettings(settingsToApply);
    }
  });
}

/**
 * Save channel-specific EQ settings
 */
function saveChannelSettings(settings) {
  if (!currentChannelId) return;
  
  chrome.storage.local.get('eqSettings', (result) => {
    if (result.eqSettings) {
      const updatedSettings = { ...result.eqSettings };
      
      // Initialize channelSettings if it doesn't exist
      if (!updatedSettings.channelSettings) {
        updatedSettings.channelSettings = {};
      }
      
      // Save current settings for this channel
      updatedSettings.channelSettings[currentChannelId] = {
        ...settings,
        channelInfo: getChannelInfo()
      };
      
      // Update storage
      chrome.storage.local.set({ eqSettings: updatedSettings });
    }
  });
}


// =================================================================
// SCRIPT 2: "Youtube - Resumer"
// =================================================================
(function() {
    // Storage helper functions to replace GM.setValue and GM.getValue
    async function resumer_GM_setValue(key, value) {
        try {
            await chrome.storage.local.set({["resumer_" + key]: value});
        } catch (e) {
            console.error('[Resumer] Error setting value:', e);
        }
    }

    async function resumer_GM_getValue(key) {
        try {
            const result = await chrome.storage.local.get("resumer_" + key);
            return result["resumer_" + key];
        } catch (e) {
            console.error('[Resumer] Error getting value:', e);
            return null;
        }
    }

    function resumer_l(...args){
        console.log('[Resumer]', ...args)
    }

    function resumer_videoId(url=document.URL){
        try {
            return new URL(url).searchParams.get('v');
        } catch (e) {
            return null;
        }
    }

    let resumer_lastTimeInSeconds;
    async function resumer_save(video, id){
        const seconds = Math.floor(video.currentTime)
        if(resumer_lastTimeInSeconds != seconds){ // save less often
            let completion = video.currentTime / video.duration
            await resumer_GM_setValue(id, video.currentTime)
            await resumer_GM_setValue(id + '-completion', completion)
        }
        resumer_lastTimeInSeconds = seconds
    }

    function resumer_findVideo(onVideoFound){
        const observer = new MutationObserver((mutations, observer) => {
            // Keep trying to find video
            let video = document.querySelector('video.video-stream')
            if(video){
                onVideoFound(video)
                observer.disconnect()
            }
        })
        observer.observe(document, {childList:true, subtree:true})
    }


    let resumer_id = resumer_videoId() //if you use the miniplayer the url no longer includes the video id
    function resumer_listen(video){
        let lastSrc

        async function handleTimeUpdate(){
            if(video.src && !isNaN(video.duration)){
                if(resumer_id){
                    await resumer_save(video, resumer_id)
                    lastSrc = video.src
                }else if(video.src === lastSrc){
                    await resumer_save(video, resumer_lastId)
                }
            }
        }

        video.addEventListener('timeupdate', handleTimeUpdate)
        return () => {
            video.removeEventListener('timeupdate', handleTimeUpdate)
        }
    }

    async function resumer_resume(video){
        resumer_id = resumer_videoId()
        if (!resumer_id) return;
        
        let lastTime = await resumer_GM_getValue(resumer_id)
        if(lastTime){
            if(lastTime < video.duration - 1){
              resumer_l('resuming', resumer_id, video.currentTime, lastTime)
              video.currentTime = lastTime
            }else{
              resumer_l('nearly complete, skipping resume for', resumer_id);
            }
        }else{
            resumer_l('new video', video.currentTime)
        }
    }

    function resumer_cleanUrl(){
        try {
            let url = new URL(document.URL)
            url.searchParams.delete('t')
            window.history.replaceState(null, null, url)
        } catch (e) {
            console.warn('[Resumer] Could not clean URL', e);
        }
    }

    let resumer_lastId // don't resume if going back to same page from miniplayer

    document.addEventListener("yt-navigate-finish", () => {
        const newVideoId = resumer_videoId();
        resumer_l('navigate-finish', resumer_lastId, newVideoId);
        
        if(newVideoId && resumer_lastId !== newVideoId) {
            resumer_lastId = newVideoId;
            resumer_cleanUrl();

            let removeListeners;
            resumer_findVideo(video => {
                resumer_resume(video);
                if(removeListeners) removeListeners();
                removeListeners = resumer_listen(video);
            })
        }
    });

    function resumer_addProgressBar(thumbnail, completion){
        let overlays = thumbnail.querySelector('#overlays')
        if (!overlays) return;

        let existingProgressBar = thumbnail.querySelector('ytd-thumbnail-overlay-resume-playback-renderer')
        if(!existingProgressBar) {
            let parent = document.createElement('div')
            parent.innerHTML = `
            <ytd-thumbnail-overlay-resume-playback-renderer class="style-scope ytd-thumbnail">
                 <div id="progress" class="style-scope ytd-thumbnail-overlay-resume-playback-renderer" style="width: 100%; height: 4px; background-color: #F00;"></div>
            </ytd-thumbnail-overlay-resume-playback-renderer>
            `
            // Apply styles to the renderer itself to position at bottom
            const renderer = parent.children[0];
            renderer.style.position = 'absolute';
            renderer.style.bottom = '0';
            renderer.style.left = '0';
            renderer.style.width = '100%';
            renderer.style.height = '4px';
            overlays.appendChild(renderer);
        }

        let progress = overlays.querySelector('#progress')
        if (!progress) return;

        let width = parseInt(completion * 100)
        progress.style.width = `${width}%`
        progress.style.backgroundColor = 'red' // Use red to match YouTube's default
    }

    function resumer_progressBars(){
        const observer = new MutationObserver(async (mutations, observer) => {
            for(let mutation of mutations){
                if(mutation.addedNodes.length > 0) {
                    let thumbnails = mutation.target.querySelectorAll('a.ytd-thumbnail')
                    for(let thumbnail of thumbnails){
                        let href = thumbnail.href
                        if(href) {
                            let id = resumer_videoId(href)
                            if (id) {
                                let completion = await resumer_GM_getValue(id + '-completion')
                                if(completion && completion > 0.05 && completion < 0.95) { // Only show for partially watched
                                    resumer_addProgressBar(thumbnail, completion)
                                }
                            }
                        }
                    }
                }
            }
        })
        observer.observe(document, {childList:true, subtree:true})
    }

    resumer_progressBars();
})();


// =================================================================
// SCRIPT 3: "One Click Copy on YouTube"
// =================================================================
(function() {
    function occ_onUrlChange() {
      if (!location.pathname.startsWith('/watch')) {
        return;
      }
      console.log('[OneClickCopy] Processing', location.href);

      var intv = setInterval(function() {
        const svgs = document.querySelectorAll('#actions yt-button-view-model button[aria-label="Share"] svg, #actions-inner yt-button-view-model button[aria-label="Share"] svg');
        if (svgs.length < 1) {
          return false;
        }
        
        clearInterval(intv);
        console.log('[OneClickCopy] Replacing the share button with a copy button.');
        const btn = document.querySelector('#actions yt-button-view-model button[aria-label="Share"], #actions-inner yt-button-view-model button[aria-label="Share"]');
        if (!btn) return;

        btn.ariaLabel = 'Copy';
        
        const textElement = btn.getElementsByClassName("yt-spec-button-shape-next__button-text-content")[0];
        if (textElement) {
            textElement.innerHTML = 'Copy';
        }

        const svg = svgs[0];
        svg.innerHTML = '<path fill-rule="evenodd" d="M21 8a3 3 0 0 0-3-3h-8a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3V8Zm-2 0a1 1 0 0 0-1-1h-8a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V8Z" clip-rule="evenodd"/>' +
                        '<path d="M6 3h10a1 1 0 1 0 0-2H6a3 3 0 0 0-3 3v14a1 1 0 1 0 2 0V4a1 1 0 0 1 1-1Z"/>';

        const urlParams = new URLSearchParams(window.location.search);
        const videoID = urlParams.get('v');
        const url = 'https://youtu.be/' + videoID;
        
        const newBtn = btn.cloneNode(true);
        btn.parentNode.replaceChild(newBtn, btn);

        newBtn.onclick = function(e) {
          e.preventDefault();
          e.stopPropagation();

          navigator.clipboard.writeText(url).then(() => {
              console.log('[OneClickCopy] Copied video url to clipboard!');
              const textEl = newBtn.getElementsByClassName("yt-spec-button-shape-next__button-text-content")[0];
              if (textEl) { textEl.innerHTML = "Copied!"; }
              setTimeout(function() {
                  if (textEl) { textEl.innerHTML = "Copy"; }
              }, 1000);
          }).catch(err => {
              console.error('[OneClickCopy] Failed to copy: ', err);
          });
        };
      }, 100);
    }

    occ_onUrlChange();
    document.addEventListener('yt-navigate-finish', occ_onUrlChange);
})();


// =================================================================
// SCRIPT 4: "Youtube MP3 download button"
// =================================================================
(function() {
    const mp3_API    = 'https://ytmp3.as/#';
    const mp3_BTN_ID = 'dwnldBtn';

    function mp3_injectStyle() {
        const css = `
          #${mp3_BTN_ID} {
            background: #0F0F0F;
            color: #FFF;
            border: 1px solid rgba(255,255,255,.25);
            margin-left: 8px;
            margin-right: 8px;
            padding: 0 16px;
            border-radius: 18px;
            font: 500 14px/normal Roboto,Noto,sans-serif;
            display: inline-flex;
            align-items: center;
            height: 36px;
            text-decoration: none;
            white-space: nowrap;
            flex: 0 0 auto;
            position: relative;
            z-index: 1;
            pointer-events: auto;
            cursor: pointer;
          }
          #${mp3_BTN_ID}:hover {
            background: #3F3F3F;
            border-color: #3F3F3F;
          }
          /* Dark theme support */
          html[dark] #${mp3_BTN_ID} {
             background: #272727;
             border-color: rgba(255,255,255,0.1);
          }
          html[dark] #${mp3_BTN_ID}:hover {
             background: #3F3F3F;
             border-color: #3F3F3F;
          }
        `;
        const style = document.createElement('style');
        style.type = 'text/css';
        style.textContent = css;
        document.head.appendChild(style);
    }

    const mp3_getVid  = () => ((/v=([\w-]{11})|shorts\/([\w-]{11})/i.exec(location.href)||[]).slice(1).find(Boolean)) || '';
    const mp3_makeUrl = () => mp3_API + mp3_getVid() + '/mp3';

    const mp3_findActions = () => {
        const sels = [
          'ytd-watch-metadata #actions-inner #top-level-buttons-computed',
          'ytd-watch-metadata #top-level-buttons-computed',
          'ytd-watch-metadata #actions-inner #actions',
          'ytd-watch-metadata #actions',
          '#actions-inner #top-level-buttons-computed',
          '#actions-inner #actions',
          '#top-level-buttons-computed',
          '#actions'
        ];
        for (const s of sels) {
          const el = document.querySelector(s);
          if (el) return el;
        }
        return null;
    };

    const mp3_findShare = (actions) => {
        if (!actions) return null;
        // Find Share *or* our "Copy" button
        const nodes = [...actions.querySelectorAll('ytd-button-renderer,button,a,yt-button-shape')];
        return nodes.find(n => {
          const aria = (n.getAttribute?.('aria-label') || '').toLowerCase();
          return /share/.test(aria) || /copy/.test(aria);
        }) || null;
    };

    function mp3_placeOnce(){
        if (!location.pathname.startsWith('/watch')) return false;

        const actions = mp3_findActions();
        if (!actions) return false;

        const share = mp3_findShare(actions);
        if (!share) return false;

        const dups = [...document.querySelectorAll(`#${mp3_BTN_ID}`)];
        if (dups.length > 1) dups.slice(1).forEach(n=>n.remove());

        let a = document.getElementById(mp3_BTN_ID);
        if (!a) {
          a = document.createElement('a');
          a.id = mp3_BTN_ID;
          a.textContent = 'Download MP3';
          a.target = '_blank';
          a.rel = 'noopener';
          a.addEventListener('click', (e)=>{
            const href = a.getAttribute('href');
            if (!href) { e.preventDefault(); window.open(mp3_makeUrl(), '_blank', 'noopener'); }
          }, true);
        }
        a.href = mp3_makeUrl();

        if (share.nextElementSibling !== a) {
          share.insertAdjacentElement('afterend', a);
        }
        return true;
    }

    function mp3_init(){
        let tries = 0;
        const tick = () => {
          const ok = mp3_placeOnce();
          tries++;
          if (!ok && tries < 20) setTimeout(tick, 250);
        };
        tick();
    }

    mp3_injectStyle();
    mp3_init();
    window.addEventListener('yt-navigate-finish', mp3_init);
    window.addEventListener('yt-page-data-updated', mp3_init);
})();