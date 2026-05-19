(function() {
    function inject() {
        const root = document.documentElement || document.head || document.body;
        if (!root) {
            window.setTimeout(inject, 0);
            return;
        }

        const script = document.createElement("script");
        script.src = chrome.runtime.getURL("main.js");
        script.onload = () => script.remove();
        root.appendChild(script);
    }

    inject();
})();
