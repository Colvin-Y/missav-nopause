(function() {
    "use strict";

    if (window.__missavNoPauseInstalled) {
        return;
    }
    window.__missavNoPauseInstalled = true;

    const state = {
        desiredPlaying: false,
        lastPlayingVideo: null,
        lastUserEvent: null,
        originalMediaPause: HTMLMediaElement.prototype.pause,
        originalMediaPlay: HTMLMediaElement.prototype.play
    };

    function markPatched() {
        window.__missavNoPausePatched = true;
    }

    function defineGetter(target, key, getter) {
        try {
            Object.defineProperty(target, key, {
                configurable: true,
                get: getter
            });
        } catch (error) {
        }
    }

    function installVisibilityPatch() {
        defineGetter(document, "hidden", () => false);
        defineGetter(document, "webkitHidden", () => false);
        defineGetter(document, "mozHidden", () => false);
        defineGetter(document, "visibilityState", () => "visible");
        defineGetter(document, "webkitVisibilityState", () => "visible");

        try {
            Object.defineProperty(Document.prototype, "hasFocus", {
                configurable: true,
                value: () => true
            });
        } catch (error) {
        }
    }

    function installFocusEventPatch() {
        const blockedEvents = new Set([
            "visibilitychange",
            "webkitvisibilitychange",
            "mozvisibilitychange",
            "blur",
            "focusout",
            "pagehide"
        ]);

        const originalDocumentAdd = document.addEventListener.bind(document);
        const originalWindowAdd = window.addEventListener.bind(window);

        document.addEventListener = function(eventName, listener, options) {
            if (blockedEvents.has(String(eventName).toLowerCase())) {
                return undefined;
            }
            return originalDocumentAdd(eventName, listener, options);
        };

        window.addEventListener = function(eventName, listener, options) {
            if (blockedEvents.has(String(eventName).toLowerCase())) {
                return undefined;
            }
            return originalWindowAdd(eventName, listener, options);
        };

        blockedEvents.forEach((eventName) => {
            originalWindowAdd(eventName, stopEvent, true);
            originalDocumentAdd(eventName, stopEvent, true);
        });
    }

    function stopEvent(event) {
        event.stopImmediatePropagation();
        event.stopPropagation();
    }

    function eventPath(event) {
        if (typeof event.composedPath === "function") {
            return event.composedPath();
        }
        const path = [];
        let node = event.target;
        while (node) {
            path.push(node);
            node = node.parentNode;
        }
        return path;
    }

    function elementMatches(element, selector) {
        return element && element.nodeType === 1 && typeof element.matches === "function" && element.matches(selector);
    }

    function elementClosest(element, selector) {
        return element && element.nodeType === 1 && typeof element.closest === "function" ? element.closest(selector) : null;
    }

    function isPlayerElement(element) {
        return Boolean(
            elementClosest(element, ".plyr") ||
            elementClosest(element, ".plyr__video-wrapper") ||
            elementMatches(element, "video.player")
        );
    }

    function isManualPauseIntent(event) {
        if (!event) {
            return false;
        }

        if (event.type === "keydown") {
            const key = String(event.key || "").toLowerCase();
            const active = document.activeElement;
            return (key === " " || key === "k" || key === "mediaplaypause") && isPlayerElement(active);
        }

        return eventPath(event).some((node) => {
            if (!node || node.nodeType !== 1) {
                return false;
            }

            if (!isPlayerElement(node)) {
                return false;
            }

            const control = elementClosest(node, "button, [role='button'], [data-plyr], .plyr__control");
            const action = control && String(control.getAttribute("data-plyr") || "").toLowerCase();
            return action === "pause" || action === "stop";
        });
    }

    function installUserIntentTracking() {
        const eventNames = ["pointerdown", "mousedown", "click", "touchstart", "keydown"];
        eventNames.forEach((eventName) => {
            document.addEventListener(eventName, (event) => {
                state.lastUserEvent = {
                    at: Date.now(),
                    manualPause: isManualPauseIntent(event),
                    type: event.type
                };
            }, true);
        });
    }

    function recentManualPauseIntent() {
        return Boolean(
            state.lastUserEvent &&
            state.lastUserEvent.manualPause &&
            Date.now() - state.lastUserEvent.at < 1000
        );
    }

    function isProtectedVideo(video) {
        return Boolean(
            video &&
            video instanceof HTMLMediaElement &&
            (elementMatches(video, "video.player") || elementClosest(video, ".plyr__video-wrapper") || elementClosest(video, ".plyr"))
        );
    }

    function shouldBlockPause(video) {
        if (!isProtectedVideo(video) || video.ended) {
            return false;
        }
        if (recentManualPauseIntent()) {
            state.desiredPlaying = false;
            return false;
        }
        return state.desiredPlaying || state.lastPlayingVideo === video || video.currentTime > 0;
    }

    function safePlay(video) {
        if (!isProtectedVideo(video) || video.ended) {
            return;
        }
        const promise = state.originalMediaPlay.call(video);
        if (promise && typeof promise.catch === "function") {
            promise.catch(() => {});
        }
    }

    function scheduleResume(video) {
        if (!isProtectedVideo(video) || recentManualPauseIntent()) {
            return;
        }

        state.desiredPlaying = true;
        window.setTimeout(() => safePlay(video), 0);
        window.setTimeout(() => safePlay(video), 120);
        window.setTimeout(() => safePlay(video), 350);
    }

    function installMediaPatch() {
        HTMLMediaElement.prototype.play = function(...args) {
            if (isProtectedVideo(this)) {
                state.desiredPlaying = true;
                state.lastPlayingVideo = this;
            }
            return state.originalMediaPlay.apply(this, args);
        };

        HTMLMediaElement.prototype.pause = function(...args) {
            if (shouldBlockPause(this)) {
                scheduleResume(this);
                return undefined;
            }
            return state.originalMediaPause.apply(this, args);
        };
    }

    function bindVideo(video) {
        if (!isProtectedVideo(video) || video.__missavNoPauseBound) {
            return;
        }

        video.__missavNoPauseBound = true;

        video.addEventListener("play", () => {
            state.desiredPlaying = true;
            state.lastPlayingVideo = video;
        }, true);

        video.addEventListener("pause", () => {
            if (!recentManualPauseIntent()) {
                scheduleResume(video);
            } else {
                state.desiredPlaying = false;
            }
        }, true);
    }

    function wrapPlyrInstance(player) {
        if (!player || player.__missavNoPauseWrapped || typeof player.pause !== "function") {
            return;
        }

        const originalPause = player.pause.bind(player);
        player.pause = function(...args) {
            const video = document.querySelector("video.player") || state.lastPlayingVideo;
            if (shouldBlockPause(video)) {
                scheduleResume(video);
                return player;
            }
            return originalPause(...args);
        };
        player.__missavNoPauseWrapped = true;
    }

    function wrapPlyrPrototype() {
        if (!window.Plyr || !window.Plyr.prototype || window.Plyr.prototype.__missavNoPauseWrapped) {
            return;
        }

        const descriptor = Object.getOwnPropertyDescriptor(window.Plyr.prototype, "pause");
        const originalPause = descriptor && descriptor.value;
        if (typeof originalPause !== "function") {
            return;
        }

        Object.defineProperty(window.Plyr.prototype, "pause", {
            configurable: true,
            value: function(...args) {
                const video = this.media || document.querySelector("video.player") || state.lastPlayingVideo;
                if (shouldBlockPause(video)) {
                    scheduleResume(video);
                    return this;
                }
                return originalPause.apply(this, args);
            }
        });
        window.Plyr.prototype.__missavNoPauseWrapped = true;
    }

    function scan() {
        document.querySelectorAll("video.player, .plyr video, .plyr__video-wrapper video").forEach(bindVideo);
        wrapPlyrPrototype();
        wrapPlyrInstance(window.player);

        if (state.desiredPlaying && state.lastPlayingVideo && state.lastPlayingVideo.paused && !recentManualPauseIntent()) {
            safePlay(state.lastPlayingVideo);
        }
    }

    function installScanner() {
        const start = () => {
            scan();
            new MutationObserver(scan).observe(document.documentElement, {
                childList: true,
                subtree: true
            });
            window.setInterval(scan, 500);
        };

        if (document.documentElement) {
            start();
        } else {
            document.addEventListener("DOMContentLoaded", start, { once: true });
        }
    }

    markPatched();
    installVisibilityPatch();
    installFocusEventPatch();
    installUserIntentTracking();
    installMediaPatch();
    installScanner();
})();
