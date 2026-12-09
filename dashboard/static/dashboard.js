const tables = {
  detections: {
    title: "Fire detections",
    description: "Satellite observations in ingestion order. Acquisition timestamps are UTC.",
    columns: {
      id: "ID", acquired_at: "Acquired (UTC)", latitude: "Latitude", longitude: "Longitude",
      satellite: "Satellite", source_product: "Product", bright_ti4: "TI4 (K)",
      bright_ti5: "TI5 (K)", frp: "Fire radiative power (MW)", confidence: "Confidence", daynight: "Day/night",
    },
  },
  features: {
    title: "Detection features",
    description: "Day counts describe detections in each 0.01° grid cell. Temperature changes compare readings from the same product, satellite, and instrument.",
    columns: {
      id: "ID", acquired_at: "Acquired (UTC)", latitude: "Latitude", longitude: "Longitude",
      bright_ti4: "TI4 (K)", total_days_detected: "Total days", days_detected_so_far: "Days so far",
      consecutive_detection_days: "Consecutive days", brightness_temperature_change: "TI4 change (K)",
      hours_since_previous: "Hours since previous",
    },
  },
  runs: {
    title: "Pipeline runs",
    description: "Ingestion status and record counts for each requested FIRMS window.",
    columns: {
      id: "ID", status: "Status", started_at: "Started (UTC)", finished_at: "Finished (UTC)",
      source_product: "Product", requested_area: "Requested area", request_start: "Window start",
      request_end: "Window end", records_received: "Received", records_inserted: "Inserted",
      records_skipped: "Skipped",
    },
  },
};

const get = (id) => document.getElementById(id);
const tabs = document.querySelectorAll("[data-table]");
let dataset = "features";
let cursors = [null];
let nextCursor = null;
let controller;

function formatValue(key, value) {
  if (value === null || value === undefined) return "—";
  if (key.endsWith("_at")) return new Date(value).toISOString().slice(0, 19).replace("T", " ");
  if (["bright_ti4", "bright_ti5", "frp", "brightness_temperature_change", "hours_since_previous"].includes(key)) {
    return Number(value).toFixed(2);
  }
  return value;
}

async function load() {
  controller?.abort();
  const request = new AbortController();
  controller = request;
  const { title, description, columns } = tables[dataset];
  const keys = Object.keys(columns);
  get("table-title").textContent = title;
  get("description").textContent = description;
  get("status").textContent = "Loading…";
  get("page").textContent = `Page ${cursors.length}`;
  get("next").disabled = true;
  get("previous").disabled = true;
  get("body").replaceChildren();

  const header = document.createElement("tr");
  for (const label of Object.values(columns)) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = label;
    header.append(cell);
  }
  get("head").replaceChildren(header);

  const cursor = cursors.at(-1);
  const query = cursor ? `?before=${encodeURIComponent(cursor)}` : "";
  try {
    const response = await fetch(`/api/tables/${dataset}${query}`, { signal: request.signal });
    const data = await response.json();
    if (!response.ok) throw new Error(data.detail || "Unable to load records.");
    if (request.signal.aborted) return;
    const rows = document.createDocumentFragment();
    for (const record of data.rows) {
      const row = document.createElement("tr");
      for (const key of keys) {
        const cell = document.createElement("td");
        cell.textContent = formatValue(key, record[key]);
        row.append(cell);
      }
      rows.append(row);
    }
    get("body").replaceChildren(rows);
    nextCursor = data.next_before;
    get("next").disabled = nextCursor === null;
    get("status").textContent = data.rows.length ? "" : "No records found.";
  } catch (error) {
    if (!request.signal.aborted) get("status").textContent = error.message;
  } finally {
    if (!request.signal.aborted) get("previous").disabled = cursors.length === 1;
  }
}

for (const tab of tabs) {
  tab.addEventListener("click", () => {
    dataset = tab.dataset.table;
    cursors = [null];
    for (const button of tabs) button.setAttribute("aria-pressed", String(button === tab));
    load();
  });
}
get("next").addEventListener("click", () => { cursors.push(nextCursor); load(); });
get("previous").addEventListener("click", () => { cursors.pop(); load(); });
get("refresh").addEventListener("click", () => { cursors = [null]; load(); });
load();
