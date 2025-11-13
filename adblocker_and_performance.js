/**
 * This script combines all userscripts that MUST run at document_start
 * in the CONTENT SCRIPT context.
 * This includes:
 * 1. YouTube Ad Blocker (Original)
 * 2. YouTube Ultra-Performance (Cookie, Codec, CSS)
 * 3. Youtube Premium Logo (CSS)
 * 4. youtube-hide-download-button (CSS)
 * 5. YouTube CPU Tamer (CSS portion only)
 */

(function() {
    'use strict';

    // --- Helper function to inject a large block of CSS at document_start ---
    function injectGlobalCSS() {
        // --- YouTube Ultra-Performance Config ---
        const REMOVE_COMMENTS = true;
        const REMOVE_LIVE_CHAT = true;
        const REMOVE_RELATED_SIDEBAR = false; // WARNING: Setting to true can break the page layout.
        const REMOVE_MERCH_SHELF = true;
        const REMOVE_ACTION_BUTTONS = true; // Hides "Share", "Clip", "Save" buttons
        const REMOVE_VIDEO_END_CARDS = true; // The "suggested videos" overlay at the end.
        const REMOVE_HOME_PAGE_SHELVES = true; // Hides "Shorts", "New to you", etc.
        const NEON_GREEN = '#39FF14';
        const DARK_GREEN = '#008000';

        // --- CPU Tamer Config ---
        const HIDE_SPINNER = true;
        const CSS_TOGGLE_ATTR = "data-yt-cpu-tamer-cv-off"; // Must match cpu-tamer-main.js
        const IDLE_ATTR = "data-yt-cpu-tamer-idle"; // Must match cpu-tamer-main.js


        const megaCSS = `
            /* --- From YouTube Ultra-Performance --- */
            
            /* 1. Hide Comments */
            #comments {
                display: ${REMOVE_COMMENTS ? 'none' : 'block'} !important;
            }
            /* 2. Hide Live Chat */
            #live-chat, #live-chat-iframe {
                display: ${REMOVE_LIVE_CHAT ? 'none' : 'block'} !important;
            }
            /* 3. Hide Related Videos Sidebar */
            #watch-related, #related {
                display: ${REMOVE_RELATED_SIDEBAR ? 'none' : 'block'} !important;
            }
            /* 4. Hide Merch, Tickets, etc. */
            #merch-shelf {
                display: ${REMOVE_MERCH_SHELF ? 'none' : 'block'} !important;
            }
            /* 5. Hide Action Buttons (Share, Clip, Save) */
            #watch8-secondary-actions .action-panel-trigger-share,
            #watch8-secondary-actions .action-panel-trigger-clip,
            #watch8-secondary-actions .action-panel-trigger-report,
            #watch8-secondary-actions .action-panel-trigger-transcript,
            #clip-button {
                display: ${REMOVE_ACTION_BUTTONS ? 'none' : 'block'} !important;
            }
            /* 6. Hide Video End-Cards / Suggestions */
            .html5-endscreen, .ytp-endscreen-content {
                display: ${REMOVE_VIDEO_END_CARDS ? 'none' : 'block'} !important;
            }
            /* 7. Hide Home Page Clutter (Shorts, Trending, etc.) */
            .feed-item-shelf-container,
            .shelf-item {
                display: ${REMOVE_HOME_PAGE_SHELVES ? 'none' : 'block'} !important;
            }
            /* 8. Hide Shorts button in sidebar */
            #guide-links-primary a[title='Shorts'],
            .guide-item[data-item-title='Shorts'] {
                display: ${REMOVE_HOME_PAGE_SHELVES ? 'none' : 'block'} !important;
            }
            /* 9. Hide in-video popups (cards, annotations) */
            .iv-card, .video-annotations, .iv-promo {
                display: none !important;
            }
            /* 10. Hide "channel watermark" icon */
            .ytp-watermark {
                display: none !important;
            }
            /* 11. Hide gradients on player (saves rendering) */
            .ytp-gradient-top, .ytp-gradient-bottom {
                display: none !important;
            }
            /* 12. Hide "heat map" on progress bar */
            .ytp-heat-map-container {
                display: none !important;
            }
            /* 1. Player Progress Bar */
            .ytp-play-progress,
            .ytp-swatch-background-color {
                background-color: ${NEON_GREEN} !important;
                background: ${NEON_GREEN} !important;
            }
            .ytp-scrubber-button {
                background-color: ${NEON_GREEN} !important;
                border-color: ${NEON_GREEN} !important;
            }
            .ytp-volume-slider-handle {
                 background: ${NEON_GREEN} !important;
            }
            .ytp-load-progress {
                background: ${DARK_GREEN} !important; /* Darker green for loaded */
            }

            /* --- From Youtube Premium Logo --- */
            #logo-container .logo,
            .footer-logo-icon,
            #logo-icon,
            #logo-icon-container {
                width: 98px !important;
                margin-left: 5px;
                margin-right: 5px;
                content: url("data:image/svg+xml,%3Csvg xmlns:dc='http://purl.org/dc/elements/1.1/' xmlns:cc='http://creativecommons.org/ns%23' xmlns:rdf='http://www.w3.org/1999/02/22-rdf-syntax-ns%23' xmlns:svg='http://www.w3.org/2000/svg' xmlns='http://www.w3.org/2000/svg' id='SVGRoot' version='1.1' viewBox='0 0 846 174' height='80px' width='391px'%3E%3Cdefs id='defs855'%3E%3Cstyle id='style2' /%3E%3C/defs%3E%3Cmetadata id='metadata858'%3E%3Crdf:RDF%3E%3Ccc:Work rdf:about=''%3E%3Cdc:format%3Eimage/svg+xml%3C/dc:format%3E%3Cdc:type rdf:resource='http://purl.org/dc/dcmitype/StillImage' /%3E%3Cdc:title%3E%3C/dc:title%3E%3C/cc:Work%3E%3C/rdf:RDF%3E%3C/metadata%3E%3Cg id='layer1'%3E%3Cg transform='translate(0,0.36)' data-name='Layer 2' id='Layer_2'%3E%3Cg data-name='Layer 1' id='Layer_1-2'%3E%3Cpath style='fill:%23ff0000' id='path6' d='M 242.88,27.11 A 31.07,31.07 0 0 0 220.95,5.18 C 201.6,0 124,0 124,0 124,0 46.46,0 27.11,5.18 A 31.07,31.07 0 0 0 5.18,27.11 C 0,46.46 0,86.82 0,86.82 c 0,0 0,40.36 5.18,59.71 a 31.07,31.07 0 0 0 21.93,21.93 c 19.35,5.18 96.92,5.18 96.92,5.18 0,0 77.57,0 96.92,-5.18 a 31.07,31.07 0 0 0 21.93,-21.93 c 5.18,-19.35 5.18,-59.71 5.18,-59.71 0,0 0,-40.36 -5.18,-59.71 z' /%3E%3Cpath style='fill:%23ffffff' id='path8' d='M 99.22,124.03 163.67,86.82 99.22,49.61 Z' /%3E%3Cpath style='fill:%23282828' id='path10' d='m 358.29,55.1 v 6 c 0,30 -13.3,47.53 -42.39,47.53 h -4.43 v 52.5 H 287.71 V 12.36 H 318 c 27.7,0 40.29,11.71 40.29,42.74 z m -25,2.13 c 0,-21.64 -3.9,-26.78 -17.38,-26.78 h -4.43 v 60.48 h 4.08 c 12.77,0 17.74,-9.22 17.74,-29.26 z m 81.22,-6.56 -1.24,28.2 c -10.11,-2.13 -18.45,-0.53 -22.17,6 v 76.26 H 367.52 V 52.44 h 18.8 L 388.45,76 h 0.89 c 2.48,-17.2 10.46,-25.89 20.75,-25.89 a 22.84,22.84 0 0 1 4.42,0.56 z M 441.64,115 v 5.5 c 0,19.16 1.06,25.72 9.22,25.72 7.8,0 9.58,-6 9.75,-18.44 l 21.1,1.24 c 1.6,23.41 -10.64,33.87 -31.39,33.87 -25.18,0 -32.63,-16.49 -32.63,-46.46 v -19 c 0,-31.57 8.34,-47 33.34,-47 25.18,0 31.57,13.12 31.57,45.93 V 115 Z m 0,-22.35 v 7.8 h 17.91 V 92.7 c 0,-20 -1.42,-25.72 -9,-25.72 -7.58,0 -8.91,5.86 -8.91,25.72 z M 604.45,79 v 82.11 H 580 V 80.82 c 0,-8.87 -2.31,-13.3 -7.63,-13.3 -4.26,0 -8.16,2.48 -10.82,7.09 a 35.59,35.59 0 0 1 0.18,4.43 v 82.11 H 537.24 V 80.82 c 0,-8.87 -2.31,-13.3 -7.63,-13.3 -4.26,0 -8,2.48 -10.64,6.92 v 86.72 H 494.5 V 52.44 h 19.33 L 516,66.28 h 0.35 c 5.5,-10.46 14.37,-16.14 24.83,-16.14 10.29,0 16.14,5.14 18.8,14.37 5.68,-9.4 14.19,-14.37 23.94,-14.37 14.86,0 20.53,10.64 20.53,28.86 z m 12.24,-54.4 c 0,-11.71 4.26,-15.07 13.3,-15.07 9.22,0 13.3,3.9 13.3,15.07 0,12.06 -4.08,15.08 -13.3,15.08 -9.04,-0.01 -13.3,-3.02 -13.3,-15.08 z m 1.42,27.84 h 23.41 v 108.72 h -23.41 z m 103.39,0 v 108.72 h -19.15 l -2.13,-13.3 h -0.53 c -5.5,10.64 -13.48,15.07 -23.41,15.07 -14.54,0 -21.11,-9.22 -21.11,-29.26 V 52.44 h 24.47 v 79.81 c 0,9.58 2,13.48 6.92,13.48 A 12.09,12.09 0 0 0 697,138.81 V 52.44 Z M 845.64,79 v 82.11 H 821.17 V 80.82 c 0,-8.87 -2.31,-13.3 -7.63,-13.3 -4.26,0 -8.16,2.48 -10.82,7.09 A 35.59,35.59 0 0 1 802.9,79 v 82.11 H 778.43 V 80.82 c 0,-8.87 -2.31,-13.3 -7.63,-13.3 -4.26,0 -8,2.48 -10.64,6.92 v 86.72 H 735.69 V 52.44 H 755 l 2.13,13.83 h 0.35 c 5.5,-10.46 14.37,-16.14 24.83,-16.14 10.29,0 16.14,5.14 18.8,14.37 5.68,-9.4 14.19,-14.37 23.94,-14.37 14.95,0.01 20.59,10.65 20.59,28.87 z' /%3E%3C/g%3E%3C/g%3E%3C/g%3E%3C/svg%3E%0A") !important;
            }
            
            html[dark] #logo-icon,
            html[dark] #logo-icon-container {
                width: 98px !important;
                content: url("data:image/svg+xml,%3Csvg xmlns:dc='http://purl.org/dc/elements/1.1/' xmlns:cc='http://creativecommons.org/ns%23' xmlns:rdf='http://www.w3.org/1999/02/22-rdf-syntax-ns%23' xmlns:svg='http://www.w3.org/2000/svg' xmlns='http://www.w3.org/2000/svg' id='SVGRoot' version='1.1' viewBox='0 0 846 174' height='24px' width='98px'%3E%3Cdefs id='defs855'%3E%3Cstyle id='style2' /%3E%3C/defs%3E%3Cmetadata id='metadata858'%3E%3Crdf:RDF%3E%3Ccc:Work rdf:about=''%3E%3Cdc:format%3Eimage/svg+xml%3C/dc:format%3E%3Cdc:type rdf:resource='http://purl.org/dc/dcmitype/StillImage' /%3E%3Cdc:title%3E%3C/dc:title%3E%3C/cc:Work%3E%3C/rdf:RDF%3E%3C/metadata%3E%3Cg id='layer1'%3E%3Cg transform='translate(0,0.36)' data-name='Layer 2' id='Layer_2'%3E%3Cg data-name='Layer 1' id='Layer_1-2'%3E%3Cpath style='fill:%23ff0000' id='path6' d='M 242.88,27.11 A 31.07,31.07 0 0 0 220.95,5.18 C 201.6,0 124,0 124,0 124,0 46.46,0 27.11,5.18 A 31.07,31.07 0 0 0 5.18,27.11 C 0,46.46 0,86.82 0,86.82 c 0,0 0,40.36 5.18,59.71 a 31.07,31.07 0 0 0 21.93,21.93 c 19.35,5.18 96.92,5.18 96.92,5.18 0,0 77.57,0 96.92,-5.18 a 31.07,31.07 0 0 0 21.93,-21.93 c 5.18,-19.35 5.18,-59.71 5.18,-59.71 0,0 0,-40.36 -5.18,-59.71 z' /%3E%3Cpath style='fill:%23ffffff' id='path8' d='M 99.22,124.03 163.67,86.82 99.22,49.61 Z' /%3E%3Cpath style='fill:%23ffffff' id='path10' d='m 358.29,55.1 v 6 c 0,30 -13.3,47.53 -42.39,47.53 h -4.43 v 52.5 H 287.71 V 12.36 H 318 c 27.7,0 40.29,11.71 40.29,42.74 z m -25,2.13 c 0,-21.64 -3.9,-26.78 -17.38,-26.78 h -4.43 v 60.48 h 4.08 c 12.77,0 17.74,-9.22 17.74,-29.26 z m 81.22,-6.56 -1.24,28.2 c -10.11,-2.13 -18.45,-0.53 -22.17,6 v 76.26 H 367.52 V 52.44 h 18.8 L 388.45,76 h 0.89 c 2.48,-17.2 10.46,-25.89 20.75,-25.89 a 22.84,22.84 0 0 1 4.42,0.56 z M 441.64,115 v 5.5 c 0,19.16 1.06,25.72 9.22,25.72 7.8,0 9.58,-6 9.75,-18.44 l 21.1,1.24 c 1.6,23.41 -10.64,33.87 -31.39,33.87 -25.18,0 -32.63,-16.49 -32.63,-46.46 v -19 c 0,-31.57 8.34,-47 33.34,-47 25.18,0 31.57,13.12 31.57,45.93 V 115 Z m 0,-22.35 v 7.8 h 17.91 V 92.7 c 0,-20 -1.42,-25.72 -9,-25.72 -7.58,0 -8.91,5.86 -8.91,25.72 z M 604.45,79 v 82.11 H 580 V 80.82 c 0,-8.87 -2.31,-13.3 -7.63,-13.3 -4.26,0 -8.16,2.48 -10.82,7.09 a 35.59,35.59 0 0 1 0.18,4.43 v 82.11 H 537.24 V 80.82 c 0,-8.87 -2.31,-13.3 -7.63,-13.3 -4.26,0 -8,2.48 -10.64,6.92 v 86.72 H 494.5 V 52.44 h 19.33 L 516,66.28 h 0.35 c 5.5,-10.46 14.37,-16.14 24.83,-16.14 10.29,0 16.14,5.14 18.8,14.37 5.68,-9.4 14.19,-14.37 23.94,-14.37 14.86,0 20.53,10.64 20.53,28.86 z m 12.24,-54.4 c 0,-11.71 4.26,-15.07 13.3,-15.07 9.22,0 13.3,3.9 13.3,15.07 0,12.06 -4.08,15.08 -13.3,15.08 -9.04,-0.01 -13.3,-3.02 -13.3,-15.08 z m 1.42,27.84 h 23.41 v 108.72 h -23.41 z m 103.39,0 v 108.72 h -19.15 l -2.13,-13.3 h -0.53 c -5.5,10.64 -13.48,15.07 -23.41,15.07 -14.54,0 -21.11,-9.22 -21.11,-29.26 V 52.44 h 24.47 v 79.81 c 0,9.58 2,13.48 6.92,13.48 A 12.09,12.09 0 0 0 697,138.81 V 52.44 Z M 845.64,79 v 82.11 H 821.17 V 80.82 c 0,-8.87 -2.31,-13.3 -7.63,-13.3 -4.26,0 -8.16,2.48 -10.82,7.09 A 35.59,35.59 0 0 1 802.9,79 v 82.11 H 778.43 V 80.82 c 0,-8.87 -2.31,-13.3 -7.63,-13.3 -4.26,0 -8,2.48 -10.64,6.92 v 86.72 H 735.69 V 52.44 H 755 l 2.13,13.83 h 0.35 c 5.5,-10.46 14.37,-16.14 24.83,-16.14 10.29,0 16.14,5.14 18.8,14.37 5.68,-9.4 14.19,-14.37 23.94,-14.37 14.95,0.01 20.59,10.65 20.59,28.87 z' /%3E%3C/g%3E%3C/g%3E%3C/g%3E%3C/svg%3E%0A") !important;
            }

            /* --- From youtube-hide-download-button --- */
            ytd-menu-service-item-download-renderer {
                display: none;
            }
            ytd-download-button-renderer {
                display: none;
            }

            /* --- MERGED From YouTube CPU Tamer --- */

            /* スケルトン等の常時アニメ抑制 */
            .ytd-ghost-grid-renderer *, .ytd-continuation-item-renderer * { 
                animation: none !important; 
            }

            /* 画面外の大領域は可視時のみ描画 (This is handled by our display:none) */
            /* We will NOT include the content-visibility rules as they conflict */

            /* スムーススクロール無効（安定側） */
            html { 
                scroll-behavior: auto !important; 
            }

            /* Idle Boost 中の追加軽量化 (matches IDLE_ATTR from cpu-tamer-main.js) */
            html[data-yt-cpu-tamer-idle] ytd-thumbnail *,
            html[data-yt-cpu-tamer-idle] .ytp-storyboard,
            html[data-yt-cpu-tamer-idle] .ytd-reel-shelf-renderer * {
                animation: none !important;
                transition-property: none !important;
            }

            /* --- Spinner kill switch (常時不可視) --- */
            ${HIDE_SPINNER ? `
            .ytp-spinner,
            .ytp-spinner * {
                display: none !important;
                opacity: 0 !important;
                visibility: hidden !important;
                pointer-events: none !important;
                animation: none !important;
                transition: none !important;
            }
            .ytp-spinner-message { display: none !important; }
            ` : ``}
        `;

        try {
            const style = document.createElement('style');
            style.type = 'text/css';
            style.textContent = megaCSS;
            // Append to documentElement as <head> might not be ready
            document.documentElement.appendChild(style);
        } catch (e) {
            console.error('Failed to inject CSS:', e);
        }
    }


    // --- PART 1: YouTube Ultra-Performance (Cookies & Codecs) ---
    // Must run first.
    try {
        // 1.1: SET CRITICAL PERFORMANCE COOKIES
        const cookieDate = new Date();
        cookieDate.setFullYear(cookieDate.getFullYear() + 1); // Set cookie for 1 year
        const expires = cookieDate.toUTCString();
        // Forces classic layout
        document.cookie = "PREF=f6=8&f5=30030&disable_polymer=1; domain=.youtube.com; path=/; expires=" + expires;

        // 1.2: FORCE H.264 CODEC FOR SMOOTH PLAYBACK
        const original_isTypeSupported = MediaSource.isTypeSupported;
        MediaSource.isTypeSupported = function(type) {
            if (type.includes('vp8') || type.includes('vp9') || type.includes('av01')) {
                return false;
            }
            return original_isTypeSupported.apply(this, arguments);
        };

        const original_canPlayType = HTMLVideoElement.prototype.canPlayType;
        HTMLVideoElement.prototype.canPlayType = function(type) {
            if (type && (type.includes('vp8') || type.includes('vp9') || type.includes('av01'))) {
                return '';
            }
            return original_canPlayType.apply(this, arguments);
        };
    } catch (e) {
        console.error('Performance script failed:', e);
    }

    // --- PART 2: INJECT ALL CSS ---
    // This injects the combined CSS from Performance, Logo, Hide Download, and CPU Tamer scripts.
    injectGlobalCSS();


    // --- PART 3: YouTube Ad Blocker (Original) ---
    // This logic is from the original `adblocker.js`
    
    // --- Helper Functions from main.js ---
    function debounce(fn, wait) {
        let t = null;
        return function(...args) {
            if (t) clearTimeout(t);
            t = setTimeout(() => {
                t = null;
                try {
                    fn.apply(this, args);
                } catch (e) {};
            }, wait);
        };
    }

    function onceIdle(fn) {
        try {
            if ('requestIdleCallback' in window) requestIdleCallback(fn, { timeout: 600 });
            else setTimeout(fn, 250);
        } catch (e) {
            setTimeout(fn, 250);
        }
    }

    // --- SECTION 1: HIDE STATIC/BANNER ADS (From main.js) ---
    function hideAdsOnHomepage() {
        try {
            const selectors = [
                'ytd-companion-slot-renderer',
                '#player-ads',
                'ytd-action-companion-ad-renderer',
                'ytd-display-ad-renderer',
                'ytd-promoted-sparkles-web-renderer',
                'ytd-compact-promoted-video-renderer',
                'ytd-promoted-video-renderer',
                'ytd-video-ad-renderer',
                'ytd-ad-slot-renderer',
                'ytd-rich-item-renderer[is-promoted]',
                'ytd-rich-item-renderer .badge-style-type-promoted',
                '.ytd-merch-shelf-renderer',
                '.ytp-ad-module',
                'ytd-feed-filter-chip-renderer[promo]',
                '.video-ads',
                '.ytp-ad-player-overlay',
                'ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-ads"]',
                'ytd-in-feed-ad-layout-renderer',
                'ytd-mealbar-promo-renderer'
            ];
            selectors.forEach(sel => {
                try {
                    const els = Array.from(document.querySelectorAll(sel));
                    els.forEach(e => {
                        try {
                            e.style.display = 'none';
                            e.style.visibility = 'hidden';
                            setTimeout(() => {
                                try {
                                    if (e && e.parentNode) e.parentNode.removeChild(e);
                                } catch (e) {}
                            }, 140);
                        } catch (e) {}
                    });
                } catch (e) {}
            });

            const fuzzy = Array.from(document.querySelectorAll('div, ytd-compact-video-renderer, ytd-rich-item-renderer, a')).filter(el => {
                try {
                    const cls = (el.className || '').toString().toLowerCase();
                    const aria = (el.getAttribute && el.getAttribute('aria-label')) || '';
                    if (cls.indexOf('promoted') !== -1 || cls.indexOf('ad') !== -1) return true;
                    if (aria && /ad|promoted/i.test(aria)) return true;
                } catch (e) {}
                return false;
            });
            fuzzy.forEach(e => {
                try {
                    const txt = (e.innerText || '').toString().trim();
                    if (txt && /(^ad$|^ads?$|promoted|sponsored|sponsor)/i.test(txt.split('\n')[0])) {
                        e.style.display = 'none';
                        e.style.visibility = 'hidden';
                        setTimeout(() => {
                            try {
                                if (e && e.parentNode) e.parentNode.removeChild(e);
                            } catch (e) {}
                        }, 140);
                    }
                } catch (e) {}
            });
        } catch (e) {}
    }

    // --- SECTION 2: SKIP VIDEO ADS (From main.js) ---
    function handleAds() {
        try {
            const player = document.querySelector('.html5-video-player');
            if (!player) return;

            if (player.classList.contains('ad-showing')) {
                const video = player.querySelector('video');
                const adContainer = document.querySelector('.video-ads.ytp-ad-module');

                if (adContainer) {
                    adContainer.style.display = 'none';
                    adContainer.style.visibility = 'hidden';
                }

                const skipButton = document.querySelector('.ytp-ad-skip-button, .ytp-ad-skip-button-modern');
                if (skipButton) {
                    skipButton.click();
                }

                if (video && isFinite(video.duration)) {
                    video.muted = true;
                    video.currentTime = video.duration - 0.1;
                    video.play().catch(() => {});
                }
            }
        } catch (e) {}
    }

    function setupAdSkipper() {
        handleAds();
        try {
            if (window.__electronAdObserver) {
                window.__electronAdObserver.disconnect();
            }
            const player = document.querySelector('.html5-video-player');
            if (player) {
                const observer = new MutationObserver(debounce(handleAds, 50));
                observer.observe(player, {
                    attributes: true,
                    attributeFilter: ['class']
                });
                window.__electronAdObserver = observer;
            }
        } catch (e) {}

        if (window.__electronAdInterval) {
            clearInterval(window.__electronAdInterval);
        }
        window.__electronAdInterval = setInterval(handleAds, 100);
    }

    // --- Run the static ad hider ---
    const debouncedHideAds = debounce(hideAdsOnHomepage, 600);
    try {
        const mainRoot = document.querySelector('ytd-app') || document.body || document.documentElement;
        if (mainRoot) {
            try {
                const mo = new MutationObserver(debouncedHideAds);
                mo.observe(mainRoot, {
                    childList: true,
                    subtree: true
                });
            } catch (e) {}
        }
    } catch (e) {}

    setInterval(() => {
        try {
            onceIdle(hideAdsOnHomepage);
        } catch (e) {}
    }, 3000);

    hideAdsOnHomepage();

    // --- Run the video ad skipper ---
    setTimeout(setupAdSkipper, 500);
    document.addEventListener('yt-navigate-finish', () => setTimeout(setupAdSkipper, 500));

})();