# Seyon-Garments

## Run

    npm install
    npm run build
    npx serve -l 5173 site

Open http://localhost:5173

## Heads and faces

`site/geo/head-*.js` are ready to use. To change a face or hairstyle, edit `src/head.mjs`, then:

    git clone --depth 1 https://github.com/makehumancommunity/makehuman
    MAKEHUMAN=<path>/makehuman/makehuman/ node src/head.mjs
    npm run build

The base mesh and shape data come from MakeHuman (CC0).
