(function (global) {
    'use strict';
    let manifestPromise;
    const empty = { schemaVersion:1, vehicles:{}, terrains:{} };
    global.NyumbaMedia = {
        load() {
            if (!manifestPromise) {
                manifestPromise = Promise.all([
                    fetch('./src/data/media-manifest.json', { cache:'no-cache' }).then((response) => response.ok ? response.json() : empty).catch(() => empty),
                    fetch('./src/data/terrain-manifest.json', { cache:'no-cache' }).then((response) => response.ok ? response.json() : empty).catch(() => empty)
                ]).then(([cars, terrain]) => ({ vehicles:cars.vehicles || {}, terrains:terrain.terrains || {} }));
            }
            return manifestPromise;
        }
    };
})(window);
