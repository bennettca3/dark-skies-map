// Box around the contiguous U.S.; Leaflet picks the best zoom for each screen size
var usBounds = [[24, -125], [49.5, -66.5]];

var map = L.map('map', { minZoom: 3, maxZoom: 12, zoomSnap: 0.5 })
    .fitBounds(usBounds);

var MAPBOX_TOKEN = 'pk.eyJ1IjoiaW9ubnRhZyIsImEiOiJjbXZxeGE0dWMwNDRlMnpvbWxicGprdWp0In0.ai4FaX17JSbd5IamEWvUvQ';

var base = L.tileLayer('https://api.mapbox.com/styles/v1/ionntag/cmx99uj9w01pb01qhfwwm8bj9/tiles/256/{z}/{x}/{y}@2x?access_token=' + MAPBOX_TOKEN, {
    tileSize: 256,
    maxZoom: 18,
    attribution: '© <a href="https://www.mapbox.com/about/maps/">Mapbox</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
}).addTo(map);

// Sky brightness tiles go here (step 7.3)
var sky = L.tileLayer('tiles/lp2025/{z}/{x}/{y}.png',
    {
        minZoom: 3,
        maxNativeZoom: 8, //the highest tile level; Leaflet stretches it beyond that
        maxZoom: 12,
        bounds: [[24, -125.5], [49.5, -66.5]], //skips requests for tiles that don't exist
        opacity: 0.85,
        attribution: 'Sky brightness © David Lorenz, Light Pollution Atlas 2025'
    }).addTo(map);

// A separate pane keeps labels and boundary lines above the sky brightness tiles
map.createPane('labels');
map.getPane('labels').style.zIndex = 350;
map.getPane('labels').style.pointerEvents = 'none';

var labels = L.tileLayer('https://api.mapbox.com/styles/v1/ionntag/cmx9ai7w600xg01s5e53x2ey7/tiles/256/{z}/{x}/{y}@2x?access_token=' + MAPBOX_TOKEN, {
    tileSize: 256,
    maxZoom: 18,
    pane: 'labels'
}).addTo(map);

var ganLayer = L.markerClusterGroup({
    showCoverageOnHover: false,
    maxClusterRadius: 80,
    iconCreateFunction: function (cluster) {
        return L.divIcon({
            html: '<span>' + cluster.getChildCount() + '</span>',
            className: 'gan-cluster',
            iconSize: [36, 36]
        });
    }
});
var placesLayer = L.layerGroup();
var parkwayLayer = L.featureGroup(); //featureGroup has getBounds(), needed for the fly-to

Promise.all([
    fetch('data/gan_observations.geojson').then(function (r) { return r.json(); }),
    fetch('data/darksky_places.geojson').then(function (r) { return r.json(); }),
    fetch('data/parkway_route.geojson').then(function (r) { return r.json(); }),
    fetch('data/parkway_overlooks.geojson').then(function (r) { return r.json(); })
]).then(function (results) {
    buildObservations(results[0]);
    buildPlaces(results[1]);
    buildParkway(results[2], results[3]);
}).catch(function (err) {
    console.error('Data failed to load:', err);
});

function buildObservations(data) {
    L.geoJSON(data, {
        pointToLayer: function (feature, latlng) {
            return L.circleMarker(latlng, {
                radius: 5, color: '#0b0d12', weight: 1,
                fillColor: '#f2f2f2', fillOpacity: 0.9
            });
        },
        onEachFeature: function (feature, layer) {
            var p = feature.properties;
            var lmText = (p.lm === 0)
                ? 'magnitude 0 (no stars visible in the constellation)'
                : 'magnitude ' + p.lm;
            layer.bindPopup(
                '<strong>Citizen observation</strong><br>' +
                'Faintest star seen: ' + lmText + '<br>' +
                'Date: ' + p.date
            );
        }
    }).addTo(ganLayer);
    ganLayer.addTo(map);
}

function buildPlaces(data) {
    L.geoJSON(data, {
        pointToLayer: function (feature, latlng) {
            return L.circleMarker(latlng, {
                radius: 7, color: '#ffffff', weight: 2, fillOpacity: 0
            });
        },
        onEachFeature: function (feature, layer) {
            var p = feature.properties;
            layer.bindPopup(
                '<strong>' + p.name + '</strong><br>' +
                p.designation + '<br>' +
                p.location + (p.year ? ' · Certified ' + p.year : '') +
                (p.url ? '<br><a href="' + p.url + '" target="_blank" rel="noopener">DarkSky International page</a>' : '')
            );
        }
    }).addTo(placesLayer);
    placesLayer.addTo(map);
}
// Diamond icon for Parkway overlooks (shape drawn in style.css)
var overlookIcon = L.divIcon({
    className: 'overlook-icon',
    iconSize: [10, 10],
    html: '<span></span>'
});
function buildParkway(route, overlooks) {
    L.geoJSON(route, {
        style: { color: '#e4e6eb', weight: 3, dashArray: '6 4' }
    }).addTo(parkwayLayer);

    L.geoJSON(overlooks, {
        pointToLayer: function (feature, latlng) {
            return L.marker(latlng, { icon: overlookIcon });
        },
        onEachFeature: function (feature, layer) {
            var p = feature.properties;
            layer.bindPopup(
                '<strong>' + (p.name || 'Overlook') + '</strong><br>' +
                'Sky brightness zone ' + p.brightness_class + '<br>' +
                'Artificial skyglow: ' + p.skyglow
            );
        }
    }).addTo(parkwayLayer);

        updateParkway();
}
function wire(id, layer) {
    document.getElementById(id).addEventListener('change', function (e) {
        if (e.target.checked) { map.addLayer(layer); } else { map.removeLayer(layer); }
    });
}
wire('chk-sky', sky);
wire('chk-gan', ganLayer);
wire('chk-places', placesLayer);

// Parkway layer shows only when its box is checked AND the map is zoomed in
var PARKWAY_MIN_ZOOM = 7;

function updateParkway() {
    var wanted = document.getElementById('chk-parkway').checked &&
                 map.getZoom() >= PARKWAY_MIN_ZOOM;
    if (wanted && !map.hasLayer(parkwayLayer)) { map.addLayer(parkwayLayer); }
    if (!wanted && map.hasLayer(parkwayLayer)) { map.removeLayer(parkwayLayer); }
}

map.on('zoomend', updateParkway);
document.getElementById('chk-parkway').addEventListener('change', updateParkway);

document.getElementById('fly-parkway').addEventListener('click', function () {
    document.getElementById('chk-parkway').checked = true;
    map.flyToBounds(parkwayLayer.getBounds(), { padding: [30, 30], duration: 2.5 });
});

document.getElementById('fly-us').addEventListener('click', function () {
    map.flyToBounds(usBounds, { duration: 2.5 });
});

var FindMe = L.Control.extend({
    options: { position: 'topleft' },
    onAdd: function () {
        var btn = L.DomUtil.create('button', 'btn btn-light btn-sm');
        btn.innerHTML = 'Find me';
        L.DomEvent.disableClickPropagation(btn);
        btn.onclick = function () { map.locate({ setView: true, maxZoom: 9 }); };
        return btn;
    }
});
map.addControl(new FindMe());

var youMarker;
map.on('locationfound', function (e) {
    if (youMarker) { map.removeLayer(youMarker); }
    youMarker = L.marker(e.latlng).addTo(map)
        .bindPopup('You are here. Compare the color under you with the legend.').openPopup();
});
map.on('locationerror', function () {
    alert('Location not available. Your browser may have blocked it.');
});
