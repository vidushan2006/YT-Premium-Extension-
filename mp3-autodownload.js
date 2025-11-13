/**
 * This script runs ONLY on the ytmp3.la and ytmp3.as domains
 * to auto-click the download button.
 */

(() => {
  if (location.host.startsWith('ytmp3.')) {
    const isDl = el => {
      if(!el) return false;
      const t = (el.textContent || '').trim().toLowerCase();
      return t === 'download' || t.startsWith('download ');
    };
    
    const click = () => {
      // Find the download link/button
      const el = [...document.querySelectorAll('a,button')].find(isDl);
      
      if (el) { 
        el.click(); 
        console.log('[YTMP3] Download-Button clicked'); 
      } else {
        // Retry if not found
        setTimeout(click, 400);
      }
    };
    
    // Start trying after a short delay
    setTimeout(click, 200);
  }
})();