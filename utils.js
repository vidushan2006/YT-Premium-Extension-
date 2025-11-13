/**
 * EQ for YouTube - Utility Functions (Reworked)
 * * Common utilities used across the extension
 */

/**
 * Convert a frequency value to a logarithmic x-coordinate for visualization
 */
function frequencyToX(frequency, minFreq = 20, maxFreq = 20000, minX = 30, maxX = 550) {
  const logMin = Math.log10(minFreq);
  const logMax = Math.log10(maxFreq);
  const percentX = (Math.log10(frequency) - logMin) / (logMax - logMin);
  return minX + percentX * (maxX - minX);
}

/**
 * Convert an x-coordinate to a frequency value
 */
function xToFrequency(x, minFreq = 20, maxFreq = 20000, minX = 30, maxX = 550) {
  x = Math.max(minX, Math.min(maxX, x));
  const logMin = Math.log10(minFreq);
  const logMax = Math.log10(maxFreq);
  const percentX = (x - minX) / (maxX - minX);
  return Math.pow(10, logMin + percentX * (logMax - logMin));
}

/**
 * Convert a gain value to a y-coordinate
 */
function gainToY(gain, minGain = -12, maxGain = 12, minY = 180, maxY = 20) {
  const percentY = (gain - minGain) / (maxGain - minGain);
  return minY - percentY * (minY - maxY);
}

/**
 * Convert a y-coordinate to a gain value
 */
function yToGain(y, minGain = -12, maxGain = 12, minY = 180, maxY = 20) {
  y = Math.max(maxY, Math.min(minY, y));
  const percentY = (minY - y) / (minY - maxY);
  return minGain + percentY * (maxGain - minGain);
}

/**
 * [NEW] Convert a logarithmic value to a linear 0-1 percentage
 * @param {number} value - The log value (e.g., 1000)
 * @param {number} min - The min log value (e.g., 20)
 * @param {number} max - The max log value (e.g., 20000)
 * @returns {number} A percentage from 0 to 1
 */
function logToLinearPercent(value, min, max) {
  const logMin = Math.log10(min);
  const logMax = Math.log10(max);
  const logVal = Math.log10(value);
  return (logVal - logMin) / (logMax - logMin);
}

/**
 * [NEW] Convert a linear 0-1 percentage to a logarithmic value
 * @param {number} percent - A percentage from 0 to 1
 * @param {number} min - The min log value (e.g., 20)
 * @param {number} max - The max log value (e.g., 20000)
 * @returns {number} The log value (e.g., 1000)
 */
function linearPercentToLog(percent, min, max) {
  const logMin = Math.log10(min);
  const logMax = Math.log10(max);
  return Math.pow(10, logMin + percent * (logMax - logMin));
}

/**
 * Format a frequency value for display
 */
function formatFrequency(frequency) {
  if (frequency >= 1000) {
    return `${(frequency / 1000).toFixed(1)}k`;
  }
  return `${Math.round(frequency)}Hz`;
}

/**
 * Format a gain value for display
 */
function formatGain(gain) {
  const prefix = gain > 0 ? '+' : '';
  return `${prefix}${gain.toFixed(1)}dB`;
}

/**
 * Format a Q value for display
 */
function formatQ(q) {
  return q.toFixed(1);
}

/**
 * Calculate the EQ response curve based on filter parameters
 * @returns {string} SVG path data for the response curve
 */
