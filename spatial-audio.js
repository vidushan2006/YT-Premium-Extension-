/**
 * EQ for YouTube - New Spatial Audio Engine (v1.0)
 *
 * This module replaces the basic "reverb" system with an advanced
 * spatial audio processor designed to create an "out-of-head"
 * speaker simulation effect.
 *
 * It combines two techniques:
 * 1. A "Bauer" binaural crosstalk circuit to spatialize the stereo image.
 * 2. A synthetic convolution reverb to simulate a listening room environment.
 *
 * This class is intended to be instantiated and used within the
 * content script, where the main AudioContext lives.
 */
class SpatialAudioEffect {
  /**
   * Creates an instance of the SpatialAudioEffect.
   * @param {AudioContext} audioContext - The main Web Audio API context.
   */
  constructor(audioContext) {
    this.ctx = audioContext;

    // --- Master Nodes ---
    // Input node: (Stereo)
    this.input = this.ctx.createGain();
    // Output node: (Stereo)
    this.output = this.ctx.createGain();
    // Wet/Dry mix nodes
    this.dryMix = this.ctx.createGain();
    this.wetMix = this.ctx.createGain();

    // --- Crosstalk (Binaural) Circuit ---
    this.crosstalkInput = this.ctx.createGain();
    const splitter = this.ctx.createChannelSplitter(2);
    const merger = this.ctx.createChannelMerger(2);

    // Filters to simulate head shadow (dampens high frequencies)
    this.lowpassL = this.ctx.createBiquadFilter();
    this.lowpassL.type = 'lowpass';
    this.lowpassL.frequency.value = 3000; // 3kHz
    this.lowpassR = this.ctx.createBiquadFilter();
    this.lowpassR.type = 'lowpass';
    this.lowpassR.frequency.value = 3000;

    // Delays to simulate distance from L->Right Ear and R->Left Ear
    this.delayL = this.ctx.createDelay(0.01); // 10ms max
    this.delayR = this.ctx.createDelay(0.01);

    // Gain nodes to control the *amount* of crosstalk
    this.crosstalkGainL = this.ctx.createGain();
    this.crosstalkGainR = this.ctx.createGain();

    // --- Room (Convolution) Reverb ---
    this.reverbInput = this.ctx.createGain();
    this.reverbNode = this.ctx.createConvolver();
    this.reverbMix = this.ctx.createGain();

    // --- Routing ---

    // 1. Master Dry/Wet Mix
    this.input.connect(this.dryMix);
    this.input.connect(this.wetMix);
    this.dryMix.connect(this.output);
    this.wetMix.connect(this.output);

    // 2. Wet Signal Path (parallel crosstalk and reverb)
    this.wetMix.connect(this.crosstalkInput);
    this.wetMix.connect(this.reverbInput);

    // 3. Reverb Path
    this.reverbInput.connect(this.reverbNode);
    this.reverbNode.connect(this.reverbMix);
    this.reverbMix.connect(this.output); // Reverb is stereo, mix straight to output

    // 4. Crosstalk Path
    this.crosstalkInput.connect(splitter);
    
    // Left Channel -> Right Crosstalk
    // L_in -> L_out (dry path already handled)
    // L_in -> Filter -> Delay -> Gain -> R_out (crosstalk)
    splitter.connect(this.lowpassR, 0, 0);   // L (0) -> lowpassR
    this.lowpassR.connect(this.delayR);
    this.delayR.connect(this.crosstalkGainR);
    this.crosstalkGainR.connect(merger, 0, 1); // Connect to Right (1)

    // Right Channel -> Left Crosstalk
    // R_in -> R_out (dry path already handled)
    // R_in -> Filter -> Delay -> Gain -> L_out (crosstalk)
    splitter.connect(this.lowpassL, 1, 0);   // R (1) -> lowpassL
    this.lowpassL.connect(this.delayL);
    this.delayL.connect(this.crosstalkGainL);
    this.crosstalkGainL.connect(merger, 0, 0); // Connect to Left (0)

    // Connect the crosstalk merger to the output
    merger.connect(this.output);

    // --- Initial Settings ---
    this.updateSettings({ mix: 0.0, width: 0.0 });
    // Build an initial silent buffer
    this._buildImpulseResponse(0.0);
  }

