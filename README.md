# SaffronRoute

Plan delivery routes on real streets. Put your warehouse and customers on the map, press one button, and SaffronRoute finds which van should visit which customer, and in what order, so every parcel arrives on time with the least driving. The routes follow the real roads.

## Run it

**On localhost (needed for a Google Maps key):** open the `local` folder and double-click **Start SaffronRoute (Windows).bat** (macOS/Linux: `./start-mac-linux.sh` or `node serve.js`). Chrome opens at `http://localhost:8080/`. Keep the small server window open while you use the app. See `local/READ ME FIRST.txt` for connecting the key.

**Or simply** double-click **SaffronRoute.html**. It opens in Chrome or Edge. No install is needed.

- **With internet:** you get the real street map, your location, real nearby shops as example customers, and routes that follow the roads.
- **Without internet:** it still works on a plain map with straight-line distances, and says so on screen. Streets you have opened before are kept in the browser and work offline.

## Using it: three steps

1. **Your area.** Press *Use my location* (choose **Allow** when the browser asks), type a place, or *Try the example*. Then:
   - **Add nearby places** fills in real shops, clinics and schools around you as example customers.
   - **Add on map**: click wherever a customer is.
   - **Paste a list** from Excel or Google Sheets (Name, Address, Parcel, From, To, Urgent).

   Click a customer in the list to change its name, type, parcel size (Small, Medium or Large), delivery time and Urgent. Drag anything on the map to move it. Undo and Redo are on the map toolbar.

   **Several warehouses:** press *Add another warehouse* and click its spot on the map. Each warehouse has its own vans (number and size). Customers are served by their nearest warehouse unless you choose one in the customer's *Delivered from* box.
2. **Plan the routes.** Choose *Quick* (the **fastest routes**: every parcel on time with the least time on the road; distance is not counted) or *Best* (cuts the time **and** the distance: two starting plans, tabu search and a final polish, about 20 s) and press **Plan my routes**. You see a first plan, then the AI improves it live.
3. **Your routes.** Each van's stops in order with arrival times, an **Open in Google Maps** button for turn-by-turn directions, driver sheets (CSV) and a printable report.

There are three extra pages:
- **Live day:** vans drive their routes on the clock (Very slow, Slow, Normal or Fast). Add a *New urgent order*, make a *Van break down* or switch on *Heavy traffic*, and watch the plan adapt. When the day ends, a **Day summary** opens with the distance, time and cost of the whole day, each warehouse (with advice on which one has the most room to improve), each van, each breakdown and the timeline (download as CSV or print).
- **Try it yourself:** drag customers between routes by hand, then let the AI take over.
- **How it works:** a plain-language explanation, the technical details, and viva questions.

Under **Settings** (gear icon) you'll find dark mode, ₹ costs, driving speed, time per delivery, save and open files, and **Expert mode**. Expert mode adds algorithm choices, a live cost graph, the activity log, a cost-model editor, and the **Compare** page (algorithm race, repeated-run statistics, trade-offs, Solomon benchmarks). The **?** button has a quick guide and a 7-step guided demo.

Everything is saved in the browser automatically.

## How it works

- **Maps and roads:** the street map and road network come from OpenStreetMap: the map picture from the CARTO style, the roads from the Overpass API, and place search from Photon. The roads around the warehouse are turned into a graph. Dijkstra's algorithm then gives the road distance and the road shape between every pair of stops. Customers snap to the nearest street.
- **Optimizer:** nearest neighbour builds the quick first plan. Simulated annealing (with adaptive move selection) or tabu search (with aspiration and diversification) improves it. The moves are relocate, swap, 2-opt, 2-opt* and Or-opt. Time windows are soft, with adaptive penalties. An independent checker verifies every plan.
- **Live day:** stops a van has set off for are locked. New orders use cheapest insertion. With several warehouses you can simulate all of them together or only one. When a van breaks down, its parcels stay inside it: another van drives to it, collects them at a hand-over stop and then delivers them. If the breakdown is inside another warehouse's help zone (1.5 km by default, Settings), a van from that warehouse comes, delivers the parcels and returns to its own warehouse. A van already on the road goes first (right after its current stop, or after a few of its own stops if it needs room); if none can, a van waiting at the warehouse goes; if every van has finished, one makes a second trip and returns to the warehouse. Background annealing keeps improving the rest.
- **Google map (optional):** in Settings, paste a Google Maps key (a Demo key works for showing the map). The Google map then becomes the picture under the app, and the vans, pins and street-following routes stay on top. The key is kept only in your browser. Open the app from `http://localhost` (the `local` folder's start script), because key restrictions by website address don't work for double-clicked files. If Google rejects the key, the app falls back to OpenStreetMap. The route shapes still come from OpenStreetMap streets; Google's own map data is never copied.
- "Open in Google Maps" links give turn-by-turn directions for each van.

## Project layout

```
SaffronRoute.html      the complete app (built)
local/                 the app + a tiny local server (Windows .bat / PowerShell, Node, Python)
src/engine.js          routing model, heuristics, metaheuristics, background-thread runtime
src/gmaps.js           optional Google map layer
src/geo.js             location, street download and cache, road graph, Dijkstra, place search
src/app-*.js           the interface (map, area, plan and routes, live day, try it, compare, help)
src/styles.css         warm light and dark themes
build.js               bundles everything into one HTML file: node build.js
test/                  unit tests (node --test test/engine.test.js test/geo.test.js)
                       and browser tests with simulated streets (python3 test/ui.py, test/rescue.py,
                       test/localhost.py, test/gmaps.py)
```

## Limits

- One-way streets and turn restrictions are ignored.
- Every road uses one average speed.
- All vans are the same size. A van makes a second trip only to rescue parcels after a breakdown.
- A broken-down van stays where it stopped for the rest of the day.
- ₹ costs and the traffic curve are assumptions.
- Results are very good, but not guaranteed to be the best possible plan.

## Project documents

The `docs/` folder holds the course submission for **CS23533 – Foundations of Artificial Intelligence**, Rajalakshmi Engineering College:

- `SaffronRoute_Report.pdf`: project report
- `SaffronRoute_FOAI_Final_Review.pptx`: final review presentation
- `SaffronRoute_Presentation.pptx`: project presentation

Team: **Sujit S** (240701545) and **Sruthi Dinesh** (240701536).