function calculateEQResponse(bands, minFreq = 20, maxFreq = 20000, minX = 30, maxX = 550) {
  const samplePoints = 200;
  const nyquist = 22050; // Half of standard 44.1kHz sample rate
  const points = [];
  const zeroDbY = gainToY(0); // [FIX] Get the 0dB line Y-coordinate

  for (let i = 0; i <= samplePoints; i++) {
    const percentX = i / samplePoints;
    const frequency = linearPercentToLog(percentX, minFreq, maxFreq);
    const x = minX + percentX * (maxX - minX);
    
    let totalGain = 0;
    
    bands.forEach(band => {
      if (!band.isActive) return;
      
      const A = Math.pow(10, band.gain / 40);
      const w0 = 2 * Math.PI * band.frequency / nyquist;
      const alpha = Math.sin(w0) / (2 * band.q);
      
      // Calculate frequency response for this filter
      // This is a simplified gain calculation
      let gainAtFreq;
      
      if (band.id === 1) { // Lowshelf
        gainAtFreq = biquadFilterGain(band, frequency, nyquist);
      } else if (band.id === 6) { // Highshelf
        gainAtFreq = biquadFilterGain(band, frequency, nyquist);
      } else { // Peaking
        gainAtFreq = biquadFilterGain(band, frequency, nyquist);
      }
      
      totalGain += gainAtFreq;
    });

    // Clamp total gain to bounds
    totalGain = Math.max(-12, Math.min(12, totalGain));
    const y = gainToY(totalGain);
    points.push({ x, y });
  }
  
  // Generate SVG path data
  let pathData = `M${points[0].x},${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    pathData += ` L${points[i].x},${points[i].y}`;
  }
  
  // [FIX] Close the path to the 0dB line (y=100)
  pathData += ` L${maxX},${zeroDbY} L${minX},${zeroDbY} Z`;
  
  return pathData;
}

/**
 * A more accurate (but still approx.) gain calculation
 */
function biquadFilterGain(band, freq, sampleRate) {
    const w0 = 2 * Math.PI * band.frequency / sampleRate;
    const w = 2 * Math.PI * freq / sampleRate;
    const alpha = Math.sin(w0) / (2 * band.q);
    const A = Math.pow(10, band.gain / 40);

    let b0, b1, b2, a0, a1, a2;

    if (band.id === 1) { // Lowshelf
        b0 = A * ((A + 1) - (A - 1) * Math.cos(w0) + 2 * Math.sqrt(A) * alpha);
        b1 = 2 * A * ((A - 1) - (A + 1) * Math.cos(w0));
        b2 = A * ((A + 1) - (A - 1) * Math.cos(w0) - 2 * Math.sqrt(A) * alpha);
        a0 = (A + 1) + (A - 1) * Math.cos(w0) + 2 * Math.sqrt(A) * alpha;
        a1 = -2 * ((A - 1) + (A + 1) * Math.cos(w0));
        a2 = (A + 1) + (A - 1) * Math.cos(w0) - 2 * Math.sqrt(A) * alpha;
    } else if (band.id === 6) { // Highshelf
        b0 = A * ((A + 1) + (A - 1) * Math.cos(w0) + 2 * Math.sqrt(A) * alpha);
        b1 = -2 * A * ((A - 1) + (A + 1) * Math.cos(w0));
        b2 = A * ((A + 1) + (A - 1) * Math.cos(w0) - 2 * Math.sqrt(A) * alpha);
        a0 = (A + 1) - (A - 1) * Math.cos(w0) + 2 * Math.sqrt(A) * alpha;
        a1 = 2 * ((A - 1) - (A + 1) * Math.cos(w0));
        a2 = (A + 1) - (A - 1) * Math.cos(w0) - 2 * Math.sqrt(A) * alpha;
    } else { // Peaking
        b0 = 1 + alpha * A;
        b1 = -2 * Math.cos(w0);
        b2 = 1 - alpha * A;
        a0 = 1 + alpha / A;
        a1 = -2 * Math.cos(w0);
        a2 = 1 - alpha / A;
    }

    const cos_w = Math.cos(w);
    const cos_2w = Math.cos(2 * w);
    const sin_w = Math.sin(w);
    const sin_2w = Math.sin(2 * w);

    const realNum = b0 + b1 * cos_w + b2 * cos_2w;
    const imagNum = -b1 * sin_w - b2 * sin_2w;
    const realDen = a0 + a1 * cos_w + a2 * cos_2w;
    const imagDen = -a1 * sin_w - a2 * sin_2w;

    const magnitude = Math.sqrt(realNum * realNum + imagNum * imagNum) / Math.sqrt(realDen * realDen + imagDen * imagDen);
    
    // Convert linear magnitude back to dB
    // This is the gain *relative* to the original signal
    return 20 * Math.log10(magnitude);
}


/**
 * Detect preferred color scheme from system settings
 * @returns {boolean} True if dark mode is preferred
 */
function prefersDarkMode() {
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
}