  /**
   * Updates the spatial effect parameters.
   * @param {object} settings
   * @param {number} settings.mix - The wet/dry mix (0.0 to 1.0)
   * @param {number} settings.width - The spatial width (0.0 to 1.0)
   */
  updateSettings({ mix, width }) {
    const now = this.ctx.currentTime;
    
    // 1. Update Master Wet/Dry Mix
    // We use setTargetAtTime for smooth, click-free transitions
    this.dryMix.gain.setTargetAtTime(1.0 - mix, now, 0.01);
    this.wetMix.gain.setTargetAtTime(mix, now, 0.01);

    // 2. Update Crosstalk Parameters
    // Map 'width' to delay and gain
    // Delay: 0ms to 1ms (0.001s). This simulates the time for sound to travel around the head.
    const delayTime = width * 0.001;
    // Gain: 0 to -6dB (0.5). This is the volume of the crosstalk.
    const crosstalkLevel = width * 0.5;

    this.delayL.delayTime.setTargetAtTime(delayTime, now, 0.02);
    this.delayR.delayTime.setTargetAtTime(delayTime, now, 0.02);
    this.crosstalkGainL.gain.setTargetAtTime(crosstalkLevel, now, 0.02);
    this.crosstalkGainR.gain.setTargetAtTime(crosstalkLevel, now, 0.02);

    // 3. Update Reverb Parameters
    // We will rebuild the synthetic impulse response based on width
    // We only rebuild if width > 0 and mix > 0
    if (mix > 0 && width > 0) {
      if (this.rebuildTimeout) {
        clearTimeout(this.rebuildTimeout);
      }
      // Debounce the IR rebuild as it's expensive
      this.rebuildTimeout = setTimeout(() => {
        this._buildImpulseResponse(width);
      }, 100);
    }
    
    // The "reverb" part of the width. More width = more reverb mix.
    const reverbLevel = width * 0.4; // Reverb is more subtle
    this.reverbMix.gain.setTargetAtTime(reverbLevel, now, 0.02);
  }

  /**
   * Generates a synthetic stereo impulse response for the convolver.
   * This simulates a simple room environment.
   * @param {number} width - The width (0.0 to 1.0), which controls decay.
   * @private
   */
  _buildImpulseResponse(width) {
    const rate = this.ctx.sampleRate;
    // Decay time: 0.1s to 1.5s
    const decayTime = 0.1 + width * 1.4;
    const length = Math.floor(rate * decayTime);
    
    // Create a minimal buffer if length is 0 to avoid errors
    if (length <= 0) {
        const minBuffer = this.ctx.createBuffer(2, 1, rate);
        this.reverbNode.buffer = minBuffer;
        return;
    }
    
    const impulse = this.ctx.createBuffer(2, length, rate);
    const left = impulse.getChannelData(0);
    const right = impulse.getChannelData(1);

    for (let i = 0; i < length; i++) {
      // Calculate decay
      const t = i / length;
      const decay = Math.pow(1 - t, 2); // Exponential decay curve

      // Generate stereo noise
      const randL = Math.random() * 2 - 1;
      const randR = Math.random() * 2 - 1;
      
      // Stereo width simulation:
      // More width = more difference between L/R
      const stereoSeparation = 0.1 + width * 0.9;
      
      // Simple stereo-izing of the noise
      left[i] = (randL * (1 + stereoSeparation) + randR * (1 - stereoSeparation)) * decay * 0.5;
      right[i] = (randR * (1 + stereoSeparation) + randL * (1 - stereoSeparation)) * decay * 0.5;
    }

    this.reverbNode.buffer = impulse;
  }

  /**
   * Connect the effect to the audio graph.
   * @param {AudioNode} destination - The node to connect the output to.
   */
  connect(destination) {
    this.output.connect(destination);
  }

  /**
   * Disconnect the effect from the audio graph.
   */
  disconnect() {
    this.output.disconnect();
  }
}